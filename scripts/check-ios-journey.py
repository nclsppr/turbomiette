"""Run one complete XCUITest. Only a verified simulator Metal XPC loss permits a second attempt."""
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import time
import uuid

diagnostics = runpy.run_path(str(Path(__file__).with_name("summarize-ios-termination.py")))
collect = diagnostics["collect"]
verified_metal_xpc = diagnostics["verified_metal_xpc"]
SIMCTL = ["xcrun", "simctl"]
PROOF = Path(".build/ui-proof")
COUNTS = ("result", "passedTests", "failedTests", "skippedTests", "totalTestCount")


def matches_xctest_failure(test, log, pid):
    lines = log.splitlines()
    errors = [i for i, line in enumerate(lines) if "error:" in line.lower()]
    if len(errors) != 1:
        return False
    index = errors[0]
    case = f"-[TurboMietteUITests.TurboMietteUITests {test}]"
    _, prefix, message = lines[index].partition(f"error: {case} : ")
    if not prefix:
        return False
    if message.startswith(f"Failed to get matching snapshots: Lost connection to the application (pid {pid})."):
        return True

    # Xcode can report the PID on the last operation instead of the error.
    # Never borrow it from a previous app launch, test or unrelated action.
    start = next((i for i in reversed(range(index)) if lines[i].startswith("Test Case ")), None)
    if start is None or lines[start] != f"Test Case '{case}' started.":
        return False
    operations = [match[1] for line in lines[start+1:index]
                  if (match := re.fullmatch(r"\s*t =\s*\d+\.\d+s\s+(.+)", line))]
    if test == "testHouseCupRebuildsTheCourseForTheSecondRoom" and message == "fr.pieper.turbomiette crashed":
        # The crash may arrive after XCTest has started its own teardown.
        while operations and operations[-1] in ("Tear Down", "Interface orientation changed to Portrait"):
            operations.pop()
        return operations[-2:] == ["Added attachment named 'Coupe-deuxieme-circuit-duel'",
                                   f"Terminate fr.pieper.turbomiette:{pid}"]
    if (test == "testCockpitSwitchPauseAndNavigationOnAllSixTracks"
            and message == 'Failed to determine hittability of "resumeButton" Button: '
                           'Activation point invalid and no suggested hit points based on element frame'):
        return operations[-2:] == ['Find the "resumeButton" Button',
                                   f"Requesting snapshot of accessibility hierarchy for app with pid {pid}"]
    return False


def metal_disconnect(test, log, diagnostic, incidents):
    # An unrelated crash on a shared host must never turn an assertion into a retry.
    if len(incidents) != 1 or None in incidents:
        return False
    proc, pid, _ = next(iter(incidents))
    return (proc == "TurboMiette" and type(pid) is int and pid > 0
            and matches_xctest_failure(test, log, pid) and verified_metal_xpc(diagnostic))


def run_xcode(command, log):
    # Keep the live CI console, including when a simulator hangs.
    with log.open("wb") as output, subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as proc:
        for line in proc.stdout:
            output.write(line)
            sys.stdout.buffer.write(line)
        return proc.wait()


def journey(udid, build, retry=False):
    test = os.environ["TEST_NAME"]
    bundle = build / "modes.xcresult"
    log = build / "ui.log"
    build.mkdir(parents=True, exist_ok=True)
    PROOF.mkdir(parents=True, exist_ok=True)
    started = time.time()
    command = ["xcodebuild", "-project", "TurboMiette.xcodeproj", "-scheme", "TurboMiette",
               "-configuration", "Debug", "-destination", f"platform=iOS Simulator,id={udid}",
               "-derivedDataPath", ".build/ui", "-resultBundlePath", str(bundle),
               "-jobs", "2", "-parallel-testing-enabled", "NO",
               "-maximum-concurrent-test-simulator-destinations", "1",
               f"-only-testing:TurboMietteUITests/TurboMietteUITests/{test}",
               "CODE_SIGNING_ALLOWED=NO", "test"]
    status = run_xcode(command, log)

    tool = ["xcrun", "xcresulttool"]
    exported = subprocess.run([*tool, "export", "diagnostics", "--path", bundle,
                               "--output-path", build / "ui-diagnostics"]).returncode == 0
    report, incidents = collect(build, udid, started)
    details = json.dumps(report, indent=2)
    (PROOF / "diagnostic.json").write_text(details + "\n")
    print(details, flush=True)
    summary = json.loads(subprocess.check_output([*tool, "get", "test-results", "summary", "--path", bundle]))
    clean = {k: summary.get(k) for k in COUNTS}
    values = tuple(clean.values())
    clean.update(device="iPhone 18 Pro (Simulator)", os="iOS " + os.environ["IOS_RUNTIME"],
                 revision=os.environ["GITHUB_SHA"], test=test, attempt=2 if retry else 1)
    (PROOF / "summary.json").write_text(json.dumps(clean, indent=2) + "\n")
    images = build / "ui-images"
    subprocess.run([*tool, "export", "attachments", "--filter", "*.png", "--path", bundle,
                    "--output-path", images], check=True)
    for image in images.rglob("*.png"):
        shutil.copy(image, PROOF)

    if (status == 0 and values == ("Passed", 1, 0, 0, 1) and not summary.get("testFailures")
            and not report["crashes"] and not report["jetsam"]):
        return True
    if (not retry and status == 65 and exported and values == ("Failed", 0, 1, 0, 1)
            and len(summary.get("testFailures", [])) <= 1
            and metal_disconnect(test, log.read_text(errors='replace'), report, incidents)):
        return False
    raise SystemExit(f"Échec du parcours iOS (xcodebuild {status}) {clean}")


def main():
    udid = os.environ["IOS_UDID"]
    if journey(udid, Path(".build")):
        return
    print("::warning::Rupture XPC du pilote Metal 102 confirmée. Un seul nouvel essai sur un iPhone vierge.", flush=True)
    # Retain both sets of filtered evidence. Never upload raw diagnostics or logs.
    first = PROOF / "initial"
    first.mkdir()
    for path in list(PROOF.iterdir()):
        if path.is_file():
            path.rename(first / path.name)
    runtime = "com.apple.CoreSimulator.SimRuntime.iOS-" + os.environ["IOS_RUNTIME"].replace(".", "-")
    device = os.environ["IOS_DEVICE_TYPE"]
    if not device:
        raise SystemExit("Modèle de simulateur inconnu")
    # Release the interrupted simulator only if the job booted it.
    if os.environ.get("IOS_WAS_COLD") == "True":
        subprocess.run([*SIMCTL, "shutdown", udid], check=True)
    created = subprocess.check_output([*SIMCTL, "create", "Turbo Miette XPC", device, runtime], text=True)
    fresh = str(uuid.UUID(created.strip())).upper()
    if fresh == udid:
        raise SystemExit("Le simulateur de reprise doit être neuf")
    try:
        subprocess.run([*SIMCTL, "bootstatus", fresh, "-b"], check=True, timeout=300)
        journey(fresh, Path(".build/replay"), retry=True)
    finally:
        subprocess.run([*SIMCTL, "shutdown", fresh])
        subprocess.run([*SIMCTL, "delete", fresh], check=True)


if __name__ == "__main__":
    main()
