#!/usr/bin/env bash
# Explicit Docker check in an isolated Compose project. Requires the selected host port to be free.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="ops-$(cat /proc/sys/kernel/random/uuid)"
stack=(docker compose --env-file /dev/null -p "$name" -f compose.yaml)
"${stack[@]}" config --quiet
trap '"${stack[@]}" down --volumes --rmi local' EXIT
"${stack[@]}" up -d --build --wait --wait-timeout 150
"${stack[@]}" ps
