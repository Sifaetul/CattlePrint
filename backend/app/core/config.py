"""
CattlePrint Backend Configuration (Pydantic Settings).
"""

from pathlib import Path
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "CattlePrint Biometric Service"
    API_V1_STR: str = "/api/v1"
    DEBUG: bool = False
    API_ACCESS_TOKEN: SecretStr | None = None
    CORS_ORIGINS: list[str] = Field(default_factory=list)
    MAX_UPLOAD_BYTES: int = 20 * 1024 * 1024
    MAX_IMAGE_PIXELS: int = 24_000_000
    MAX_REQUEST_BODY_BYTES: int = 21 * 1024 * 1024

    # Database: Supports SQLite (for zero-setup dev & automated testing) and PostgreSQL with pgvector
    DATABASE_URL: str = "sqlite+aiosqlite:///./cattleprint.db"

    # Biometric Matching Threshold (0.0 to 1.0)
    # These are provisional operating thresholds, not measured accuracy claims.
    SIMILARITY_THRESHOLD: float = 0.72
    BORDERLINE_THRESHOLD: float = 0.60

    # Storage paths
    STORAGE_DIR: Path = Path("./storage")
    UPLOAD_DIR: Path = STORAGE_DIR / "uploads"
    CROPPED_DIR: Path = STORAGE_DIR / "cropped"

    # Model settings
    MODEL_WEIGHTS_PATH: str | None = None
    USE_GPU: bool = False

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()

# Ensure storage directories exist
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.CROPPED_DIR.mkdir(parents=True, exist_ok=True)
