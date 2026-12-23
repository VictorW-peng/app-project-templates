#!/usr/bin/env bash
# Load canonical defaults and an optional ignored machine override, without
# replacing variables already supplied by the calling process.
load_backend_env() {
  local env_file="$1" environment="$2" key
  declare -A incoming=()
  while IFS= read -r key; do incoming["${key}"]="${!key}"; done < <(compgen -e)
  set -a
  # shellcheck disable=SC1090
  source "${env_file}"
  if [[ -f "${env_file}.local" ]]; then
    # shellcheck disable=SC1090
    source "${env_file}.local"
  fi
  set +a
  for key in "${!incoming[@]}"; do export "${key}=${incoming[${key}]}"; done
  export APP_ENV="${environment}"
}
