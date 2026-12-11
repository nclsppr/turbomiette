#!/usr/bin/env python3
"""Collect Metal HUD output from an already installed physical-iPad build.

No installation, Xcode settings changes, process-wide kills or device settings
changes. devicectl --console forwards termination to its own launched app.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import signal
import subprocess
import time


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path, help="The exact local .app installed on the iPad")
    parser.add_argument("track", choices=["kitchen", "bedroom", "garage"])
    parser.add_argument("output", type=Path)
    parser.add_argument("--device", required=True)
    parser.add_argument("--developer-dir", required=True)
    parser.add_argument("--seconds", type=float, default=60)
    parser.add_argument("--raw-dir", type=Path, help="Private local command logs; defaults under .build")
    parser.add_argument("--installed-executable-sha256", help="Previously recorded hash of the installed build when the local .app has since been rebuilt; requires separate installation evidence")
    args = parser.parse_args()
    if not 1 <= args.seconds <= 600:
        parser.error("Capture duration must be between 1 and 600 seconds")
    if args.installed_executable_sha256 and not re.fullmatch(r"[0-9a-f]{64}", args.installed_executable_sha256):
        parser.error("Installed executable hash must be a lowercase SHA-256 digest")
    app = args.app.resolve()
    info = plistlib.loads((app / "Info.plist").read_bytes())
    if info.get("CFBundleIdentifier") != "fr.pieper.turbomiette":
        parser.error("Only the TurboMiette application may be launched")
    if "iPhoneOS" not in info.get("CFBundleSupportedPlatforms", []):
        parser.error("The build must target physical iOS/iPadOS, not a simulator")
    executable = app / info["CFBundleExecutable"]
    local_executable_hash = hashlib.sha256(executable.read_bytes()).hexdigest()
    output = args.output.resolve()
    if output.exists() and any(output.iterdir()):
        parser.error("Use a fresh output folder to preserve earlier evidence")
    output.mkdir(parents=True, exist_ok=True)
    raw = (args.raw_dir or Path(".build/ipad-hud-raw") / output.name).resolve()
    raw.mkdir(parents=True, exist_ok=True)
    flags = ["--race", "--demo", "-soundEnabled", "NO"]
    flags += {"bedroom": ["--bedroom"], "garage": ["--workshop"]}.get(args.track, [])
    environment = {"MTL_HUD_ENABLED": "1", "MTL_HUD_LOG_ENABLED": "1"}
    env = os.environ.copy()
    env["DEVELOPER_DIR"] = args.developer_dir
    command = ["xcrun", "devicectl", "device", "process", "launch", "--device", args.device,
        "--console", "--terminate-existing", "--json-output", str(raw / "launch-result.json"),
        "--environment-variables", json.dumps(environment), "--", "fr.pieper.turbomiette", *flags]
    start = time.time()
    stopped_by_collector = False
    print(json.dumps({"track": args.track, "durationRequested": args.seconds,
        "output": str(output), "action": "launch physical iPad app with Metal HUD console"}), flush=True)
    with (raw / "console.log").open("w") as console:
        process = subprocess.Popen(command, env=env, stdout=console, stderr=subprocess.STDOUT)
        try:
            process.wait(timeout=args.seconds)
        except subprocess.TimeoutExpired:
            stopped_by_collector = True
        finally:
            if process.poll() is None:
                # Documented devicectl console behavior: the signal is forwarded
                # to the remote application attached to this exact client.
                process.send_signal(signal.SIGTERM)
                try:
                    process.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    # Do not escalate to a blanket process kill or infer a PID.
                    print("Console did not finish after SIGTERM; inspect the launch result before any targeted follow-up.", flush=True)
    end = time.time()
    console_text = (raw / "console.log").read_text(errors="replace")
    hud_lines = [line for line in console_text.splitlines() if "metal-HUD:" in line]
    (output / "application.log").write_text("\n".join(hud_lines) + ("\n" if hud_lines else ""))
    # A process ID is recorded only if it appears in the app's own console
    # prefix. The raw devicectl launch result remains available locally for an
    # independent identity check; an unavailable PID stays null.
    pids = sorted({int(match.group(1)) for line in hud_lines
        if (match := re.search(r"TurboMiette\[(\d+):\d+\]", line))})
    metadata = {"track": args.track, "bundleIdentifier": info["CFBundleIdentifier"],
        "buildVersion": info.get("CFBundleVersion"), "appVersion": info.get("CFBundleShortVersionString"),
        "executableSHA256": args.installed_executable_sha256 or local_executable_hash,
        "localExecutableSHA256AtLaunch": local_executable_hash,
        "binaryProvenance": "Previously captured hash of the installed build, explicitly supplied by the operator" if args.installed_executable_sha256 else "Hash of the supplied local physical-device build at launch; installation identity must be established separately",
        "arguments": flags, "environment": environment, "pid": pids[0] if len(pids) == 1 else None,
        "observedHUDProcessIDs": pids, "startUnix": start, "endUnix": end,
        "exitCode": process.returncode, "durationRequested": args.seconds,
        "terminationRequestedByCollector": stopped_by_collector, "consoleExited": process.poll() is not None,
        "metalHUD": True, "metalHUDLogging": True, "hudLogRows": len(hud_lines),
        "scope": "Physical iPad native application; automated demo driver. Capture includes launch/countdown and any result screen reached; no offscreen renderer or simulator.",
        "redaction": "Only Metal HUD lines copied from private local console into this evidence folder"}
    (output / "metadata.json").write_text(json.dumps(metadata, indent=2) + "\n")
    print(json.dumps({"track": args.track, "hudLogRows": len(hud_lines), "pid": metadata["pid"],
        "exitCode": process.returncode, "consoleExited": metadata["consoleExited"],
        "wallSeconds": end - start, "output": str(output)}, indent=2), flush=True)
    if not metadata["consoleExited"] or not hud_lines:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
