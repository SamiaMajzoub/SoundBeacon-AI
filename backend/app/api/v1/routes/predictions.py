"""Feedback routes for saved predictions."""

import logging
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import AuthenticatedSession, require_auth
from app.schemas.predict import PredictionFeedbackRequest, PredictionFeedbackResponse

router = APIRouter(prefix="/api/v1/predictions", tags=["predictions"])
logger = logging.getLogger(__name__)


@router.post(
    "/{prediction_id}/feedback",
    response_model=PredictionFeedbackResponse,
    responses={
        401: {"description": "Missing, invalid, or expired access token."},
        404: {"description": "Prediction does not exist or is owned by someone else."},
        503: {"description": "Feedback storage is unavailable."},
    },
)
def submit_feedback(
    prediction_id: UUID,
    payload: PredictionFeedbackRequest,
    session: Annotated[AuthenticatedSession, Depends(require_auth)],
) -> PredictionFeedbackResponse:
    client = session.client
    try:
        # Forward the user token so the update also runs under Supabase RLS.
        client.postgrest.auth(session.access_token)
        result = (
            client.table("predictions")
            .update(payload.model_dump())
            .eq("id", str(prediction_id))
            .eq("user_id", str(session.user.id))
            .select("is_correct,correct_label")
            .execute()
        )
    except Exception as exc:
        logger.warning("Prediction feedback update failed (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Prediction feedback is temporarily unavailable.",
        ) from None

    if not result.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prediction not found.")

    return PredictionFeedbackResponse(prediction_id=prediction_id, **result.data[0])
