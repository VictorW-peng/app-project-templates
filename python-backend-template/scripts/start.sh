#!/bin/sh
set -eu

# Docker 运行契约只传入离线虚拟环境目录；数据库结构变更不属于应用启动职责。
BACKEND_ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)"
VENV_ROOT="${1:?virtual environment path is required}"

test -x "${VENV_ROOT}/bin/python"
cd "${BACKEND_ROOT}"

export PYTHONPATH="${BACKEND_ROOT}/src"
"${VENV_ROOT}/bin/python" scripts/check_config.py production >/dev/null
exec "${VENV_ROOT}/bin/python" -m uvicorn app.main:app \
  --host "${SERVER__HOST:?SERVER__HOST is required}" \
  --port "${SERVER__PORT:?SERVER__PORT is required}"
