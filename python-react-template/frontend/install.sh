#!/usr/bin/env bash
set -euo pipefail

FRONTEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
SOURCE_ROOT="$(cd "${FRONTEND_ROOT}/.." && pwd -P)"
WORKSPACE_ROOT="$(cd "${SOURCE_ROOT}/.." && pwd -P)"
PID_FILE="${FRONTEND_ROOT}/.runtime/dev.pid"
LOCK_STAMP="${FRONTEND_ROOT}/node_modules/.frontend-lock.sha256"
# 默认共享缓存位于源码仓库的上一级工作区。迁移服务器时可临时指定：
# NPM_CACHE_DIR=/新的绝对缓存目录 bash ./install.sh
NPM_CACHE_DIR="${NPM_CACHE_DIR:-${WORKSPACE_ROOT}/.dependency-cache/npm}"

if [ ! -f "${FRONTEND_ROOT}/package.json" ] ||
  [ ! -f "${FRONTEND_ROOT}/package-lock.json" ]; then
  echo "Frontend dependency metadata is missing: ${FRONTEND_ROOT}" >&2
  exit 1
fi

if [ -f "${PID_FILE}" ]; then
  RUNNING_PID="$(<"${PID_FILE}")"
  if [[ "${RUNNING_PID}" =~ ^[0-9]+$ ]] && kill -0 "${RUNNING_PID}" 2>/dev/null; then
    echo "Frontend is running with PID ${RUNNING_PID}." >&2
    echo "Run bash ./stop.sh before changing development dependencies." >&2
    exit 1
  fi
fi

for command_name in node npm sha256sum rm; do
  command -v "${command_name}" >/dev/null 2>&1 || {
    echo "${command_name} is required to install frontend dependencies." >&2
    exit 1
  }
done

if [ -e "${FRONTEND_ROOT}/node_modules" ]; then
  rm -rf -- "${FRONTEND_ROOT}/node_modules"
fi

(
  cd "${FRONTEND_ROOT}"
  if [ -d "${NPM_CACHE_DIR}/_cacache" ]; then
    echo "Using project npm cache: ${NPM_CACHE_DIR}"
    npm ci --cache "${NPM_CACHE_DIR}" --prefer-offline
  else
    echo "Project npm cache is unavailable; using the configured npm registry only."
    npm ci
  fi
)

for command_path in vite tsc eslint; do
  if [ ! -x "${FRONTEND_ROOT}/node_modules/.bin/${command_path}" ]; then
    echo "Frontend development environment is incomplete: ${FRONTEND_ROOT}/node_modules" >&2
    exit 1
  fi
done

LOCK_DIGEST="$(sha256sum "${FRONTEND_ROOT}/package-lock.json")"
LOCK_DIGEST="${LOCK_DIGEST%% *}"
printf '%s\n' "${LOCK_DIGEST}" > "${LOCK_STAMP}.next"
mv "${LOCK_STAMP}.next" "${LOCK_STAMP}"

echo "Frontend dependencies installed from package-lock.json."
