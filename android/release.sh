#!/usr/bin/env bash
# Builds a signed release APK from a git tag, in a clean copy of the repository,
# the same way F-Droid builds it (so both APKs are identical apart from the signature).
#
# Usage:   android/release.sh v2.0.0
# Output:  android/dist/Shoedometer-2.0.0.apk, then its SHA-256 and the signing certificate.
#
# Needs JDK 17+, the Android SDK (ANDROID_HOME, default ~/Android/Sdk) and the release key:
#   SHOEDOMETER_KEYSTORE  default ~/.android-keys/shoedometer-release.jks
#   SHOEDOMETER_KEY_ALIAS default shoedometer
# The key password is asked in the terminal; it is never stored.
set -euo pipefail

tag="${1:?usage: $0 <tag, e.g. v2.0.0>}"
version="${tag#v}"
android_dir="$(cd "$(dirname "$0")" && pwd)"
repo="$(git -C "$android_dir" rev-parse --show-toplevel)"
sdk="${ANDROID_HOME:-$HOME/Android/Sdk}"
keystore="${SHOEDOMETER_KEYSTORE:-$HOME/.android-keys/shoedometer-release.jks}"
key_alias="${SHOEDOMETER_KEY_ALIAS:-shoedometer}"

build_tools="$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1)"
[ -n "$build_tools" ] || { echo "No build-tools found in $sdk" >&2; exit 1; }
[ -f "$keystore" ] || { echo "Keystore not found: $keystore" >&2; exit 1; }
commit="$(git -C "$repo" rev-parse --verify "$tag^{commit}")" \
  || { echo "Unknown tag: $tag" >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

echo "Building $tag ($commit) in a clean copy..."
git -C "$repo" archive "$commit" | tar -x -C "$work"
echo "sdk.dir=$sdk" > "$work/android/local.properties"
(cd "$work/android" && ./gradlew --no-daemon --quiet assembleRelease)

unsigned="$work/android/app/build/outputs/apk/release/app-release-unsigned.apk"
apk_version="$("$build_tools/aapt" dump badging "$unsigned" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p")"
[ "$apk_version" = "$version" ] \
  || { echo "The tag says $version but the app's versionName is $apk_version" >&2; exit 1; }

mkdir -p "$android_dir/dist"
out="$android_dir/dist/Shoedometer-$version.apk"
"$build_tools/zipalign" -f -p 4 "$unsigned" "$work/aligned.apk"
echo "Signing with $keystore (alias $key_alias)..."
# v2/v3 signatures only: Android 8+ (minSdk 26) does not need v1, and a v1 signature would
# rewrite the zip, so F-Droid could no longer match its own build with this signature.
"$build_tools/apksigner" sign --ks "$keystore" --ks-key-alias "$key_alias" \
  --v1-signing-enabled false --v4-signing-enabled false --out "$out" "$work/aligned.apk"

"$build_tools/apksigner" verify --print-certs "$out" | grep -E "SHA-256 digest"
echo "APK: $out"
echo "SHA-256: $(sha256sum "$out" | cut -d' ' -f1)"
