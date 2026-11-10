"""Raw 25 Hz flow and pressure for a short window (``FlowWindow`` in docs/api.md)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True, kw_only=True)
class FlowWindow:
    start: datetime  # UTC instant of sample 0
    sample_rate: float  # Hz
    flow: list[float | None]  # L/min
    pressure: list[float | None]  # cmH2O
