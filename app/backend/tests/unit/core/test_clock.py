from datetime import date, datetime

from resmed.core.clock import Clock


def test_night_of_noon_boundary() -> None:
    c = Clock("Europe/Berlin")
    assert c.night_of(datetime(2025, 7, 10, 4, 0)) == date(2025, 7, 9)
    assert c.night_of(datetime(2025, 7, 10, 12, 0)) == date(2025, 7, 10)
    assert c.night_of(datetime(2025, 7, 9, 23, 0)) == date(2025, 7, 9)


def test_clock_fixed_offset_device_to_utc_and_local() -> None:
    c = Clock("Europe/Berlin")  # default offset = standard (CET, +60)
    assert c.offset_minutes == 60
    # Summer night: device 22:30 (CET clock) == 21:30 UTC == 23:30 CEST local.
    dev = datetime(2025, 7, 9, 22, 30)
    assert c.iso(dev) == "2025-07-09T21:30:00Z"
    assert c.to_local(dev).hour == 23
    # Winter: device time == local time.
    assert c.to_local(datetime(2025, 1, 9, 22, 30)).hour == 22
    # Round trip instant -> device.
    assert c.from_instant(c.to_utc(dev)) == dev
    # Night key uses local time: device 11:30 in summer is 12:30 local -> same day.
    assert c.night_of(datetime(2025, 7, 10, 11, 30)) == date(2025, 7, 10)
    assert c.night_of(datetime(2025, 1, 10, 11, 30)) == date(2025, 1, 9)


def test_explicit_offset_overrides_the_standard_one() -> None:
    assert Clock("Europe/Berlin", 120).offset_minutes == 120
