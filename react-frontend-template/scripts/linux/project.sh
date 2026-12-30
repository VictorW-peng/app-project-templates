#!/usr/bin/env bash
# Loaded by the service controller, with the application root as the current directory.

frontend_tools() {
    command -v node >/dev/null && command -v npm >/dev/null || fail "Node.js and npm are required."
    [[ $(node -p 'process.versions.node.split(".")[0]') =~ ^2[234]$ ]] || fail "Use Node.js 22-24."
    [[ $(npm --version) =~ ^1[01]\. ]] || fail "Use npm 10 or 11."
    [[ -f package.json && -f package-lock.json && -f .npmrc && ! -L node_modules ]] ||
        fail "Missing dependency metadata or unsafe node_modules directory."
    unset npm_config_registry NPM_CONFIG_REGISTRY
    grep -Eq '^[[:space:]]*registry[[:space:]]*=' .npmrc || fail "Missing project registry."
    NPM_CONFIG_REGISTRY=$(npm config get registry)
    export NPM_CONFIG_REGISTRY COREPACK_NPM_REGISTRY="$NPM_CONFIG_REGISTRY"
}

frontend_receipt() {
    node -p 'process.platform + "-" + process.arch'
    cksum package.json package-lock.json .npmrc
}

frontend_ready() {
    frontend_tools
    [[ -f node_modules/vite/bin/vite.js && -x node_modules/.bin/tsc &&
       -f node_modules/.linux-dependencies ]] &&
        frontend_receipt | cmp -s - node_modules/.linux-dependencies ||
        fail "Missing or stale Linux dependencies. Run bash service.sh install."
}

project_install() {
    if [[ $ENVIRONMENT == production && ! -e package.json && ! -e src && -f application.json ]]; then
        project_prepare
        return
    fi
    if [[ ${SETUP_LOCAL_UPDATE:-} == 1 && $ENVIRONMENT != production ]] && (frontend_ready) >/dev/null 2>&1; then
        echo "Linux dependencies are up to date; skipping reinstall."
        return
    fi
    frontend_tools
    npm ci --include=dev --cache "${NPM_CACHE_DIR:-$RUNTIME/npm-cache}" --prefer-offline
    frontend_receipt > node_modules/.linux-dependencies
    if [[ $ENVIRONMENT == production ]]; then project_build; fi
}

project_build() {
    if [[ ${ACTION:-} == build && ${BUILD_ENV_EXPLICIT:-1} == 0 ]]; then
        if [[ -e "$ROOT/build.env" || -L "$ROOT/build.env" ]]; then load_env "$ROOT/build.env"; fi
        ENVIRONMENT=${FRONTEND_BUILD_ENVIRONMENT:-production}
        case "$ENVIRONMENT" in local|test|production) ;; *) fail "Invalid FRONTEND_BUILD_ENVIRONMENT." ;; esac
    fi
    [[ ${APP_ENV:-$ENVIRONMENT} == "$ENVIRONMENT" ]] || fail "Conflicting APP_ENV."
    [[ ! -L dist ]] || fail "Refusing a symbolic link at dist."
    frontend_ready
    APP_ENV="$ENVIRONMENT" npm run build
    [[ -s dist/BUILD_ENV && -s dist/PUBLIC_PATH && -s dist/index.html &&
       -s dist/runtime-config.json && -s dist/integration/manifest.json ]] ||
        fail "Incomplete frontend build."
}

project_prepare() {
    export APP_ENV="$ENVIRONMENT"
    if [[ $ENVIRONMENT == production ]]; then
        local listener
        listener=$(sh deploy/nginx/start.sh check)
        read -r SERVICE_HOST SERVICE_PORT <<< "$listener"
        COMMAND=(nginx -p "$ROOT/" -c .runtime/nginx/site.conf -e stderr)
        HEALTH_PATH="$(<dist/PUBLIC_PATH)runtime-config.json"
    else
        frontend_ready
        local listener
        listener=$(node scripts/check-dev.mjs)
        read -r SERVICE_HOST SERVICE_PORT HEALTH_PATH <<< "$listener"
        COMMAND=(node node_modules/vite/bin/vite.js --strictPort)
    fi
}

project_verify() {
    frontend_ready
    OPENAPI_SOURCE="${OPENAPI_SOURCE:-openapi/openapi.json}" npm run api:check
    npm run typecheck
    npm run lint
    npm run lint:styles
    npm test
}

project_clean() {
    [[ -f package.json ]] || fail "A deployed static site cannot be cleaned."
    local path links
    local outputs=(dist .vite coverage test-results playwright-report ./*.tsbuildinfo)
    for path in "${outputs[@]}"; do
        [[ -e $path || -L $path ]] || continue
        links=$(find "$path" -type l -print -quit)
        [[ -z $links ]] || fail "Refusing to clean an output containing links."
    done
    rm -rf -- "${outputs[@]}"
}

project_package() {
    local dest=$1
    project_install
    mkdir -p "$dest/dist" "$dest/deploy/nginx"
    cp -R dist/* "$dest/dist/"
    cp deploy/nginx/{site.conf.template,start.sh} "$dest/deploy/nginx/"
}
