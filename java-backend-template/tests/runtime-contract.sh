#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Validate the public production defaults in a clean shell. Never read local overrides.
check() {
  env -i PATH="$PATH" "$@" bash -euo pipefail -c '
    ROOT=$PWD
    ENVIRONMENT=production
    JAR=app-server/target/java-backend-template.jar
    source scripts/linux/service.sh
    source scripts/linux/runtime.sh
    export APP_ENV="${APP_ENV-production}"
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
base=(AUTH_WEB_ORIGINS=https://example.invalid DATABASE_HOST=invalid.invalid DATABASE_NAME=test DATABASE_USERNAME=fixture
      DATABASE_PASSWORD=fixture TOKEN_SECRET=fixture CACHE_TYPE=database
      PYTHON_SERVICE_ENABLED=false APP_UPLOAD_DIR="$PWD")
check "${base[@]}"
check "${base[@]}" SERVER_HOST=192.168.10.25
check "${base[@]}" CACHE_TYPE=redis REDIS_HOST=invalid.invalid REDIS_PASSWORD=fixture
reject
reject "${base[@]}" APP_ENV=local
reject "${base[@]}" SPRING_PROFILES_ACTIVE=test
reject "${base[@]}" SERVER_PORT=65536
reject "${base[@]}" DATABASE_PASSWORD=REPLACE_WITH_DATABASE_PASSWORD
reject "${base[@]}" CACHE_TYPE=redis REDIS_PASSWORD=fixture
reject "${base[@]}" ORACLE_ENABLED=true
reject "${base[@]}" PYTHON_SERVICE_ENABLED=true
reject "${base[@]}" APP_UPLOAD_DIR="$PWD/pom.xml"
echo 'Java backend production configuration checks passed.'

# Use the tracked local defaults plus Compose-style overrides, never a private file.
fixture="$(mktemp -d)"
trap 'rm -rf -- "$fixture"' EXIT
cp scripts/linux/runtime.sh "$fixture/"
cp app-server/target/java-backend-template.jar "$fixture/app.jar"
cp startup.json "$fixture/"
local_check() {
  local mode=$1
  shift
  env -i PATH="$fixture:$PATH" SERVER_HOST=0.0.0.0 "$@" bash -euo pipefail -c '
    ROOT=$PWD
    ENVIRONMENT=local
    source scripts/linux/service.sh
    source scripts/linux/runtime.sh
    export APP_ENV="${APP_ENV-local}"
    cd "$2"
    if [[ $1 == native ]]; then validate_runtime; exit; fi
    bash "$ROOT/deploy/development/container.sh" "$1"
  ' bash "$mode" "$fixture"
}
local_reject() {
  if local_check "$@" >/dev/null 2>&1; then echo "Unexpected local configuration accepted." >&2; exit 1; fi
}
local_check native "${base[@]}" SERVER_HOST=127.0.0.1
local_check native "${base[@]}" SERVER_HOST=192.168.10.25
local_check check "${base[@]}"
local_check check "${base[@]}" CACHE_TYPE=redis REDIS_HOST=invalid.invalid REDIS_PASSWORD=fixture
local_reject check
local_reject check "${base[@]}" CACHE_TYPE=redis REDIS_HOST=invalid.invalid
local_reject check "${base[@]}" APP_ENV=production
local_reject check "${base[@]}" SPRING_PROFILES_ACTIVE=test
local_reject check "${base[@]}" SPRING_PROFILES_INCLUDE=production
local_reject check "${base[@]}" SERVER_HOST=127.0.0.1
local_reject check "${base[@]}" TOKEN_SECRET=REPLACE_WITH_TOKEN_SECRET
grep -Fxq 'FROM base AS development' Dockerfile
[[ "$(grep '^FROM ' Dockerfile | tail -1)" == 'FROM base AS runtime' ]]
grep -Fxq 'COPY deploy/development/container.sh ./container.sh' Dockerfile
grep -Fxq 'COPY scripts/linux/container.sh ./' Dockerfile
tr -d '\r' < .dockerignore | grep -Fxq '!deploy/development/container.sh'
echo 'Java backend development configuration checks passed.'
