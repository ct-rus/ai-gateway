#!/usr/bin/env bash
# Build and validate the CT-RU Cherry Studio pack. Needs only Python 3.9+.
# -I keeps Python isolated from the current directory and user site-packages.
set -euo pipefail
cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
python3 -I tools/build.py
python3 -I tools/validate.py
