#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
swift_bin="${SWIFT_BIN:-swift}"
sdk="${SWIFT_WASM_SDK:-swift-6.4.3-RELEASE_wasm}"
build=("$swift_bin" build -j "${SWIFT_BUILD_JOBS:-2}" --package-path . -Xlinker --strip-all --swift-sdk "$sdk" --configuration release --product RaceBridge)
"${build[@]}"
product_dir=$("${build[@]}" --show-bin-path)
mkdir -p public/runtime
cp "$product_dir/RaceBridge.wasm" public/runtime/race.wasm
gzip -n -9 -c public/runtime/race.wasm > public/runtime/race.wasm.gz
