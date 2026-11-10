"""One day of STR.edf (machine-computed daily summary)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(slots=True)
class StrDay:
    values: dict[str, float]
    mask_on: list[float]  # minutes since noon
    mask_off: list[float]

    def get(self, key: str) -> float | None:
        v = self.values.get(key)
        # Values are float32 in the EDF; round away the representation noise.
        return None if v is None or v < 0 else round(float(v), 2)
