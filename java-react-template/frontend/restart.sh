#!/usr/bin/env bash
set -euo pipefail

FRONTEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ENVIRONMENT="${1:-local}"

case "${ENVIRONMENT}" in
  local|test) ;;
  production) echo "Production must be restarted from the published deploy directory." >&2; exit 2 ;;
  *) echo "Usage: bash ./restart.sh [local|test]" >&2; exit 2 ;;
esac

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    command -v powershell.exe >/dev/null 2>&1 || { echo "powershell.exe is required on Windows." >&2; exit 1; }
    powershell.exe -NoProfile -ExecutionPolicy Bypass \
      -File "${FRONTEND_ROOT}/scripts/manage-dev-service.ps1" stop
    exec powershell.exe -NoProfile -ExecutionPolicy Bypass \
      -File "${FRONTEND_ROOT}/scripts/manage-dev-service.ps1" start "${ENVIRONMENT}"
    ;;
esac

ENV_FILE="${FRONTEND_ROOT}/.env.${ENVIRONMENT}"
LOCK_STAMP="${FRONTEND_ROOT}/node_modules/.frontend-lock.sha256"

# Complete start preflight before stopping a healthy local process.
test -f "${ENV_FILE}" || { echo "Frontend environment file is missing: ${ENV_FILE}" >&2; exit 1; }
test -d "${FRONTEND_ROOT}/node_modules" || { echo "Frontend dependencies are missing. Run bash ./install.sh first." >&2; exit 1; }
test -f "${LOCK_STAMP}" || { echo "Frontend dependency lock state is missing. Run bash ./install.sh first." >&2; exit 1; }

for command_name in node npm sha256sum; do
  command -v "${command_name}" >/dev/null 2>&1 || { echo "${command_name} is required." >&2; exit 1; }
done

CURRENT_LOCK="$(sha256sum "${FRONTEND_ROOT}/package-lock.json")"
CURRENT_LOCK="${CURRENT_LOCK%% *}"
INSTALLED_LOCK="$(<"${LOCK_STAMP}")"
if [ "${CURRENT_LOCK}" != "${INSTALLED_LOCK}" ]; then
  echo "Frontend dependencies do not match package-lock.json." >&2
  echo "Run bash ./install.sh before restarting." >&2
  exit 1
fi

bash "${FRONTEND_ROOT}/stop.sh"
exec bash "${FRONTEND_ROOT}/start.sh" "${ENVIRONMENT}"
