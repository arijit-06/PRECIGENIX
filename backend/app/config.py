from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

# Load backend/.env with override=True so an unrelated system DATABASE_URL does not mask it
_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
if _ENV_FILE.exists():
    load_dotenv(_ENV_FILE, override=True)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = (
        "postgresql+psycopg://postgres:password@localhost:5432/between_visits"
    )
    JWT_SECRET: str = "dev-jwt-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 720
    SERVER_HASH_SECRET: str = "dev-hash-secret-change-in-production"
    LINK_TOKEN_SECRET: str = "dev-link-secret-change-in-production"
    LINK_TOKEN_EXPIRE_MINUTES: int = 10

    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    ALLOW_ORIGIN_REGEX: str = r"^https://.*\.vercel\.app$"

    # Environment & startup controls
    ENVIRONMENT: str = "development"  # development | production
    AUTO_SEED: bool = True
    AUTO_CREATE_TABLES: bool = False

    # LLM configuration: gemini | openai | ollama | none (deterministic fallback)
    LLM_PROVIDER: str = "gemini"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "gemini-2.0-flash"
    LLM_TIMEOUT_SECONDS: float = 60.0
    OLLAMA_BASE_URL: str = "http://localhost:11434"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
