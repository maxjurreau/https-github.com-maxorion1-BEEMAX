#!/usr/bin/env bash
set -euo pipefail

# Install the service package in the active Python environment first.
exec "${PYTHON:-python3}" -m beemax_train.launch_8xh100 "$@"
