#!/bin/bash
# Builds the iOS app and opens it on this Mac (Apple silicon), as "Designed for
# iPad". Handy as a second device for iCloud sync, which iOS 27 simulators can't do.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d ios ] || npx expo prebuild -p ios

products="$PWD/ios/build/mac"
echo "Building for this Mac. The first time takes a few minutes…"
if ! xcodebuild -workspace ios/Bendwell.xcworkspace -scheme Bendwell -configuration Debug \
  -destination 'platform=macOS,arch=arm64,variant=Designed for iPad' \
  -derivedDataPath "$products" build > "$products.log" 2>&1; then
  grep -E 'error:|\*\* BUILD' "$products.log" | sort -u
  echo "The build failed. Full log: $products.log"
  exit 1
fi

# macOS opens an iOS app only from inside a wrapper, laid out as Xcode does it.
app="$products/run/Bendwell.app"
pkill -f 'Wrapper/Bendwell.app/Bendwell' || true
rm -rf "$app"
mkdir -p "$app/Wrapper"
ditto "$products/Build/Products/Debug-iphoneos/Bendwell.app" "$app/Wrapper/Bendwell.app"
ln -s Wrapper/Bendwell.app "$app/WrappedBundle"
open "$app"

# The app loads its JavaScript from the dev server.
curl -s localhost:8081/status | grep -q running || exec npx expo start
