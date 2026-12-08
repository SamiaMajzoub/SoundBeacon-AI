"""HTTP response for predicting a single clip."""

from pydantic import BaseModel, Field


class PredictResponse(BaseModel):
    label: str
    confidence: float = Field(ge=0, le=1)
    model_version: str
