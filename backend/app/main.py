"""FastAPI application entry point."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from threading import Lock

from fastapi import FastAPI

from app.api.v1.router import api_router
from app.api.v1.routes.predict import router as prediction_router
from app.core.config import get_settings

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.predictor = None
    app.state.prediction_lock = Lock()
    try:
        from app.services.yamnet_predictor import DEFAULT_EXTRACTOR_DIR, YamnetPredictor

        predictor = YamnetPredictor(get_settings().yamnet_extractor_dir or DEFAULT_EXTRACTOR_DIR)
        predictor.warm_up()
    except Exception:
        logger.exception("Prediction model initialization failed.")
    else:
        app.state.predictor = predictor
    yield


app = FastAPI(
    title="SoundBeacon Backend API",
    description="Backend API for the SoundBeacon audio recognition application.",
    version="0.1.0",
    lifespan=lifespan,
)

app.include_router(api_router)
app.include_router(prediction_router)
