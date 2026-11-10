"""``Meta`` (``GET /api/meta``, ``POST /api/reload``)."""

from __future__ import annotations

from datetime import date
from typing import Self

from resmed.api.schemas.camel_model import CamelModel
from resmed.domain.device_meta import DeviceMeta


class DeviceResponse(CamelModel):
    model: str
    serial: str
    firmware: str | None


class MetaResponse(CamelModel):
    device: DeviceResponse
    first_night: date | None
    last_night: date | None
    nights: list[date]
    time_zone: str
    clock_offset_minutes: int

    @classmethod
    def from_domain(cls, meta: DeviceMeta) -> Self:
        return cls(
            device=DeviceResponse(
                model=meta.device.model, serial=meta.device.serial, firmware=meta.device.firmware
            ),
            first_night=meta.first_night,
            last_night=meta.last_night,
            nights=meta.nights,
            time_zone=meta.time_zone,
            clock_offset_minutes=meta.clock_offset_minutes,
        )
