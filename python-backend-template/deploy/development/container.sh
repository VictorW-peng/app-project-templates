#!/bin/sh
set -eu
python="${1:?virtual environment path is required}/bin/python"
test "$APP_ENV" = local || exit 2
details=$("$python" scripts/check_config.py local)
host=$(printf '%s\n' "$details" | head -n 1)
port=$(printf '%s\n' "$details" | tail -n 1)
test "$host" = 0.0.0.0 || exit 1
case "${2-run}" in
  db-inspect|db-validate|db-prepare|db-migrate|admin-init|prepare) exec "$python" -m app.bootstrap.database "$2" ;;
  check) exit 0 ;;
  run) ;;
  *) exit 2 ;;
esac
exec "$python" -m uvicorn app.main:app --host "$host" --port "$port"
