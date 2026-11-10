# ResMed analyzer – HTTP API contract

Backend: FastAPI on `http://127.0.0.1:8000`, all routes under `/api`.
All timestamps are **UTC instants**, ISO with `Z`, e.g. `"2025-07-09T20:27:45Z"`.
The machine's own clock has a fixed offset and ignores DST; the backend converts it to UTC
(see `app/backend/src/resmed/core/clock.py`). Clients should display times in `Meta.timeZone`.
A **night** is keyed by the calendar date of the evening it starts, noon-to-noon in the machine's
**local** time zone (anything before 12:00 local belongs to the previous date). Example: therapy from
22:27 on 2025-07-09 to 06:07 on 2025-07-10 (Berlin time) is night `"2025-07-09"`.

Leak is *unintentional* leak as reported by the machine (mask vent flow excluded), so 0 L/min is normal with a good seal.
Events may fall a few seconds after the last segment `end` (the machine closes the flow file before logging the final event).

Numbers: minutes for durations, L/min for leak and minute ventilation, cmH2O for pressure,
mL for tidal volume, breaths/min for respiratory rate. `null` = not available.

## TypeScript types

```ts
type EventType = "obstructive" | "central" | "hypopnea" | "unclassified";
type SleepState = "asleep" | "awake" | "mask_off";

interface Percentiles { p50: number | null; p95: number | null; max: number | null }

interface NightSummary {
  date: string;                 // "YYYY-MM-DD" night key
  start: string;                // first mask on
  end: string;                  // last mask off
  usageMinutes: number;         // total mask-on time
  inBedMinutes: number;         // end - start
  sleepMinutes: number;         // estimated asleep (mask on and breathing looks like sleep)
  awakeMinutes: number;         // estimated awake while mask on
  maskOffMinutes: number;       // gaps between mask-on periods inside the night
  sleepEfficiency: number | null; // sleepMinutes / inBedMinutes, 0..1
  awakenings: number;           // wake bouts >= 3 min (mask on or off) after first sleep
  maskOffCount: number;         // number of mask-off gaps inside the night
  sessions: number;             // number of mask-on periods
  events: { obstructive: number; central: number; hypopnea: number; unclassified: number };
  csrMinutes: number;           // Cheyne-Stokes respiration minutes
  ahi: number;                  // (all apneas + hypopneas) / usage hours
  oai: number; cai: number; hi: number; uai: number;
  deviceAhi: number | null;     // AHI reported by the machine (STR.edf), when available
  leak: Percentiles;            // L/min
  pressure: Percentiles;        // cmH2O
  respRate: Percentiles;        // bpm
  tidalVolume: Percentiles;     // mL
  minuteVent: Percentiles;      // L/min
  flowLimitation: Percentiles;  // 0..1
  snore: Percentiles;           // arbitrary units
  settings: { mode: string | null; minPressure: number | null; maxPressure: number | null; eprLevel: number | null } | null;
}

interface Meta {
  device: { model: string; serial: string; firmware: string | null };
  firstNight: string | null;    // "YYYY-MM-DD"
  lastNight: string | null;
  nights: string[];             // all night keys with data, ascending
  timeZone: string;             // IANA zone the machine is used in, e.g. "Europe/Berlin" — display times in it
  clockOffsetMinutes: number;   // device clock = UTC + this (fixed, no DST)
}

interface NightDetail {
  summary: NightSummary;
  segments: { start: string; end: string }[];                  // mask-on periods
  hypnogram: { start: string; end: string; state: SleepState }[]; // contiguous, covers start..end
  events: { time: string; type: EventType; durationSec: number | null }[]; // time = event START (machine logs the end; we subtract duration). Hypopneas have no duration -> null, time = detection time
  csr: { start: string; end: string }[];
  series: {
    start: string;              // timestamp of index 0 (== summary.start, aligned)
    stepSec: number;            // sample spacing
    // arrays all same length; null where mask was off
    pressure: (number | null)[];
    maskPressure: (number | null)[];
    leak: (number | null)[];
    respRate: (number | null)[];
    tidalVolume: (number | null)[];
    minuteVent: (number | null)[];
    flowLimitation: (number | null)[];
    snore: (number | null)[];
  };
}

interface FlowWindow {
  start: string;                // timestamp of sample 0
  sampleRate: number;           // Hz (25)
  flow: (number | null)[];      // L/min
  pressure: (number | null)[];  // cmH2O
}
```

## Routes

| Route | Returns |
|---|---|
| `GET /api/meta` | `Meta` |
| `GET /api/nights?from=YYYY-MM-DD&to=YYYY-MM-DD` | `NightSummary[]` – only nights with data, ascending; both params optional, inclusive |
| `GET /api/nights/{date}?step=10` | `NightDetail` – `step` = series resolution in seconds (2..300, default 10); 404 if no data |
| `GET /api/flow?start=ISO&end=ISO` (instants, `Z` or offset; naive = UTC) | `FlowWindow` – raw 25 Hz flow/pressure; window max 15 min; 400 if larger |
| `POST /api/reload` | `Meta` – re-scans the data folder (after copying a fresh SD card) |

Aggregation by week/month/etc. is done **client-side** from `NightSummary[]` (≈1100 nights total, small).
