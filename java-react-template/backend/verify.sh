#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
RUNTIME_DIR="${BACKEND_ROOT}/.runtime"
PROJECT_MAVEN_SETTINGS="${BACKEND_ROOT}/.mvn/maven-settings.xml"
RUNTIME_MAVEN_SETTINGS="${RUNTIME_DIR}/maven-settings.xml"

for command_name in java mvn; do
  command -v "${command_name}" >/dev/null 2>&1 || { echo "${command_name} is required." >&2; exit 1; }
done

bash "${BACKEND_ROOT}/check-toolchain.sh"

MAVEN_EXTRA_ARGS=()
if [ -n "${MAVEN_ARGS:-}" ]; then
  # shellcheck disable=SC2206
  MAVEN_EXTRA_ARGS=(${MAVEN_ARGS})
elif [ -f "${PROJECT_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${PROJECT_MAVEN_SETTINGS}")
elif [ -f "${RUNTIME_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${RUNTIME_MAVEN_SETTINGS}")
fi

if command -v rg >/dev/null 2>&1; then
  if rg -n -i 'sysdate\s*\(|ifnull\s*\(|find_in_set\s*\(|date_format\s*\(|insert\s+ignore|`[^`]+`' \
    "${BACKEND_ROOT}/platform-system/src/main/resources/mapper" \
    "${BACKEND_ROOT}/platform-core/src/main/resources/cache" \
    "${BACKEND_ROOT}/platform-business/src/main/resources/mapper"; then
    echo "MySQL-specific SQL remains in a PostgreSQL/Oracle mapper." >&2
    exit 1
  fi
fi

(
  cd "${BACKEND_ROOT}"
  mvn "${MAVEN_EXTRA_ARGS[@]}" --batch-mode --no-transfer-progress verify
)
echo "Backend verification passed."
