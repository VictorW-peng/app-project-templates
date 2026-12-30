#!/usr/bin/env bash
# Shared by the source build and the builder stage. A released JAR needs only Java.
check_java() {
  local details
  details="$(java -version 2>&1)" || fail "Java 17 is required."
  [[ "$details" == *'version "17.'* ]] || fail "Use a Java 17 runtime."
}

check_toolchain() {
  command -v javac >/dev/null || fail "JDK 17 is required."
  local details
  details="$(mvn --version)" || fail "Maven 3.9.x is required."
  [[ "$details" == *'Apache Maven 3.9.'* && "$details" == *'Java version: 17.'* ]] \
    || fail "Use JDK 17 and Maven 3.9.x."
  MAVEN_DETAILS="$details"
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
  cksum pom.xml app-{common,core,system,business,server}/pom.xml .mvn/maven-settings.xml
}

resolve_dependencies() {
  check_toolchain
  "${MAVEN[@]}" --update-snapshots dependency:go-offline
  [[ ! -L "$RUNTIME/maven-inputs" ]] || fail "Refusing linked Maven state."
  maven_inputs > "$RUNTIME/maven-inputs"
}

jar_inputs() {
  local path paths=(pom.xml app-{common,core,system,business,server}/pom.xml)
  for path in .mvn app-{common,core,system,business,server}/src/main; do
    if [[ -d "$path" ]]; then paths+=("$path"); fi
  done
  [[ -z "$(find "${paths[@]}" -type l -print -quit)" ]] || fail "Refusing linked Maven input."
  {
    printf '%s\0' "$MAVEN_DETAILS" "${MAVEN_ARGS-}" "${MAVEN_OPTS-}" "${JAVA_TOOL_OPTIONS-}" "${JDK_JAVA_OPTIONS-}" "${_JAVA_OPTIONS-}"
    find "${paths[@]}" -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum --
  } | sha256sum
}

compile_jar() {
  check_toolchain
  [[ -f "$RUNTIME/maven-inputs" && "$(maven_inputs)" == "$(<"$RUNTIME/maven-inputs")" ]] \
    || fail "Missing or outdated Maven state. Run bash service.sh install first."
  # Release and Docker builds always package without consulting local launch state.
  local JAR="${JAR:-app-server/target/java-backend-template.jar}"
  local mode="${1:-package}" state="$RUNTIME/jar-build" inputs artifact
  if [[ "$mode" != package ]]; then
    [[ ! -L "$state" && ( ! -e "$state" || -f "$state" ) ]] || fail "Unsafe JAR state."
    inputs="$(jar_inputs)"
    if [[ "$mode" == reuse && -f "$state" && -f "$JAR" && -s "$JAR" && ! -L "$JAR" ]]; then
      artifact="$(sha256sum -- "$JAR")"
      if [[ "$(<"$state")" == "$inputs $artifact" ]]; then
        echo 'Reusing unchanged application JAR.'
        return
      fi
    fi
    # Drop stale classes and deleted resources without touching the running JVM's run.jar.
    clean_outputs app-{common,core,system,business,server}/target/classes
    rm -f -- "$state" "$JAR"
    MAVEN+=(-Dmaven.jar.forceCreation=true)
  fi
  "${MAVEN[@]}" -Dmaven.test.skip=true package
  [[ -f "$JAR" && -s "$JAR" && ! -L "$JAR" ]] || fail "Expected Spring Boot JAR is missing."
  if [[ "$mode" != package ]]; then
    local current
    current="$(jar_inputs)"
    [[ "$inputs" == "$current" ]] || fail "Build inputs changed during packaging. Retry."
    artifact="$(sha256sum -- "$JAR")"
    (set -C; printf '%s\n' "$inputs $artifact" > "$state")
  fi
}
