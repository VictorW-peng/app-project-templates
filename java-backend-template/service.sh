#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"
source scripts/linux/service.sh
source scripts/linux/project.sh

usage() {
  cat <<'EOF'
Usage: bash service.sh COMMAND [ENVIRONMENT] [--json for short actions]
  setup | update [local]  (standalone source checkout, Python 3.13)
  install [production]
  run | start | restart [local|test|production]
  status | logs | stop
  prepare | admin-init | check | db-inspect | db-prepare | db-migrate | db-validate [local|test|production]
  build [local|test|production]
  verify | clean
EOF
}
# The only values forwarded from the child are known state markers. Discard all build/tool output.
machine_result() {
  local action="${1:-}" environment="${2-${APP_ENV-local}}" rc=0 status=ok code=ok next='' database=unknown admin=unknown verified='' output
  [[ "$action" =~ ^(check|prepare|admin-init|db-inspect|db-prepare|db-migrate|db-validate)$ ]] || { action=check; rc=2; }
  [[ "$environment" =~ ^(local|test|production)$ ]] || { environment=local; rc=2; }
  if (( $# > 2 || rc == 2 )) || [[ "${APP_ENV-$environment}" != "$environment" ]]; then
    rc=2; status=failed; code=invalid_arguments
  elif ! output=$(STARTUP_MACHINE_RESULT=1 bash service.sh "$action" "$environment" </dev/null 2>/dev/null); then
    rc=1; status=blocked; code=action_blocked; next=check
  else
    case "$action:${output##*$'\n'}" in
      check:*) verified='"configuration","installation"'; next=prepare ;;
      db-inspect:'startup-v1 registered') database=registered; verified='"target"'; next=db-prepare ;;
      db-inspect:'startup-v1 unregistered') database=unregistered; verified='"target"'; next=db-prepare; status=pending; code=target_unregistered ;;
      db-migrate:*) database=validated; verified='"database"'; next=db-validate ;;
      *:'startup-v1 external-pending') database=external; admin=pending; verified='"target"'; next=admin-init; status=pending; code=admin_pending ;;
      *:'startup-v1 external') database=external; admin=ready; verified='"admin"'; next=start ;;
      prepare:'startup-v1 oracle') database=external; admin=not_applicable; next=start ;;
      prepare:*|admin-init:*|*:'startup-v1 ready') database=validated; admin=ready; verified='"database","admin"'; next=start ;;
      *:'startup-v1 pending') database=validated; admin=pending; verified='"database"'; next=admin-init; status=pending; code=admin_pending ;;
      *) rc=2; status=failed; code=protocol_error ;;
    esac
  fi
  printf '{"protocol":1,"service":"java-backend","environment":"%s","phase":"%s","status":"%s","code":"%s","missing":[],"next":"%s","databaseState":"%s","adminState":"%s","verified":[%s]}\n' \
    "$environment" "$action" "$status" "$code" "$next" "$database" "$admin" "$verified"
  exit "$rc"
}
if [[ "${!#}" == --json ]]; then machine_result "${@:1:$#-1}"; fi
invalid() { usage >&2; exit 2; }
ACTION="${1:-help}"
if (($#)); then shift; fi
ENVIRONMENT=${APP_ENV-local}
BUILD_ENV_EXPLICIT=0
case "$ACTION" in
  help|-h|--help) usage; exit 0 ;;
  setup|update)
    (( $# <= 1 )) || invalid
    [[ "${1-local}" == local && "$ENVIRONMENT" == local && ! -v APP_ENV_FILE ]] || invalid ;;
  run|start|restart|build|check|prepare|admin-init|db-inspect|db-prepare|db-migrate|db-validate)
    (( $# <= 1 )) || invalid
    if [[ "$ACTION" == build ]]; then
      ENVIRONMENT=${APP_ENV-production}
      if (($#)); then BUILD_ENV_EXPLICIT=1; fi
    fi
    if (($#)); then ENVIRONMENT="$1"; fi
    [[ "$ENVIRONMENT" =~ ^(local|test|production)$ && "${APP_ENV-$ENVIRONMENT}" == "$ENVIRONMENT" ]] || invalid
    export APP_ENV="$ENVIRONMENT"
    ;;
  install)
    if [[ "${1:-}" == production ]]; then ENVIRONMENT=production; shift; fi
    (( $# == 0 )) || invalid ;;
  status|logs|stop|verify|clean) (( $# == 0 )) || invalid ;;
  *) invalid ;;
esac

# Installation re-enters this controller. Never hold its lock across the wizard.
local_setup() {
  [[ ! -v FIRST_ADMIN_FILE && ! -v FIRST_ADMIN_PASSWORD && ! -v DATABASE_MIGRATION_CREDENTIAL_FILE ]] ||
    fail 'Unset one-time credentials before local setup.'
  [[ -f scripts/setup_local.py ]] || fail 'Standalone local setup script is unavailable in this directory.'
  local interpreter=python3.13
  command -v "$interpreter" >/dev/null || interpreter=python3
  "$interpreter" -I -B -X utf8 scripts/setup_local.py "$1"
}

if [[ "$ACTION" == setup || "$ACTION" == update ]]; then
  local_setup "$ACTION"
  exit 0
fi
if [[ ( "$ACTION" == start || "$ACTION" == run ) && "$ENVIRONMENT" == local &&
      ! -v APP_ENV_FILE && -f scripts/setup_local.py && ( -e .git || -e ../.git ) &&
      ! -e project-manifest.json && ! -e ../project-manifest.json && ! -e ../../project-manifest.json ]]; then
  local_setup launch
fi

if [[ "$ACTION" == logs ]]; then
  [[ ! -L "$RUNTIME" && ! -L "$CONTROL_LOG_FILE" && -f "$CONTROL_LOG_FILE" ]] || fail 'No regular service log.'
  exec tail -n 100 -f -- "$CONTROL_LOG_FILE"
fi
if [[ "$ACTION" == prepare || "$ACTION" == admin-init || "$ACTION" == db-inspect || "$ACTION" == db-prepare || "$ACTION" == db-migrate || "$ACTION" == db-validate ]]; then
  [[ "$APP_ENV" == "$ENVIRONMENT" ]] || fail "Conflicting APP_ENV."
  if [[ ! -f pom.xml ]]; then JAR=app.jar; fi
  check_java
  if [[ "$ACTION" == prepare && -f pom.xml && "$ENVIRONMENT" != production ]]; then
    lock_runtime
    compile_jar reuse
  fi
  exec java -jar "$JAR" "--startup-action=$ACTION"
fi
if [[ "$ACTION" == check ]]; then
  if [[ -f pom.xml ]]; then
    check_toolchain
    [[ -f "$RUNTIME/maven-inputs" && "$(maven_inputs)" == "$(<"$RUNTIME/maven-inputs")" ]] || fail 'Run bash service.sh install first.'
  else check_java; JAR=app.jar; fi
  validate_runtime
  echo 'Configuration and toolchain checked. Database and external resources not contacted.'
  exit 0
fi
lock_runtime
if [[ "$ACTION" =~ ^(status|start|restart|run)$ && -e "$PID_FILE" ]]; then
  record
  if [[ ! -d "/proc/$leader" ]] && ! kill -0 -- "-$leader" 2>/dev/null; then stop_managed; fi
fi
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
