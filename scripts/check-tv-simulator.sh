#!/bin/bash
# Smoke-test both views on a disposable simulator. A real device is required for input QA.
set -euo pipefail
cd "$(dirname "$0")/.."
app="$PWD/.build/xcode-tvos/Build/Products/Debug-appletvsimulator/TurboMietteTV.app"
test -x "$app/TurboMietteTV"
proof=.build/tv-proof
mkdir -p "$proof"
xcrun simctl list runtimes -j > "$proof/runtimes.json"
configuration=$(python3 - "$proof/runtimes.json" <<'PY'
import json, sys
runtimes = [r for r in json.load(open(sys.argv[1]))["runtimes"]
            if r.get("isAvailable") and ".tvOS-" in r["identifier"]
            and int(r["version"].split(".")[0]) >= 26]
for runtime in sorted(runtimes, key=lambda r: tuple(map(int,r["version"].split("."))), reverse=True):
    types = [t for t in runtime.get("supportedDeviceTypes", []) if "Apple TV 4K" in t["name"]]
    if types:
        # Keep the 4K device profile while avoiding a 3840 x 2160 virtual framebuffer.
        model = next((t for t in types if '1080p' in t["name"]), types[0])
        print(runtime["identifier"], model["identifier"])
        break
PY
)
if [[ -z "$configuration" ]]; then
    echo "::warning::Aucun simulateur Apple TV 4K tvOS 26+ disponible. Les deux vues restent à valider."
    echo "Essai non exécuté. Installer le runtime tvOS dans Xcode." > "$proof/unavailable.txt"
    exit 0
fi
read -r runtime model <<< "$configuration"
bundle=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
exec python3 scripts/check-tv-simulator.py "$runtime" "$model" "$app" "$bundle"
