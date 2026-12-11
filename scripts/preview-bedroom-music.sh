#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
export SDKROOT="$(xcrun --sdk macosx --show-sdk-path)"
mkdir -p .build/audio-preview
xcrun swiftc -O -swift-version 6 -sdk "$SDKROOT" \
  Sources/TurboMiette/ArcadeMusic.swift scripts/preview-bedroom-music.swift \
  -framework AVFoundation -o .build/audio-preview/bedroom-music
.build/audio-preview/bedroom-music "${1:-docs/qa/ipad-controls-music/audio}"
