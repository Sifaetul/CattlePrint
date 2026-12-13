"""Train a local muzzle embedding model from an operator-curated dataset."""

import argparse
from pathlib import Path
from typing import List, Optional, Tuple

import cv2
import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

from ml_engine.config import model_config, path_config
from ml_engine.evaluation.metrics import BiometricEvaluator
from ml_engine.models.cattle_biometrics_net import CattleBiometricsNet
from ml_engine.vision.clahe_enhancer import CLAHEEnhancer

_IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}


class CattleMuzzleDataset(Dataset):
    def __init__(self, samples: List[Tuple[str, int]], transform=None, apply_clahe: bool = True):
        self.samples = samples
        self.transform = transform
        self.clahe = CLAHEEnhancer() if apply_clahe else None

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, index):
        image_path, label = self.samples[index]
        with Image.open(image_path) as source:
            image = source.convert("RGB")
        if self.clahe is not None:
            rgb = np.asarray(image)
            bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
            image = Image.fromarray(cv2.cvtColor(self.clahe.enhance(bgr), cv2.COLOR_BGR2RGB))
        tensor = self.transform(image) if self.transform else transforms.ToTensor()(image)
        return tensor, torch.tensor(label, dtype=torch.long)


def build_samples_list(data_dir: Path) -> Tuple[List[Tuple[str, int]], int]:
    """Read a directory arranged as one folder per cattle identity."""
    data_dir = Path(data_dir)
    if not data_dir.is_dir():
        raise FileNotFoundError(f"Dataset directory not found: {data_dir}")

    class_dirs = sorted(path for path in data_dir.iterdir() if path.is_dir())
    classes = [path for path in class_dirs if any(file.suffix.lower() in _IMAGE_SUFFIXES for file in path.iterdir() if file.is_file())]
    class_to_idx = {path.name: index for index, path in enumerate(classes)}
    samples = []
    for class_dir in classes:
        for image in sorted(class_dir.iterdir()):
            if image.is_file() and image.suffix.lower() in _IMAGE_SUFFIXES:
                samples.append((str(image), class_to_idx[class_dir.name]))
    return samples, len(classes)


def _embedding_set(model, samples, transform, batch_size, device):
    dataset = CattleMuzzleDataset(samples, transform=transform, apply_clahe=True)
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=False)
    vectors, labels = [], []
    model.eval()
    with torch.inference_mode():
        for images, batch_labels in loader:
            vectors.append(model(images.to(device)).cpu().numpy())
            labels.append(batch_labels.numpy())
    return np.concatenate(vectors), np.concatenate(labels)


def _verification_scores(embeddings: np.ndarray, labels: np.ndarray):
    genuine, impostor = [], []
    for first in range(len(labels)):
        for second in range(first + 1, len(labels)):
            score = float(np.dot(embeddings[first], embeddings[second]))
            (genuine if labels[first] == labels[second] else impostor).append(score)
    return np.asarray(genuine), np.asarray(impostor)


def train_cattle_model(
    data_dir: Path,
    validation_dir: Optional[Path] = None,
    num_epochs: int = 5,
    batch_size: int = 8,
    learning_rate: float = 1e-4,
    device: str = "cpu",
):
    samples, num_classes = build_samples_list(data_dir)
    if num_classes < 2 or len(samples) < 2:
        raise ValueError("Training needs images from at least two cattle identities.")

    train_transform = transforms.Compose([
        transforms.Resize(model_config.input_size),
        transforms.RandomHorizontalFlip(p=0.5),
        transforms.RandomRotation(degrees=10),
        transforms.ColorJitter(brightness=0.1, contrast=0.1),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    validation_transform = transforms.Compose([
        transforms.Resize(model_config.input_size),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    dataset = CattleMuzzleDataset(samples, transform=train_transform, apply_clahe=True)
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=True)
    model = CattleBiometricsNet(
        num_classes=num_classes,
        backbone_name="mobile_convnet",
        embedding_dim=model_config.embedding_dim,
        pretrained_backbone=False,
    ).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate, weight_decay=1e-4)
    criterion = nn.CrossEntropyLoss()

    for epoch in range(num_epochs):
        model.train()
        total_loss = 0.0
        total_samples = 0
        for images, labels in loader:
            images, labels = images.to(device), labels.to(device)
            optimizer.zero_grad(set_to_none=True)
            logits = model(images, labels)
            loss = criterion(logits, labels)
            loss.backward()
            optimizer.step()
            total_loss += loss.item() * images.size(0)
            total_samples += images.size(0)
        print(f"Epoch {epoch + 1}/{num_epochs}: training loss {total_loss / total_samples:.4f}")

    metrics = {
        "training_examples": len(samples),
        "training_cattle": num_classes,
        "validation": "not run; provide --validation-dir to evaluate held-out images",
    }
    if validation_dir is not None:
        validation_samples, validation_classes = build_samples_list(validation_dir)
        if validation_classes >= 2 and validation_samples:
            embeddings, labels = _embedding_set(
                model, validation_samples, validation_transform, batch_size, device
            )
            genuine, impostor = _verification_scores(embeddings, labels)
            if len(genuine) and len(impostor):
                metrics["held_out_verification"] = BiometricEvaluator.calculate_far_frr_eer(genuine, impostor)
            else:
                metrics["validation"] = "not enough same-cattle and different-cattle image pairs"
        else:
            metrics["validation"] = "not enough held-out cattle identities"

    path_config.weights_dir.mkdir(parents=True, exist_ok=True)
    weights_file = path_config.weights_dir / "cattleprint_arcface_best.pt"
    torch.save(model.state_dict(), weights_file)
    print(f"Saved checkpoint: {weights_file}")
    print("Validation numbers do not establish field accuracy or suitability for financial decisions.")
    return model, metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train CattlePrint from a curated local dataset.")
    parser.add_argument("--data-dir", required=True, type=Path, help="Training folder containing one folder per cow")
    parser.add_argument("--validation-dir", type=Path, help="Held-out images arranged by cow identity")
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
    arguments = parser.parse_args()
    train_cattle_model(
        arguments.data_dir,
        validation_dir=arguments.validation_dir,
        num_epochs=arguments.epochs,
        batch_size=arguments.batch_size,
        device=arguments.device,
    )
