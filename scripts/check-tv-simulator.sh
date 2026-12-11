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
        print(runtime["identifier"], types[0]["identifier"])
        break
PY
)
if [[ -z "$configuration" ]]; then
    echo "::warning::Aucun simulateur Apple TV 4K tvOS 26+ disponible. Les deux vues restent à valider."
    echo "Essai non exécuté. Installer le runtime tvOS dans Xcode." > "$proof/unavailable.txt"
    exit 0
fi
read -r runtime model <<< "$configuration"
udid=$(xcrun simctl create "Turbo Miette TV $$" "$model" "$runtime")
trap 'xcrun simctl shutdown "$udid" || true; xcrun simctl delete "$udid"' EXIT
xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b
xcrun simctl install "$udid" "$app"
bundle=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
for camera in overview cockpit; do
    log="$proof/$camera.log"
    xcrun simctl launch --console "$udid" "$bundle" --race --demo --endurance "--$camera" > "$log" 2>&1 &
    pid=$!
    for ((attempt=0;attempt<120;attempt++)); do
        if grep -q 'TM_PROFILE track=breakfast ' "$log"; then break; fi
        if ! kill -0 "$pid" 2>/dev/null; then break; fi
        sleep 1
    done
    cat "$log"
    xcrun simctl io "$udid" screenshot "$proof/$camera.png"
    grep -q 'TM_PROFILE track=breakfast ' "$log"
    xcrun simctl terminate "$udid" "$bundle"
    wait "$pid" || true
done
