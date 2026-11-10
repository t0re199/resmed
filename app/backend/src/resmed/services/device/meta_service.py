"""``GET /api/meta`` and ``POST /api/reload``."""

from __future__ import annotations

from resmed.core.clock import Clock
from resmed.daos.card_dao import CardDao
from resmed.domain.device_meta import DeviceInfo, DeviceMeta
from resmed.services.nights.night_index import NightIndex


class MetaService:
    def __init__(self, *, index: NightIndex, card: CardDao, clock: Clock) -> None:
        self._index = index
        self._card = card
        self._clock = clock

    def meta(self) -> DeviceMeta:
        """Device identity, every night with data and the clock configuration."""
        ident = self._card.identification
        return DeviceMeta(
            device=DeviceInfo(
                model=ident.get("PNA", "ResMed").replace("_", " "),
                serial=ident.get("SRN", ""),
                firmware=ident.get("FGT"),
            ),
            nights=sorted(self._index.summaries),
            time_zone=self._clock.zone,
            clock_offset_minutes=self._clock.offset_minutes,
        )

    def reload(self) -> DeviceMeta:
        """Re-scan the data folder (e.g. after copying a fresh SD card dump)."""
        self._index.reload()
        return self.meta()
