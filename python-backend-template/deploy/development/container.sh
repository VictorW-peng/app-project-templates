#!/bin/sh
# Only the development image uses this entrypoint, with WORKDIR /app.
set -eu

python="${1:?virtual environment path is required}/bin/python"
test "${SERVER__HOST:-}" = 0.0.0.0 || { echo "Invalid development container host." >&2; exit 1; }
case "${DATABASE__URL:-}" in
  ''|*:replace-me@*) echo "Supply DATABASE__URL at runtime." >&2; exit 1 ;;
esac
"$python" scripts/check_config.py local >/dev/null
case "${2-run}" in
  db-inspect|db-validate|db-prepare|admin-init|prepare) exec "$python" -m app.bootstrap.database "$2" ;;
  run) ;;
  *) exit 2 ;;
esac
exec "$python" -m uvicorn app.main:app --host "$SERVER__HOST" --port "${SERVER__PORT:?SERVER__PORT is required}"
