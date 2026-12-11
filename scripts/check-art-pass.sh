#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
source scripts/pbr-assets.sh
turbomiette_pbr_assets "$PWD"
task_build="$PWD/.build/art-pass-check"
if [[ $# -gt 0 ]]; then
    output="$1"
else
    output="$(mktemp -d "${TMPDIR:-/tmp}/turbomiette-art-check.XXXXXX")"
fi
mkdir -p "$task_build" "$output"
xcrun swiftc --version > "$output/toolchain.txt"
python3 - "$task_build" <<'PY'
from pathlib import Path
import hashlib,json,os,sys
paths=sorted(Path('Sources').rglob('*.swift'))+[Path('scripts/check-art-pass.swift'),Path('scripts/check-art-pass.sh'),Path('scripts/pbr-assets.sh')]
paths += [Path(p) for p in json.loads(os.environ['TM_PBR_MANIFEST_FILES'])]
(Path(sys.argv[1])/'source-manifest.json').write_text(json.dumps({str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths},indent=2)+'\n')
PY
xcrun swiftc -O -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
    -target arm64-apple-macos15.0 Sources/TurboMietteCore/*.swift \
    -emit-module-path "$task_build/TurboMietteCore.swiftmodule" -o "$task_build/libTurboMietteCore.dylib"
xcrun swiftc -O -parse-as-library -D RACE_RENDER_CAPTURE -target arm64-apple-macos15.0 \
    -I "$task_build" -L "$task_build" -lTurboMietteCore \
    -Xlinker -rpath -Xlinker "$task_build" \
    Sources/TurboMiette/*.swift scripts/check-art-pass.swift -o "$task_build/check"
task_status=0
"$task_build/check" "$output" || task_status=$?
python3 - "$task_build" "$output" <<'PY'
from pathlib import Path
import hashlib,json,sys
source=Path(sys.argv[1])/'source-manifest.json'
destination=Path(sys.argv[2])
hashes=json.loads(source.read_text())
changed=[path for path,digest in hashes.items() if not Path(path).is_file() or hashlib.sha256(Path(path).read_bytes()).hexdigest()!=digest]
report_path=destination/'check-result.json'
report=json.loads(report_path.read_text())
report['sourceManifestVerified']=not changed
report['sourceManifestSHA256']=hashlib.sha256(source.read_bytes()).hexdigest()
report['checkerSHA256']=hashlib.sha256((Path(sys.argv[1])/'check').read_bytes()).hexdigest()
if changed:
    report['status']='source_changed'
    report['failure']='Sources changed during native checks; rerun after freezing sources.'
    report['changedSources']=changed
report_path.write_text(json.dumps(report,indent=2,sort_keys=True)+'\n')
(destination/'source-manifest.json').write_bytes(source.read_bytes())
assert not changed,'Production sources changed during native checks; evidence is not qualified.'
print('Native event checks match production source hashes. No images or display-performance claim.')
PY
exit "$task_status"
