#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
bin="${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK}/build-tools/36.0.0"
for tool in java keytool jarsigner; do command -v "$tool" >/dev/null; done
test -x "$bin/apksigner" && test -x "$bin/zipalign" || { echo "Install Android build tools 36.0.0"; exit 1; }
test -f Campus-unsigned.apk && test -f Campus-unsigned.aab || { echo "Extract Campus-Android.zip here first"; exit 1; }
dir="$HOME/.campus-upload"
mkdir -p "$dir"
ks="$dir/portal.p12"
if [[ ! -e "$ks" ]]; then
  read -rp "First publication only. Create a NEW upload key? Type NEW: " confirm
  [[ "$confirm" == NEW ]] || exit 1
  keytool -genkeypair -alias portal -keystore "$ks" -storetype PKCS12 -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Campus Android Upload"
fi
echo "Back up $ks privately and keep the password separately."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
"$bin/zipalign" -f -P 16 4 Campus-unsigned.apk "$tmp/aligned.apk"
"$bin/apksigner" sign --ks "$ks" --ks-key-alias portal --v4-signing-enabled false --out "$tmp/Campus.apk" "$tmp/aligned.apk"
"$bin/apksigner" verify --print-certs "$tmp/Campus.apk"
jarsigner -keystore "$ks" -signedjar "$tmp/Campus.aab" Campus-unsigned.aab portal
jarsigner -verify "$tmp/Campus.aab"
keytool -printcert -jarfile "$tmp/Campus.aab"
mkdir -p signed
cp "$tmp/Campus.apk" "$tmp/Campus.aab" signed/
