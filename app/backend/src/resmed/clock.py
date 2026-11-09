"""Device clock <-> UTC <-> local time.

The AirSense 10 has no time-zone or DST setting: its clock is a plain wall clock
that someone set once, and it keeps a *fixed* offset from UTC all year. On this
card it was set in winter (bed/wake times jump ~1 h at every EU DST change), so
by default we assume the device runs on the time zone's *standard* offset.

Internally everything stays in naive device time (continuous, no DST gaps).
We convert at the edges:
  * API output: UTC ISO strings with "Z".
  * Night keys: noon-to-noon in the machine's local (DST-aware) time zone.

Configuration (env):
  RESMED_TZ                    IANA zone where the machine is used (default: this computer's zone)
  RESMED_CLOCK_OFFSET_MINUTES  device clock offset from UTC (default: the zone's standard offset)
"""

from __future__ import annotations

import os
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

NOON = timedelta(hours=12)


def _system_zone_name() -> str:
    if tz := os.environ.get("TZ"):
        return tz
    try:
        target = os.readlink("/etc/localtime")
    except OSError:
        return "UTC"
    marker = "zoneinfo/"
    return target.split(marker, 1)[1] if marker in target else "UTC"


def _standard_offset(tz: ZoneInfo) -> timedelta:
    """The zone's non-DST offset: DST always adds time, so take the smaller of Jan/Jul."""
    year = datetime.now().year
    offsets = [datetime(year, m, 15, 12, tzinfo=tz).utcoffset() or timedelta(0) for m in (1, 7)]
    return min(offsets)


class Clock:
    def __init__(self, zone: str | None = None, offset_minutes: int | None = None) -> None:
        name = zone or os.environ.get("RESMED_TZ") or _system_zone_name()
        try:
            self.tz = ZoneInfo(name)
        except (ZoneInfoNotFoundError, ValueError):
            self.tz = ZoneInfo("UTC")
            name = "UTC"
        self.zone = name
        env_offset = os.environ.get("RESMED_CLOCK_OFFSET_MINUTES")
        if offset_minutes is None and env_offset is not None:
            offset_minutes = int(env_offset)
        self.offset = (
            timedelta(minutes=offset_minutes)
            if offset_minutes is not None
            else _standard_offset(self.tz)
        )

    @property
    def offset_minutes(self) -> int:
        return int(self.offset.total_seconds() // 60)

    def to_utc(self, device: datetime) -> datetime:
        return (device - self.offset).replace(tzinfo=UTC)

    def to_local(self, device: datetime) -> datetime:
        return self.to_utc(device).astimezone(self.tz)

    def from_instant(self, ts: datetime) -> datetime:
        """Aware (or naive = UTC) instant -> naive device time."""
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        return ts.astimezone(UTC).replace(tzinfo=None) + self.offset

    def iso(self, device: datetime) -> str:
        return self.to_utc(device).replace(microsecond=0).strftime("%Y-%m-%dT%H:%M:%SZ")

    def night_of(self, device: datetime) -> date:
        """Noon-to-noon night key in local time: before 12:00 belongs to the previous evening."""
        return (self.to_local(device).replace(tzinfo=None) - NOON).date()


class _DefaultClock:
    """Process-wide default clock, created lazily so the env is read on first use."""

    def __init__(self) -> None:
        self.clock: Clock | None = None


_default = _DefaultClock()


def default_clock() -> Clock:
    clock = _default.clock
    if clock is None:
        clock = _default.clock = Clock()
    return clock


def set_default_clock(clock: Clock) -> None:
    _default.clock = clock


__all__ = ["Clock", "default_clock", "set_default_clock"]
