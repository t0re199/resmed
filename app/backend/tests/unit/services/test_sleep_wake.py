import itertools
from datetime import datetime, timedelta

import numpy as np

from resmed.domain.event import Event
from resmed.domain.segment import Segment
from resmed.services.nights.sleep_wake import (
    EPOCH_SAMPLES,
    _centered_sum,
    _smooth_bouts,
    build_hypnogram,
)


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
