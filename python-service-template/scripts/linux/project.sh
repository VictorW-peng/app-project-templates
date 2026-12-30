#!/usr/bin/env bash
# Loaded from service.sh with the project root as the working directory.
VENV="${SERVICE_VENV:-$ROOT/.venv}"
PYTHON="$VENV/bin/python"

DEPENDENCY_INPUTS=(pyproject.toml uv.lock uv.toml)

record_dependencies() {
  local name
  for name in "${DEPENDENCY_INPUTS[@]}"; do
    cp --remove-destination -- "$name" "$VENV/.installed-$name"
  done
}

python_ready() {
  [[ "$VENV" == /* && ! -L "$VENV" && -x "$PYTHON" ]] || fail "Run bash service.sh install first."
  local name
  for name in "${DEPENDENCY_INPUTS[@]}"; do
    cmp -s -- "$name" "$VENV/.installed-$name" ||
      fail "Installed dependencies do not match uv.lock or project metadata. Run bash service.sh install."
  done
  export PYTHONPATH="$ROOT/src"
}

project_install() {
  [[ $# -le 1 ]] || fail "Expected install [production] [http|cli]."
  if [[ ${SETUP_LOCAL_UPDATE:-} == 1 && "$ENVIRONMENT" != production && $# -eq 0 ]] && (python_ready) >/dev/null 2>&1; then
    echo "Linux Python dependencies are up to date; skipping reinstall."
    return
  fi
  local mode="${1:-http}"
  if [[ ${SETUP_LOCAL_UPDATE:-} == 1 && $# -eq 0 && -f "$VENV/.service-mode" && ! -L "$VENV/.service-mode" &&
        "$(<"$VENV/.service-mode")" == cli ]]; then
    mode=cli
  fi
  local -a options=(--all-groups)
  [[ "$ENVIRONMENT" != production ]] || options=(--no-dev)
  case "$mode" in
    http) options+=(--extra http) ;;
    cli) ;;
    *) fail "Expected http or cli." ;;
  esac
  [[ "$VENV" == /* && ! -L "$VENV" ]] || fail "SERVICE_VENV must be an absolute non-symlink path."
  [[ ! -e "$VENV" || -x "$PYTHON" ]] || fail "Use a Linux virtual environment."
  UV_PROJECT_ENVIRONMENT="$VENV" uv sync --python 3.13 --locked "${options[@]}"
  uv pip check --python "$PYTHON"
  record_dependencies
  printf '%s\n' "$mode" > "$VENV/.service-mode"
}

project_verify() {
  python_ready
  uv lock --check --offline
  "$PYTHON" -m ruff check src scripts tests
  "$PYTHON" -m pytest
}

project_build() {
  python_ready
  uv lock --check --offline
  "$PYTHON" scripts/package.py
}

project_package() {
  uv lock --check --offline
  "${PYTHON_BIN:-python3}" scripts/package.py "$1"
}

service_config() {
  python_ready
}

project_cli() {
  service_config
  [[ $# -eq 0 || ( $# -eq 1 && "$1" == check-config ) ]] || fail "Expected check-config."
  "$PYTHON" -m service_app check-config
}

project_prepare() {
  project_cli
  [[ -f "$VENV/.service-mode" && "$(<"$VENV/.service-mode")" == http ]] ||
    fail "HTTP mode required. Run bash service.sh install http."
  "$PYTHON" -c 'import uvicorn, service_app.application'
  local listener
  listener="$("$PYTHON" -m service_app listener)" || fail "Invalid configuration."
  read -r SERVICE_HOST SERVICE_PORT <<< "$listener"
  COMMAND=("$PYTHON" -m service_app serve)
  HEALTH_PATH=/health
}

project_clean() {
  local item folder
  local -a targets=(dist .pytest_cache .ruff_cache .mypy_cache __pycache__ build htmlcov)
  for folder in src scripts tests tests-template; do
    [[ ! -L "$folder" ]] || fail "Refusing linked source directory."
    [[ -d "$folder" ]] || continue
    while IFS= read -r -d '' item; do targets+=("$item"); done < <(
      find "$folder" -type d -name __pycache__ -prune -print0
    )
  done
  for item in "${targets[@]}"; do
    [[ ! -L "$item" && "$(realpath -m -- "$item")" == "$ROOT/$item" ]] ||
      fail "Refusing linked cleanup target."
  done
  rm -rf -- "${targets[@]}"
}
