"""The PLD (0.5 Hz) therapy signals: file label -> API name and the scale to API units."""

from __future__ import annotations

PLD_RATE = 0.5  # Hz

# PLD label -> (api name, scale to API unit)
PLD_SIGNALS: dict[str, tuple[str, float]] = {
    "Press.2s": ("pressure", 1.0),
    "MaskPress.2s": ("maskPressure", 1.0),
    "Leak.2s": ("leak", 60.0),  # L/s -> L/min
    "RespRate.2s": ("respRate", 1.0),
    "TidVol.2s": ("tidalVolume", 1000.0),  # L -> mL
    "MinVent.2s": ("minuteVent", 1.0),
    "FlowLim.2s": ("flowLimitation", 1.0),
    "Snore.2s": ("snore", 1.0),
}

# API names of the signals, in PLD_SIGNALS order (the per-night series).
SERIES_NAMES: tuple[str, ...] = tuple(name for name, _ in PLD_SIGNALS.values())
