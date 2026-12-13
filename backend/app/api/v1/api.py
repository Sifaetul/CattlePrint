"""
API v1 Router Aggregator.
"""

from fastapi import APIRouter, Depends
from backend.app.api.v1.endpoints import health, farms, cattle, biometrics
from backend.app.core.security import require_api_token

api_router = APIRouter()

api_router.include_router(health.router, tags=["Health"])
api_router.include_router(
    farms.router,
    prefix="/farms",
    tags=["Farms"],
    dependencies=[Depends(require_api_token)],
)
api_router.include_router(
    cattle.router,
    prefix="/cattle",
    tags=["Cattle"],
    dependencies=[Depends(require_api_token)],
)
api_router.include_router(
    biometrics.router,
    prefix="/biometrics",
    tags=["Biometrics"],
    dependencies=[Depends(require_api_token)],
)
