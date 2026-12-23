#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
case "${1:-production}" in local|test|production) ;; *) fail "Usage: bash ./build.sh [local|test|production]"; exit 2 ;; esac
[[ "$#" -le 1 ]] || exit 2
lock_runtime
require_stopped
python_ready
cd "${ROOT}"
uv lock --check --offline
"${PYTHON}" scripts/package.py
