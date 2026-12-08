"""Persist a prediction and its original audio, using server credentials."""

from __future__ import annotations

import logging
from pathlib import PurePath
from typing import TYPE_CHECKING, BinaryIO
from uuid import UUID, uuid4

import httpx
from postgrest.exceptions import APIError
from storage3.exceptions import StorageApiError
from supabase import Client

if TYPE_CHECKING:
    from app.services.yamnet_predictor import Prediction

logger = logging.getLogger(__name__)

RECORDING_TYPES = {
    ".3gp": "audio/3gpp",
    ".aac": "audio/aac",
    ".aif": "audio/aiff",
    ".aiff": "audio/aiff",
    ".amr": "audio/amr",
    ".caf": "audio/x-caf",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".mp4": "audio/mp4",
    ".oga": "audio/ogg",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
    ".wav": "audio/wav",
    ".webm": "audio/webm",
    ".wma": "audio/x-ms-wma",
}


class PredictionSaveError(RuntimeError):
    """The recording and prediction could not be saved together."""


def _bucket_is_private(client: Client, bucket_name: str) -> bool:
    # A bucket created by SQL can have a null owner, which some SDK versions
    # reject when parsing bucket metadata. Only the public flag is needed here.
    get = client.options.httpx_client.get if client.options.httpx_client else httpx.get
    response = get(
        str(client.storage_url.joinpath("bucket", bucket_name)),
        headers=client.options.headers,
        timeout=10,
    )
    response.raise_for_status()
    return response.json().get("public") is False


def _delete_unlinked_recording(client: Client, bucket_name: str, path: str) -> None:
    try:
        client.storage.from_(bucket_name).remove([path])
    except Exception as exc:
        logger.error("Could not remove unlinked recording %s (%s).", path, type(exc).__name__)


def _prediction_exists(client: Client, prediction_id: str, path: str) -> bool | None:
    try:
        match = (
            client.table("predictions")
            .select("id")
            .eq("id", prediction_id)
            .eq("audio_storage_path", path)
            .limit(1)
            .execute()
        )
    except Exception:
        return None
    return bool(match.data)


def save_prediction(
    client: Client,
    *,
    user_id: str,
    bucket_name: str,
    prediction: Prediction,
    audio: BinaryIO,
    filename: str | None,
) -> UUID:
    """Upload original bytes and record the result for the authenticated user."""
    prediction_id = uuid4()
    owner = str(UUID(user_id))
    extension = PurePath(filename or "").suffix.lower()
    if extension not in RECORDING_TYPES:
        extension = ".bin"
    content_type = RECORDING_TYPES.get(extension, "application/octet-stream")
    # Keep the first folder aligned with the user's Storage RLS policy.
    path = f"{owner}/{prediction_id}{extension}"

    try:
        private_bucket = _bucket_is_private(client, bucket_name)
        audio.seek(0)
        recording = audio.read()
    except Exception as exc:
        logger.warning("Could not prepare recording %s (%s).", prediction_id, type(exc).__name__)
        raise PredictionSaveError("Could not access the audio bucket or read the recording.") from exc
    if not private_bucket:
        raise PredictionSaveError("Configure a private Supabase audio bucket.")

    try:
        client.storage.from_(bucket_name).upload(
            path, recording, file_options={"content-type": content_type, "upsert": "false"}
        )
    except StorageApiError as exc:
        logger.warning("Recording upload rejected for %s (status %s).", prediction_id, exc.status)
        raise PredictionSaveError("Could not upload the recording to Supabase Storage.") from exc
    except Exception as exc:
        # A transport error can leave an object behind even when no response arrived.
        _delete_unlinked_recording(client, bucket_name, path)
        raise PredictionSaveError("Could not upload the recording to Supabase Storage.") from exc

    row = {
        "id": str(prediction_id),
        "user_id": owner,
        "label": prediction.label,
        "confidence": prediction.confidence,
        "model_version": prediction.model_version,
        "detected": prediction.label != "background",
        "audio_storage_path": path,
        "audio_duration_seconds": prediction.audio_duration_seconds,
        "audio_mime_type": content_type,
        "audio_size_bytes": len(recording),
    }

    try:
        client.table("predictions").insert(row, returning="minimal").execute()
    except Exception as exc:
        saved = _prediction_exists(client, str(prediction_id), path)
        if saved:
            return prediction_id

        # Only clean up a confirmed rejection. A timed-out insert may still commit.
        code = str(exc.code) if isinstance(exc, APIError) else ""
        if saved is False and code.startswith(("22", "23", "42", "PGRST1", "PGRST2")):
            _delete_unlinked_recording(client, bucket_name, path)
        else:
            logger.warning("Prediction %s save outcome is uncertain; retained %s.", prediction_id, path)
        raise PredictionSaveError("Could not save the prediction in Supabase.") from exc

    return prediction_id
