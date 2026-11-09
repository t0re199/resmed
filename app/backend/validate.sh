#!/usr/bin/env bash
# Backend validation sequence: stops at the first failure.
# Needs no SD card: the tests build synthetic EDF files, so it runs in CI without data/.
set -euo pipefail
cd "$(dirname "$0")"
run() { echo "==> $*"; "$@"; }
run uv lock --check
run uv run ruff check --fix .
run uv run ruff format .
run uv run ruff format --check .
run uv run ty check
run uv run pytest -q
echo "app/backend/validate.sh: all steps green"
