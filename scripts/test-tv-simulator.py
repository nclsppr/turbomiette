"""Run the tvOS capture protocol without Xcode. No simulator commands leave the fixture."""
from contextlib import redirect_stdout, redirect_stderr
from copy import deepcopy
import io
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest
from unittest.mock import patch

tv = runpy.run_path(str(Path(__file__).with_name("check-tv-simulator.py")))
BUNDLE = "fr.pieper.turbomiette"
DEVICES = [f"{i:08d}-1111-1111-1111-111111111111" for i in range(4)]
diagnostics = tv["diagnostics"]
REPORT = {"crashes": [{"namespace": "METAL", "code": 102, "exception": "EXC_CRASH", "signal": "SIGABRT",
                       "topImages": ["libsystem_kernel.dylib", "MTLSimDriver"], "metalReasons": [],
                       "metalDriverFrames": ["MTLSimulator_encountered_XPC_error(char const*, int)"]}],
          "systemLog": {"available": True, "indicators": []}, "jetsam": []}
INCIDENT = ("TurboMietteTV", 14010, "2026-12-12 22:32:23.518 +0000")
LOG = f"TM_PROFILE_READY\n{BUNDLE}: 14010\n"
COLD = ("TM_PROFILE track=breakfast phase=racing fps=28.37 p95_ms=48.61 "
        "footprint_mib=180 thermal=0 p99_ms=533.34\n")
WARM = COLD.replace("28.37", "51.85").replace("533.34", "55.08")
LAST = WARM.replace("51.85", "48.29").replace("180", "-1")


def picture(device):
    # Label each fake PNG with the simulator ID to check evidence retention.
    return b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + device.encode() + b"\0\0\0\0IEND\xaeB\x60\x82"


class TVTests(unittest.TestCase):
    def test_refuse_inconclusive_driver_or_process_identity(self):
        match = tv["metal_disconnect"]
        self.assertTrue(match(BUNDLE, LOG, REPORT, {INCIDENT}))
        for incidents in [set(), {None}, {INCIDENT, None}, {("TurboMiette", *INCIDENT[1:])},
                          {("TurboMietteTV", 14011, INCIDENT[2])}]:
            self.assertFalse(match(BUNDLE, LOG, REPORT, incidents))
        for log in [LOG + LOG, "TM_PROFILE_READY\n", LOG.replace("READY", "WAITING"),
                    LOG.replace(BUNDLE, "com.other.app")]:
            self.assertFalse(match(BUNDLE, log, REPORT, {INCIDENT}))
        for key, value in [("code", 103), ("signal", "SIGSEGV"), ("metalReasons", ["Other error"]),
                           ("metalDriverFrames", ["different function"]), ("topImages", [])]:
            report = deepcopy(REPORT)
            report["crashes"][0][key] = value
            self.assertFalse(match(BUNDLE, LOG, report, {INCIDENT}))
        for extra in [dict(jetsam=[{"reason": "highwater"}]), dict(crashes=[]),
                      dict(systemLog={"available": False, "indicators": []})]:
            self.assertFalse(match(BUNDLE, LOG, {**REPORT, **extra}, {INCIDENT}))

    def exercise(self, outcomes, unavailable=0, devices=DEVICES):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.proof = Path(directory.name)
        self.cameras, self.deleted = [], []
        self.probes, self.diagnostics = [], []
        self.now = 0
        outcomes = iter(outcomes)

        def launch(args, stdout, **kwargs):
            self.assertEqual(self.probes[-1][0], args[4])
            self.assertFalse(self.probes[-1][1].exists())
            self.cameras.append((args[4], args[-1]))
            self.outcome = next(outcomes)
            self.captured = False
            text = LOG
            if self.outcome in ("ready-exit", "half-exit", "sample-exit", "stages"):
                text = "TM_PROFILE_READY\n"
                if self.outcome != "ready-exit":
                    text += "TM_STAGE half-window\n"
                if self.outcome in ("sample-exit", "stages"):
                    text += "TM_STAGE sample-start\n"
                if self.outcome == "stages":
                    text += COLD + WARM + LAST
                text += f"{BUNDLE}: 14010\n"
            elif self.outcome == "stream":
                self.pending = iter([WARM, LAST[:-1], "\n"])
                self.console = stdout
                text += COLD
            elif self.outcome == "late-ready":
                self.pending = iter([LOG + COLD, WARM + LAST])
                self.console = stdout
                text = ""
            elif self.outcome == "early-exit":
                text += COLD
            elif self.outcome == "timeout":
                text += COLD + WARM
            elif self.outcome == "finishing":
                text += COLD + WARM + LAST.replace("racing", "finishing") + LAST
            elif self.outcome not in ("missing", "xpc"):
                text += COLD + WARM + LAST
            stdout.write(text.encode())
            stdout.flush()
            return self

        def sleep(seconds):
            self.now += seconds
            if getattr(self, "outcome", None) in ("stream", "late-ready"):
                self.console.write(next(self.pending).encode())
                self.console.flush()

        def simulate(args, **kwargs):
            if args[2] == "delete":
                self.deleted.append(args[3])
            if args[2] == "io":
                path = args[-1]
                self.assertTrue(0 < kwargs["timeout"] <= tv["DISPLAY_TIMEOUT"])
                if path.parent != self.proof:
                    self.probes.append((args[3], path))
                    self.assertNotIn(self.proof, path.parents)
                    if len(self.probes) <= unavailable:
                        raise subprocess.CalledProcessError(1, args)
                    path.write_bytes(picture(args[3]))
                    return self
                self.captured = True
                if self.outcome == "bad-capture":
                    path.write_bytes(picture(args[3])[:-8])
                    return self
                if self.outcome == "screenshot-timeout":
                    raise subprocess.TimeoutExpired(args, kwargs["timeout"])
                path.write_bytes(picture(args[3]))
            self.returncode = int(args[2] == "terminate" and self.outcome in (
                "xpc", "absent", "exited", "early-exit", "mid-exit", "ready-exit", "half-exit", "sample-exit"))
            self.stderr = "found nothing to terminate" if self.returncode else ""
            return self

        def collect(*args, **kwargs):
            self.diagnostics.append((args[1], kwargs))
            if self.outcome == "xpc":
                return REPORT, {INCIDENT}
            return {**REPORT, "crashes": []}, set()

        with patch.dict(tv["main"].__globals__, PROOF=self.proof), \
             patch.dict(tv["diagnostics"], collect=collect), \
             patch("subprocess.Popen", side_effect=launch), patch("subprocess.run", side_effect=simulate), \
             patch("time.monotonic", lambda: self.now), patch("time.sleep", sleep), \
             patch("subprocess.check_output", side_effect=devices), redirect_stdout(io.StringIO()), \
             redirect_stderr(io.StringIO()):
            tv["main"]("tvOS", "AppleTV", "app", BUNDLE)

    def poll(self):
        if self.outcome in ("missing", "xpc", "closed", "exited", "early-exit",
                            "ready-exit", "half-exit", "sample-exit") or (
                self.captured and self.outcome in ("lost", "mid-exit")):
            return 0
        return None

    def wait(self, timeout):
        return 0

    def test_early_tv_exit_reports_progress_but_never_promotes_a_home_screen(self):
        # PR 61: console closed with status 0 after READY, simctl could
        # still capture the home screen and found no app to terminate.
        for outcome, keys in [("ready-exit", []), ("half-exit", ["half-window"]),
                              ("sample-exit", ["half-window", "sample-start"])]:
            with self.subTest(outcome=outcome):
                with self.assertRaises(SystemExit):
                    self.exercise([outcome, "stages"])
                self.assertEqual(self.cameras, [(DEVICES[0], "--overview"), (DEVICES[1], "--cockpit")])
                self.assertFalse((self.proof / "overview-profile.json").exists())
                proof = json.loads((self.proof / "overview-diagnostic.json").read_text())["capture"]
                self.assertEqual(proof["milestoneObservedSeconds"], dict.fromkeys(keys, 0))
                self.assertEqual(proof["windowsBeforeCapture"], [])
                self.assertEqual(proof["consoleExitBeforeCapture"], 0)
                self.assertTrue(proof["captured"])
                profile = json.loads((self.proof / "cockpit-profile.json").read_text())
                self.assertEqual(len(profile["windows"]), 3)
                self.assertEqual(profile["milestoneObservedSeconds"], {"half-window": 0, "sample-start": 0})

    def test_both_views_must_race(self):
        self.exercise(["pass", "pass"])
        self.assertEqual(self.deleted, DEVICES[:1])
        self.assertEqual([device for device, _ in self.probes], DEVICES[:1] * 2)
        self.assertEqual(self.now, 0)
        self.assertFalse((self.proof / "initial").exists())

    def test_wait_for_two_complete_warm_windows_per_view(self):
        self.exercise(["stream", "stream"])
        self.assertEqual(self.now, 6)
        for camera in ("overview", "cockpit"):
            result = json.loads((self.proof / f"{camera}-profile.json").read_text())
            self.assertEqual(result["camera"], camera)
            self.assertEqual((result["runtime"], result["model"]), ("tvOS", "AppleTV"))
            self.assertEqual(result["targetWindowSeconds"], 10)
            self.assertEqual(result["readyObservedSeconds"], 0)
            self.assertEqual(result["windowObservedSeconds"], [0, 1, 3])
            windows = result["windows"]
            self.assertEqual([row["period"] for row in windows], ["startup", "warm", "warm"])
            self.assertEqual([row["fps"] for row in windows], [28.37, 51.85, 48.29])
            self.assertEqual(windows[0]["p99_ms"], 533.34)
            self.assertEqual(windows[1]["p95_ms"], 48.61)
            self.assertIsNone(windows[2]["footprint_mib"])

    def test_transition_from_countdown_is_not_a_warm_window(self):
        rows = tv["scene_windows"](LOG + COLD.replace("racing", "countdown") + COLD + WARM)
        self.assertEqual([row["period"] for row in rows], ["startup", "transition", "warm"])

    def test_reject_incomplete_or_unrelated_samples(self):
        for invalid in (COLD.replace("breakfast", "sandbox-square"), COLD.replace("28.37", "0.00"),
                        COLD.replace("533.34", "1.00"), COLD.split(" p99")[0] + "\n",
                        COLD.replace("racing", "countdown"), "TM_PROFILE_READY\n"):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                tv["scene_windows"](LOG + COLD + invalid + WARM + LAST)
        with self.assertRaises(ValueError):
            tv["scene_windows"](COLD + WARM + LAST)

    def test_never_pass_with_one_warm_sample_or_another_round(self):
        for outcome in ("timeout", "finishing"):
            with self.subTest(outcome=outcome):
                with self.assertRaises(SystemExit):
                    self.exercise([outcome, "pass"])
                self.assertEqual(self.now, 240 if outcome == "timeout" else 0)
                self.assertFalse((self.proof / "overview-profile.json").exists())
                self.assertTrue((self.proof / "cockpit-profile.json").exists())
                self.assertEqual(self.deleted, DEVICES[:2])

    def test_restart_both_views_and_preserve_evidence(self):
        self.exercise(["pass", "xpc", "pass", "pass"])
        self.assertEqual(self.cameras, [(d, c) for d in DEVICES[:2] for c in ("--overview", "--cockpit")])
        self.assertEqual(self.deleted, DEVICES[:2])
        report = json.loads((self.proof / "initial/diagnostic.json").read_text())
        self.assertEqual(report.pop("capture")["camera"], "cockpit")
        self.assertEqual(report, REPORT)
        self.assertTrue((self.proof / "initial/overview-profile.json").is_file())
        self.assertFalse((self.proof / "initial/cockpit-profile.json").exists())
        for camera in ["overview", "cockpit"]:
            self.assertEqual((self.proof / f"initial/{camera}.png").read_bytes(), picture(DEVICES[0]))
            self.assertEqual((self.proof / f"{camera}.png").read_bytes(), picture(DEVICES[1]))

    def test_second_failure_is_fatal(self):
        with self.assertRaises(SystemExit):
            self.exercise(["xpc", "pass", "xpc", "pass"])
        self.assertEqual(self.deleted, DEVICES)

    def test_missing_race_marker_is_not_a_driver_crash(self):
        with self.assertRaises(SystemExit):
            self.exercise(["missing", "pass"])
        self.assertEqual(self.deleted, DEVICES[:2])
        self.assertTrue((self.proof / "cockpit.png").is_file())

    def test_race_sample_does_not_validate_an_interrupted_capture(self):
        # simctl can return a PNG of the home screen. A closed console is
        # a failure even if the later termination request reports success.
        for outcome, before, after, stopped in [
            ("closed", 0, 0, 0), ("lost", None, 0, 0),
            ("absent", None, None, 1), ("exited", 0, 0, 1),
        ]:
            with self.subTest(outcome=outcome):
                with self.assertRaises(SystemExit):
                    self.exercise([outcome, "pass"])
                self.assertEqual(self.deleted, DEVICES[:2])
                self.assertTrue((self.proof / "cockpit.png").is_file())
                self.assertFalse((self.proof / "overview-profile.json").exists())
                proof = json.loads((self.proof / "diagnostic.json").read_text())["capture"]
                self.assertEqual(proof["camera"], "overview")
                self.assertTrue(proof["racing"])
                self.assertFalse(proof["timedOut"])
                self.assertEqual(proof["consoleExitBeforeCapture"], before)
                self.assertEqual(proof["consoleExitAfterCapture"], after)
                self.assertEqual(proof["terminateExit"], stopped)

    def test_mixed_or_multiple_failures_never_replay(self):
        for second in ["missing", "xpc"]:
            with self.assertRaises(SystemExit):
                self.exercise(["xpc", second])
                self.assertEqual(self.deleted, DEVICES[:2])

    def test_overview_disconnect_preserves_first_cockpit(self):
        self.exercise(["xpc", "pass", "pass", "pass"])
        self.assertEqual(self.deleted, DEVICES[:3])
        self.assertEqual((self.proof / "initial/cockpit.png").read_bytes(), picture(DEVICES[1]))
        self.assertEqual((self.proof / "cockpit.png").read_bytes(), picture(DEVICES[2]))

    def test_interrupted_overview_and_cockpit_are_not_replayed(self):
        # The first console closes with one sample. The second closes during
        # the screenshot, despite a full set of windows and a complete PNG.
        with self.assertRaises(SystemExit):
            self.exercise(["early-exit", "mid-exit"])
        self.assertEqual(self.cameras, [(DEVICES[0], "--overview"), (DEVICES[1], "--cockpit")])
        self.assertEqual(self.diagnostics, [(d, dict(tv=True, wait_for_report=True)) for d in DEVICES[:2]])
        for camera, before, count in [("overview", 0, 1), ("cockpit", None, 3)]:
            diagnostic = json.loads((self.proof / f"{camera}-diagnostic.json").read_text())["capture"]
            self.assertEqual(diagnostic["consoleExitBeforeCapture"], before)
            self.assertEqual(diagnostic["consoleExitAfterCapture"], 0)
            self.assertTrue(diagnostic["captured"])
            self.assertEqual(diagnostic["windowObservedSeconds"], [0] * count)
            self.assertFalse((self.proof / f"{camera}-profile.json").exists())

    def test_isolation_refuses_a_reused_device(self):
        with self.assertRaisesRegex(SystemExit, "neuf"):
            self.exercise(["early-exit", "pass"], devices=DEVICES[:1]*2)
        self.assertEqual(self.cameras, [(DEVICES[0], "--overview")])

    def test_probe_wait_is_not_part_of_the_profile(self):
        self.exercise(["late-ready", "pass"], unavailable=2)
        result = json.loads((self.proof / "overview-profile.json").read_text())
        self.assertEqual(result["displayProbeSeconds"], 2)
        self.assertEqual(result["readyObservedSeconds"], 1)
        self.assertEqual(result["windowObservedSeconds"], [1, 2, 2])
        self.assertEqual(result["secondsToCapture"], 2)
        self.assertEqual(self.now, 4)

    def test_bad_display_does_not_launch_and_never_counts_as_a_race(self):
        with self.assertRaises(SystemExit):
            self.exercise(["pass"], unavailable=tv["DISPLAY_TIMEOUT"])
        self.assertEqual(self.now, tv["DISPLAY_TIMEOUT"])
        self.assertEqual(self.cameras, [(DEVICES[1], "--cockpit")])
        self.assertFalse((self.proof / "overview.png").exists())
        report = json.loads((self.proof / "overview-diagnostic.json").read_text())
        self.assertFalse(report["capture"]["displayReady"])

    def test_truncated_or_timed_out_race_capture_fails_even_with_live_process(self):
        for failure in ("bad-capture", "screenshot-timeout"):
            with self.subTest(failure=failure), self.assertRaises(SystemExit):
                self.exercise([failure, "pass"])
            report = json.loads((self.proof / "overview-diagnostic.json").read_text())
            self.assertFalse(report["capture"]["captured"])
            self.assertEqual(self.cameras, [(DEVICES[0], "--overview"), (DEVICES[1], "--cockpit")])
            self.assertEqual(self.diagnostics, [(DEVICES[0], dict(tv=True, wait_for_report=False))])


class ReportTests(unittest.TestCase):
    def test_only_tv_service_markers_from_this_launch_are_exported(self):
        log = subprocess.CompletedProcess([], 0, stdout="PineBoard TurboMietteTV SIGKILL private/path\n")
        with patch("subprocess.run", return_value=log) as read:
            report = diagnostics["system_observations"](DEVICES[0], tv_launch=1700000000)
            args = read.call_args.args[0]
        self.assertEqual(report, {"available": True, "indicators": ["SIGKILL"]})
        self.assertIn("--start", args)
        self.assertNotIn("--last", args)
        self.assertIn(DEVICES[0], args)
        predicate = args[args.index("--predicate") + 1]
        for part in ("PineBoard", "HeadBoard", "runningboardd", 'eventMessage CONTAINS[c] "TurboMiette"'):
            self.assertIn(part, predicate)
        self.assertFalse(diagnostics["verified_metal_xpc"]({**REPORT, "systemLog": report}))
        with patch("subprocess.run", side_effect=subprocess.TimeoutExpired([], 40)):
            self.assertEqual(diagnostics["system_observations"](DEVICES[0], tv_launch=1700000000),
                             {"available": False, "indicators": []})

    def test_tv_watchdog_reason_is_restricted_to_markers(self):
        log = subprocess.CompletedProcess([], 0, stdout="watchdogd TurboMietteTV scene-create watchdog /private/host")
        with patch("subprocess.run", return_value=log) as read:
            report = diagnostics["system_observations"](DEVICES[0], tv_launch=1700000000)
        self.assertIn('process == "watchdogd"', read.call_args.args[0][-1])
        self.assertEqual(report, {"available": True, "indicators": ["scene-create watchdog"]})
        self.assertFalse(diagnostics["verified_metal_xpc"]({**REPORT, "systemLog": report}))

    def test_ios_does_not_use_tv_service_or_change_its_log_interval(self):
        with patch("subprocess.run", return_value=subprocess.CompletedProcess([], 0, stdout="")) as read:
            diagnostics["system_observations"](DEVICES[0])
            args = read.call_args.args[0]
        self.assertEqual(args[args.index("--last") + 1], "30m")
        self.assertNotIn("PineBoard", args[args.index("--predicate") + 1])

    def collect(self, scan, wait=True):
        now = 0

        def sleep(seconds):
            nonlocal now
            now += seconds

        collect = diagnostics["collect"]
        with tempfile.TemporaryDirectory() as directory, \
             patch.dict(collect.__globals__, scan_reports=scan), \
             patch("time.monotonic", lambda: now), patch("time.sleep", sleep), \
             patch("subprocess.run", return_value=subprocess.CompletedProcess([], 0, stdout="")) as read:
            report, incidents = collect(Path(directory), DEVICES[0], 1700000000, tv=True, wait_for_report=wait)
            read.assert_called_once()
        return report, incidents, now

    def test_delayed_ips_still_needs_the_unique_launch_pid(self):
        calls = []

        def scan(build, start):
            calls.append(start)
            return ([], [], set()) if len(calls) < 3 else (REPORT["crashes"], [], {INCIDENT})

        report, incidents, elapsed = self.collect(scan)
        self.assertEqual(calls, [1700000000] * 3)
        self.assertEqual(elapsed, 2)
        self.assertTrue(tv["metal_disconnect"](BUNDLE, LOG, report, incidents))
        self.assertFalse(tv["metal_disconnect"](BUNDLE, LOG.replace("14010", "14011"), report, incidents))

    def test_no_report_has_bounded_wait_and_is_not_a_metal_disconnect(self):
        for wait, expected in ((True, 8), (False, 0)):
            report, incidents, elapsed = self.collect(lambda *_: ([], [], set()), wait=wait)
            self.assertEqual(elapsed, expected)
            self.assertFalse(tv["metal_disconnect"](BUNDLE, LOG, report, incidents))
        for evidence in [([], [], {None}), ([], [{"reason": "highwater"}], set())]:
            report, incidents, elapsed = self.collect(lambda *_: evidence)
            self.assertEqual(elapsed, 0)
            self.assertFalse(tv["metal_disconnect"](BUNDLE, LOG, report, incidents))


if __name__ == "__main__":
    unittest.main()
