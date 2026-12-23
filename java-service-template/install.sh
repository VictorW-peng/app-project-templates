#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
source "${ROOT}/scripts/toolchain.sh"
lock_runtime
require_stopped
check_toolchain
cd "${ROOT}"
"${MAVEN[@]}" -DskipTests test-compile
echo "Build and test dependencies prepared; no database is configured."
