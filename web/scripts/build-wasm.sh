#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
swift_bin="${SWIFT_BIN:-swift}"
sdk="${SWIFT_WASM_SDK:-swift-6.4.3-RELEASE_wasm}"
build=("$swift_bin" build --package-path . --swift-sdk "$sdk" --configuration release --product RaceBridge)
"${build[@]}"
product_dir=$("${build[@]}" --show-bin-path)
mkdir -p public/runtime
cp "$product_dir/RaceBridge.wasm" public/runtime/race.wasm
