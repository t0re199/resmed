"""``GET /api/nights`` and ``GET /api/nights/{date}``.

Dates are bound as strings so a malformed one is a 400 with a readable message (docs/api.md),
not FastAPI's 422.
"""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, HTTPException, Query

from resmed.api.dependencies import NightServiceDep
from resmed.api.schemas.night_detail_response import NightDetailResponse
from resmed.api.schemas.night_summary_response import NightSummaryResponse

router = APIRouter(prefix="/api", tags=["nights"])

HTTP_BAD_REQUEST = 400


def _parse_date(value: str, name: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise HTTPException(HTTP_BAD_REQUEST, f"invalid {name}: expected YYYY-MM-DD") from None


def _optional_date(value: str | None, name: str) -> date | None:
    return None if value is None else _parse_date(value, name)


@router.get("/nights", response_model=list[NightSummaryResponse])
def list_nights(
    service: NightServiceDep,
    from_: str | None = Query(None, alias="from"),
    to: str | None = None,
) -> list[NightSummaryResponse]:
    """Summaries of the nights with data, ascending; both bounds optional and inclusive."""
    summaries = service.summaries(_optional_date(from_, "from"), _optional_date(to, "to"))
    return [NightSummaryResponse.from_domain(s) for s in summaries]


@router.get("/nights/{night}", response_model=NightDetailResponse)
def get_night(
    service: NightServiceDep, night: str, step: int = Query(10, ge=2, le=300)
) -> NightDetailResponse:
    """One night in full; ``step`` is the series resolution in seconds."""
    return NightDetailResponse.from_domain(service.detail(_parse_date(night, "date"), step))
