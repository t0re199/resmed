"""A scored respiratory event and a Cheyne-Stokes interval."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

EventType = Literal["obstructive", "central", "hypopnea", "unclassified"]
EVENT_TYPES: tuple[EventType, ...] = ("obstructive", "central", "hypopnea", "unclassified")


@dataclass(slots=True)
class Event:
    start: datetime  # event start (the machine logs the end; the DAO subtracts the duration)
    type: EventType
    duration: float | None  # seconds; hypopneas have none


@dataclass(slots=True, frozen=True)
class TimeSpan:
    start: datetime
    end: datetime
