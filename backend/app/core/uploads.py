"""Bound and normalize untrusted image uploads before computer-vision work."""

from io import BytesIO

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from backend.app.core.config import settings

_ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "application/octet-stream"}


async def read_normalized_image(upload: UploadFile) -> bytes:
    content_type = (upload.content_type or "").split(";", maxsplit=1)[0].lower()
    if content_type not in _ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP image.")

    source = await upload.read(settings.MAX_UPLOAD_BYTES + 1)
    if len(source) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image files must be 20 MB or smaller.")
    if not source:
        raise HTTPException(status_code=400, detail="The uploaded image is empty.")

    try:
        with Image.open(BytesIO(source)) as image:
            if image.format not in _ALLOWED_FORMATS:
                raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP image.")
            width, height = image.size
            if width < 1 or height < 1 or width * height > settings.MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="The image dimensions are too large.")
            image.verify()

        with Image.open(BytesIO(source)) as image:
            normalized = ImageOps.exif_transpose(image).convert("RGB")
            output = BytesIO()
            normalized.save(output, format="JPEG", quality=90, optimize=True)
            return output.getvalue()
    except HTTPException:
        raise
    except (Image.DecompressionBombError, UnidentifiedImageError, OSError, ValueError) as error:
        raise HTTPException(status_code=400, detail="The uploaded image could not be read.") from error
