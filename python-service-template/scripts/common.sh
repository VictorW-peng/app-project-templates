#!/usr/bin/env bash
# Linux lifecycle helpers. This file is copied into each standalone template.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
RUNTIME="${ROOT}/.runtime"
PID_FILE="${RUNTIME}/service.pid"
LOG_FILE="${RUNTIME}/service.log"

fail() { echo "$*" >&2; return 1; }

linux_required() {
  [[ "$(uname -s)" == Linux ]] || fail "Lifecycle scripts require Linux (Windows: use WSL)."
}

lock_runtime() {
  linux_required
  command -v flock >/dev/null || fail "flock is required."
  [[ ! -L "${RUNTIME}" ]] || fail "Refusing symlink runtime directory."
  mkdir -p "${RUNTIME}"
  [[ ! -L "${RUNTIME}/control.lock" ]] || fail "Refusing symlink lock file."
  exec 9>"${RUNTIME}/control.lock"
  flock -n 9 || fail "Another lifecycle operation is in progress."
  [[ ! -L "${PID_FILE}" && ! -L "${LOG_FILE}" ]] || fail "Refusing symlink runtime file."
}

process_alive() {
  local line
  [[ "$1" =~ ^[1-9][0-9]*$ && -r "/proc/$1/stat" ]] || return 1
  read -r line < "/proc/$1/stat" || return 1
  [[ "${line##*) }" != Z\ * ]] && kill -0 "$1" 2>/dev/null
}

start_time() {
  local line
  read -r line < "/proc/$1/stat" || return 1
  line="${line##*) }"
  # /proc stat fields after comm start at field 3; starttime is field 22.
  read -ra fields <<< "${line}"
  printf '%s' "${fields[19]}"
}

read_identity() {
  [[ -f "${PID_FILE}" ]] || return 1
  local extra=""
  read -r MANAGED_PID MANAGED_START MANAGED_TOKEN extra < "${PID_FILE}" || return 1
  [[ "${MANAGED_PID}" =~ ^[1-9][0-9]*$ && "${MANAGED_START}" =~ ^[0-9]+$ \
    && "${MANAGED_TOKEN}" =~ ^[a-f0-9-]{36}$ && -z "${extra}" ]]
}

managed_process() {
  process_alive "${MANAGED_PID}" || return 1
  [[ "$(start_time "${MANAGED_PID}")" == "${MANAGED_START}" ]] || return 1
  [[ "$(readlink -f "/proc/${MANAGED_PID}/cwd")" == "${ROOT}" ]] || return 1
  [[ "$(ps -o sid= -p "${MANAGED_PID}" | tr -d '[:space:]')" == "${MANAGED_PID}" ]] || return 1
  grep -zFxq "SERVICE_MANAGED_ROOT=${ROOT}" "/proc/${MANAGED_PID}/environ" || return 1
  grep -zFxq "SERVICE_MANAGED_TOKEN=${MANAGED_TOKEN}" "/proc/${MANAGED_PID}/environ"
}

require_stopped() {
  [[ ! -e "${PID_FILE}" ]] || fail "PID record exists; use stop.sh before changing runtime files."
}

load_local() {
  ENVIRONMENT="${1:-local}"
  [[ ( "${ENVIRONMENT}" == local || "${ENVIRONMENT}" == test ) && "$#" -le 1 ]] || fail "Use local or test; production is externally managed."
  # Fixed, non-secret configuration keys; values are data, never shell code.
  local key value
  if [[ -f "${ROOT}/.env.${ENVIRONMENT}" ]]; then
    while IFS='=' read -r key value || [[ -n "${key}" ]]; do
      key="${key%$'\r'}"; value="${value%$'\r'}"
      [[ -z "${key}" || "${key}" == \#* ]] && continue
      case "${key}" in SERVICE_HOST|SERVICE_PORT|SERVICE_LOG_LEVEL|SERVICE_ENV) ;;
        *) fail "Unsupported local configuration key."; return 1 ;;
      esac
      if [[ ! -v "${key}" ]]; then export "${key}=${value}"; fi
    done < "${ROOT}/.env.${ENVIRONMENT}"
  fi
  export SERVICE_ENV="${ENVIRONMENT}"
  : "${SERVICE_HOST:=127.0.0.1}"
  : "${SERVICE_PORT:=${DEFAULT_PORT}}"
  export SERVICE_HOST SERVICE_PORT
  [[ "${SERVICE_HOST}" == 127.0.0.1 ]] || fail "Development scripts bind to 127.0.0.1."
  [[ "${SERVICE_PORT}" =~ ^[0-9]{1,5}$ ]] || fail "Invalid SERVICE_PORT."
  (( 10#${SERVICE_PORT} >= 1 && 10#${SERVICE_PORT} <= 65535 )) || fail "Invalid SERVICE_PORT."
}

start_managed() {
  if [[ -e "${PID_FILE}" ]]; then
    read_identity && managed_process || { fail "PID identity mismatch; no process was changed."; return 1; }
    echo "Service already running (PID ${MANAGED_PID})."
    return
  fi
  command -v setsid >/dev/null || fail "setsid is required."
  command -v curl >/dev/null || fail "curl is required."
  if (echo >"/dev/tcp/127.0.0.1/${SERVICE_PORT}") 2>/dev/null; then
    fail "Configured port is already occupied."; return 1
  fi
  MANAGED_TOKEN="$(cat /proc/sys/kernel/random/uuid)"
  cd "${ROOT}"
  setsid env SERVICE_MANAGED_ROOT="${ROOT}" SERVICE_MANAGED_TOKEN="${MANAGED_TOKEN}" \
    "$@" >>"${LOG_FILE}" 2>&1 < /dev/null 9>&- &
  MANAGED_PID=$!
  for _ in {1..20}; do
    [[ -r "/proc/${MANAGED_PID}/stat" ]] && break
    sleep 0.05
  done
  MANAGED_START="$(start_time "${MANAGED_PID}")"
  printf '%s %s %s\n' "${MANAGED_PID}" "${MANAGED_START}" "${MANAGED_TOKEN}" > "${PID_FILE}"
  for _ in {1..120}; do
    sleep 0.25
    managed_process || { fail "Service exited; inspect .runtime/service.log. PID record retained for stop.sh."; return 1; }
    if curl --silent --fail --max-time 1 "http://127.0.0.1:${SERVICE_PORT}/health" > /dev/null; then
      echo "Service ready at http://127.0.0.1:${SERVICE_PORT} (PID ${MANAGED_PID})."
      return
    fi
  done
  fail "Readiness timed out; process and PID record retained. Inspect the log and use stop.sh."
}

stop_managed() {
  [[ -e "${PID_FILE}" ]] || { echo "Service is stopped."; return; }
  read_identity || { fail "Invalid PID record; no process was changed."; return 1; }
  if ! process_alive "${MANAGED_PID}"; then
    rm -- "${PID_FILE}"
    echo "Removed stale PID record."
    return
  fi
  managed_process || { fail "PID identity mismatch; no process was changed."; return 1; }
  kill -TERM "${MANAGED_PID}"
  for _ in {1..120}; do
    if ! process_alive "${MANAGED_PID}"; then
      rm -- "${PID_FILE}"
      echo "Service stopped."
      return
    fi
    managed_process || { fail "PID identity changed; no further signal sent."; return 1; }
    sleep 0.25
  done
  fail "Graceful shutdown timed out; PID record retained, no force kill sent."
}

python_ready() {
  VENV="${SERVICE_VENV:-${ROOT}/.venv}"
  PYTHON="${VENV}/bin/python"
  [[ -x "${PYTHON}" ]] || fail "Run install.sh in this Linux environment first."
  export PYTHONPATH="${ROOT}/src"
  [[ -f "${VENV}/.service-lock.sha256" ]] || fail "Missing dependency receipt; run install.sh."
  [[ "$(cat "${VENV}/.service-lock.sha256")" == "$(dependency_digest)" ]] || fail "Dependency metadata changed; run install.sh."
}

dependency_digest() {
  (cd "${ROOT}" && sha256sum pyproject.toml uv.lock uv.toml) | sha256sum | cut -d ' ' -f 1
}
