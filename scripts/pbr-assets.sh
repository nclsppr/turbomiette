#!/bin/bash
# Sourced only by native swiftc tools. The app resolves its compiled data assets.
# A snapshot without SurfaceMaterials never inherits the current checkout's maps.
turbomiette_pbr_assets() {
    local task_project_root="$1"
    export TM_STUDIO_ASSET_ROOT="$task_project_root/Resources/Studio"
    unset TM_TEXTURE_ASSET_ROOT
    export TM_PBR_MANIFEST_FILES='[]'
    if [[ ! -f "$task_project_root/Sources/TurboMiette/SurfaceMaterials.swift" ]]; then
        return 0
    fi

    local task_asset_root="$task_project_root/Sources/TurboMiette/Assets.xcassets/SurfaceTextures"
    local task_provenance="$task_project_root/docs/TEXTURE-SOURCES.json"
    if [[ ! -d "$task_asset_root" || ! -f "$task_provenance" ]]; then
        echo "SurfaceMaterials requires its own SurfaceTextures and TEXTURE-SOURCES.json: $task_project_root" >&2
        return 1
    fi
    export TM_TEXTURE_ASSET_ROOT="$task_asset_root"
    TM_PBR_MANIFEST_FILES="$(python3 - "$task_asset_root" "$task_provenance" <<'PY'
from pathlib import Path
import json,sys
root,provenance=Path(sys.argv[1]),Path(sys.argv[2])
paths=sorted(p for p in root.rglob('*') if p.is_file() and (p.suffix.lower() in ('.png','.jpg') or p.name=='Contents.json'))
assert any(p.suffix.lower()=='.png' for p in paths), 'SurfaceTextures contains no PNG maps'
for contents in root.glob('*.dataset/Contents.json'):
    records=json.loads(contents.read_text()).get('data',[])
    assert records and all((contents.parent/record['filename']).is_file() for record in records), 'Missing dataset payload: '+str(contents)
json.loads(provenance.read_text())
paths.append(provenance)
paths += sorted((provenance.parent.parent / 'Resources/Studio').glob('*'))
print(json.dumps([str(p.resolve()) for p in paths]))
PY
    )" || return 1
    export TM_PBR_MANIFEST_FILES
}
