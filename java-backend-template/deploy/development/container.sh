#!/usr/bin/env bash
# Only the development image uses this entrypoint, with WORKDIR /app.
set -euo pipefail
fail() { echo "$*" >&2; exit 1; }
ENVIRONMENT=local
source ./runtime.sh
validate_runtime development
[[ -r ./app.jar ]] || fail "Missing application JAR."
case "${1-run}" in
  check) exit 0 ;;
  run) exec java -jar ./app.jar --spring.profiles.active=local ;;
  *) fail "Use run or check." ;;
esac
