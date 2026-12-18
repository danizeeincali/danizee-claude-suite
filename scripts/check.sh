#!/bin/bash
# scripts/check.sh: the checks a change has to pass before its PR merges.
# CI runs this on every pull request (.github/workflows/check.yml), and a session runs it before it reports done.
# It works from a fresh clone on Ubuntu or macOS: dependencies are installed only when they are missing or older
# than the lock file. Every check runs even when an earlier one failed, so one run shows everything that is wrong.
# Exit 0 when all passed, 1 when any failed; the last lines list what failed.

cd "$(dirname "$0")/.." || exit 1

failed=()

run() {
  local name="$1"; shift
  echo "== $name"
  if "$@"; then echo "ok: $name"; else failed+=("$name"); echo "FAILED: $name"; fi
}

# A fresh clone has no node_modules, and without the dependencies some tests fail for the wrong reason.
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules ]; then
  run "install dependencies (npm ci)" npm ci --no-audit --no-fund
fi

# The installed command files (.claude/commands) are generated from the source; a stale copy means a
# command was changed without regenerating it.
run "installed commands match the source (scripts/sync-commands.js --check)" node scripts/sync-commands.js --check

run "tests (npm test)" npm test --silent

echo
if [ "${#failed[@]}" -eq 0 ]; then
  echo "All checks passed."
  exit 0
fi
echo "Checks failed:"
printf -- '- %s\n' "${failed[@]}"
exit 1
