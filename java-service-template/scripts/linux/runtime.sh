#!/usr/bin/env bash
# Also used by the minimal image. No dotenv processing or build steps here.
validate_runtime() {
  [[ "${APP_ENV-$ENVIRONMENT}" == "$ENVIRONMENT" &&
     "${SPRING_PROFILES_ACTIVE-$ENVIRONMENT}" == "$ENVIRONMENT" &&
     -z "${SPRING_PROFILES_INCLUDE:-}" ]] || fail "Conflicting Spring environment."
  case "${SERVICE_LOG_LEVEL-info}" in
    info|INFO|warn|WARN|error|ERROR|debug|DEBUG|trace|TRACE|off|OFF) ;;
    *) fail "Invalid SERVICE_LOG_LEVEL." ;;
  esac
}
