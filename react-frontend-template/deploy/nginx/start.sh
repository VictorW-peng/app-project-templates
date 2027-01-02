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
# Parse only the selected file, without shell expansion or Compose interpolation.
file=/dev/null
if [ "${APP_ENV_FILE+x}" ]; then
    [ -f "$APP_ENV_FILE" ] && [ -r "$APP_ENV_FILE" ] && [ ! -L "$APP_ENV_FILE" ] || fail 'Invalid APP_ENV_FILE.'
    file=$APP_ENV_FILE
fi
settings=$(jq -c -n --rawfile data "$file" --slurpfile schema startup.json '
  def trim: gsub("^[ \\t]+|[ \\t]+$"; "");
  def unquote:
    if startswith("\"") or startswith("\u0027") then
      if length > 1 and .[0:1] == .[-1:] then .[1:-1] else error("Invalid quote") end
    else . end;
  ($data | gsub("\r\n"; "\n")) as $text |
  if ($text | startswith("\ufeff") or test("[\r\u0000]")) then error("Invalid encoding") else . end |
  (reduce ($text | split("\n")[] | trim | select(. != "" and (startswith("#") | not))) as $line
    ({}; ($line | index("=")) as $i |
      ($line[0:$i] | trim) as $k |
      if ($i == null or ($k | test("^[A-Z][A-Z0-9_]*$") | not) or has($k) or
          ($k | IN("APP_ENV","APP_ENV_FILE","FIRST_ADMIN_FILE","FIRST_ADMIN_PASSWORD",
            "DATABASE_MIGRATION_CREDENTIAL_FILE","DATABASE_URL","DATABASE__URL","POSTGRESQL_DATABASE_URL"))) then error("Invalid key")
      else .[$k] = ($line[$i+1:] | trim | unquote) end)) as $private |
  {environment:"production",target:"deployment",role:"frontend",action:"start"} as $context |
  reduce (($schema[0].inputs + $schema[0].business_inputs)[] | select(.scope != "first_admin")) as $item ({};
    $item.key as $k |
    (env[$k] // $private[$k] // $item.defaults.production) as $v |
    (all($item.when | to_entries[]; . as $c |
      ($context[$c.key] == null or ($c.value | index($context[$c.key]) != null)))) as $active |
    if (($v == "" and ($item.empty_allowed | not)) or
        ($v == null and $active and ($item.required | IN("blocking","deferred"))))
    then error("Check " + $k) else .[$k] = $v end)
') || fail 'Invalid configuration.'
SERVER_HOST=$(printf %s "$settings" | jq -er .SERVER_HOST)
SERVER_PORT=$(printf %s "$settings" | jq -er .SERVER_PORT)
API_PROXY_TARGET=$(printf %s "$settings" | jq -er .API_PROXY_TARGET) || fail 'Provide API_PROXY_TARGET.'
AGENT_PROXY_TARGET=$(printf %s "$settings" | jq -r '.AGENT_PROXY_TARGET // ""')
AGENT_LIGHT_ENABLED=$(printf %s "$settings" | jq -er .AGENT_LIGHT_ENABLED)
unset settings
export BASE SERVER_HOST SERVER_PORT API_PROXY_TARGET AGENT_PROXY_TARGET AGENT_LIGHT_ENABLED

# Only allow validated literals in the generated Nginx directives.
jq -e '
  def port: test("^[1-9][0-9]{0,4}\\z") and (tonumber <= 65535);
  def origin: test("^https?://[A-Za-z0-9._-]+(:[0-9]+)?\\z")
    and ((split(":") | length) == 2 or (split(":")[-1] | port));
  .app.env == "production" and .permissions.localDefaults == [] and
  (.api.baseUrl | type == "string") and
  (env.BASE | test("^/([A-Za-z0-9_-]+/)*\\z")) and
  (env.SERVER_HOST | test("^[A-Za-z0-9._-]+\\z")) and
  (env.SERVER_PORT | port) and (env.API_PROXY_TARGET | origin) and
  (env.AGENT_PROXY_TARGET == "" or (env.AGENT_PROXY_TARGET | origin)) and
  (env.AGENT_LIGHT_ENABLED | IN("true", "false"))
' dist/runtime-config.json >/dev/null || fail 'Invalid production config, listener or proxy target.'

XJ_GATE='return 404;'
if jq -e '.auth.loginMode == "xinjing"' dist/runtime-config.json >/dev/null; then
    XJ_GATE='error_page 400 401 403 404 405 408 413 414 429 500 501 502 503 504 = @xj_failed;'
fi
export XJ_GATE
AGENT_UPSTREAM_PATH="/api/"
HEALTH_LOCATION="location = ${BASE}api/health { proxy_pass ${API_PROXY_TARGET}/health; }
        location ^~ ${BASE}api/health/ { proxy_pass ${API_PROXY_TARGET}/health/; }"
if [ "$AGENT_LIGHT_ENABLED" = true ]; then
    [ -n "$API_PROXY_TARGET" ] && [ "$API_PROXY_TARGET" = "$AGENT_PROXY_TARGET" ] ||
        fail 'Light application requires one upstream.'
    AGENT_UPSTREAM_PATH="/api/agent/"
    HEALTH_LOCATION=""
fi
AGENT_LOCATION="location ^~ ${BASE}api/agent/ { return 404; }"
if [ -n "$AGENT_PROXY_TARGET" ]; then
    AGENT_LOCATION="location ^~ ${BASE}api/agent/ {
            proxy_buffering off;
            proxy_cache off;
            proxy_hide_header Cache-Control;
            add_header Cache-Control no-store always;
            proxy_read_timeout 1h;
            proxy_pass ${AGENT_PROXY_TARGET}${AGENT_UPSTREAM_PATH};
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
export AGENT_LOCATION HEALTH_LOCATION TLS_SETTINGS
dir=.runtime/nginx
[ ! -L .runtime ] && [ ! -L "$dir" ] || fail 'Invalid nginx runtime directory.'
mkdir -p "$dir"
[ -z "$(find "$dir" -type l -print -quit)" ] || fail 'Unexpected link in nginx runtime directory.'
conf="$dir/site.conf"
envsubst '${BASE} ${SERVER_HOST} ${SERVER_PORT} ${API_PROXY_TARGET} ${AGENT_LOCATION} ${HEALTH_LOCATION} ${TLS_SETTINGS} ${XJ_GATE}' \
    < deploy/nginx/site.conf.template > "$conf.next"
mv "$conf.next" "$conf"
printf '%s\n' "$SERVER_PORT" > "$dir/port"
nginx -t -p "$PWD/" -c "$conf" -e stderr
printf '%s %s\n' "$SERVER_HOST" "$SERVER_PORT"
if [ "$1" = run ]; then exec nginx -p "$PWD/" -c "$conf" -e stderr; fi
