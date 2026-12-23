#!/usr/bin/env bash
set -euo pipefail
SOURCE="$(cd "$(dirname "$0")/.." && pwd -P)"
FIXTURE="$(mktemp -d /tmp/service-clean-contract.XXXXXX)"
trap 'rm -rf -- "$FIXTURE"' EXIT
mkdir -p "$FIXTURE/scripts" "$FIXTURE/src" "$FIXTURE/tests"
cp "$SOURCE/service.sh" "$FIXTURE/service.sh"
cp -R "$SOURCE/scripts/linux" "$FIXTURE/scripts/"
mkdir -p "${FIXTURE}/dist" "${FIXTURE}/target" "${FIXTURE}/.runtime" "${FIXTURE}/.venv"
printf 'keep\n' > "${FIXTURE}/.env.local"
printf 'keep\n' > "${FIXTURE}/.runtime/service.log"
printf 'keep\n' > "${FIXTURE}/.venv/marker"
printf 'keep\n' > "${FIXTURE}/src/marker"
printf 'invalid-pid\n' > "${FIXTURE}/.runtime/service.pid"
if bash "${FIXTURE}/service.sh" clean >/dev/null 2>&1; then echo "Clean accepted a PID record." >&2; exit 1; fi
[[ -d "${FIXTURE}/dist" ]]
rm -- "${FIXTURE}/.runtime/service.pid"
mkdir -p "${FIXTURE}/external"
rmdir "${FIXTURE}/dist"
ln -s "${FIXTURE}/external" "${FIXTURE}/dist"
if bash "${FIXTURE}/service.sh" clean >/dev/null 2>&1; then echo "Clean accepted a symlink." >&2; exit 1; fi
[[ -d "${FIXTURE}/target" && -d "${FIXTURE}/external" ]]
rm -- "${FIXTURE}/dist"
mkdir -p "${FIXTURE}/dist"
bash "${FIXTURE}/service.sh" clean
[[ ! -e "${FIXTURE}/dist" && ! -e "${FIXTURE}/target" ]]
[[ -f "${FIXTURE}/.env.local" && -f "${FIXTURE}/.runtime/service.log" \
  && -f "${FIXTURE}/.venv/marker" && -f "${FIXTURE}/src/marker" ]]
bash "${FIXTURE}/service.sh" clean >/dev/null
if bash "${FIXTURE}/service.sh" clean --all >/dev/null 2>&1; then echo "Clean accepted unknown arguments." >&2; exit 1; fi
echo "Java clean contract passed."
