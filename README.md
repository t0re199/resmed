# ResMed sleep analyzer

A local web app that reads the SD card of a **ResMed AirSense 10** CPAP machine and shows how each
night went: when therapy started and ended, estimated sleep vs. awake time, mask-off breaks, apneas and
hypopneas (AHI), mask leak, pressure and breathing. It works per night, week or month, over any date range.

It runs entirely on your computer: no account, no upload, no ResMed software needed.

> **Not a medical device.** Sleep and wake times are *estimated* from breathing data (the machine has
> no EEG). Use the app to spot trends and discuss them with the doctor, not to make treatment decisions.

## What you can see

**Overview** (any period: last night, this/last week, last 30 days, this/last month, last 3 months,
this year, all, or a custom range; grouped by night, week or month)

- Summary tiles: AHI with severity (normal < 5, mild 5–15, moderate 15–30, severe ≥ 30), average usage,
  estimated sleep, awakenings, % of nights with ≥ 4 h of use, 95th-percentile leak, total events.
- **Night by night** timeline (18:00 → 12:00): asleep, awake with mask on, mask off, plus a tick for every event.
- Breathing events per night/week/month by type (obstructive, central, hypopnea, unclassified) with the AHI trend.
- Time in bed split into sleep / awake / mask off.
- Calendar heatmap of AHI or usage for long ranges.
- Every chart has a "Show table" view. The period is stored in the URL, so views can be bookmarked.

**Single night** (`/night/YYYY-MM-DD`)

- A plain-language summary ("In bed from 23:07 to 07:30… waking up 3 times…") and key figures.
- Sleep band with event markers, then synchronized, zoomable charts of pressure, leak (with the 24 L/min
  "large leak" line), breathing rate, tidal volume, minute ventilation, flow limitation and snore.
- Event list. Click any event to see the raw 25 Hz breathing waveform 90 s before and after it.

## Quick start

Requirements: [uv](https://docs.astral.sh/uv/) and Node.js ≥ 20 (macOS or Linux).

1. **Copy the SD card** into `data/` at the project root, keeping its structure:

   ```
   data/
   ├── Identification.tgt
   ├── STR.edf
   ├── SETTINGS/
   └── DATALOG/
       ├── 20250709/
       └── …
   ```

2. **Start the app**:

   ```bash
   ./run.sh
   ```

   Then open **http://127.0.0.1:8000**. The first run installs and builds the web interface (rebuilt only
   when its code changes) and indexes the whole card (a few seconds); results are cached in `.cache/`, so
   later starts are quick. Press `Ctrl+C` to stop. Use `PORT=8080 ./run.sh` for another port, `./run.sh --build`
   to force a rebuild.

3. **Update with new data**: copy a fresh SD card dump over `data/` and click **Reload data** in the app.

### Development mode

For working on the code, with hot reload on both sides:

```bash
./scripts/dev.sh         # backend :8000 + Vite dev server, open http://localhost:5173
./scripts/backend.sh     # API only, http://127.0.0.1:8000 (auto-reloads on code changes)
./scripts/frontend.sh    # React dev server only, http://localhost:5173 (proxies /api to :8000)
```

## Configuration

All optional, set as environment variables (e.g. `RESMED_TZ=Europe/Rome ./scripts/dev.sh`).

| Variable | Default | Purpose |
|---|---|---|
| `RESMED_DATA` | `./data` | Folder containing the SD card dump |
| `RESMED_TZ` | this computer's time zone | IANA time zone where the machine is used; all times are shown in it |
| `RESMED_CLOCK_OFFSET_MINUTES` | that zone's winter offset (e.g. `60` for CET) | Offset of the machine's clock from UTC (see *Time handling*) |
| `PORT` | `8000` | Port used by `./run.sh` |
| `BACKEND_PORT` / `FRONTEND_PORT` | `8000` / `5173` | Ports used by `scripts/dev.sh` (`BACKEND_PORT` also by `backend.sh` and the Vite proxy) |

## How it works

### The SD card

| File | Content |
|---|---|
| `Identification.tgt` | model, serial number, firmware |
| `STR.edf` | one record per day (last ~13 months only): machine-computed AHI, usage, mask on/off times, settings |
| `DATALOG/<date>/*_PLD.edf` | every 2 s: pressure, leak, breathing rate, tidal volume, minute ventilation, flow limitation, snore. One file per mask-on period |
| `DATALOG/<date>/*_BRP.edf` | 25 Hz airflow and pressure waveform. One file per mask-on period |
| `DATALOG/<date>/*_EVE.edf` | apnea/hypopnea events, timestamped at the **end** of each event |
| `DATALOG/<date>/*_CSL.edf` | Cheyne-Stokes respiration periods |
| `DATALOG/<date>/*_SAD.edf` | SpO2/pulse (empty unless an oximeter is attached) |

Files are EDF/EDF+ and are parsed by a small built-in reader (`app/backend/src/resmed/core/edf.py`).

### What is computed

- **Nights** follow ResMed's noon-to-noon rule: anything before 12:00 belongs to the previous evening.
- **Mask-on periods** are the PLD/BRP files; gaps between them in the same night are **mask off**.
- **AHI** = (apneas + hypopneas) per hour of mask-on time. It matches the AHI the machine itself reports
  (correlation 0.997 over 395 nights).
- **Leak** is the *unintentional* leak the machine reports (mask vent flow excluded), so 0 L/min simply means a good seal.
- **Sleep vs. awake** (estimate), in 30-second steps while the mask is on, flags *awake* when:
  - breathing is irregular (minute ventilation or breathing rate varies a lot over 5 minutes), or
  - there is a large leak, or
  - breathing hasn't yet settled after the mask went on (falling asleep).

  Variability right around a scored apnea is ignored, since that is the disorder, not wakefulness. A wake
  bout of 3 minutes or more that is followed by more sleep counts as an **awakening**.

### Time handling

The AirSense 10 clock has no time zone or daylight-saving setting: it keeps one fixed offset all year
(on this card it was set in winter, so summer nights are recorded an hour "early"). The backend converts
every timestamp to UTC using that fixed offset, and the app displays it in the machine's time zone with
DST applied. Nights across the DST changes therefore show correct bedtimes and durations. If the machine's
clock was set during summer, use `RESMED_CLOCK_OFFSET_MINUTES` to give the summer offset instead
(e.g. `120` for CEST).

## Development

```bash
./validate.sh                 # everything below + shellcheck; run before pushing
app/backend/validate.sh       # uv lock check, ruff (fix, format, check), ty type check, pytest
app/frontend/validate.sh      # npm ci, oxlint, oxfmt (format + check), tsc, vitest, vite build
```

The validate scripts apply lint fixes and formatting, then check. CI (`.github/workflows/ci.yml`) runs the
backend and frontend gates as parallel jobs on every push to `main` and every pull request, fails if they
leave any file changed (i.e. the pushed code wasn't formatted), and runs shellcheck on the scripts.
CI has no SD card data: tests use synthetic data.

Project layout:

```
app/
  backend/              Python (uv project: pyproject.toml, uv.lock)
    src/resmed/
      main.py           FastAPI app factory (+ serves app/frontend/dist when built)
      settings.py       RESMED_* environment configuration
      api/              routers, response schemas, dependency wiring, error handlers
      services/         nights (index, sleep/wake estimate, statistics), flow, device meta
      daos/             SD card reader (files → nights, STR.edf, EDF signals), summary cache (.cache/)
      domain/           dataclasses shared by every layer
      core/             EDF/EDF+ reader, device clock → UTC → local time
    tests/              backend tests (unit/, integration/; synthetic data only)
  frontend/             React + TypeScript + ECharts + TanStack Query (see app/frontend/README.md)
docs/api.md             API contract between backend and frontend
run.sh                  build the UI if needed and serve the app on :8000
scripts/                backend.sh, frontend.sh, dev.sh (development, hot reload)
data/                   SD card dump (git-ignored)
```

API endpoints (full types in [`docs/api.md`](docs/api.md)):

| Route | Returns |
|---|---|
| `GET /api/meta` | device info, time zone, list of nights |
| `GET /api/nights?from=&to=` | per-night summaries |
| `GET /api/nights/{date}?step=` | one night in detail: sleep band, events, time series |
| `GET /api/flow?start=&end=` | raw 25 Hz flow/pressure (max 15 min) |
| `POST /api/reload` | re-scan the data folder |

## Privacy

`data/` and `.cache/` contain personal health data and are git-ignored. Nothing is sent anywhere:
the backend only listens on `127.0.0.1`.
