"""``GET /api/flow``: raw 25 Hz flow and pressure for a window of at most 15 minutes."""

from __future__ import annotations

from datetime import datetime

import numpy as np

from resmed.core.clock import Clock
from resmed.daos.card_dao import CardDao
from resmed.domain.flow_window import FlowWindow
from resmed.services.exceptions import InvalidFlowWindowError
from resmed.services.nights.night_index import NightIndex

FLOW_RATE = 25.0  # Hz (BRP)
MAX_FLOW_SECONDS = 15 * 60


def _to_list(a: np.ndarray) -> list[float | None]:
    return [None if not np.isfinite(x) else round(float(x), 3) for x in a]


class FlowService:
    def __init__(self, *, index: NightIndex, card: CardDao, clock: Clock) -> None:
        self._index = index
        self._card = card
        self._clock = clock

    def window(self, start: datetime, end: datetime) -> FlowWindow:
        """Samples between two instants (aware, or naive = UTC); ``None`` where the mask was off."""
        span = (end - start).total_seconds()
        if span <= 0:
            raise InvalidFlowWindowError("end must be after start")
        if span > MAX_FLOW_SECONDS:
            raise InvalidFlowWindowError(f"window too large (max {MAX_FLOW_SECONDS // 60} min)")
        # Instants -> device clock time used by the files.
        start = self._clock.from_instant(start)
        end = self._clock.from_instant(end)
        n = round((end - start).total_seconds() * FLOW_RATE)
        flow = np.full(n, np.nan, dtype=np.float32)
        press = np.full(n, np.nan, dtype=np.float32)
        for d in {self._clock.night_of(start), self._clock.night_of(end)}:
            nf = self._index.files.get(d)
            if not nf:
                continue
            for ref in nf.of("BRP"):
                if ref.end <= start or ref.start >= end:
                    continue
                signals = self._card.flow(ref)
                if signals is None:
                    continue
                f, p = signals
                off = round((ref.start - start).total_seconds() * FLOW_RATE)
                src_lo = max(0, -off)
                dst_lo = max(0, off)
                count = min(len(f) - src_lo, n - dst_lo)
                if count <= 0:
                    continue
                flow[dst_lo : dst_lo + count] = f[src_lo : src_lo + count]
                if p is not None:
                    press[dst_lo : dst_lo + count] = p[src_lo : src_lo + count]
        return FlowWindow(
            start=self._clock.to_utc(start),
            sample_rate=FLOW_RATE,
            flow=_to_list(flow),
            pressure=_to_list(press),
        )
