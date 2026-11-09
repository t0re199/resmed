"""In-memory index of all nights with a small on-disk cache of summaries."""

from __future__ import annotations

import json
import logging
import threading
from collections import OrderedDict
from datetime import date, datetime
from pathlib import Path

import numpy as np

from .analysis import Night, iso, load_night, summarize
from .clock import default_clock
from .edf import read_edf
from .loader import Card, NightFiles, StrDay, night_of

log = logging.getLogger(__name__)

CACHE_VERSION = 3  # bump when analysis output changes
NIGHT_CACHE_SIZE = 48


class Store:
    def __init__(self, data_dir: str | Path, cache_dir: str | Path | None = None):
        self.card = Card(data_dir)
        self.cache_path = (
            Path(cache_dir or Path(data_dir).parent / ".cache") / "summaries.json"
        )
        self._lock = threading.Lock()
        self._nights: OrderedDict[date, Night | None] = (
            OrderedDict()
        )  # small LRU of parsed nights
        self.reload()

    # ------------------------------------------------------------ indexing

    def reload(self) -> None:
        with self._lock:
            self.files: dict[date, NightFiles] = self.card.scan()
            self.str_days: dict[date, StrDay] = self.card.str_days()
            self._nights.clear()
            self.summaries: dict[date, dict] = self._build_summaries()

    def _build_summaries(self) -> dict[date, dict]:
        cache: dict = {}
        if self.cache_path.exists():
            try:
                raw = json.loads(self.cache_path.read_text())
                if raw.get("version") == CACHE_VERSION:
                    cache = raw.get("nights", {})
            except (OSError, json.JSONDecodeError):
                cache = {}
        out: dict[date, dict] = {}
        fresh: dict[str, dict] = {}
        computed = 0
        for d, nf in self.files.items():
            key = d.isoformat()
            clock = default_clock()
            fp = (
                nf.fingerprint()
                + f"|str:{'1' if d in self.str_days else '0'}"
                + f"|tz:{clock.zone}:{clock.offset_minutes}"
            )
            hit = cache.get(key)
            if hit and hit.get("fp") == fp:
                summary = hit["summary"]
            else:
                night = load_night(nf, self.str_days.get(d))
                if night is None:
                    continue
                summary = summarize(night)
                computed += 1
            out[d] = summary
            fresh[key] = {"fp": fp, "summary": summary}
        if computed or len(fresh) != len(cache):
            self.cache_path.parent.mkdir(parents=True, exist_ok=True)
            self.cache_path.write_text(
                json.dumps({"version": CACHE_VERSION, "nights": fresh})
            )
        log.info("indexed %d nights (%d recomputed)", len(out), computed)
        return out

    # ------------------------------------------------------------ queries

    def meta(self) -> dict:
        ident = self.card.identification
        keys = sorted(self.summaries)
        return {
            "device": {
                "model": ident.get("PNA", "ResMed").replace("_", " "),
                "serial": ident.get("SRN", ""),
                "firmware": ident.get("FGT"),
            },
            "firstNight": keys[0].isoformat() if keys else None,
            "lastNight": keys[-1].isoformat() if keys else None,
            "nights": [k.isoformat() for k in keys],
            "timeZone": default_clock().zone,
            "clockOffsetMinutes": default_clock().offset_minutes,
        }

    def nights(self, start: date | None, end: date | None) -> list[dict]:
        return [
            s
            for d, s in sorted(self.summaries.items())
            if (start is None or d >= start) and (end is None or d <= end)
        ]

    def night(self, d: date) -> Night | None:
        with self._lock:
            if d in self._nights:
                self._nights.move_to_end(d)
                return self._nights[d]
        nf = self.files.get(d)
        night = load_night(nf, self.str_days.get(d)) if nf else None
        with self._lock:
            self._nights[d] = night
            while len(self._nights) > NIGHT_CACHE_SIZE:
                self._nights.popitem(last=False)
        return night

    def flow(self, start: datetime, end: datetime) -> dict:
        rate = 25.0
        n = round((end - start).total_seconds() * rate)
        flow = np.full(n, np.nan, dtype=np.float32)
        press = np.full(n, np.nan, dtype=np.float32)
        for d in {night_of(start), night_of(end)}:
            nf = self.files.get(d)
            if not nf:
                continue
            for ref in nf.of("BRP"):
                if ref.end <= start or ref.start >= end:
                    continue
                e = read_edf(ref.path)
                f = e.signals.get("Flow.40ms")
                p = e.signals.get("Press.40ms")
                if f is None:
                    continue
                off = round((ref.start - start).total_seconds() * rate)
                src_lo = max(0, -off)
                dst_lo = max(0, off)
                count = min(len(f.data) - src_lo, n - dst_lo)
                if count <= 0:
                    continue
                flow[dst_lo : dst_lo + count] = (
                    f.data[src_lo : src_lo + count] * 60.0
                )  # L/s -> L/min
                if p is not None:
                    press[dst_lo : dst_lo + count] = p.data[src_lo : src_lo + count]

        def tolist(a: np.ndarray) -> list[float | None]:
            return [None if not np.isfinite(x) else round(float(x), 3) for x in a]

        return {
            "start": iso(start),
            "sampleRate": rate,
            "flow": tolist(flow),
            "pressure": tolist(press),
        }
