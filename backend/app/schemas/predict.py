"""HTTP response for predicting a single clip."""

from uuid import UUID

from pydantic import BaseModel, Field


class PredictResponse(BaseModel):
    prediction_id: UUID
    label: str
    confidence: float = Field(ge=0, le=1)
    model_version: str
