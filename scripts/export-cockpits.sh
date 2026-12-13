#!/bin/bash
# Standalone Swift 6 + gltfpack 1.3.0, on Linux or macOS.
set -euo pipefail
cd "$(dirname "$0")/.."
target="${1:-web/public/models/cockpits}"
mkdir -p "$target" .build
work="$(mktemp -d .build/cockpits.XXXXXX)"
trap 'rm -rf "$work"' EXIT

swiftc -j 2 -swift-version 6 -parse-as-library Sources/TurboMietteCore/*.swift \
    Sources/TurboMiette/CockpitGeometry.swift scripts/export-cockpits.swift -o "$work/export"
"$work/export" "$work"

packer=(npm exec --yes --package=gltfpack@1.3.0 -- gltfpack)
if [[ -n "${GLTFPACK:-}" ]]; then packer=("$GLTFPACK"); fi
for model in "$work"/*.gltf; do
    # Keep named pivots and the external PBR maps. These meshes are already
    # budgeted, so no simplification of dial marks or the number plate.
    "${packer[@]}" -i "$model" -o "${model%.gltf}.glb" -tr -kn -km -cc -ce ext -vp 16
done
cp "$work"/*.glb "$target/"
