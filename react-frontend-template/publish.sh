#!/usr/bin/env bash
set -euo pipefail

FRONTEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
BUILD_CONFIG="${FRONTEND_ROOT}/build.env"
# 发布项目独立于源码仓库，必须由调用方明确提供目标目录：
# DEPLOY_ROOT=/绝对/交付目录 bash ./publish.sh
# 或 bash ./publish.sh --deploy-root /绝对/交付目录
DEPLOY_ROOT="${DEPLOY_ROOT:-}"
ARTIFACT_DIR=""
if [ ! -f "${BUILD_CONFIG}" ]; then
  echo "Missing frontend build config: ${BUILD_CONFIG}" >&2
  exit 1
fi
# shellcheck disable=SC1090
source "${BUILD_CONFIG}"
ENVIRONMENT="${FRONTEND_BUILD_ENVIRONMENT:-production}"

usage() {
  echo "Usage: publish.sh [--artifact-dir PATH] [--environment NAME] [--deploy-root PATH]"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --artifact-dir)
      [ "$#" -ge 2 ] && [ -n "$2" ] || { echo "Missing value for --artifact-dir." >&2; exit 2; }
      ARTIFACT_DIR="$2"
      shift 2
      ;;
    --environment)
      [ "$#" -ge 2 ] && [ -n "$2" ] || { echo "Missing value for --environment." >&2; exit 2; }
      ENVIRONMENT="$2"
      shift 2
      ;;
    --deploy-root)
      [ "$#" -ge 2 ] && [ -n "$2" ] || { echo "Missing value for --deploy-root." >&2; exit 2; }
      DEPLOY_ROOT="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

case "${ENVIRONMENT}" in
  local|test|production) ;;
  *) echo "Unsupported frontend environment: ${ENVIRONMENT}" >&2; exit 2 ;;
esac
if [ -z "${DEPLOY_ROOT}" ]; then
  echo "DEPLOY_ROOT is not configured." >&2
  echo "Set DEPLOY_ROOT to an absolute package/runtime path or pass --deploy-root PATH." >&2
  exit 2
fi
if [[ "${DEPLOY_ROOT}" != /* || ! "${DEPLOY_ROOT}" =~ ^/[A-Za-z0-9._/-]+$ ]]; then
  echo "DEPLOY_ROOT must be an absolute path with safe characters." >&2
  exit 2
fi
DEPLOY_ROOT="$(realpath -m -- "${DEPLOY_ROOT}")"
if [ "${DEPLOY_ROOT}" = "/" ]; then
  echo "DEPLOY_ROOT must not be the filesystem root." >&2
  exit 2
fi

if [ -z "${ARTIFACT_DIR}" ]; then
  bash "${FRONTEND_ROOT}/build.sh" "${ENVIRONMENT}"
  ARTIFACT_DIR="${FRONTEND_ROOT}/dist"
else
  ARTIFACT_DIR="$(cd "${ARTIFACT_DIR}" && pwd -P)"
fi
for required_path in index.html runtime-config.json integration/manifest.json BUILD_ENV MANIFEST.sha256; do
  [ -e "${ARTIFACT_DIR}/${required_path}" ] || {
    echo "Frontend artifact is incomplete; missing ${required_path}: ${ARTIFACT_DIR}" >&2
    exit 1
  }
done
if [ "$(<"${ARTIFACT_DIR}/BUILD_ENV")" != "${ENVIRONMENT}" ]; then
  echo "Frontend artifact environment does not match ${ENVIRONMENT}." >&2
  exit 1
fi
(cd "${ARTIFACT_DIR}" && sha256sum -c MANIFEST.sha256 >/dev/null)

TARGET_DIR="${DEPLOY_ROOT}/frontend"
BACKUP_ROOT="${DEPLOY_ROOT}/.backups/frontend"
PUBLISH_ID="$(date -u +%Y-%m-%dT%H-%M-%SZ)-$$"
STAGING_DIR="${DEPLOY_ROOT}/.frontend.next-${PUBLISH_ID}"
PREVIOUS_BACKUP=""
ACTIVATED=false

cleanup() {
  if [ "${ACTIVATED}" != true ] && [ -n "${PREVIOUS_BACKUP}" ] &&
    [ ! -e "${TARGET_DIR}" ] && [ -e "${PREVIOUS_BACKUP}" ]; then
    mv "${PREVIOUS_BACKUP}" "${TARGET_DIR}" 2>/dev/null || true
  fi
  [ ! -e "${STAGING_DIR}" ] || rm -rf -- "${STAGING_DIR}"
}
trap cleanup EXIT

mkdir -p "${DEPLOY_ROOT}" "${STAGING_DIR}"
cp -R "${ARTIFACT_DIR}/." "${STAGING_DIR}/"
if [ -e "${TARGET_DIR}" ] || [ -L "${TARGET_DIR}" ]; then
  mkdir -p "${BACKUP_ROOT}"
  PREVIOUS_BACKUP="${BACKUP_ROOT}/${PUBLISH_ID}"
  mv "${TARGET_DIR}" "${PREVIOUS_BACKUP}"
fi
mv "${STAGING_DIR}" "${TARGET_DIR}"
ACTIVATED=true
trap - EXIT

[ -z "${PREVIOUS_BACKUP}" ] || echo "Previous frontend backed up to ${PREVIOUS_BACKUP}"
echo "Frontend published to ${TARGET_DIR}"
