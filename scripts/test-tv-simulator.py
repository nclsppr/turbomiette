"""Run the tvOS capture protocol without Xcode. No simulator commands leave the fixture."""
from contextlib import redirect_stdout, redirect_stderr
from copy import deepcopy
import io
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

tv = runpy.run_path(str(Path(__file__).with_name("check-tv-simulator.py")))
BUNDLE = "fr.pieper.turbomiette"
DEVICES = ["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"]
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

    def exercise(self, outcomes):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.proof = Path(directory.name)
        self.cameras, self.deleted = [], []
        self.now = 0
        outcomes = iter(outcomes)

        def launch(args, stdout, **kwargs):
            self.cameras.append((args[4], args[-1]))
            self.outcome = next(outcomes)
            self.captured = False
            text = LOG
            if self.outcome == "stream":
                self.pending = iter([WARM, LAST[:-1], "\n"])
                self.console = stdout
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
            if self.outcome == "stream":
                self.console.write(next(self.pending).encode())
                self.console.flush()

        def simulate(args, **kwargs):
            if args[2] == "delete":
                self.deleted.append(args[3])
            if args[2] == "io":
                self.captured = True
                args[-1].write_text(args[3])
            self.returncode = int(args[2] == "terminate" and self.outcome in ("xpc", "absent", "exited"))
            self.stderr = "found nothing to terminate" if self.returncode else ""
            return self

        def collect(*args):
            if self.outcome == "xpc":
                return REPORT, {INCIDENT}
            return {**REPORT, "crashes": []}, set()

        with patch.dict(tv["main"].__globals__, PROOF=self.proof), \
             patch.dict(tv["diagnostics"], collect=collect), \
             patch("subprocess.Popen", side_effect=launch), patch("subprocess.run", side_effect=simulate), \
             patch("time.monotonic", lambda: self.now), patch("time.sleep", sleep), \
             patch("subprocess.check_output", side_effect=DEVICES), redirect_stdout(io.StringIO()), \
             redirect_stderr(io.StringIO()):
            tv["main"]("tvOS", "AppleTV", "app", BUNDLE)

    def poll(self):
        if self.outcome in ("missing", "xpc", "closed", "exited") or (self.captured and self.outcome == "lost"):
            return 0
        return None

    def wait(self, timeout):
        return 0

    def test_both_views_must_race(self):
        self.exercise(["pass", "pass"])
        self.assertEqual(self.deleted, DEVICES[:1])
        self.assertFalse((self.proof / "initial").exists())

    def test_wait_for_two_complete_warm_windows_per_view(self):
        self.exercise(["stream", "stream"])
        self.assertEqual(self.now, 6)
        for camera in ("overview", "cockpit"):
            result = json.loads((self.proof / f"{camera}-profile.json").read_text())
            self.assertEqual(result["camera"], camera)
            self.assertEqual((result["runtime"], result["model"]), ("tvOS", "AppleTV"))
            self.assertEqual(result["targetWindowSeconds"], 10)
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
                self.assertEqual(self.deleted, DEVICES[:1])

    def test_restart_both_views_and_preserve_evidence(self):
        self.exercise(["pass", "xpc", "pass", "pass"])
        self.assertEqual(self.cameras, [(d, c) for d in DEVICES for c in ("--overview", "--cockpit")])
        self.assertEqual(self.deleted, DEVICES)
        report = json.loads((self.proof / "initial/diagnostic.json").read_text())
        self.assertEqual(report.pop("capture")["camera"], "cockpit")
        self.assertEqual(report, REPORT)
        self.assertTrue((self.proof / "initial/overview-profile.json").is_file())
        self.assertFalse((self.proof / "initial/cockpit-profile.json").exists())
        for camera in ["overview", "cockpit"]:
            self.assertEqual((self.proof / f"initial/{camera}.png").read_text(), DEVICES[0])
            self.assertEqual((self.proof / f"{camera}.png").read_text(), DEVICES[1])

    def test_second_failure_is_fatal(self):
        with self.assertRaises(SystemExit):
            self.exercise(["xpc", "pass", "xpc", "pass"])
        self.assertEqual(self.deleted, DEVICES)

    def test_missing_race_marker_is_not_a_driver_crash(self):
        with self.assertRaises(SystemExit):
            self.exercise(["missing", "pass"])
        self.assertEqual(self.deleted, DEVICES[:1])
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
                self.assertEqual(self.deleted, DEVICES[:1])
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
            self.assertEqual(self.deleted, DEVICES[:1])

    def test_overview_disconnect_preserves_first_cockpit(self):
        self.exercise(["xpc", "pass", "pass", "pass"])
        self.assertEqual(self.deleted, DEVICES)
        self.assertEqual((self.proof / "initial/cockpit.png").read_text(), DEVICES[0])
        self.assertEqual((self.proof / "cockpit.png").read_text(), DEVICES[1])


if __name__ == "__main__":
    unittest.main()
