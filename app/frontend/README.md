# Sleep therapy web app

React + TypeScript front end for the ResMed AirSense 10 analyzer. It talks to the
FastAPI backend described in `../../docs/api.md`.

```bash
npm install
npm run dev        # http://localhost:5173, proxies /api -> http://127.0.0.1:8000
npm run build      # type-check + production build into dist/ (served by the backend at /)
npm run preview    # serve dist/ on :4173 with the same /api proxy
npm run lint       # oxlint --deny-warnings (no `as`, no `!`, no `any`, exhaustive deps)
npm run format     # oxfmt (config in .oxfmtrc.json); format:check only verifies
npm run typecheck  # tsc -b --noEmit: the app and vite.config.ts
npm test           # vitest: period ranges, aggregation, zoom resolution
./validate.sh      # the full gate: npm ci, lint, format, typecheck, test, build
```

Layout: `src/api` (zod schemas, typed client, TanStack Query hooks), `src/lib`
(period ranges, client-side aggregation, formatting), `src/charts` (ECharts setup,
palette, theme), `src/components` (controls, tiles, overview charts, `night/` detail),
`src/pages` (overview `/` and night `/night/:date`). The period lives in the URL
(`?p=last-30&g=week` or `?from=2025-07-01&to=2025-07-31`).
