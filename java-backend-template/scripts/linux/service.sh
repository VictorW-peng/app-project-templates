#!/usr/bin/env bash
# Linux service controller. Keep this directory self-contained when deriving a project.
RUNTIME="$ROOT/.runtime"
PID_FILE="$RUNTIME/service.pid"
CONTROL_LOG_FILE="$RUNTIME/service.log"

fail() { printf '%s\n' "$*" >&2; exit 1; }

read_config() {
  local path="$1" line key value
  local -A seen=()
  [[ -f "$path" && ! -L "$path" ]] || fail "Missing or linked config: $path"
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
    [[ "$line" =~ ^(export[[:space:]]+)?([A-Z][A-Z0-9_]*)=(.*)$ ]] || fail "Invalid assignment in $path"
    key="${BASH_REMATCH[2]}"; value="${BASH_REMATCH[3]}"
    [[ ! -v "seen[$key]" ]] || fail "Duplicate configuration key: $key"
    seen[$key]=1
    case "$key" in
      FIRST_ADMIN_FILE|DATABASE_MIGRATION_CREDENTIAL_FILE|PATH|LD_*|BASH*|SHELLOPTS|IFS|PROMPT_COMMAND|ENV|CDPATH|ROOT|RUNTIME|ACTION|ENVIRONMENT|COMMAND|PID_FILE|CONTROL_LOG_FILE|SERVICE_MANAGED_*)
        fail "Reserved configuration key: $key" ;;
    esac
    if [[ "$value" == \"*\" || "$value" == \'*\' ]]; then value="${value:1:-1}"; fi
    if [[ ! -v "$key" ]]; then export "$key=$value"; fi
  done < "$path"
}

load_env() {
  if [[ "$1" == "$ROOT/.env.$ENVIRONMENT" ]]; then
    if [[ -e "$1.local" ]]; then read_config "$1.local"; fi
    if [[ -e "$ROOT/.env.private" ]]; then read_config "$ROOT/.env.private"; fi
  fi
  read_config "$1"
}

lock_runtime() {
  [[ "$(uname -s)" == Linux ]] || fail 'Use service.ps1 on Windows.'
  [[ ! -L "$RUNTIME" ]] || fail 'Linked runtime directory.'
  mkdir -p "$RUNTIME"
  local path
  for path in "$RUNTIME/control.lock" "$PID_FILE" "$CONTROL_LOG_FILE"; do
    [[ ! -L "$path" && ( ! -e "$path" || -f "$path" ) ]] || fail "Unsafe runtime path: $path"
  done
  exec 9>>"$RUNTIME/control.lock"
  flock -n 9 || fail 'Another service operation is in progress.'
  for path in "$RUNTIME"/{dev.pid,backend.pid,dev.windows.json,*.pid.next,windows/service*.json}; do
    [[ ! -e "$path" ]] || fail "Conflicting process record: $path. Use the original controller."
  done
}

require_stopped() {
  [[ ! -e "$PID_FILE" ]] || fail 'Process record exists. Use bash service.sh stop first.'
}

record() {
  local extra
  read -r leader birth token active_env active_port probe extra < "$PID_FILE" || fail 'Unreadable service record.'
  [[ "$leader" =~ ^[1-9][0-9]*$ && "$birth" =~ ^[0-9]+$ && "$token" =~ ^[a-f0-9-]{36}$ &&
     "$active_env" =~ ^(local|test|production)$ && "$active_port" =~ ^[0-9]{1,5}$ &&
     "$probe" =~ ^http://([[:alnum:]._-]+|\[[0-9A-Fa-f:]+\]):$active_port/[^[:space:]]*$ && -z "$extra" ]] || fail 'Invalid service record. No process changed.'
}

process_start() {
  local stats fields
  read -r stats < "/proc/$1/stat" || return 1
  read -ra fields <<< "${stats##*) }"
  [[ "${fields[0]}" != Z ]] || return 1
  printf '%s' "${fields[19]}"
}

owned() {
  [[ "$(process_start "$leader")" == "$birth" &&
     "$(readlink -f "/proc/$leader/cwd")" == "$ROOT" &&
     "$(ps -o sid= -p "$leader" | tr -d ' ')" == "$leader" ]] &&
    grep -zFxq "SERVICE_MANAGED_ROOT=$ROOT" "/proc/$leader/environ" &&
    grep -zFxq "SERVICE_MANAGED_TOKEN=$token" "/proc/$leader/environ"
}

listener_pid() {
  # Match a listening socket in the managed session, not just a response from the port.
  local sockets pid
  sockets="$(awk -v port="$(printf '%04X' "$active_port")" '$4=="0A" && $2 ~ ":"port"$" {print $10}' /proc/net/tcp /proc/net/tcp6 2>/dev/null)" || return 1
  [[ -n "$sockets" ]] || return 1
  while read -r pid; do
    if ls -l "/proc/$pid/fd" 2>/dev/null | awk -F '[][]' -v ids="$sockets" '
      BEGIN { split(ids, a); for (i in a) listen[a[i]]=1 }
      / -> socket:/ && ($2 in listen) { found=1 }
      END { exit !found }
    '; then echo "$pid"; return; fi
  done < <(ps -s "$leader" -o pid=)
  return 1
}

ready() {
  curl -q --noproxy '*' --silent --fail --max-time 2 -o /dev/null "$probe" || return 1
  local listener
  listener="$(listener_pid)" || return 1
  printf 'Ready (%s), PID %s, %s\n' "$active_env" "$listener" "$probe"
}

stop_managed() {
  if [[ ! -e "$PID_FILE" ]]; then echo 'Service is stopped.'; return; fi
  record
  if [[ ! -d "/proc/$leader" ]] && ! kill -0 -- "-$leader" 2>/dev/null; then
    rm -- "$PID_FILE"; echo 'Removed stale record.'; return
  fi
  owned || fail 'Service identity mismatch. No process changed.'
  kill -TERM -- "-$leader"
  local i
  for i in {1..120}; do
    if ! ps -s "$leader" -o stat= | grep -Eq '^[^Z]'; then
      rm -- "$PID_FILE"; echo 'Service stopped.'; return
    fi
    sleep 0.25
  done
  fail 'Graceful stop timed out. Record and logs retained.'
}

prepare_launch() {
  project_prepare
  [[ -n "${COMMAND[0]:-}" && "$SERVICE_PORT" =~ ^[1-9][0-9]{0,4}$ && "$SERVICE_PORT" -le 65535 ]] || fail 'Invalid launch configuration.'
  command -v "${COMMAND[0]}" >/dev/null || fail 'Service executable missing.'
  local host="$SERVICE_HOST"
  case "$host" in 0.0.0.0|::) host=127.0.0.1 ;; *:*) host="[$host]" ;; esac
  [[ "$host" =~ ^[[:alnum:]._-]+$ || "$host" =~ ^\[[0-9A-Fa-f:]+\]$ ]] || fail 'Invalid bind host.'
  url="http://$host:$SERVICE_PORT${HEALTH_PATH:-/}"
}

port_in_use() {
  # A TCP connect to an unused port may block for minutes behind a host firewall.
  awk -v port="$(printf '%04X' "$SERVICE_PORT")" '
    $4=="0A" && $2 ~ ":"port"$" { found=1 }
    END { exit !found }
  ' /proc/net/tcp /proc/net/tcp6
}

start_managed() {
  local cmd i offset
  for cmd in curl setsid ps awk tail grep readlink; do command -v "$cmd" >/dev/null || fail "$cmd is required."; done
  if [[ -e "$PID_FILE" ]]; then
    record
    owned || fail 'Service identity mismatch. No process changed.'
    if [[ "$ACTION" != restart ]]; then
      [[ "$active_env" == "$ENVIRONMENT" && "$probe" == "$url" ]] || fail 'Use restart to change configuration.'
      ready || fail 'Running but not ready.'
      return
    fi
    if port_in_use; then
      [[ "$active_port" == "$SERVICE_PORT" ]] && listener_pid >/dev/null || fail 'New port is occupied. Current service retained.'
    fi
    stop_managed
  fi
  if port_in_use; then fail 'Configured port is occupied.'; fi
  token="$(cat /proc/sys/kernel/random/uuid)"
  touch "$CONTROL_LOG_FILE"
  offset="$(stat -c %s "$CONTROL_LOG_FILE")"
  # Keep a session leader with stable identity even for processes that rewrite argv or change cwd.
  setsid env SERVICE_MANAGED_ROOT="$ROOT" SERVICE_MANAGED_TOKEN="$token" \
    bash -c '"$@"; exit $?' service "${COMMAND[@]}" >>"$CONTROL_LOG_FILE" 2>&1 </dev/null 9>&- &
  leader=$!
  birth="$(process_start "$leader")" || fail 'Failed to spawn service. See .runtime/service.log.'
  active_env="$ENVIRONMENT"; active_port="$SERVICE_PORT"; probe="$url"
  printf '%s %s %s %s %s %s\n' "$leader" "$birth" "$token" "$active_env" "$active_port" "$probe" > "$PID_FILE.next"
  mv -- "$PID_FILE.next" "$PID_FILE"
  for i in {1..240}; do
    sleep 0.25
    local end
    end="$(stat -c %s "$CONTROL_LOG_FILE")"
    if (( end > offset )); then tail -c "+$((offset+1))" "$CONTROL_LOG_FILE" | head -c "$((end-offset))" || true; offset="$end"; fi
    owned || fail 'Service exited. Inspect .runtime/service.log and use stop to clear stale records.'
    if ready; then return; fi
  done
  fail 'Readiness timed out. Service record and logs retained.'
}
