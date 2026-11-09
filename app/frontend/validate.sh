#!/usr/bin/env bash
# Frontend gate (app/frontend): install from the lockfile, lint, format (+ check), type check,
# unit tests, production build. Stops at the first failure; runnable from any directory. Needs
# neither the backend nor data/: tests are pure and the build only bundles.
set -euo pipefail
cd "$(dirname "$0")"
run() { echo "==> $*"; "$@"; }
# --no-install skips `npm ci` (which wipes node_modules and would break a running dev server);
# the Claude Code Stop hook uses it. CI and the root validate.sh always install.
if [[ "${1:-}" != "--no-install" ]]; then
  run npm ci --no-audit --no-fund # fails when package-lock.json does not match package.json
fi
run npm run lint                  # oxlint --deny-warnings
run npm run format                # oxfmt (writes)
run npm run format:check          # oxfmt --check: formatting is stable
run npm run typecheck             # tsc -b --noEmit: app (tsconfig.app.json) + vite config (tsconfig.node.json)
run npm test                      # vitest run
run npm run build                 # tsc -b && vite build -> dist/, what the backend serves at /
echo "app/frontend/validate.sh: all steps green"
