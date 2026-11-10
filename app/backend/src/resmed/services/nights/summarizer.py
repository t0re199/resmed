"""Per-night statistics: usage, estimated sleep, event indices, signal percentiles, settings."""

from __future__ import annotations

import numpy as np

from resmed.core.clock import Clock
from resmed.domain.night import Night
from resmed.domain.night_summary import EventCounts, NightSummary, Percentiles, TherapySettings
from resmed.domain.str_day import StrDay

AWAKENING_MIN = 3.0  # minutes; shorter wake bouts are not counted as awakenings
MODES = {0: "CPAP", 1: "AutoSet", 2: "APAP", 11: "AutoSet for Her"}
NO_PERCENTILES = Percentiles(p50=None, p95=None, max=None)


def _pct(values: np.ndarray) -> Percentiles:
    v = values[np.isfinite(values)]
    if v.size == 0:
        return NO_PERCENTILES
    p50, p95 = np.percentile(v, [50, 95])
    return Percentiles(
        p50=round(float(p50), 2), p95=round(float(p95), 2), max=round(float(v.max()), 2)
    )


def _settings(sd: StrDay | None) -> TherapySettings | None:
    if sd is None or sd.get("Mode") is None:
        return None
    mode = int(sd.get("Mode") or 0)
    if mode == 0:
        lo = hi = sd.get("S.C.Press")
    else:
        lo, hi = sd.get("S.AS.MinPress"), sd.get("S.AS.MaxPress")
    epr = sd.get("S.EPR.Level") if sd.get("S.EPR.EPREnable") else 0.0
    return TherapySettings(
        mode=MODES.get(mode, f"Mode {mode}"), min_pressure=lo, max_pressure=hi, epr_level=epr
    )


def summarize(n: Night, clock: Clock) -> NightSummary:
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

    def stat(name: str) -> Percentiles:
        arrs = [s.data[name] for s in n.segments if name in s.data]
        return _pct(np.concatenate(arrs)) if arrs else NO_PERCENTILES

    apneas = counts["obstructive"] + counts["central"] + counts["unclassified"]
    return NightSummary(
        date=n.date,
        start=clock.to_utc(n.start),
        end=clock.to_utc(n.end),
        usage_minutes=round(usage_min, 1),
        in_bed_minutes=round(in_bed, 1),
        sleep_minutes=round(mins["asleep"], 1),
        awake_minutes=round(mins["awake"], 1),
        mask_off_minutes=round(mins["mask_off"], 1),
        sleep_efficiency=round(mins["asleep"] / in_bed, 3) if in_bed > 0 else None,
        awakenings=awakenings,
        mask_off_count=max(0, len(n.segments) - 1),
        sessions=len(n.segments),
        events=EventCounts(**counts),
        csr_minutes=round(sum((b - a).total_seconds() for a, b in n.csr) / 60, 1),
        ahi=idx(apneas + counts["hypopnea"]),
        oai=idx(counts["obstructive"]),
        cai=idx(counts["central"]),
        hi=idx(counts["hypopnea"]),
        uai=idx(counts["unclassified"]),
        device_ahi=n.str_day.get("AHI") if n.str_day else None,
        leak=stat("leak"),
        pressure=stat("pressure"),
        resp_rate=stat("respRate"),
        tidal_volume=stat("tidalVolume"),
        minute_vent=stat("minuteVent"),
        flow_limitation=stat("flowLimitation"),
        snore=stat("snore"),
        settings=_settings(n.str_day),
    )
