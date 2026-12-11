#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcodebuild -project TurboMiette.xcodeproj -scheme TurboMiette \
    -configuration Release -destination 'generic/platform=macOS' \
    -derivedDataPath .build/xcode-release ARCHS='arm64 x86_64' ONLY_ACTIVE_ARCH=NO \
    CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM='' build
mkdir -p dist
# Stage a fresh signed bundle so a previous release cannot leave stale resources.
stage=$(mktemp -d dist/.packaging.XXXXXX)
trap 'rm -rf "$stage"' EXIT
ditto .build/xcode-release/Build/Products/Release/TurboMiette.app "$stage/TurboMiette.app"
codesign -d --entitlements - --xml "$stage/TurboMiette.app" > "$stage/entitlements.plist"
/usr/libexec/PlistBuddy -c 'Delete :com.apple.security.get-task-allow' "$stage/entitlements.plist" 2>/dev/null || true
# Keep the signed app sandbox and outgoing connection for the public scoreboard.
for capability in app-sandbox network.client; do
    [[ "$(/usr/libexec/PlistBuddy -c "Print :com.apple.security.$capability" "$stage/entitlements.plist")" == true ]]
done
codesign --force --sign - --entitlements "$stage/entitlements.plist" "$stage/TurboMiette.app"
codesign --verify --deep --strict "$stage/TurboMiette.app"
if [[ -e dist/TurboMiette.app ]]; then mv dist/TurboMiette.app "$stage/previous.app"; fi
if ! mv "$stage/TurboMiette.app" dist/TurboMiette.app; then
    if [[ -e "$stage/previous.app" ]]; then mv "$stage/previous.app" dist/TurboMiette.app; fi
    exit 1
fi
codesign --verify --deep --strict dist/TurboMiette.app
ditto -c -k --sequesterRsrc --keepParent dist/TurboMiette.app "$stage/TurboMiette-macOS.zip"
mv "$stage/TurboMiette-macOS.zip" dist/TurboMiette-macOS.zip
shasum -a 256 dist/TurboMiette-macOS.zip > dist/SHA256SUMS.txt
