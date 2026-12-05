"""Email/password registration and login backed by Supabase Auth."""

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase_auth.errors import AuthApiError

from app.schemas.auth import (
    AuthMeResponse,
    AuthResponse,
    AuthUser,
    LoginRequest,
    PredictionHistoryItem,
    RegisterRequest,
)
from app.services.supabase_client import create_auth_client

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
bearer_scheme = HTTPBearer(auto_error=False)


def _public_user(user, fallback_name: str = "") -> AuthUser:
    metadata = getattr(user, "user_metadata", None) or {}
    return AuthUser(
        id=str(user.id),
        name=str(metadata.get("name") or fallback_name),
        email=getattr(user, "email", None),
    )


def _auth_response(user, session, fallback_name: str = "") -> AuthResponse:
    return AuthResponse(
        user=_public_user(user, fallback_name=fallback_name),
        access_token=getattr(session, "access_token", None),
        refresh_token=getattr(session, "refresh_token", None),
        expires_in=getattr(session, "expires_in", None),
        email_confirmation_required=session is None,
    )


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    responses={status.HTTP_202_ACCEPTED: {"model": AuthResponse}},
)
def register(payload: RegisterRequest, response: Response) -> AuthResponse:
    """Create an account through Supabase Auth; profile creation is handled by DB trigger."""
    client = create_auth_client()
    try:
        result = client.auth.sign_up(
            {
                "email": str(payload.email).strip().lower(),
                "password": payload.password,
                "options": {"data": {"name": payload.name}},
            }
        )
    except AuthApiError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registration could not be completed. Check the details or try signing in.",
        ) from None
    except Exception as exc:
        logger.warning("Supabase Auth registration failed (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        ) from None

    if result.user is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Authentication service returned no user.",
        )

    if result.session is None:
        response.status_code = status.HTTP_202_ACCEPTED

    return _auth_response(result.user, result.session, fallback_name=payload.name)


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest) -> AuthResponse:
    """Sign in with email/password through Supabase Auth."""
    client = create_auth_client()
    try:
        result = client.auth.sign_in_with_password(
            {"email": str(payload.email).strip().lower(), "password": payload.password}
        )
    except AuthApiError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password is incorrect, or the email is not confirmed.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    except Exception as exc:
        logger.warning("Supabase Auth login failed (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        ) from None

    if result.user is None or result.session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password is incorrect, or the email is not confirmed.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return _auth_response(result.user, result.session)


@router.get("/me", response_model=AuthMeResponse)
def get_me(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> AuthMeResponse:
    """Validate the bearer token and return the user with their own history."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Bearer access token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    client = create_auth_client()
    try:
        result = client.auth.get_user(credentials.credentials)
    except AuthApiError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token is invalid or expired.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    except Exception as exc:
        logger.warning("Supabase Auth token validation failed (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        ) from None

    if result.user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token is invalid or expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Forward the verified user's JWT so Supabase applies the authenticated role
    # and the predictions table's RLS policy to this query.
    client.postgrest.auth(credentials.credentials)
    try:
        history_result = (
            client.table("predictions")
            .select(
                "id,created_at,client_recorded_at,label,confidence,detected,"
                "should_alert,model_version,confidence_threshold,audio_storage_path,"
                "audio_duration_seconds,audio_mime_type,audio_size_bytes"
            )
            .eq("user_id", str(result.user.id))
            .order("created_at", desc=True)
            .range(offset, offset + limit)
            .execute()
        )
    except Exception as exc:
        logger.warning("Supabase user history query failed (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="User history is temporarily unavailable.",
        ) from None

    rows = history_result.data or []
    has_more = len(rows) > limit
    page = rows[:limit]
    return AuthMeResponse(
        user=_public_user(result.user),
        history=[PredictionHistoryItem.model_validate(row) for row in page],
        limit=limit,
        offset=offset,
        has_more=has_more,
    )
