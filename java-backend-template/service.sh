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
  run|start|restart|build|check|prepare|admin-init|db-inspect|db-prepare|db-migrate|db-validate)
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
if [[ "$ACTION" == prepare || "$ACTION" == admin-init || "$ACTION" == db-inspect || "$ACTION" == db-prepare || "$ACTION" == db-migrate || "$ACTION" == db-validate ]]; then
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
