#!/usr/bin/env bash
# Start the FastAPI backend on http://127.0.0.1:8000 (auto-reloads on code changes).
# Data folder defaults to ./data; override with RESMED_DATA=/path/to/sdcard.
set -euo pipefail
cd "$(dirname "$0")/../app/backend"
uv sync --quiet
exec uv run resmed --reload --port "${BACKEND_PORT:-8000}" "$@"
