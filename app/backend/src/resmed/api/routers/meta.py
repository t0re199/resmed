"""``GET /api/meta`` and ``POST /api/reload``."""

from __future__ import annotations

from fastapi import APIRouter

from resmed.api.dependencies import MetaServiceDep
from resmed.api.schemas.meta_response import MetaResponse

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/meta", response_model=MetaResponse)
def get_meta(service: MetaServiceDep) -> MetaResponse:
    """Device identity, the nights with data and the clock configuration."""
    return MetaResponse.from_domain(service.meta())


@router.post("/reload", response_model=MetaResponse)
def reload(service: MetaServiceDep) -> MetaResponse:
    """Re-scan the data folder (e.g. after copying a fresh SD card dump)."""
    return MetaResponse.from_domain(service.reload())
