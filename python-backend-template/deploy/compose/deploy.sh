#!/usr/bin/env bash
set -euo pipefail
if [[ ${2:-} == --load && $# == 3 && "$3" != /* ]]; then set -- "$1" "$2" "$PWD/$3"; fi
cd "$(dirname -- "$0")"
ROOT="$(pwd -P)"
fail() { echo "$*" >&2; exit 1; }
usage() { fail "Usage: bash deploy.sh prepare (--pull | --load FILE) | check | activate | activate-auto"; }
[[ -r release.env ]] || fail 'Missing release.env'
declare -A release=()
while IFS='=' read -r key value || [[ -n "$key" ]]; do
  case "$key" in
    RELEASE_NAME|RELEASE_VERSION|RELEASE_IMAGE|RELEASE_COMMIT|TEMPLATE_DIR|BASELINE_VERSION|BASELINE_COMMIT) ;;
    *) fail 'Unexpected release field.' ;;
  esac
  [[ -z "${release[$key]:-}" && "$value" =~ ^[a-z0-9][a-z0-9._:/-]*$ ]] || fail 'Invalid release metadata.'
  release[$key]="$value"
  export "$key=$value"
done < release.env
version='^[0-9]+\.[0-9]+\.[0-9]+$'
revision='^[0-9a-f]{40}([0-9a-f]{24})?$'
name='^[a-z][a-z0-9]*(-[a-z0-9]+)*$'
[[ ${#release[@]} == 7 && "$RELEASE_NAME" =~ $name && "$TEMPLATE_DIR" =~ $name &&
   "$RELEASE_VERSION" =~ $version && "$BASELINE_VERSION" =~ $version &&
   "$RELEASE_COMMIT" =~ $revision && "$BASELINE_COMMIT" =~ $revision &&
   "$RELEASE_IMAGE" == */"$RELEASE_NAME:$RELEASE_VERSION" ]] || fail 'Inconsistent release metadata.'

verify_image() {
  local format actual
  format='{{index .Config.Labels "org.opencontainers.image.title"}}'
  format+=' {{index .Config.Labels "org.opencontainers.image.version"}}'
  format+=' {{index .Config.Labels "org.opencontainers.image.revision"}}'
  format+=' {{index .Config.Labels "io.template.directory"}}'
  format+=' {{index .Config.Labels "io.template.version"}}'
  format+=' {{index .Config.Labels "io.template.revision"}}'
  actual="$(docker image inspect --format "$format" "$RELEASE_IMAGE")" || fail 'Run prepare first.'
  [[ "$actual" == "$RELEASE_NAME $RELEASE_VERSION $RELEASE_COMMIT $TEMPLATE_DIR $BASELINE_VERSION $BASELINE_COMMIT" ]] ||
    fail 'Image does not match this business release and template baseline.'
}

compose() {
  docker compose --env-file /dev/null -p "$RELEASE_NAME" -f "$ROOT/compose.yaml" "$@"
}

check_release() {
  verify_image
  if [[ -n "${HOST_PORT:-}" ]]; then
    [[ "$HOST_PORT" =~ ^[1-9][0-9]{0,4}$ && "$HOST_PORT" -le 65535 ]] || fail 'Invalid HOST_PORT.'
  fi
  export APP_ENV_FILE="${APP_ENV_FILE:-$ROOT/../.env.production}"
  [[ "$APP_ENV_FILE" == /* && -f "$APP_ENV_FILE" && -r "$APP_ENV_FILE" ]] ||
    fail 'APP_ENV_FILE must be an absolute, readable production configuration path.'
  if grep -Eq '^[[:space:]]*(export[[:space:]]+)?APP__ENV[[:space:]]*=' "$APP_ENV_FILE" &&
     grep -E '^[[:space:]]*(export[[:space:]]+)?APP__ENV[[:space:]]*=' "$APP_ENV_FILE" | grep -Ev "=[[:space:]]*(['\"]?)production\\1[[:space:]]*$" >/dev/null; then
    fail 'Conflicting environment in production configuration.'
  fi
  if grep -Eq '^[[:space:]]*(export[[:space:]]+)?(FIRST_ADMIN_FILE|DATABASE_MIGRATION_CREDENTIAL_FILE)[[:space:]]*=' "$APP_ENV_FILE"; then
    fail 'Do not put one-time pointers in the runtime configuration.'
  fi
  compose config --quiet || fail 'Invalid production Compose configuration.'
  compose run --rm --no-deps -T --pull never app python scripts/check_config.py production </dev/null >/dev/null 2>&1 ||
    fail 'Preflight failed. Check runtime settings, permissions and dependencies.'
}

case "${1:-}" in
  prepare)
    # Do not retag an existing local release that belongs to a different build.
    if docker image inspect "$RELEASE_IMAGE" >/dev/null 2>&1; then verify_image; fi
    if [[ $# == 2 && "$2" == --pull ]]; then
      docker pull "$RELEASE_IMAGE"
    elif [[ $# == 3 && "$2" == --load && -f "$3" ]]; then
      loaded="$(docker load --input "$3")"
      [[ "$loaded" == "Loaded image: $RELEASE_IMAGE" ]] || fail 'Unexpected archive image.'
    else usage; fi
    verify_image ;;
  activate-auto)
    [[ $# == 1 && "${DATABASE_MIGRATION_MODE-}" == auto ]] || usage
    secret="${DATABASE_MIGRATION_CREDENTIAL_FILE:?Supply the migration credential path}"
    unset DATABASE_MIGRATION_CREDENTIAL_FILE FIRST_ADMIN_FILE
    [[ "$secret" == /* && -f "$secret" && ! -L "$secret" && "$secret" != *:* ]] || fail 'Require an absolute private credential path.'
    check_release
    real_secret=$(realpath -e "$secret")
    target_dir=$(realpath -e "${DATABASE_TARGET_DIR:-$ROOT/.runtime/targets}")
    [[ "$real_secret" != "$target_dir/"* ]] || fail 'Credential must be outside the runtime target mount.'
    {
      if compose run --rm --no-deps -T --pull never -e DATABASE_MIGRATION_MODE=auto \
          -v "$target_dir:/app/.runtime/targets:rw" -v "$secret:/run/migration.json:ro" -e DATABASE_MIGRATION_CREDENTIAL_FILE=/run/migration.json \
          app python -m app.bootstrap.database db-handoff </dev/null; then
        printf 'done\n'
      else
        printf 'failed\n'
        exit 1
      fi
    } | compose run --rm --no-deps --service-ports -T --pull never -e DATABASE_MIGRATION_MODE=auto app ;;
  check|activate)
    [[ $# == 1 ]] || usage
    check_release
    if [[ "$1" == activate ]]; then
      verify_image
      compose up -d --no-build --pull never --force-recreate --wait --wait-timeout 120 app ||
        fail 'Not ready. Inspect service logs and restore the previous release using its deployment directory.'
    fi ;;
  *) usage ;;
esac
