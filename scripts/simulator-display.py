"""Check the virtual display before a simulator journey. Never publish probe frames."""
from pathlib import Path
import subprocess
import tempfile
import time
import uuid

SIMCTL = ["xcrun", "simctl"]
DISPLAY_TIMEOUT = 60
# A cold iOS 27.0 frame can take 89 s. Leave room to restart a stuck
# simctl process without extending the boot deadline or tvOS's 60 s.
PROBE_TIMEOUT = 120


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


def display_ready(device, timeout=DISPLAY_TIMEOUT):
    # bootstatus does not guarantee that the virtual display can serve a
    # capture. Prime it before launching the game, outside the proof directory.
    deadline = time.monotonic() + timeout
    with tempfile.TemporaryDirectory() as directory:
        while True:
            path = Path(directory) / f"{uuid.uuid4()}.png"
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return False
            if screenshot(device, path, min(PROBE_TIMEOUT, remaining)):
                return True
            remaining = deadline - time.monotonic()
            if remaining > 0:
                time.sleep(min(1, remaining))
