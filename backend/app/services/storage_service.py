"""
Storage Service for securely persisting raw and cropped muzzle images.
"""

import uuid
import os
from pathlib import Path
import cv2
import numpy as np
import aiofiles
from backend.app.core.config import settings


class StorageService:
    def __init__(self):
        self.upload_dir = settings.UPLOAD_DIR
        self.cropped_dir = settings.CROPPED_DIR
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        self.cropped_dir.mkdir(parents=True, exist_ok=True)
        if os.name != "nt":
            os.chmod(self.upload_dir, 0o700)
            os.chmod(self.cropped_dir, 0o700)

    async def save_raw_image(self, file_bytes: bytes) -> Path:
        """Saves normalized JPEG bytes using a random name with no cattle details."""
        unique_name = f"{uuid.uuid4().hex}.jpg"
        file_path = self.upload_dir / unique_name
        async with aiofiles.open(file_path, "wb") as f:
            await f.write(file_bytes)
        return file_path

    def save_cropped_muzzle(self, cropped_bgr: np.ndarray) -> Path:
        """Saves the crop using a random name with no cattle details."""
        unique_name = f"{uuid.uuid4().hex}.jpg"
        file_path = self.cropped_dir / unique_name
        if not cv2.imwrite(str(file_path), cropped_bgr):
            raise OSError("Unable to write the processed image.")
        return file_path


storage_service = StorageService()
