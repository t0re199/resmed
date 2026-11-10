"""Backend configuration from ``RESMED_*`` environment variables.

    RESMED_DATA                  SD card dump (default: <repo>/data)
    RESMED_TZ                    IANA zone where the machine is used (default: this computer's zone)
    RESMED_CLOCK_OFFSET_MINUTES  device clock offset from UTC (default: the zone's standard offset)

Only the composition roots (``main.py``, ``api/dependencies.py``) read ``Settings``; everything
else receives the values it needs through ``__init__``.
"""

from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Layout: <repo>/app/backend/src/resmed/settings.py
APP_ROOT = Path(__file__).resolve().parents[3]
REPO_ROOT = APP_ROOT.parent


class Settings(BaseSettings):
    """All runtime configuration; ``None`` clock values fall back to the computer's zone."""

    model_config = SettingsConfigDict(env_prefix="RESMED_", extra="ignore")

    data: Path = REPO_ROOT / "data"
    tz: str | None = None
    clock_offset_minutes: int | None = None
    frontend_dist: Path = APP_ROOT / "frontend" / "dist"

    @property
    def summary_cache_path(self) -> Path:
        """``.cache/summaries.json`` next to the data folder."""
        return self.data.parent / ".cache" / "summaries.json"
