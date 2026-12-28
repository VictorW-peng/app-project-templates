#!/bin/sh
set -eu

# 生产进程只用运行身份。显式 auto 须由独立短任务交接后才就绪。
BACKEND_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)"
VENV_ROOT="${1:?virtual environment path is required}"

test -x "${VENV_ROOT}/bin/python"
cd "${BACKEND_ROOT}"

export PYTHONPATH="${BACKEND_ROOT}/src"
"${VENV_ROOT}/bin/python" scripts/check_config.py production >/dev/null
exec "${VENV_ROOT}/bin/python" -m uvicorn app.main:app \
  --host "${SERVER__HOST:?SERVER__HOST is required}" \
  --port "${SERVER__PORT:?SERVER__PORT is required}"
