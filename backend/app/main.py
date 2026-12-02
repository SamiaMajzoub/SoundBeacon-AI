"""FastAPI application entry point."""

from fastapi import FastAPI

from app.api.v1.router import api_router

app = FastAPI(
    title="SoundBeacon Backend API",
    description="Backend API for the SoundBeacon audio recognition application.",
    version="0.1.0",
)

app.include_router(api_router)
