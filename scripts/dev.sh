#!/usr/bin/env bash
# Start backend and frontend together; Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."

BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

# Fail fast if a port is taken (e.g. an older dev.sh still running).
for port in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  if pid=$(lsof -nP -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null | head -1) && [ -n "$pid" ]; then
    echo "Port $port is already in use by: $(ps -o command= -p "$pid" | cut -c1-100) (pid $pid)" >&2
    echo "Stop it first, e.g.: kill $pid" >&2
    exit 1
  fi
done

# Job control: each background job gets its own process group, so cleanup can
# stop the whole tree (uvicorn reloader + worker, npm + vite).
set -m
pids=()
cleanup() {
  trap - INT TERM EXIT
  for pid in "${pids[@]}"; do kill -TERM -- "-$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

BACKEND_PORT="$BACKEND_PORT" ./scripts/backend.sh & pids+=($!)
echo "Waiting for backend on :$BACKEND_PORT..."
until curl -sf "http://127.0.0.1:$BACKEND_PORT/api/meta" -o /dev/null; do
  if ! kill -0 "${pids[0]}" 2>/dev/null; then
    echo "Backend failed to start." >&2
    exit 1
  fi
  sleep 1
done

BACKEND_PORT="$BACKEND_PORT" ./scripts/frontend.sh --port "$FRONTEND_PORT" --strictPort & pids+=($!)
echo "App: http://localhost:$FRONTEND_PORT"

# Exit (and clean up) as soon as either process dies (portable to macOS bash 3.2).
while kill -0 "${pids[0]}" 2>/dev/null && kill -0 "${pids[1]}" 2>/dev/null; do
  sleep 1
done
