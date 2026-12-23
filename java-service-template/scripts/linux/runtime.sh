#!/usr/bin/env bash
# Also used by the minimal image. No dotenv processing or build steps here.
validate_runtime() {
  [[ "${SERVICE_ENV-$ENVIRONMENT}" == "$ENVIRONMENT" &&
     "${SPRING_PROFILES_ACTIVE-$ENVIRONMENT}" == "$ENVIRONMENT" &&
     -z "${SPRING_PROFILES_INCLUDE:-}" ]] || fail "Conflicting Spring environment."
  export SERVICE_ENV="$ENVIRONMENT"
  export SERVICE_HOST="${SERVICE_HOST-127.0.0.1}" SERVICE_PORT="${SERVICE_PORT-15013}"
  [[ "$SERVICE_HOST" == 127.0.0.1 || ( "$ENVIRONMENT" == production && "$SERVICE_HOST" == 0.0.0.0 ) ]] \
    || fail "Use loopback for development or 0.0.0.0 for production."
  [[ "$SERVICE_PORT" =~ ^[1-9][0-9]{0,4}$ && "$SERVICE_PORT" -le 65535 ]] || fail "Invalid SERVICE_PORT."
  [[ "${SERVER_PORT-$SERVICE_PORT}" == "$SERVICE_PORT" && "${SERVER_ADDRESS-$SERVICE_HOST}" == "$SERVICE_HOST" ]] \
    || fail "Conflicting Spring listener."
  case "${SERVICE_LOG_LEVEL-info}" in
    info|INFO|warn|WARN|error|ERROR|debug|DEBUG|trace|TRACE|off|OFF) ;;
    *) fail "Invalid SERVICE_LOG_LEVEL." ;;
  esac
}
