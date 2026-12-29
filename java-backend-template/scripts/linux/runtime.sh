#!/usr/bin/env bash
# Source, native package and image all consult the exact JAR that will start.
validate_runtime() {
  [[ "${APP_ENV-}" == "$ENVIRONMENT" ]] || fail "Conflicting APP_ENV."
  local jar="${JAR-./app.jar}" listener
  [[ -s "$jar" && -r "$jar" ]] || fail "Missing application JAR. Build or install first."
  listener="$(java -jar "$jar" --listener)" || fail "Invalid configuration."
  listener="${listener%$'\r'}"
  [[ "$listener" =~ ^([a-zA-Z0-9_.:-]+)\ ([1-9][0-9]{0,4})$ ]] || fail "Invalid listener."
  SERVICE_HOST="${BASH_REMATCH[1]}"
  SERVICE_PORT="${BASH_REMATCH[2]}"
  if [[ ${1-} == development ]]; then
    [[ "$ENVIRONMENT" == local && "$SERVICE_HOST" == 0.0.0.0 ]] || fail "Invalid development container environment."
  fi
}
