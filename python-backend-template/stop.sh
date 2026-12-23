#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
PID_FILE="${BACKEND_ROOT}/.runtime/dev.pid"

if [ ! -f "${PID_FILE}" ]; then
  echo "Backend is not running."
  exit 0
fi
PROCESS_PID="$(<"${PID_FILE}")"
if [[ ! "${PROCESS_PID}" =~ ^[0-9]+$ ]]; then
  echo "Backend PID file is invalid; refusing to stop any process." >&2
  exit 1
fi
if ! kill -0 "${PROCESS_PID}" 2>/dev/null; then
  rm -f "${PID_FILE}"
  echo "Backend process is no longer running; removed stale PID file."
  exit 0
fi
if [ ! -r "/proc/${PROCESS_PID}/environ" ] ||
  ! tr '\0' '\n' < "/proc/${PROCESS_PID}/environ" | grep -qx 'APP_PLATFORM_DEV_SERVICE=backend'; then
  echo "PID ${PROCESS_PID} is not the managed backend; refusing to stop it." >&2
  exit 1
fi
if ! tr '\0' '\n' < "/proc/${PROCESS_PID}/environ" |
  grep -Fqx "APP_PLATFORM_BACKEND_ROOT=${BACKEND_ROOT}"; then
  echo "PID ${PROCESS_PID} belongs to another backend root; refusing to stop it." >&2
  exit 1
fi
SESSION_ID="$(ps -o sid= -p "${PROCESS_PID}" | tr -d ' ')"
if [ "${SESSION_ID}" != "${PROCESS_PID}" ]; then
  echo "Backend PID ${PROCESS_PID} is not its session leader; refusing group stop." >&2
  exit 1
fi
kill -TERM -- "-${PROCESS_PID}"
for _ in {1..50}; do
  if ! kill -0 "${PROCESS_PID}" 2>/dev/null; then
    rm -f "${PID_FILE}"
    echo "Backend stopped."
    exit 0
  fi
  sleep 0.1
done
kill -KILL -- "-${PROCESS_PID}" 2>/dev/null || true
rm -f "${PID_FILE}"
echo "Backend did not stop gracefully and was killed." >&2
