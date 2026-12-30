#!/usr/bin/env bash
set -euo pipefail
base="$(cd "$(dirname "$0")" && pwd)"
front="$(cd "$1" && pwd)"
bin="$(cd "$2" && pwd)"
android="$(realpath "$3")"
compiler="$(realpath "$4")"
key="$(realpath "$5")"
pass="$(realpath "$6")"
apk="$(realpath -m "$7")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/classes" "$tmp/dex"
python3 "$base/prepare.py" "$front" "$tmp/www"
node "$base/catalog.cjs" "$tmp/www" > "$tmp/www/native.json"
"$bin/aapt2" compile --dir "$base/res" -o "$tmp/res.zip"
"$bin/aapt2" link -I "$android" --manifest "$base/AndroidManifest.xml" -o "$tmp/base.apk" --min-sdk-version 26 --target-sdk-version 35 "$tmp/res.zip"
java -jar "$compiler" -8 -proc:none -encoding UTF-8 -bootclasspath "$android:$bin/core-lambda-stubs.jar" -d "$tmp/classes" "$base"/src/*.java
(cd "$tmp/classes" && zip -q -r "$tmp/classes.jar" .)
"$bin/d8" --release --lib "$android" --min-api 26 --output "$tmp/dex" "$tmp/classes.jar"
cd "$tmp"
python3 - <<'PY'
from pathlib import Path
from zipfile import ZipFile,ZIP_STORED,ZIP_DEFLATED
with ZipFile('base.apk','a',compression=ZIP_DEFLATED,compresslevel=6) as apk:
    apk.write('dex/classes.dex','classes.dex',compress_type=ZIP_STORED)
    for f in sorted(Path('www').rglob('*')):
        if not f.is_file():continue
        typ=ZIP_STORED if f.suffix in {'.mp4','.webm','.webp','.woff2'} else ZIP_DEFLATED
        apk.write(f,'assets/'+f.as_posix(),compress_type=typ)
PY
"$bin/zipalign" -f -p 4 base.apk aligned.apk
"$bin/apksigner" sign --ks "$key" --ks-pass "file:$pass" --ks-key-alias portal --v4-signing-enabled false --out signed.apk aligned.apk
"$bin/apksigner" verify --verbose signed.apk
"$bin/zipalign" -c -p 4 signed.apk
python3 "$base/verify.py" signed.apk
cp signed.apk "$apk"
ls -lh "$apk"
