"""Per-night analysis: events, statistics, estimated sleep/wake, time series."""

from __future__ import annotations

import itertools
from dataclasses import dataclass
from datetime import date, datetime, timedelta

import numpy as np

from resmed.clock import default_clock
from resmed.edf import read_edf
from resmed.loader import NightFiles, StrDay

EPOCH = 30.0  # seconds per sleep/wake epoch
PLD_RATE = 0.5  # Hz
EPOCH_SAMPLES = int(EPOCH * PLD_RATE)

EVENT_TYPES = {
    "Obstructive Apnea": "obstructive",
    "Central Apnea": "central",
    "Hypopnea": "hypopnea",
    "Apnea": "unclassified",
}

# PLD label -> (api name, scale to API unit)
PLD_SIGNALS = {
    "Press.2s": ("pressure", 1.0),
    "MaskPress.2s": ("maskPressure", 1.0),
    "Leak.2s": ("leak", 60.0),  # L/s -> L/min
    "RespRate.2s": ("respRate", 1.0),
    "TidVol.2s": ("tidalVolume", 1000.0),  # L -> mL
    "MinVent.2s": ("minuteVent", 1.0),
    "FlowLim.2s": ("flowLimitation", 1.0),
    "Snore.2s": ("snore", 1.0),
}

MODES = {0: "CPAP", 1: "AutoSet", 2: "APAP", 11: "AutoSet for Her"}

# --- sleep/wake heuristic thresholds (calibrated on this device's data) ---
WAKE_MV_CV = 0.22  # minute-ventilation coefficient of variation over a 5-min window
WAKE_RR_STD = 5.0  # breaths/min std over a 5-min window
WAKE_LEAK = 24.0  # L/min: ResMed "large leak" – usually mouth breathing / mask fiddling
STABLE_MV_CV = 0.15  # breathing considered settled below this
SLEEP_ONSET_EPOCHS = 10  # 5 min of settled breathing needed to call sleep onset
MIN_BOUT_EPOCHS = 4  # bouts shorter than 2 min are merged into neighbours
AWAKENING_MIN = 3.0  # minutes; shorter wake bouts are not counted as awakenings


def iso(ts: datetime) -> str:
    """Naive device time -> UTC ISO string ("...Z")."""
    return default_clock().iso(ts)


@dataclass(slots=True)
class Segment:
    start: datetime
    end: datetime
    data: dict[str, np.ndarray]  # api name -> 0.5 Hz values in API units

    @property
    def minutes(self) -> float:
        return (self.end - self.start).total_seconds() / 60


@dataclass(slots=True)
class Event:
    start: datetime
    type: str
    duration: float | None


@dataclass(slots=True)
class Night:
    date: date
    segments: list[Segment]
    events: list[Event]
    csr: list[tuple[datetime, datetime]]
    hypnogram: list[tuple[datetime, datetime, str]]
    str_day: StrDay | None

    @property
    def start(self) -> datetime:
        return self.segments[0].start

    @property
    def end(self) -> datetime:
        return self.segments[-1].end


# ---------------------------------------------------------------- loading


def _load_segments(nf: NightFiles) -> list[Segment]:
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


def _load_events(nf: NightFiles) -> tuple[list[Event], list[tuple[datetime, datetime]]]:
    events: list[Event] = []
    for ref in nf.of("EVE"):
        e = read_edf(ref.path)
        for a in e.annotations:
            kind = EVENT_TYPES.get(a.text)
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


# ---------------------------------------------------------------- sleep / wake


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


def build_hypnogram(
    segments: list[Segment], events: list[Event]
) -> list[tuple[datetime, datetime, str]]:
    out: list[tuple[datetime, datetime, str]] = []

    def push(a: datetime, b: datetime, state: str) -> None:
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


# ---------------------------------------------------------------- night


def load_night(nf: NightFiles, str_day: StrDay | None) -> Night | None:
    segments = _load_segments(nf)
    if not segments:
        return None
    events, csr = _load_events(nf)
    hyp = build_hypnogram(segments, events)
    return Night(nf.night, segments, events, csr, hyp, str_day)


def _pct(values: np.ndarray) -> dict[str, float | None]:
    v = values[np.isfinite(values)]
    if v.size == 0:
        return {"p50": None, "p95": None, "max": None}
    p50, p95 = np.percentile(v, [50, 95])
    return {
        "p50": round(float(p50), 2),
        "p95": round(float(p95), 2),
        "max": round(float(v.max()), 2),
    }


def _settings(sd: StrDay | None) -> dict | None:
    if sd is None or sd.get("Mode") is None:
        return None
    mode = int(sd.get("Mode") or 0)
    if mode == 0:
        lo = hi = sd.get("S.C.Press")
    else:
        lo, hi = sd.get("S.AS.MinPress"), sd.get("S.AS.MaxPress")
    epr = sd.get("S.EPR.Level") if sd.get("S.EPR.EPREnable") else 0.0
    return {
        "mode": MODES.get(mode, f"Mode {mode}"),
        "minPressure": lo,
        "maxPressure": hi,
        "eprLevel": epr,
    }


def summarize(n: Night) -> dict:
    usage_min = sum(s.minutes for s in n.segments)
    in_bed = (n.end - n.start).total_seconds() / 60
    mins = {"asleep": 0.0, "awake": 0.0, "mask_off": 0.0}
    for a, b, st in n.hypnogram:
        mins[st] += (b - a).total_seconds() / 60

    # Awakenings: wake/mask-off bouts >= AWAKENING_MIN that are followed by more sleep.
    awakenings = 0
    slept = False
    pending = 0.0
    for a, b, st in n.hypnogram:
        if st == "asleep":
            if slept and pending >= AWAKENING_MIN:
                awakenings += 1
            slept = True
            pending = 0.0
        else:
            pending += (b - a).total_seconds() / 60

    counts = {k: 0 for k in ("obstructive", "central", "hypopnea", "unclassified")}
    for ev in n.events:
        counts[ev.type] += 1
    hours = usage_min / 60

    def idx(c: int) -> float:
        return round(c / hours, 2) if hours > 0 else 0.0

    stats = {}
    for name in (
        "leak",
        "pressure",
        "respRate",
        "tidalVolume",
        "minuteVent",
        "flowLimitation",
        "snore",
    ):
        arrs = [s.data[name] for s in n.segments if name in s.data]
        stats[name] = (
            _pct(np.concatenate(arrs)) if arrs else {"p50": None, "p95": None, "max": None}
        )

    apneas = counts["obstructive"] + counts["central"] + counts["unclassified"]
    return {
        "date": n.date.isoformat(),
        "start": iso(n.start),
        "end": iso(n.end),
        "usageMinutes": round(usage_min, 1),
        "inBedMinutes": round(in_bed, 1),
        "sleepMinutes": round(mins["asleep"], 1),
        "awakeMinutes": round(mins["awake"], 1),
        "maskOffMinutes": round(mins["mask_off"], 1),
        "sleepEfficiency": round(mins["asleep"] / in_bed, 3) if in_bed > 0 else None,
        "awakenings": awakenings,
        "maskOffCount": max(0, len(n.segments) - 1),
        "sessions": len(n.segments),
        "events": counts,
        "csrMinutes": round(sum((b - a).total_seconds() for a, b in n.csr) / 60, 1),
        "ahi": idx(apneas + counts["hypopnea"]),
        "oai": idx(counts["obstructive"]),
        "cai": idx(counts["central"]),
        "hi": idx(counts["hypopnea"]),
        "uai": idx(counts["unclassified"]),
        "deviceAhi": n.str_day.get("AHI") if n.str_day else None,
        **stats,
        "settings": _settings(n.str_day),
    }


def detail(n: Night, summary: dict, step: int) -> dict:
    step = int(min(300, max(2, step)))
    total = (n.end - n.start).total_seconds()
    n_bins = int(np.ceil(total / step)) or 1
    series: dict[str, str | int | list[float | None]] = {"start": iso(n.start), "stepSec": step}
    for name, _ in PLD_SIGNALS.values():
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
        series[name] = [round(float(x), 3) if c else None for x, c in zip(mean, cnt, strict=True)]
    return {
        "summary": summary,
        "segments": [{"start": iso(s.start), "end": iso(s.end)} for s in n.segments],
        "hypnogram": [{"start": iso(a), "end": iso(b), "state": st} for a, b, st in n.hypnogram],
        "events": [
            {"time": iso(e.start), "type": e.type, "durationSec": e.duration} for e in n.events
        ],
        "csr": [{"start": iso(a), "end": iso(b)} for a, b in n.csr],
        "series": series,
    }
