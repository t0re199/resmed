"""The HTTP contract (docs/api.md) end to end on a synthetic SD card."""

from collections.abc import Iterator
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from resmed.daos.summary_cache_dao import CACHE_VERSION
from resmed.main import create_app
from resmed.settings import Settings
from tests.conftest import EdfWriter

NIGHT = "2025-07-09"
START = datetime(2025, 7, 9, 21, 27, 45)  # device clock = UTC + 60 min
START_UTC = "2025-07-09T20:27:45Z"
PLD_SAMPLES = 1800  # one hour at 0.5 Hz
BRP_SAMPLES = 25 * 600  # ten minutes at 25 Hz


@pytest.fixture
def client(tmp_path: Path, edf_writer: EdfWriter) -> Iterator[TestClient]:
    data = tmp_path / "data"
    night_dir = data / "DATALOG" / "20250709"
    night_dir.mkdir(parents=True)
    (data / "Identification.tgt").write_text("#SRN 12345\n#PNA AirSense_10_AutoSet\n")
    rng = np.random.default_rng(0)
    pld = {
        "MinVent.2s": 7 + rng.normal(0, 0.2, PLD_SAMPLES),
        "RespRate.2s": 15 + rng.normal(0, 0.3, PLD_SAMPLES),
        "Leak.2s": np.zeros(PLD_SAMPLES),
        "Press.2s": np.full(PLD_SAMPLES, 8.0),
    }
    edf_writer(night_dir / "20250709_212745_PLD.edf", START, pld, 30)
    brp = {"Flow.40ms": np.full(BRP_SAMPLES, 0.5), "Press.40ms": np.full(BRP_SAMPLES, 8.0)}
    edf_writer(night_dir / "20250709_212745_BRP.edf", START, brp, 1500)
    settings = Settings(
        data=data, tz="Europe/Berlin", clock_offset_minutes=60, frontend_dist=tmp_path / "none"
    )
    with TestClient(create_app(settings)) as c:
        yield c


def test_meta(client: TestClient) -> None:
    body = client.get("/api/meta").json()
    assert body == {
        "device": {"model": "AirSense 10 AutoSet", "serial": "12345", "firmware": None},
        "firstNight": NIGHT,
        "lastNight": NIGHT,
        "nights": [NIGHT],
        "timeZone": "Europe/Berlin",
        "clockOffsetMinutes": 60,
    }


def test_nights_summary_and_cache(client: TestClient, tmp_path: Path) -> None:
    (summary,) = client.get("/api/nights").json()
    assert summary["date"] == NIGHT
    assert summary["start"] == START_UTC
    assert summary["end"] == "2025-07-09T21:27:45Z"
    assert summary["usageMinutes"] == 60.0
    assert summary["pressure"] == {"p50": 8.0, "p95": 8.0, "max": 8.0}
    assert summary["events"] == {"obstructive": 0, "central": 0, "hypopnea": 0, "unclassified": 0}
    assert summary["settings"] is None and summary["deviceAhi"] is None
    assert client.get(f"/api/nights?from={NIGHT}&to={NIGHT}").json() == [summary]
    assert client.get("/api/nights?from=2025-07-10").json() == []
    cache = (tmp_path / ".cache" / "summaries.json").read_text()
    assert f'"version": {CACHE_VERSION}' in cache


def test_night_detail(client: TestClient) -> None:
    body = client.get(f"/api/nights/{NIGHT}?step=60").json()
    assert body["summary"] == client.get("/api/nights").json()[0]
    assert body["segments"] == [{"start": START_UTC, "end": "2025-07-09T21:27:45Z"}]
    assert body["hypnogram"][0]["start"] == START_UTC
    assert body["hypnogram"][-1]["end"] == "2025-07-09T21:27:45Z"
    series = body["series"]
    assert series["start"] == START_UTC and series["stepSec"] == 60
    assert len(series["pressure"]) == len(series["snore"]) == 60
    assert series["pressure"][0] == 8.0 and series["snore"][0] is None
    assert body["events"] == [] and body["csr"] == []


def test_night_errors(client: TestClient) -> None:
    missing = client.get("/api/nights/2025-07-10")
    assert missing.status_code == 404
    assert missing.json() == {"detail": "no data for night 2025-07-10"}
    bad = client.get("/api/nights/xx")
    assert bad.status_code == 400
    assert bad.json() == {"detail": "invalid date: expected YYYY-MM-DD"}
    assert client.get("/api/nights?from=2025-13-01").status_code == 400
    assert client.get(f"/api/nights/{NIGHT}?step=1").status_code == 422


def test_flow(client: TestClient) -> None:
    body = client.get(
        "/api/flow", params={"start": "2025-07-09T20:30:00Z", "end": "2025-07-09T20:31:00Z"}
    ).json()
    assert body["start"] == "2025-07-09T20:30:00Z" and body["sampleRate"] == 25.0
    assert len(body["flow"]) == 25 * 60
    assert body["flow"][0] == 30.0  # 0.5 L/s -> L/min
    assert body["pressure"][0] == 8.0
    # After the BRP file ends (10 min): no samples.
    late = client.get(
        "/api/flow", params={"start": "2025-07-09T20:40:00Z", "end": "2025-07-09T20:41:00Z"}
    ).json()
    assert set(late["flow"]) == {None}


def test_flow_window_errors(client: TestClient) -> None:
    reversed_ = client.get(
        "/api/flow", params={"start": "2025-07-09T20:31:00Z", "end": "2025-07-09T20:30:00Z"}
    )
    assert reversed_.status_code == 400
    assert reversed_.json() == {"detail": "end must be after start"}
    too_long = client.get(
        "/api/flow", params={"start": "2025-07-09T20:30:00Z", "end": "2025-07-09T20:46:00Z"}
    )
    assert too_long.status_code == 400
    assert too_long.json() == {"detail": "window too large (max 15 min)"}


def test_reload_returns_meta(client: TestClient) -> None:
    assert client.post("/api/reload").json() == client.get("/api/meta").json()
