"""Classify one uploaded audio clip."""

import logging

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile

from app.api.dependencies import require_auth
from app.core.config import get_settings
from app.schemas.predict import PredictResponse
from app.services.audio_errors import (
    AudioDecoderUnavailable,
    AudioInputError,
    UnsupportedAudioError,
)

router = APIRouter(tags=["predictions"])
logger = logging.getLogger(__name__)


def _prediction_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={"code": "model_not_ready", "message": "The prediction model is unavailable."},
    )


@router.get("/ready")
def get_readiness(request: Request) -> dict[str, str]:
    if request.app.state.predictor is None:
        raise _prediction_unavailable()
    return {"status": "ready"}


@router.post(
    "/predict",
    dependencies=[Depends(require_auth)],
    response_model=PredictResponse,
    max_body_size=get_settings().max_upload_bytes,
    form_limits={"max_files": 1, "max_fields": 0},
    responses={
        400: {"description": "Malformed multipart body or extra parts."},
        401: {"description": "Missing, invalid, or expired Supabase access token."},
        413: {"description": "Multipart body exceeds the upload limit."},
        415: {"description": "Unsupported audio format or encoding."},
        422: {"description": "Missing audio, invalid audio, or duration outside the limit."},
        503: {"description": "Authentication, model, or audio decoder unavailable, or prediction busy."},
    },
)
def predict(request: Request, audio: UploadFile) -> PredictResponse:
    predictor = request.app.state.predictor
    if predictor is None:
        raise _prediction_unavailable()
    if audio.size == 0:
        raise HTTPException(
            status_code=422,
            detail={"code": "invalid_audio", "message": "The audio file is empty."},
        )

    lock = request.app.state.prediction_lock
    if not lock.acquire(blocking=False):
        raise HTTPException(
            status_code=503,
            detail={"code": "prediction_busy", "message": "Try again shortly."},
            headers={"Retry-After": "1"},
        )
    try:
        result = predictor.predict_file(
            audio.file, max_seconds=get_settings().max_clip_duration_seconds
        )
    except AudioInputError as exc:
        raise HTTPException(
            status_code=415 if isinstance(exc, UnsupportedAudioError) else 422,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except AudioDecoderUnavailable as exc:
        logger.warning("The fallback audio decoder is unavailable.")
        raise HTTPException(
            status_code=503,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except Exception as exc:
        logger.exception("Prediction failed.")
        raise HTTPException(
            status_code=500,
            detail={"code": "prediction_failed", "message": "Audio prediction failed."},
        ) from exc
    finally:
        lock.release()

    return PredictResponse(
        label=result.label,
        confidence=result.confidence,
        model_version=result.model_version,
    )
