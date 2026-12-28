#!/usr/bin/env bash
set -euo pipefail
fail() { echo "$*" >&2; exit 1; }
ENVIRONMENT=production
source /app/runtime.sh
validate_runtime
[[ -r /app/app.jar ]] || fail "Missing application JAR."
case "${1-run}" in
  check) exit 0 ;;
  db-inspect|db-validate|db-prepare|db-migrate|db-handoff|admin-init|prepare) exec java -jar /app/app.jar "--startup-action=$1" ;;
  run) exec java -jar /app/app.jar --spring.profiles.active=production ;;
  *) fail "Use run, check or a supported database action." ;;
esac
