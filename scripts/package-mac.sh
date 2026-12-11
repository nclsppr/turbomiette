#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcodebuild -project TurboMiette.xcodeproj -scheme TurboMiette \
    -configuration Release -destination 'generic/platform=macOS' \
    -derivedDataPath .build/xcode-release ARCHS='arm64 x86_64' ONLY_ACTIVE_ARCH=NO \
    CODE_SIGNING_ALLOWED=NO build
mkdir -p dist
ditto .build/xcode-release/Build/Products/Release/TurboMiette.app dist/TurboMiette.app
codesign --force --deep --sign - dist/TurboMiette.app
codesign --verify --deep --strict dist/TurboMiette.app
ditto -c -k --sequesterRsrc --keepParent dist/TurboMiette.app dist/TurboMiette-macOS.zip
shasum -a 256 dist/TurboMiette-macOS.zip > dist/SHA256SUMS.txt
