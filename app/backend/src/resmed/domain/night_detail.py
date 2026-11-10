"""One night in full (``NightDetail`` in docs/api.md); every datetime is a UTC instant."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from resmed.domain.event import Event, TimeSpan
from resmed.domain.night import SleepState
from resmed.domain.night_summary import NightSummary


@dataclass(frozen=True, kw_only=True)
class HypnogramSpan:
    start: datetime
    end: datetime
    state: SleepState


@dataclass(frozen=True, kw_only=True)
class NightSeries:
    """PLD signals binned to ``step_sec``; keyed by API name, ``None`` where the mask was off."""

    start: datetime
    step_sec: int
    values: dict[str, list[float | None]]


@dataclass(frozen=True, kw_only=True)
class NightDetail:
    summary: NightSummary
    segments: list[TimeSpan]
    hypnogram: list[HypnogramSpan]
    events: list[Event]
    csr: list[TimeSpan]
    series: NightSeries
