"""Create Supabase clients from backend configuration."""

from fastapi import HTTPException, status
from supabase import Client, create_client

from app.core.config import get_settings


def create_auth_client() -> Client:
    """Return a request-scoped client using the project's publishable key."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_publishable_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is not configured on this backend.",
        )

    try:
        return create_client(settings.supabase_url, settings.supabase_publishable_key)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth configuration is invalid.",
        ) from None


def create_prediction_writer() -> Client:
    """Create a server-only client for saving predictions and recordings."""
    settings = get_settings()
    secret = settings.supabase_secret_key.strip()
    if (
        not settings.supabase_url
        or not settings.supabase_audio_bucket
        or not secret.startswith(("sb_secret_", "eyJ"))
        or secret == settings.supabase_publishable_key.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "prediction_storage_unavailable",
                "message": "Prediction storage requires a Supabase server key and audio bucket.",
            },
        )

    try:
        return create_client(settings.supabase_url, secret)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "prediction_storage_unavailable",
                "message": "Prediction storage configuration is invalid.",
            },
        ) from None
