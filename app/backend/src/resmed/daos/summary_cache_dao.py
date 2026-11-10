"""``.cache/summaries.json``: night summaries keyed by night, each with its file fingerprint."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from pydantic import TypeAdapter, ValidationError

from resmed.domain.night_summary import NightSummary

CACHE_VERSION = 4  # bump when the summary output or its encoding changes


@dataclass(frozen=True, kw_only=True)
class CachedSummary:
    fingerprint: str
    summary: NightSummary


_ENTRIES = TypeAdapter(dict[str, CachedSummary])


class SummaryCacheDao:
    def __init__(self, path: Path) -> None:
        self.path = path

    def load(self) -> dict[str, CachedSummary]:
        """Entries keyed by ISO night date; empty when missing, unreadable or another version."""
        try:
            raw = json.loads(self.path.read_text())
            if raw.get("version") != CACHE_VERSION:
                return {}
            return _ENTRIES.validate_python(raw.get("nights", {}))
        except (OSError, json.JSONDecodeError, ValidationError, AttributeError):
            return {}

    def save(self, entries: dict[str, CachedSummary]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        nights = _ENTRIES.dump_python(entries, mode="json")
        self.path.write_text(json.dumps({"version": CACHE_VERSION, "nights": nights}))
