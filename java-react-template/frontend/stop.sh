#!/usr/bin/env bash
set -euo pipefail

FRONTEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    command -v powershell.exe >/dev/null 2>&1 || { echo "powershell.exe is required on Windows." >&2; exit 1; }
    exec powershell.exe -NoProfile -ExecutionPolicy Bypass \
      -File "${FRONTEND_ROOT}/scripts/manage-dev-service.ps1" stop
    ;;
esac

PID_FILE="${FRONTEND_ROOT}/.runtime/dev.pid"

if [ ! -f "${PID_FILE}" ]; then
  echo "Frontend is not running."
  exit 0
fi
PROCESS_PID="$(<"${PID_FILE}")"
if [[ ! "${PROCESS_PID}" =~ ^[0-9]+$ ]]; then
  echo "Frontend PID file is invalid; refusing to stop any process." >&2
  exit 1
fi
if ! kill -0 "${PROCESS_PID}" 2>/dev/null; then
  rm -f "${PID_FILE}"
  echo "Frontend process is no longer running; removed stale PID file."
  exit 0
fi
if [ ! -r "/proc/${PROCESS_PID}/environ" ] ||
  ! tr '\0' '\n' < "/proc/${PROCESS_PID}/environ" | grep -qx 'APP_PLATFORM_DEV_SERVICE=frontend'; then
  echo "PID ${PROCESS_PID} is not the managed frontend; refusing to stop it." >&2
  exit 1
fi
SESSION_ID="$(ps -o sid= -p "${PROCESS_PID}" | tr -d ' ')"
if [ "${SESSION_ID}" != "${PROCESS_PID}" ]; then
  echo "Frontend PID ${PROCESS_PID} is not its session leader; refusing group stop." >&2
  exit 1
fi
kill -TERM -- "-${PROCESS_PID}"
for _ in {1..50}; do
  if ! kill -0 "${PROCESS_PID}" 2>/dev/null; then
    rm -f "${PID_FILE}"
    echo "Frontend stopped."
    exit 0
  fi
  sleep 0.1
done
kill -KILL -- "-${PROCESS_PID}" 2>/dev/null || true
rm -f "${PID_FILE}"
echo "Frontend did not stop gracefully and was killed." >&2
