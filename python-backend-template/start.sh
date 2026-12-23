#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ENVIRONMENT="${1:-local}"
ENV_FILE="${BACKEND_ROOT}/.env.${ENVIRONMENT}"
VENV_DIR="${BACKEND_ROOT}/.venv"
RUNTIME_DIR="${BACKEND_ROOT}/.runtime"
PID_FILE="${RUNTIME_DIR}/dev.pid"
LOG_FILE="${RUNTIME_DIR}/dev.log"
LOCK_STAMP="${VENV_DIR}/.backend-lock.sha256"

case "${ENVIRONMENT}" in
  local) ENABLE_RELOAD=true ;;
  test) ENABLE_RELOAD=false ;;
  production)
    echo "Production must be started from the published deploy directory." >&2
    exit 2
    ;;
  *) echo "Usage: start.sh [local|test]" >&2; exit 2 ;;
esac
if [ ! -f "${ENV_FILE}" ]; then
  echo "Backend environment file is missing: ${ENV_FILE}" >&2
  exit 1
fi
for command_path in "${VENV_DIR}/bin/python"; do
  if [ ! -x "${command_path}" ]; then
    echo "Backend dependencies are missing. Run bash ./install.sh first." >&2
    exit 1
  fi
done
command -v setsid >/dev/null 2>&1 || { echo "setsid is required." >&2; exit 1; }
command -v sha256sum >/dev/null 2>&1 || { echo "sha256sum is required." >&2; exit 1; }

if [ ! -f "${LOCK_STAMP}" ]; then
  echo "Backend dependency lock state is missing." >&2
  echo "Run bash ./install.sh before starting." >&2
  exit 1
fi
CURRENT_LOCK="$(sha256sum "${BACKEND_ROOT}/uv.lock")"
CURRENT_LOCK="${CURRENT_LOCK%% *}"
INSTALLED_LOCK="$(<"${LOCK_STAMP}")"
if [ "${CURRENT_LOCK}" != "${INSTALLED_LOCK}" ]; then
  echo "Backend dependencies do not match uv.lock." >&2
  echo "Run bash ./install.sh before starting." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

SERVER_DETAILS="$(
  cd "${BACKEND_ROOT}"
  PYTHONPATH="${BACKEND_ROOT}/src" "${VENV_DIR}/bin/python" - <<'PY'
from app.core.config import get_settings

settings = get_settings()
print(f"{settings.server.host}\t{settings.server.port}", end="")
PY
)"
IFS=$'\t' read -r BACKEND_HOST BACKEND_PORT <<<"${SERVER_DETAILS}"

COMMAND=(
  "${VENV_DIR}/bin/python" -m uvicorn app.main:app
  --app-dir src
  --host "${BACKEND_HOST}"
  --port "${BACKEND_PORT}"
)
if [ "${ENABLE_RELOAD}" = true ]; then
  COMMAND+=(--reload)
fi

mkdir -p "${RUNTIME_DIR}"
if [ -f "${PID_FILE}" ]; then
  EXISTING_PID="$(<"${PID_FILE}")"
  if [[ "${EXISTING_PID}" =~ ^[0-9]+$ ]] &&
    kill -0 "${EXISTING_PID}" 2>/dev/null; then
    echo "Backend is already running with PID ${EXISTING_PID}."
    exit 0
  fi
  rm -f "${PID_FILE}"
fi

(
  cd "${BACKEND_ROOT}"
  setsid env \
    APP_PLATFORM_DEV_SERVICE=backend \
    APP_PLATFORM_BACKEND_ROOT="${BACKEND_ROOT}" \
    PYTHONPATH="${BACKEND_ROOT}/src" \
    "${COMMAND[@]}" \
    >>"${LOG_FILE}" 2>&1 < /dev/null &
  printf '%s\n' "$!" > "${PID_FILE}.next"
  mv "${PID_FILE}.next" "${PID_FILE}"
)

PROCESS_PID="$(<"${PID_FILE}")"
if ! "${VENV_DIR}/bin/python" - "${BACKEND_HOST}" "${BACKEND_PORT}" <<'PY'
import sys
import time
import urllib.error
import urllib.request

host, port = sys.argv[1:]
if host == "0.0.0.0":
    host = "127.0.0.1"
elif host == "::":
    host = "::1"
authority = f"[{host}]:{port}" if ":" in host else f"{host}:{port}"
health_url = f"http://{authority}/health/liveness"
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
deadline = time.monotonic() + 20
while time.monotonic() < deadline:
    try:
        with opener.open(health_url, timeout=1) as response:
            if response.status == 200:
                raise SystemExit(0)
    except (OSError, urllib.error.URLError):
        time.sleep(0.2)
raise SystemExit(1)
PY
then
  kill -TERM -- "-${PROCESS_PID}" 2>/dev/null || true
  sleep 0.2
  kill -KILL -- "-${PROCESS_PID}" 2>/dev/null || true
  rm -f "${PID_FILE}"
  echo "Backend failed its HTTP health check. Recent log output:" >&2
  tail -n 30 "${LOG_FILE}" >&2 || true
  exit 1
fi

echo "Backend started in ${ENVIRONMENT} environment with PID ${PROCESS_PID}."
if [[ "${BACKEND_HOST}" == *:* ]]; then
  DISPLAY_HOST="[${BACKEND_HOST}]"
else
  DISPLAY_HOST="${BACKEND_HOST}"
fi
echo "Listen: http://${DISPLAY_HOST}:${BACKEND_PORT}"
if [ "${BACKEND_HOST}" = "0.0.0.0" ] || [ "${BACKEND_HOST}" = "::" ]; then
  echo "OpenAPI from another computer: http://<server-ip>:${BACKEND_PORT}/docs"
else
  echo "OpenAPI: http://${DISPLAY_HOST}:${BACKEND_PORT}/docs"
fi
echo "Log: ${LOG_FILE}"
