"""Minimal EDF / EDF+ reader tailored to ResMed AirSense 10 SD-card files.

ResMed files are not always strictly standard (e.g. EDF+D discontinuous files,
trailing garbage in annotation records), so we parse them by hand with numpy
instead of relying on a third-party library.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np


@dataclass(slots=True)
class Signal:
    label: str
    unit: str
    phys_min: float
    phys_max: float
    dig_min: int
    dig_max: int
    samples_per_record: int
    sample_rate: float  # Hz
    data: np.ndarray = field(repr=False)  # physical values, float32

    @property
    def gain(self) -> float:
        return (self.phys_max - self.phys_min) / (self.dig_max - self.dig_min)


@dataclass(slots=True)
class Annotation:
    onset: float  # seconds from file start
    duration: float  # seconds (0 if unknown)
    text: str


@dataclass(slots=True)
class EDF:
    path: Path
    start: datetime  # naive local device time
    record_duration: float  # seconds
    n_records: int
    patient: str
    recording: str
    signals: dict[str, Signal]
    annotations: list[Annotation]

    @property
    def duration(self) -> float:
        return self.record_duration * self.n_records

    @property
    def end(self) -> datetime:
        return self.start + timedelta(seconds=self.duration)


def _field(raw: bytes, offset: int, width: int, count: int) -> list[str]:
    return [
        raw[offset + i * width : offset + (i + 1) * width].decode("latin-1").strip()
        for i in range(count)
    ]


def _parse_start(date: str, time: str) -> datetime:
    dd, mm, yy = (int(x) for x in date.split("."))
    hh, mi, ss = (int(x) for x in time.replace(":", ".").split("."))
    year = 2000 + yy if yy < 85 else 1900 + yy
    return datetime(year, mm, dd, hh, mi, ss)


_TAL_RE = re.compile(rb"([+-]\d+(?:\.\d*)?)(?:\x15(\d+(?:\.\d*)?))?\x14([^\x00]*?)\x14")


def _parse_tal(block: bytes) -> list[Annotation]:
    out: list[Annotation] = []
    for chunk in block.split(b"\x00"):
        if not chunk:
            continue
        # Each TAL: onset[\x15duration]\x14text\x14[text\x14...]
        parts = chunk.split(b"\x14")
        if len(parts) < 2:
            continue
        head = parts[0]
        if b"\x15" in head:
            onset_s, dur_s = head.split(b"\x15", 1)
        else:
            onset_s, dur_s = head, b""
        try:
            onset = float(onset_s)
            duration = float(dur_s) if dur_s else 0.0
        except ValueError:
            continue
        for txt in parts[1:]:
            text = txt.decode("latin-1").strip()
            if text:
                out.append(Annotation(onset, duration, text))
    return out


def read_header(path: str | Path) -> tuple[datetime, float, int, list[str]]:
    """Cheap header-only read: (start, record_duration, n_records, labels)."""
    with open(path, "rb") as fh:
        head = fh.read(256)
        ns = int(head[252:256])
        sig = fh.read(ns * 256)
    labels = _field(sig, 0, 16, ns)
    start = _parse_start(head[168:176].decode(), head[176:184].decode())
    return start, float(head[244:252]), int(head[236:244]), labels


def read_edf(path: str | Path, signals: set[str] | None = None) -> EDF:
    """Read an EDF/EDF+ file. If `signals` is given, only decode those labels."""
    path = Path(path)
    raw = path.read_bytes()
    header_bytes = int(raw[184:192])
    n_records = int(raw[236:244])
    record_duration = float(raw[244:252])
    ns = int(raw[252:256])
    start = _parse_start(raw[168:176].decode(), raw[176:184].decode())
    patient = raw[8:88].decode("latin-1").strip()
    recording = raw[88:168].decode("latin-1").strip()

    o = 256
    labels = _field(raw, o, 16, ns)
    o += 16 * ns
    o += 80 * ns  # transducer
    units = _field(raw, o, 8, ns)
    o += 8 * ns
    pmin = [float(x) for x in _field(raw, o, 8, ns)]
    o += 8 * ns
    pmax = [float(x) for x in _field(raw, o, 8, ns)]
    o += 8 * ns
    dmin = [int(x) for x in _field(raw, o, 8, ns)]
    o += 8 * ns
    dmax = [int(x) for x in _field(raw, o, 8, ns)]
    o += 8 * ns
    o += 80 * ns  # prefiltering
    spr = [int(x) for x in _field(raw, o, 8, ns)]

    rec_samples = sum(spr)
    body = raw[header_bytes:]
    # Truncated files happen when the card is pulled mid-write.
    available = len(body) // (rec_samples * 2)
    if n_records < 0 or n_records > available:
        n_records = available
    body = np.frombuffer(body, dtype="<i2", count=n_records * rec_samples)
    body = (
        body.reshape(n_records, rec_samples)
        if n_records
        else body.reshape(0, rec_samples)
    )

    sigs: dict[str, Signal] = {}
    annotations: list[Annotation] = []
    col = 0
    for i, label in enumerate(labels):
        n = spr[i]
        block = body[:, col : col + n]
        col += n
        if label == "EDF Annotations":
            for rec in block:
                annotations.extend(_parse_tal(rec.tobytes()))
            continue
        if label in ("Crc16",):
            continue
        if signals is not None and label not in signals:
            continue
        dig = block.reshape(-1).astype(np.float32)
        gain = (pmax[i] - pmin[i]) / (dmax[i] - dmin[i]) if dmax[i] != dmin[i] else 1.0
        phys = (dig - dmin[i]) * gain + pmin[i]
        sigs[label] = Signal(
            label=label,
            unit=units[i],
            phys_min=pmin[i],
            phys_max=pmax[i],
            dig_min=dmin[i],
            dig_max=dmax[i],
            samples_per_record=n,
            sample_rate=n / record_duration if record_duration else 0.0,
            data=phys.astype(np.float32),
        )
    return EDF(
        path=path,
        start=start,
        record_duration=record_duration,
        n_records=n_records,
        patient=patient,
        recording=recording,
        signals=sigs,
        annotations=annotations,
    )
