"""Check the virtual display before a simulator journey. Never publish probe frames."""
from pathlib import Path
import subprocess
import tempfile
import time
import uuid

SIMCTL = ["xcrun", "simctl"]
DISPLAY_TIMEOUT = 60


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
        while time.monotonic() < deadline:
            path = Path(directory) / f"{uuid.uuid4()}.png"
            if screenshot(device, path, max(0.01, deadline - time.monotonic())):
                return True
            remaining = deadline - time.monotonic()
            if remaining > 0:
                time.sleep(min(1, remaining))
    return False
