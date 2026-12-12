"""Exercise the Safari RGB checks without Selenium or a network connection."""
import base64
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import Mock, patch

check = runpy.run_path(str(Path(__file__).with_name("qualify-safari-frames.py")))
palette = check["kitchen_palette"]
record_view = check["record_view"]


def pixels(wood_tiles=8, trim_columns=3, scale=1):
    rgb = bytearray()
    for y in range(64):
        row = bytearray()
        for x in range(96):
            # A shaded blue-grey room with coloured gate markers.
            color = (64 + x, 80 + y, 162)
            if y == 20:
                color = (255, 224, 45)
            if (y // 8) * 12 + x // 8 < wood_tiles and y % 8 < 2:
                color = (194, 138, 75)
            if 16 <= x < 16 + trim_columns and 42 <= y < 58:
                color = (240, 30, 147)
            row.extend(color * scale)
        rgb.extend(row * scale)
    return rgb


class SafariFrames(unittest.TestCase):
    def test_wood_requires_spread_and_is_independent_of_canvas_resolution(self):
        for scale in (1, 2, 3):
            frame = palette(pixels(scale=scale), 96 * scale, 64 * scale, "overhead")
            self.assertEqual(frame, {"warmTiles": 8, "palettePass": True})
        self.assertFalse(palette(pixels(wood_tiles=7), 96, 64, "overhead")["palettePass"])

    def test_pink_trim_is_required_only_in_the_cockpit(self):
        rgb = pixels(trim_columns=2)
        self.assertTrue(palette(rgb, 96, 64, "overhead")["palettePass"])
        self.assertFalse(palette(rgb, 96, 64, "cockpit")["palettePass"])
        self.assertTrue(palette(pixels(), 96, 64, "cockpit")["palettePass"])
        self.assertFalse(palette(pixels(wood_tiles=0), 96, 64, "cockpit")["palettePass"])

    def test_warning_keeps_both_frames_and_does_not_override_race_results(self):
        def sample(rgb):
            return {"rgb": base64.b64encode(rgb), "width": 96, "height": 64, "colors": 89}

        driver = Mock()
        output = StringIO()
        with tempfile.TemporaryDirectory() as directory, redirect_stdout(output), \
                patch.dict(record_view.__globals__, OUTPUT=Path(directory)):
            for bad in (None, "overhead", "cockpit"):
                report = {"pass": False, "palettePass": None, "frames": {}}
                for view in ("overhead", "cockpit"):
                    driver.execute_async_script.return_value = sample(pixels(0, 0) if view == bad else pixels())
                    record_view(driver, view, report)
                    self.assertTrue((Path(directory) / f"{view}-frame.png").exists())
                    self.assertEqual(report["frames"][view]["colors"], 89)
                self.assertIs(report["palettePass"], bad is None)
                self.assertFalse(report["pass"])
            self.assertEqual(output.getvalue().count("::warning"), 2)

    def test_capture_failure_stays_fatal_and_preserves_the_first_measurement(self):
        report = {"frames": {}, "palettePass": None}
        with patch.dict(record_view.__globals__, capture_race_canvas=Mock(side_effect=[
                {"palettePass": True, "warmTiles": 40}, RuntimeError("empty frame")])):
            record_view(None, "overhead", report)
            with self.assertRaisesRegex(RuntimeError, "empty frame"):
                record_view(None, "cockpit", report)
        self.assertIsNone(report["palettePass"])
        self.assertEqual(report["frames"]["overhead"]["warmTiles"], 40)


if __name__ == "__main__":
    unittest.main()
