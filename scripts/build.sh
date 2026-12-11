#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
platform="${1:-macos}"
scheme=TurboMiette
case "$platform" in
    macos) destination='platform=macOS';;
    ios) destination='generic/platform=iOS Simulator';;
    tvos) scheme=TurboMietteTV; destination='generic/platform=tvOS Simulator';;
    tvos-device) scheme=TurboMietteTV; destination='generic/platform=tvOS';;
    *) echo 'Usage: scripts/build.sh [macos|ios|tvos|tvos-device]' >&2; exit 2;;
esac
xcodebuild -project TurboMiette.xcodeproj -scheme "$scheme" \
    -configuration Debug -destination "$destination" \
    -derivedDataPath ".build/xcode-$platform" \
    CODE_SIGNING_ALLOWED=NO build
