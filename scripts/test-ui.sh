#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
destination="${1:-platform=iOS Simulator,name=iPhone 17 Pro}"
result="${2:-.build/ui-tests-$(date +%Y%m%d-%H%M%S).xcresult}"
xcodebuild -project TurboMiette.xcodeproj -scheme TurboMiette \
    -configuration Debug -destination "$destination" \
    -derivedDataPath .build/xcode-ui -resultBundlePath "$result" \
    -parallel-testing-enabled NO -maximum-concurrent-test-simulator-destinations 1 \
    CODE_SIGNING_ALLOWED=NO test
