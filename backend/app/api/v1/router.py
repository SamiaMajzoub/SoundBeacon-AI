"""Route registration for the version 1 API."""

from fastapi import APIRouter

from app.api.v1.routes import auth, health, predictions

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(auth.router)
api_router.include_router(predictions.router)
