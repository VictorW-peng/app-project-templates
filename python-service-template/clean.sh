#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
[[ "$#" -eq 0 ]] || { fail "Usage: bash ./clean.sh"; exit 2; }
lock_runtime
require_stopped
TARGETS=("${ROOT}/dist" "${ROOT}/.pytest_cache" "${ROOT}/.ruff_cache" "${ROOT}/.mypy_cache")
for directory in src scripts tests; do
  [[ ! -L "${ROOT}/${directory}" ]] || { fail "Refusing symlink source directory."; exit 1; }
  while IFS= read -r -d '' target; do TARGETS+=("${target}"); done < <(
    find "${ROOT}/${directory}" -type d -name __pycache__ -prune -print0
  )
done
# Validate the entire allowlist before removing anything, including cache ancestors.
for target in "${TARGETS[@]}"; do
  [[ "${target}" == "${ROOT}/"* && ! -L "${target}" \
    && "$(realpath -m -- "${target}")" == "${target}" ]] \
    || { fail "Refusing symlink or escaped cleanup target."; exit 1; }
done
for target in "${TARGETS[@]}"; do
  [[ ! -e "${target}" ]] || rm -rf -- "${target}"
done
echo "Python build and verification caches cleaned; venv/configuration/runtime retained."
