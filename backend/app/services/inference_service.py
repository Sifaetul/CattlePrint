"""Image quality checks and fail-closed muzzle embedding inference."""

import logging
from pathlib import Path
from typing import List, Optional, Tuple

import cv2
import numpy as np
import torch
from PIL import Image
from torchvision import transforms

from backend.app.core.config import settings
from ml_engine.config import model_config, path_config
from ml_engine.models.cattle_biometrics_net import CattleBiometricsNet
from ml_engine.vision.clahe_enhancer import CLAHEEnhancer
from ml_engine.vision.detector import MuzzleDetector
from ml_engine.vision.quality_gate import MuzzleQualityGate, QualityAssessmentResult

logger = logging.getLogger(__name__)


class BiometricInferenceService:
    """The biometric API is unavailable until a compatible trained checkpoint loads."""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._init_engine()
        return cls._instance

    def _init_engine(self) -> None:
        self.quality_gate = MuzzleQualityGate()
        self.detector = MuzzleDetector(target_size=model_config.input_size)
        self.clahe = CLAHEEnhancer(clip_limit=2.5)
        self.device = "cuda" if torch.cuda.is_available() and settings.USE_GPU else "cpu"
        self.net: Optional[CattleBiometricsNet] = None
        self.model_error: Optional[str] = None

        checkpoint = Path(settings.MODEL_WEIGHTS_PATH) if settings.MODEL_WEIGHTS_PATH else (
            path_config.weights_dir / "cattleprint_arcface_best.pt"
        )
        if not checkpoint.is_file():
            self.model_error = "No trained biometric checkpoint is configured."
            logger.warning(self.model_error)
        else:
            try:
                self.net = self._load_checkpoint(checkpoint)
            except Exception as error:
                self.net = None
                self.model_error = "The biometric checkpoint is incompatible or invalid."
                logger.exception("Unable to load the biometric checkpoint: %s", error)

        self.transform = transforms.Compose([
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ])

    def _load_checkpoint(self, checkpoint: Path) -> CattleBiometricsNet:
        payload = torch.load(checkpoint, map_location=self.device, weights_only=True)
        if isinstance(payload, dict) and "state_dict" in payload:
            payload = payload["state_dict"]
        elif isinstance(payload, dict) and "model_state_dict" in payload:
            payload = payload["model_state_dict"]
        if not isinstance(payload, dict) or not payload or not all(
            isinstance(key, str) and isinstance(value, torch.Tensor)
            for key, value in payload.items()
        ):
            raise ValueError("Checkpoint must contain a tensor state dictionary.")

        model = CattleBiometricsNet(
            num_classes=100,
            backbone_name="mobile_convnet",
            embedding_dim=model_config.embedding_dim,
            pretrained_backbone=False,
        ).to(self.device)
        expected = model.backbone.state_dict().keys()
        backbone_weights = {}
        for key, value in payload.items():
            normalized_key = key.removeprefix("module.")
            if normalized_key.startswith("backbone."):
                backbone_weights[normalized_key.removeprefix("backbone.")] = value
            elif normalized_key in expected:
                backbone_weights[normalized_key] = value

        model.backbone.load_state_dict(backbone_weights, strict=True)
        model.eval()
        return model

    @property
    def model_ready(self) -> bool:
        return self.net is not None

    def assess_quality(self, image_bgr: np.ndarray) -> QualityAssessmentResult:
        return self.quality_gate.assess_image(image_bgr)

    def process_and_extract_embedding(
        self, image_bytes: bytes, strict_quality: bool = False
    ) -> Tuple[QualityAssessmentResult, Optional[np.ndarray], Optional[List[float]]]:
        image_bgr = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
        if image_bgr is None:
            invalid = QualityAssessmentResult(
                is_valid=False,
                blur_score=0.0,
                brightness_score=0.0,
                contrast_score=0.0,
                reasons=["CORRUPT_OR_UNREADABLE_IMAGE"],
                message="Could not decode image bytes.",
            )
            return invalid, None, None

        quality = self.assess_quality(image_bgr)
        if strict_quality and not quality.is_valid:
            return quality, None, None

        try:
            cropped_roi, _ = self.detector.detect_roi(image_bgr)
            enhanced_crop = self.clahe.enhance(cropped_roi)
        except (cv2.error, ValueError) as error:
            invalid = QualityAssessmentResult(
                is_valid=False,
                blur_score=quality.blur_score,
                brightness_score=quality.brightness_score,
                contrast_score=quality.contrast_score,
                reasons=["MUZZLE_CROP_FAILED"],
                message="The muzzle could not be prepared. Center the muzzle and try again.",
            )
            logger.info("Muzzle crop failed: %s", error)
            return invalid, None, None

        # Quality checks remain usable for setup even before model weights are installed.
        if self.net is None:
            return quality, cropped_roi, None

        rgb_crop = cv2.cvtColor(enhanced_crop, cv2.COLOR_BGR2RGB)
        tensor_img = self.transform(Image.fromarray(rgb_crop)).unsqueeze(0).to(self.device)
        with torch.inference_mode():
            embedding = self.net(tensor_img).cpu().numpy()[0].tolist()
        return quality, cropped_roi, embedding


inference_service = BiometricInferenceService()
