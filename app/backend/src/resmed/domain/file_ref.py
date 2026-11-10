"""One EDF file of a night on the SD card."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path


@dataclass(slots=True, frozen=True)
class FileRef:
    path: Path
    kind: str  # BRP, PLD, SAD, EVE, CSL
    start: datetime
    duration: float  # seconds (0 for annotation files)

    @property
    def end(self) -> datetime:
        return self.start + timedelta(seconds=self.duration)

    @property
    def stamp(self) -> tuple[int, int]:
        st = self.path.stat()
        return (st.st_size, int(st.st_mtime))
