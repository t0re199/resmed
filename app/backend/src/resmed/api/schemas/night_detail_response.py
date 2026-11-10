"""``NightDetail`` (``GET /api/nights/{date}``)."""

from __future__ import annotations

from typing import Self

from resmed.api.schemas.camel_model import CamelModel, UtcInstant
from resmed.api.schemas.night_summary_response import NightSummaryResponse
from resmed.domain.event import EventType, TimeSpan
from resmed.domain.night import SleepState
from resmed.domain.night_detail import NightDetail, NightSeries

Values = list[float | None]


class SpanResponse(CamelModel):
    start: UtcInstant
    end: UtcInstant

    @classmethod
    def from_domain(cls, span: TimeSpan) -> Self:
        return cls(start=span.start, end=span.end)


class HypnogramSpanResponse(CamelModel):
    start: UtcInstant
    end: UtcInstant
    state: SleepState


class EventResponse(CamelModel):
    time: UtcInstant  # event start
    type: EventType
    duration_sec: float | None


class SeriesResponse(CamelModel):
    start: UtcInstant
    step_sec: int
    pressure: Values
    mask_pressure: Values
    leak: Values
    resp_rate: Values
    tidal_volume: Values
    minute_vent: Values
    flow_limitation: Values
    snore: Values

    @classmethod
    def from_domain(cls, series: NightSeries) -> Self:
        """``values`` is keyed by the camelCase API names (``SERIES_NAMES``)."""
        return cls.model_validate(
            {"start": series.start, "stepSec": series.step_sec, **series.values}
        )


class NightDetailResponse(CamelModel):
    summary: NightSummaryResponse
    segments: list[SpanResponse]
    hypnogram: list[HypnogramSpanResponse]
    events: list[EventResponse]
    csr: list[SpanResponse]
    series: SeriesResponse

    @classmethod
    def from_domain(cls, detail: NightDetail) -> Self:
        return cls(
            summary=NightSummaryResponse.from_domain(detail.summary),
            segments=[SpanResponse.from_domain(s) for s in detail.segments],
            hypnogram=[
                HypnogramSpanResponse(start=h.start, end=h.end, state=h.state)
                for h in detail.hypnogram
            ],
            events=[
                EventResponse(time=e.start, type=e.type, duration_sec=e.duration)
                for e in detail.events
            ],
            csr=[SpanResponse.from_domain(s) for s in detail.csr],
            series=SeriesResponse.from_domain(detail.series),
        )
