#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
source scripts/pbr-assets.sh
turbomiette_pbr_assets "$PWD"
cache="$PWD/.build/web-model-export"
mkdir -p "$cache"
arch="$(uname -m)"
xcrun swiftc -j 1 -swift-version 6 -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
    -target "$arch-apple-macos15.0" Sources/TurboMietteCore/*.swift \
    -emit-module-path "$cache/TurboMietteCore.swiftmodule" -o "$cache/libTurboMietteCore.dylib"
art_sources=(Sources/TurboMiette/{ArtTexture,StudioAsset,CrewArt,BedroomArt,CockpitArt,CockpitGeometry,FirstPersonTrackArt,GarageArt,HouseholdMaterials,KitchenScene,LiquidSurfaces,MaliaCarArt,OutdoorArt,SurfaceCraft,RacingCarPolish,WheelArt,DieCastMesh,KitArt,StudioLighting,SurfaceMaterials,SurfaceTextureGeometry,ToySurfaceArt,TrackArtPolish,WorldArt}.swift)
xcrun swiftc -j 1 -O -whole-module-optimization -num-threads 1 -swift-version 6 -parse-as-library -D RACE_RENDER_CAPTURE -D WEB_ASSET_EXPORT \
    -target "$arch-apple-macos15.0" -I "$cache" -L "$cache" -lTurboMietteCore \
    -Xlinker -rpath -Xlinker "$cache" "${art_sources[@]}" scripts/export-web-models.swift -o "$cache/export"
target="${1:-web/public/models}"
mkdir -p "$target"
# Build the complete release beside its destination so an invalid export
# cannot leave mixed generations of textures, meshes or cockpit pivots.
release="$(mktemp -d "$(dirname "$target")/.turbo-model-export.XXXXXX")"
destination="$release/models"
trap 'if [[ -d "$release/previous" && ! -e "$target" ]]; then mv "$release/previous" "$target"; fi; rm -rf "$release"' EXIT
"$cache/export" "$cache/raw"
mkdir -p "$destination"/{tracks,cars,cockpits,textures}
# Only resources referenced by a released GLB are copied, after optimization.
# The shared source-image registry also sees Apple-only textures at build time.
# Preserve the runtime joints and the one-metre culling groups. glTF keeps
# shared textures external and uses MeshoptDecoder, bundled with Three.js.
for kind in tracks cars; do
    for model in "$cache/raw/$kind/"*.glb; do
        final="$destination/$kind/$(basename "$model")"
        npm exec --yes --package=gltfpack@1.3.0 -- gltfpack -i "$model" -o "$final.tmp.glb" -tr -kn -cc -ce ext -vp 16 -si 0.65 -se 0.0007
        if [[ "$kind" == tracks ]]; then node web/scripts/instance-track.mjs "$final.tmp.glb"; fi
        mv "$final.tmp.glb" "$final"
    done
done

# Use the standalone cockpit pipeline here too so a full export retains the
# per-finish batches, dial marks and narrow steering and needle pivots.
bash scripts/export-cockpits.sh "$destination/cockpits"
node scripts/studio3d/prepare-tracks.mjs "$destination/tracks"
node web/scripts/repair-model-uv.mjs "$destination"/tracks/*.glb
python3 - "$cache/raw" "$destination" <<'PYTHON'
import json
from pathlib import Path
import shutil
import struct
import sys

source, output = map(Path, sys.argv[1:])
used = set()
for asset in sorted(output.glob('*/*.glb')):
    data = asset.read_bytes()
    magic, version, total, json_size, header = struct.unpack_from('<5I', data)
    assert (magic, version, total, header) == (0x46546C67, 2, len(data), 0x4E4F534A), asset
    doc = json.loads(data[20:20+json_size])
    assert 'EXT_meshopt_compression' in doc['extensionsRequired'], asset
    names = {node.get('name', '') for node in doc['nodes']}
    if asset.parent.name == 'cars':
        assert sum(name.startswith('wheel-') for name in names) == 4, asset
    if asset.parent.name == 'tracks':
        assert 'CockpitEnclosure' in names and any(n.startswith('Zone ') for n in names), asset
    for image in doc.get('images', []):
        target = (asset.parent / image['uri']).resolve()
        target.relative_to((output/'textures').resolve())
        used.add(target.name)
for filename in sorted(used):
    shutil.copyfile(source/'textures'/filename, output/'textures'/filename)
print(f'Validated models, preserved pivots and {len(used)} shared material maps.')
PYTHON

# Preserve non-generated entries in a caller-supplied output directory.
for extra in "$target"/* "$target"/.[!.]* "$target"/..?*; do
    [[ -e "$extra" || -L "$extra" ]] || continue
    case "$(basename "$extra")" in tracks|cars|cockpits|textures) continue ;; esac
    cp -a "$extra" "$destination/"
done
mv "$target" "$release/previous"
mv "$destination" "$target"
