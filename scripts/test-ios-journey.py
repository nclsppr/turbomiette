"""Exercise the XCUITest failure gate without starting Xcode or a simulator."""
from contextlib import redirect_stdout
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import io
import json
import os
from pathlib import Path
import runpy
import signal
import subprocess
import tempfile
import time
import unittest
from unittest.mock import ANY, Mock, call, patch

CHECK_PATH = Path(__file__).resolve().with_name("check-ios-journey.py")
check = runpy.run_path(str(CHECK_PATH))
STALL_REASON = ("The test runner crashed while preparing to run tests: "
                "TurboMietteUITests-Runner at -[XCTWaiter(StallHandling) handleStalledWait:]")
STALL_LOG = f"""xcodebuild "-only-testing:TurboMietteUITests/TurboMietteUITests/{check['SEASON']}" test
2026-12-14 10:50:42.569857+0000 TurboMietteUITests-Runner[14956:46093] [Default] Running tests...
2026-12-14 10:54:50.730 xcodebuild[2748:14829] [MT] IDETestOperationsObserverDebug: 287.692 elapsed -- Testing started completed.
2026-12-14 10:54:50.730 xcodebuild[2748:14829] [MT] IDETestOperationsObserverDebug: 0.000 sec, +0.000 sec -- start
2026-12-14 10:54:50.730 xcodebuild[2748:14829] [MT] IDETestOperationsObserverDebug: 287.694 sec, +287.694 sec -- end

Test session results, code coverage, and logs:
    /checkout/.build/modes.xcresult

Testing failed:
    TurboMietteUITests-Runner (14956) encountered an error ({STALL_REASON})

** TEST FAILED **

Testing started"""
TEST = "testHouseCupRebuildsTheCourseForTheSecondRoom"
CAMERAS = "testCockpitSwitchPauseAndNavigationOnAllSixTracks"
UDID = "11111111-1111-1111-1111-111111111111"
FRESH = "22222222-2222-2222-2222-222222222222"
MODEL = "com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro"
LOG = (f"UITests.swift:152: error: -[TurboMietteUITests.TurboMietteUITests {TEST}] : "
       "Failed to get matching snapshots: Lost connection to the application (pid 13637).")
TEARDOWN_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {TEST}]' started.
    t =   125.73s Added attachment named 'Coupe-deuxieme-circuit-duel'
    t =   127.68s Terminate fr.pieper.turbomiette:13637
    t =   173.85s Tear Down
    t =   174.64s     Interface orientation changed to Portrait
<unknown>:0: error: -[TurboMietteUITests.TurboMietteUITests {TEST}] : fr.pieper.turbomiette crashed"""
SNAPSHOT_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {CAMERAS}]' started.
    t =   106.34s Terminate fr.pieper.turbomiette:13500
    t =   107.41s     Launch fr.pieper.turbomiette
    t =   142.62s Find the "resumeButton" Button
    t =   145.26s Requesting snapshot of accessibility hierarchy for app with pid 13637
UITests.swift:742: error: -[TurboMietteUITests.TurboMietteUITests {CAMERAS}] : Failed to determine hittability of "resumeButton" Button: Activation point invalid and no suggested hit points based on element frame"""
# A fixed, unambiguous local time keeps sub-second boundaries deterministic
# even when the host clock skips or repeats an hour during this test run.
TEST_START = datetime(2025, 1, 15, 12, 0, 0, 763000)
PAUSE_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {CAMERAS}]' started.
    t =     0.07s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     2.35s     Launch fr.pieper.turbomiette
    t =    81.39s Added attachment named 'Cockpit-cuisine'
    t =    86.03s Find the "pauseButton" Button
    t =    86.59s Tap "pauseButton" Button
    t =    86.59s     Wait for fr.pieper.turbomiette to idle
    t =    86.91s Unable to monitor event loop
    t =    86.91s Unable to monitor animations
    t =    86.91s     Find the "pauseButton" Button
    t =    87.51s         Interface orientation changed to Portrait
    t =    88.07s         Find the "pauseButton" Button (retry 1)
    t =    89.20s         Find the "pauseButton" Button (retry 2)
    t =    90.27s     Retrying `Tap "pauseButton" Button` (attempt #2)
    t =    90.27s         Wait for fr.pieper.turbomiette to idle
    t =    90.27s         Find the "pauseButton" Button
    t =    91.30s     Retrying `Tap "pauseButton" Button` (attempt #3)
    t =    91.31s         Wait for fr.pieper.turbomiette to idle
    t =    91.31s         Find the "pauseButton" Button
UITests.swift:910: error: -[TurboMietteUITests.TurboMietteUITests {CAMERAS}] : Failed to application fr.pieper.turbomiette is not running"""
RESUME_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {CAMERAS}]' started.
    t =     0.04s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     1.86s     Launch fr.pieper.turbomiette
    t =    59.69s Tap "pauseCameraButton" Button
    t =    60.69s Find the "cameraModeButton" Button
    t =    60.90s Waiting 10.0s for "resumeButton" Button to exist
    t =    61.91s     Checking `Expect predicate `existsNoRetry == 1` for object "resumeButton" Button`
    t =    61.91s         Checking existence of `"resumeButton" Button`
    t =    62.37s Find the "resumeButton" Button
    t =    63.63s     Interface orientation changed to Portrait
    t =    64.25s     Find the "resumeButton" Button (retry 1)
    t =    65.63s     Find the "resumeButton" Button (retry 2)
    t =    65.63s Checking existence of `ScrollView (First Match)`
    t =    66.68s Checking existence of `ScrollView (First Match)` (retry 1)
    t =    67.70s Checking existence of `ScrollView (First Match)` (retry 2)
    t =    67.70s Find the "resumeButton" Button
UITests.swift:270: error: -[TurboMietteUITests.TurboMietteUITests {CAMERAS}] : XCTAssertTrue failed - Button is not reachable: resumeButton"""


def resume_capture(seconds):
    # XCTest prints local time, crash reports may use a different offset.
    start = TEST_START.astimezone(timezone.utc)
    return (start + timedelta(seconds=seconds)).strftime("%Y-%m-%d %H:%M:%S.%f %z")


LESSON_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {check["LESSON"]}]' started.
    t =     0.01s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     2.23s Launch fr.pieper.turbomiette
    t =    46.81s Tap "tutorialButton" Button
    t =    67.47s Find the "lessonStep" Any
    t =    67.61s Checking existence of `"LESSON" StaticText`
    t =    67.88s Press "Left" Button for 0.2 seconds
    t =    67.88s     Wait for fr.pieper.turbomiette to idle
    t =    67.92s     Find the "Left" Button
    t =    68.14s     Check for interrupting elements affecting "Left" Button
    t =    68.49s     Synthesize event
    t =    69.04s     Wait for fr.pieper.turbomiette to idle
    t =    70.08s Checking `Expect predicate `value == "2"` for object "lessonStep" StaticText`
    t =    70.08s     Find the "lessonStep" StaticText
    t =    70.09s     Capturing element debug description
    t =    70.48s Interface orientation changed to Portrait
    t =    71.30s Checking `Expect predicate `value == "2"` for object "lessonStep" StaticText`
    t =    71.31s     Find the "lessonStep" Any
    t =    71.33s     Capturing element debug description
UITests.swift:82: error: -[TurboMietteUITests.TurboMietteUITests {check["LESSON"]}] : XCTAssertEqual failed: ("XCTWaiterResult(rawValue: 2)") is not equal to ("XCTWaiterResult(rawValue: 1)")"""

CAMERA_WAIT_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {CAMERAS}]' started.
    t =     0.05s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     5.12s Launch fr.pieper.turbomiette
    t =    93.41s Terminate fr.pieper.turbomiette:13500
    t =    96.50s Launch fr.pieper.turbomiette
    t =   131.84s Waiting 5.0s for "cameraModeButton" Button to exist
    t =   142.62s Tap "pauseCameraButton" Button
    t =   147.20s Tap "resumeButton" Button
    t =   147.20s     Wait for fr.pieper.turbomiette to idle
    t =   147.26s     Find the "resumeButton" Button
    t =   147.71s     Check for interrupting elements affecting "resumeButton" Button
    t =   147.95s     Synthesize event
    t =   148.46s     Wait for fr.pieper.turbomiette to idle
    t =   148.51s Unable to monitor event loop
    t =   148.54s Unable to monitor animations
    t =   148.60s Waiting 5.0s for "cameraModeButton" Button to exist
    t =   149.64s     Checking existence of `"cameraModeButton" Button`
    t =   150.35s Interface orientation changed to Portrait
    t =   151.75s     Checking existence of `"cameraModeButton" Button` (retry 1)
    t =   154.94s Collecting debug information to assist test failure triage
UITests.swift:271: error: -[TurboMietteUITests.TurboMietteUITests {CAMERAS}] : XCTAssertTrue failed - Camera missing after resume"""

SEASON_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {check["SEASON"]}]' started.
    t =     0.01s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     2.64s     Launch fr.pieper.turbomiette
    t =   100.35s Added attachment named 'Saison-podium-1'
    t =   161.33s Added attachment named 'Saison-podium-2'
    t =   171.14s Checking existence of `"SAISON 3/3" StaticText`
    t =   171.35s Waiting 240.0s for "playAgainButton" Button to exist
    t =   224.40s Checking existence of `"playAgainButton" Button`
    t =   224.65s Checking existence of `"specialRaceResult" Any`
    t =   224.70s Checking existence of `"newAchievements" Any`
    t =   225.84s Added attachment named 'Saison-podium-3'
    t =   225.91s Checking existence of `"La coupe des flocons" StaticText`
    t =   227.42s Interface orientation changed to Portrait
    t =   227.63s Checking existence of `"La coupe des flocons" StaticText` (retry 1)
    t =   228.64s Checking existence of `"La coupe des flocons" StaticText` (retry 2)
UITests.swift:111: error: -[TurboMietteUITests.TurboMietteUITests {check["SEASON"]}] : XCTAssertTrue failed - Missing final season title"""


PROMENADE_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {check["PROMENADE"]}]' started.
    t =   0.87s Launch fr.pieper.turbomiette
    t =  22.25s Checking existence of `"COUPE 1/3" StaticText`
    t =  22.35s Checking existence of `"racerHUD-player1" Any`
    t =  22.45s Waiting 240.0s for "nextRoundButton" Button to exist
    t =  86.50s Checking existence of `"nextRoundButton" Button`
    t =  86.60s Capturing element debug description
    t =  87.30s Interface orientation changed to Portrait
    t =  87.71s Checking `Expect predicate `existsNoRetry == 1` for object "nextRoundButton" Button`
    t =  87.71s Checking existence of `"nextRoundButton" Button`
<unknown>:0: error: -[TurboMietteUITests.TurboMietteUITests {check["PROMENADE"]}] : fr.pieper.turbomiette crashed"""
PROMENADE_SQUARE_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {check["PROMENADE"]}]' started.
    t =     0.12s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     2.10s     Launch fr.pieper.turbomiette
    t =    29.97s         Wait for fr.pieper.turbomiette to idle
TM_CUP round=1 step=opening
TM_CUP round=1 step=frame
    t =    48.13s Waiting 45.0s for "PELLE POSITION" StaticText to exist
    t =    49.19s Checking `Expect predicate `existsNoRetry == 1` for object "PELLE POSITION" StaticText`
    t =    49.19s Checking existence of `"PELLE POSITION" StaticText`
    t =    49.37s Checking existence of `"COUPE 1/3" StaticText`
    t =    49.40s Checking existence of `"racerHUD-player1" Any`
TM_CUP round=1 step=hud
TM_CUP round=1 step=release
    t =   118.24s Interface orientation changed to Portrait
<unknown>:0: error: -[TurboMietteUITests.TurboMietteUITests {check["PROMENADE"]}] : fr.pieper.turbomiette crashed"""
PROMENADE_SECOND_LOG = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {check["PROMENADE"]}]' started.
    t =     0.01s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     1.63s Launch fr.pieper.turbomiette
    t =    41.92s Checking existence of `"COUPE 1/3" StaticText`
    t =    42.33s Checking existence of `"racerHUD-player1" Any`
    t =   111.86s Added attachment named 'Promenade-podium-1'
    t =   114.01s Tap "nextRoundButton" Button
    t =   114.76s Synthesize event
TM_CUP round=2 step=opening
TM_CUP round=2 step=frame
    t =   118.06s Waiting 45.0s for "MIETTES EN SOUS-BOIS" StaticText to exist
    t =   119.28s Checking existence of `"COUPE 2/3" StaticText`
    t =   119.40s Checking existence of `"racerHUD-player1" Any`
TM_CUP round=2 step=hud
TM_CUP round=2 step=release
    t =   187.02s Interface orientation changed to Portrait
<unknown>:0: error: -[TurboMietteUITests.TurboMietteUITests {check["PROMENADE"]}] : fr.pieper.turbomiette crashed"""
APP_LINE = "2026-12-13 11:18:18.123456+0000 TurboMiette[13637:1791] render"
IPS = {"procName": "TurboMiette", "pid": 13637,
       "termination": {"namespace": "METAL", "code": 102},
       "exception": {"type": "EXC_CRASH", "signal": "SIGABRT"},
       "usedImages": [{"name": "MTLSimDriver"}],
       "threads": [{"triggered": True, "frames": [{"imageIndex": 0,
                    "symbol": "MTLSimulator_encountered_XPC_error(char const*, int)"}]}]}


class JourneyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(tmp.name)
        self.test = TEST
        self.log, self.crash = LOG, deepcopy(IPS)
        self.commands, self.attempts = [], []
        self.statuses = [65, 0]
        self.summary = None
        self.app_log = None
        self.system_log, self.failures = "", []

    def xcode(self, args, log, progress):
        self.attempts.append(args)
        self.status = self.statuses[len(self.attempts)-1]
        log.write_text(self.log if self.status else "success")
        return self.status

    def tool(self, args, **kwargs):
        self.commands.append(args)
        if args[1:3] == ["simctl", "spawn"]:
            return subprocess.CompletedProcess(args, 0, stdout=self.system_log if self.status else "")
        if args[1:3] == ["simctl", "create"]:
            return FRESH + "\n"
        if args[1:3] == ["xcresulttool", "get"]:
            values = self.summary or (("Failed", 0, 1, 0, 1) if self.status else ("Passed", 1, 0, 0, 1))
            return json.dumps(dict(zip(check["COUNTS"], values), testFailures=self.failures if self.status else []))
        if args[1:3] == ["xcresulttool", "export"]:
            directory = args[-1]
            directory.mkdir()
            if args[3] == "diagnostics" and self.status:
                if self.app_log is not None:
                    (directory / "StandardOutputAndStandardError-fr.pieper.turbomiette.txt").write_text(self.app_log)
                if self.crash is not None:
                    self.crash.setdefault("captureTime", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f %z"))
                    (directory / "app.ips").write_text("{}\n" + json.dumps(self.crash))
            if args[3] == "attachments" and (not self.status or self.crash is not None):
                (directory / "scene.png").write_text(str(len(self.attempts)))
        return subprocess.CompletedProcess(args, 0)

    def play(self, runtime="27.2", *, ci=False, cold=True):
        env = {"IOS_RUNTIME": runtime, "IOS_UDID": UDID, "IOS_DEVICE_TYPE": MODEL, "IOS_WAS_COLD": str(cold),
               "TEST_NAME": self.test, "GITHUB_SHA": "fixture", "GITHUB_ACTIONS": "true" if ci else "false"}
        # Isolate both the user and system diagnostic roots. An unrelated
        # report on a shared Mac must not enter a synthetic time window.
        paths = Mock(return_value=Path("system-reports"))
        paths.home.return_value = Path.cwd()
        with patch.dict(os.environ, env), patch.dict(check["collect"].__globals__, {"Path": paths}), \
             patch("subprocess.run", side_effect=self.tool), patch("subprocess.check_output", side_effect=self.tool), \
             patch.dict(check["main"].__globals__, {"run_xcode": self.xcode}), redirect_stdout(io.StringIO()):
            check["main"]()

    @patch.dict(os.environ, GITHUB_ACTIONS="true", IOS_RUNTIME="27.0", IOS_UDID=UDID,
                IOS_PREBUILT_UDID=UDID, IOS_WAS_COLD="True", IOS_DEVICE_TYPE=MODEL)
    def test_ci_replay_shares_the_deadline_including_simulator_setup(self):
        proof = check["PROOF"]
        proof.mkdir(parents=True)
        (proof / "progress.txt").write_text("initial\n")
        clock = 1.
        waits = []

        def spawn(command, *, start_new_session, pass_fds, env):
            self.assertTrue(start_new_session)
            fd, = pass_fds
            self.assertEqual(str(fd), command[-1])

            def wait(timeout):
                nonlocal clock
                waits.append(timeout)
                clock += 1400 if len(waits) == 1 else 10
                with patch.dict(os.environ, env):
                    check["worker"](command[-2] == "--replay", fd)
                return 0

            return Mock(wait=wait)

        def simctl(command, *, timeout, **kwargs):
            nonlocal clock
            self.commands.append((command[2], timeout))
            clock += 10
            if command[2] == "create":
                return FRESH

        first = Mock(side_effect=[False, True])
        with patch("time.monotonic", lambda: clock), patch("subprocess.Popen", side_effect=spawn), \
             patch("subprocess.run", side_effect=simctl), patch("subprocess.check_output", side_effect=simctl), \
             patch.dict(check["display"], {"display_ready": Mock(return_value=True)}), \
             patch.dict(check["main"].__globals__, {"journey": first}), redirect_stdout(io.StringIO()):
            check["main"]()
        self.assertEqual(waits, [1620, 190])
        self.assertEqual(self.commands, [("shutdown", 220), ("create", 210), ("bootstatus", 200),
                                         ("shutdown", 25), ("delete", 25)])
        self.assertEqual(first.call_args_list, [call(UDID, Path(".build"), retry=False, receipt=ANY),
                                                call(FRESH, Path(".build/replay"), retry=True, receipt=None)])
        self.assertEqual((proof / "initial/progress.txt").read_text(), "initial\n")

    @patch.dict(os.environ, GITHUB_ACTIONS="true", IOS_RUNTIME="27.0", IOS_UDID=UDID,
                IOS_PREBUILT_UDID=UDID, IOS_WAS_COLD="True")
    def test_ci_timeout_stops_only_its_group_and_preserves_filtered_evidence(self):
        proof = check["PROOF"] / "progress.txt"
        proof.parent.mkdir(parents=True)
        proof.write_text("XCTest\n")
        child = Mock(pid=321, returncode=None)
        child.wait.side_effect = [subprocess.TimeoutExpired(UDID, 1620), -9]
        with patch("time.monotonic", return_value=0), patch("subprocess.Popen", return_value=child) as spawn, \
             patch("os.killpg") as stop, patch("subprocess.run") as run, redirect_stdout(io.StringIO()), \
             self.assertRaisesRegex(SystemExit, "Essai 1 · Délai partagé"):
            check["main"]()
        spawn.assert_called_once()
        self.assertTrue(spawn.call_args.kwargs["start_new_session"])
        stop.assert_called_once_with(child.pid, signal.SIGKILL)
        self.assertEqual(child.wait.call_args_list, [call(timeout=1620), call(timeout=5)])
        run.assert_called_once()
        self.assertEqual(run.call_args.args[0], ["xcrun", "simctl", "shutdown", UDID])
        self.assertEqual(proof.read_text(), "XCTest\niOS · Essai 1 · Délai partagé de 27 minutes épuisé\n")

    def test_ci_only_explicit_complete_verdicts_are_accepted(self):
        for status, marker, retry in [(0, b"", False), (1, b"passed", False), (-9, b"replay", False),
                                      (0, b"replay", True), (0, b"unexpected", False),
                                      (0, b"released:", False), (0, b"released:replay", False),
                                      (0, b"released:passed", True), (1, b"released:passed", False)]:
            def spawn(command, **kwargs):
                os.write(int(command[-1]), marker)
                return Mock(wait=Mock(return_value=status))

            with self.subTest(status=status, marker=marker, retry=retry), patch("time.monotonic", return_value=5), \
                 patch("subprocess.Popen", side_effect=spawn), patch("os.killpg") as stop, \
                 self.assertRaisesRegex(SystemExit, "Parcours interrompu"):
                check["run_attempt"](UDID, 10, retry)
            stop.assert_not_called()

    def test_ci_expired_budget_cannot_launch_or_accept_a_late_replay(self):
        with patch("time.monotonic", return_value=10), patch("subprocess.Popen") as spawn, \
             self.assertRaisesRegex(SystemExit, "Essai 2 · Délai partagé"):
            check["run_attempt"](FRESH, 10, retry=True)
        spawn.assert_not_called()

        def finished(command, **kwargs):
            os.write(int(command[-1]), b"passed")
            return Mock(wait=Mock(return_value=0))

        with patch("time.monotonic", side_effect=[1, 2, 11]), patch("subprocess.Popen", side_effect=finished), \
             patch("os.killpg") as stop, self.assertRaisesRegex(SystemExit, "Essai 2 · Délai partagé"):
            check["run_attempt"](FRESH, 10, retry=True)
        stop.assert_not_called()

    @patch.dict(os.environ, GITHUB_ACTIONS="true", IOS_UDID=UDID, IOS_RUNTIME="27.2")
    def test_ci_27_2_still_runs_in_process(self):
        with patch.dict(check["main"].__globals__, {"journey": Mock(return_value=True)}) as functions, \
             patch("subprocess.Popen") as spawn:
            check["main"]()
            functions["journey"].assert_called_once_with(UDID, Path(".build"), retry=False, receipt=None)
            spawn.assert_not_called()

    def test_ci_worker_receives_its_device_and_private_result_descriptor(self):
        # Run the real worker in a new interpreter without Xcode or a simulator.
        script = Path("worker.py")
        script.write_text(f"""import os, runpy, sys
from pathlib import Path
worker = runpy.run_path({str(CHECK_PATH)!r})["worker"]

def fake(udid, build, retry, receipt=None):
    assert os.getpgrp() == os.getpid()
    assert udid == ("{FRESH}" if retry else "{UDID}")
    assert build == Path(".build/replay" if retry else ".build")
    return retry

worker.__globals__["journey"] = fake
worker(sys.argv[1] == "--replay", int(sys.argv[2]))
""")
        with patch.dict(check["run_attempt"].__globals__, {"__file__": str(script)}):
            deadline = time.monotonic() + 30
            self.assertFalse(check["run_attempt"](UDID, deadline))
            self.assertTrue(check["run_attempt"](FRESH, deadline, retry=True))

    @patch.dict(os.environ, GITHUB_ACTIONS="true", IOS_RUNTIME="27.0", IOS_UDID=UDID,
                IOS_PREBUILT_UDID=UDID, IOS_WAS_COLD="True", IOS_DEVICE_TYPE=MODEL)
    def test_ci_replay_shutdown_timeout_still_releases_only_the_temporary_phone(self):
        check["PROOF"].mkdir(parents=True)

        def simctl(command, **kwargs):
            self.commands.append(command[2:])
            if command[2:] == ["shutdown", FRESH]:
                raise subprocess.TimeoutExpired(command, kwargs["timeout"])

        with patch.dict(check["main"].__globals__, {"run_attempt": Mock(side_effect=[False, True]),
                                                    "boot_simulator": Mock()}), redirect_stdout(io.StringIO()), \
             patch("subprocess.run", side_effect=simctl), patch("subprocess.check_output", return_value=FRESH), \
             self.assertRaises(subprocess.TimeoutExpired):
            check["main"]()
        self.assertEqual(self.commands, [["shutdown", UDID], ["shutdown", FRESH], ["delete", FRESH]])

    def play_prepared_ci(self, *, status=0, cold=True):
        self.make_plan()

        def spawn(command, *, env, **kwargs):
            def wait(timeout):
                with patch.dict(os.environ, env):
                    try:
                        check["worker"](command[-2] == "--replay", int(command[-1]))
                    except SystemExit:
                        return 1
                return 0
            return Mock(wait=wait)

        self.statuses = [status]
        with patch.dict(os.environ, IOS_PREBUILT_UDID=UDID), patch("subprocess.Popen", side_effect=spawn):
            self.play("27.0", ci=True, cold=cold)

    def test_ci_cold_success_reads_system_then_releases_before_all_exports(self):
        tool = self.tool

        def unavailable_log(args, **kwargs):
            result = tool(args, **kwargs)
            if args[2] == "spawn":
                raise subprocess.TimeoutExpired(UDID, 40)
            return result

        self.tool = unavailable_log
        self.play_prepared_ci()
        self.assertEqual([a[2] for a in self.commands], ["spawn", "shutdown", "get", "export", "export"])
        self.assertEqual(self.commands[1][3], UDID)
        proof = check["PROOF"]
        diagnostic = json.loads((proof / "diagnostic.json").read_text())
        self.assertEqual(diagnostic["systemLog"], {"available": False, "indicators": []})
        self.assertEqual(json.loads((proof / "summary.json").read_text())["result"], "Passed")
        self.assertTrue((proof / "scene.png").exists())
        progress = (proof / "progress.txt").read_text()
        self.assertIn("Simulateur arrêté, lecture du résumé · +", progress)
        self.assertNotIn(UDID, progress)

    def test_ci_early_release_never_suppresses_a_late_crash_or_repeats_shutdown(self):
        with patch.dict(check["collect"].__globals__, {"scan_reports": Mock(return_value=([{"code": 7}], [], set()))}), \
             self.assertRaisesRegex(SystemExit, "Parcours interrompu"):
            self.play_prepared_ci()
        self.assertEqual([a[2] for a in self.commands], ["spawn", "shutdown", "get", "export", "export"])
        self.assertEqual(json.loads((check["PROOF"] / "diagnostic.json").read_text())["crashes"], [{"code": 7}])

    def test_ci_unconfirmed_early_release_keeps_parent_fallback(self):
        tool = self.tool

        def timeout(args, **kwargs):
            result = tool(args, **kwargs)
            if args[2] == "shutdown" and len(self.commands) == 2:
                raise subprocess.TimeoutExpired(UDID, 25)
            return result

        self.tool = timeout
        self.play_prepared_ci()
        self.assertEqual([a[2] for a in self.commands], ["spawn", "shutdown", "get", "export", "export", "shutdown"])

    def test_ci_first_failure_keeps_phone_running_for_diagnostics(self):
        with self.assertRaisesRegex(SystemExit, "Parcours interrompu"):
            self.play_prepared_ci(status=1)
        self.assertEqual([a[2] for a in self.commands], ["get", "export", "spawn", "export", "shutdown"])

    def test_ci_warm_phone_stays_booted_after_success(self):
        self.play_prepared_ci(cold=False)
        self.assertEqual([a[2] for a in self.commands], ["get", "export", "spawn", "export"])

    def test_release_only_the_prepared_cold_27_0_simulator(self):
        env = dict(IOS_UDID=UDID, IOS_PREBUILT_UDID=UDID, IOS_WAS_COLD="True", IOS_RUNTIME="27.0")
        with patch.dict(os.environ, env, clear=True), patch("subprocess.run") as run, redirect_stdout(io.StringIO()):
            for key, value in (("IOS_WAS_COLD", "False"), ("IOS_WAS_COLD", ""), ("IOS_RUNTIME", "27.2"),
                               ("IOS_PREBUILT_UDID", FRESH)):
                with patch.dict(os.environ, {key: value}):
                    check["release_simulator"]()
            with patch.dict(os.environ, IOS_UDID="all", IOS_PREBUILT_UDID="all"), self.assertRaises(SystemExit):
                check["release_simulator"]()
            run.assert_not_called()
            check["release_simulator"]()
            run.assert_called_once_with(["xcrun", "simctl", "shutdown", UDID],
                                        timeout=25, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def test_release_warning_keeps_evidence_and_simulator_details_private(self):
        env = dict(IOS_UDID=UDID, IOS_PREBUILT_UDID=UDID, IOS_WAS_COLD="True", IOS_RUNTIME="27.0")
        for error in (subprocess.TimeoutExpired(UDID, 25), subprocess.CalledProcessError(1, UDID), OSError(UDID)):
            with patch.dict(os.environ, env, clear=True), patch("subprocess.run", side_effect=error) as run, \
                 redirect_stdout(io.StringIO()) as output:
                check["release_simulator"]()
                run.assert_called_once()
                self.assertIn("::warning::", output.getvalue())
                self.assertNotIn(UDID, output.getvalue())

    def test_release_preserves_the_test_verdict_and_reserves_the_last_minute(self):
        env = dict(IOS_UDID=UDID, IOS_PREBUILT_UDID=UDID, IOS_WAS_COLD="True", IOS_RUNTIME="27.0")
        for elapsed, count in ((75, 1), (29 * 60, 0)):
            for outcome in (True, SystemExit("XCTest failed")):
                with self.subTest(elapsed=elapsed, outcome=outcome), patch.dict(os.environ, env, clear=True), \
                     patch.dict(check["main"].__globals__, {"journey": Mock(side_effect=[outcome])}), \
                     patch("time.monotonic", side_effect=[0, elapsed, elapsed]), redirect_stdout(io.StringIO()), \
                     patch("subprocess.run", side_effect=subprocess.TimeoutExpired(UDID, 25)) as run:
                    if outcome is True:
                        check["main"]()
                    else:
                        with self.assertRaisesRegex(SystemExit, "XCTest failed"):
                            check["main"]()
                    self.assertEqual(run.call_count, count)

    def test_replay_already_released_the_initial_phone(self):
        env = dict(IOS_UDID=UDID, IOS_PREBUILT_UDID=UDID, IOS_WAS_COLD="True", IOS_RUNTIME="27.0",
                   IOS_DEVICE_TYPE=MODEL)
        Path(".build/ui-proof").mkdir(parents=True)
        with patch.dict(os.environ, env, clear=True), patch("subprocess.run", side_effect=self.tool), \
             patch("subprocess.check_output", side_effect=self.tool), redirect_stdout(io.StringIO()), \
             patch.dict(check["main"].__globals__, {"journey": Mock(side_effect=[False, True]), "boot_simulator": Mock()}):
            check["main"]()
            self.assertEqual([args[-1] for args in self.commands if args[2] == "shutdown"], [UDID, FRESH])

    def test_select_warm_phone_only_in_the_requested_27_0_runtime(self):
        cold = dict(name="iPhone 18 Pro", isAvailable=True, udid=UDID,
                    deviceTypeIdentifier=MODEL, state="Shutdown")
        warm = dict(cold, udid=FRESH, state="Booted")
        unavailable = dict(warm, isAvailable=False)
        other = dict(warm, name="iPhone 18")
        for runtime, phones, expected in (
            ("27.0", [cold, warm], warm),
            ("27.0", [warm, cold], warm),
            ("27.0", [unavailable, other, cold], cold),
            ("27.0", [unavailable, other], None),
            ("27.2", [cold, warm], cold),
        ):
            inventory = {"com.apple.CoreSimulator.SimRuntime.iOS-27-1": [warm],
                         "com.apple.CoreSimulator.SimRuntime.iOS-" + runtime.replace(".", "-"): phones}
            env = Path("github.env")
            env.write_text("EXISTING=1\n")
            with self.subTest(runtime=runtime, phones=phones), \
                 patch.dict(os.environ, IOS_RUNTIME=runtime, GITHUB_ENV=str(env)), \
                 patch("subprocess.check_output", side_effect=[runtime + "\n", json.dumps({"devices": inventory})]) as run:
                if expected is None:
                    with self.assertRaisesRegex(SystemExit, "indisponible"):
                        check["select_simulator"]()
                    self.assertEqual(env.read_text(), "EXISTING=1\n")
                else:
                    check["select_simulator"]()
                    self.assertEqual(env.read_text().splitlines(), [
                        "EXISTING=1", "IOS_UDID=" + expected["udid"], "IOS_DEVICE_TYPE=" + MODEL,
                        "IOS_WAS_COLD=" + str(expected == cold)])
                self.assertEqual(run.call_args_list, [
                    call(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"], text=True, timeout=45),
                    call(["xcrun", "simctl", "list", "devices", "available", "-j"], timeout=45)])

    def test_wrong_sdk_stops_before_selecting_a_phone(self):
        for runtime, sdk in [("27.0", "27.2"), ("27.2", "27.0"), ("27.2", "27.20"), ("27.0", "")]:
            with self.subTest(runtime=runtime, sdk=sdk), patch.dict(os.environ, IOS_RUNTIME=runtime), \
                 patch("subprocess.check_output", return_value=sdk) as run:
                with self.assertRaisesRegex(SystemExit, "SDK simulateur"):
                    check["select_simulator"]()
                run.assert_called_once_with(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"],
                                            text=True, timeout=45)

    def test_capture_failures_keep_private_details_out_of_the_boot_report(self):
        for error, status in ((OSError("private"), "io-error"),
                              (subprocess.CalledProcessError(1, ["private"]), "command-error")):
            probes = []
            with self.subTest(status=status), patch("subprocess.run", side_effect=error), \
                 patch("time.monotonic", side_effect=[0, 0, 1, 1, 1]):
                self.assertFalse(check["display"]["display_ready"](UDID, 1, probes=probes))
            self.assertEqual(probes, [{"status": status, "limitSeconds": 1, "elapsedSeconds": 1}])

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0"})
    def test_boot_checks_a_private_frame_within_one_budget(self):
        now = 0
        probes = []

        def simulate(args, **kwargs):
            nonlocal now
            self.assertTrue(kwargs["check"])
            self.assertEqual(args[:2], ["xcrun", "simctl"])
            self.assertEqual(args[3], UDID)
            self.assertLessEqual(now + kwargs["timeout"], 300)
            self.commands.append(args[2])
            if args[2] == "bootstatus":
                now += 265
            elif args[2] == "io":
                self.assertEqual(args[4], "screenshot")
                path = args[-1]
                self.assertNotIn(check["PROOF"].resolve(), path.resolve().parents)
                probes.append(path)
                png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + b"private" + b"\0\0\0\0IEND\xaeB\x60\x82"
                path.write_bytes(png[:-5] if len(probes) == 1 else png)
                now += 1

        with patch("time.monotonic", lambda: now), patch("time.sleep"), \
             patch("subprocess.run", side_effect=simulate), redirect_stdout(io.StringIO()):
            check["boot_simulator"](UDID)
        self.assertEqual(self.commands, ["bootstatus", "io", "io"])
        self.assertFalse(any(path.exists() for path in probes))
        report, = check["PROOF"].iterdir()
        self.assertEqual(json.loads(report.read_text()), {
            "bootSeconds": 265, "displaySeconds": 2, "elapsedSeconds": 267, "stage": "ready",
            "probes": [{"status": "invalid-png", "limitSeconds": 35, "elapsedSeconds": 1},
                       {"status": "ready", "limitSeconds": 34, "elapsedSeconds": 1}]})

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0"})
    def test_stalled_screen_probe_can_recover_without_extending_boot(self):
        for recover in (True, False):
            with self.subTest(recover=recover):
                now = 0
                timeouts = []

                def advance(seconds):
                    nonlocal now
                    now += seconds

                def simulate(args, *, check, timeout):
                    self.assertTrue(check)
                    if args[2] == "bootstatus":
                        advance(83)
                        return
                    self.assertEqual(args[2:5], ["io", UDID, "screenshot"])
                    timeouts.append(timeout)
                    if len(timeouts) == 1 or not recover:
                        advance(timeout)
                        raise subprocess.TimeoutExpired(args, timeout)
                    advance(89)
                    args[-1].write_bytes(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + b"\0\0\0\0IEND\xaeB\x60\x82")

                with patch("time.monotonic", lambda: now), patch("time.sleep", side_effect=advance), \
                     patch("subprocess.run", side_effect=simulate), redirect_stdout(io.StringIO()):
                    if recover:
                        check["boot_simulator"](UDID)
                    else:
                        with self.assertRaisesRegex(SystemExit, "Affichage iOS indisponible"):
                            check["boot_simulator"](UDID)
                report = json.loads((check["PROOF"] / "simulator.json").read_text())
                self.assertEqual(timeouts, [120, 96])
                self.assertEqual(report["probes"], [
                    {"status": "timeout", "limitSeconds": 120, "elapsedSeconds": 120},
                    {"status": "ready" if recover else "timeout", "limitSeconds": 96,
                     "elapsedSeconds": 89 if recover else 96}])
                self.assertEqual(report["stage"], "ready" if recover else "display")
                self.assertEqual(report["elapsedSeconds"], 293 if recover else 300)

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0"})
    def test_boot_failure_never_launches_the_game_or_retries_xctest(self):
        for stage in ("bootstatus", "display"):
            with self.subTest(stage=stage):
                def simulate(args, **kwargs):
                    if args[2] == stage:
                        raise subprocess.TimeoutExpired(args, kwargs["timeout"])

                with patch("subprocess.run", side_effect=simulate) as run, redirect_stdout(io.StringIO()), \
                     patch.dict(check["display"], display_ready=Mock(return_value=False)), \
                     self.assertRaises(SystemExit if stage == "display" else subprocess.TimeoutExpired):
                    check["boot_simulator"](UDID)
                run.assert_called_once_with(["xcrun", "simctl", "bootstatus", UDID, "-b"], check=True, timeout=300)
                report = json.loads((check["PROOF"] / "simulator.json").read_text())
                self.assertEqual(report["stage"], stage)
                self.assertNotIn(UDID, str(report))

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0"})
    def test_cold_27_0_display_gets_the_remaining_time_without_an_app_inventory(self):
        # The interrupted time trial took 93 s to boot, then spent 185 s in
        # listapps. Only the screen is needed before starting XCTest.
        ready = Mock(return_value=True)
        with patch("subprocess.run") as run, patch("time.monotonic", side_effect=[0, 93, 147, 147]), \
             patch.dict(check["display"], display_ready=ready), redirect_stdout(io.StringIO()):
            check["boot_simulator"](UDID)
        run.assert_called_once_with(["xcrun", "simctl", "bootstatus", UDID, "-b"], check=True, timeout=300)
        ready.assert_called_once_with(UDID, 207, probes=[])

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0"})
    def test_boot_cannot_borrow_the_test_budget(self):
        with patch("subprocess.run") as run, patch("time.monotonic", side_effect=[0, 300, 300]), \
             redirect_stdout(io.StringIO()), self.assertRaises(SystemExit):
            check["boot_simulator"](UDID)
        run.assert_called_once_with(["xcrun", "simctl", "bootstatus", UDID, "-b"], check=True, timeout=300)

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.2"})
    def test_27_2_still_only_waits_for_bootstatus(self):
        with patch("subprocess.run") as run:
            check["boot_simulator"](UDID)
        run.assert_called_once_with(["xcrun", "simctl", "bootstatus", UDID, "-b"], check=True, timeout=300)
        self.assertFalse(check["PROOF"].exists())

    def test_camera_groups_keep_global_indices_and_cover_the_full_journey_once(self):
        tracks = ["cuisine", "--bedroom", "--workshop", "--sandbox-square", "--forest-picnic", "--christmas-garden"]
        results = []
        for name in (check["CAMERA_HOME"], check["CAMERA_OUTDOORS"], CAMERAS):
            progress = check["JourneyProgress"](name, False)
            progress.note = Mock()
            progress.observe(f"Test Case '-[TurboMietteUITests.TurboMietteUITests {name}]' started.")
            for track in tracks:
                progress.observe(f"TM_COCKPIT track={track} step=complete")
            results.append([c.args[0] for c in progress.note.call_args_list if c.args[0].startswith("Circuit terminé")])
        expected = [f"Circuit terminé {index}/6" for index in range(1, 7)]
        self.assertEqual(results, [expected[:3], expected[3:], expected])

    def test_camera_group_build_and_execution_select_only_the_requested_test(self):
        flag = "OTHER_SWIFT_FLAGS=$(inherited) -DTM_CAMERA_GROUPS"
        for name in (check["CAMERA_HOME"], check["CAMERA_OUTDOORS"], CAMERAS, TEST):
            with self.subTest(test=name), patch.dict(os.environ, {"TEST_NAME": name}):
                build = check["xcode_command"](UDID, "build-for-testing")
                run = check["xcode_command"](UDID, "test-without-building", Path("modes.xcresult"))
                for args in (build, run):
                    self.assertEqual(flag in args, name in (check["CAMERA_HOME"], check["CAMERA_OUTDOORS"]))
                self.assertEqual([arg for arg in run if arg.startswith("-only-testing:")],
                                 [f"-only-testing:TurboMietteUITests/TurboMietteUITests/{name}"])

    def test_pause_interruption_in_kitchen_cannot_replay_the_outdoor_group(self):
        match = check["matches_xctest_failure"]
        home, outside = check["CAMERA_HOME"], check["CAMERA_OUTDOORS"]
        capture = resume_capture(86.91)
        self.assertTrue(match(home, PAUSE_LOG.replace(CAMERAS, home), 13637, 13637, capture))
        self.assertFalse(match(outside, PAUSE_LOG.replace(CAMERAS, home), 13637, 13637, capture))
        self.assertFalse(match(outside, PAUSE_LOG.replace(CAMERAS, outside), 13637, 13637, capture))

    def test_camera_setup_and_provisional_instruments_are_reported_without_raw_logs(self):
        progress = check["JourneyProgress"](CAMERAS, False)
        progress.note = Mock()
        for line in (f"Test Case '-[TurboMietteUITests.TurboMietteUITests {CAMERAS}]' started.",
                     "    t =   233.01s Set Up", "    t =   283.46s     Open fr.pieper.turbomiette",
                     "    t =   401.00s Open fr.pieper.turbomiette", "TM_COCKPIT track=--forest-picnic step=start",
                     "TM_COCKPIT track=--forest-picnic step=controls", "TM_INSTRUMENTS track=--forest-picnic recovered=1",
                     "TM_INSTRUMENTS track=--forest-picnic recovered=2 private",
                     "TM_INSTRUMENTS track=--forest-picnic recovered=2",
                     "TM_COCKPIT track=--forest-picnic step=switch", "TM_COCKPIT track=--forest-picnic step=paused",
                     "TM_COCKPIT track=--forest-picnic step=switched", "TM_COCKPIT track=--forest-picnic step=overview",
                     "TM_COCKPIT track=--forest-picnic step=tapped", "TM_COCKPIT track=--forest-picnic step=verified", "TM_COCKPIT track=--forest-picnic step=complete",
                     "Test Case 'unrelated' started.", "TM_COCKPIT track=--christmas-garden step=complete"):
            progress.observe(line)
        self.assertEqual([call.args[0] for call in progress.note.call_args_list],
                         ["Début du parcours XCTest", "Préparation XCTest à 233.01 s", "Première ouverture à 283.46 s",
                          "Menu prêt 5/6", "Première mise à jour 5/6", "Habitacle complet au relevé 2 · circuit 5/6",
                          "Changement de caméra 5/6", "Guide de pause visible 5/6", "Caméra changée en pause 5/6",
                          "Retour en vue aérienne 5/6", "Toucher de la caméra terminé 5/6",
                          "Vue pilote et carte vérifiées 5/6", "Circuit terminé 5/6"])

    def test_first_launch_steps_are_ordered_and_scoped_to_trial_and_promenade(self):
        for test in (check["TRIAL"], check["PROMENADE"], check["LESSON"]):
            progress = check["JourneyProgress"](test, False)
            progress.note = Mock()
            for line in ("t = 0.40s Open fr.pieper.turbomiette",
                         f"Test Case '-[TurboMietteUITests.TurboMietteUITests {test}]' started.",
                         "t = 0.50s Launch fr.pieper.turbomiette", "t = 0.80s Open fr.pieper.turbomiette",
                         "t = 1.00s Launch fr.pieper.turbomiette private", "t = 1.20s Setting up automation session",
                         "t = 1.30s Launch fr.pieper.turbomiette", "t = 1.40s Launch fr.pieper.turbomiette",
                         "t = 2.00s Wait for fr.pieper.turbomiette to idle",
                         "t = 2.50s     Setting up automation session",
                         "t = 3.00s Wait for another.app to idle", "t = 3.90s Wait for fr.pieper.turbomiette to idle",
                         "t = 4.50s Wait for fr.pieper.turbomiette to idle", "TM_TRIAL step=menu"):
                progress.observe(line)
            expected = ["Début du parcours XCTest", "Première ouverture à 0.80 s"]
            if test != check["LESSON"]:
                expected += ["Lancement de l’app à 1.30 s", "Connexion de XCTest à 2.50 s",
                             "Attente de stabilité au lancement à 3.90 s"]
            if test == check["TRIAL"]:
                expected.append("Bouton Jouer présent")
            self.assertEqual([call.args[0] for call in progress.note.call_args_list], expected)

    def test_incomplete_launch_does_not_consume_a_later_idle_wait(self):
        for test, end in ((check["TRIAL"], 'Waiting 20.0s for "playButton" Button to exist'),
                          (check["PROMENADE"], "TM_CUP round=1 step=opening")):
            progress = check["JourneyProgress"](test, False)
            progress.note = Mock()
            for event in (f"Test Case '-[TurboMietteUITests.TurboMietteUITests {test}]' started.",
                          "t = 1.20s Open fr.pieper.turbomiette", "t = 1.50s Launch fr.pieper.turbomiette",
                          "t = 2.00s Setting up automation session", end, "t = 3.00s Wait for fr.pieper.turbomiette to idle"):
                progress.observe(event)
            self.assertNotIn("Attente de stabilité au lancement à 3.00 s",
                             [call.args[0] for call in progress.note.call_args_list])

    def test_trial_records_the_post_delivery_wait_and_first_frame_only_in_its_case(self):
        for test in (check["TRIAL"], check["LESSON"]):
            progress = check["JourneyProgress"](test, False)
            progress.note = Mock()
            for event in (f"Test Case '-[TurboMietteUITests.TurboMietteUITests {test}]' started.",
                          "    t = 37.00s Synthesize event",
                          '    t = 40.94s Tap "startRaceButton" Button',
                          "    t = 40.94s Wait for fr.pieper.turbomiette to idle",
                          "    t = 41.28s Synthesize event",
                          "    t = 41.60s Wait for fr.pieper.turbomiette to idle",
                          "TM_TRIAL step=tapped", "TM_TRIAL step=frame ms=-3",
                          "TM_TRIAL step=frame ms=125 private", "TM_TRIAL step=frame ms=45000",
                          "TM_TRIAL step=frame ms=125", "TM_TRIAL step=title", "TM_TRIAL step=hud",
                          "TM_TRIAL step=steer", "    t = 76.25s Synthesize event",
                          "Test Case 'unrelated' started.", "TM_TRIAL step=frame ms=9"):
                progress.observe(event)
            expected = ["Début du parcours XCTest", "Départ demandé"]
            if test == check["TRIAL"]:
                expected.extend(["Envoi du toucher de départ à 41.28 s",
                                 "Attente de stabilité après le toucher à 41.60 s",
                                 "Retour du toucher de départ", "Première mise à jour confirmée après 125 ms d’attente",
                                 "Titre CHRONO visible", "Tableau de bord solo vérifié", "Direction actionnée"])
            self.assertEqual([call.args[0] for call in progress.note.call_args_list], expected)

    def test_interruption_before_xctest_has_distinct_filtered_milestones(self):
        launch = STALL_LOG.splitlines()[1]
        timeout = ("2026-12-19 18:14:54.780 xcodebuild[6362:25041]  IDETestOperationsObserverDebug: "
                   "Failure collecting diagnostics from simulator: Timed out after 600.0 seconds "
                   "while waiting for a response from the invoked process")
        killed = ("\tTurboMietteUITests-Runner (14956) encountered an error "
                  "(Test crashed with signal kill before establishing connection.)")
        progress = check["JourneyProgress"](check["PROMENADE"], False)
        check["PROOF"].mkdir(parents=True, exist_ok=True)
        with redirect_stdout(io.StringIO()) as console:
            for line in (launch, timeout, killed):
                progress.observe(line + " private")
                progress.observe(line.replace("TurboMietteUITests-Runner", "AnotherRunner")
                                 .replace("xcodebuild", "OtherTool"))
            self.assertFalse(console.getvalue())
            for line in (launch, launch, timeout, killed, "TM_CUP round=1 step=opening"):
                progress.observe(line)
        expected = ["iOS · Essai 1 · Processus de test démarré",
                    "iOS · Essai 1 · Délai dépassé pendant la collecte des diagnostics du simulateur",
                    "iOS · Essai 1 · Processus de test arrêté avant la connexion XCTest"]
        self.assertFalse(progress.active)
        self.assertEqual(console.getvalue().splitlines(), ["::notice::" + line for line in expected])
        self.assertEqual((check["PROOF"] / "progress.txt").read_text().splitlines(), expected)

    @patch.dict(os.environ, {"IOS_PREBUILT_UDID": UDID})
    def test_simulator_discovery_keeps_the_exact_device_and_fails_closed(self):
        self.make_plan()
        self.test = check["PROMENADE"]
        self.statuses = [70]
        self.log = "xcodebuild: error: Unable to find a device matching the provided destination specifier:"
        with self.assertRaisesRegex(SystemExit, "xcodebuild 70"):
            self.play(runtime="27.0")
        command, = self.attempts
        self.assertEqual(command[command.index("-destination") + 1], f"platform=iOS Simulator,id={UDID}")
        self.assertEqual(command[command.index("-destination-timeout") + 1], "180")
        self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{self.test}", command)
        self.assertEqual(command[-1], "test-without-building")

    def test_unavailable_destination_is_reported_without_identifiers(self):
        check["PROOF"].mkdir(parents=True)
        progress = check["JourneyProgress"](check["PROMENADE"], False)
        with redirect_stdout(io.StringIO()) as console:
            progress.observe("Writing result bundle at path:")
            progress.observe("/Users/private/project/modes.xcresult")
            progress.observe("xcodebuild: error: Unable to find a device matching the provided destination specifier:")
            progress.observe(f"  {{ platform:iOS Simulator, id:{UDID} }}")
        self.assertFalse(progress.active)
        self.assertEqual(console.getvalue().splitlines(), [
            "::notice::iOS · Essai 1 · Création du rapport Xcode",
            "::notice::iOS · Essai 1 · Simulateur introuvable pour Xcode",
        ])

    def test_verdict_requires_the_active_case_and_a_complete_line(self):
        case = f"Test Case '-[TurboMietteUITests.TurboMietteUITests {TEST}]'"
        for verdict, label in (("passed", "Cas XCTest réussi"), ("failed", "Cas XCTest en échec")):
            progress = check["JourneyProgress"](TEST, False)
            progress.note = Mock()
            result = f"{case} {verdict} (221.650 seconds)."
            progress.observe(result)
            for other in (result + " private", result.replace(TEST, CAMERAS), result.replace("221.650", "private")):
                progress.observe(case + " started.")
                progress.observe(other)
                self.assertFalse(progress.active)
            self.assertEqual(progress.note.call_args_list, [call("Début du parcours XCTest")] * 3)
            progress.observe(case + " started.")
            progress.observe(result)
            self.assertFalse(progress.active)
            progress.observe(result)
            self.assertEqual(progress.note.call_args_list[-2:], [call("Début du parcours XCTest"), call(label)])

    def test_xcode_exit_drains_the_pipe_even_if_a_helper_keeps_it_open(self):
        check["PROOF"].mkdir(parents=True)
        case = f"Test Case '-[TurboMietteUITests.TurboMietteUITests {TEST}]'".encode()
        log = Path(".build/ui.log")
        first = case + b" started.\r\n" + case[:20]
        last = case[20:] + b" passed (221.650 seconds).\nfinal fragment"
        reader, writer = os.pipe()
        with os.fdopen(reader, "rb") as pipe, os.fdopen(writer, "wb", buffering=0) as helper, \
             patch("subprocess.Popen") as spawn, redirect_stdout(io.TextIOWrapper(io.BytesIO())):
            proc = spawn.return_value.__enter__.return_value
            proc.stdout = pipe
            proc.wait.return_value = 70
            helper.write(first)

            def poll():
                if proc.poll.call_count == 1:
                    return None
                if proc.poll.call_count == 2:
                    helper.write(last)
                self.assertLessEqual(proc.poll.call_count, 3)
                return 70

            proc.poll.side_effect = poll
            self.assertEqual(check["run_xcode"](["xcodebuild"], log, check["JourneyProgress"](TEST, False)), 70)
            self.assertFalse(helper.closed)
        self.assertEqual(log.read_bytes(), first + last)
        self.assertEqual((check["PROOF"] / "progress.txt").read_text().splitlines()[-2:], [
            "iOS · Essai 1 · Début du parcours XCTest", "iOS · Essai 1 · Cas XCTest réussi"])
        self.assertFalse((check["PROOF"] / "summary.json").exists())

    def test_interrupted_xcode_preserves_notices_before_export(self):
        console = io.BytesIO()
        proof = check["PROOF"] / "progress.txt"
        start = b"TM_COCKPIT track=cuisine step=launch\n"
        case = f"Test Case '-[TurboMietteUITests.TurboMietteUITests {CAMERAS}]' started.\n".encode()

        def interrupted():
            self.assertIn("Processus xcodebuild créé", proof.read_text())
            yield start  # Before this case, not a milestone.
            self.assertNotIn("circuit", proof.read_text())
            yield case
            yield b"/Users/private/path \xff\n"
            yield start
            yield start
            yield b"TM_COCKPIT track=--bedroom step=launch private\n"
            yield b"Test Case 'unrelated' started.\n"
            yield b"TM_COCKPIT track=--workshop step=launch\n"
            # A timeout may interrupt the next read without closing the streams.
            last = b"Waiting for test runner\n"
            yield last
            self.assertTrue(console.getvalue().endswith(last))
            self.assertTrue(Path(".build/ui.log").read_bytes().endswith(last))
            self.assertIn(b"circuit 1/6", console.getvalue())  # Already flushed.
            raise KeyboardInterrupt

        with patch.dict(os.environ, {"TEST_NAME": CAMERAS}), patch("subprocess.Popen") as process, \
             redirect_stdout(io.TextIOWrapper(console, encoding="utf-8")) as stream:
            with patch.dict(check["run_xcode"].__globals__, {"xcode_lines": lambda proc: interrupted()}), \
                 self.assertRaises(KeyboardInterrupt):
                check["journey"](UDID, Path(".build"))
            self.assertEqual(process.call_args.kwargs["env"]["NSUnbufferedIO"], "YES")
            self.assertEqual(process.call_args.kwargs["env"]["TEST_NAME"], CAMERAS)
            lines = stream.buffer.getvalue().decode(errors="replace").splitlines()
        expected = ["iOS · Essai 1 · Lancement de xcodebuild",
                    "iOS · Essai 1 · Processus xcodebuild créé",
                    "iOS · Essai 1 · Première sortie de xcodebuild",
                    "iOS · Essai 1 · Début du parcours XCTest",
                    "iOS · Essai 1 · Ouverture du circuit 1/6"]
        self.assertEqual(proof.read_text().splitlines(), expected)
        self.assertEqual([line for line in lines if line.startswith("::notice::")],
                         ["::notice::" + message for message in expected])
        self.assertFalse((check["PROOF"] / "summary.json").exists())

    def test_duel_follows_first_podium_and_second_room_only(self):
        progress = check["JourneyProgress"](TEST, False)
        progress.note = Mock()
        progress.observe(f"Test Case '-[TurboMietteUITests.TurboMietteUITests {TEST}]' started.")
        for event in ("TM_CUP round=1 step=opening", "TM_CUP round=1 step=frame", "TM_CUP round=1 step=hud",
                      "TM_CUP round=1 step=finish", "Added attachment named 'Coupe-classement-premiere-manche'",
                      "TM_CUP round=2 step=frame", "TM_CUP round=2 step=finish", "TM_CUP round=3 step=frame",
                      "Added attachment named 'Coupe-deuxieme-circuit-duel'"):
            progress.observe(event)
        self.assertEqual([call.args[0] for call in progress.note.call_args_list],
                         ["Début du parcours XCTest", "Ouverture · manche 1/3", "Première mise à jour · manche 1/3",
                          "Tableau de bord · manche 1/3", "Signal de fin · manche 1/3", "Capture du podium de la cuisine",
                          "Première mise à jour · manche 2/3", "Capture du duel dans la chambre"])

    def test_only_rounds_with_a_cup_probe_and_podium_can_signal_release(self):
        for test, rounds in ((TEST, 1), (check["PROMENADE"], 3), (check["SEASON"], 0)):
            with self.subTest(test=test):
                progress = check["JourneyProgress"](test, False)
                progress.note = Mock()
                progress.observe("TM_CUP round=1 step=release")
                progress.observe(f"Test Case '-[TurboMietteUITests.TurboMietteUITests {test}]' started.")
                progress.observe("TM_CUP round=1 step=release private")
                for i in range(5):
                    progress.observe(f"TM_CUP round={i} step=release")
                expected = ["Début du parcours XCTest"]
                expected.extend(f"Départ autorisé après lecture du tableau de bord · manche {i}/3"
                                for i in range(1, rounds + 1))
                self.assertEqual([call.args[0] for call in progress.note.call_args_list], expected)

    def test_cup_panel_is_distinct_from_finish_and_capture(self):
        for test, rounds in ((TEST, 1), (check["PROMENADE"], 3), (check["SEASON"], 0)):
            with self.subTest(test=test):
                progress = check["JourneyProgress"](test, False)
                progress.note = Mock()
                progress.observe(f"Test Case '-[TurboMietteUITests.TurboMietteUITests {test}]' started.")
                expected = ["Début du parcours XCTest"]
                for i in range(1, 5):
                    progress.observe(f"TM_CUP round={i} step=finish")
                    progress.observe(f"TM_CUP round={i} step=panel private")
                    progress.observe(f"TM_CUP round={i} step=panel")
                    if i <= rounds:
                        expected.extend([f"Signal de fin · manche {i}/3", f"Podium affiché · manche {i}/3"])
                self.assertEqual([call.args[0] for call in progress.note.call_args_list], expected)

    def test_only_known_controls_and_podiums_are_reported(self):
        for test, event, label in (
            (check["PROMENADE"], "Added attachment named 'Promenade-podium-2'", "Capture du podium 2/3"),
            (check["PROMENADE"], "TM_CUP round=1 step=opening", "Ouverture · manche 1/3"),
            (check["PROMENADE"], "TM_CUP round=2 step=frame", "Première mise à jour · manche 2/3"),
            (check["PROMENADE"], "TM_CUP round=3 step=hud", "Tableau de bord · manche 3/3"),
            (check["SEASON"], "Added attachment named 'Saison-podium-3'", "Capture du podium 3/3"),
            ("testSelectTimeTrialAndDriveFromTheCircuitMenu", 'Tap "pauseButton" Button', "Pause demandée"),
        ):
            progress = check["JourneyProgress"](test, False)
            progress.note = Mock()
            progress.observe(f"Test Case '-[TurboMietteUITests.TurboMietteUITests {test}]' started.")
            progress.observe("   t = 12.43s Added attachment named 'Promenade-podium-4'")
            progress.observe("TM_CUP round=4 step=frame")
            progress.observe("TM_CUP round=2 step=private")
            progress.observe("   t = 12.44s Tap \"private\" Button")
            progress.observe(f"   t =   12.45s     {event}")
            self.assertEqual([call.args[0] for call in progress.note.call_args_list],
                             ["Début du parcours XCTest", label])

    def test_first_camera_launch_timeout_stays_fatal_even_if_menu_was_active(self):
        self.test, self.crash = CAMERAS, None
        self.log = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {CAMERAS}]' started.
TM_SIMULATOR_METAL=Apple iOS simulator GPU
TM_COCKPIT track=cuisine step=launch
    t =     4.41s Open fr.pieper.turbomiette
    t =     4.41s     Launch fr.pieper.turbomiette
    t =   125.94s         Interface orientation changed to Landscape Right
UITests.swift:273: error: -[TurboMietteUITests.TurboMietteUITests {CAMERAS}] : Failed to launch <XCUIApplicationImpl: 0x1 fr.pieper.turbomiette at /app/TurboMiette.app> via Xcode: Timed out while launching application via Xcode.
    t =   283.12s Tear Down"""
        self.app_log = f"{APP_LINE}\nTM_CAMERA_MENU_ACTIVE=0\n"
        with self.assertRaises(SystemExit):
            self.play(runtime="27.0")
        self.assertEqual(len(self.attempts), 1)
        report = json.loads((check["PROOF"] / "diagnostic.json").read_text())
        self.assertEqual(report["cameraMenuIndices"], [0])
        self.assertNotIn(APP_LINE, str(report))

    def test_camera_menu_signals_are_filtered_across_launches(self):
        self.assertEqual(check["camera_menu_indices"](Path.cwd()), [])
        for folder, text in [("A", "TM_CAMERA_MENU_ACTIVE=2\nTM_CAMERA_MENU_ACTIVE=0\n"),
                             ("B", "TM_CAMERA_MENU_ACTIVE=2\nTM_CAMERA_MENU_ACTIVE=6\n"
                                   "TM_CAMERA_MENU_ACTIVE=1 extra\nother TM_CAMERA_MENU_ACTIVE=3")]:
            Path(folder).mkdir()
            (Path(folder) / "StandardOutputAndStandardError-fr.pieper.turbomiette.txt").write_text(text)
        Path("unrelated.txt").write_text("TM_CAMERA_MENU_ACTIVE=4")
        self.assertEqual(check["camera_menu_indices"](Path.cwd()), [0, 2])

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_simulator_disconnect_during_pause_replays_all_six_cameras(self, _):
        self.test, self.log, self.app_log = CAMERAS, PAUSE_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(86.91)
        self.play()
        self.assertEqual(len(self.attempts), 2)
        for command, device in zip(self.attempts, [UDID, FRESH]):
            self.assertIn(f"platform=iOS Simulator,id={device}", command)
            self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{CAMERAS}", command)
        self.assertTrue((check["PROOF"] / "initial" / "diagnostic.json").exists())

    def test_missing_app_alone_never_excuses_a_failed_pause(self):
        match = check["matches_xctest_failure"]
        for when in [86.59, 88.069999]:
            self.assertTrue(match(CAMERAS, PAUSE_LOG, 13637, 13637, resume_capture(when)))
        for when in [None, resume_capture(86.589999), resume_capture(88.07), resume_capture(91)]:
            self.assertFalse(match(CAMERAS, PAUSE_LOG, 13637, 13637, when))
        for pid in [None, 123]:
            self.assertFalse(match(CAMERAS, PAUSE_LOG, 13637, pid, resume_capture(86.91)))
        for key in ["Unable to monitor event loop", "Unable to monitor animations", "attempt #2",
                    "Cockpit-cuisine", "Interface orientation changed to Portrait", "pauseButton"]:
            self.assertFalse(match(CAMERAS, PAUSE_LOG.replace(key, "Synthesize event"), 13637, 13637,
                                   resume_capture(86.91)), key)

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_metal_loss_during_left_input_replays_the_whole_lesson(self, _):
        self.test, self.log, self.app_log = check["LESSON"], LESSON_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(70.2)
        self.play()
        self.assertEqual(len(self.attempts), 2)
        for command, device in zip(self.attempts, [UDID, FRESH]):
            self.assertIn(f"platform=iOS Simulator,id={device}", command)
            self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{self.test}", command)
        self.assertTrue((check["PROOF"] / "initial" / "diagnostic.json").exists())

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_collection_snapshot_timeout_before_the_lesson_is_fatal(self, _):
        self.test, self.app_log = check["LESSON"], APP_LINE
        # Even an incident for the same PID cannot excuse a slow UI query.
        self.crash["captureTime"] = resume_capture(307.47)
        self.log = f"""Test Case '-[TurboMietteUITests.TurboMietteUITests {self.test}]' started.
    t =     0.01s Start Test at {TEST_START:%Y-%m-%d %H:%M:%S.%f}
    t =     2.23s Launch fr.pieper.turbomiette
    t =   199.66s Find the "startSeason" Button
    t =   233.12s Find the "startSeason" Button (retry 1)
    t =   266.08s Find the "startSeason" Button (retry 2)
    t =   307.47s Requesting snapshot of accessibility hierarchy for app with pid 13637
UITests.swift:79: error: -[TurboMietteUITests.TurboMietteUITests {self.test}] : Failed to get matching snapshot: Timed out while evaluating UI query."""
        self.reject()

    def test_lesson_timeout_requires_one_process_and_a_crash_during_the_gesture(self):
        match = check["matches_xctest_failure"]
        for when in [resume_capture(68.49), resume_capture(71.299999)]:
            self.assertTrue(match(check["LESSON"], LESSON_LOG, 13637, 13637, when))
        for when in [None, "unknown", resume_capture(68.489999), resume_capture(71.30), resume_capture(75.4)]:
            self.assertFalse(match(check["LESSON"], LESSON_LOG, 13637, 13637, when))
        for app in [None, 13638]:
            self.assertFalse(match(check["LESSON"], LESSON_LOG, 13637, app, resume_capture(70.2)))

    def test_lesson_timeout_requires_exact_poll_and_return_to_portrait(self):
        for before, after in [('value == "2"', 'value == "3"'), ('Press "Left"', 'Press "Right"'),
                              ('"tutorialButton"', '"seasonMenu"'), ('"LESSON"', '"CHRONO"'),
                              ('Synthesize event', 'Tap another button'), ('to Portrait', 'to LandscapeLeft'),
                              ('XCTWaiterResult(rawValue: 2)', 'XCTWaiterResult(rawValue: 3)'),
                              ('Find the "lessonStep" Any', 'Terminate fr.pieper.turbomiette:13637'),
                              ('Capturing element debug description', 'Tap another button'),
                              ('71.31s     Find the "lessonStep" Any', '71.31s     Find the "lessonStep" StaticText')]:
            changed = LESSON_LOG.replace(before, after)
            self.assertNotEqual(changed, LESSON_LOG)
            self.assertFalse(check["matches_xctest_failure"](check["LESSON"], changed, 13637, 13637,
                                                             resume_capture(70.2)), before)
        self.assertFalse(check["matches_xctest_failure"](check["LESSON"], LESSON_LOG+"\nerror: new assertion",
                                                         13637, 13637, resume_capture(70.2)))

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_stalled_lesson_without_simulator_driver_evidence_remains_fatal(self, _):
        self.test, self.log, self.app_log = check["LESSON"], LESSON_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(70.2)
        self.crash["termination"]["namespace"] = "SIGNAL"
        self.reject()

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_metal_disconnect_during_final_title_replays_all_three_races(self, _):
        self.test, self.log, self.app_log = check["SEASON"], SEASON_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(227)
        self.play()
        self.assertEqual(len(self.attempts), 2)
        self.assertIn(f"platform=iOS Simulator,id={FRESH}", self.attempts[1])
        self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{self.test}", self.attempts[1])
        self.assertTrue((check["PROOF"] / "initial" / "diagnostic.json").exists())

    def test_final_title_requires_same_app_and_time_inside_first_lookup(self):
        match = check["matches_xctest_failure"]
        for when in [225.91, 227.629999]:
            self.assertTrue(match(check["SEASON"], SEASON_LOG, 13637, 13637, resume_capture(when)))
        for when in [None, resume_capture(225.909999), resume_capture(227.63), resume_capture(228.64)]:
            self.assertFalse(match(check["SEASON"], SEASON_LOG, 13637, 13637, when))
        for app in [None, 13638]:
            self.assertFalse(match(check["SEASON"], SEASON_LOG, 13637, app, resume_capture(227)))

    def test_final_title_rejects_unrelated_queries_or_a_second_launch(self):
        for old, new in [('Saison-podium-3', 'Saison-podium-2'), ('SAISON 3/3', 'SAISON 2/3'),
                         ('La coupe des flocons', 'Autre titre'), ('Portrait', 'Landscape Left'),
                         ('retry 1', 'retry 2'), ('specialRaceResult', 'Launch fr.pieper.turbomiette'),
                         (' - Missing final season title', ''), ('playAgainButton', 'nextRoundButton'),
                         ("Added attachment named 'Saison-podium-1'", 'Launch fr.pieper.turbomiette')]:
            with self.subTest(old=old):
                self.assertFalse(check["matches_xctest_failure"](
                    check["SEASON"], SEASON_LOG.replace(old, new, 1), 13637, 13637, resume_capture(227)))

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_missing_final_title_without_driver_evidence_is_fatal(self, _):
        self.test, self.log, self.app_log = check["SEASON"], SEASON_LOG, APP_LINE
        self.crash = None
        with self.assertRaises(SystemExit):
            self.play()
        self.assertEqual(len(self.attempts), 1)

    def make_plan(self):
        plan = Path(".build/ui/Build/Products/TurboMiette_iphonesimulator27.2-arm64.xctestrun")
        plan.parent.mkdir(parents=True)
        plan.touch()
        return plan

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0", "IOS_UDID": UDID})
    def test_missing_or_ambiguous_plan_stops_before_boot(self):
        with patch("subprocess.run"):
            with self.assertRaisesRegex(SystemExit, "0 trouvé"):
                check["main"](prepare=True)
            self.make_plan().with_name("Second.xctestrun").touch()
            with self.assertRaisesRegex(SystemExit, "2 trouvé"):
                check["main"](prepare=True)

    @patch.dict(os.environ, {"IOS_PREBUILT_UDID": UDID})
    def test_lost_plan_is_not_rebuilt_after_boot(self):
        with self.assertRaisesRegex(SystemExit, "0 trouvé"):
            self.play(runtime="27.0")
        self.assertEqual(self.attempts, [])

    def test_prepared_camera_groups_use_only_their_own_test_in_the_plan(self):
        plan = self.make_plan()
        for name in (check["CAMERA_HOME"], check["CAMERA_OUTDOORS"]):
            with self.subTest(test=name), patch.dict(os.environ, TEST_NAME=name, IOS_RUNTIME="27.0"):
                build = check["xcode_command"](UDID, "build-for-testing")
                command = check["xcode_command"](UDID, "test-without-building", Path("modes.xcresult"),
                                                 manifest=plan)
                self.assertIn("OTHER_SWIFT_FLAGS=$(inherited) -DTM_CAMERA_GROUPS", build)
                self.assertFalse(any(arg.startswith("OTHER_SWIFT_FLAGS=") for arg in command))
                self.assertEqual([arg for arg in command if arg.startswith("-only-testing:")],
                                 [f"-only-testing:TurboMietteUITests/TurboMietteUITests/{name}"])

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0", "IOS_UDID": UDID})
    def test_preparation_builds_once_for_the_selected_simulator(self):
        plan = self.make_plan()
        with patch("subprocess.run") as run:
            check["main"](prepare=True)
            run.assert_called_once()
            build = run.call_args.args[0]
            self.assertTrue(run.call_args.kwargs["check"])
            self.assertEqual(build[-1], "build-for-testing")
            self.assertNotIn("-resultBundlePath", build)
            self.assertNotIn("-destination-timeout", build)
        self.statuses = [0]
        with patch.dict(os.environ, {"IOS_PREBUILT_UDID": UDID}):
            self.play(runtime="27.0")
        command, = self.attempts
        self.assertEqual(command[command.index("-xctestrun")+1], str(plan))
        self.assertEqual(command[command.index("-destination")+1], build[build.index("-destination")+1])
        self.assertEqual(command[command.index("-resultBundlePath")+1], ".build/modes.xcresult")
        self.assertEqual(command[command.index("-parallel-testing-enabled")+1], "NO")
        self.assertEqual(command[command.index("-maximum-concurrent-test-simulator-destinations")+1], "1")
        for flag in ("-project", "-scheme", "-configuration", "-derivedDataPath", "-jobs"):
            self.assertNotIn(flag, command)
        self.assertNotIn("COMPILER_INDEX_STORE_ENABLE=NO", command)
        self.assertNotIn("CODE_SIGNING_ALLOWED=NO", command)
        self.assertIn(f"platform=iOS Simulator,id={UDID}", build)
        self.assertIn("COMPILER_INDEX_STORE_ENABLE=NO", build)
        self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{TEST}", command)
        self.assertEqual(command[-1], "test-without-building")

    @patch.dict(os.environ, {"IOS_RUNTIME": "27.0", "IOS_UDID": UDID})
    def test_failed_preparation_stops_before_simulator_or_retry(self):
        with patch("subprocess.run", side_effect=subprocess.CalledProcessError(65, "xcodebuild")) as run:
            with self.assertRaises(subprocess.CalledProcessError):
                check["main"](prepare=True)
            run.assert_called_once()
            self.assertEqual(run.call_args.args[0][-1], "build-for-testing")

    @patch.dict(os.environ, {"IOS_PREBUILT_UDID": UDID})
    def test_27_2_keeps_build_and_test_together(self):
        self.statuses = [0]
        self.play()
        command, = self.attempts
        self.assertEqual(command[-1], "test")
        self.assertNotIn("-destination-timeout", command)

    @patch.dict(os.environ, {"IOS_PREBUILT_UDID": FRESH})
    def test_27_0_omits_ide_index_but_still_runs_xctest(self):
        self.statuses = [0]
        self.play(runtime="27.0")
        command, = self.attempts
        self.assertIn("COMPILER_INDEX_STORE_ENABLE=NO", command)
        self.assertEqual(command[-1], "test")
        self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{TEST}", command)

    def test_pass_needs_no_replay(self):
        self.statuses = [0]
        self.play()
        self.assertEqual(len(self.attempts), 1)
        self.assertFalse(any("create" in command for command in self.commands))

    def assert_replay_reuses_build(self):
        self.assertEqual(len(self.attempts), 2)
        expected = [(UDID, "test", ".build"), (FRESH, "test-without-building", ".build/replay")]
        for args, (device, action, folder) in zip(self.attempts, expected):
            self.assertEqual(args[-1], action)
            self.assertEqual(args[args.index("-scheme") + 1], "TurboMiette")
            self.assertEqual(args[args.index("-configuration") + 1], "Debug")
            self.assertEqual(args[args.index("-derivedDataPath") + 1], ".build/ui")
            self.assertEqual(args[args.index("-resultBundlePath") + 1], f"{folder}/modes.xcresult")
            self.assertIn("COMPILER_INDEX_STORE_ENABLE=NO", args)
            self.assertIn(f"platform=iOS Simulator,id={device}", args)
            self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{self.test}", args)

    def test_export_interruption_keeps_the_filtered_summary_but_cannot_pass(self):
        self.statuses = [0]
        tool = self.tool

        def interrupted(args, **kwargs):
            if args[1:4] == ["xcresulttool", "export", "diagnostics"]:
                raise KeyboardInterrupt
            return tool(args, **kwargs)

        self.tool = interrupted
        # Measure the whole journey around the three export timestamps.
        with patch("time.monotonic", side_effect=[0, 100, 100, 107.5, 108]), self.assertRaises(KeyboardInterrupt):
            self.play("27.0")
        root = check["PROOF"]
        summary = json.loads((root / "summary.json").read_text())
        self.assertEqual(summary["result"], "Passed")
        self.assertNotIn("testFailures", summary)
        self.assertIn("Export des diagnostics XCTest · +7.5 s", (root / "progress.txt").read_text().splitlines()[-1])
        self.assertEqual(len(self.attempts), 1)

    def test_unreadable_summary_still_collects_diagnostics_and_stops(self):
        tool = self.tool

        def unreadable(args, **kwargs):
            if args[1:3] == ["xcresulttool", "get"]:
                return "?"
            return tool(args, **kwargs)

        self.tool = unreadable
        with self.assertRaises(json.JSONDecodeError):
            self.play("27.0")
        root = check["PROOF"]
        self.assertTrue(json.loads((root / "diagnostic.json").read_text())["crashes"])
        self.assertFalse((root / "summary.json").exists())
        self.assertEqual(len(self.attempts), 1)

    @patch("time.monotonic", return_value=1.0)
    def test_replay_same_journey_on_new_device_and_retain_both_proofs(self, clock):
        self.play()
        self.assert_replay_reuses_build()
        self.assertIn(["xcrun", "simctl", "create", "Turbo Miette XPC", MODEL,
                       "com.apple.CoreSimulator.SimRuntime.iOS-27-2"], self.commands)
        self.assertEqual(self.commands[-1], ["xcrun", "simctl", "delete", FRESH])
        root = check["PROOF"]
        for i, path in enumerate([root / "initial", root], 1):
            summary = json.loads((path / "summary.json").read_text())
            self.assertEqual(summary["attempt"], i)
            self.assertEqual((path / "progress.txt").read_text().splitlines(), [
                f"iOS · Essai {i} · Lancement de xcodebuild",
                f"iOS · Essai {i} · Fin de xcodebuild (code {65 if i == 1 else 0}), lecture du résumé · +0.0 s",
                f"iOS · Essai {i} · Export des diagnostics XCTest · +0.0 s",
                f"iOS · Essai {i} · Lecture des rapports du simulateur · +0.0 s",
                f"iOS · Essai {i} · Export des captures · +0.0 s",
                f"iOS · Essai {i} · Résultats collectés · +0.0 s",
            ])
            self.assertEqual(summary["result"], "Failed" if i == 1 else "Passed")
            self.assertEqual((path / "scene.png").read_text(), str(i))
            self.assertNotIn("13637", (path / "diagnostic.json").read_text())

    def test_repeated_driver_failure_is_fatal(self):
        self.statuses = [65, 65]
        with self.assertRaises(SystemExit):
            self.play()
        self.assertEqual(len(self.attempts), 2)
        self.assertEqual(self.commands[-1], ["xcrun", "simctl", "delete", FRESH])

    def runner_stall(self):
        self.test, self.log = check["SEASON"], STALL_LOG
        self.crash = None
        self.system_log = "SIGABRT"
        self.failures = [{"testName": "TurboMietteUITests-Runner (14956) encountered an error",
                          "failureText": STALL_REASON}]

    def test_stall_before_discovery_replays_the_whole_season(self):
        self.runner_stall()
        self.play()
        self.assert_replay_reuses_build()
        root = check["PROOF"]
        self.assertTrue((root / "initial" / "diagnostic.json").exists())
        self.assertFalse((root / "initial" / "scene.png").exists())
        self.assertEqual((root / "scene.png").read_text(), "2")

    def test_stall_rejects_game_evidence_or_another_failure(self):
        self.runner_stall()
        check_stall = check["stalled_season_runner"]
        report = {"crashes": [], "jetsam": [], "appRendering": {"logs": 0}, "simulatorMetalDevice": None,
                  "systemLog": {"available": True, "indicators": ["SIGABRT"]}}
        with patch.dict(os.environ, {"IOS_RUNTIME": "27.2"}):
            def matches(test=self.test, log=self.log, incident=None, failures=self.failures, **kwargs):
                return check_stall(test, log, {**report, **kwargs}, incident, failures, Path.cwd())
            self.assertTrue(matches())
            for prefix in ["Test Case 'Season' started.", "    t =  0.01s Start Test", "XCTAssertTrue failed",
                           "TurboMiette[1234:89] Started", "error: Build failed", STALL_LOG]:
                with self.subTest(prefix=prefix):
                    self.assertFalse(matches(log=prefix + "\n" + STALL_LOG))
            for token in ["(14956)", "StallHandling", "handleStalledWait", "Testing started", self.test]:
                with self.subTest(token=token):
                    self.assertFalse(matches(log=STALL_LOG.replace(token, "other")))
            self.assertFalse(matches(test=TEST))
            self.assertFalse(matches(incident={None}))
            self.assertFalse(matches(failures=[{"failureText": "XCTAssertEqual failed"}]))
            self.assertFalse(matches(failures=[{"testName": self.test, "failureText": STALL_REASON}]))
            self.assertFalse(matches(crashes=[IPS]))
            self.assertFalse(matches(jetsam=[{"reason": "highwater"}]))
            self.assertFalse(matches(simulatorMetalDevice="Apple GPU"))
            self.assertFalse(matches(appRendering={"logs": 1}))
            self.assertFalse(matches(systemLog={"available": True, "indicators": ["SIGABRT","SIGSEGV"]}))
            Path("podium.png").touch()
            self.assertFalse(matches())

    def test_repeated_runner_stall_is_fatal(self):
        self.runner_stall()
        self.statuses = [65, 65]
        with self.assertRaises(SystemExit):
            self.play()
        self.assertEqual(len(self.attempts), 2)

    def test_single_camera_snapshot_with_pid_and_metal_loss(self):
        self.test = CAMERAS
        self.log = (LOG.replace(TEST, CAMERAS).replace("snapshots:", "snapshot:")
                    + " (Underlying Error: Couldn’t communicate with a helper application.)")
        self.play()
        self.assertEqual(len(self.attempts), 2)

    def test_single_snapshot_rejects_other_pid_or_unrelated_message(self):
        log = LOG.replace(TEST, CAMERAS).replace("snapshots:", "snapshot:")
        matches = check["matches_xctest_failure"]
        self.assertFalse(matches(CAMERAS, log, 1363))
        self.assertFalse(matches(CAMERAS, log.replace("snapshot:", "snapshot mismatch:"), 13637))
        self.assertFalse(matches(CAMERAS, log + "\nerror: other failure", 13637))

    def test_driver_loss_during_duel_termination(self):
        self.log = TEARDOWN_LOG
        self.play()
        self.assertEqual(len(self.attempts), 2)

    def test_driver_loss_during_camera_resume_snapshot(self):
        self.test, self.log = CAMERAS, SNAPSHOT_LOG
        self.play()
        self.assert_replay_reuses_build()

    def test_replay_xcode_error_is_fatal_without_rebuilding(self):
        self.test, self.log = CAMERAS, SNAPSHOT_LOG
        self.statuses = [65, 66]
        with self.assertRaises(SystemExit):
            self.play()
        self.assert_replay_reuses_build()
        self.assertEqual(self.commands[-1], ["xcrun", "simctl", "delete", FRESH])

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_metal_loss_during_camera_hittability_lookup(self, _):
        self.test, self.log, self.app_log = CAMERAS, RESUME_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(63)
        self.play()
        self.assertEqual(len(self.attempts), 2)
        self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{CAMERAS}", self.attempts[1])

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_interrupted_camera_return_on_second_track(self, _):
        self.test, self.log = CAMERAS, CAMERA_WAIT_LOG
        self.app_log = APP_LINE.replace("13637", "13500") + "\n" + APP_LINE
        self.crash["captureTime"] = resume_capture(148.5)
        self.play()
        self.assertEqual(len(self.attempts), 2)
        self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{CAMERAS}", self.attempts[1])

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_camera_wait_rejects_ambiguous_app_stream(self, _):
        self.test, self.log = CAMERAS, CAMERA_WAIT_LOG
        self.app_log = APP_LINE.replace("13637", "13501") + "\n" + APP_LINE
        self.crash["captureTime"] = resume_capture(148.5)
        self.reject()

    def test_camera_wait_requires_interruption_during_resume(self):
        matches = check["matches_xctest_failure"]
        for before, after in [("Unable to monitor animations", "Tap something else"),
                              ("Unable to monitor event loop", "Capturing element debug description"),
                              ("Terminate fr.pieper.turbomiette:13500", "Other operation"),
                              ("Tap \"resumeButton\"", "Tap \"quitButton\""),
                              ("cameraModeButton", "pauseButton"),
                              ("Interface orientation changed to Portrait", "Swipe up"),
                              ("Camera missing after resume", "other failure")]:
            with self.subTest(before=before):
                self.assertFalse(matches(CAMERAS, CAMERA_WAIT_LOG.replace(before, after),
                                         13637, 13637, resume_capture(148.5)))
        for pid, app, stamp in [(13500, 13500, 148.5), (13637, None, 148.5), (13637, 13500, 148.5),
                                (13637, 13637, 147), (13637, 13637, 150)]:
            self.assertFalse(matches(CAMERAS, CAMERA_WAIT_LOG, pid, app, resume_capture(stamp)))

    def test_resume_assertion_alone_is_fatal(self):
        self.test, self.log, self.app_log = CAMERAS, RESUME_LOG, APP_LINE
        self.crash["procName"] = "Unrelated"
        self.reject()

    def test_resume_requires_same_app_and_crash_during_lookup(self):
        matches = check["matches_xctest_failure"]
        for pid, stamp in [(None, resume_capture(63)), (13638, resume_capture(63)),
                           (13637, None), (13637, "invalid"), (13637, resume_capture(62)),
                           (13637, resume_capture(68))]:
            with redirect_stdout(io.StringIO()) as output:
                self.assertFalse(matches(CAMERAS, RESUME_LOG, 13637, pid, stamp))
            self.assertNotIn("13637", output.getvalue())

    def test_resume_rejects_ambiguous_or_unrelated_actions(self):
        for bad in (RESUME_LOG.replace("pauseCameraButton", "anotherButton"),
                    RESUME_LOG.replace("Interface orientation changed to Portrait", "Launch fr.pieper.turbomiette"),
                    RESUME_LOG.replace("Interface orientation changed to Portrait", "Swipe up"),
                    RESUME_LOG.replace('Button (retry 1)', 'Button (not found)'),
                    RESUME_LOG.replace("reachable: resumeButton", "reachable: anotherButton"),
                    RESUME_LOG + "\nerror: XCTAssertTrue failed"):
            with redirect_stdout(io.StringIO()):
                self.assertFalse(check["matches_xctest_failure"](CAMERAS, bad, 13637, 13637, resume_capture(63)))

    def test_reject_earlier_launch_or_missing_operation(self):
        matches = check["matches_xctest_failure"]
        for test, log in ((TEST, TEARDOWN_LOG), (CAMERAS, SNAPSHOT_LOG)):
            self.assertFalse(matches(test, log, 13500))
            self.assertFalse(matches(test, log.splitlines()[-1], 13637))
            self.assertFalse(matches(test, log + "\nerror: XCTAssertTrue failed", 13637))
            self.assertFalse(matches(test, log.replace(" started.", " failed."), 13637))
            for event in ("    t =   182.92s Launch fr.pieper.turbomiette", "Test Case 'unrelated' started."):
                before, error = log.rsplit("\n", 1)
                self.assertFalse(matches(test, "\n".join([before, event, error]), 13637))
        self.assertFalse(matches(TEST, TEARDOWN_LOG.replace("circuit-duel", "circuit-solo"), 13637))
        self.assertFalse(matches(CAMERAS, SNAPSHOT_LOG.replace("resumeButton", "pauseButton"), 13637))

    def test_promenade_square_needs_the_same_process_and_crash_window(self):
        matches = check["matches_xctest_failure"]
        args = check["PROMENADE"], PROMENADE_SQUARE_LOG, 13637
        for stamp in (49.40, 118.239999):
            self.assertTrue(matches(*args, 13637, resume_capture(stamp)))
        for stamp in (None, "bad", resume_capture(49.399999), resume_capture(118.24)):
            self.assertFalse(matches(*args, 13637, stamp))
        for pid in (None, 13999):
            self.assertFalse(matches(*args, pid, resume_capture(70)))

    def test_promenade_square_rejects_unrelated_or_incomplete_evidence(self):
        for old, new in (("45.0s", "45.1s"), ("45.0s", "0.0s"), ("PELLE POSITION", "OTHER"),
                         ("COUPE 1/3", "COUPE 2/3"), ("player1", "player2"), ("Portrait", "Landscape Left"),
                         ("TM_CUP round=1 step=release", ""),
                         ("step=frame", "step=frame\n    t = 47.0s Synthesize event"),
                         ("49.19s Checking existence", "49.19s Find another button\n    t = 49.19s Checking existence"),
                         ("step=hud", "step=frame"), ("step=release", "step=finish"),
                         ("step=release", "step=release\nTM_CUP round=1 step=finish"),
                         ("step=release", "step=release\n    t = 65.0s Tap another button"),
                         ("step=release", "step=release\n    t = 66.0s Launch fr.pieper.turbomiette"),
                         ("fr.pieper.turbomiette crashed", "XCTAssertEqual failed")):
            with self.subTest(old=old, new=new):
                self.assertFalse(check["matches_xctest_failure"](
                    check["PROMENADE"], PROMENADE_SQUARE_LOG.replace(old, new), 13637, 13637, resume_capture(70)))

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_promenade_square_driver_loss_still_requires_a_full_pass(self, _):
        self.test, self.app_log = check["PROMENADE"], APP_LINE
        self.log = PROMENADE_SQUARE_LOG.replace("45.0s", "42.8s")
        self.crash["captureTime"] = resume_capture(70)
        self.play()
        self.assert_replay_reuses_build()

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_promenade_square_second_failure_is_fatal(self, _):
        self.test, self.log, self.app_log = check["PROMENADE"], PROMENADE_SQUARE_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(70)
        self.statuses = [65, 65]
        with self.assertRaises(SystemExit):
            self.play()
        self.assertEqual(len(self.attempts), 2)

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_promenade_square_other_crash_is_fatal(self, _):
        self.test, self.log, self.app_log = check["PROMENADE"], PROMENADE_SQUARE_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(70)
        self.crash["threads"][0]["frames"][0]["symbol"] = "unrelated"
        self.reject()

    def test_promenade_second_round_requires_same_process_and_time_window(self):
        matches = check["matches_xctest_failure"]
        args = check["PROMENADE"], PROMENADE_SECOND_LOG, 13637
        for when in (119.40, 187.019999):
            self.assertTrue(matches(*args, 13637, resume_capture(when)))
        for stamp in (None, "invalid", resume_capture(119.399999), resume_capture(187.02), resume_capture(200)):
            with self.subTest(stamp=stamp):
                self.assertFalse(matches(*args, 13637, stamp))
        for app in (None, 13638):
            self.assertFalse(matches(*args, app, resume_capture(160)))

    def test_forest_driver_loss_requires_release_after_the_second_hud(self):
        matches = check["matches_xctest_failure"]
        release = "TM_CUP round=2 step=release"
        for replacement in ("", "TM_CUP round=1 step=release", release + "\n" + release,
                            release + "\nTM_CUP round=2 step=finish"):
            with self.subTest(replacement=replacement):
                log = PROMENADE_SECOND_LOG.replace(release, replacement)
                self.assertFalse(matches(check["PROMENADE"], log, 13637, 13637, resume_capture(160)))
        early = PROMENADE_SECOND_LOG.replace(release, "").replace("TM_CUP round=2 step=frame", release)
        self.assertFalse(matches(check["PROMENADE"], early, 13637, 13637, resume_capture(160)))

    def test_promenade_title_only_uses_time_left_after_scene_update(self):
        matches = check["matches_xctest_failure"]
        for seconds, valid in (("43.8", True), ("0.5", True), ("0.0", False), ("45.1", False), ("nan", False)):
            with self.subTest(seconds=seconds):
                log = PROMENADE_SECOND_LOG.replace("Waiting 45.0s", f"Waiting {seconds}s")
                self.assertEqual(matches(check["PROMENADE"], log, 13637, 13637, resume_capture(160)), valid)
        timeout = PROMENADE_SECOND_LOG.replace("fr.pieper.turbomiette crashed",
                                               "XCTAssertEqual failed - MIETTES EN SOUS-BOIS: no end-of-round signal")
        self.assertFalse(matches(check["PROMENADE"], timeout, 13637, 13637, resume_capture(160)))

    def test_promenade_second_round_rejects_unrelated_actions_and_failures(self):
        matches = check["matches_xctest_failure"]
        for old, new in (("Promenade-podium-1", "Promenade-podium-2"),
                         ('Tap "nextRoundButton"', 'Tap "quitButton"'),
                         ("MIETTES EN SOUS-BOIS", "PELLE POSITION"),
                         ("COUPE 2/3", "COUPE 3/3"),
                         ("119.40s Checking existence", "119.40s Swipe up"),
                         ("Interface orientation changed to Portrait", "Interface orientation changed to Landscape Left"),
                         ("fr.pieper.turbomiette crashed", "XCTAssertTrue failed")):
            with self.subTest(old=old):
                log = PROMENADE_SECOND_LOG.replace(old, new)
                self.assertFalse(matches(check["PROMENADE"], log, 13637, 13637, resume_capture(160)))
        before, error = PROMENADE_SECOND_LOG.rsplit("\n", 1)
        for event in ("error: XCTAssertTrue failed", '    t = 165.0s Tap "pauseButton" Button',
                      "    t = 170.0s Launch fr.pieper.turbomiette"):
            with self.subTest(event=event):
                log = "\n".join([before, event, error])
                self.assertFalse(matches(check["PROMENADE"], log, 13637, 13637, resume_capture(160)))

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_promenade_second_round_metal_loss_replays_the_full_cup(self, _):
        self.test, self.log, self.app_log = check["PROMENADE"], PROMENADE_SECOND_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(160)
        self.play()
        self.assert_replay_reuses_build()

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_promenade_second_round_without_crash_report_is_fatal(self, _):
        self.test, self.log, self.app_log = check["PROMENADE"], PROMENADE_SECOND_LOG, APP_LINE
        self.crash = None
        self.reject()

    @patch("time.time", return_value=TEST_START.timestamp())
    def test_promenade_second_round_requires_the_metal_xpc_frame(self, _):
        self.test, self.log, self.app_log = check["PROMENADE"], PROMENADE_SECOND_LOG, APP_LINE
        self.crash["captureTime"] = resume_capture(160)
        self.crash["threads"][0]["frames"][0]["symbol"] = "unrelated"
        self.reject()

    def test_promenade_driver_loss_linked_by_xcresult(self):
        self.test, self.log = check["PROMENADE"], PROMENADE_LOG
        self.app_log = APP_LINE + "\n" + APP_LINE.replace("1791", "4712")
        self.play()
        self.assertEqual(len(self.attempts), 2)
        self.assertIn(f"-only-testing:TurboMietteUITests/TurboMietteUITests/{self.test}", self.attempts[1])
        for path in check["PROOF"].rglob("*"):
            if path.is_file():
                self.assertNotIn(b"13637", path.read_bytes())

    def test_promenade_requires_one_proven_app_pid(self):
        self.test, self.log = check["PROMENADE"], PROMENADE_LOG
        self.reject()

    def test_promenade_other_app_pid(self):
        self.test, self.log, self.app_log = check["PROMENADE"], PROMENADE_LOG, APP_LINE
        self.crash["pid"] += 1
        self.reject()

    def test_promenade_reject_ambiguous_streams(self):
        pid = check["captured_app_pid"]
        folder = Path("diagnostics")
        folder.mkdir()
        path = folder / "StandardOutputAndStandardError-fr.pieper.turbomiette.txt"
        for content in ("plain text " + APP_LINE, APP_LINE.replace("TurboMiette", "TurboMietteUITests"),
                        APP_LINE + "\n" + APP_LINE.replace("13637", "17298")):
            path.write_text(content)
            self.assertIsNone(pid(folder))
        path.write_text(APP_LINE)
        (folder / "other").mkdir()
        (folder / "other" / path.name).write_text(APP_LINE)
        self.assertIsNone(pid(folder))

    def test_promenade_requires_metal_xpc(self):
        self.test, self.log, self.app_log = check["PROMENADE"], PROMENADE_LOG, APP_LINE
        self.crash["termination"]["namespace"] = "SIGNAL"
        self.reject()

    def test_promenade_reject_wrong_context(self):
        for bad in (PROMENADE_LOG.replace("1/3", "2/3"),
                    PROMENADE_LOG.replace("nextRoundButton", "playAgainButton"),
                    PROMENADE_LOG.replace("Capturing element debug description", "Tap another button"),
                    PROMENADE_LOG.replace("Capturing element debug description", "Launch fr.pieper.turbomiette"),
                    PROMENADE_LOG + "\nerror: XCTAssertTrue failed"):
            self.assertFalse(check["matches_xctest_failure"](check["PROMENADE"], bad, 13637, 13637))

    def test_unreachable_button_without_confirmed_metal_loss(self):
        self.test, self.log = CAMERAS, SNAPSHOT_LOG
        self.crash["termination"]["namespace"] = "SIGNAL"
        self.reject()

    def test_crash_during_termination_without_confirmed_driver_loss(self):
        self.log = TEARDOWN_LOG
        self.crash["threads"][0]["frames"][0]["symbol"] = "unrelated"
        self.reject()

    def test_other_pid(self):
        self.crash["pid"] += 1
        self.reject()

    def test_stale_report(self):
        self.crash["captureTime"] = "2024-01-01 10:20:30.1234 +0000"
        self.reject()

    def test_missing_timestamp(self):
        self.crash["captureTime"] = None
        self.reject()

    def test_metal_without_xpc(self):
        self.crash["threads"][0]["frames"][0]["symbol"] = "unrelated"
        self.reject()

    def test_non_metal_termination(self):
        self.crash["termination"]["namespace"] = "SIGNAL"
        self.reject()

    def test_memory_pressure(self):
        self.crash["processes"] = [{"name": "TurboMiette", "reason": "highwater"}]
        self.reject()

    def test_additional_assertion(self):
        self.log += "\nUITests.swift:117: error: XCTAssertTrue failed"
        self.reject()

    def test_xcode_build_error(self):
        self.statuses = [70]
        self.reject()

    def test_wrong_code(self):
        self.crash["termination"]["code"] = 103
        self.reject()

    def test_wrong_journey(self):
        self.log = LOG.replace(TEST, "testAnotherJourney")
        self.reject()

    def test_xcode_success_but_no_test(self):
        self.statuses, self.summary = [0], ("Passed", 0, 0, 0, 0)
        self.reject()

    def reject(self):
        with self.assertRaises(SystemExit):
            self.play()
        self.assertEqual(len(self.attempts), 1)


if __name__ == "__main__":
    unittest.main()
