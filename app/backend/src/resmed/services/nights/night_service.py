"""``GET /api/nights`` and ``GET /api/nights/{date}``."""

from __future__ import annotations

from datetime import date

from resmed.core.clock import Clock
from resmed.domain.night_detail import NightDetail
from resmed.domain.night_summary import NightSummary
from resmed.services.exceptions import NightNotFoundError
from resmed.services.nights.night_detail_builder import build_detail
from resmed.services.nights.night_index import NightIndex


class NightService:
    def __init__(self, *, index: NightIndex, clock: Clock) -> None:
        self._index = index
        self._clock = clock

    def summaries(self, start: date | None, end: date | None) -> list[NightSummary]:
        """Nights with data in ``[start, end]`` (either bound optional), ascending."""
        return [
            s
            for d, s in sorted(self._index.summaries.items())
            if (start is None or d >= start) and (end is None or d <= end)
        ]

    def detail(self, night: date, step: int) -> NightDetail:
        """Full detail of ``night`` with series binned to ``step`` seconds."""
        n = self._index.night(night)
        summary = self._index.summaries.get(night)
        if n is None or summary is None:
            raise NightNotFoundError(f"no data for night {night.isoformat()}")
        return build_detail(n, summary, step, self._clock)
