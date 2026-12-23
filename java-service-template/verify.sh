#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
source "${ROOT}/scripts/toolchain.sh"
linux_required
check_toolchain
cd "${ROOT}"
for script in ./*.sh scripts/*.sh; do bash -n "${script}"; done
bash tests/clean-contract.sh
"${MAVEN[@]}" verify
echo "Java service verification passed."
