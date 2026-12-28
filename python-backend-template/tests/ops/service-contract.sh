#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# No external services. Exercise the real dispatcher against a throwaway project adapter.
fixture="$(mktemp -d)"
trap 'rm -rf -- "$fixture"' EXIT
mkdir -p "$fixture/scripts/linux"
# Inspect the actual container scripts without starting a server.
mkdir -p "$fixture/venv/bin"
cat > "$fixture/venv/bin/python" <<'STUB'
#!/bin/sh
set -eu
case "$1" in
  scripts/check_config.py) test "$2" = "$APP__ENV" && touch "$MARKER" ;;
  -m) test -f "$MARKER" && test "$*" = "-m uvicorn app.main:app --host 0.0.0.0 --port 15012" && touch "$MARKER.run" ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$fixture/venv/bin/python"
container() {
  local script=$1 profile=$2
  shift 2
  rm -f -- "$fixture/checked" "$fixture/checked.run"
  env -i PATH="$PATH" MARKER="$fixture/checked" APP__ENV="$profile" SERVER__HOST=0.0.0.0 \
    SERVER__PORT=15012 DATABASE__URL=postgresql+psycopg://fixture@db.invalid/test \
    "$@" sh "$script" "$fixture/venv"
}
dev=deploy/development/container.sh
container scripts/start.sh production
test -f "$fixture/checked.run"
if container scripts/start.sh local; then exit 1; fi
container "$dev" local
test -f "$fixture/checked.run"
if container "$dev" production || container "$dev" test; then exit 1; fi
for invalid in SERVER__HOST=127.0.0.1 DATABASE__URL= DATABASE__URL=postgresql+psycopg://app:replace-me@localhost/db; do
  if container "$dev" local "$invalid" 2>/dev/null; then exit 1; fi
done
grep -Fxq 'FROM base AS development' Dockerfile
[[ "$(grep '^FROM ' Dockerfile | tail -1)" == 'FROM base AS runtime' ]]
grep -Fxq 'COPY deploy/development/container.sh scripts/' Dockerfile
grep -Fxq 'COPY scripts/start.sh scripts/' Dockerfile
tr -d '\r' < .dockerignore | grep -Fxq '!deploy/development/container.sh'
cp service.sh "$fixture/"
cp scripts/linux/service.sh "$fixture/scripts/linux/"
cat > "$fixture/scripts/linux/project.sh" <<'PROJECT'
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
[[ "$(env -u VALUE bash service.sh check production)" == override* ]]
[[ "$(VALUE=process bash service.sh check production)" == process* ]]
[[ ! -e executed ]]
# The public machine protocol must never forward child output or diagnostics.
cat >> scripts/linux/project.sh <<'PROJECT'
python_ready() { PYTHON="$ROOT/bin/java"; }
PROJECT
mkdir bin
cat > bin/java <<'STUB'
#!/bin/bash
echo 'private-noise'
echo 'private-error' >&2
case "${!#}" in
  *db-inspect) echo 'startup-v1 unregistered' ;;
  *db-validate|*db-prepare) echo "startup-v1 ${TEST_ADMIN:-pending}" ;;
  *db-migrate) exit 1 ;;
esac
STUB
chmod +x bin/java
export PATH="$PWD/bin:$PATH"
printf '%s\n' APP_ENV=local APP__ENV=local VALUE=private-noise > .env.local
for action in check prepare admin-init db-inspect db-validate db-prepare db-migrate; do
  rc=0
  result=$(bash service.sh "$action" local --json 2>&1) || rc=$?
  [[ "$result" == *'"phase":"'"$action"'"'* && "$result" != *private* && "$result" != *$'\n'* ]]
  case "$action" in
    db-migrate) [[ $rc == 1 && "$result" == *'"status":"blocked"'* ]] ;;
    db-validate|db-prepare) [[ $rc == 0 && "$result" == *'"adminState":"pending"'* ]] ;;
    *) [[ $rc == 0 ]] ;;
  esac
done
[[ "$(TEST_ADMIN=ready bash service.sh db-validate local --json)" == *'"adminState":"ready"'* ]]
rc=0
result=$(bash service.sh check invalid --json) || rc=$?
[[ $rc == 2 && "$result" == *'"code":"invalid_arguments"'* ]]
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
