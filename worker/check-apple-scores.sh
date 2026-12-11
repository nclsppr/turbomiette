#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
out="$PWD/.build/score-client-test"
mkdir -p "$out"
xcrun swiftc -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
    Sources/TurboMietteCore/*.swift -emit-module-path "$out/TurboMietteCore.swiftmodule" -o "$out/libTurboMietteCore.dylib"
xcrun swiftc -parse-as-library -I "$out" -L "$out" -lTurboMietteCore -Xlinker -rpath -Xlinker "$out" \
    Sources/TurboMiette/OnlineRecords.swift worker/check-apple-scores.swift -o "$out/check-apple-scores"
APPLE_SCORES_PROBE="$out/check-apple-scores" node worker/test-scores.mjs
