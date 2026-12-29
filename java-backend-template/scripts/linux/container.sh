#!/usr/bin/env bash
set -euo pipefail
fail() { echo "$*" >&2; exit 1; }
ENVIRONMENT="${APP_ENV-production}"
[[ "$ENVIRONMENT" =~ ^(test|production)$ ]] || fail "Invalid runtime environment."
JAR=/app/app.jar
source /app/runtime.sh
validate_runtime
[[ -r /app/app.jar ]] || fail "Missing application JAR."
case "${1-run}" in
  check) exit 0 ;;
  db-inspect|db-validate|db-prepare|db-migrate|admin-init|prepare) exec java -jar /app/app.jar "--startup-action=$1" ;;
  run) exec java -jar /app/app.jar ;;
  *) fail "Use run, check or a supported database action." ;;
esac
