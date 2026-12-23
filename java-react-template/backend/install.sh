#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
RUNTIME_DIR="${BACKEND_ROOT}/.runtime"
PID_FILE="${RUNTIME_DIR}/backend.pid"
PROJECT_MAVEN_SETTINGS="${BACKEND_ROOT}/.mvn/maven-settings.xml"
RUNTIME_MAVEN_SETTINGS="${RUNTIME_DIR}/maven-settings.xml"

for command_name in java mvn sha256sum find sort xargs; do
  command -v "${command_name}" >/dev/null 2>&1 || {
    echo "${command_name} is required to install backend dependencies." >&2
    exit 1
  }
done

bash "${BACKEND_ROOT}/check-toolchain.sh"

if [ -f "${PID_FILE}" ]; then
  RUNNING_PID="$(<"${PID_FILE}")"
  if [[ "${RUNNING_PID}" =~ ^[0-9]+$ ]] && kill -0 "${RUNNING_PID}" 2>/dev/null; then
    echo "Backend is running with PID ${RUNNING_PID}; stop it before changing dependencies." >&2
    exit 1
  fi
fi

mkdir -p "${RUNTIME_DIR}"
MAVEN_EXTRA_ARGS=()
if [ -n "${MAVEN_ARGS:-}" ]; then
  # shellcheck disable=SC2206
  MAVEN_EXTRA_ARGS=(${MAVEN_ARGS})
elif [ -f "${PROJECT_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${PROJECT_MAVEN_SETTINGS}")
elif [ -f "${RUNTIME_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${RUNTIME_MAVEN_SETTINGS}")
fi

(
  cd "${BACKEND_ROOT}"
  # 强制重查缺失依赖和 SNAPSHOT，避免此前下载失败的 .lastUpdated 缓存阻止重试。
  # 保留本地已下载的依赖；仓库、网络或版本错误仍需根据 Maven 日志处理。
  mvn "${MAVEN_EXTRA_ARGS[@]}" --batch-mode --no-transfer-progress --update-snapshots dependency:go-offline
  find . -name pom.xml -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | awk '{print $1}' > "${RUNTIME_DIR}/pom.sha256.next"
  mv "${RUNTIME_DIR}/pom.sha256.next" "${RUNTIME_DIR}/pom.sha256"
)

echo "Backend dependencies resolved from the Maven project model."
