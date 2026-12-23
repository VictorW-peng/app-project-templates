#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
VENV_DIR="${BACKEND_ROOT}/.venv"
LOCK_STAMP="${VENV_DIR}/.backend-lock.sha256"
LOCK_CHECK="${BACKEND_ROOT}/scripts/check_dependency_lock.py"

if ! command -v sha256sum >/dev/null 2>&1; then
  echo "sha256sum is required to verify backend dependencies." >&2
  exit 1
fi
if [ ! -f "${BACKEND_ROOT}/uv.lock" ]; then
  echo "uv.lock is missing; run uv lock and bash ./install.sh." >&2
  exit 1
fi
for command_name in python ruff pytest; do
  if [ ! -x "${VENV_DIR}/bin/${command_name}" ]; then
    echo "Backend development environment is incomplete; run bash ./install.sh." >&2
    exit 1
  fi
done
if [ ! -f "${LOCK_STAMP}" ]; then
  echo "Backend dependency stamp is missing; run bash ./install.sh." >&2
  exit 1
fi
EXPECTED_LOCK_DIGEST="$(sha256sum "${BACKEND_ROOT}/uv.lock")"
EXPECTED_LOCK_DIGEST="${EXPECTED_LOCK_DIGEST%% *}"
INSTALLED_LOCK_DIGEST="$(<"${LOCK_STAMP}")"
if [ "${INSTALLED_LOCK_DIGEST}" != "${EXPECTED_LOCK_DIGEST}" ]; then
  echo "Installed backend dependencies do not match uv.lock; run bash ./install.sh." >&2
  exit 1
fi

(
  cd "${BACKEND_ROOT}"
  export PATH="${VENV_DIR}/bin:${PATH}"
  "${VENV_DIR}/bin/python" "${LOCK_CHECK}" --project "${BACKEND_ROOT}"
  "${VENV_DIR}/bin/ruff" check .
  "${VENV_DIR}/bin/python" -m pytest -q
)
