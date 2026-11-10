"""``GET /api/flow``."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter

from resmed.api.dependencies import FlowServiceDep
from resmed.api.schemas.flow_response import FlowResponse

router = APIRouter(prefix="/api", tags=["flow"])


@router.get("/flow", response_model=FlowResponse)
def get_flow(service: FlowServiceDep, start: datetime, end: datetime) -> FlowResponse:
    """Raw 25 Hz flow and pressure between two instants (``Z`` or offset; naive = UTC)."""
    return FlowResponse.from_domain(service.window(start, end))
