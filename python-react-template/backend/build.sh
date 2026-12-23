#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
BUILD_CONFIG="${BACKEND_ROOT}/build.env"
OUTPUT_DIR="${BACKEND_ROOT}/dist"
OUTPUT_WHEELS_DIR="${OUTPUT_DIR}/wheels"
OUTPUT_REQUIREMENTS="${OUTPUT_DIR}/requirements.txt"
if [ ! -f "${BUILD_CONFIG}" ]; then
  echo "Missing backend build config: ${BUILD_CONFIG}" >&2
  exit 1
fi
# shellcheck disable=SC1090
source "${BUILD_CONFIG}"
ENVIRONMENT="${1:-${BACKEND_BUILD_ENVIRONMENT:-production}}"
DEPENDENCY_MODE="${BACKEND_DEPENDENCY_MODE:-wheels}"
TARGET_PYTHON_VERSION="${TARGET_PYTHON_VERSION:-3.13}"
TARGET_IMPLEMENTATION="${TARGET_IMPLEMENTATION:-cp}"
TARGET_ABI="${TARGET_ABI:-cp313}"

case "${ENVIRONMENT}" in
  local|test|production) ;;
  *)
    echo "Usage: build.sh [local|test|production]" >&2
    exit 2
    ;;
esac
case "${DEPENDENCY_MODE}" in
  wheels|index) ;;
  *)
    echo "BACKEND_DEPENDENCY_MODE must be wheels or index." >&2
    exit 2
    ;;
esac

BACKEND_ENV_SOURCE="${BACKEND_ROOT}/.env.${ENVIRONMENT}"
if [ ! -f "${BACKEND_ENV_SOURCE}" ]; then
  echo "Missing backend env file: ${BACKEND_ENV_SOURCE}" >&2
  exit 1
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
  echo "uv is required to build the backend artifact." >&2
  exit 1
fi
for command_name in find sort xargs sha256sum; do
  command -v "${command_name}" >/dev/null 2>&1 || {
    echo "${command_name} is required to build the backend artifact." >&2
    exit 1
  }
done

PYTHON_EXECUTABLE=""
if [ "${DEPENDENCY_MODE}" = wheels ]; then
  PYTHON_EXECUTABLE="${PYTHON_BIN:-}"
  if [ -z "${PYTHON_EXECUTABLE}" ]; then
    if command -v python3 >/dev/null 2>&1; then
      PYTHON_EXECUTABLE="$(command -v python3)"
    elif command -v python >/dev/null 2>&1; then
      PYTHON_EXECUTABLE="$(command -v python)"
    else
      echo "python3 is required to collect offline backend wheels." >&2
      exit 1
    fi
  elif command -v "${PYTHON_EXECUTABLE}" >/dev/null 2>&1; then
    PYTHON_EXECUTABLE="$(command -v "${PYTHON_EXECUTABLE}")"
  elif [ ! -x "${PYTHON_EXECUTABLE}" ]; then
    echo "PYTHON_BIN is not executable: ${PYTHON_EXECUTABLE}" >&2
    exit 1
  fi
fi

BUILD_PYTHON="${BACKEND_ROOT}/.venv/bin/python"
LOCK_STAMP="${BACKEND_ROOT}/.venv/.backend-lock.sha256"
if [ ! -x "${BUILD_PYTHON}" ] || [ ! -f "${LOCK_STAMP}" ]; then
  echo "Backend dependency state is missing; run bash ./install.sh first." >&2
  exit 1
fi
EXPECTED_LOCK_DIGEST="$(sha256sum "${BACKEND_ROOT}/uv.lock")"
if [ "${EXPECTED_LOCK_DIGEST%% *}" != "$(<"${LOCK_STAMP}")" ]; then
  echo "Installed backend dependencies do not match uv.lock; run bash ./install.sh." >&2
  exit 1
fi
"${BUILD_PYTHON}" "${BACKEND_ROOT}/scripts/check_dependency_lock.py" --project "${BACKEND_ROOT}"

rm -rf -- "${OUTPUT_DIR}"
mkdir -p "${OUTPUT_DIR}"
[ "${DEPENDENCY_MODE}" != wheels ] || mkdir -p "${OUTPUT_WHEELS_DIR}"

cp -R "${BACKEND_ROOT}/src" "${OUTPUT_DIR}/src"
cp -R "${BACKEND_ROOT}/scripts" "${OUTPUT_DIR}/scripts"
cp -R "${BACKEND_ROOT}/docs" "${OUTPUT_DIR}/docs"
cp "${BACKEND_ROOT}/pyproject.toml" "${OUTPUT_DIR}/pyproject.toml"
cp "${BACKEND_ROOT}/uv.lock" "${OUTPUT_DIR}/uv.lock"
cp "${BACKEND_ENV_SOURCE}" "${OUTPUT_DIR}/.env"
cp "${BACKEND_ROOT}/README.md" "${OUTPUT_DIR}/README.md"
printf '%s\n' "${ENVIRONMENT}" > "${OUTPUT_DIR}/BUILD_ENV"
printf '%s\n' "${DEPENDENCY_MODE}" > "${OUTPUT_DIR}/DEPENDENCY_MODE"

(
  cd "${BACKEND_ROOT}"
  "${UV_EXECUTABLE}" export \
    --frozen \
    --no-dev \
    --format requirements.txt \
    --no-emit-project \
    --output-file "${OUTPUT_REQUIREMENTS}" >/dev/null
  if [ "${DEPENDENCY_MODE}" = wheels ]; then
    "${PYTHON_EXECUTABLE}" -m pip download \
      --dest "${OUTPUT_WHEELS_DIR}" \
      --requirement "${OUTPUT_REQUIREMENTS}" \
      --only-binary=:all: \
      --platform manylinux_2_28_x86_64 \
      --platform manylinux2014_x86_64 \
      --python-version "${TARGET_PYTHON_VERSION}" \
      --implementation "${TARGET_IMPLEMENTATION}" \
      --abi "${TARGET_ABI}" \
      --timeout 120 \
      --retries 10
  fi
)

find "${OUTPUT_DIR}" -type d \( -name "__pycache__" -o -name "*.egg-info" \) \
  -prune -exec rm -rf -- {} +

for required_path in \
  src/app/main.py scripts/start.sh docs/README.md docs/guide.md docs/database/README.md pyproject.toml uv.lock \
  .env requirements.txt BUILD_ENV DEPENDENCY_MODE; do
  if [ ! -e "${OUTPUT_DIR}/${required_path}" ]; then
    echo "Backend artifact is incomplete; missing ${required_path}: ${OUTPUT_DIR}" >&2
    exit 1
  fi
done
if [ "${DEPENDENCY_MODE}" = wheels ] &&
  ! find "${OUTPUT_WHEELS_DIR}" -maxdepth 1 -name '*.whl' -print -quit | grep -q .; then
  echo "Backend artifact does not contain offline wheels: ${OUTPUT_WHEELS_DIR}" >&2
  exit 1
fi

(
  cd "${OUTPUT_DIR}"
  LC_ALL=C find . -type f ! -name MANIFEST.sha256 -print0 |
    LC_ALL=C sort -z |
    xargs -0 sha256sum > MANIFEST.sha256
)

echo "Backend ${ENVIRONMENT} artifact (${DEPENDENCY_MODE}) created at ${OUTPUT_DIR}"
