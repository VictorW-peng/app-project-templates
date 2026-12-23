#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
DEFAULT_PORT=15014
lock_runtime
load_local "$@"
python_ready
[[ "$(cat "${VENV}/.service-mode")" == http ]] || fail "HTTP mode required; run install.sh http."
stop_managed
start_managed "${PYTHON}" -m service_app serve
