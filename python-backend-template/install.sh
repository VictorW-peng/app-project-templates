#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
VENV_DIR="${BACKEND_ROOT}/.venv"
PID_FILE="${BACKEND_ROOT}/.runtime/dev.pid"
LOCK_STAMP="${VENV_DIR}/.backend-lock.sha256"
LOCK_CHECK="${BACKEND_ROOT}/scripts/check_dependency_lock.py"

if [ ! -f "${BACKEND_ROOT}/pyproject.toml" ] ||
  [ ! -f "${BACKEND_ROOT}/uv.lock" ]; then
  echo "Backend dependency metadata is missing: ${BACKEND_ROOT}" >&2
  exit 1
fi

if [ -f "${PID_FILE}" ]; then
  RUNNING_PID="$(<"${PID_FILE}")"
  if [[ "${RUNNING_PID}" =~ ^[0-9]+$ ]] &&
    kill -0 "${RUNNING_PID}" 2>/dev/null; then
    echo "Backend is running with PID ${RUNNING_PID}." >&2
    echo "Run bash ./stop.sh before changing development dependencies." >&2
    exit 1
  fi
fi

UV_EXECUTABLE="${UV_BIN:-}"
if [ -n "${UV_EXECUTABLE}" ]; then
  if command -v "${UV_EXECUTABLE}" >/dev/null 2>&1; then
    UV_EXECUTABLE="$(command -v "${UV_EXECUTABLE}")"
  elif [ ! -x "${UV_EXECUTABLE}" ]; then
    echo "UV_BIN is not executable: ${UV_EXECUTABLE}" >&2
    exit 1
  fi
elif command -v uv >/dev/null 2>&1; then
  UV_EXECUTABLE="$(command -v uv)"
else
  echo "uv is required to install backend dependencies." >&2
  exit 1
fi
for command_name in mktemp sha256sum; do
  command -v "${command_name}" >/dev/null 2>&1 || {
    echo "${command_name} is required to install backend dependencies." >&2
    exit 1
  }
done
if [ ! -f "${LOCK_CHECK}" ]; then
  echo "Dependency lock checker is missing: ${LOCK_CHECK}" >&2
  exit 1
fi

PYTHON_REQUEST="${PYTHON_BIN:-3.13}"
if [ -n "${PYTHON_BIN:-}" ]; then
  if command -v "${PYTHON_REQUEST}" >/dev/null 2>&1; then
    PYTHON_REQUEST="$(command -v "${PYTHON_REQUEST}")"
  elif [ ! -x "${PYTHON_REQUEST}" ]; then
    echo "PYTHON_BIN is not executable: ${PYTHON_REQUEST}" >&2
    exit 1
  fi
  if ! "${PYTHON_REQUEST}" -c \
    'import sys; raise SystemExit(sys.version_info[:2] != (3, 13))'; then
    echo "PYTHON_BIN must point to Python 3.13." >&2
    exit 1
  fi
fi

TEMP_DIR="$(mktemp -d "${BACKEND_ROOT}/.install.XXXXXX")"
trap 'rm -rf -- "${TEMP_DIR}"' EXIT
LOCKED_REQUIREMENTS="${TEMP_DIR}/requirements.txt"

echo "Creating the Python 3.13 backend environment..."
"${UV_EXECUTABLE}" venv \
  --python "${PYTHON_REQUEST}" \
  --clear \
  "${VENV_DIR}"

"${VENV_DIR}/bin/python" "${LOCK_CHECK}" --project "${BACKEND_ROOT}"

echo "Installing locked backend development dependencies..."
(
  cd "${BACKEND_ROOT}"
  "${UV_EXECUTABLE}" export \
    --frozen \
    --all-groups \
    --format requirements.txt \
    --no-emit-project \
    --output-file "${LOCKED_REQUIREMENTS}" >/dev/null
)
"${UV_EXECUTABLE}" pip install \
  --python "${VENV_DIR}/bin/python" \
  --require-hashes \
  --requirement "${LOCKED_REQUIREMENTS}"

for command_name in python ruff pytest; do
  if [ ! -x "${VENV_DIR}/bin/${command_name}" ]; then
    echo "Backend development environment is incomplete: ${VENV_DIR}" >&2
    exit 1
  fi
done

"${UV_EXECUTABLE}" pip check --python "${VENV_DIR}/bin/python"
LOCK_DIGEST="$(sha256sum "${BACKEND_ROOT}/uv.lock")"
LOCK_DIGEST="${LOCK_DIGEST%% *}"
printf '%s\n' "${LOCK_DIGEST}" > "${LOCK_STAMP}.next"
mv "${LOCK_STAMP}.next" "${LOCK_STAMP}"

echo "Backend dependencies installed from uv.lock."
echo "Virtual environment: ${VENV_DIR}"
