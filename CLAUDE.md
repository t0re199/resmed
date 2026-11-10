# CLAUDE.md

Sleep analyzer for a ResMed AirSense 10 AutoSet CPAP (SD card dump in `data/`, label R222-7126/2).
Python/FastAPI backend parses the EDF files; React frontend in `app/frontend/` visualizes nights, weeks, months.

## Commands

```bash
./run.sh                         # use the app: builds app/frontend/dist if stale, one server on :8000
./scripts/dev.sh                 # develop: backend :8000 + Vite :5173 with hot reload (Ctrl+C stops both)
./scripts/backend.sh             # API only, auto-reload
./scripts/frontend.sh            # Vite dev server, proxies /api -> :8000
./validate.sh                    # full gate (backend + frontend + shellcheck); run before committing
app/backend/validate.sh          # uv lock --check, ruff check --fix, ruff format, ty check, pytest
app/frontend/validate.sh         # npm ci, oxlint, oxfmt, tsc, vitest, vite build
```

Linters: ruff + ty (backend, config in `app/backend/pyproject.toml`), oxlint + oxfmt (frontend). CI in
`.github/workflows/ci.yml` runs both gates and fails on any diff they leave. Tests must not need `data/`.

Layout: `app/backend/` (uv project, Python ≥ 3.12, deps in its `pyproject.toml`, never pip) and
`app/frontend/` (npm). `data/`, `.cache/`, `docs/`, `scripts/` stay at the repo root.

## Architecture

Backend (`app/backend/src/resmed/`), layered: routers → services → DAOs, with `domain/` records shared by all.

- `main.py` – app factory (`create_app(settings)`, uvicorn target `resmed.main:app_from_env`); lifespan indexes the card; serves `app/frontend/dist` with SPA fallback when built. `cli.py` – the `resmed` script.
- `settings.py` – `RESMED_*` env (pydantic-settings). Only `main.py` and `api/dependencies.py` read it.
- `api/dependencies.py` – composition root: builds `Clock`, DAOs, `NightIndex` once (`app.state.resources`), services per request.
- `api/routers/` – thin HTTP handlers; `api/schemas/` – camelCase response models with `from_domain`; `api/exception_handlers.py` – `ServiceException.kind` → 400/404 with `{"detail": ...}`.
- `services/nights/` – `night_index.py` (in-memory index + LRU of parsed nights), `sleep_wake.py` (heuristic), `summarizer.py`, `night_detail_builder.py`, `night_service.py`. `services/flow/`, `services/device/` – flow window, meta/reload.
- `daos/card_dao.py` – scans `data/DATALOG/*/`, groups files into nights, reads `STR.edf` and the per-night EDF files (PLD segments, EVE/CSL events, BRP flow) into domain records in API units.
- `daos/summary_cache_dao.py` – `.cache/summaries.json` (keyed by file size/mtime fingerprint; bump `CACHE_VERSION` when summary output changes).
- `core/edf.py` – hand-written EDF/EDF+ reader (ResMed files are slightly non-standard: EDF+D, truncated records). No third-party EDF lib. `core/clock.py` – device clock ↔ UTC ↔ local.
- `domain/` – dataclasses, one concept per file. Naive datetimes = device time, aware = UTC (services convert with the injected `Clock`; no global clock).
- `docs/api.md` – **the API contract** between backend and frontend. Change it together with both sides.
- `app/frontend/` – Vite + React + TS + ECharts + TanStack Query. Week/month aggregation happens client-side from `NightSummary[]`.

## Domain facts (verified against this card — don't re-derive)

- Night key = evening date, noon-to-noon in **local** time (`clock.night_of`).
- One `PLD`/`BRP` file per mask-on period; gaps between them = mask off.
- `EVE` annotations are stamped at the event **end**; start = onset − duration. Hypopneas have no duration.
- Event labels: `Obstructive Apnea`, `Central Apnea`, `Hypopnea`, `Apnea` (unclassified); `CSL` has `CSR Start/End`.
- Units in files: Leak L/s (API: L/min ×60), TidVol L (API: mL ×1000), BRP flow L/s (API: L/min).
- `STR.edf` covers only the last ~418 days; `MaskOn/MaskOff` are minutes since noon (10 slots/day), −1 = empty.
- Computed AHI matches the device `STR` AHI (r ≈ 0.997) — use that as a regression check after analysis changes.
- SpO2/Pulse (`SAD`) are all −1: no oximeter attached.
- Sleep/wake is a **heuristic** from breathing variability, leak and settling time (thresholds at the top of `services/nights/sleep_wake.py`). Always label it as estimated in the UI.

## Conventions

- `data/` and `.cache/` contain personal health data: never commit, never send to external services.
- Time: the device clock has a fixed offset and does **not** observe DST (bed/wake times shifted ~1 h
  at every EU DST change in 2024–26; the clock was set in winter). Backend analysis runs on naive device
  time internally; `app/backend/src/resmed/core/clock.py` converts at the edges: API emits UTC (`...Z`), `Meta.timeZone`
  (default: this computer's zone, env `RESMED_TZ`) and `clockOffsetMinutes` (default: zone's standard
  offset, env `RESMED_CLOCK_OFFSET_MINUTES`). Frontend displays in `Meta.timeZone`, never the browser's:
  use `timestampMs`/`formatDeviceTime`/`localTimeMs` from `app/frontend/src/lib/dates.ts`.
- No Claude attribution in commits or PRs (enforced in `.claude/settings.json`).
