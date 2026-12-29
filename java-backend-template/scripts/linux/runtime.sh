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

# Source-tree check runs before packaging. Only import the reviewed keys used below.
read_backend_inputs() {
  local path="${APP_ENV_FILE-.env.$ENVIRONMENT}" line key value quote
  local -A seen=()
  if [[ -v APP_ENV_FILE || ( "$ENVIRONMENT" != production && ( -e "$path" || -L "$path" ) ) ]]; then
    [[ -f "$path" && -r "$path" && ! -L "$path" ]] || fail 'Invalid APP_ENV_FILE.'
    if IFS= read -r -d '' line < "$path"; then fail 'Invalid environment encoding.'; fi
    while IFS= read -r line || [[ -n "$line" ]]; do
      line="${line%$'\r'}"
      [[ "$line" != *$'\r'* ]] || fail 'Invalid carriage return.'
      [[ "$line" =~ ^[[:blank:]]*(#|$) ]] && continue
      [[ "$line" =~ ^[[:blank:]]*([A-Z][A-Z0-9_]*)[[:blank:]]*=(.*)$ ]] || fail 'Invalid configuration assignment.'
      key="${BASH_REMATCH[1]}"; value="${BASH_REMATCH[2]}"
      [[ ! -v "seen[$key]" ]] || fail 'Duplicate key.'
      seen[$key]=1
      value="${value#"${value%%[![:blank:]]*}"}"; value="${value%"${value##*[![:blank:]]}"}"
      quote="${value:0:1}"
      if [[ "$quote" == '"' || "$quote" == "'" ]]; then
        [[ "${#value}" -ge 2 && "${value: -1}" == "$quote" ]] || fail 'Unmatched quote.'
        value="${value:1:-1}"
      fi
      case "$key" in
        APP_ENV|APP_ENV_FILE|FIRST_ADMIN_*|DATABASE_URL|DATABASE_MIGRATION_CREDENTIAL_FILE) fail 'Reserved input.' ;;
        SERVER_HOST|SERVER_PORT|PROJECT_ID|AUTH_WEB_ORIGINS|AUTH_LOGIN_MODE|DATABASE_*|CACHE_TYPE|TOKEN_SECRET|REDIS_*|AGENT_BRIDGE_*|ORACLE_*|XJ_*|PYTHON_SERVICE_*|APP_UPLOAD_DIR|LOG_FILE)
          if [[ ! -v "$key" ]]; then printf -v "$key" '%s' "$value"; fi ;;
      esac
    done < "$path"
  fi
  PROJECT_ID="${PROJECT_ID-java-backend-template}"
  DATABASE_TARGET_FILE="${DATABASE_TARGET_FILE-.startup/targets/$ENVIRONMENT.json}"
  if [[ "$ENVIRONMENT" == local ]]; then
    CACHE_TYPE="${CACHE_TYPE-database}"
    DATABASE_NAME="${DATABASE_NAME-java_backend_template_local}"
  fi
  if [[ "$ENVIRONMENT" == local ]]; then
    DATABASE_HOST="${DATABASE_HOST-127.0.0.1}"
    AUTH_WEB_ORIGINS="${AUTH_WEB_ORIGINS-http://127.0.0.1:15010,http://localhost:15010}"
  elif [[ "$ENVIRONMENT" == test ]]; then
    DATABASE_NAME="${DATABASE_NAME-java_backend_template_test}"
  else
    DATABASE_NAME="${DATABASE_NAME-java_backend_template_prod}"
  fi
  REDIS_HOST="${REDIS_HOST-127.0.0.1}"
  REDIS_PORT="${REDIS_PORT-6379}"
  XJ_FIRST_VISIT="${XJ_FIRST_VISIT-pending}"
}

validate_runtime() {
  read_backend_inputs
  [[ "${APP_ENV-}" == "$ENVIRONMENT" && "${SPRING_PROFILES_ACTIVE-$ENVIRONMENT}" == "$ENVIRONMENT" &&
     -z "${SPRING_PROFILES_INCLUDE:-}" ]] || fail "Conflicting APP_ENV or Spring environment."
  local bind=127.0.0.1
  if [[ "$ENVIRONMENT" != local ]]; then bind=0.0.0.0; fi
  export SERVER_PORT="${SERVER_PORT-15011}" SERVER_HOST="${SERVER_HOST-$bind}"
  [[ "$SERVER_PORT" =~ ^[1-9][0-9]{0,4}$ && "$SERVER_PORT" -le 65535 ]] || fail "Invalid SERVER_PORT."
  if [[ ${1-} == development ]]; then
    [[ "$ENVIRONMENT" == local && "$SERVER_HOST" == 0.0.0.0 ]] || fail "Invalid development container environment."
  else
    [[ "$SERVER_HOST" == 127.0.0.1 || ( "$ENVIRONMENT" != local && "$SERVER_HOST" == 0.0.0.0 ) ]] \
      || fail "Invalid SERVER_HOST."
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
  required_value DATABASE_HOST
  required_value DATABASE_NAME
  [[ "${DATABASE_TYPE-postgresql}" == postgresql && "$DATABASE_HOST" =~ ^[a-zA-Z0-9._:-]+$ &&
    "$DATABASE_NAME" =~ ^[a-zA-Z0-9_-]+$ && "${DATABASE_PORT-5432}" =~ ^[1-9][0-9]{0,4}$ &&
    "${DATABASE_PORT-5432}" -le 65535 ]] || fail 'Invalid PostgreSQL connection.'
  case "${DATABASE_SSL_MODE-prefer}" in
    prefer|require|disable) ;;
    verify-full|verify-ca) [[ -f "${DATABASE_SSL_ROOT_CERT-}" && -r "$DATABASE_SSL_ROOT_CERT" ]] || fail 'Supply DATABASE_SSL_ROOT_CERT.' ;;
    *) fail 'Invalid DATABASE_SSL_MODE.' ;;
  esac
  required_value DATABASE_USERNAME
  required_value DATABASE_PASSWORD
  required_value TOKEN_SECRET
  required_value AUTH_WEB_ORIGINS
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
