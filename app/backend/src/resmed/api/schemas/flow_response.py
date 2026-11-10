"""``FlowWindow`` (``GET /api/flow``)."""

from __future__ import annotations

from typing import Self

from resmed.api.schemas.camel_model import CamelModel, UtcInstant
from resmed.domain.flow_window import FlowWindow


class FlowResponse(CamelModel):
    start: UtcInstant
    sample_rate: float
    flow: list[float | None]
    pressure: list[float | None]

    @classmethod
    def from_domain(cls, window: FlowWindow) -> Self:
        return cls(
            start=window.start,
            sample_rate=window.sample_rate,
            flow=window.flow,
            pressure=window.pressure,
        )
