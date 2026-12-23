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
    read_config .env.production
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
check SERVICE_HOST=0.0.0.0 SERVICE_PORT=15013
reject SERVICE_ENV=local
reject SERVICE_PORT=65536
reject SERVER_PORT=8081
reject SPRING_PROFILES_ACTIVE=local
reject SERVICE_LOG_LEVEL=invalid
echo 'Java service production configuration checks passed.'
