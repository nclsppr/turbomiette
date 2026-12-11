#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
swift test
plutil -lint Resources/Info.plist TurboMiette.xcodeproj/project.pbxproj
./scripts/build.sh macos
./scripts/build.sh ios
