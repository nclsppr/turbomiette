"""Capture both tvOS cameras. Only a proven simulator XPC loss warrants a fresh device."""
import json
from pathlib import Path
import re
import runpy
import subprocess
import sys
import time
import uuid

diagnostics = runpy.run_path(str(Path(__file__).with_name("summarize-ios-termination.py")))
SIMCTL = ["xcrun", "simctl"]
PROOF = Path(".build/tv-proof")
RACING = "TM_PROFILE track=breakfast phase=racing "


def metal_disconnect(bundle, log, report, incidents):
    # simctl --console prints the *application* PID after the console closes.
    # Do not confuse it with the local xcrun process or another simulator.
    launches = re.findall(rf"^{re.escape(bundle)}: ([1-9][0-9]*)$", log, re.MULTILINE)
    if len(launches) != 1 or len(incidents) != 1 or None in incidents:
        return False
    proc, pid, _ = next(iter(incidents))
    return (proc == "TurboMietteTV" and type(pid) is int and str(pid) == launches[0]
            and "TM_PROFILE_READY" in log.splitlines()
            and diagnostics["verified_metal_xpc"](report))


def capture(device, bundle, camera, output):
    log = output / f"{camera}.log"
    started = time.time()
    with log.open("wb") as console:
        process = subprocess.Popen([*SIMCTL, "launch", "--console", device, bundle,
                                    "--race", "--demo", "--endurance", f"--{camera}"],
                                   stdout=console, stderr=subprocess.STDOUT)
        deadline = time.monotonic() + 240
        timed_out = False
        while process.poll() is None and RACING not in log.read_text(errors="replace"):
            if time.monotonic() >= deadline:
                timed_out = True
                break
            time.sleep(1)
        subprocess.run([*SIMCTL, "io", device, "screenshot", output / f"{camera}.png"], check=True)
        stopped = subprocess.run([*SIMCTL, "terminate", device, bundle], capture_output=True, text=True)
        process.wait(timeout=30)
    text = log.read_text(errors="replace")
    print(text, flush=True)
    if not timed_out and stopped.returncode == 0 and RACING in text:
        return "passed"
    if stopped.stderr:
        print(stopped.stderr, file=sys.stderr)
    report, incidents = diagnostics["collect"](output, device, started)
    path = output / "diagnostic.json"
    if path.exists():
        path = output / f"{camera}-diagnostic.json"
    path.write_text(json.dumps(report, indent=2) + "\n")
    if (not timed_out and stopped.returncode != 0 and "found nothing to terminate" in stopped.stderr
            and metal_disconnect(bundle, text, report, incidents)):
        return "metal-xpc"
    print(f"::error::La vue {camera} n’a pas atteint la course ou le jeu s’est arrêté pendant la capture.")
    return "failed"


def main(runtime, model, app, bundle):
    previous = None
    for attempt in (1, 2):
        created = subprocess.check_output([*SIMCTL, "create", f"Turbo Miette TV {uuid.uuid4()}",
                                           model, runtime], text=True).strip()
        device = str(uuid.UUID(created)).upper()
        if device == previous:
            raise SystemExit("Le simulateur de reprise doit être neuf")
        try:
            subprocess.run([*SIMCTL, "bootstatus", device, "-b"], timeout=300, check=True)
            subprocess.run([*SIMCTL, "install", device, app], check=True)
            (PROOF / "model.txt").write_text(f"{runtime} {model}\n")
            # Preserve both camera checks even if the first process died.
            results = {camera: capture(device, bundle, camera, PROOF)
                       for camera in ("overview", "cockpit")}
            if all(status == "passed" for status in results.values()):
                return
        finally:
            subprocess.run([*SIMCTL, "shutdown", device])
            subprocess.run([*SIMCTL, "delete", device], check=True)
        if attempt == 2 or sorted(results.values()) != ["metal-xpc", "passed"]:
            raise SystemExit(f"Échec du contrôle tvOS {results}")
        camera = next(key for key, value in results.items() if value == "metal-xpc")
        print(f"::warning::Rupture XPC Metal 102 en vue {camera}. Reprise des deux vues sur une Apple TV vierge.")
        initial = PROOF / "initial"
        initial.mkdir()
        for path in list(PROOF.iterdir()):
            if path.is_file() and path.name != "runtimes.json":
                path.rename(initial / path.name)
        previous = device


if __name__ == "__main__":
    main(*sys.argv[1:])
