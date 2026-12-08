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
