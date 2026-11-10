"""In-memory index of every night on the card, with summaries cached on disk.

Process-wide: built once at startup, rebuilt by :meth:`NightIndex.reload`. Parsed nights are
kept in a small LRU because a night detail needs the full PLD signals.
"""

from __future__ import annotations

import logging
import threading
from collections import OrderedDict
from datetime import date

from resmed.core.clock import Clock
from resmed.daos.card_dao import CardDao
from resmed.daos.summary_cache_dao import CachedSummary, SummaryCacheDao
from resmed.domain.night import Night
from resmed.domain.night_files import NightFiles
from resmed.domain.night_summary import NightSummary
from resmed.domain.str_day import StrDay
from resmed.services.nights.sleep_wake import build_hypnogram
from resmed.services.nights.summarizer import summarize

log = logging.getLogger(__name__)

NIGHT_CACHE_SIZE = 48


class NightIndex:
    def __init__(self, card: CardDao, cache: SummaryCacheDao, clock: Clock) -> None:
        """Nothing is read until :meth:`reload`."""
        self._card = card
        self._cache = cache
        self._clock = clock
        self._lock = threading.Lock()
        self._nights: OrderedDict[date, Night | None] = OrderedDict()  # small LRU of parsed nights
        self.files: dict[date, NightFiles] = {}
        self.str_days: dict[date, StrDay] = {}
        self.summaries: dict[date, NightSummary] = {}

    # ------------------------------------------------------------ indexing

    def reload(self) -> None:
        """Re-scan the card and recompute the summaries whose files changed."""
        with self._lock:
            self.files = self._card.scan()
            self.str_days = self._card.str_days()
            self._nights.clear()
            self.summaries = self._build_summaries()

    def _build_summaries(self) -> dict[date, NightSummary]:
        cache = self._cache.load()
        out: dict[date, NightSummary] = {}
        fresh: dict[str, CachedSummary] = {}
        computed = 0
        for d, nf in self.files.items():
            key = d.isoformat()
            fp = (
                nf.fingerprint()
                + f"|str:{'1' if d in self.str_days else '0'}"
                + f"|tz:{self._clock.zone}:{self._clock.offset_minutes}"
            )
            hit = cache.get(key)
            if hit and hit.fingerprint == fp:
                summary = hit.summary
            else:
                night = self._load(nf)
                if night is None:
                    continue
                summary = summarize(night, self._clock)
                computed += 1
            out[d] = summary
            fresh[key] = CachedSummary(fingerprint=fp, summary=summary)
        if computed or len(fresh) != len(cache):
            self._cache.save(fresh)
        log.info("indexed %d nights (%d recomputed)", len(out), computed)
        return out

    def _load(self, nf: NightFiles) -> Night | None:
        segments = self._card.segments(nf)
        if not segments:
            return None
        events, csr = self._card.events(nf)
        hypnogram = build_hypnogram(segments, events)
        return Night(nf.night, segments, events, csr, hypnogram, self.str_days.get(nf.night))

    # ------------------------------------------------------------ queries

    def night(self, d: date) -> Night | None:
        """The parsed night (LRU-cached); ``None`` when the night has no usable data."""
        with self._lock:
            if d in self._nights:
                self._nights.move_to_end(d)
                return self._nights[d]
        nf = self.files.get(d)
        night = self._load(nf) if nf else None
        with self._lock:
            self._nights[d] = night
            while len(self._nights) > NIGHT_CACHE_SIZE:
                self._nights.popitem(last=False)
        return night
