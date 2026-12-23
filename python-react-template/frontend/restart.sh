#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ENVIRONMENT="${1:-local}"
if [[ "${ENVIRONMENT}" != local && "${ENVIRONMENT}" != test ]]; then
  echo 'Usage: bash ./restart.sh [local|test]' >&2
  exit 2
fi
bash "${PROJECT_DIR}/stop.sh"
exec bash "${PROJECT_DIR}/start.sh" "${ENVIRONMENT}"
