"""``NightSummary`` (``GET /api/nights``, and inside ``NightDetail``)."""

from __future__ import annotations

from dataclasses import asdict
from datetime import date
from typing import Self

from resmed.api.schemas.camel_model import CamelModel, UtcInstant
from resmed.domain.night_summary import NightSummary


class PercentilesResponse(CamelModel):
    p50: float | None
    p95: float | None
    max: float | None


class EventCountsResponse(CamelModel):
    obstructive: int
    central: int
    hypopnea: int
    unclassified: int


class TherapySettingsResponse(CamelModel):
    mode: str | None
    min_pressure: float | None
    max_pressure: float | None
    epr_level: float | None


class NightSummaryResponse(CamelModel):
    date: date
    start: UtcInstant
    end: UtcInstant
    usage_minutes: float
    in_bed_minutes: float
    sleep_minutes: float
    awake_minutes: float
    mask_off_minutes: float
    sleep_efficiency: float | None
    awakenings: int
    mask_off_count: int
    sessions: int
    events: EventCountsResponse
    csr_minutes: float
    ahi: float
    oai: float
    cai: float
    hi: float
    uai: float
    device_ahi: float | None
    leak: PercentilesResponse
    pressure: PercentilesResponse
    resp_rate: PercentilesResponse
    tidal_volume: PercentilesResponse
    minute_vent: PercentilesResponse
    flow_limitation: PercentilesResponse
    snore: PercentilesResponse
    settings: TherapySettingsResponse | None

    @classmethod
    def from_domain(cls, summary: NightSummary) -> Self:
        """Field names match the domain one-to-one (nested records included)."""
        return cls.model_validate(asdict(summary))
