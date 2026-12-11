#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
platform="${1:-macos}"
case "$platform" in
    macos) destination='platform=macOS';;
    ios) destination='generic/platform=iOS Simulator';;
    *) echo 'Usage: scripts/build.sh [macos|ios]' >&2; exit 2;;
esac
xcodebuild -project TurboMiette.xcodeproj -scheme TurboMiette \
    -configuration Debug -destination "$destination" \
    -derivedDataPath ".build/xcode-$platform" \
    CODE_SIGNING_ALLOWED=NO build
