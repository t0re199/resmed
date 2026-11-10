"""Estimated sleep/wake per 30 s epoch from breathing variability, leak and settling time.

A **heuristic**, not a measurement: the thresholds below were calibrated on this device's data,
and the UI always labels the result as estimated.
"""

from __future__ import annotations

from datetime import datetime, timedelta

import numpy as np

from resmed.domain.event import Event
from resmed.domain.night import HypnogramEntry, SleepState
from resmed.domain.segment import Segment
from resmed.domain.signals import PLD_RATE

EPOCH = 30.0  # seconds per sleep/wake epoch
EPOCH_SAMPLES = int(EPOCH * PLD_RATE)

# --- sleep/wake heuristic thresholds (calibrated on this device's data) ---
WAKE_MV_CV = 0.22  # minute-ventilation coefficient of variation over a 5-min window
WAKE_RR_STD = 5.0  # breaths/min std over a 5-min window
WAKE_LEAK = 24.0  # L/min: ResMed "large leak" – usually mouth breathing / mask fiddling
STABLE_MV_CV = 0.15  # breathing considered settled below this
SLEEP_ONSET_EPOCHS = 10  # 5 min of settled breathing needed to call sleep onset
MIN_BOUT_EPOCHS = 4  # bouts shorter than 2 min are merged into neighbours


def _centered_sum(a: np.ndarray, half: int) -> np.ndarray:
    """Sum of a[i-half : i+half+1] for each i (window clipped at the edges)."""
    cs = np.concatenate([[0.0], np.cumsum(a)])
    idx = np.arange(len(a))
    return cs[np.minimum(idx + half + 1, len(a))] - cs[np.maximum(idx - half, 0)]


def _smooth_bouts(awake: np.ndarray, min_len: int) -> np.ndarray:
    """Merge bouts shorter than min_len epochs into their surroundings."""
    a = awake.copy()
    for _ in range(3):
        changed = False
        i = 0
        while i < len(a):
            j = i
            while j < len(a) and a[j] == a[i]:
                j += 1
            interior = i > 0 and j < len(a)
            if interior and (j - i) < min_len:
                a[i:j] = not a[i]
                changed = True
            i = j
        if not changed:
            break
    return a


def segment_wake(seg: Segment, events: list[Event]) -> np.ndarray:
    """Boolean awake flag per 30 s epoch of a mask-on segment (estimate)."""
    mv = seg.data.get("minuteVent")
    rr = seg.data.get("respRate")
    lk = seg.data.get("leak")
    n_samples = len(next(iter(seg.data.values())))
    n_ep = max(1, int(np.ceil(n_samples / EPOCH_SAMPLES)))

    def epoch_sums(x: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        pad = n_ep * EPOCH_SAMPLES - len(x)
        xx = (
            np.concatenate([x, np.full(pad, np.nan, dtype=np.float32)])
            if pad > 0
            else x[: n_ep * EPOCH_SAMPLES]
        )
        m = xx.reshape(n_ep, EPOCH_SAMPLES).astype(np.float64)
        ok = np.isfinite(m)
        m = np.where(ok, m, 0.0)
        return m.sum(1), (m * m).sum(1), ok.sum(1).astype(np.float64)

    def windowed(x: np.ndarray | None) -> tuple[np.ndarray, np.ndarray]:
        """Mean and std over a centered ~5 min window, evaluated per epoch."""
        if x is None:
            z = np.zeros(n_ep)
            return z, z
        s1, s2, c = epoch_sums(x)
        w1, w2, wc = (_centered_sum(a, 5) for a in (s1, s2, c))
        wc = np.maximum(wc, 1)
        mean = w1 / wc
        std = np.sqrt(np.maximum(w2 / wc - mean * mean, 0))
        return mean, std

    mv_mean, mv_std = windowed(mv)
    cv = mv_std / np.maximum(mv_mean, 0.5)
    _, rr_sd = windowed(rr)
    if lk is not None:
        l1, _, lc = epoch_sums(lk)
        leak_ep = l1 / np.maximum(lc, 1)
    else:
        leak_ep = np.zeros(n_ep)

    # Epochs around scored respiratory events: variability there is the disease, not wakefulness.
    near_event = np.zeros(n_ep, dtype=bool)
    for ev in events:
        off = (ev.start - seg.start).total_seconds()
        if -60 <= off <= (seg.end - seg.start).total_seconds() + 60:
            lo = int(max(0, (off - 60) // EPOCH))
            hi = int(min(n_ep, (off + (ev.duration or 10) + 60) // EPOCH + 1))
            near_event[lo:hi] = True

    awake = ((cv > WAKE_MV_CV) | (rr_sd > WAKE_RR_STD)) & ~near_event
    awake |= leak_ep > WAKE_LEAK

    # Sleep onset latency: awake until breathing settles for SLEEP_ONSET_EPOCHS.
    stable = (cv < STABLE_MV_CV) & (leak_ep <= WAKE_LEAK)
    run = 0
    onset = n_ep
    for i, s in enumerate(stable):
        run = run + 1 if s else 0
        if run >= SLEEP_ONSET_EPOCHS:
            onset = i - SLEEP_ONSET_EPOCHS + 1
            break
    awake[:onset] = True
    # Taking the mask off implies being awake for the last minute.
    awake[-2:] = True

    return _smooth_bouts(awake, MIN_BOUT_EPOCHS)


def build_hypnogram(segments: list[Segment], events: list[Event]) -> list[HypnogramEntry]:
    """Contiguous asleep / awake / mask_off spans covering the first mask on to the last off."""
    out: list[HypnogramEntry] = []

    def push(a: datetime, b: datetime, state: SleepState) -> None:
        if b <= a:
            return
        if out and out[-1][2] == state and out[-1][1] == a:
            out[-1] = (out[-1][0], b, state)
        else:
            out.append((a, b, state))

    for k, seg in enumerate(segments):
        if k > 0:
            push(segments[k - 1].end, seg.start, "mask_off")
        flags = segment_wake(seg, events)
        for i, aw in enumerate(flags):
            a = seg.start + timedelta(seconds=i * EPOCH)
            b = min(seg.end, a + timedelta(seconds=EPOCH))
            push(a, b, "awake" if aw else "asleep")
    return out
