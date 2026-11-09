"""Index the ResMed SD card layout and group files into nights.

Layout (AirSense 10):
    Identification.tgt          device identity (key/value lines starting with '#')
    STR.edf                     one record per day: usage, AHI, percentiles, settings
    DATALOG/YYYYMMDD/           one folder per night (noon-to-noon)
        *_BRP.edf  25 Hz flow + pressure, one file per mask-on period
        *_PLD.edf  0.5 Hz pressure/leak/resp-rate/... one file per mask-on period
        *_SAD.edf  1 Hz SpO2/pulse (only with an oximeter attached)
        *_EVE.edf  EDF+ annotations: apneas/hypopneas (timestamped at event END)
        *_CSL.edf  EDF+ annotations: Cheyne-Stokes start/end
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from functools import cached_property
from pathlib import Path

from resmed.clock import default_clock
from resmed.edf import read_edf, read_header


def night_of(ts: datetime) -> date:
    """Night key (local noon-to-noon) of a naive device timestamp."""
    return default_clock().night_of(ts)


@dataclass(slots=True, frozen=True)
class FileRef:
    path: Path
    kind: str  # BRP, PLD, SAD, EVE, CSL
    start: datetime
    duration: float  # seconds (0 for annotation files)

    @property
    def end(self) -> datetime:
        return self.start + timedelta(seconds=self.duration)

    @property
    def stamp(self) -> tuple[int, int]:
        st = self.path.stat()
        return (st.st_size, int(st.st_mtime))


@dataclass(slots=True)
class NightFiles:
    night: date
    files: list[FileRef] = field(default_factory=list)

    def of(self, kind: str) -> list[FileRef]:
        return sorted((f for f in self.files if f.kind == kind), key=lambda f: f.start)

    def fingerprint(self) -> str:
        return "|".join(
            f"{f.path.name}:{f.stamp[0]}:{f.stamp[1]}"
            for f in sorted(self.files, key=lambda f: f.path.name)
        )


@dataclass(slots=True)
class StrDay:
    """One day of STR.edf (machine-computed daily summary)."""

    values: dict[str, float]
    mask_on: list[float]  # minutes since noon
    mask_off: list[float]

    def get(self, key: str) -> float | None:
        v = self.values.get(key)
        # Values are float32 in the EDF; round away the representation noise.
        return None if v is None or v < 0 else round(float(v), 2)


class Card:
    """An SD card dump on disk."""

    def __init__(self, root: str | Path) -> None:
        self.root = Path(root)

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
            key = night_of(start)
            nights.setdefault(key, NightFiles(key)).files.append(ref)
        # Keep only nights with actual therapy data.
        return {k: v for k, v in sorted(nights.items()) if v.of("PLD") or v.of("BRP")}

    def str_days(self) -> dict[date, StrDay]:
        p = self.root / "STR.edf"
        if not p.exists():
            return {}
        e = read_edf(p)
        sig = e.signals
        n = e.n_records
        out: dict[date, StrDay] = {}
        epoch = date(1970, 1, 1)
        for i in range(n):
            if "Date" in sig:
                d = epoch + timedelta(days=int(sig["Date"].data[i]))
            else:
                d = (e.start + timedelta(days=i)).date()
            values = {}
            for label, s in sig.items():
                if s.samples_per_record == 1:
                    values[label] = float(s.data[i])
            on = sig["MaskOn"].data[i * 10 : i * 10 + 10] if "MaskOn" in sig else []
            off = sig["MaskOff"].data[i * 10 : i * 10 + 10] if "MaskOff" in sig else []
            out[d] = StrDay(
                values,
                [float(x) for x in on if x >= 0],
                [float(x) for x in off if x >= 0],
            )
        return out
