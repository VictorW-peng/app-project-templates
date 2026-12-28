#!/usr/bin/env bash
source "$ROOT/scripts/linux/toolchain.sh"
source "$ROOT/scripts/linux/runtime.sh"
JAR=app-server/target/java-backend-template.jar

project_install() {
  if [[ ! -f pom.xml ]]; then
    check_java
    [[ -s app.jar && -r app.jar ]] || fail "Missing app.jar."
    return
  fi
  resolve_dependencies
  if [[ "$ENVIRONMENT" == production ]]; then compile_jar; fi
}

project_build() { compile_jar; }

project_package() {
  resolve_dependencies
  compile_jar
  python3 scripts/review_startup.py "$1/dba-review" --jar "$JAR"
  cp -- "$JAR" "$1/app.jar"
  cp -- docs/operations/runtime.md "$1/README.md"
}

project_verify() {
  bash tests/runtime-contract.sh
  check_toolchain
  local path
  for path in app-system/src/main/resources/mapper app-core/src/main/resources/cache app-business/src/main/resources/mapper; do
    if grep -rEi --include='*.xml' 'sysdate[[:space:]]*\(|ifnull[[:space:]]*\(|find_in_set[[:space:]]*\(|date_format[[:space:]]*\(|insert[[:space:]]+ignore|`[^`]+`' "$path"; then
      fail "MySQL-specific SQL remains in a PostgreSQL/Oracle mapper."
    else
      [[ $? == 1 ]] || fail "Cannot inspect mapper resources."
    fi
  done
  "${MAVEN[@]}" verify
}

project_clean() { clean_outputs app-{server,common,core,system,business}/target; }

project_prepare() {
  load_env "$ROOT/.env.$ENVIRONMENT"
  validate_runtime
  unset FIRST_ADMIN_FILE DATABASE_MIGRATION_CREDENTIAL_FILE
  check_java
  if [[ ! -f pom.xml ]]; then
    JAR=app.jar
  elif [[ "$ENVIRONMENT" != production ]]; then
    compile_jar
    # A running JVM can still read its old inode while a restart is being prepared.
    cp --remove-destination -- "$JAR" "${JAR%/*}/run.jar"
    JAR="${JAR%/*}/run.jar"
  fi
  [[ -s "$JAR" && -r "$JAR" ]] || fail "Missing JAR. Run bash service.sh install production."
  SERVICE_HOST="$SERVER_ADDRESS"
  SERVICE_PORT="$SERVER_PORT"
  HEALTH_PATH=/api/actuator/health/readiness
  COMMAND=(java -jar "$ROOT/$JAR" "--spring.profiles.active=$ENVIRONMENT")
}
