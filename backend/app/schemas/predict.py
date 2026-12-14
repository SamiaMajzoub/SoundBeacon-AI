"""HTTP schemas for predictions and user feedback."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, StrictBool

SoundLabel = Literal[
    "siren",
    "fire_alarm",
    "glass_breaking",
    "baby_crying",
    "door_knock",
    "doorbell",
    "background",
]


class PredictResponse(BaseModel):
    prediction_id: UUID
    label: str
    confidence: float = Field(ge=0, le=1)
    model_version: str


class PredictionFeedbackRequest(BaseModel):
    is_correct: StrictBool
    correct_label: SoundLabel | None


class PredictionFeedbackResponse(PredictionFeedbackRequest):
    prediction_id: UUID
