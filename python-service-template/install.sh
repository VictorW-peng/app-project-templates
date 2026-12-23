#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
lock_runtime
require_stopped
command -v uv >/dev/null || fail "uv is required."
MODE="${1:-http}"
[[ "$#" -le 1 ]] || exit 2
EXTRAS=()
case "${MODE}" in http) EXTRAS=(--extra http) ;; cli) ;; *) fail "Usage: bash ./install.sh [http|cli]"; exit 2 ;; esac
VENV="${SERVICE_VENV:-${ROOT}/.venv}"
[[ "${VENV}" == /* && ! -L "${VENV}" ]] || fail "SERVICE_VENV must be an absolute non-symlink directory."
cd "${ROOT}"
UV_PROJECT_ENVIRONMENT="${VENV}" uv sync --locked --all-groups "${EXTRAS[@]}"
dependency_digest > "${VENV}/.service-lock.sha256"
printf '%s\n' "${MODE}" > "${VENV}/.service-mode"
echo "Dependencies installed from uv.lock."
