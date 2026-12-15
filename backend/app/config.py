from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "NetPulse Network Observability Platform"
    app_version: str = "1.0.0"
    environment: str = "development"
    database_url: str = "sqlite:///./netpulse.db"
    redis_url: str = ""
    cors_origins: str = "*"
    collection_interval_seconds: int = 5
    enable_background_collector: bool = True

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def normalized_database_url(self) -> str:
        """Normalize Render's postgres:// scheme to postgresql:// for SQLAlchemy 2.0."""
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql://" + url[len("postgres://") :]
        return url

    @property
    def cors_origin_list(self) -> List[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
