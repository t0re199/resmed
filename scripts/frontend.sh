#!/usr/bin/env bash
# Start the React dev server (Vite); /api is proxied to the backend on :8000.
set -euo pipefail
cd "$(dirname "$0")/../app/frontend"
[ -d node_modules ] || npm install
exec npm run dev -- "$@"
