"""Request and response models for authentication routes."""

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.predict import SoundLabel


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name must not be blank.")
        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AuthUser(BaseModel):
    id: str
    name: str
    email: str | None = None


class PredictionHistoryItem(BaseModel):
    id: str
    created_at: datetime
    client_recorded_at: datetime | None = None
    label: str | None = None
    confidence: float
    detected: bool
    should_alert: bool
    model_version: str
    confidence_threshold: float | None = None
    audio_storage_path: str | None = None
    audio_duration_seconds: float | None = None
    audio_mime_type: str | None = None
    audio_size_bytes: int | None = None
    is_correct: bool | None = None
    correct_label: SoundLabel | None = None


class AuthMeResponse(BaseModel):
    user: AuthUser
    history: list[PredictionHistoryItem]
    limit: int
    offset: int
    has_more: bool


class AuthResponse(BaseModel):
    user: AuthUser
    access_token: str | None = None
    refresh_token: str | None = None
    expires_in: int | None = None
    token_type: str = "bearer"
    email_confirmation_required: bool = False
