#!/usr/bin/env bash
set -euo pipefail

FRONTEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
BUILD_CONFIG="${FRONTEND_ROOT}/build.env"
if [ ! -f "${BUILD_CONFIG}" ]; then
  echo "Missing frontend build config: ${BUILD_CONFIG}" >&2
  exit 1
fi
# shellcheck disable=SC1090
source "${BUILD_CONFIG}"
ENV_NAME="${1:-${FRONTEND_BUILD_ENVIRONMENT:-production}}"

case "${ENV_NAME}" in
  local|test|production) ;;
  *)
    echo "Usage: build.sh [local|test|production]" >&2
    exit 2
    ;;
esac

FRONTEND_DIST_DIR="${FRONTEND_ROOT}/dist"
FRONTEND_PUBLIC_DIR="${FRONTEND_ROOT}/public"
FRONTEND_RUNTIME_CONFIG_DIR="${FRONTEND_ROOT}/runtime-config"
RUNTIME_CONFIG_SOURCE="${FRONTEND_RUNTIME_CONFIG_DIR}/runtime-config.${ENV_NAME}.json"
if [ ! -f "${RUNTIME_CONFIG_SOURCE}" ]; then
  echo "Missing frontend runtime config: ${RUNTIME_CONFIG_SOURCE}" >&2
  exit 1
fi
if [ ! -d "${FRONTEND_ROOT}/node_modules" ]; then
  echo "Frontend dependencies are not installed." >&2
  echo "Run bash ./install.sh from frontend first." >&2
  exit 1
fi
for command_name in node npm find sort xargs sha256sum; do
  command -v "${command_name}" >/dev/null 2>&1 || {
    echo "${command_name} is required to build the frontend artifact." >&2
    exit 1
  }
done

(
  cd "${FRONTEND_ROOT}"
  APP_ENV="${ENV_NAME}" npm run build
)

mkdir -p "${FRONTEND_DIST_DIR}/integration"
cp -f "${RUNTIME_CONFIG_SOURCE}" "${FRONTEND_DIST_DIR}/runtime-config.json"
cp -f "${FRONTEND_PUBLIC_DIR}/integration/manifest.json" \
  "${FRONTEND_DIST_DIR}/integration/manifest.json"
printf '%s\n' "${ENV_NAME}" > "${FRONTEND_DIST_DIR}/BUILD_ENV"

if [ ! -f "${FRONTEND_DIST_DIR}/index.html" ] ||
  [ ! -f "${FRONTEND_DIST_DIR}/runtime-config.json" ] ||
  [ ! -f "${FRONTEND_DIST_DIR}/integration/manifest.json" ]; then
  echo "Frontend artifact is incomplete: ${FRONTEND_DIST_DIR}" >&2
  exit 1
fi

(
  cd "${FRONTEND_DIST_DIR}"
  LC_ALL=C find . -type f ! -name MANIFEST.sha256 -print0 |
    LC_ALL=C sort -z |
    xargs -0 sha256sum > MANIFEST.sha256
)

echo "Frontend ${ENV_NAME} artifact created at ${FRONTEND_DIST_DIR}"
