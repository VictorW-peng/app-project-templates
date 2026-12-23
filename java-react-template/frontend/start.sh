#!/usr/bin/env bash
set -euo pipefail

FRONTEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ENVIRONMENT="${1:-local}"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    command -v powershell.exe >/dev/null 2>&1 || { echo "powershell.exe is required on Windows." >&2; exit 1; }
    exec powershell.exe -NoProfile -ExecutionPolicy Bypass \
      -File "${FRONTEND_ROOT}/scripts/manage-dev-service.ps1" start "${ENVIRONMENT}"
    ;;
esac

ENV_FILE="${FRONTEND_ROOT}/.env.${ENVIRONMENT}"
RUNTIME_DIR="${FRONTEND_ROOT}/.runtime"
PID_FILE="${RUNTIME_DIR}/dev.pid"
LOG_FILE="${RUNTIME_DIR}/dev.log"
LOCK_STAMP="${FRONTEND_ROOT}/node_modules/.frontend-lock.sha256"

case "${ENVIRONMENT}" in
  local|test) ;;
  production) echo "Production must be started from the published deploy directory." >&2; exit 2 ;;
  *) echo "Usage: start.sh [local|test]" >&2; exit 2 ;;
esac
if [ ! -f "${ENV_FILE}" ]; then
  echo "Frontend environment file is missing: ${ENV_FILE}" >&2
  exit 1
fi
if [ ! -d "${FRONTEND_ROOT}/node_modules" ]; then
  echo "Frontend dependencies are missing. Run bash ./install.sh first." >&2
  exit 1
fi
for command_name in node npm setsid sha256sum; do
  command -v "${command_name}" >/dev/null 2>&1 || { echo "${command_name} is required." >&2; exit 1; }
done

if [ ! -f "${LOCK_STAMP}" ]; then
  echo "Frontend dependency lock state is missing." >&2
  echo "Run bash ./install.sh before starting." >&2
  exit 1
fi
CURRENT_LOCK="$(sha256sum "${FRONTEND_ROOT}/package-lock.json")"
CURRENT_LOCK="${CURRENT_LOCK%% *}"
INSTALLED_LOCK="$(<"${LOCK_STAMP}")"
if [ "${CURRENT_LOCK}" != "${INSTALLED_LOCK}" ]; then
  echo "Frontend dependencies do not match package-lock.json." >&2
  echo "Run bash ./install.sh before starting." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a
FRONTEND_HOST="${FRONTEND_HOST:-127.0.0.1}"
FRONTEND_PORT="${FRONTEND_PORT:-8001}"

mkdir -p "${RUNTIME_DIR}"
if [ -f "${PID_FILE}" ]; then
  EXISTING_PID="$(<"${PID_FILE}")"
  if [[ "${EXISTING_PID}" =~ ^[0-9]+$ ]] && kill -0 "${EXISTING_PID}" 2>/dev/null; then
    echo "Frontend is already running with PID ${EXISTING_PID}."
    exit 0
  fi
  rm -f "${PID_FILE}"
fi

(
  cd "${FRONTEND_ROOT}"
  setsid env APP_ENV="${ENVIRONMENT}" APP_PLATFORM_DEV_SERVICE=frontend npm run dev \
    >>"${LOG_FILE}" 2>&1 < /dev/null &
  printf '%s\n' "$!" > "${PID_FILE}.next"
  mv "${PID_FILE}.next" "${PID_FILE}"
)

PROCESS_PID="$(<"${PID_FILE}")"
sleep 1
if ! kill -0 "${PROCESS_PID}" 2>/dev/null; then
  rm -f "${PID_FILE}"
  echo "Frontend failed to start. Recent log output:" >&2
  tail -n 30 "${LOG_FILE}" >&2 || true
  exit 1
fi

echo "Frontend started in ${ENVIRONMENT} environment with PID ${PROCESS_PID}."
echo "Listen: http://${FRONTEND_HOST}:${FRONTEND_PORT}"
echo "Log: ${LOG_FILE}"
