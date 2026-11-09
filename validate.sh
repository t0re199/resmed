#!/usr/bin/env bash
# Full validation: backend gate, then frontend gate, then the helper scripts.
# Stops at the first failure; runnable from any directory. CI runs the two app gates as
# parallel jobs (.github/workflows/ci.yml); this script is the local equivalent of all of it.
set -euo pipefail
cd "$(dirname "$0")"
run() { echo "==> $*"; "$@"; }

# Backend: uv lock check, ruff (fix + format + check), ty, pytest
run app/backend/validate.sh
# Frontend: npm ci, oxlint, oxfmt (+ check), tsc, vitest, vite build
run app/frontend/validate.sh

# Shell scripts: syntax always, shellcheck when installed (CI always has it).
for script in validate.sh run.sh scripts/*.sh app/*/validate.sh .claude/hooks/*.sh; do
  run bash -n "$script"
done
if command -v shellcheck >/dev/null 2>&1; then
  run shellcheck validate.sh run.sh scripts/*.sh app/*/validate.sh .claude/hooks/*.sh
else
  echo "==> shellcheck not installed, skipped (brew install shellcheck)"
fi

echo "validate.sh: all steps green"
