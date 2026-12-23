#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
PID_FILE="${BACKEND_ROOT}/.runtime/dev.pid"

if [ -f "${PID_FILE}" ]; then
  PROCESS_PID="$(<"${PID_FILE}")"
  if [[ "${PROCESS_PID}" =~ ^[0-9]+$ ]] && kill -0 "${PROCESS_PID}" 2>/dev/null; then
    echo "Backend is running with PID ${PROCESS_PID}; run bash ./stop.sh first." >&2
    exit 1
  fi
fi

rm -rf -- \
  "${BACKEND_ROOT}/.venv" \
  "${BACKEND_ROOT}/dist" \
  "${BACKEND_ROOT}/build" \
  "${BACKEND_ROOT}/.runtime" \
  "${BACKEND_ROOT}/.pytest_cache" \
  "${BACKEND_ROOT}/.ruff_cache" \
  "${BACKEND_ROOT}/.mypy_cache" \
  "${BACKEND_ROOT}/htmlcov" \
  "${BACKEND_ROOT}/.eggs" \
  "${BACKEND_ROOT}/pip-wheel-metadata"
find "${BACKEND_ROOT}" \
  -type d \( -name '__pycache__' -o -name '*.egg-info' \) \
  -prune -exec rm -rf -- {} +
find "${BACKEND_ROOT}" \
  -type f \( -name '*.pyc' -o -name '*.pyo' \) -delete
find "${BACKEND_ROOT}" -maxdepth 1 -type f \
  \( -name '.coverage' -o -name '.coverage.*' \) -delete

echo "Backend dependencies, runtime, and build artifacts cleaned."
