#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
source "${ROOT}/scripts/toolchain.sh"
DEFAULT_PORT=18084
lock_runtime
load_local "$@"
check_toolchain
require_stopped
cd "${ROOT}"
"${MAVEN[@]}" -Dmaven.test.skip=true package
start_managed java -jar "${ROOT}/target/java-service-template.jar"
