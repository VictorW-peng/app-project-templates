#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# No external services. Exercise the real dispatcher against a throwaway project adapter.
fixture="$(mktemp -d)"
trap 'rm -rf -- "$fixture"' EXIT
mkdir -p "$fixture/scripts/linux"
cp service.sh "$fixture/"
cp scripts/linux/service.sh "$fixture/scripts/linux/"
cat > "$fixture/scripts/linux/project.sh" <<'PROJECT'
validate_runtime() { echo "$VALUE"; }
check_java() { :; }
project_install() { echo "$ENVIRONMENT"; }
project_prepare() { load_env "$ROOT/.env.$ENVIRONMENT"; echo "$VALUE"; }
project_build() { echo "$ENVIRONMENT"; }
project_verify() { exit 9; }
project_clean() { touch "$ROOT/cleaned"; }
PROJECT
for required in service.ps1 scripts/windows/tests/control.tests.ps1 scripts/release.py \
    tests/ops/test_release.py tests/ops/compose-smoke.sh Dockerfile .dockerignore compose.yaml \
    deploy/compose/{deploy.sh,compose.yaml} deploy/source/{README.md,app.service.in} template.json; do
  [[ -s "$required" ]] || { echo "Missing template file: $required" >&2; exit 1; }
done
for old in start.sh stop.sh restart.sh build.sh install.sh verify.sh clean.sh publish.sh windows/start.ps1; do
  [[ ! -e "$old" ]] || { echo "Legacy entrypoint found: $old" >&2; exit 1; }
done
cd "$fixture"
reject() {
  if bash service.sh "$@" >/dev/null 2>&1; then echo "Expected rejection: $*" >&2; exit 1; fi
}
reject start bad
reject restart production extra
reject build unknown
reject logs extra
reject check local
reject status test
[[ "$(bash service.sh install)" == local ]]
[[ "$(bash service.sh build)" == production ]]
[[ "$(bash service.sh build test)" == test ]]
printf '%s\n' 'VALUE=base' 'LITERAL=$(touch executed)' > .env.production
echo 'VALUE=override' > .env.production.local
echo fixture > app.jar
[[ "$(env -u VALUE bash service.sh check production)" == override* ]]
[[ "$(VALUE=process bash service.sh check production)" == process* ]]
[[ ! -e executed ]]
# Concurrent operations must not enter the project action.
flock .runtime/control.lock bash -c 'if bash service.sh clean 2>/dev/null; then exit 1; fi'
[[ ! -f cleaned ]]
# A PID that exists but is not ours must never receive a signal.
printf '%s 0 00000000-0000-0000-0000-000000000000 local 15010 http://127.0.0.1:15010/\n' "$$" > .runtime/service.pid
reject stop
reject status
echo 'not-owned' > .runtime/service.pid
reject stop
reject clean
reject restart production
[[ -f .runtime/service.pid && ! -f cleaned ]]
rm -- .runtime/service.pid
bash service.sh clean
[[ -f cleaned ]]
echo 'Linux control contracts passed.'
