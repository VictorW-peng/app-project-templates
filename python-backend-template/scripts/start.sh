#!/bin/sh
set -eu

test "${APP_ENV-production}" = production || exit 2
export APP_ENV=production
BACKEND_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)"
VENV_ROOT="${1:?virtual environment path is required}"

test -x "${VENV_ROOT}/bin/python"
cd "${BACKEND_ROOT}"

export PYTHONPATH="${BACKEND_ROOT}/src"
details=$("${VENV_ROOT}/bin/python" scripts/check_config.py production)
host=$(printf '%s\\n' "$details" | head -n 1)
port=$(printf '%s\\n' "$details" | tail -n 1)
exec "${VENV_ROOT}/bin/python" -m uvicorn app.main:app --host "$host" --port "$port"
