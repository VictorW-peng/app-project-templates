#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/scripts/common.sh"
linux_required
python_ready
cd "${ROOT}"
uv lock --check --offline
"${PYTHON}" -m ruff check src scripts tests
"${PYTHON}" -m pytest
for script in ./*.sh scripts/*.sh; do bash -n "${script}"; done
echo "Python service verification passed."
