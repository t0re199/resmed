import itertools
from datetime import date, datetime, timedelta
from pathlib import Path

import numpy as np

from resmed.analysis import (
    EPOCH_SAMPLES,
    Event,
    Segment,
    _centered_sum,
    _smooth_bouts,
    build_hypnogram,
)
from resmed.clock import Clock, set_default_clock
from resmed.edf import _parse_tal, read_edf
from resmed.loader import night_of

set_default_clock(Clock("Europe/Berlin"))


def _write_edf(
    path: Path,
    start: datetime,
    signals: dict[str, np.ndarray],
    spr: int,
    rec_dur: float = 60.0,
) -> None:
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
    hdr += (
        f("0", 8) * ns
        + f("100", 8) * ns
        + f("0", 8) * ns
        + f("1000", 8) * ns
        + f("", 80) * ns
    )
    hdr += f(str(spr), 8) * ns + f("", 32) * ns
    body = b""
    for r in range(n_rec):
        for v in signals.values():
            body += (v[r * spr : (r + 1) * spr] * 10).astype("<i2").tobytes()
    path.write_bytes(hdr + body)


def test_read_edf_roundtrip(tmp_path: Path) -> None:
    p = tmp_path / "x_PLD.edf"
    data = np.arange(60, dtype=np.float64)
    _write_edf(p, datetime(2025, 7, 9, 21, 27, 45), {"Leak.2s": data}, spr=30)
    e = read_edf(p)
    assert e.start == datetime(2025, 7, 9, 21, 27, 45)
    assert e.n_records == 2 and e.duration == 120
    np.testing.assert_allclose(e.signals["Leak.2s"].data, data, atol=1e-4)
    assert e.signals["Leak.2s"].sample_rate == 0.5


def test_parse_tal() -> None:
    block = b"+0\x14\x14Recording starts\x14\x00+4935\x1513\x14Obstructive Apnea\x14\x00+1838\x14Hypopnea\x14\x00\x00"
    anns = [(a.onset, a.duration, a.text) for a in _parse_tal(block)]
    assert (4935.0, 13.0, "Obstructive Apnea") in anns
    assert (1838.0, 0.0, "Hypopnea") in anns


def test_night_of_noon_boundary() -> None:
    assert night_of(datetime(2025, 7, 10, 4, 0)) == date(2025, 7, 9)
    assert night_of(datetime(2025, 7, 10, 12, 0)) == date(2025, 7, 10)
    assert night_of(datetime(2025, 7, 9, 23, 0)) == date(2025, 7, 9)


def test_centered_sum() -> None:
    a = np.array([1.0, 2, 3, 4, 5])
    np.testing.assert_allclose(_centered_sum(a, 1), [3, 6, 9, 12, 9])


def test_smooth_bouts_merges_short_interior_runs() -> None:
    a = np.array([1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0], dtype=bool)
    out = _smooth_bouts(a, 2)
    assert out[4]  # 1-epoch sleep blip merged into wake
    assert not out[-1]


def test_hypnogram_stable_breathing_is_sleep_and_gap_is_mask_off() -> None:
    t0 = datetime(2025, 1, 1, 23, 0)
    n = 2 * 60 * 60 // 2  # two hours at 0.5 Hz
    rng = np.random.default_rng(0)
    stable = {
        "minuteVent": (7 + rng.normal(0, 0.2, n)).astype(np.float32),
        "respRate": (15 + rng.normal(0, 0.3, n)).astype(np.float32),
        "leak": np.zeros(n, dtype=np.float32),
    }
    s1 = Segment(t0, t0 + timedelta(seconds=n * 2), stable)
    s2 = Segment(
        s1.end + timedelta(minutes=10),
        s1.end + timedelta(minutes=10, seconds=n * 2),
        stable,
    )
    hyp = build_hypnogram([s1, s2], [])
    states = [st for _, _, st in hyp]
    assert "mask_off" in states
    asleep = sum((b - a).total_seconds() for a, b, st in hyp if st == "asleep")
    assert asleep > 3 * 3600  # most of the 4h of stable breathing is sleep
    # contiguous coverage
    for (_, b, _), (a, _, _) in itertools.pairwise(hyp):
        assert a == b
    assert EPOCH_SAMPLES == 15
    assert isinstance(Event(t0, "central", 10.0).type, str)


def test_clock_fixed_offset_device_to_utc_and_local() -> None:
    from resmed.clock import Clock

    c = Clock("Europe/Berlin")  # default offset = standard (CET, +60)
    assert c.offset_minutes == 60
    # Summer night: device 22:30 (CET clock) == 21:30 UTC == 23:30 CEST local.
    dev = datetime(2025, 7, 9, 22, 30)
    assert c.iso(dev) == "2025-07-09T21:30:00Z"
    assert c.to_local(dev).hour == 23
    # Winter: device time == local time.
    assert c.to_local(datetime(2025, 1, 9, 22, 30)).hour == 22
    # Round trip instant -> device.
    assert c.from_instant(c.to_utc(dev)) == dev
    # Night key uses local time: device 11:30 in summer is 12:30 local -> same day.
    assert c.night_of(datetime(2025, 7, 10, 11, 30)) == date(2025, 7, 10)
    assert c.night_of(datetime(2025, 1, 10, 11, 30)) == date(2025, 1, 9)
