"""Environment-backed backend settings."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_audio_bucket: str = "soundbeacon-audio"
    supabase_secret_key: str = ""
    yamnet_extractor_dir: Path | None = None
    max_upload_bytes: int = Field(default=10 * 1024 * 1024, gt=0)
    max_clip_duration_seconds: int = Field(default=30, gt=0)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        env_ignore_empty=True,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
