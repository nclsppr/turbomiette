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


def capture_status(device, path, timeout):
    try:
        subprocess.run([*SIMCTL, "io", device, "screenshot", path], check=True, timeout=timeout)
        # Reject empty or truncated captures even if simctl exited successfully.
        with path.open("rb") as png:
            if png.read(16) != b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR":
                return "invalid-png"
            png.seek(-12, 2)
            return "ready" if png.read() == b"\0\0\0\0IEND\xaeB\x60\x82" else "invalid-png"
    except subprocess.TimeoutExpired:
        return "timeout"
    except subprocess.SubprocessError:
        return "command-error"
    except OSError:
        return "io-error"


def screenshot(device, path, timeout):
    return capture_status(device, path, timeout) == "ready"


def display_ready(device, timeout=DISPLAY_TIMEOUT, *, probes=None):
    # bootstatus does not guarantee that the virtual display can serve a
    # capture. Prime it before launching the game, outside the proof directory.
    deadline = time.monotonic() + timeout
    with tempfile.TemporaryDirectory() as directory:
        while True:
            path = Path(directory) / f"{uuid.uuid4()}.png"
            start = time.monotonic()
            remaining = deadline - start
            if remaining <= 0:
                return False
            limit = min(PROBE_TIMEOUT, remaining)
            status = capture_status(device, path, limit)
            if probes is not None:
                # Never include simctl output, paths, identifiers or image data.
                probes.append({"status": status, "limitSeconds": round(limit, 3),
                               "elapsedSeconds": round(time.monotonic() - start, 3)})
            if status == "ready":
                return True
            remaining = deadline - time.monotonic()
            if remaining > 0:
                time.sleep(min(1, remaining))
