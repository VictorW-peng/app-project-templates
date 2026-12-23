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
# This validator is offline. No Spring context, network client or scheduler is started.
base=(DATABASE_URL=jdbc:postgresql://invalid.invalid:5432/test DATABASE_USERNAME=fixture
      DATABASE_PASSWORD=fixture TOKEN_SECRET=fixture CACHE_TYPE=database
      PYTHON_SERVICE_ENABLED=false APP_UPLOAD_DIR="$PWD")
check "${base[@]}"
check "${base[@]}" CACHE_TYPE=redis REDIS_HOST=invalid.invalid REDIS_PASSWORD=fixture
reject
reject "${base[@]}" APP_ENV=local
reject "${base[@]}" SPRING_PROFILES_ACTIVE=test
reject "${base[@]}" SERVER_PORT=65536
reject "${base[@]}" DATABASE_PASSWORD=REPLACE_WITH_DATABASE_PASSWORD
reject "${base[@]}" CACHE_TYPE=redis
reject "${base[@]}" ORACLE_ENABLED=true
reject "${base[@]}" PYTHON_SERVICE_ENABLED=true
reject "${base[@]}" APP_UPLOAD_DIR="$PWD/pom.xml"
echo 'Java backend production configuration checks passed.'
