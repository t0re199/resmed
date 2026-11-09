"""FastAPI app exposing the analyzed SD-card data (see docs/api.md)."""

from __future__ import annotations

import os
from datetime import date, datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from resmed.analysis import detail
from resmed.clock import default_clock
from resmed.store import Store

# Layout: <repo>/app/backend/src/resmed/api.py
APP_ROOT = Path(__file__).resolve().parents[3]
REPO_ROOT = APP_ROOT.parent
DATA_DIR = Path(os.environ.get("RESMED_DATA", REPO_ROOT / "data"))
WEB_DIST = APP_ROOT / "frontend" / "dist"
MAX_FLOW_SECONDS = 15 * 60

app = FastAPI(title="ResMed sleep analyzer")
app.add_middleware(GZipMiddleware, minimum_size=2048)
store = Store(DATA_DIR)


def _parse_date(value: str, name: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise HTTPException(400, f"invalid {name}: expected YYYY-MM-DD") from None


def _date(value: str | None, name: str) -> date | None:
    return None if value is None else _parse_date(value, name)


@app.get("/api/meta")
def meta() -> dict:
    return store.meta()


@app.get("/api/nights")
def nights(
    from_: str | None = Query(None, alias="from"),
    to: str | None = None,
) -> list[dict]:
    return store.nights(_date(from_, "from"), _date(to, "to"))


@app.get("/api/nights/{night}")
def night_detail(night: str, step: int = Query(10, ge=2, le=300)) -> dict:
    d = _parse_date(night, "date")
    n = store.night(d)
    summary = store.summaries.get(d)
    if n is None or summary is None:
        raise HTTPException(404, f"no data for night {night}")
    return detail(n, summary, step)


@app.get("/api/flow")
def flow(start: datetime, end: datetime) -> dict:
    span = (end - start).total_seconds()
    if span <= 0:
        raise HTTPException(400, "end must be after start")
    if span > MAX_FLOW_SECONDS:
        raise HTTPException(400, f"window too large (max {MAX_FLOW_SECONDS // 60} min)")
    # Instants (ISO with Z/offset; naive = UTC) -> device clock time used by the files.
    clock = default_clock()
    return store.flow(clock.from_instant(start), clock.from_instant(end))


@app.post("/api/reload")
def reload() -> dict:
    """Re-scan the data folder (e.g. after copying a fresh SD card dump)."""
    store.reload()
    return store.meta()


# Serve the built frontend (app/frontend/dist) when present, with SPA fallback.
if WEB_DIST.exists():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        target = WEB_DIST / path
        if path and target.is_file() and WEB_DIST in target.resolve().parents:
            return FileResponse(target)
        return FileResponse(WEB_DIST / "index.html")
