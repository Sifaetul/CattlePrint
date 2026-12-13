"""Public readiness check without disclosing model paths or data."""

from fastapi import APIRouter, Response
from sqlalchemy import text

from backend.app.core.config import settings
from backend.app.core.database import engine
from backend.app.services.inference_service import inference_service

router = APIRouter()


@router.get("/health")
async def health_check(response: Response):
    database_ready = False
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
        database_ready = True
    except Exception:
        database_ready = False

    storage_ready = settings.UPLOAD_DIR.is_dir() and settings.CROPPED_DIR.is_dir()
    model_ready = inference_service.model_ready
    configured_token = settings.API_ACCESS_TOKEN
    auth_ready = bool(
        configured_token
        and len(configured_token.get_secret_value()) >= 32
    ) or settings.DEBUG
    ready = database_ready and storage_ready and model_ready and auth_ready
    response.status_code = 200 if ready else 503
    return {
        "status": "ready" if ready else "degraded",
        "service": settings.PROJECT_NAME,
        "database_ready": database_ready,
        "storage_ready": storage_ready,
        "model_ready": model_ready,
        "auth_ready": auth_ready,
    }
