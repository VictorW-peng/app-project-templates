#!/usr/bin/env bash
# Loaded from service.sh at the project root. Never source dotenv as shell code.
VENV="$ROOT/.venv"
PYTHON="$VENV/bin/python"
UV="${UV_BIN:-uv}"
DEPENDENCY_INPUTS=(pyproject.toml uv.lock)

record_dependencies() {
  local name
  for name in "${DEPENDENCY_INPUTS[@]}"; do
    cp --remove-destination -- "$name" "$VENV/.installed-$name"
  done
}

python_ready() {
  [[ ! -L "$VENV" && -x "$PYTHON" ]] || fail "Run bash service.sh install first."
  "$PYTHON" -B -c 'import sys; sys.exit(sys.version_info[:2] != (3,13))' || fail "Select Python 3.13.x."
  local name
  for name in "${DEPENDENCY_INPUTS[@]}"; do
    cmp -s -- "$name" "$VENV/.installed-$name" ||
      fail "Installed dependencies do not match uv.lock or project metadata. Run bash service.sh install."
  done
  export PYTHONPATH="$ROOT/src"
  "$PYTHON" scripts/check_dependency_lock.py --project "$ROOT"
}

project_install() {
  [[ $# -eq 0 ]] || fail "Expected install [production]."
  [[ ! -L "$VENV" && ( ! -e "$VENV" || -x "$PYTHON" ) ]] || fail "Use a Linux virtual environment."
  if [[ ${SETUP_LOCAL_UPDATE:-} == 1 && "$ENVIRONMENT" != production ]] && (python_ready) >/dev/null 2>&1; then
    echo "Linux Python dependencies are up to date; skipping reinstall."
    return
  fi
  local -a deps=(--all-groups) sources=()
  if [[ "$ENVIRONMENT" == production ]]; then
    deps=(--no-dev)
    if [[ -e DEPENDENCY_MODE ]]; then
      [[ "$(<BUILD_ENV)" == production ]] || fail "Expected a production artifact."
      case "$(<DEPENDENCY_MODE)" in
        wheels)
          [[ "$(uname -m)" == x86_64 && -d wheels ]] || fail "Expected Linux x86_64 wheels."
          sources=(--offline --no-index --find-links "$ROOT/wheels" --only-binary :all:)
          ;;
        index) ;;
        *) fail "Unknown dependency mode." ;;
      esac
    fi
  fi
  if [[ ! -x "$PYTHON" ]]; then
    local selected
    selected="$("$UV" python find --no-python-downloads "${PYTHON_BIN:-3.13}")" || fail "Select Python 3.13.x."
    "$selected" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 13))' || fail "Select Python 3.13.x."
    "$UV" venv --no-python-downloads --python "$selected" "$VENV"
  fi
  "$PYTHON" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 13))' || fail "Python 3.13 required."
  "$PYTHON" scripts/check_dependency_lock.py --project "$ROOT"
  local requirements
  requirements="$(mktemp "$RUNTIME/requirements.XXXXXX.txt")"
  "$UV" export --offline --quiet --frozen "${deps[@]}" --format requirements.txt \
    --no-emit-project --no-header --no-annotate --output-file "$requirements"
  "$UV" pip sync --python "$PYTHON" --require-hashes "${sources[@]}" "$requirements"
  rm -- "$requirements"
  "$UV" pip check --python "$PYTHON"
  record_dependencies
}

project_verify() {
  python_ready
  export PATH="$VENV/bin:$PATH"
  "$PYTHON" -m ruff check .
  "$PYTHON" -m pytest -q
  if [[ -d tests-template ]]; then "$PYTHON" -m pytest tests-template -q; fi
}

project_prepare() {
  python_ready
  unset FIRST_ADMIN_FILE
  local details
  details="$("$PYTHON" scripts/check_config.py "$ENVIRONMENT")" || fail "Invalid configuration."
  SERVICE_HOST="${details%$'\n'*}"
  SERVICE_PORT="${details##*$'\n'}"
  "$PYTHON" -c 'import uvicorn, app.bootstrap.init_app'
  HEALTH_PATH=/health/readiness
  if [[ "$ENVIRONMENT" == production ]]; then
    COMMAND=(sh scripts/start.sh "$VENV")
  else
    COMMAND=("$PYTHON" -m uvicorn app.main:app --app-dir src --host "$SERVICE_HOST" --port "$SERVICE_PORT")
    if [[ "$ENVIRONMENT" == local ]]; then COMMAND+=(--reload); fi
  fi
}

assemble_backend() {
  local output="$1" interpreter="$2" mode
  if [[ -e "$ROOT/build.env" || -L "$ROOT/build.env" ]]; then load_env "$ROOT/build.env"; fi
  mode="${BACKEND_DEPENDENCY_MODE:-wheels}"
  "$interpreter" scripts/package.py "$output" "$ENVIRONMENT" "$mode" "$UV"
  if [[ "$mode" == wheels ]]; then
    local base="${PYTHON_BIN:-python3.13}"
    "$base" -c 'import pip, sys; sys.exit(sys.version_info[:2] != (3,13))' ||
      fail "Collecting wheels requires Python 3.13 with pip."
    "$base" -m pip download --require-hashes --no-deps --only-binary=:all: \
      --platform manylinux_2_28_x86_64 --platform manylinux2014_x86_64 \
      --implementation cp --python-version 3.13 --abi cp313 \
      --dest "$output/wheels" -r "$output/requirements.txt"
  fi
}

project_build() {
  python_ready
  [[ ! -L dist ]] || fail "Refusing linked output directory."
  rm -rf -- dist
  assemble_backend "$ROOT/dist" "$PYTHON"
}

project_package() {
  local base="${PYTHON_BIN:-python3.13}"
  "$base" -B -c 'import sys; sys.exit(sys.version_info[:2] != (3,13))' || fail "Select Python 3.13.x."
  "$base" scripts/check_dependency_lock.py --project "$ROOT"
  assemble_backend "$1" "$base"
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
