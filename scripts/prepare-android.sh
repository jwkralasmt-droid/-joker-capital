#!/usr/bin/env bash
# Generates the native Android project (if missing), patches it, and syncs the web build.
# Requires: npm run build already executed (dist/ exists).
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d dist ] || { echo "dist/ not found - run 'npm run build' first"; exit 1; }

if [ ! -d android ]; then
  npx cap add android
fi

MANIFEST=android/app/src/main/AndroidManifest.xml

# Location permissions (needed for "use my location" in checkout / map picker)
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION; do
  if ! grep -q "android.permission.$perm" "$MANIFEST"; then
    sed -i "s#</manifest>#    <uses-permission android:name=\"android.permission.$perm\" />\n</manifest>#" "$MANIFEST"
  fi
done

# Portrait only, matching the PWA manifest
if ! grep -q 'android:screenOrientation' "$MANIFEST"; then
  sed -i 's#<activity#<activity android:screenOrientation="portrait"#' "$MANIFEST"
fi

# Launcher icon from the app's own icon
if command -v convert >/dev/null 2>&1; then
  RES=android/app/src/main/res
  rm -rf "$RES"/mipmap-anydpi-v26
  for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
    d="${pair%%:*}"; s="${pair##*:}"
    mkdir -p "$RES/mipmap-$d"
    convert public/pwa-512x512.png -resize "${s}x${s}" "$RES/mipmap-$d/ic_launcher.png"
    cp "$RES/mipmap-$d/ic_launcher.png" "$RES/mipmap-$d/ic_launcher_round.png"
    cp "$RES/mipmap-$d/ic_launcher.png" "$RES/mipmap-$d/ic_launcher_foreground.png"
  done
fi

npx cap sync android
echo "Android project ready in ./android"
