"""A loaded night -> ``NightDetail``: UTC spans and the PLD signals binned to ``step`` seconds."""

from __future__ import annotations

import numpy as np

from resmed.core.clock import Clock
from resmed.domain.event import Event, TimeSpan
from resmed.domain.night import Night
from resmed.domain.night_detail import HypnogramSpan, NightDetail, NightSeries
from resmed.domain.night_summary import NightSummary
from resmed.domain.signals import PLD_RATE, SERIES_NAMES

MIN_STEP = 2
MAX_STEP = 300


def _series(n: Night, step: int, clock: Clock) -> NightSeries:
    total = (n.end - n.start).total_seconds()
    n_bins = int(np.ceil(total / step)) or 1
    values: dict[str, list[float | None]] = {}
    for name in SERIES_NAMES:
        acc = np.zeros(n_bins, dtype=np.float64)
        cnt = np.zeros(n_bins, dtype=np.int32)
        for seg in n.segments:
            if name not in seg.data:
                continue
            v = seg.data[name].astype(np.float64)
            t = (seg.start - n.start).total_seconds() + np.arange(len(v)) / PLD_RATE
            b = np.clip((t // step).astype(np.int64), 0, n_bins - 1)
            np.add.at(acc, b, v)
            np.add.at(cnt, b, 1)
        with np.errstate(invalid="ignore", divide="ignore"):
            mean = acc / cnt
        values[name] = [round(float(x), 3) if c else None for x, c in zip(mean, cnt, strict=True)]
    return NightSeries(start=clock.to_utc(n.start), step_sec=step, values=values)


def build_detail(n: Night, summary: NightSummary, step: int, clock: Clock) -> NightDetail:
    step = int(min(MAX_STEP, max(MIN_STEP, step)))
    utc = clock.to_utc
    return NightDetail(
        summary=summary,
        segments=[TimeSpan(utc(s.start), utc(s.end)) for s in n.segments],
        hypnogram=[HypnogramSpan(start=utc(a), end=utc(b), state=st) for a, b, st in n.hypnogram],
        events=[Event(utc(e.start), e.type, e.duration) for e in n.events],
        csr=[TimeSpan(utc(a), utc(b)) for a, b in n.csr],
        series=_series(n, step, clock),
    )
