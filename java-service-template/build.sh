#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
source "${ROOT}/scripts/toolchain.sh"
case "${1:-production}" in local|test|production) ;; *) fail "Usage: bash ./build.sh [local|test|production]"; exit 2 ;; esac
[[ "$#" -le 1 ]] || exit 2
ENVIRONMENT="${1:-production}"
lock_runtime
require_stopped
check_toolchain
cd "${ROOT}"
[[ ! -L dist ]] || fail "Refusing symlink dist directory."
mkdir -p dist
for path in dist/app.jar dist/.env.${ENVIRONMENT} dist/README.md dist/SHA256SUMS; do
  [[ ! -L "${path}" ]] || fail "Refusing symlink build output."
done
"${MAVEN[@]}" -Dmaven.test.skip=true package
cp target/java-service-template.jar dist/app.jar
cp ".env.${ENVIRONMENT}" dist/.env.${ENVIRONMENT}
cp docs/operations.md dist/README.md
(cd dist && sha256sum app.jar ".env.${ENVIRONMENT}" README.md > SHA256SUMS)
echo "Built dist/app.jar with SHA256SUMS. Run verify.sh for complete validation."
