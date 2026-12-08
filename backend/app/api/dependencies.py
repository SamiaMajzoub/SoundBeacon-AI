"""Authentication shared by protected API routes."""

import logging
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client
from supabase_auth.errors import AuthApiError
from supabase_auth.types import User

from app.services.supabase_client import create_auth_client

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(
    scheme_name="SupabaseBearer",
    description="Use the access_token returned by POST /api/v1/auth/login.",
    auto_error=False,
)


@dataclass(frozen=True)
class AuthenticatedSession:
    user: User
    access_token: str
    client: Client


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _auth_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Authentication service is temporarily unavailable.",
    )


def require_auth(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> AuthenticatedSession:
    """Verify a user's token with Supabase before allowing the request."""
    if credentials is None or not credentials.credentials.strip():
        raise _unauthorized("Bearer access token is required.")

    access_token = credentials.credentials
    client = create_auth_client()
    try:
        result = client.auth.get_user(access_token)
    except AuthApiError as exc:
        if exc.status == 429 or (exc.status is not None and exc.status >= 500):
            raise _auth_unavailable() from None
        raise _unauthorized("Access token is invalid or expired.") from None
    except Exception as exc:
        logger.warning("Supabase Auth token validation failed (%s).", type(exc).__name__)
        raise _auth_unavailable() from None

    if result is None or result.user is None:
        raise _unauthorized("Access token is invalid or expired.")

    return AuthenticatedSession(user=result.user, access_token=access_token, client=client)
