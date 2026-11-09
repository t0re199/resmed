#!/usr/bin/env bash
# Use the app: one server on http://127.0.0.1:${PORT:-8000} serving the UI and the API.
# Builds the frontend first when it's missing or older than its sources (--build forces it).
# For development with hot reload use scripts/dev.sh instead.
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-8000}"
FRONTEND=app/frontend
DIST="$FRONTEND/dist/index.html"

force_build=false
for arg in "$@"; do
  case "$arg" in
    --build) force_build=true ;;
    -h | --help)
      echo "usage: ./run.sh [--build]   (env: PORT, RESMED_DATA, RESMED_TZ, RESMED_CLOCK_OFFSET_MINUTES)"
      exit 0
      ;;
    *)
      echo "unknown option: $arg (try --help)" >&2
      exit 2
      ;;
  esac
done

for tool in uv npm; do
  command -v "$tool" >/dev/null 2>&1 || { echo "$tool is required but not installed" >&2; exit 1; }
done

if pid=$(lsof -nP -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | head -1) && [ -n "$pid" ]; then
  echo "Port $PORT is already in use by: $(ps -o command= -p "$pid" | cut -c1-100) (pid $pid)" >&2
  echo "Stop it first (kill $pid) or pick another port: PORT=8080 ./run.sh" >&2
  exit 1
fi

needs_build() {
  $force_build && return 0
  [ -f "$DIST" ] || return 0
  # Any source, config or lockfile newer than the last build?
  [ -n "$(find "$FRONTEND/src" "$FRONTEND/public" "$FRONTEND/index.html" "$FRONTEND/package-lock.json" \
    "$FRONTEND/vite.config.ts" -newer "$DIST" -print -quit)" ]
}

if needs_build; then
  echo "==> Building the frontend"
  [ -d "$FRONTEND/node_modules" ] || (cd "$FRONTEND" && npm ci --no-audit --no-fund)
  (cd "$FRONTEND" && npm run build)
fi

echo "==> Starting on http://127.0.0.1:$PORT  (Ctrl+C to stop)"
cd app/backend
uv sync --quiet
exec uv run resmed --port "$PORT"
