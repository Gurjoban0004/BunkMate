#!/bin/bash
# Check the release against the certificate on the published 2.1.0 build.
set -euo pipefail
apk=${1:?Path to signed release APK}
tools=${ANDROID_BUILD_TOOLS:-${ANDROID_HOME:-$HOME/Library/Android/sdk}/build-tools/36.1.0}
ver=$(node -p 'require("./app.json").expo.version')
code=$(node -p 'require("./app.json").expo.android.versionCode')
signer=$("$tools/apksigner" verify --print-certs "$apk" | awk '/certificate SHA-256 digest:/ {print $NF}')
test "$signer" = a767e3ee7bc9b8567c6000c98998f80063566bc97a598d252e5fe148733ce19b || { echo "Unexpected signing certificate"; exit 1; }
badging=$("$tools/aapt" dump badging "$apk")
grep -F "name='com.presence.app' versionCode='$code' versionName='$ver'" <<<"$badging"
manifest=$("$tools/aapt" dump xmltree "$apk" AndroidManifest.xml)
grep -A1 'expo.modules.updates.ENABLED' <<<"$manifest" | grep -E '0xffffffff|0x1$'
grep -F 'https://u.expo.dev/ee79b872-6146-48c5-961e-806e5e54186a' <<<"$manifest"
grep -F 'production' <<<"$manifest" | grep 'expo-channel-name'
grep -F 'android.permission.POST_NOTIFICATIONS' <<<"$manifest"
grep -F 'android.permission.RECEIVE_BOOT_COMPLETED' <<<"$manifest"
unzip -Z1 "$apk" | grep -i 'fingerprint\|expo-runtime-version'
shasum -a 256 "$apk"
