#!/usr/bin/env bash
set -euo pipefail

FRONTEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
PID_FILE="${FRONTEND_ROOT}/.runtime/dev.pid"

if [ -f "${PID_FILE}" ]; then
  PROCESS_PID="$(<"${PID_FILE}")"
  if [[ "${PROCESS_PID}" =~ ^[0-9]+$ ]] && kill -0 "${PROCESS_PID}" 2>/dev/null; then
    echo "Frontend is running with PID ${PROCESS_PID}; run bash ./stop.sh first." >&2
    exit 1
  fi
fi

rm -rf -- \
  "${FRONTEND_ROOT}/node_modules" \
  "${FRONTEND_ROOT}/dist" \
  "${FRONTEND_ROOT}/.runtime" \
  "${FRONTEND_ROOT}/.vite" \
  "${FRONTEND_ROOT}/coverage" \
  "${FRONTEND_ROOT}/test-results" \
  "${FRONTEND_ROOT}/playwright-report" \
  "${FRONTEND_ROOT}/.codex-temp"
find "${FRONTEND_ROOT}" -maxdepth 1 -type f -name '*.tsbuildinfo' -delete

echo "Frontend dependencies, runtime, and build artifacts cleaned."
