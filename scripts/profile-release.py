#!/usr/bin/env python3
"""Measure a real Apple Release app running repeated three-stage demo cups."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import selectors
import signal
import statistics
import subprocess
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("app", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--device", help="CoreDevice identifier for the already installed iPad build")
parser.add_argument("--seconds", type=int, default=900)
parser.add_argument("--cockpit", action="store_true")
parser.add_argument("--promenade", action="store_true", help="Drive the square, forest and Christmas garden")
# Previous invocations can continue to opt out explicitly. The overlay is now
# off by default because its layer teardown crashes on macOS 27.3.
overlay = parser.add_mutually_exclusive_group()
overlay.add_argument("--metal-hud", dest="metal_hud", action="store_true",
                     help="Record presentation intervals with the Metal overlay on a physical iPad")
overlay.add_argument("--no-metal-hud", dest="metal_hud", action="store_false",
                     help=argparse.SUPPRESS)
parser.set_defaults(metal_hud=False)
args = parser.parse_args()
if args.metal_hud and not args.device:
    parser.error("Use Instruments Metal System Trace for Mac presentation timing. The Metal HUD can crash during scene transitions on macOS 27.3.")
args.output.mkdir(parents=True, exist_ok=True)
app = args.app.resolve()
entry = app / ("Info.plist" if args.device else "Contents/Info.plist")
info = plistlib.loads(entry.read_bytes())
if info.get("CFBundleIdentifier") != "fr.pieper.turbomiette":
    parser.error("Expected the Turbo Miette app")
binary = (app if args.device else app / "Contents/MacOS") / info["CFBundleExecutable"]
flags = ["--race", "--demo", "--promenade-cup" if args.promenade else "--house-cup", "--endurance", "-soundEnabled", "NO",
         "-raceCameraMode", "cockpit" if args.cockpit else "overview"]
env = os.environ.copy()
env.setdefault("DEVELOPER_DIR", "/Applications/Xcode.app/Contents/Developer")
hud = dict.fromkeys(("MTL_HUD_ENABLED", "MTL_HUD_LOG_ENABLED"), "1" if args.metal_hud else "0")
if args.device:
    cmd = ["xcrun", "devicectl", "device", "process", "launch", "--device", args.device,
           "--console", "--terminate-existing", "--environment-variables", json.dumps(hud),
           "--", info["CFBundleIdentifier"], *flags]
else:
    cmd = [str(binary), *flags]
    env.update(hud)

t0 = time.monotonic()
samples, hud_rows = [], 0
first = None
proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT, env=env, bufsize=0)
assert proc.stdout
selector = selectors.DefaultSelector()
selector.register(proc.stdout, selectors.EVENT_READ)
pending = b""
try:
    with (args.output / "metal.log").open("w") as metal:
        while time.monotonic() - t0 < args.seconds and proc.poll() is None:
            if not selector.select(timeout=1):
                continue
            block = os.read(proc.stdout.fileno(), 65536)
            if not block:
                break
            lines = (pending + block).split(b"\n")
            pending = lines.pop()
            for data in lines:
                line = data.decode(errors="replace")
                if "metal-HUD:" in line and re.search(r"metal-HUD:\s*\d+,", line):
                    hud_rows += 1
                    metal.write(line[line.index("metal-HUD:"):] + "\n")
                if "TM_PROFILE_READY" in line and first is None:
                    first = round(time.monotonic() - t0, 3)
                match = re.search(r"TM_PROFILE track=(\S+) phase=(\S+) fps=([\d.]+) p95_ms=([\d.]+) footprint_mib=(-?\d+) thermal=(\d+)", line)
                if match:
                    track, phase, fps, p95, mem, thermal = match.groups()
                    samples.append(dict(wallSeconds=round(time.monotonic()-t0, 2), track=track, phase=phase,
                                        fps=float(fps), p95_ms=float(p95), footprintMiB=int(mem), thermal=int(thermal)))
                    p99 = re.search(r"p99_ms=([\d.]+)", line)
                    if p99:
                        samples[-1]["p99_ms"] = float(p99.group(1))
                    if len(samples) in (1, 5) or len(samples) % 12 == 0:
                        print(samples[-1], flush=True)
finally:
    premature_exit = proc.poll()
    if proc.poll() is None:
        proc.send_signal(signal.SIGTERM)
        try:
            proc.wait(timeout=12)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
    selector.close()

result = dict(platform="iPadOS" if args.device else "macOS", camera="cockpit" if args.cockpit else "overview",
              cup="promenade" if args.promenade else "house", requestedSeconds=args.seconds, prematureExitCode=premature_exit, metalHudEnabled=args.metal_hud,
              executableSHA256=hashlib.sha256(binary.read_bytes()).hexdigest(),
              durationSeconds=round(time.monotonic()-t0, 2), launchToFirstSceneUpdateSeconds=first,
              metalHudRows=hud_rows, samples=samples)
if samples:
    result.update(medianSceneFPS=statistics.median(s["fps"] for s in samples),
                  maxFootprintMiB=max(s["footprintMiB"] for s in samples),
                  worstThermalState=max(s["thermal"] for s in samples))
(args.output / "measurements.json").write_text(json.dumps(result, indent=2) + "\n")
if not samples:
    raise SystemExit("No scene-update samples were collected.")
if premature_exit is not None or result["durationSeconds"] + 1 < args.seconds:
    raise SystemExit(f"The app stopped after {result['durationSeconds']} s of {args.seconds} requested (exit {premature_exit}).")
