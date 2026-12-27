#!/bin/sh
# Only the development image uses this entrypoint, with WORKDIR /app.
set -eu

python="${1:?virtual environment path is required}/bin/python"
test "${SERVER__HOST:-}" = 0.0.0.0 || { echo "Invalid development container host." >&2; exit 1; }
case "${DATABASE__URL:-}" in
  ''|*:replace-me@*) echo "Supply DATABASE__URL at runtime." >&2; exit 1 ;;
esac
"$python" scripts/check_config.py local >/dev/null
exec "$python" -m uvicorn app.main:app --host "$SERVER__HOST" --port "${SERVER__PORT:?SERVER__PORT is required}"
