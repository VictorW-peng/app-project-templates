#!/bin/sh
# Internal entrypoint for the image and native preflight. Run from the application root.
set -eu
fail() { echo "$1" >&2; exit 1; }
case "${1:-}" in run|check) ;; *) fail 'Expected run or check.' ;; esac
[ "${APP_ENV:-}" = production ] && [ "$(cat dist/BUILD_ENV)" = production ] ||
    fail 'A production frontend build is required.'
[ -s dist/index.html ] && [ -s dist/integration/manifest.json ] ||
    fail 'Missing frontend assets.'
BASE=$(cat dist/PUBLIC_PATH)
FRONTEND_HOST=${FRONTEND_HOST:-127.0.0.1}
FRONTEND_PORT=${FRONTEND_PORT:-15010}
API_PROXY_TARGET=${API_PROXY_TARGET:-http://127.0.0.1:15011}
AGENT_PROXY_TARGET=${AGENT_PROXY_TARGET:-}
export BASE FRONTEND_HOST FRONTEND_PORT API_PROXY_TARGET AGENT_PROXY_TARGET

# Only allow validated literals in the generated Nginx directives.
jq -e '
  def port: test("^[1-9][0-9]{0,4}\\z") and (tonumber <= 65535);
  def origin: test("^https?://[A-Za-z0-9._-]+(:[0-9]+)?\\z")
    and ((split(":") | length) == 2 or (split(":")[-1] | port));
  .app.env == "production" and .permissions.localDefaults == [] and
  (.api.baseUrl | type == "string") and
  (env.BASE | test("^/([A-Za-z0-9_-]+/)*\\z")) and
  (env.FRONTEND_HOST | test("^[A-Za-z0-9._-]+\\z")) and
  (env.FRONTEND_PORT | port) and (env.API_PROXY_TARGET | origin) and
  (env.AGENT_PROXY_TARGET == "" or (env.AGENT_PROXY_TARGET | origin))
' dist/runtime-config.json >/dev/null || fail 'Invalid production config, listener or proxy target.'

XJ_GATE='return 404;'
if jq -e '.auth.loginMode == "xinjing"' dist/runtime-config.json >/dev/null; then
    XJ_GATE='error_page 400 401 403 404 405 408 413 414 429 500 501 502 503 504 = @xj_failed;'
fi
export XJ_GATE
AGENT_LOCATION="location ^~ ${BASE}api/agent/ { return 404; }"
if [ -n "$AGENT_PROXY_TARGET" ]; then
    AGENT_LOCATION="location ^~ ${BASE}api/agent/ {
            proxy_buffering off;
            proxy_cache off;
            proxy_hide_header Cache-Control;
            add_header Cache-Control no-store always;
            proxy_read_timeout 1h;
            proxy_pass ${AGENT_PROXY_TARGET}/api/;
        }"
fi
TLS_SETTINGS=''
case "$API_PROXY_TARGET $AGENT_PROXY_TARGET" in
    *https://*)
        for ca in /etc/ssl/certs/ca-certificates.crt /etc/pki/tls/certs/ca-bundle.crt; do
            if [ -r "$ca" ]; then
                TLS_SETTINGS="proxy_ssl_verify on; proxy_ssl_trusted_certificate $ca;"
                break
            fi
        done
        [ -n "$TLS_SETTINGS" ] || fail 'Missing trusted CA bundle.'
        ;;
esac
export AGENT_LOCATION TLS_SETTINGS
dir=.runtime/nginx
[ ! -L .runtime ] && [ ! -L "$dir" ] || fail 'Invalid nginx runtime directory.'
mkdir -p "$dir"
[ -z "$(find "$dir" -type l -print -quit)" ] || fail 'Unexpected link in nginx runtime directory.'
conf="$dir/site.conf"
envsubst '${BASE} ${FRONTEND_HOST} ${FRONTEND_PORT} ${API_PROXY_TARGET} ${AGENT_LOCATION} ${TLS_SETTINGS} ${XJ_GATE}' \
    < deploy/nginx/site.conf.template > "$conf.next"
mv "$conf.next" "$conf"
nginx -t -p "$PWD/" -c "$conf" -e stderr
if [ "$1" = run ]; then exec nginx -p "$PWD/" -c "$conf" -e stderr; fi
