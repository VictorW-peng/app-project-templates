#!/usr/bin/env bash
set -euo pipefail

EXPECTED_MAVEN_VERSION="3.9.16"
EXPECTED_JAVA_VERSION="17.0.20"

ACTUAL_MAVEN_VERSION="$(mvn -version | awk '/Apache Maven/ {print $3; exit}')"
if [ "${ACTUAL_MAVEN_VERSION}" != "${EXPECTED_MAVEN_VERSION}" ]; then
  echo "Maven version mismatch: expected ${EXPECTED_MAVEN_VERSION}, actual ${ACTUAL_MAVEN_VERSION:-unknown}." >&2
  echo "Install the Maven version required by this framework baseline." >&2
  exit 1
fi

ACTUAL_JAVA_VERSION="$(java -version 2>&1 | awk -F '"' '/version/ {print $2; exit}')"
if [ "${ACTUAL_JAVA_VERSION}" != "${EXPECTED_JAVA_VERSION}" ]; then
  echo "Java version mismatch: expected ${EXPECTED_JAVA_VERSION}, actual ${ACTUAL_JAVA_VERSION:-unknown}." >&2
  echo "Install the JDK version required by this framework baseline." >&2
  exit 1
fi
