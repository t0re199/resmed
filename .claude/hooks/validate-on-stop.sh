#!/usr/bin/env bash
# Claude Code Stop hook: when Claude finishes a turn that changed backend, frontend or script
# files, run only the affected gate(s). On failure, exit 2 so the error is fed back to Claude
# (the turn continues and it must fix it). Unchanged files since the last check -> no-op, so
# turns that edit nothing, or re-stops after a reported failure, cost nothing.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0

STATE_DIR=.cache
STATE="$STATE_DIR/claude-validate.state"   # .cache/ is git-ignored
MAX_BLOCKS=3                               # stop blocking after this many failed attempts in a row

# Fingerprint of the uncommitted state of a path set: tracked diffs + untracked file contents.
fingerprint() {
  {
    git diff HEAD -- "$@" 2>/dev/null
    git ls-files --others --exclude-standard -z -- "$@" 2>/dev/null | xargs -0 cat 2>/dev/null
  } | shasum | cut -c1-40
}
# Paths each gate covers.
paths_for() {
  case $1 in
    backend) echo app/backend ;;
    frontend) echo app/frontend ;;
    scripts) echo validate.sh run.sh scripts .claude/hooks ;;
  esac
}

read_state() { grep -E "^$1=" "$STATE" 2>/dev/null | cut -d= -f2; }
write_state() {
  mkdir -p "$STATE_DIR"
  { grep -vE "^$1=" "$STATE" 2>/dev/null; echo "$1=$2"; } > "$STATE.tmp" && mv "$STATE.tmp" "$STATE"
}

# A part needs checking if it has uncommitted changes that differ from the last checked state.
needs_check() {
  local name=$1; shift
  [ -z "$(git status --porcelain -- "$@" 2>/dev/null)" ] && return 1
  [ "$(fingerprint "$@")" != "$(read_state "$name")" ]
}

log=$(mktemp)
trap 'rm -f "$log"' EXIT
failed=()
ran=()

# check NAME CMD...: run CMD if NAME's paths changed since they were last checked.
check() {
  local name=$1; shift
  local paths
  read -ra paths <<<"$(paths_for "$name")"
  needs_check "$name" "${paths[@]}" || return 0
  ran+=("$name")
  if ! "$@" >>"$log" 2>&1; then failed+=("$name"); fi
  # Record the state *after* the run: the gates apply ruff/oxfmt fixes, which change files.
  write_state "$name" "$(fingerprint "${paths[@]}")"
}

# shellcheck disable=SC2329  # invoked indirectly through check
scripts_gate() {
  local files=(validate.sh run.sh scripts/*.sh app/*/validate.sh .claude/hooks/*.sh)
  for f in "${files[@]}"; do bash -n "$f" || return 1; done
  if command -v shellcheck >/dev/null 2>&1; then shellcheck "${files[@]}"; fi
}

check backend app/backend/validate.sh
check frontend app/frontend/validate.sh --no-install
check scripts scripts_gate

if [ ${#ran[@]} -eq 0 ]; then
  # Nothing to check; a clean tree also resets the failed-attempt counter.
  # shellcheck disable=SC2046  # word splitting of the path lists is intended
  [ -z "$(git status --porcelain -- $(paths_for backend) $(paths_for frontend) $(paths_for scripts))" ] &&
    write_state blocks 0
  exit 0
fi

if [ ${#failed[@]} -eq 0 ]; then
  write_state blocks 0
  printf '{"systemMessage": "validate: %s green"}\n' "${ran[*]}"
  exit 0
fi

blocks=$(( $(read_state blocks || echo 0) + 1 ))
write_state blocks "$blocks"
if [ "$blocks" -gt "$MAX_BLOCKS" ]; then
  printf '{"systemMessage": "validate: %s still failing after %d attempts, not blocking again"}\n' \
    "${failed[*]}" "$MAX_BLOCKS"
  exit 0
fi
{
  echo "Validation failed for: ${failed[*]} (attempt $blocks/$MAX_BLOCKS). Fix it, then finish."
  echo "--- last 60 lines ---"
  tail -n 60 "$log"
} >&2
exit 2
