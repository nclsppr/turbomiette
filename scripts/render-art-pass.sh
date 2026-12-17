#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
source scripts/pbr-assets.sh
variant="${1:-candidate}"
case "$variant" in candidate|reference|baseline) ;; *) echo "Usage: $0 candidate|reference|baseline [output-directory] [benchmark|captures-only|driving-proof|quilt-proof|duel-recovery-proof]" >&2; exit 2 ;; esac
task_build="$PWD/.build/art-pass-native/$variant"
output="${2:-$PWD/.build/art-pass-captures/$variant}"
capture_mode="${3:-benchmark}"
case "$capture_mode" in benchmark|captures-only|driving-proof|quilt-proof|duel-recovery-proof) ;; *) echo "Invalid capture mode: $capture_mode" >&2; exit 2 ;; esac
mkdir -p "$task_build" "$output"
source_root="$PWD/Sources"
defines=(-D RACE_RENDER_CAPTURE)
if [[ "$capture_mode" == duel-recovery-proof ]]; then
    [[ "$variant" == candidate ]] || { echo "Duel recovery requires the candidate sources." >&2; exit 2; }
    defines+=(-D DUEL_RECOVERY_CAPTURE)
fi
if [[ "$variant" == candidate && "$capture_mode" == quilt-proof && -n "${TM_REFERENCE_COMMIT:-}" ]]; then
    # Compare only the duvet. Both captures run identical race and camera code,
    # even when the working tree is also being used to revise the simulation.
    quilt_root="$(mktemp -d "$task_build/quilt.XXXXXX")"
    git archive "$TM_REFERENCE_COMMIT" Sources docs/TEXTURE-SOURCES.json | tar -xf - -C "$quilt_root"
    # Keep the reference route renderer paired with its own Core geometry.
    # Both shots should show the same border material on the two quilts.
    cp Sources/TurboMiette/{BedroomArt,ToySurfaceArt}.swift "$quilt_root/Sources/TurboMiette/"
    source_root="$quilt_root/Sources"
elif [[ "$variant" == reference ]]; then
    reference_root="$(mktemp -d "$task_build/reference.XXXXXX")"
    git archive "${TM_REFERENCE_COMMIT:-a155597}" Sources docs/TEXTURE-SOURCES.json | tar -xf - -C "$reference_root"
    source_root="$reference_root/Sources"
    defines+=(-D ART_PASS_REFERENCE)
elif [[ "$variant" == baseline ]]; then
    baseline_root="$(mktemp -d "$task_build/baseline-source.XXXXXX")"
    snapshot="${TM_ART_BASELINE_ARCHIVE:-$PWD/../turbomiette-artifacts/2026-10-05-art-pass/before/project.tar.gz}"
    # Only the archived source tree is restored, never the user's checkout.
    tar -xzf "$snapshot" -C "$baseline_root" Sources
    if [[ -f "$baseline_root/Sources/TurboMiette/SurfaceMaterials.swift" ]]; then
        tar -xzf "$snapshot" -C "$baseline_root" docs/TEXTURE-SOURCES.json
    fi
    source_root="$baseline_root/Sources"
    defines+=(-D ART_PASS_BASELINE)
fi
turbomiette_pbr_assets "$(dirname "$source_root")"
if [[ "$variant" != baseline && -f "$source_root/TurboMiette/SurfaceMaterials.swift" ]]; then
    defines+=(-D MATERIAL_CAPTURE)
fi
python3 - "$task_build" "$source_root" "$variant" <<'PY'
from pathlib import Path
import hashlib,json,os,sys
build,source,variant=Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3]
paths=sorted(source.rglob('*.swift'))+[Path('scripts/render-art-pass.swift').resolve(),Path('scripts/render-art-pass.sh').resolve(),Path('scripts/pbr-assets.sh').resolve()]
paths += [Path(p) for p in json.loads(os.environ['TM_PBR_MANIFEST_FILES'])]
manifest={'variant':variant,'sourceRoot':str(source.resolve()),'textureAssetRoot':os.environ.get('TM_TEXTURE_ASSET_ROOT'),'files':{str(p.resolve()):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}}
(build/'source-manifest.json').write_text(json.dumps(manifest,indent=2,sort_keys=True)+'\n')
PY
xcrun swiftc --version > "$task_build/swift-version.txt"
xcrun swiftc -j 1 -O -whole-module-optimization -num-threads 1 -swift-version 6 -emit-library -emit-module -module-name TurboMietteCore -parse-as-library \
    -target arm64-apple-macos15.0 "$source_root"/TurboMietteCore/*.swift \
    -emit-module-path "$task_build/TurboMietteCore.swiftmodule" -o "$task_build/libTurboMietteCore.dylib"
xcrun swiftc -j 1 -O -whole-module-optimization -num-threads 1 -swift-version 6 -parse-as-library "${defines[@]}" -target arm64-apple-macos15.0 \
    -I "$task_build" -L "$task_build" -lTurboMietteCore \
    -Xlinker -rpath -Xlinker "$task_build" \
    "$source_root"/TurboMiette/*.swift scripts/render-art-pass.swift -o "$task_build/render"
"$task_build/render" "$output" "$capture_mode"
if [[ "$capture_mode" == driving-proof ]]; then
    ffmpeg -hide_banner -loglevel error -y -threads 1 -framerate 20 -i "$output/driving-frames/frame-%03d.png" \
        -frames:v 80 -vf 'scale=960:600' -c:v libx264 -threads 2 -crf 22 -pix_fmt yuv420p -movflags +faststart "$output/driving.mp4"
elif [[ "$variant" != baseline && "$capture_mode" != quilt-proof && "$capture_mode" != duel-recovery-proof ]]; then
    if command -v ffmpeg >/dev/null 2>&1; then
        ffmpeg -hide_banner -loglevel warning -y -framerate 20 \
            -i "$output/kitchen-fireworks-frames/frame-%03d.png" -frames:v 80 \
            -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart \
            "$output/kitchen-fireworks-cockpit.mp4"
    else
        echo "ffmpeg unavailable: retained 80 native PNG frames; no movie claimed." >&2
    fi
fi
python3 - "$task_build" "$output" <<'PY'
from pathlib import Path
import hashlib,json,sys
build,output=Path(sys.argv[1]),Path(sys.argv[2])
source=build/'source-manifest.json'
manifest=json.loads(source.read_text())
changed=[path for path,digest in manifest['files'].items() if not Path(path).is_file() or hashlib.sha256(Path(path).read_bytes()).hexdigest()!=digest]
assert not changed, 'Sources changed during native rendering; rerender before using evidence: '+str(changed)
(output/'source-manifest.json').write_bytes(source.read_bytes())
(output/'swift-version.txt').write_bytes((build/'swift-version.txt').read_bytes())
capture=json.loads((output/'capture-manifest.json').read_text())
for record in capture['captures']+capture['videoFrames']:
    file=output/record['file']
    assert hashlib.sha256(file.read_bytes()).hexdigest()==record['sha256'], 'PNG changed: '+str(file)
if capture['mode'] == 'duel-recovery-proof':
    from PIL import Image, ImageChops
    shots = []
    for frame in capture['captures']:
        picture = output / frame['file']
        source_image = Image.open(picture).convert('RGB')
        sample = {key: frame[key] for key in ('file','sha256','time','fallStartedAt','papiFalling','papiScale',
                  'papiRoll','papiPosition','lolaPosition','lolaSpeed','lolaDistanceWhilePapiRecovered',
                  'lolaRecoveries','papiRecoveries','pixelCenters')}
        for key in ('returnedAt','markerCenter'):
            if key in frame: sample[key] = frame[key]
        sample['visiblePixels'] = {}
        for subject, (cx, cy) in frame['pixelCenters'].items():
            control = output / 'controls' / f'{picture.stem}-without-{subject}.png'
            assert 0 < cx < source_image.width and 0 < cy < source_image.height, f'{subject} outside shared camera'
            box = (cx-60, cy-60, cx+61, cy+61)
            channels = ImageChops.difference(source_image.crop(box), Image.open(control).convert('RGB').crop(box)).split()
            difference = ImageChops.lighter(channels[2], ImageChops.lighter(channels[0],channels[1]))
            count = sum(difference.histogram()[17:])
            assert count > 40, f'{subject} not visibly drawn in {picture.stem}: {count} changed pixels'
            sample['visiblePixels'][subject] = count
        shots.append(sample)
    receipt = {'track':'unicorn-bedroom','mode':'local duel, championship','camera':'shared overview',
               'drivers':['lola','papi'],'difficulty':'spicy','seed':capture['seed'],'physicsHz':120,'inputHz':60,
               'gpu':capture['gpu'],'os':capture['operatingSystem'],'render':'RealityRenderer','dimensions':capture['pixelSize'],
               'input':'Lola uses demoInput every frame. Papi drives straight until his first fall, then uses demoInput.',
               'visiblePixels':'Difference greater than 16/255 in at least one sRGB channel inside a 121 x 121 pixel square at the projected pivot, compared with a frozen control omitting that one entity. May include shadows.',
               'frames':shots}
    (output/'duel-recovery.json').write_text(json.dumps(receipt,indent=2,ensure_ascii=False)+'\n')
clip=output/('driving.mp4' if capture['mode']=='driving-proof' else 'kitchen-fireworks-cockpit.mp4')
media={'variant':manifest['variant'],'nativeMotionFrames':len(capture['videoFrames']),
       'clip':{'file':clip.name,'sha256':hashlib.sha256(clip.read_bytes()).hexdigest(),'frameRate':20,'frameCount':80,'durationSeconds':4,'encoding':'H.264 from native RealityRenderer PNG frames, no montage or compositing'} if clip.is_file() else None}
(output/'media-manifest.json').write_text(json.dumps(media,indent=2,sort_keys=True)+'\n')
print('Native captures and PNG hashes verified against stable source SHA-256 manifest. Offscreen evidence only.')
PY
