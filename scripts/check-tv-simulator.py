"""Capture both tvOS cameras. Only a proven Metal XPC loss permits replaying a view."""
from contextlib import contextmanager
import json
import math
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tempfile
import time
import uuid

diagnostics = runpy.run_path(str(Path(__file__).with_name("summarize-ios-termination.py")))
SIMCTL = ["xcrun", "simctl"]
PROOF = Path(".build/tv-proof")
RACING = "TM_PROFILE track=breakfast phase=racing "
SAMPLE = re.compile(
    r"TM_PROFILE track=breakfast phase=(countdown|racing) fps=(\d+\.\d+) "
    r"p95_ms=(\d+\.\d+) footprint_mib=(-1|\d+) thermal=(\d+) p99_ms=(\d+\.\d+)"
)
WARM_WINDOWS = 2
DISPLAY_TIMEOUT = 60


def scene_windows(text):
    """EnduranceProfile emits a phase at the end of each ~10 s of scene updates."""
    windows = []
    ready = racing = False
    # The last line may still be in flight when polling the console.
    for line in text.split("\n")[:-1]:
        if line == "TM_PROFILE_READY":
            if ready:
                raise ValueError("redémarrage pendant le relevé")
            ready = True
        if not line.startswith("TM_PROFILE "):
            continue
        record = SAMPLE.fullmatch(line)
        if not ready or not record:
            raise ValueError("relevé absent, incomplet ou hors de la course de référence")
        phase, fps, p95, memory, thermal, p99 = record.groups()
        fps, p95, p99 = map(float, (fps, p95, p99))
        if not (0 < fps < math.inf and 0 < p95 <= p99 < math.inf):
            raise ValueError("cadence ou intervalles invalides")
        if racing and phase != "racing":
            raise ValueError("nouveau départ pendant le relevé")
        # The opening window includes the countdown. A slow simulator may
        # still be counting down at its end. Only count windows bracketed
        # by two racing samples as warm, without averaging percentiles.
        period = "startup" if not windows else ("warm" if racing else "transition")
        windows.append(dict(period=period, phaseAtEnd=phase, fps=fps, p95_ms=p95, p99_ms=p99,
                            footprint_mib=None if memory == "-1" else int(memory), thermal=int(thermal)))
        racing = phase == "racing"
    return windows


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


def screenshot(device, path, timeout):
    try:
        subprocess.run([*SIMCTL, "io", device, "screenshot", path], check=True, timeout=timeout)
        # Reject empty or truncated captures even if simctl exited successfully.
        with path.open("rb") as png:
            if png.read(16) != b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR":
                return False
            png.seek(-12, 2)
            return png.read() == b"\0\0\0\0IEND\xaeB\x60\x82"
    except (OSError, subprocess.SubprocessError):
        return False


def display_ready(device):
    # bootstatus does not guarantee that the virtual display can serve a
    # capture. Prime it before launching the game, outside the proof directory.
    deadline = time.monotonic() + DISPLAY_TIMEOUT
    with tempfile.TemporaryDirectory() as directory:
        while time.monotonic() < deadline:
            path = Path(directory) / f"{uuid.uuid4()}.png"
            if screenshot(device, path, max(0.01, deadline - time.monotonic())):
                return True
            remaining = deadline - time.monotonic()
            if remaining > 0:
                time.sleep(min(1, remaining))
    return False


def write_diagnostic(output, camera, evidence, report):
    data = json.dumps({**report, "capture": evidence}, indent=2) + "\n"
    (output / f"{camera}-diagnostic.json").write_text(data)
    # Preserve the historical first-failure path for artifact readers.
    first = output / "diagnostic.json"
    if not first.exists():
        first.write_text(data)


def capture(device, bundle, camera, output, runtime, model):
    probe = time.monotonic()
    available = display_ready(device)
    timing = {"displayReady": available, "displayProbeSeconds": round(time.monotonic() - probe, 3)}
    if not available:
        write_diagnostic(output, camera, {"camera": camera, **timing}, {})
        print(f"::error::Vue {camera} — affichage du simulateur indisponible avant le lancement.")
        return "failed"
    log = output / f"{camera}.log"
    started = time.time()
    with log.open("wb") as console:
        process = subprocess.Popen([*SIMCTL, "launch", "--console", device, bundle,
                                    "--race", "--demo", "--endurance", f"--{camera}"],
                                   stdout=console, stderr=subprocess.STDOUT)
        launch = time.monotonic()
        deadline = launch + 240
        timed_out = False
        windows = []
        complete = False
        problem = None
        ready_at = None
        observed = []
        milestones = {}
        while True:
            # Read once more if the app exited between polls. Never count a
            # closed console as proof of a live race, even with all the windows.
            closed = process.poll() is not None
            text = log.read_text(errors="replace")
            now = time.monotonic()
            elapsed = round(now - launch, 3)
            lines = text.split("\n")[:-1]
            if ready_at is None and "TM_PROFILE_READY" in lines:
                ready_at = elapsed
            if ready_at is not None:
                for key in ("half-window", "sample-start"):
                    if f"TM_STAGE {key}" in lines:
                        milestones.setdefault(key, elapsed)
            try:
                windows = scene_windows(text)
            except ValueError as exc:
                problem = str(exc)
                break
            observed.extend([elapsed] * (len(windows) - len(observed)))
            timed_out = now >= deadline
            if closed or timed_out:
                break
            # Sample before simctl io can affect frame times. In the seeded
            # kitchen demo this is around 30 s, before the first finish.
            if sum(row["period"] == "warm" for row in windows) >= WARM_WINDOWS:
                complete = True
                break
            time.sleep(1)
        # A race sample can outlive its app. simctl io can successfully
        # photograph the tvOS home screen after the game has exited.
        before = process.poll()
        capture_start = time.monotonic()
        captured = screenshot(device, output / f"{camera}.png", DISPLAY_TIMEOUT)
        capture_end = time.monotonic()
        after = process.poll()
        stopped = subprocess.run([*SIMCTL, "terminate", device, bundle], capture_output=True, text=True)
        process.wait(timeout=30)
    text = log.read_text(errors="replace")
    print(text, flush=True)
    timing.update(readyObservedSeconds=ready_at, windowObservedSeconds=observed,
                  milestoneObservedSeconds=milestones,
                  secondsToCapture=round(capture_start - launch, 3), captureSeconds=round(capture_end - capture_start, 3))
    if captured and complete and before is None and after is None and stopped.returncode == 0 and RACING in text:
        profile = dict(platform="tvOS Simulator", runtime=runtime, model=model,
                       camera=camera, track="breakfast", metric="scene updates",
                       targetWindowSeconds=10, windows=windows, **timing)
        (output / f"{camera}-profile.json").write_text(json.dumps(profile, indent=2) + "\n")
        return "passed"
    if stopped.stderr:
        print(stopped.stderr, file=sys.stderr)
    interrupted = before is not None or after is not None or stopped.returncode != 0
    report, incidents = diagnostics["collect"](output, device, started, tv=True, wait_for_report=interrupted)
    evidence = {
        "camera": camera, "racing": RACING in text, "timedOut": timed_out,
        "windowsBeforeCapture": windows, "captured": captured, **timing,
        "consoleExitBeforeCapture": before, "consoleExitAfterCapture": after,
        "terminateExit": stopped.returncode,
    }
    write_diagnostic(output, camera, evidence, report)
    if (captured and not problem and not timed_out and stopped.returncode != 0
            and "found nothing to terminate" in stopped.stderr
            and metal_disconnect(bundle, text, report, incidents)):
        return "metal-xpc"
    if problem:
        reason = problem
    elif timed_out:
        reason = "délai de relevé dépassé"
    elif before is not None and not windows and ready_at is not None:
        stage = ("pendant le calcul du premier relevé" if "sample-start" in milestones else
                 "après cinq secondes de scène" if "half-window" in milestones else
                 "après le premier signal de scène")
        reason = f"console fermée {stage}, aucun relevé complet"
    elif RACING not in text:
        reason = "aucun relevé de course"
    elif before is not None:
        reason = "console du jeu déjà fermée avant la capture"
    elif after is not None:
        reason = "console du jeu fermée pendant la capture"
    elif not captured:
        reason = "capture absente ou incomplète"
    else:
        reason = "arrêt du jeu non confirmé par simctl après la capture"
    print(f"::error::Vue {camera} — {reason}.")
    return "failed"


@contextmanager
def simulator(runtime, model, app, used):
    created = subprocess.check_output([*SIMCTL, "create", f"Turbo Miette TV {uuid.uuid4()}",
                                       model, runtime], text=True).strip()
    device = str(uuid.UUID(created)).upper()
    if device in used:
        raise SystemExit("Le simulateur doit être neuf")
    used.add(device)
    try:
        subprocess.run([*SIMCTL, "bootstatus", device, "-b"], timeout=300, check=True)
        subprocess.run([*SIMCTL, "install", device, app], check=True)
        yield device
    finally:
        subprocess.run([*SIMCTL, "shutdown", device])
        subprocess.run([*SIMCTL, "delete", device], check=True)


def main(runtime, model, app, bundle):
    used = set()
    for attempt in (1, 2):
        (PROOF / "model.txt").write_text(f"{runtime} {model}\n")
        results = {}
        pending = ["overview", "cockpit"]
        # Never test the next camera on a simulator that lost the game.
        # Isolation cannot turn the first failure into a pass.
        while pending:
            with simulator(runtime, model, app, used) as device:
                while pending:
                    camera = pending.pop(0)
                    results[camera] = capture(device, bundle, camera, PROOF, runtime, model)
                    if results[camera] != "passed":
                        break
        if all(status == "passed" for status in results.values()):
            return
        if attempt == 2 or sorted(results.values()) != ["metal-xpc", "passed"]:
            raise SystemExit(f"Échec du contrôle tvOS {results}")
        camera = next(key for key, value in results.items() if value == "metal-xpc")
        print(f"::warning::Rupture XPC Metal 102 en vue {camera}. Reprise des deux vues sur une Apple TV vierge.")
        initial = PROOF / "initial"
        initial.mkdir()
        for path in list(PROOF.iterdir()):
            if path.is_file() and path.name != "runtimes.json":
                path.rename(initial / path.name)


if __name__ == "__main__":
    main(*sys.argv[1:])
