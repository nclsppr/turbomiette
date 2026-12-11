#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
source scripts/pbr-assets.sh
turbomiette_pbr_assets "$PWD"
task_build="$PWD/.build/first-person-render"
output="${1:-$PWD/.build/first-person-captures}"
mkdir -p "$task_build" "$output"
python3 - "$task_build" <<'PY'
from pathlib import Path
import hashlib,json,os,sys
paths=sorted(Path('Sources').rglob('*.swift'))+[Path('scripts/render-first-person.swift'),Path('scripts/render-first-person.sh'),Path('scripts/pbr-assets.sh')]
paths += [Path(p) for p in json.loads(os.environ['TM_PBR_MANIFEST_FILES'])]
(Path(sys.argv[1])/'source-manifest.json').write_text(json.dumps({str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths},indent=2)+'\n')
PY
xcrun swiftc -O -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
    -target arm64-apple-macos15.0 Sources/TurboMietteCore/*.swift \
    -emit-module-path "$task_build/TurboMietteCore.swiftmodule" -o "$task_build/libTurboMietteCore.dylib"
xcrun swiftc -O -parse-as-library -D RACE_RENDER_CAPTURE -target arm64-apple-macos15.0 \
    -I "$task_build" -L "$task_build" -lTurboMietteCore \
    -Xlinker -rpath -Xlinker "$task_build" \
    Sources/TurboMiette/*.swift scripts/render-first-person.swift -o "$task_build/render"
"$task_build/render" "$output"
python3 - "$task_build" "$output" <<'PY'
from pathlib import Path
import hashlib,json,sys
source=Path(sys.argv[1])/'source-manifest.json'
hashes=json.loads(source.read_text())
assert all(hashlib.sha256(Path(path).read_bytes()).hexdigest()==digest for path,digest in hashes.items()),'Sources changed during rendering; rerender before using evidence.'
(Path(sys.argv[2])/'source-manifest.json').write_bytes(source.read_bytes())
print('Native first-person captures match production source hashes. Offscreen render evidence only.')
PY
