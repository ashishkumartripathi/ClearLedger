from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent
PROJECT_ROOT = BASE_DIR.parent


class Settings(BaseSettings):
    """Application configuration for ClearLedger."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ClearLedger"
    api_v1_prefix: str = "/api/v1"
    database_url: str = f"sqlite:///{(BASE_DIR / 'clearledger.db').as_posix()}"
    artifacts_dir: Path = BASE_DIR / "artifacts"
    frontend_dist_dir: Path = PROJECT_ROOT / "frontend" / "dist"
    default_user_id: int = 1
    default_currency: str = "INR"
    confidence_threshold: float = 0.78
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]


DISCLAIMER_TEXT = (
    "Informational notice based on your own transaction history — not financial advice."
)

settings = Settings()
