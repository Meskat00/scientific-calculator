#!/usr/bin/env bash
# Builds the Android version (a signed .apk) from the web build, with the
# Android tools Ubuntu packages (no Gradle, no Android Studio):
#   sudo apt-get install android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange
# Run from the repository root after `npm run build`:  bash android/build.sh
# The app is compiled against API 23 and targets API 34; it uses no newer APIs.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
here="$root/android"
sdk_jar="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
version="$(node -p "require('$root/package.json').version")"
out_dir="$root/release"
b="$here/build"
rm -rf "$b" && mkdir -p "$b/assets/www" "$b/flat" "$b/gen" "$b/classes"

cp -r "$root/dist/." "$b/assets/www/"
find "$b/assets/www" -name '*.map' -delete

aapt2 compile --dir "$here/res" -o "$b/flat/"
aapt2 link -o "$b/base.apk" -I "$sdk_jar" --manifest "$here/AndroidManifest.xml" \
  --java "$b/gen" -A "$b/assets" --version-name "$version" "$b"/flat/*.flat

javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath "$sdk_jar" \
  -d "$b/classes" $(find "$here/src" "$b/gen" -name '*.java')
"${DX:-$(command -v dx || echo /usr/lib/android-sdk/build-tools/debian/dx)}" --dex --min-sdk-version=21 --output="$b/classes.dex" "$b/classes"
(cd "$b" && zip -q -j base.apk classes.dex)
zipalign -p -f 4 "$b/base.apk" "$b/aligned.apk"

# Signing key: made once and kept in android/signing (not in git). Later
# versions must be signed with the same key to install over this one.
keystore="$here/signing/release.keystore"
passfile="$here/signing/password.txt"
if [ ! -f "$keystore" ]; then
  mkdir -p "$here/signing"
  head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' > "$passfile"
  keytool -genkeypair -keystore "$keystore" -storetype PKCS12 -alias app -keyalg RSA -keysize 3072 \
    -validity 10000 -storepass "$(cat "$passfile")" -dname "CN=A Physicist's Perspective" 2>/dev/null
fi
mkdir -p "$out_dir"
out="$out_dir/APhysicistsPerspective-ScientificCalculator-$version-android.apk"
apksigner sign --ks "$keystore" --ks-key-alias app --ks-pass "file:$passfile" --out "$out" "$b/aligned.apk"
rm -f "$out.idsig"
apksigner verify --print-certs "$out" | head -3
echo "Built $out"
