#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
variant="${1:-candidate}"
output="${2:-$PWD/.build/material-pass-captures/$variant}"
mode="${3:-captures-only}"
case "$variant" in before|candidate) ;; *) echo 'Usage: render-material-pass.sh before|candidate [output] [captures-only|benchmark]' >&2; exit 2;; esac
case "$mode" in captures-only|benchmark) ;; *) echo 'Invalid capture mode' >&2; exit 2;; esac
app_root="$PWD/Sources/TurboMiette"
defines=(-D RACE_RENDER_CAPTURE)
if [[ "$variant" == before ]]; then
    app_root="${TM_MATERIAL_BASELINE_APP_ROOT:-$(dirname "$PWD")/turbomiette-artifacts/2026-10-06-material-pass/before/Sources/TurboMiette}"
    test -f "$app_root/WorldArt.swift" || { echo 'Before snapshot unavailable; supply TM_MATERIAL_BASELINE_APP_ROOT' >&2; exit 2; }
else
    defines+=(-D MATERIAL_CAPTURE)
    export TM_STUDIO_ASSET_ROOT="$PWD/Resources/Studio"
fi
export TM_TEXTURE_ASSET_ROOT="$PWD/Sources/TurboMiette/Assets.xcassets/SurfaceTextures"
task_build="$PWD/.build/material-pass-native/$variant"
mkdir -p "$task_build" "$output"
python3 - "$task_build" "$app_root" "$variant" <<'PY'
from pathlib import Path
import hashlib,json,sys
build,app,variant=Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3]
paths=sorted(app.glob('*.swift'))+sorted(Path('Sources/TurboMietteCore').glob('*.swift'))
paths += [Path('scripts/render-material-pass.sh'),Path('scripts/render-art-pass.swift')]
if variant=='candidate':
    paths += sorted(p for p in Path('Sources/TurboMiette/Assets.xcassets/SurfaceTextures').rglob('*') if p.is_file())
    paths += [Path('docs/TEXTURE-SOURCES.json')] + sorted(Path('Resources/Studio').glob('*'))
manifest={'variant':variant,'appSourceRoot':str(app),'resourcePolicy':'Source snapshot without packs' if variant=='before' else 'Explicit source datasets; all three packs strictly required',
          'files':{str(p.resolve()):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}}
(build/'source-manifest.json').write_text(json.dumps(manifest,indent=2,sort_keys=True)+'\n')
PY
xcrun swiftc --version > "$task_build/toolchain.txt"
xcrun swiftc -O -swift-version 6 -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
    -target arm64-apple-macos15.0 Sources/TurboMietteCore/*.swift \
    -emit-module-path "$task_build/TurboMietteCore.swiftmodule" -o "$task_build/libTurboMietteCore.dylib"
xcrun swiftc -O -swift-version 6 -parse-as-library "${defines[@]}" -target arm64-apple-macos15.0 \
    -I "$task_build" -L "$task_build" -lTurboMietteCore \
    -Xlinker -rpath -Xlinker "$task_build" \
    "$app_root"/*.swift scripts/render-art-pass.swift -o "$task_build/render"
"$task_build/render" "$output" "$mode"
if command -v ffmpeg >/dev/null 2>&1; then
    ffmpeg -hide_banner -loglevel warning -y -framerate 20 \
        -i "$output/kitchen-fireworks-frames/frame-%03d.png" -frames:v 80 \
        -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart \
        "$output/kitchen-fireworks-cockpit.mp4"
fi
python3 - "$task_build" "$output" <<'PY'
from pathlib import Path
import hashlib,json,sys
build,output=Path(sys.argv[1]),Path(sys.argv[2]);manifest=json.loads((build/'source-manifest.json').read_text())
changed=[p for p,sha in manifest['files'].items() if hashlib.sha256(Path(p).read_bytes()).hexdigest()!=sha]
assert not changed,'Sources/assets changed during capture: '+str(changed)
capture=json.loads((output/'capture-manifest.json').read_text())
for record in capture['captures']+capture['videoFrames']:
    assert hashlib.sha256((output/record['file']).read_bytes()).hexdigest()==record['sha256']
(output/'source-manifest.json').write_bytes((build/'source-manifest.json').read_bytes())
(output/'toolchain.txt').write_bytes((build/'toolchain.txt').read_bytes())
print('Verified source + asset hashes and original native PNGs. Material pass:',manifest['variant'])
PY
