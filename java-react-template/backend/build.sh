#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
RUNTIME_DIR="${BACKEND_ROOT}/.runtime"
PROJECT_MAVEN_SETTINGS="${BACKEND_ROOT}/.mvn/maven-settings.xml"
RUNTIME_MAVEN_SETTINGS="${RUNTIME_DIR}/maven-settings.xml"

for command_name in java mvn sha256sum find sort xargs; do
  command -v "${command_name}" >/dev/null 2>&1 || { echo "${command_name} is required." >&2; exit 1; }
done

bash "${BACKEND_ROOT}/check-toolchain.sh"

if [ ! -f "${RUNTIME_DIR}/pom.sha256" ]; then
  echo "Backend dependency state is missing; run bash ./install.sh first." >&2
  exit 1
fi

MAVEN_EXTRA_ARGS=()
if [ -n "${MAVEN_ARGS:-}" ]; then
  # shellcheck disable=SC2206
  MAVEN_EXTRA_ARGS=(${MAVEN_ARGS})
elif [ -f "${PROJECT_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${PROJECT_MAVEN_SETTINGS}")
elif [ -f "${RUNTIME_MAVEN_SETTINGS}" ]; then
  MAVEN_EXTRA_ARGS=(-s "${RUNTIME_MAVEN_SETTINGS}")
fi

CURRENT_POM_HASH="$(cd "${BACKEND_ROOT}" && find . -name pom.xml -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | awk '{print $1}')"
if [ "${CURRENT_POM_HASH}" != "$(<"${RUNTIME_DIR}/pom.sha256")" ]; then
  echo "Backend POM files changed; run bash ./install.sh before building." >&2
  exit 1
fi

(
  cd "${BACKEND_ROOT}"
  mvn "${MAVEN_EXTRA_ARGS[@]}" --batch-mode --no-transfer-progress -Dmaven.test.skip=true package
)

test -f "${BACKEND_ROOT}/platform-server/target/java-react-template-backend.jar" || {
  echo "Expected backend jar was not created." >&2
  exit 1
}
echo "Backend build completed."
