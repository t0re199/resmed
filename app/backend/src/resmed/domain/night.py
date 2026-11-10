"""A loaded night: segments, events and the estimated hypnogram, in device time."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal

from resmed.domain.event import Event
from resmed.domain.segment import Segment
from resmed.domain.str_day import StrDay

SleepState = Literal["asleep", "awake", "mask_off"]
HypnogramEntry = tuple[datetime, datetime, SleepState]


@dataclass(slots=True)
class Night:
    date: date
    segments: list[Segment]
    events: list[Event]
    csr: list[tuple[datetime, datetime]]
    hypnogram: list[HypnogramEntry]
    str_day: StrDay | None

    @property
    def start(self) -> datetime:
        return self.segments[0].start

    @property
    def end(self) -> datetime:
        return self.segments[-1].end
