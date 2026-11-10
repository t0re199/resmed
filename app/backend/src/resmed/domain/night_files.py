"""All files of one night (noon-to-noon), grouped by the card scan."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from resmed.domain.file_ref import FileRef


@dataclass(slots=True)
class NightFiles:
    night: date
    files: list[FileRef] = field(default_factory=list)

    def of(self, kind: str) -> list[FileRef]:
        return sorted((f for f in self.files if f.kind == kind), key=lambda f: f.start)

    def fingerprint(self) -> str:
        return "|".join(
            f"{f.path.name}:{f.stamp[0]}:{f.stamp[1]}"
            for f in sorted(self.files, key=lambda f: f.path.name)
        )
