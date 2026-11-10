"""Shared fixtures: a minimal EDF writer, so no test needs the real SD card in data/."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest

EdfWriter = Callable[[Path, datetime, dict[str, np.ndarray], int], None]


def write_edf(
    path: Path,
    start: datetime,
    signals: dict[str, np.ndarray],
    spr: int,
    rec_dur: float = 60.0,
) -> None:
    """Plain EDF, every signal ``spr`` samples per ``rec_dur`` record, physical = digital / 10."""
    ns = len(signals)
    n_rec = len(next(iter(signals.values()))) // spr

    def f(s: str, w: int) -> bytes:
        return s.ljust(w)[:w].encode()

    hdr = (
        f("0", 8)
        + f("X", 80)
        + f("Startdate X", 80)
        + f(start.strftime("%d.%m.%y"), 8)
        + f(start.strftime("%H.%M.%S"), 8)
    )
    hdr += (
        f(str(256 * (ns + 1)), 8)
        + f("EDF", 44)
        + f(str(n_rec), 8)
        + f(str(rec_dur), 8)
        + f(str(ns), 4)
    )
    hdr += b"".join(f(k, 16) for k in signals) + f("", 80) * ns + f("u", 8) * ns
    hdr += f("0", 8) * ns + f("100", 8) * ns + f("0", 8) * ns + f("1000", 8) * ns + f("", 80) * ns
    hdr += f(str(spr), 8) * ns + f("", 32) * ns
    body = b""
    for r in range(n_rec):
        for v in signals.values():
            body += (v[r * spr : (r + 1) * spr] * 10).astype("<i2").tobytes()
    path.write_bytes(hdr + body)


@pytest.fixture
def edf_writer() -> EdfWriter:
    return write_edf
