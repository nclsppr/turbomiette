#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
source scripts/pbr-assets.sh
variant="${1:-candidate}"
case "$variant" in
    baseline) source_root="$PWD/.build/render-upgrade-baseline" ;;
    candidate) source_root="$PWD" ;;
    *) echo 'Usage: scripts/benchmark-render.sh baseline|candidate [run-name] [compile-only|run-only]' >&2; exit 2 ;;
esac
turbomiette_pbr_assets "$source_root"
run_name="${2:-$variant}"
case "$run_name" in *[!A-Za-z0-9_-]*|'') echo 'Run name must contain only letters, numbers, hyphens or underscores.' >&2; exit 2 ;; esac
mode="${3:-compile-and-run}"
case "$mode" in compile-and-run|compile-only|run-only) ;; *) echo 'Invalid run mode.' >&2; exit 2 ;; esac
task_build="$PWD/.build/benchmark-render/$variant"
output="$PWD/docs/qa/render-upgrade/performance/$run_name"
mkdir -p "$task_build" "$output"
art_names=(WorldArt.swift KitchenScene.swift BedroomArt.swift GarageArt.swift StudioLighting.swift MaliaCarArt.swift HouseholdMaterials.swift)
flags=(-D BENCHMARK_RENDER)
if [[ "$variant" == candidate ]]; then
    art_names+=(CockpitGeometry.swift LiquidSurfaces.swift TrackArtPolish.swift RacingCarPolish.swift WheelArt.swift DieCastMesh.swift KitArt.swift)
    flags+=(-D HAS_LIQUID_SURFACES)
fi
for name in StudioAsset.swift CrewArt.swift SurfaceMaterials.swift SurfaceTextureGeometry.swift ArtTexture.swift ToySurfaceArt.swift OutdoorArt.swift SurfaceCraft.swift; do
    if [[ -f "$source_root/Sources/TurboMiette/$name" ]]; then art_names+=("$name"); fi
done
art_sources=()
for name in "${art_names[@]}"; do art_sources+=("$source_root/Sources/TurboMiette/$name"); done
if [[ "$mode" != run-only ]]; then
    python3 - "$source_root" "$task_build" "${art_sources[@]}" <<'PY'
from pathlib import Path
import hashlib,json,os,sys
root=Path(sys.argv[1]);build=Path(sys.argv[2])
paths=sorted((root/'Sources/TurboMietteCore').glob('*.swift'))+[Path(p) for p in sys.argv[3:]]
paths += [Path('scripts/benchmark-render.swift').resolve(),Path('scripts/benchmark-render.sh').resolve(),Path('scripts/pbr-assets.sh').resolve()]
paths += [Path(p) for p in json.loads(os.environ['TM_PBR_MANIFEST_FILES'])]
if root.name=='render-upgrade-baseline':
    expected=json.loads((root/'source-manifest.json').read_text())
    assert all(hashlib.sha256((root/path).read_bytes()).hexdigest()==sha for path,sha in expected.items()),'Frozen baseline differs from its manifest'
data={'sourceRoot':str(root),'textureAssetRoot':os.environ.get('TM_TEXTURE_ASSET_ROOT'),'compilerOptimization':'-O','target':'arm64-apple-macos15.0','files':{str(p.resolve()):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}}
(build/'source-manifest.json').write_text(json.dumps(data,indent=2)+'\n')
PY
    xcrun swiftc -O -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
        -target arm64-apple-macos15.0 "$source_root"/Sources/TurboMietteCore/*.swift \
        -emit-module-path "$task_build/TurboMietteCore.swiftmodule" -o "$task_build/libTurboMietteCore.dylib" > "$task_build/compile-core.log" 2>&1
    xcrun swiftc -O -parse-as-library -target arm64-apple-macos15.0 \
        -I "$task_build" -L "$task_build" -lTurboMietteCore \
        -Xlinker -rpath -Xlinker "$task_build" \
        "${flags[@]}" "${art_sources[@]}" scripts/benchmark-render.swift \
        -o "$task_build/benchmark" > "$task_build/compile-app.log" 2>&1
    python3 - "$task_build" <<'PY'
from pathlib import Path
import hashlib,json,sys
build=Path(sys.argv[1]);data=json.loads((build/'source-manifest.json').read_text())
assert all(hashlib.sha256(Path(p).read_bytes()).hexdigest()==sha for p,sha in data['files'].items()),'Sources changed during compilation; rebuild before benchmarking'
data['binarySHA256']=hashlib.sha256((build/'benchmark').read_bytes()).hexdigest()
(build/'source-manifest.json').write_text(json.dumps(data,indent=2)+'\n')
PY
fi
if [[ "$mode" == compile-only ]]; then echo "Compiled $variant; ready for scripts/benchmark-render.sh $variant $run_name run-only"; exit 0; fi
python3 - "$task_build" <<'PY'
from pathlib import Path
import hashlib,json,sys
build=Path(sys.argv[1]);data=json.loads((build/'source-manifest.json').read_text())
assert all(hashlib.sha256(Path(p).read_bytes()).hexdigest()==sha for p,sha in data['files'].items()),'Sources changed since compile; rebuild before benchmarking'
assert hashlib.sha256((build/'benchmark').read_bytes()).hexdigest()==data['binarySHA256'],'Benchmark binary differs from manifest'
PY
cp "$task_build/source-manifest.json" "$output/source-manifest.json"
cp "$task_build/compile-app.log" "$output/compile-app.log"
xcrun swiftc --version > "$output/swift-version.txt"
xcodebuild -version > "$output/xcode-version.txt"
pmset -g batt > "$output/power-source.txt"
"$task_build/benchmark" "$output" "$variant" | tee "$output/run.log"
python3 - "$output" <<'PY'
from pathlib import Path
import hashlib,json,sys
root=Path(sys.argv[1]);data=json.loads((root/'source-manifest.json').read_text())
assert all(hashlib.sha256(Path(p).read_bytes()).hexdigest()==sha for p,sha in data['files'].items()),'Sources changed during benchmarking; repeat for stable evidence'
report=json.loads((root/'report.json').read_text())
assert len(report['cases'])==9
assert all(case['measuredFrames']==120 and case['warmupFrames']==30 and case['carCount']==4 for case in report['cases'])
(root/'artifact-manifest.json').write_text(json.dumps({p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(root.iterdir()) if p.is_file() and p.name!='artifact-manifest.json'},indent=2)+'\n')
print('9 native workloads complete; stable source hashes, 1080 measured frames. These are offscreen callback timings, not display FPS.')
PY
