"""One mask-on period: the PLD signals between mask on and mask off."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

import numpy as np


@dataclass(slots=True)
class Segment:
    start: datetime
    end: datetime
    data: dict[str, np.ndarray]  # api name -> 0.5 Hz values in API units

    @property
    def minutes(self) -> float:
        return (self.end - self.start).total_seconds() / 60
