#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"
source scripts/linux/service.sh
source scripts/linux/project.sh

usage() {
  cat <<'EOF'
Usage: bash service.sh COMMAND
  setup | update [local]  (standalone source checkout, Python 3.13)
  install [production] [http|cli]
  run | start | restart [local|test|production]
  status | logs | stop
  check production
  build [local|test|production]
  verify | clean
  cli [local|test|production] [check-config]
EOF
}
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
  run|start|restart|build|check)
    (( $# <= 1 )) || invalid
    if [[ "$ACTION" == build ]]; then
      ENVIRONMENT=${APP_ENV-production}
      if (($#)); then BUILD_ENV_EXPLICIT=1; fi
    fi
    if (($#)); then ENVIRONMENT="$1"; fi
    [[ "$ENVIRONMENT" =~ ^(local|test|production)$ ]] || invalid
    [[ "$ACTION" != check || "$ENVIRONMENT" == production ]] || invalid ;;
  install)
    if [[ "${1:-}" == production ]]; then ENVIRONMENT=production; shift; fi
    (( $# == 0 )) || [[ $# == 1 && "$1" =~ ^(http|cli)$ ]] || invalid ;;
  status|logs|stop|verify|clean) (( $# == 0 )) || invalid ;;
  cli)
    if [[ "${1:-}" =~ ^(local|test|production)$ ]]; then ENVIRONMENT="$1"; shift; fi
    (( $# == 0 )) || [[ $# == 1 && "$1" == check-config ]] || invalid ;;
  *) invalid ;;
esac

case "$ACTION" in
  run|start|restart|check|build|cli)
    [[ "$ENVIRONMENT" =~ ^(local|test|production)$ && "${APP_ENV-$ENVIRONMENT}" == "$ENVIRONMENT" ]] || invalid
    export APP_ENV="$ENVIRONMENT" ;;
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
  check) project_prepare; echo 'Production checks passed.' ;;
  cli) project_cli "$@" ;;
  install) require_stopped; project_install "$@" ;;
  build) require_stopped; project_build ;;
  clean) require_stopped; project_clean ;;
  verify)
    require_stopped
    while IFS= read -r -d '' file; do bash -n "$file"; done < <(find service.sh scripts deploy tests -type f -name '*.sh' -print0)
    bash tests/ops/service-contract.sh
    project_verify ;;
esac
