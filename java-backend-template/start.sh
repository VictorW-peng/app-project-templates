#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ENVIRONMENT="${1:-local}"
ENV_FILE="${BACKEND_ROOT}/.env.${ENVIRONMENT}"
RUNTIME_DIR="${BACKEND_ROOT}/.runtime"
PID_FILE="${RUNTIME_DIR}/backend.pid"
PROCESS_LOG_FILE="${RUNTIME_DIR}/backend.log"
PROJECT_MAVEN_SETTINGS="${BACKEND_ROOT}/.mvn/maven-settings.xml"
RUNTIME_MAVEN_SETTINGS="${RUNTIME_DIR}/maven-settings.xml"

case "${ENVIRONMENT}" in
  local|test) ;;
  production) echo "Production must be started by the external delivery project." >&2; exit 2 ;;
  *) echo "Usage: bash ./start.sh [local|test]" >&2; exit 2 ;;
esac

for command_name in java mvn setsid; do
  command -v "${command_name}" >/dev/null 2>&1 || { echo "${command_name} is required." >&2; exit 1; }
done
bash "${BACKEND_ROOT}/check-toolchain.sh"
test -f "${ENV_FILE}" || { echo "Missing environment file: ${ENV_FILE}" >&2; exit 1; }

mkdir -p "${RUNTIME_DIR}"
if [ -f "${PID_FILE}" ]; then
  EXISTING_PID="$(<"${PID_FILE}")"
  if [[ "${EXISTING_PID}" =~ ^[0-9]+$ ]] && kill -0 "${EXISTING_PID}" 2>/dev/null; then
    echo "Backend is already running with PID ${EXISTING_PID}."
    exit 0
  fi
  rm -f "${PID_FILE}"
fi

source "${BACKEND_ROOT}/scripts/load-env.sh"
load_backend_env "${ENV_FILE}" "${ENVIRONMENT}"

MAVEN_EXTRA_ARGS=()
if [ -n "${MAVEN_ARGS:-}" ]; then
  # shellcheck disable=SC2206
  MAVEN_EXTRA_ARGS=(${MAVEN_ARGS})
elif [ -f "${PROJECT_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${PROJECT_MAVEN_SETTINGS}")
elif [ -f "${RUNTIME_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${RUNTIME_MAVEN_SETTINGS}")
fi

(
  cd "${BACKEND_ROOT}"
  setsid env APP_PLATFORM_DEV_SERVICE=backend mvn "${MAVEN_EXTRA_ARGS[@]}" --batch-mode --no-transfer-progress \
    -pl platform-server -am spring-boot:run >>"${PROCESS_LOG_FILE}" 2>&1 < /dev/null &
  printf '%s\n' "$!" > "${PID_FILE}.next"
  mv "${PID_FILE}.next" "${PID_FILE}"
)

PROCESS_PID="$(<"${PID_FILE}")"
sleep 3
if ! kill -0 "${PROCESS_PID}" 2>/dev/null; then
  rm -f "${PID_FILE}"
  echo "Backend failed to start. Recent log output:" >&2
  tail -n 40 "${PROCESS_LOG_FILE}" >&2 || true
  exit 1
fi

echo "Backend development server started in ${ENVIRONMENT} environment with PID ${PROCESS_PID}."
echo "API: http://127.0.0.1:${SERVER_PORT:-8080}/api"
echo "Log: ${PROCESS_LOG_FILE}"
