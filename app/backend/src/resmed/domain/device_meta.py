"""Device identity, the nights on the card and the clock configuration (``Meta``)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True, kw_only=True)
class DeviceInfo:
    model: str
    serial: str
    firmware: str | None


@dataclass(frozen=True, kw_only=True)
class DeviceMeta:
    device: DeviceInfo
    nights: list[date]  # ascending
    time_zone: str
    clock_offset_minutes: int

    @property
    def first_night(self) -> date | None:
        return self.nights[0] if self.nights else None

    @property
    def last_night(self) -> date | None:
        return self.nights[-1] if self.nights else None
