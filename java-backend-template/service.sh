#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"
source scripts/linux/service.sh
source scripts/linux/project.sh

usage() {
  cat <<'EOF'
Usage: bash service.sh COMMAND
  install [production]
  run | start | restart [local|test|production]
  status | logs | stop
  prepare | admin-init | check | db-inspect | db-prepare | db-migrate | db-validate [local|test|production]
  build [local|test|production]
  verify | clean
EOF
}
invalid() { usage >&2; exit 2; }
ACTION="${1:-help}"
if (($#)); then shift; fi
ENVIRONMENT=local
BUILD_ENV_EXPLICIT=0
case "$ACTION" in
  help|-h|--help) usage; exit 0 ;;
  run|start|restart|build|check|prepare|admin-init|db-inspect|db-prepare|db-handoff|db-migrate|db-validate)
    (( $# <= 1 )) || invalid
    if [[ "$ACTION" == build ]]; then
      ENVIRONMENT=production
      if (($#)); then BUILD_ENV_EXPLICIT=1; fi
    fi
    if (($#)); then ENVIRONMENT="$1"; fi
    [[ "$ENVIRONMENT" =~ ^(local|test|production)$ ]] || invalid
    ;;
  install)
    if [[ "${1:-}" == production ]]; then ENVIRONMENT=production; shift; fi
    (( $# == 0 )) || invalid ;;
  status|logs|stop|verify|clean) (( $# == 0 )) || invalid ;;
  *) invalid ;;
esac

if [[ "$ACTION" == logs ]]; then
  [[ ! -L "$RUNTIME" && ! -L "$CONTROL_LOG_FILE" && -f "$CONTROL_LOG_FILE" ]] || fail 'No regular service log.'
  exec tail -n 100 -f -- "$CONTROL_LOG_FILE"
fi
# Production auto runs in the foreground under the deployment supervisor.
# Read the pointer here and only export it to the short job.
if [[ "$ACTION" == run && "$ENVIRONMENT" == production && -v DATABASE_MIGRATION_CREDENTIAL_FILE ]]; then
  secret="$DATABASE_MIGRATION_CREDENTIAL_FILE"
  unset DATABASE_MIGRATION_CREDENTIAL_FILE FIRST_ADMIN_FILE
  load_env "$ROOT/.env.production"
  [[ "${DATABASE_MIGRATION_MODE-validate}" == auto ]] || fail 'Credentials are only accepted by a migration job.'
  [[ "$EUID" == 0 && -f "$secret" && ! -L "$secret" && "$secret" == /* ]] || fail 'Require a protected absolute credential file and privileged launcher.'
  : "${SERVICE_MIGRATION_USER:?Set the short job OS user}" "${SERVICE_RUNTIME_USER:?Set the service OS user}"
  [[ "$(id -u "$SERVICE_MIGRATION_USER")" != 0 && "$(id -u "$SERVICE_RUNTIME_USER")" != 0 ]] || fail 'Require non-root users.'
  runuser -u "$SERVICE_MIGRATION_USER" -- test -r "$secret" || fail 'Job cannot read credential file.'
  runuser -u "$SERVICE_RUNTIME_USER" -- test ! -r "$secret" || fail 'Runtime can read credential file.'
  {
    if DATABASE_MIGRATION_CREDENTIAL_FILE="$secret" runuser --preserve-environment -u "$SERVICE_MIGRATION_USER" -- bash service.sh db-handoff production; then
      printf 'done\n'
    else
      printf 'failed\n'
      exit 1
    fi
  } | runuser --preserve-environment -u "$SERVICE_RUNTIME_USER" -- bash service.sh run production
  exit $?
fi
if [[ "$ACTION" == db-handoff && "$ENVIRONMENT" != production ]]; then invalid; fi
if [[ "$ACTION" == db-handoff || "$ACTION" == prepare || "$ACTION" == admin-init || "$ACTION" == db-inspect || "$ACTION" == db-prepare || "$ACTION" == db-migrate || "$ACTION" == db-validate ]]; then
  load_env "$ROOT/.env.$ENVIRONMENT"
  [[ "$APP_ENV" == "$ENVIRONMENT" ]] || fail "Conflicting APP_ENV."
  if [[ ! -f pom.xml ]]; then JAR=app.jar; fi
  check_java
  if [[ "$ACTION" == prepare && -f pom.xml && "$ENVIRONMENT" != production ]]; then compile_jar; fi
  exec java -jar "$JAR" "--startup-action=$ACTION"
fi
if [[ "$ACTION" == check ]]; then
  load_env "$ROOT/.env.$ENVIRONMENT"
  validate_runtime
  if [[ -f pom.xml ]]; then
    check_toolchain
    [[ -f "$RUNTIME/maven-inputs" && "$(maven_inputs)" == "$(<"$RUNTIME/maven-inputs")" ]] || fail 'Run bash service.sh install first.'
  else check_java; fi
  if [[ "$ENVIRONMENT" == production ]]; then
    [[ -f pom.xml || -s app.jar ]] || fail 'Missing app.jar.'
  fi
  echo 'Configuration and toolchain checked. Database and external resources not contacted.'
  exit 0
fi
lock_runtime
case "$ACTION" in
  stop) stop_managed ;;
  status)
    if [[ ! -e "$PID_FILE" ]]; then echo 'Service is stopped.'; exit 0; fi
    record
    owned || fail 'Stale or foreign service record.'
    ready || fail 'Running but not ready.' ;;
  run)
    require_stopped
    prepare_launch
    if port_in_use; then fail 'Configured port is occupied.'; fi
    exec "${COMMAND[@]}" ;;
  start|restart) prepare_launch; start_managed ;;
  install) require_stopped; project_install "$@" ;;
  build) require_stopped; project_build ;;
  clean) require_stopped; project_clean ;;
  verify)
    require_stopped
    while IFS= read -r -d '' file; do bash -n "$file"; done < <(find service.sh scripts deploy tests -type f -name '*.sh' -print0)
    bash tests/ops/service-contract.sh
    project_verify ;;
esac
