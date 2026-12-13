"""Small model and image-pipeline checks; these do not measure cattle recognition."""

import cv2
import numpy as np
import torch

from ml_engine.models.cattle_biometrics_net import CattleBiometricsNet
from ml_engine.vision.clahe_enhancer import CLAHEEnhancer
from ml_engine.vision.detector import MuzzleDetector
from ml_engine.vision.quality_gate import MuzzleQualityGate


def _patterned_image(size: int = 250) -> np.ndarray:
    y, x = np.indices((size, size))
    pattern = (((x // 7 + y // 7) % 2) * 205 + 25).astype(np.uint8)
    return np.repeat(pattern[:, :, None], 3, axis=2)


def test_quality_gate_flags_blur_and_dark_images():
    gate = MuzzleQualityGate()
    sharp = _patterned_image()
    assert gate.assess_image(sharp).is_valid

    blurred = cv2.GaussianBlur(sharp, (35, 35), 0)
    assert "MOTION_BLUR" in gate.assess_image(blurred).reasons

    dark = np.zeros((250, 250, 3), dtype=np.uint8)
    assert "UNDEREXPOSED_DARK" in gate.assess_image(dark).reasons


def test_quality_gate_rejects_small_images():
    result = MuzzleQualityGate().assess_image(_patterned_image(120))
    assert result.is_valid is False
    assert "LOW_RESOLUTION" in result.reasons


def test_clahe_and_crop_keep_expected_image_shape():
    image = _patterned_image(400)
    enhanced = CLAHEEnhancer(clip_limit=2.0).enhance(image)
    crop, bounds = MuzzleDetector(target_size=(224, 224)).detect_roi(enhanced)
    assert enhanced.shape == image.shape
    assert crop.shape == (224, 224, 3)
    assert bounds[2] > 0 and bounds[3] > 0


def test_model_embedding_has_expected_dimension_and_unit_norm():
    model = CattleBiometricsNet(
        num_classes=2,
        backbone_name="mobile_convnet",
        embedding_dim=512,
        pretrained_backbone=False,
    ).eval()
    with torch.inference_mode():
        embedding = model(torch.zeros(1, 3, 224, 224))
    assert embedding.shape == (1, 512)
    torch.testing.assert_close(torch.linalg.vector_norm(embedding, dim=1), torch.ones(1), rtol=1e-4, atol=1e-4)
