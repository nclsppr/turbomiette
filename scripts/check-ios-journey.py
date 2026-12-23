"""Run one complete XCUITest. Replay once on a verified simulator or XCTest interruption."""
from contextlib import nullcontext
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import runpy
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import uuid

diagnostics = runpy.run_path(str(Path(__file__).with_name("summarize-ios-termination.py")))
display = runpy.run_path(str(Path(__file__).with_name("simulator-display.py")))
collect = diagnostics["collect"]
verified_metal_xpc = diagnostics["verified_metal_xpc"]
SIMCTL = ["xcrun", "simctl"]
PROOF = Path(".build/ui-proof")
RELEASED = b"released:"
JOURNEY_EXPIRY = "Délai partagé de 27 minutes épuisé"
COUNTS = ("result", "passedTests", "failedTests", "skippedTests", "totalTestCount")
TRIAL = "testSelectTimeTrialAndDriveFromTheCircuitMenu"
SEASON = "testSeasonFinishesOnThreeSpecialLayouts"
HOUSE = "testHouseCupRebuildsTheCourseForTheSecondRoom"
PROMENADE = "testPromenadeCupFinishesInTheChristmasGarden"
CAMERAS = "testCockpitSwitchPauseAndNavigationOnAllSixTracks"
CAMERA_HOME = "testCockpitSwitchPauseAndNavigationAtHome"
CAMERA_OUTDOORS = "testCockpitSwitchPauseAndNavigationOutdoors"
CAMERA_TRACKS = {CAMERAS: range(6), CAMERA_HOME: range(3), CAMERA_OUTDOORS: range(3, 6)}
LESSON = "testEnglishCollectionOffersAnInteractiveSoloLesson"


def camera_menu_indices(directory):
    # A rotation during app.launch() is not evidence that the menu appeared.
    # Report only observed indices, never infer success or replay eligibility.
    indices = set()
    for path in directory.rglob("StandardOutputAndStandardError-fr.pieper.turbomiette.txt"):
        with path.open(errors="replace") as stream:
            for line in stream:
                if match := re.fullmatch(r"TM_CAMERA_MENU_ACTIVE=([0-5])\n?", line):
                    indices.add(int(match[1]))
    return sorted(indices)


def captured_app_pid(directory, camera_log=""):
    # Only the app stream exported from this xcresult can supply a PID
    # when XCTest omits it. Never search the host log or publish the stream.
    streams = list(directory.rglob("StandardOutputAndStandardError-fr.pieper.turbomiette.txt"))
    if len(streams) != 1:
        return None
    prefix = re.compile(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{4})? "
                        r"TurboMiette\[(\d+):\d+\]")
    try:
        with streams[0].open(errors="replace") as stream:
            pids = {int(m[1]) for line in stream if (m := prefix.match(line))}
    except (OSError, ValueError):
        return None
    # A six-circuit stream can contain earlier launches. Only a PID whose
    # termination XCTest recorded may be excluded, never simply take the last.
    if camera_log:
        for match in re.finditer(r"^\s*t =\s*\d+\.\d+s\s+Terminate fr\.pieper\.turbomiette:(\d+)$",
                                 camera_log, re.MULTILINE):
            pids.discard(int(match[1]))
    return pids.pop() if len(pids) == 1 else None


def waiting_for_first_podium(operations):
    launch = "Launch fr.pieper.turbomiette"
    wait = 'Waiting 240.0s for "nextRoundButton" Button to exist'
    check = 'Checking existence of `"nextRoundButton" Button`'
    if operations.count(launch) != 1 or operations.count(wait) != 1:
        return False
    before = operations[:operations.index(wait)]
    if launch not in before or before[-2:] != ['Checking existence of `"COUPE 1/3" StaticText`',
                                              'Checking existence of `"racerHUD-player1" Any`']:
        return False
    if any(op.startswith("Terminate ") for op in before):
        return False
    # A driver disconnect can rotate the display back to portrait while
    # XCTest continues polling the very same button.
    polling = operations[len(before)+1:]
    allowed = {check, 'Checking `Expect predicate `existsNoRetry == 1` for object "nextRoundButton" Button`',
               "Capturing element debug description", "Interface orientation changed to Portrait"}
    return check in polling and all(op in allowed for op in polling)


TIMED_EVENT = re.compile(r"\s*t =\s*(\d+\.\d+)s\s+(.+)")


def cup_steps(lines):
    # Keep the markers interleaved with XCTest so that an early release cannot pass.
    steps = []
    for line in lines:
        if match := TIMED_EVENT.fullmatch(line):
            steps.append(match[2])
        elif line.strip().startswith("TM_CUP"):
            steps.append(line.strip())
    return steps


def interrupted_square_round(lines, events, capture_time):
    steps = cup_steps(lines)
    launch = "Launch fr.pieper.turbomiette"
    if [op for op in steps if op.startswith(("Launch ", "Terminate ", "Tap ", "Added attachment "))] != [launch]:
        return False
    markers = [f"TM_CUP round=1 step={step}" for step in ("opening", "frame", "hud", "release")]
    if [op for op in steps if op.startswith("TM_CUP")] != markers:
        return False
    start = steps.index(markers[0])
    if launch not in steps[:start] or steps[start+1] != markers[1]:
        return False
    title = re.fullmatch(r'Waiting (\d+\.\d+)s for "PELLE POSITION" StaticText to exist', steps[start+2])
    if not title or not 0 < float(title[1]) <= 45:
        return False
    lookup = 'Checking existence of `"PELLE POSITION" StaticText`'
    allowed = {lookup, 'Checking `Expect predicate `existsNoRetry == 1` for object "PELLE POSITION" StaticText`',
               "Capturing element debug description"}
    tail = [lookup, 'Checking existence of `"COUPE 1/3" StaticText`', 'Checking existence of `"racerHUD-player1" Any`',
            *markers[2:], "Interface orientation changed to Portrait"]
    return (steps[-len(tail):] == tail and all(op in allowed for op in steps[start+3:-len(tail)])
            and during(events, capture_time, -2, -1))


def interrupted_forest_round(lines, events, capture_time):
    # The second Promenade race waits for the engine without polling the UI.
    # Only accept a driver loss between the forest HUD and the return to
    # portrait, before XCTest even queries the second podium.
    ops = [op for _, op in events]
    hud = 'Checking existence of `"racerHUD-player1" Any`'
    round_two = 'Checking existence of `"COUPE 2/3" StaticText`'
    if ops[-3:] != [round_two, hud, "Interface orientation changed to Portrait"]:
        return False
    steps = cup_steps(lines)
    markers = [f"TM_CUP round=2 step={step}" for step in ("opening", "frame", "hud", "release")]
    if [op for op in steps if op.startswith("TM_CUP round=2 ")] != markers:
        return False
    if steps[-5:] != [round_two, hud, *markers[2:], "Interface orientation changed to Portrait"]:
        return False
    # The first scene update and the title share a 45 s deadline.
    forest = [op for op in ops if op.startswith("Waiting ") and '"MIETTES EN SOUS-BOIS"' in op]
    if len(forest) != 1 or steps[steps.index(markers[0]):steps.index(forest[0])] != markers[:2]:
        return False
    title = re.fullmatch(r'Waiting (\d+\.\d+)s for "MIETTES EN SOUS-BOIS" StaticText to exist', forest[0])
    if not title or not 0 < float(title[1]) <= 45:
        return False
    milestones = ["Launch fr.pieper.turbomiette", 'Checking existence of `"COUPE 1/3" StaticText`', hud,
                  "Added attachment named 'Promenade-podium-1'", 'Tap "nextRoundButton" Button',
                  "Synthesize event", forest[0], round_two, hud]
    actions = ("Launch ", "Terminate ", "Tap ", "Added attachment named ", 'Checking existence of `"COUPE ')
    if [op for op in ops if op in milestones or op.startswith(actions)] != milestones:
        return False
    return during(events, capture_time, -2, -1)


def interrupted_pause_tap(events, capture_time):
    # The simulator may vanish while XCTest waits for the game to idle.
    # Require the first camera launch, both monitoring failures, then only
    # XCTest's own retries on that same control, with no delivered tap.
    ops = [op for _, op in events]
    if [op for op in ops if op.startswith(("Launch ", "Terminate "))] != ["Launch fr.pieper.turbomiette"]:
        return False
    tap = 'Tap "pauseButton" Button'
    idle = "Wait for fr.pieper.turbomiette to idle"
    find = 'Find the "pauseButton" Button'
    if ops.count(tap) != 1:
        return False
    start = ops.index(tap)
    tail = [tap, idle, "Unable to monitor event loop", "Unable to monitor animations", find,
            "Interface orientation changed to Portrait", find + " (retry 1)", find + " (retry 2)"]
    for attempt in (2, 3):
        tail.extend([f"Retrying `{tap}` (attempt #{attempt})", idle, find])
    return (ops[start:] == tail and "Added attachment named 'Cockpit-cuisine'" in ops[:start]
            and during(events, capture_time, start, start + 6))


def interrupted_resume(events, capture_time):
    # XCTest can report an ordinary failed isHittable assertion after losing
    # the app. Require its IPS timestamp *inside* the failed lookup. The
    # xcresult stream identifies the launch only if there was just one.
    ops = [op for _, op in events]
    find = 'Find the "resumeButton" Button'
    if ops.count(find) != 2 or ops[-1] != find:
        return False
    start = ops.index(find)
    before = ops[:start]
    if (before.count("Launch fr.pieper.turbomiette") != 1 or any(op.startswith("Terminate ") for op in before)
            or 'Tap "pauseCameraButton" Button' not in before
            or before[-1] != 'Checking existence of `"resumeButton" Button`'):
        return False
    # Accept only the system's own retries, including rotation when the
    # home screen reappears. A swipe, tap or other action ends the window.
    lookups = ops[start+1:-1]
    scroll = "Checking existence of `ScrollView (First Match)`"
    if find + " (retry 1)" not in lookups:
        return False
    for op in lookups:
        if op.startswith("Interface orientation changed to "):
            continue
        if re.sub(r" \(retry \d+\)$", "", op) not in (find, scroll):
            return False
    return during(events, capture_time, start, -1)


def during(events, capture_time, start, stop):
    try:
        origin = datetime.strptime(events[0][1], "Start Test at %Y-%m-%d %H:%M:%S.%f")
        crash = datetime.strptime(capture_time, "%Y-%m-%d %H:%M:%S.%f %z")
        # Subtract datetimes before converting to seconds. Subtracting two
        # epoch floats can move a crash on the excluded boundary inside.
        elapsed = (crash - origin.astimezone(timezone.utc)).total_seconds()
    except (TypeError, ValueError, OverflowError, OSError):
        return False
    return float(events[start][0]) <= elapsed < float(events[stop][0])


def interrupted_season_title(events, capture_time):
    # A missing title alone is a game failure. Only consider a disconnect
    # during the first title query after the three captured podiums.
    ops = [op for _, op in events]
    launch = "Launch fr.pieper.turbomiette"
    if [op for op in ops if op.startswith(("Launch ", "Terminate "))] != [launch]:
        return False
    milestones = [launch, "Added attachment named 'Saison-podium-1'", "Added attachment named 'Saison-podium-2'",
                  'Checking existence of `"SAISON 3/3" StaticText`',
                  'Waiting 240.0s for "playAgainButton" Button to exist']
    if [op for op in ops if op in milestones] != milestones:
        return False
    title = 'Checking existence of `"La coupe des flocons" StaticText`'
    tail = ['Checking existence of `"playAgainButton" Button`',
            'Checking existence of `"specialRaceResult" Any`', 'Checking existence of `"newAchievements" Any`',
            "Added attachment named 'Saison-podium-3'", title, "Interface orientation changed to Portrait",
            title + " (retry 1)", title + " (retry 2)"]
    if ops[-len(tail):] != tail or ops.count(title) != 1:
        return False
    return during(events, capture_time, -4, -2)


def interrupted_lesson(events, capture_time):
    # A timeout on lessonStep alone could mean the steering stopped working.
    # Require the actual Left input, polling for step 2 and a return to the
    # home screen while XCTest keeps looking for the very same step.
    ops = [op for _, op in events]
    lifecycle = [op for op in ops if op.startswith(("Launch ", "Terminate "))]
    if lifecycle != ["Launch fr.pieper.turbomiette"]:
        return False
    press = 'Press "Left" Button for 0.2 seconds'
    if ops.count(press) != 1:
        return False
    at = ops.index(press)
    idle = "Wait for fr.pieper.turbomiette to idle"
    gesture = ['Find the "lessonStep" Any', 'Checking existence of `"LESSON" StaticText`',
               press, idle, 'Find the "Left" Button', 'Check for interrupting elements affecting "Left" Button',
               "Synthesize event", idle]
    tutorial = 'Tap "tutorialButton" Button'
    begin = at-2
    if (begin < 0 or ops[begin:begin+len(gesture)] != gesture or tutorial not in ops[:begin]
            or ops.index(tutorial) <= ops.index(lifecycle[0])):
        return False

    check = 'Checking `Expect predicate `value == "2"` for object "lessonStep" StaticText`'
    portrait = "Interface orientation changed to Portrait"
    dump = "Capturing element debug description"
    start = begin+len(gesture)
    polls = ops[start:]
    # Immediately after the first check, the display turns to portrait
    # and the previously typed label disappears from the app hierarchy.
    first = [check, 'Find the "lessonStep" StaticText', dump, portrait]
    missing = [check, 'Find the "lessonStep" Any', dump]
    if polls[:len(first)] != first or not polls[len(first):]:
        return False
    rest = polls[len(first):]
    if rest != missing * (len(rest)//len(missing)):
        return False
    # Only from injection of the button press to the first poll after
    # the rotation. A later crash cannot excuse a stalled lesson.
    return during(events, capture_time, begin+gesture.index("Synthesize event"), start+len(first))


def interrupted_camera_wait(events, capture_time, pid):
    # The test launches a new process per circuit. All earlier instances
    # must have exited explicitly, with no termination of this instance.
    ops = [op for _, op in events]
    launch = "Launch fr.pieper.turbomiette"
    lifecycle = [op for op in ops if op.startswith(("Launch ", "Terminate "))]
    if len(lifecycle) % 2 != 1 or any(op != launch for op in lifecycle[::2]):
        return False
    ended = lifecycle[1::2]
    if (len(set(ended)) != len(ended) or f"Terminate fr.pieper.turbomiette:{pid}" in ended
            or not all(re.fullmatch(r"Terminate fr\.pieper\.turbomiette:\d+", op) for op in ended)):
        return False
    offset = max(i for i, op in enumerate(ops) if op == launch)
    current = ops[offset:]
    resume = 'Tap "resumeButton" Button'
    wait = 'Waiting 5.0s for "cameraModeButton" Button to exist'
    if current.count(resume) != 1:
        return False
    tap = current.index(resume)
    if 'Tap "pauseCameraButton" Button' not in current[:tap] or wait not in current[tap+1:]:
        return False
    # The initial HUD wait has a variable timeout and can also print 5.0s.
    query = current.index(wait, tap+1)
    # An ordinary missing control, even on a slow machine, is a failure.
    # Require both loss-of-monitoring messages during this exact tap.
    idle = "Wait for fr.pieper.turbomiette to idle"
    after = current[tap+1:query]
    if [op for op in after if op != "Interface orientation changed to Portrait"] != [
            idle, 'Find the "resumeButton" Button', 'Check for interrupting elements affecting "resumeButton" Button',
            "Synthesize event", idle, "Unable to monitor event loop", "Unable to monitor animations"]:
        return False
    check = 'Checking existence of `"cameraModeButton" Button`'
    polls = current[query+1:]
    allowed = {check, 'Checking `Expect predicate `existsNoRetry == 1` for object "cameraModeButton" Button`',
               "Capturing element debug description", "Interface orientation changed to Portrait",
               "Collecting debug information to assist test failure triage"}
    if check not in polls or any(re.sub(r" \(retry \d+\)$", "", op) not in allowed for op in polls):
        return False
    return during(events, capture_time, offset+tap, offset+query+1)


def matches_xctest_failure(test, log, pid, app_pid=None, capture_time=None):
    lines = log.splitlines()
    errors = [i for i, line in enumerate(lines) if "error:" in line.lower()]
    if len(errors) != 1:
        return False
    index = errors[0]
    case = f"-[TurboMietteUITests.TurboMietteUITests {test}]"
    _, prefix, message = lines[index].partition(f"error: {case} : ")
    if not prefix:
        return False
    # XCTest uses the singular for one element and the plural for a query.
    lost = f"Lost connection to the application (pid {pid})."
    if message.startswith(("Failed to get matching snapshot: " + lost, "Failed to get matching snapshots: " + lost)):
        return True

    # Xcode can report the PID on the last operation instead of the error.
    # Never borrow it from a previous app launch, test or unrelated action.
    start = next((i for i in reversed(range(index)) if lines[i].startswith("Test Case ")), None)
    if start is None or lines[start] != f"Test Case '{case}' started.":
        return False
    events = [match.groups() for line in lines[start+1:index]
              if (match := TIMED_EVENT.fullmatch(line))]
    if test == SEASON and message == "XCTAssertTrue failed - Missing final season title":
        return app_pid == pid and interrupted_season_title(events, capture_time)
    if test == LESSON and message == ('XCTAssertEqual failed: ("XCTWaiterResult(rawValue: 2)") '
                                      'is not equal to ("XCTWaiterResult(rawValue: 1)")'):
        return app_pid == pid and interrupted_lesson(events, capture_time)
    if test in (CAMERAS, CAMERA_HOME) and message == "Failed to application fr.pieper.turbomiette is not running":
        return app_pid == pid and interrupted_pause_tap(events, capture_time)
    if test in CAMERA_TRACKS and message == "XCTAssertTrue failed - Button is not reachable: resumeButton":
        same_app = app_pid is not None and pid == app_pid
        during_query = interrupted_resume(events, capture_time)
        print(f"Reprise caméra · même processus {same_app} · arrêt pendant la requête {during_query}")
        return same_app and during_query
    if test in CAMERA_TRACKS and message == "XCTAssertTrue failed - Camera missing after resume":
        return app_pid == pid and interrupted_camera_wait(events, capture_time, pid)
    operations = [op for _, op in events]
    if test == PROMENADE and message == "fr.pieper.turbomiette crashed":
        if app_pid is None or pid != app_pid:
            return False
        current = lines[start+1:index]
        if interrupted_forest_round(current, events, capture_time):
            return True
        if any(line.strip().startswith("TM_CUP") for line in current):
            return interrupted_square_round(current, events, capture_time)
        return waiting_for_first_podium(operations)
    if test == HOUSE and message == "fr.pieper.turbomiette crashed":
        # The crash may arrive after XCTest has started its own teardown.
        while operations and operations[-1] in ("Tear Down", "Interface orientation changed to Portrait"):
            operations.pop()
        return operations[-2:] == ["Added attachment named 'Coupe-deuxieme-circuit-duel'",
                                   f"Terminate fr.pieper.turbomiette:{pid}"]
    if (test in CAMERA_TRACKS
            and message == 'Failed to determine hittability of "resumeButton" Button: '
                           'Activation point invalid and no suggested hit points based on element frame'):
        return operations[-2:] == ['Find the "resumeButton" Button',
                                   f"Requesting snapshot of accessibility hierarchy for app with pid {pid}"]
    return False


def metal_disconnect(test, log, diagnostic, incidents, app_pid=None):
    # An unrelated crash on a shared host must never turn an assertion into a retry.
    if len(incidents) != 1 or None in incidents:
        return False
    proc, pid, capture_time = next(iter(incidents))
    return (proc == "TurboMiette" and type(pid) is int and pid > 0
            and verified_metal_xpc(diagnostic) and matches_xctest_failure(test, log, pid, app_pid, capture_time))


RUNNER_LAUNCH = re.compile(r"[\d+: .-]+ TurboMietteUITests-Runner\[([1-9]\d*):\d+\] \[Default\] Running tests\.\.\.")


def stalled_season_runner(test, log, report, incidents, failures, images):
    """Xcode 27.2 aborted its own runner before discovering a single test."""
    if (test != SEASON or os.environ["IOS_RUNTIME"] != "27.2" or incidents or report["crashes"]
            or report["jetsam"] or report["appRendering"]["logs"] or report["simulatorMetalDevice"]
            or report["systemLog"] != {"available": True, "indicators": ["SIGABRT"]}
            or any(images.rglob("*.png"))):
        return False

    # Neither a generic abort nor a timeout inside a running test qualifies.
    # Bind the runner's launch to the exact terminal failure, with no XCTest
    # operations, app process, extra errors or unrecognised lines in between.
    targets = re.findall(r'-only-testing:([^\s"]+)', log)
    if targets != [f"TurboMietteUITests/TurboMietteUITests/{test}"]:
        return False
    if re.search(r"Test (Case|Suite)|^\s*t =\s*\d|XCTAssert|XCTFail|error:|TM_SIMULATOR_METAL=|"
                 r"TurboMiette\[|Launch fr\.pieper\.turbomiette", log, re.I | re.M):
        return False
    lines = [line.strip() for line in log.splitlines() if line.strip()]
    if len(lines) < 10 or log.count("TurboMietteUITests-Runner[") != 1 or log.count("Testing failed:") != 1:
        return False
    launch, elapsed, start, end, results, bundle, *terminal = lines[-10:]
    runner = RUNNER_LAUNCH.fullmatch(launch)
    if not runner:
        return False
    timing = r"[\d: .-]+ xcodebuild\[\d+:\d+\] \[MT\] IDETestOperationsObserverDebug: "
    if (not re.fullmatch(timing + r"\d+\.\d+ elapsed -- Testing started completed\.", elapsed)
            or not re.fullmatch(timing + r"0\.000 sec, \+0\.000 sec -- start", start)
            or not re.fullmatch(timing + r"\d+\.\d+ sec, \+\d+\.\d+ sec -- end", end)
            or results != "Test session results, code coverage, and logs:"
            or not bundle.endswith("/.build/modes.xcresult")):
        return False
    title = f"TurboMietteUITests-Runner ({runner[1]}) encountered an error"
    reason = ("The test runner crashed while preparing to run tests: "
              "TurboMietteUITests-Runner at -[XCTWaiter(StallHandling) handleStalledWait:]")
    if terminal != ["Testing failed:", f"{title} ({reason})", "** TEST FAILED **", "Testing started"]:
        return False
    return all(f.get("testName") in (None, "", title) and f.get("failureText") in
               (reason, f"{title} ({reason})", f"{title}: {reason}") for f in failures)


def select_simulator():
    runtime = os.environ["IOS_RUNTIME"]
    # The device list is shared across Xcodes. A matching runtime alone
    # does not tell us which SDK builds the app and the XCTest runner.
    sdk = subprocess.check_output(
        ["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"], text=True, timeout=45
    ).strip()
    if sdk.split(".")[:2] != runtime.split("."):
        raise SystemExit(f"SDK simulateur {sdk} incompatible avec le parcours iOS {runtime}")
    print(f"::notice::SDK simulateur {sdk} pour le parcours iOS {runtime}")
    key = "com.apple.CoreSimulator.SimRuntime.iOS-" + runtime.replace(".", "-")
    devices = json.loads(subprocess.check_output(
        [*SIMCTL, "list", "devices", "available", "-j"], timeout=45
    ))["devices"].get(key, [])
    phones = [d for d in devices if d["name"] == "iPhone 18 Pro" and d["isAvailable"]]
    if not phones:
        raise SystemExit(f"iPhone 18 Pro sous iOS {runtime} indisponible")
    # A cold 27.0 simulator can spend most of the boot budget migrating.
    # Keep the original order on 27.2 and whenever there is no warm match.
    phone = phones[0]
    if runtime == "27.0":
        phone = next((d for d in phones if d["state"] == "Booted"), phone)
    udid = str(uuid.UUID(phone["udid"])).upper()
    with open(os.environ["GITHUB_ENV"], "a") as env:
        print(f"IOS_UDID={udid}", file=env)
        print(f"IOS_DEVICE_TYPE={phone.get('deviceTypeIdentifier', '')}", file=env)
        print(f"IOS_WAS_COLD={phone['state'] == 'Shutdown'}", file=env)


def boot_simulator(udid, *, journey_deadline=None):
    # A completed migration doesn't imply a responsive display.
    # Probe only 27.0, within the existing five minutes and before any game launch.
    if os.environ["IOS_RUNTIME"] != "27.0":
        subprocess.run([*SIMCTL, "bootstatus", udid, "-b"], check=True, timeout=300)
        return
    PROOF.mkdir(parents=True, exist_ok=True)
    timings = {}
    start = time.monotonic()
    deadline = start + 300
    if journey_deadline is not None:
        deadline = min(deadline, journey_deadline)
        if deadline <= start:
            stop_journey(True, JOURNEY_EXPIRY)
    stage = "bootstatus"
    try:
        subprocess.run([*SIMCTL, "bootstatus", udid, "-b"], check=True, timeout=deadline - start)
        # Query the framebuffer directly. Enumerating installed apps can
        # consume most of this budget without checking a single frame.
        screen = time.monotonic()
        timings["bootSeconds"] = round(screen - start, 3)
        stage = "display"
        remaining = deadline - screen
        timings["probes"] = []
        if remaining <= 0 or not display["display_ready"](udid, remaining, probes=timings["probes"]):
            raise SystemExit("Affichage iOS indisponible avant XCTest")
        timings["displaySeconds"] = round(time.monotonic() - screen, 3)
        stage = "ready"
    finally:
        timings["stage"] = stage
        timings["elapsedSeconds"] = round(time.monotonic() - start, 3)
        (PROOF / "simulator.json").write_text(json.dumps(timings, indent=2) + "\n")
        print(f"::notice::Préparation iOS · {json.dumps(timings)}", flush=True)


class JourneyProgress:
    """Keep a few safe milestones even if the job never reaches xcresulttool."""

    def __init__(self, test, retry):
        self.case = f"Test Case '-[TurboMietteUITests.TurboMietteUITests {test}]'"
        self.attempt = 2 if retry else 1
        self.active = False
        self.seen = set()
        self.events = {}
        self.trial = test == TRIAL
        # Only the first launch. Later controls also wait for idleness.
        self.startup = {
            "Open fr.pieper.turbomiette": ("Launch fr.pieper.turbomiette", "Lancement de l’app"),
            "Launch fr.pieper.turbomiette": ("Setting up automation session", "Connexion de XCTest"),
            "Setting up automation session": ("Wait for fr.pieper.turbomiette to idle", "Attente de stabilité au lancement"),
        } if test in (TRIAL, PROMENADE) else {}
        self.timed = {"Set Up": "Préparation XCTest", "Open fr.pieper.turbomiette": "Première ouverture"}
        if test in CAMERA_TRACKS:
            tracks = ("cuisine", "--bedroom", "--workshop", "--sandbox-square", "--forest-picnic", "--christmas-garden")
            for index in CAMERA_TRACKS[test]:
                i, track = index + 1, tracks[index]
                for step, label in (("launch", "Ouverture du circuit"), ("start", "Menu prêt"),
                                    ("controls", "Première mise à jour"), ("switch", "Changement de caméra"),
                                    ("paused", "Guide de pause visible"), ("switched", "Caméra changée en pause"),
                                    ("overview", "Retour en vue aérienne"), ("tapped", "Toucher de la caméra terminé"),
                                    ("verified", "Vue pilote et carte vérifiées"),
                                    ("complete", "Circuit terminé")):
                    self.events[f"TM_COCKPIT track={track} step={step}"] = f"{label} {i}/6"
                for sample in (2, 3):
                    self.events[f"TM_INSTRUMENTS track={track} recovered={sample}"] = (
                        f"Habitacle complet au relevé {sample} · circuit {i}/6")
        elif test in (PROMENADE, SEASON, HOUSE):
            if test == HOUSE:
                self.events["Added attachment named 'Coupe-classement-premiere-manche'"] = "Capture du podium de la cuisine"
                self.events["Added attachment named 'Coupe-deuxieme-circuit-duel'"] = "Capture du duel dans la chambre"
            else:
                cup = "Promenade" if test == PROMENADE else "Saison"
                for i in range(1, 4):
                    self.events[f"Added attachment named '{cup}-podium-{i}'"] = f"Capture du podium {i}/3"
            if test in (PROMENADE, HOUSE):
                for i in range(1, 3 if test == HOUSE else 4):
                    self.events[f"TM_CUP round={i} step=opening"] = f"Ouverture · manche {i}/3"
                    self.events[f"TM_CUP round={i} step=frame"] = f"Première mise à jour · manche {i}/3"
                    if test == PROMENADE or i == 1:
                        self.events[f"TM_CUP round={i} step=hud"] = f"Tableau de bord · manche {i}/3"
                        self.events[f"TM_CUP round={i} step=release"] = (
                            f"Départ autorisé après lecture du tableau de bord · manche {i}/3")
                        self.events[f"TM_CUP round={i} step=finish"] = f"Signal de fin · manche {i}/3"
                        self.events[f"TM_CUP round={i} step=panel"] = f"Podium affiché · manche {i}/3"
        else:
            self.events = {'Tap "startRaceButton" Button': "Départ demandé",
                           'Tap "pauseButton" Button': "Pause demandée",
                           'Tap "resumeButton" Button': "Reprise demandée"}
            if self.trial:
                self.events.update({"TM_TRIAL step=menu": "Bouton Jouer présent",
                                    "TM_TRIAL step=tapped": "Retour du toucher de départ",
                                    "TM_TRIAL step=title": "Titre CHRONO visible",
                                    "TM_TRIAL step=hud": "Tableau de bord solo vérifié",
                                    "TM_TRIAL step=steer": "Direction actionnée"})

    def note(self, label):
        if label in self.seen:
            return
        message = f"iOS · Essai {self.attempt} · {label}"
        print(f"::notice::{message}", flush=True)
        with (PROOF / "progress.txt").open("a" if self.seen else "w", encoding="utf-8") as proof:
            print(message, file=proof)
        self.seen.add(label)

    def observe(self, line):
        # No device, process, file path or unfiltered log text in notices.
        # Xcode can lose its runner before a single test case starts.
        # Report only fixed messages, without enabling case events or retries.
        if line == "Writing result bundle at path:":
            self.note("Création du rapport Xcode")
        elif line == "xcodebuild: error: Unable to find a device matching the provided destination specifier:":
            self.note("Simulateur introuvable pour Xcode")
        elif RUNNER_LAUNCH.fullmatch(line):
            self.note("Processus de test démarré")
        elif re.fullmatch(r"[\d: .-]+ xcodebuild\[\d+:\d+\]\s+IDETestOperationsObserverDebug: "
                          r"Failure collecting diagnostics from simulator: Timed out after \d+\.\d+ seconds "
                          r"while waiting for a response from the invoked process", line):
            self.note("Délai dépassé pendant la collecte des diagnostics du simulateur")
        elif re.fullmatch(r"\s*TurboMietteUITests-Runner \(\d+\) encountered an error "
                          r"\(Test crashed with signal kill before establishing connection\.\)", line):
            self.note("Processus de test arrêté avant la connexion XCTest")
        elif line.startswith("Test Case "):
            if self.active and line.startswith(self.case):
                verdict = re.fullmatch(r" (passed|failed) \([0-9]+\.[0-9]+ seconds\)\.", line[len(self.case):])
                if verdict:
                    self.note("Cas XCTest réussi" if verdict[1] == "passed" else "Cas XCTest en échec")
            self.active = line == self.case + " started."
            if self.active:
                self.note("Début du parcours XCTest")
        elif self.active:
            event = re.sub(r"^\s*t =\s*\d+\.\d+s\s+", "", line)
            if self.startup and event in ('Waiting 20.0s for "playButton" Button to exist', "TM_TRIAL step=menu",
                                          "TM_CUP round=1 step=opening", 'Tap "startRaceButton" Button'):
                for step, _ in self.startup.values():
                    self.timed.pop(step, None)
                self.startup.clear()
            if self.trial:
                if event == 'Tap "startRaceButton" Button':
                    self.timed["Synthesize event"] = "Envoi du toucher de départ"
                elif event == "TM_TRIAL step=tapped":
                    self.timed.clear()
                elif match := re.fullmatch(r"TM_TRIAL step=frame ms=([0-9]{1,5})", event):
                    if int(match[1]) < 45000:
                        self.note(f"Première mise à jour confirmée après {match[1]} ms d’attente")
            if event in self.timed:
                tick = re.fullmatch(r"\s*t =\s*(\d{1,4}\.\d{2})s\s+.+", line)
                if tick:
                    self.note(f"{self.timed.pop(event)} à {tick[1]} s")
                    if event in self.startup:
                        step, label = self.startup[event]
                        self.timed[step] = label
                    # XCTest checks idleness both before and after delivery.
                    if event == "Synthesize event":
                        self.timed["Wait for fr.pieper.turbomiette to idle"] = "Attente de stabilité après le toucher"
            if event in self.events:
                self.note(self.events[event])


def xcode_lines(proc):
    # A simulator helper can inherit the write end of the pipe. Once Xcode
    # exits, drain its last writes without waiting for another process to exit.
    pending = b""
    while True:
        exited = proc.poll() is not None
        if not select.select([proc.stdout], [], [], 0 if exited else 0.25)[0]:
            if exited:
                break
            continue
        block = proc.stdout.read1(65536)
        if not block:
            break
        *lines, pending = (pending + block).split(b"\n")
        for line in lines:
            yield line + b"\n"
    if pending:
        yield pending


def run_xcode(command, log, progress):
    # Keep the live CI console, including when a simulator hangs.
    env = dict(os.environ, NSUnbufferedIO="YES")
    with log.open("wb") as output, subprocess.Popen(
            command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env) as proc:
        progress.note("Processus xcodebuild créé")
        for index, line in enumerate(xcode_lines(proc)):
            if index == 0:
                progress.note("Première sortie de xcodebuild")
            output.write(line)
            sys.stdout.buffer.write(line if line.endswith(b"\n") else line + b"\n")
            # The job can stop while waiting for the next line, even if no
            # filtered progress marker has been emitted since launch.
            output.flush()
            sys.stdout.buffer.flush()
            progress.observe(line.decode(errors="replace").rstrip("\r\n"))
        return proc.wait()


def test_manifest():
    # The scheme builds one test plan in this job's private DerivedData.
    # Do not choose arbitrarily or fall back to loading the project.
    plans = [p for p in Path(".build/ui/Build/Products").glob("*.xctestrun") if p.is_file()]
    if len(plans) != 1:
        raise SystemExit(f"Un fichier .xctestrun attendu, {len(plans)} trouvé(s)")
    return plans[0]


def xcode_command(udid, action, bundle=None, *, manifest=None):
    command = ["xcodebuild", "-destination", f"platform=iOS Simulator,id={udid}"]
    if manifest is not None:
        # -xctestrun is self-contained. Reopening the scheme after boot
        # would resolve the local package again while the iPhone is live.
        command += ["-xctestrun", str(manifest)]
    else:
        command += ["-project", "TurboMiette.xcodeproj", "-scheme", "TurboMiette",
                    "-configuration", "Debug", "-derivedDataPath", ".build/ui", "-jobs", "2",
                    "CODE_SIGNING_ALLOWED=NO", "COMPILER_INDEX_STORE_ENABLE=NO"]
        if os.environ.get("TEST_NAME") in (CAMERA_HOME, CAMERA_OUTDOORS):
            command.append("OTHER_SWIFT_FLAGS=$(inherited) -DTM_CAMERA_GROUPS")
    if bundle is not None:
        command += ["-resultBundlePath", str(bundle)]
        # A booted 27.0 device may already deliver a screenshot while
        # Xcode lists only simulator placeholders. Keep the exact UDID
        # and wait for discovery inside the existing journey deadline.
        if os.environ.get("IOS_RUNTIME") == "27.0":
            command += ["-destination-timeout", "180"]
        command += ["-parallel-testing-enabled", "NO", "-maximum-concurrent-test-simulator-destinations", "1",
                    "-only-testing:TurboMietteUITests/TurboMietteUITests/" + os.environ["TEST_NAME"]]
    return command + [action]


def journey(udid, build, retry=False, *, receipt=None):
    test = os.environ["TEST_NAME"]
    bundle = build / "modes.xcresult"
    log = build / "ui.log"
    build.mkdir(parents=True, exist_ok=True)
    PROOF.mkdir(parents=True, exist_ok=True)
    started = time.time()
    # A 27.0 preparation step and the single authorised retry both use
    # this job's Debug products. Missing products must fail the test.
    prepared = os.environ.get("IOS_PREBUILT_UDID") == udid and os.environ["IOS_RUNTIME"] == "27.0"
    action = "test-without-building" if retry or prepared else "test"
    command = xcode_command(udid, action, bundle, manifest=test_manifest() if prepared else None)
    progress = JourneyProgress(test, retry)
    progress.note("Lancement de xcodebuild")
    status = run_xcode(command, log, progress)
    # Record the test verdict before exporting the potentially large bundle.
    # No verdict replaces the crash, memory or attachment checks below.
    tool = ["xcrun", "xcresulttool"]
    end = time.monotonic()

    def phase(label):
        progress.note(f"{label} · +{time.monotonic() - end:.1f} s")

    # Only the system log needs a live phone. After a clean first run,
    # free our cold simulator before launching any xcresulttool process.
    # The bundle, crash reports and mandatory attachments are still checked.
    system = None
    if (status == 0 and not retry and receipt is not None and os.environ.get("GITHUB_ACTIONS") == "true"
            and prepared and owned_simulator() == udid):
        phase("Fin de xcodebuild (code 0), lecture du journal système")
        system = diagnostics["system_observations"](udid)
        phase("Arrêt du simulateur avant export")
        if release_simulator():
            # This is not a test verdict. A timeout during export must
            # remain fatal, without shutting down the same device twice.
            os.write(receipt, RELEASED)
            phase("Simulateur arrêté, lecture du résumé")
        else:
            phase("Arrêt non confirmé, lecture du résumé")
    else:
        phase(f"Fin de xcodebuild (code {status}), lecture du résumé")
    try:
        summary = json.loads(subprocess.check_output([*tool, "get", "test-results", "summary", "--path", bundle]))
        clean = {k: summary.get(k) for k in COUNTS}
        values = tuple(clean.values())
        clean.update(device="iPhone 18 Pro (Simulator)", os="iOS " + os.environ["IOS_RUNTIME"],
                     revision=os.environ["GITHUB_SHA"], test=test, attempt=2 if retry else 1)
        (PROOF / "summary.json").write_text(json.dumps(clean, indent=2) + "\n")
    finally:
        phase("Export des diagnostics XCTest")
        exported = subprocess.run([*tool, "export", "diagnostics", "--path", bundle,
                                   "--output-path", build / "ui-diagnostics"]).returncode == 0
        phase("Lecture des rapports du simulateur")
        report, incidents = collect(build, udid, started, system=system)
        if test in CAMERA_TRACKS and exported:
            report["cameraMenuIndices"] = camera_menu_indices(build / "ui-diagnostics")
        details = json.dumps(report, indent=2)
        (PROOF / "diagnostic.json").write_text(details + "\n")
        print(details, flush=True)
    phase("Export des captures")
    images = build / "ui-images"
    subprocess.run([*tool, "export", "attachments", "--filter", "*.png", "--path", bundle,
                    "--output-path", images], check=True)
    for image in images.rglob("*.png"):
        shutil.copy(image, PROOF)
    phase("Résultats collectés")

    if (status == 0 and values == ("Passed", 1, 0, 0, 1) and not summary.get("testFailures")
            and not report["crashes"] and not report["jetsam"]):
        return True
    transcript = log.read_text(errors="replace")
    app_pid = None
    if test in CAMERA_TRACKS or test in (PROMENADE, LESSON, SEASON):
        previous = transcript if test in CAMERA_TRACKS and "Camera missing after resume" in transcript else ""
        app_pid = captured_app_pid(build / "ui-diagnostics", previous)
    if (not retry and status == 65 and exported and values == ("Failed", 0, 1, 0, 1)
            and len(summary.get("testFailures", [])) <= 1):
        if stalled_season_runner(test, transcript, report, incidents, summary.get("testFailures", []), images):
            print("::warning::XCTest interrompu avant le début de la Coupe des flocons.", flush=True)
            return False
        if metal_disconnect(test, transcript, report, incidents, app_pid):
            print("::warning::Rupture XPC du pilote Metal 102 confirmée.", flush=True)
            return False
    raise SystemExit(f"Échec du parcours iOS (xcodebuild {status}) {clean}")


def stop_journey(retry, reason):
    # The worker may be blocked before its first line or during export.
    # Append only our own fixed message and preserve every earlier milestone.
    message = f"iOS · Essai {2 if retry else 1} · {reason}"
    PROOF.mkdir(parents=True, exist_ok=True)
    with (PROOF / "progress.txt").open("a", encoding="utf-8") as proof:
        print(message, file=proof)
    raise SystemExit(message)


def remaining_time(deadline, retry):
    if deadline is None:
        return None
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        stop_journey(retry, JOURNEY_EXPIRY)
    return remaining


def attempt(udid, retry, *, receipt=None):
    build = Path(".build/replay" if retry else ".build")
    return journey(udid, build, retry=retry, receipt=receipt)


def run_attempt(udid, deadline, retry=False, *, receipt=None):
    if deadline is None:
        return attempt(udid, retry)

    # Keep live output on the runner. Only a completed journey may request
    # a replay, even if a tool or the interpreter exits with status zero.
    remaining_time(deadline, retry)
    with (tempfile.TemporaryFile() if receipt is None else nullcontext(receipt)) as verdict:
        fd = verdict.fileno()
        command = [sys.executable, __file__, "--replay" if retry else "--attempt", str(fd)]
        child = subprocess.Popen(command, start_new_session=True, pass_fds=(fd,),
                                 env=dict(os.environ, IOS_UDID=udid))
        try:
            status = child.wait(timeout=max(0, deadline - time.monotonic()))
        except BaseException as error:
            # Only this unreaped worker and its tools share the new session.
            # Waiting for a pipe or Popen.__exit__ here could stall cleanup.
            if child.returncode is None:
                try:
                    os.killpg(child.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    pass
            if isinstance(error, subprocess.TimeoutExpired):
                stop_journey(retry, JOURNEY_EXPIRY)
            raise
        remaining_time(deadline, retry)
        verdict.seek(0)
        outcome = verdict.read()
        if status == 0 and (outcome == b"passed" or (not retry and outcome == RELEASED + b"passed")):
            return True
        if status == 0 and outcome == b"replay" and not retry:
            return False
        stop_journey(retry, "Parcours interrompu ou en échec")


def worker(retry, fd):
    result = attempt(os.environ["IOS_UDID"], retry, receipt=None if retry else fd)
    if result is True:
        os.write(fd, b"passed")
    elif result is False and not retry:
        os.write(fd, b"replay")
    else:
        raise SystemExit("Résultat de parcours invalide")


def owned_simulator():
    """Only the cold 27.0 phone prepared by this job can be stopped early."""
    udid = os.environ.get("IOS_UDID", "")
    if (os.environ.get("IOS_RUNTIME") != "27.0" or os.environ.get("IOS_WAS_COLD") != "True"
            or os.environ.get("IOS_PREBUILT_UDID") != udid):
        return
    # Never pass simctl a selector such as "all" or "booted".
    if not re.fullmatch(r"[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}", udid):
        raise SystemExit("Identifiant de simulateur invalide")
    return udid


def release_simulator():
    udid = owned_simulator()
    if not udid:
        return False
    start = time.monotonic()
    try:
        subprocess.run([*SIMCTL, "shutdown", udid], timeout=25, check=True, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL)
    except (OSError, subprocess.SubprocessError) as error:
        print(f"::warning::Arrêt du simulateur non confirmé ({type(error).__name__})")
        return False
    else:
        print(f"::notice::Simulateur arrêté en {time.monotonic() - start:.1f} s")
        return True


def main(prepare=False):
    udid = os.environ["IOS_UDID"]
    if prepare:
        if os.environ["IOS_RUNTIME"] != "27.0":
            raise SystemExit("La compilation séparée concerne uniquement iOS 27.0")
        subprocess.run(xcode_command(udid, "build-for-testing"), check=True)
        test_manifest()  # Fail before booting if the build omitted the plan.
        return
    # Keep cleanup in this process. Starting another workflow step on a
    # loaded Mac took longer than its entire timeout after a passing test.
    replay = False
    start = time.monotonic()
    # Leave three minutes of the CI step for cleanup and evidence. A fresh
    # simulator and a verified replay must fit inside the same budget.
    guarded = os.environ.get("GITHUB_ACTIONS") == "true" and os.environ["IOS_RUNTIME"] == "27.0"
    deadline = start + 27 * 60 if guarded else None
    with (tempfile.TemporaryFile() if guarded else nullcontext()) as receipt:
        try:
            replay = not run_attempt(udid, deadline, receipt=receipt)
        finally:
            # The private receipt also survives interruption during export.
            # Keep the parent fallback for every unconfirmed shutdown.
            released = receipt is not None and os.pread(receipt.fileno(), len(RELEASED), 0) == RELEASED
            if not replay and not released and time.monotonic() - start < 29 * 60:
                release_simulator()
    if not replay:
        return
    print("::notice::Un seul nouvel essai sur un iPhone vierge.", flush=True)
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
        subprocess.run([*SIMCTL, "shutdown", udid], check=True, timeout=remaining_time(deadline, True))
    created = subprocess.check_output([*SIMCTL, "create", "Turbo Miette XPC", device, runtime],
                                      text=True, timeout=remaining_time(deadline, True))
    fresh = str(uuid.UUID(created.strip())).upper()
    if fresh == udid.upper():
        raise SystemExit("Le simulateur de reprise doit être neuf")
    try:
        boot_simulator(fresh, journey_deadline=deadline)
        run_attempt(fresh, deadline, retry=True)
    finally:
        cleanup_timeout = 25 if guarded else None
        try:
            subprocess.run([*SIMCTL, "shutdown", fresh], timeout=cleanup_timeout)
        finally:
            subprocess.run([*SIMCTL, "delete", fresh], check=True, timeout=cleanup_timeout)


if __name__ == "__main__":
    if sys.argv[1:] == ["--select"]:
        select_simulator()
    elif sys.argv[1:] == ["--boot"]:
        boot_simulator(os.environ["IOS_UDID"])
    elif len(sys.argv) == 3 and sys.argv[1] in ("--attempt", "--replay"):
        worker(sys.argv[1] == "--replay", int(sys.argv[2]))
    elif sys.argv[1:] in ([], ["--prepare"]):
        main(prepare=len(sys.argv) == 2)
    else:
        raise SystemExit("Usage: check-ios-journey.py [--select | --prepare | --boot]")
