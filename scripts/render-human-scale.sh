#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
source scripts/pbr-assets.sh
turbomiette_pbr_assets "$PWD"
task_build="$PWD/.build/human-scale-render"
mkdir -p "$task_build"
art_sources=(Sources/TurboMiette/WorldArt.swift Sources/TurboMiette/KitchenScene.swift
    Sources/TurboMiette/BedroomArt.swift Sources/TurboMiette/GarageArt.swift
    Sources/TurboMiette/StudioLighting.swift Sources/TurboMiette/MaliaCarArt.swift
    Sources/TurboMiette/TrackArtPolish.swift Sources/TurboMiette/RacingCarPolish.swift Sources/TurboMiette/WheelArt.swift Sources/TurboMiette/DieCastMesh.swift Sources/TurboMiette/KitArt.swift
    Sources/TurboMiette/HouseholdMaterials.swift Sources/TurboMiette/LiquidSurfaces.swift)
for name in StudioAsset.swift CrewArt.swift SurfaceMaterials.swift SurfaceTextureGeometry.swift ArtTexture.swift ToySurfaceArt.swift OutdoorArt.swift SurfaceCraft.swift FirstPersonTrackArt.swift CockpitArt.swift CockpitGeometry.swift; do
    if [[ -f "Sources/TurboMiette/$name" ]]; then art_sources+=("Sources/TurboMiette/$name"); fi
done
python3 - "$task_build" "${art_sources[@]}" <<'PY'
from pathlib import Path
import hashlib,json,os,sys
paths=list(Path('Sources/TurboMietteCore').glob('*.swift'))
paths += [Path(p) for p in sys.argv[2:]]
paths += [Path('scripts/render-human-scale.swift'),Path('scripts/render-human-scale.sh'),Path('scripts/pbr-assets.sh')]
paths += [Path(p) for p in json.loads(os.environ['TM_PBR_MANIFEST_FILES'])]
hashes={str(path):hashlib.sha256(path.read_bytes()).hexdigest() for path in sorted(paths)}
(Path(sys.argv[1])/'source-manifest.json').write_text(json.dumps(hashes,indent=2)+'\n')
PY
xcrun swiftc -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
    -target arm64-apple-macos15.0 Sources/TurboMietteCore/*.swift \
    -emit-module-path "$task_build/TurboMietteCore.swiftmodule" -o "$task_build/libTurboMietteCore.dylib"
xcrun swiftc -parse-as-library -target arm64-apple-macos15.0 \
    -I "$task_build" -L "$task_build" -lTurboMietteCore \
    -Xlinker -rpath -Xlinker "$task_build" \
    "${art_sources[@]}" scripts/render-human-scale.swift \
    -o "$task_build/render"
"$task_build/render" "${1:-docs/qa/human-scale/native}" "${2:-all}"
python3 - "$task_build" "${1:-docs/qa/human-scale/native}" <<'PY'
from pathlib import Path
import hashlib,json,sys
source=Path(sys.argv[1])/'source-manifest.json'
hashes=json.loads(source.read_text())
assert all(hashlib.sha256(Path(path).read_bytes()).hexdigest()==digest for path,digest in hashes.items()),'Sources changed during rendering; rerender before using these images.'
(Path(sys.argv[2])/'source-manifest.json').write_bytes(source.read_bytes())
print('Native captures match stable production source hashes.')
PY
