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
A Claude Code Stop hook (`.claude/hooks/validate-on-stop.sh`) runs the gate of each part whose files changed
at the end of a turn (frontend without `npm ci`); a failure is fed back and must be fixed before finishing.

Layout: `app/backend/` (uv project, Python ≥ 3.12, deps in its `pyproject.toml`, never pip) and
`app/frontend/` (npm). `data/`, `.cache/`, `docs/`, `scripts/` stay at the repo root.

## Architecture

- `app/backend/src/resmed/edf.py` – hand-written EDF/EDF+ reader (ResMed files are slightly non-standard: EDF+D, truncated records). No third-party EDF lib.
- `app/backend/src/resmed/loader.py` – scans `data/DATALOG/*/`, groups files into nights, reads `STR.edf` daily records.
- `app/backend/src/resmed/analysis.py` – events, percentiles, sleep/wake estimate, per-night time series.
- `app/backend/src/resmed/store.py` – in-memory index + `.cache/summaries.json` (keyed by file size/mtime fingerprint; bump `CACHE_VERSION` when summary output changes).
- `app/backend/src/resmed/api.py` – FastAPI routes; also serves `app/frontend/dist` with SPA fallback when built.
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
- Sleep/wake is a **heuristic** from breathing variability, leak and settling time (thresholds at the top of `analysis.py`). Always label it as estimated in the UI.

## Conventions

- `data/` and `.cache/` contain personal health data: never commit, never send to external services.
- Time: the device clock has a fixed offset and does **not** observe DST (bed/wake times shifted ~1 h
  at every EU DST change in 2024–26; the clock was set in winter). Backend analysis runs on naive device
  time internally; `app/backend/src/resmed/clock.py` converts at the edges: API emits UTC (`...Z`), `Meta.timeZone`
  (default: this computer's zone, env `RESMED_TZ`) and `clockOffsetMinutes` (default: zone's standard
  offset, env `RESMED_CLOCK_OFFSET_MINUTES`). Frontend displays in `Meta.timeZone`, never the browser's:
  use `timestampMs`/`formatDeviceTime`/`localTimeMs` from `app/frontend/src/lib/dates.ts`.
- No Claude attribution in commits or PRs (enforced in `.claude/settings.json`).
