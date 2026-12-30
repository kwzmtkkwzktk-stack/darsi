#!/usr/bin/env bash
set -euo pipefail
base="$(cd "$(dirname "$0")" && pwd)"
bin="${ANDROID_HOME:?}/build-tools/36.0.0"
out="$base/build/outputs/apk/release"
apk="$out/Ibn-Alhaytham.apk"
gradle -p "$base" assembleRelease
"$bin/zipalign" -f -p 4 "$out/"*-unsigned.apk "$out/aligned.apk"
"$bin/apksigner" sign --ks "${KEYSTORE_PATH:?}" --ks-pass "file:${PASSWORD_FILE:?}" --ks-key-alias portal --out "$apk" "$out/aligned.apk"
"$bin/apksigner" verify --print-certs "$apk"
python3 "$base/verify.py" "$apk"
