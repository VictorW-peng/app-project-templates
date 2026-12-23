#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
BUILD_CONFIG="${BACKEND_ROOT}/build.env"
# 发布项目独立于源码仓库，必须由调用方明确提供目标目录：
# DEPLOY_ROOT=/绝对/交付目录 bash ./publish.sh
# 或 bash ./publish.sh --deploy-root /绝对/交付目录
DEPLOY_ROOT="${DEPLOY_ROOT:-}"
ARTIFACT_DIR=""
if [ ! -f "${BUILD_CONFIG}" ]; then
  echo "Missing backend build config: ${BUILD_CONFIG}" >&2
  exit 1
fi
# shellcheck disable=SC1090
source "${BUILD_CONFIG}"
ENVIRONMENT="${BACKEND_BUILD_ENVIRONMENT:-production}"

usage() {
  echo "Usage: publish.sh [--artifact-dir PATH] [--environment NAME] [--deploy-root PATH]"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --artifact-dir)
      [ "$#" -ge 2 ] && [ -n "$2" ] || {
        echo "Missing value for --artifact-dir." >&2
        exit 2
      }
      ARTIFACT_DIR="$2"
      shift 2
      ;;
    --environment)
      [ "$#" -ge 2 ] && [ -n "$2" ] || {
        echo "Missing value for --environment." >&2
        exit 2
      }
      ENVIRONMENT="$2"
      shift 2
      ;;
    --deploy-root)
      [ "$#" -ge 2 ] && [ -n "$2" ] || {
        echo "Missing value for --deploy-root." >&2
        exit 2
      }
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
  *) echo "Unsupported backend environment: ${ENVIRONMENT}" >&2; exit 2 ;;
esac
if [ -z "${DEPLOY_ROOT}" ]; then
  echo "DEPLOY_ROOT is not configured." >&2
  echo "Set DEPLOY_ROOT to an absolute path or pass --deploy-root PATH." >&2
  exit 2
fi
if [[ "${DEPLOY_ROOT}" != /* || ! "${DEPLOY_ROOT}" =~ ^/[A-Za-z0-9._/-]+$ ]]; then
  echo "DEPLOY_ROOT must be an absolute path with safe characters." >&2
  exit 2
fi
DEPLOY_ROOT="$(realpath -m -- "${DEPLOY_ROOT}")"
if [ "${DEPLOY_ROOT}" = / ]; then
  echo "DEPLOY_ROOT must not be the filesystem root." >&2
  exit 2
fi

if [ -z "${ARTIFACT_DIR}" ]; then
  bash "${BACKEND_ROOT}/build.sh" "${ENVIRONMENT}"
  ARTIFACT_DIR="${BACKEND_ROOT}/dist"
else
  ARTIFACT_DIR="$(cd "${ARTIFACT_DIR}" && pwd -P)"
fi
for required_path in \
  src/app/main.py scripts/start.sh docs/database/README.md pyproject.toml uv.lock \
  .env requirements.txt BUILD_ENV DEPENDENCY_MODE MANIFEST.sha256; do
  if [ ! -e "${ARTIFACT_DIR}/${required_path}" ]; then
    echo "Backend artifact is incomplete; missing ${required_path}: ${ARTIFACT_DIR}" >&2
    exit 1
  fi
done
DEPENDENCY_MODE="$(<"${ARTIFACT_DIR}/DEPENDENCY_MODE")"
case "${DEPENDENCY_MODE}" in
  wheels|index) ;;
  *) echo "Unsupported backend dependency mode: ${DEPENDENCY_MODE}" >&2; exit 1 ;;
esac
if [ "${DEPENDENCY_MODE}" = wheels ] &&
  ! find "${ARTIFACT_DIR}/wheels" -maxdepth 1 -name '*.whl' -print -quit | grep -q .; then
  echo "Backend artifact does not contain offline wheels: ${ARTIFACT_DIR}/wheels" >&2
  exit 1
fi
ARTIFACT_ENVIRONMENT="$(<"${ARTIFACT_DIR}/BUILD_ENV")"
if [ "${ARTIFACT_ENVIRONMENT}" != "${ENVIRONMENT}" ]; then
  echo "Backend artifact environment is ${ARTIFACT_ENVIRONMENT}, expected ${ENVIRONMENT}." >&2
  exit 1
fi
(
  cd "${ARTIFACT_DIR}"
  sha256sum -c MANIFEST.sha256 >/dev/null
)

TARGET_DIR="${DEPLOY_ROOT}/backend"
BACKUP_ROOT="${DEPLOY_ROOT}/.backups/backend"
PUBLISH_ID="$(date -u +%Y-%m-%dT%H-%M-%SZ)-$$"
STAGING_DIR="${DEPLOY_ROOT}/.backend.next-${PUBLISH_ID}"
PREVIOUS_BACKUP=""
PUBLISH_ACTIVATED=false

cleanup_publish() {
  if [ "${PUBLISH_ACTIVATED}" != true ] &&
    [ -n "${PREVIOUS_BACKUP}" ] &&
    [ ! -e "${TARGET_DIR}" ] &&
    [ -e "${PREVIOUS_BACKUP}" ]; then
    mv "${PREVIOUS_BACKUP}" "${TARGET_DIR}" 2>/dev/null || true
  fi
  if [ -e "${STAGING_DIR}" ] || [ -L "${STAGING_DIR}" ]; then
    rm -rf -- "${STAGING_DIR}"
  fi
}
trap cleanup_publish EXIT

mkdir -p "${DEPLOY_ROOT}"
if [ -e "${STAGING_DIR}" ] || [ -L "${STAGING_DIR}" ]; then
  echo "Backend staging directory already exists: ${STAGING_DIR}" >&2
  exit 1
fi
mkdir -p "${STAGING_DIR}"
if ! cp -R "${ARTIFACT_DIR}/." "${STAGING_DIR}/"; then
  echo "Failed to stage backend; existing content was not changed." >&2
  exit 1
fi

if [ -e "${TARGET_DIR}" ] || [ -L "${TARGET_DIR}" ]; then
  mkdir -p "${BACKUP_ROOT}"
  PREVIOUS_BACKUP="${BACKUP_ROOT}/${PUBLISH_ID}"
  if ! mv "${TARGET_DIR}" "${PREVIOUS_BACKUP}"; then
    echo "Failed to back up existing backend; publish was cancelled." >&2
    exit 1
  fi
fi
if ! mv "${STAGING_DIR}" "${TARGET_DIR}"; then
  if [ -n "${PREVIOUS_BACKUP}" ] && [ ! -e "${TARGET_DIR}" ]; then
    mv "${PREVIOUS_BACKUP}" "${TARGET_DIR}"
  fi
  echo "Failed to activate backend; previous content was restored." >&2
  exit 1
fi
PUBLISH_ACTIVATED=true
trap - EXIT

[ -z "${PREVIOUS_BACKUP}" ] || echo "Previous backend backed up to ${PREVIOUS_BACKUP}"
echo "Backend published to ${TARGET_DIR}"
