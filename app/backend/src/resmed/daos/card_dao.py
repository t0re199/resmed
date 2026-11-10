"""Read access to the ResMed SD card dump: the file index, STR.edf and the per-night EDF files.

Layout (AirSense 10):
    Identification.tgt          device identity (key/value lines starting with '#')
    STR.edf                     one record per day: usage, AHI, percentiles, settings
    DATALOG/YYYYMMDD/           one folder per night (noon-to-noon)
        *_BRP.edf  25 Hz flow + pressure, one file per mask-on period
        *_PLD.edf  0.5 Hz pressure/leak/resp-rate/... one file per mask-on period
        *_SAD.edf  1 Hz SpO2/pulse (only with an oximeter attached)
        *_EVE.edf  EDF+ annotations: apneas/hypopneas (timestamped at event END)
        *_CSL.edf  EDF+ annotations: Cheyne-Stokes start/end

Everything returned is in naive device time and API units.
"""

from __future__ import annotations

import itertools
from datetime import date, datetime, timedelta
from functools import cached_property
from pathlib import Path

import numpy as np

from resmed.core.clock import Clock
from resmed.core.edf import read_edf, read_header
from resmed.domain.event import Event, EventType
from resmed.domain.file_ref import FileRef
from resmed.domain.night_files import NightFiles
from resmed.domain.segment import Segment
from resmed.domain.signals import PLD_RATE, PLD_SIGNALS
from resmed.domain.str_day import StrDay

EVENT_LABELS: dict[str, EventType] = {
    "Obstructive Apnea": "obstructive",
    "Central Apnea": "central",
    "Hypopnea": "hypopnea",
    "Apnea": "unclassified",
}
STR_SLOTS = 10  # MaskOn / MaskOff values per STR day


class CardDao:
    """An SD card dump on disk; ``clock`` assigns files to nights."""

    def __init__(self, root: str | Path, clock: Clock) -> None:
        self.root = Path(root)
        self._clock = clock

    # ------------------------------------------------------------ index

    @cached_property
    def identification(self) -> dict[str, str]:
        out: dict[str, str] = {}
        p = self.root / "Identification.tgt"
        if p.exists():
            for line in p.read_text(errors="replace").splitlines():
                if line.startswith("#") and " " in line:
                    k, v = line[1:].split(" ", 1)
                    out[k] = v.strip()
        return out

    def scan(self) -> dict[date, NightFiles]:
        nights: dict[date, NightFiles] = {}
        for p in sorted((self.root / "DATALOG").glob("*/*.edf")):
            kind = p.stem.rsplit("_", 1)[-1]
            if kind not in {"BRP", "PLD", "SAD", "EVE", "CSL"}:
                continue
            try:
                start, rec_dur, n_rec, _ = read_header(p)
            except (ValueError, OSError):
                continue
            if kind in ("BRP", "PLD", "SAD"):
                # n_records may be -1/truncated: derive from file size if needed.
                n_rec = max(0, n_rec)
                duration = rec_dur * n_rec
                if duration <= 0:
                    continue
            else:
                duration = 0.0
            ref = FileRef(p, kind, start, duration)
            key = self._clock.night_of(start)
            nights.setdefault(key, NightFiles(key)).files.append(ref)
        # Keep only nights with actual therapy data.
        return {k: v for k, v in sorted(nights.items()) if v.of("PLD") or v.of("BRP")}

    def str_days(self) -> dict[date, StrDay]:
        p = self.root / "STR.edf"
        if not p.exists():
            return {}
        e = read_edf(p)
        sig = e.signals
        out: dict[date, StrDay] = {}
        epoch = date(1970, 1, 1)
        for i in range(e.n_records):
            if "Date" in sig:
                d = epoch + timedelta(days=int(sig["Date"].data[i]))
            else:
                d = (e.start + timedelta(days=i)).date()
            values = {}
            for label, s in sig.items():
                if s.samples_per_record == 1:
                    values[label] = float(s.data[i])
            lo, hi = i * STR_SLOTS, (i + 1) * STR_SLOTS
            on = sig["MaskOn"].data[lo:hi] if "MaskOn" in sig else []
            off = sig["MaskOff"].data[lo:hi] if "MaskOff" in sig else []
            out[d] = StrDay(
                values,
                [float(x) for x in on if x >= 0],
                [float(x) for x in off if x >= 0],
            )
        return out

    # ------------------------------------------------------------ night files

    def segments(self, nf: NightFiles) -> list[Segment]:
        """The PLD signals of each mask-on period, in API units, overlaps trimmed."""
        segs: list[Segment] = []
        for ref in nf.of("PLD"):
            e = read_edf(ref.path, set(PLD_SIGNALS))
            data: dict[str, np.ndarray] = {}
            n = None
            for label, (name, scale) in PLD_SIGNALS.items():
                if label in e.signals:
                    arr = e.signals[label].data * scale
                    data[name] = arr
                    n = len(arr) if n is None else min(n, len(arr))
            if not n:
                continue
            data = {k: v[:n] for k, v in data.items()}
            segs.append(Segment(e.start, e.start + timedelta(seconds=n / PLD_RATE), data))
        segs.sort(key=lambda s: s.start)
        # Defensive: trim overlaps.
        for a, b in itertools.pairwise(segs):
            a.end = min(a.end, b.start)
        return [s for s in segs if s.end > s.start]

    def events(self, nf: NightFiles) -> tuple[list[Event], list[tuple[datetime, datetime]]]:
        """Scored respiratory events (start = logged end - duration) and CSR intervals."""
        events: list[Event] = []
        for ref in nf.of("EVE"):
            e = read_edf(ref.path)
            for a in e.annotations:
                kind = EVENT_LABELS.get(a.text)
                if not kind:
                    continue
                end = e.start + timedelta(seconds=a.onset)
                dur = a.duration if a.duration > 0 else None
                # ResMed timestamps the END of an apnea; shift to its start.
                start = end - timedelta(seconds=dur) if dur else end
                events.append(Event(start, kind, dur))
        csr: list[tuple[datetime, datetime]] = []
        for ref in nf.of("CSL"):
            e = read_edf(ref.path)
            open_at: datetime | None = None
            for a in sorted(e.annotations, key=lambda a: a.onset):
                t = e.start + timedelta(seconds=a.onset)
                if a.text == "CSR Start":
                    open_at = t
                elif a.text == "CSR End" and open_at is not None:
                    csr.append((open_at, t))
                    open_at = None
        events.sort(key=lambda ev: ev.start)
        return events, csr

    def flow(self, ref: FileRef) -> tuple[np.ndarray, np.ndarray | None] | None:
        """25 Hz flow (L/min) and pressure of one BRP file; ``None`` without a flow signal."""
        e = read_edf(ref.path)
        f = e.signals.get("Flow.40ms")
        if f is None:
            return None
        p = e.signals.get("Press.40ms")
        # L/s -> L/min
        return f.data * 60.0, None if p is None else p.data
