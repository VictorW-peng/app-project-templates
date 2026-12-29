#!/usr/bin/env bash
set -euo pipefail
fail() { echo "$*" >&2; exit 1; }
ENVIRONMENT=production
source /app/runtime.sh
validate_runtime
[[ -r /app/app.jar ]] || fail "Missing application JAR."
case "${1-run}" in
  check) exec java -jar /app/app.jar --listener ;;
  run) exec java -jar /app/app.jar --spring.profiles.active=production ;;
  *) fail "Use run or check." ;;
esac
