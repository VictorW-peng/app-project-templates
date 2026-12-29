#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"
source scripts/linux/service.sh
source scripts/linux/project.sh

usage() {
  cat <<'EOF'
Usage: bash service.sh COMMAND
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
