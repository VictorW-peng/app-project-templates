#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
PID_FILE="${BACKEND_ROOT}/.runtime/backend.pid"

if [ -f "${PID_FILE}" ]; then
  PROCESS_PID="$(<"${PID_FILE}")"
  if [[ "${PROCESS_PID}" =~ ^[0-9]+$ ]] && kill -0 "${PROCESS_PID}" 2>/dev/null; then
    echo "Backend is running with PID ${PROCESS_PID}; run bash ./stop.sh first." >&2
    exit 1
  fi
fi

rm -rf -- \
  "${BACKEND_ROOT}/.runtime" \
  "${BACKEND_ROOT}/platform-server/target" \
  "${BACKEND_ROOT}/platform-common/target" \
  "${BACKEND_ROOT}/platform-core/target" \
  "${BACKEND_ROOT}/platform-system/target" \
  "${BACKEND_ROOT}/platform-business/target"

echo "Backend runtime and Maven build artifacts cleaned."
