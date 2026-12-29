#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Validate the public production defaults in a clean shell. Never read local overrides.
check() {
  env -i PATH="$PATH" "$@" bash -euo pipefail -c '
    ROOT=$PWD
    ENVIRONMENT=production
    source scripts/linux/service.sh
    source scripts/linux/runtime.sh
    validate_runtime
  '
}
reject() {
  if check "$@" >/dev/null 2>&1; then
    echo 'Invalid configuration accepted.' >&2
    exit 1
  fi
}
check
check APP_ENV=production
reject APP_ENV=local
reject SPRING_PROFILES_ACTIVE=local
reject SERVICE_LOG_LEVEL=invalid
echo 'Java service production configuration checks passed.'
