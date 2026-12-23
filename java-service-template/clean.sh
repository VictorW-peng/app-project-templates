#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
[[ "$#" -eq 0 ]] || { fail "Usage: bash ./clean.sh"; exit 2; }
lock_runtime
require_stopped
TARGETS=("${ROOT}/dist" "${ROOT}/target")
# Validate every target before removing any files; retain runtime and configuration.
for target in "${TARGETS[@]}"; do
  [[ ! -L "${target}" && "$(realpath -m -- "${target}")" == "${target}" ]] \
    || { fail "Refusing symlink or escaped cleanup target."; exit 1; }
done
for target in "${TARGETS[@]}"; do
  [[ ! -e "${target}" ]] || rm -rf -- "${target}"
done
echo "Java build artifacts cleaned; configuration and runtime retained."
