#!/usr/bin/env bash
# Shared by the source build and the builder stage. A released JAR needs only Java.
check_java() {
  local details
  details="$(java -version 2>&1)" || fail "Java 17 is required."
  [[ "$details" == *'version "17.'* ]] || fail "Use a Java 17 runtime."
}

check_toolchain() {
  command -v javac >/dev/null || fail "JDK 17.0.20 is required."
  local details
  details="$(mvn --version)" || fail "Maven 3.9.16 is required."
  [[ "$details" == *'Apache Maven 3.9.16 '* && "$details" == *'Java version: 17.0.20,'* ]] \
    || fail "Use JDK 17.0.20 and Maven 3.9.16."
  MAVEN=(mvn --batch-mode --no-transfer-progress)
  # Maven 3.9 processes MAVEN_ARGS itself.
  if [[ -z ${MAVEN_ARGS:-} ]]; then
    MAVEN+=(--settings "$ROOT/.mvn/maven-settings.xml")
  fi
}

clean_outputs() {
  local output
  for output in "$@"; do
    [[ ! -L "$output" && "$(realpath -m -- "$output")" == "$ROOT/$output" ]] \
      || fail "Refusing linked or escaped cleanup target."
    if [[ -e "$output" ]]; then
      [[ -d "$output" && -z "$(find "$output" -type l -print -quit)" ]] \
        || fail "Refusing linked or unexpected content in $output."
    fi
  done
  rm -rf -- "$@"
}

maven_inputs() {
  cksum pom.xml platform-{common,core,system,business,server}/pom.xml .mvn/maven-settings.xml
}

resolve_dependencies() {
  check_toolchain
  "${MAVEN[@]}" --update-snapshots dependency:go-offline
  [[ ! -L "$RUNTIME/maven-inputs" ]] || fail "Refusing linked Maven state."
  maven_inputs > "$RUNTIME/maven-inputs"
}

compile_jar() {
  check_toolchain
  [[ -f "$RUNTIME/maven-inputs" && "$(maven_inputs)" == "$(<"$RUNTIME/maven-inputs")" ]] \
    || fail "Missing or outdated Maven state. Run bash service.sh install first."
  "${MAVEN[@]}" -Dmaven.test.skip=true package
  [[ -s platform-server/target/java-backend-template.jar ]] || fail "Expected Spring Boot JAR is missing."
}
