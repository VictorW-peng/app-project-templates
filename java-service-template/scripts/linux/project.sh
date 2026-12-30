#!/usr/bin/env bash
source "$ROOT/scripts/linux/toolchain.sh"
source "$ROOT/scripts/linux/runtime.sh"
JAR=target/java-service-template.jar

project_install() {
  if [[ ! -f pom.xml ]]; then
    check_java
    [[ -s app.jar && -r app.jar ]] || fail "Missing app.jar."
  elif [[ "$ENVIRONMENT" == production ]]; then
    compile_jar build
  elif [[ ${SETUP_LOCAL_UPDATE:-} == 1 && -f "$RUNTIME/maven-inputs" && ! -L "$RUNTIME/maven-inputs" &&
          "$(maven_inputs)" == "$(<"$RUNTIME/maven-inputs")" ]]; then
    echo "Maven dependencies are up to date; skipping reinstall."
  else
    check_toolchain
    "${MAVEN[@]}" -DskipTests test-compile
    [[ ! -L "$RUNTIME/maven-inputs" ]] || fail "Refusing linked Maven state."
    maven_inputs > "$RUNTIME/maven-inputs"
  fi
}

project_package() {
  local dest="$1"
  compile_jar "${2:-package}"
  cp -- "$JAR" "$dest/app.jar"
  cp -- docs/operations.md "$dest/README.md"
}

project_build() {
  [[ ! -L dist ]] || fail "Refusing linked dist."
  mkdir -p dist
  local output
  for output in dist/app.jar dist/startup.json dist/README.md; do
    [[ ! -L "$output" && ! -d "$output" ]] || fail "Unsafe build output."
  done
  project_package dist build
  cp -- startup.json dist/startup.json
}

project_verify() {
  bash tests/ops/jar-reuse.sh
  bash tests/runtime-contract.sh
  check_toolchain
  bash tests/clean-contract.sh
  "${MAVEN[@]}" verify
}

project_clean() { clean_outputs dist target; }

project_prepare() {
  validate_runtime
  check_java
  if [[ ! -f pom.xml ]]; then
    JAR=app.jar
  elif [[ "$ENVIRONMENT" != production ]]; then
    compile_jar reuse
    # A running JVM can still read its old inode while a restart is being prepared.
    cp --remove-destination -- "$JAR" "${JAR%/*}/run.jar"
    JAR="${JAR%/*}/run.jar"
  fi
  [[ -s "$JAR" && -r "$JAR" ]] || fail "Missing JAR. Run bash service.sh install production."
  local listener
  listener="$(java -jar "$ROOT/$JAR" --listener)" || fail "Invalid configuration."
  read -r SERVICE_HOST SERVICE_PORT <<< "$listener"
  HEALTH_PATH=/health
  COMMAND=(java -jar "$ROOT/$JAR")
}
