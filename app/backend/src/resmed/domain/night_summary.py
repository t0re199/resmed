"""Per-night statistics (``NightSummary`` in docs/api.md); start/end are UTC instants."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime


@dataclass(frozen=True, kw_only=True)
class Percentiles:
    p50: float | None
    p95: float | None
    max: float | None


@dataclass(frozen=True, kw_only=True)
class EventCounts:
    obstructive: int
    central: int
    hypopnea: int
    unclassified: int


@dataclass(frozen=True, kw_only=True)
class TherapySettings:
    mode: str | None
    min_pressure: float | None
    max_pressure: float | None
    epr_level: float | None


@dataclass(frozen=True, kw_only=True)
class NightSummary:
    date: date
    start: datetime
    end: datetime
    usage_minutes: float
    in_bed_minutes: float
    sleep_minutes: float
    awake_minutes: float
    mask_off_minutes: float
    sleep_efficiency: float | None
    awakenings: int
    mask_off_count: int
    sessions: int
    events: EventCounts
    csr_minutes: float
    ahi: float
    oai: float
    cai: float
    hi: float
    uai: float
    device_ahi: float | None
    leak: Percentiles
    pressure: Percentiles
    resp_rate: Percentiles
    tidal_volume: Percentiles
    minute_vent: Percentiles
    flow_limitation: Percentiles
    snore: Percentiles
    settings: TherapySettings | None
