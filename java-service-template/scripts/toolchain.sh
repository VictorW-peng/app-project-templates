#!/usr/bin/env bash
check_toolchain() {
  command -v java >/dev/null || fail "JDK 17.0.20 is required."
  command -v mvn >/dev/null || fail "Maven 3.9.16 is required."
  local details
  details="$(mvn -version)"
  [[ "${details}" == *"Apache Maven 3.9.16"* && "${details}" == *"Java version: 17.0.20"* ]] \
    || fail "Use the repository baseline: JDK 17.0.20 and Maven 3.9.16."
  MAVEN=(mvn --settings "${ROOT}/.mvn/maven-settings.xml" --batch-mode --no-transfer-progress)
}
