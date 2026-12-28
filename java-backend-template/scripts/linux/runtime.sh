#!/usr/bin/env bash
# Also used by the runtime image. Check only configuration and filesystem access.
required_value() {
  local value="${!1-}"
  [[ -n "${value//[[:space:]]/}" && "$value" != *REPLACE_WITH_* &&
     "$value" != *placeholder* && "$value" != local-development-only-* ]] || fail "Supply $1 at runtime."
}

writable_directory() {
  local path="$1"
  [[ -n "$path" ]] || fail "Directory not configured."
  while [[ ! -e "$path" ]]; do path="$(dirname -- "$path")"; done
  [[ -d "$path" && -w "$path" && -x "$path" ]] || fail "Runtime directory is not writable."
}

validate_runtime() {
  [[ "${APP_ENV-}" == "$ENVIRONMENT" && "${SPRING_PROFILES_ACTIVE-$ENVIRONMENT}" == "$ENVIRONMENT" &&
     -z "${SPRING_PROFILES_INCLUDE:-}" ]] || fail "Conflicting APP_ENV or Spring environment."
  export SERVER_PORT="${SERVER_PORT-15011}" SERVER_ADDRESS="${SERVER_ADDRESS-127.0.0.1}"
  [[ "$SERVER_PORT" =~ ^[1-9][0-9]{0,4}$ && "$SERVER_PORT" -le 65535 ]] || fail "Invalid SERVER_PORT."
  if [[ ${1-} == development ]]; then
    [[ "$ENVIRONMENT" == local && "$SERVER_ADDRESS" == 0.0.0.0 ]] || fail "Invalid development container environment."
  else
    [[ "$SERVER_ADDRESS" == 127.0.0.1 || ( "$ENVIRONMENT" == production && "$SERVER_ADDRESS" == 0.0.0.0 ) ]] \
      || fail "Invalid SERVER_ADDRESS."
  fi
  required_value PROJECT_ID
  required_value DATABASE_TARGET_FILE
  [[ "$PROJECT_ID" =~ ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ ]] || fail "Invalid PROJECT_ID."
  case "${DATABASE_MIGRATION_MODE-validate}" in
    auto|validate|disabled) ;;
    *) fail "Invalid DATABASE_MIGRATION_MODE." ;;
  esac
  case "${AGENT_BRIDGE_ENABLED-false}" in
    true) required_value AGENT_BRIDGE_APP_ID; required_value AGENT_BRIDGE_TOKEN ;;
    false) ;;
    *) fail "Invalid AGENT_BRIDGE_ENABLED." ;;
  esac
  case "${XJ_ENTRY_ENABLED-false}" in
    true)
      [[ "${AUTH_LOGIN_MODE-}" == xinjing ]] || fail "Invalid AUTH_LOGIN_MODE."
      required_value XJ_PUBLIC_KEY_FILE
      required_value XJ_KID
      required_value XJ_AUDIENCE
      required_value XJ_RESOURCE_CODE
      [[ -f "$XJ_PUBLIC_KEY_FILE" && -r "$XJ_PUBLIC_KEY_FILE" ]] || fail "Invalid XJ_PUBLIC_KEY_FILE."
      [[ "${XJ_FIRST_VISIT-}" =~ ^(pending|prelinked|base_role)$ ]] || fail "Invalid XJ_FIRST_VISIT."
      if [[ "${XJ_FIRST_VISIT-}" == base_role ]]; then required_value XJ_BASE_ROLE_KEY; fi ;;
    false) ;;
    *) fail "Invalid XJ_ENTRY_ENABLED." ;;
  esac
  required_value DATABASE_URL
  [[ "$DATABASE_URL" == jdbc:postgresql://* ]] || fail "A PostgreSQL JDBC URL is required."
  required_value DATABASE_USERNAME
  required_value DATABASE_PASSWORD
  required_value TOKEN_SECRET
  case "${CACHE_TYPE-redis}" in
    redis)
      required_value REDIS_HOST
      required_value REDIS_PASSWORD
      [[ "${REDIS_PORT-}" =~ ^[1-9][0-9]{0,4}$ && "$REDIS_PORT" -le 65535 ]] || fail "Invalid REDIS_PORT."
      ;;
    database) ;;
    *) fail "Invalid CACHE_TYPE." ;;
  esac
  case "${ORACLE_ENABLED-false}" in
    true) required_value ORACLE_DATABASE_URL; required_value ORACLE_DATABASE_USERNAME; required_value ORACLE_DATABASE_PASSWORD ;;
    false) ;;
    *) fail "Invalid ORACLE_ENABLED." ;;
  esac
  case "${PYTHON_SERVICE_ENABLED-false}" in
    true) required_value PYTHON_SERVICE_BASE_URL; required_value PYTHON_SERVICE_INTERNAL_TOKEN ;;
    false) ;;
    *) fail "Invalid PYTHON_SERVICE_ENABLED." ;;
  esac
  export APP_UPLOAD_DIR="${APP_UPLOAD_DIR-./.runtime/uploads}"
  writable_directory "$APP_UPLOAD_DIR"
  if [[ "$ENVIRONMENT" == production ]]; then
    [[ "$APP_UPLOAD_DIR" == /* && -d "$APP_UPLOAD_DIR" ]] || fail "Provide an existing absolute APP_UPLOAD_DIR."
  fi
  if [[ -n "${LOG_FILE-}" ]]; then
    writable_directory "$(dirname -- "$LOG_FILE")"
    [[ ! -e "$LOG_FILE" || ( -f "$LOG_FILE" && -w "$LOG_FILE" ) ]] || fail "Log file is not writable."
  fi
}
