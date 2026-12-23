#!/usr/bin/env bash
set -euo pipefail

BACKEND_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ENVIRONMENT="${1:-local}"
ENV_FILE="${BACKEND_ROOT}/.env.${ENVIRONMENT}"

case "${ENVIRONMENT}" in
  local|test) ;;
  production) echo "Production must be restarted by the external delivery project." >&2; exit 2 ;;
  *) echo "Usage: bash ./restart.sh [local|test]" >&2; exit 2 ;;
esac

# Complete start preflight before stopping a healthy local process.
test -f "${ENV_FILE}" || { echo "Missing environment file: ${ENV_FILE}" >&2; exit 1; }

bash "${BACKEND_ROOT}/stop.sh"
exec bash "${BACKEND_ROOT}/start.sh" "${ENVIRONMENT}"
