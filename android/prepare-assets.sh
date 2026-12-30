#!/bin/bash
set -eu
cd "$(dirname "$0")"
out=build/generated/offline/www
rm -rf "$out"
python3 prepare.py .. "$out"
node catalog.cjs "$out" > "$out/native.json"
