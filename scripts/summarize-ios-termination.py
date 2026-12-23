"""Export an allowlisted diagnosis from the ephemeral Apple Simulator test runner."""
from datetime import datetime
import json
import re
import subprocess
import time
from pathlib import Path


BUILD = Path(".build")
OUTPUT = BUILD / "ui-proof/diagnostic.json"


def read_ips(path):
    with path.open(encoding="utf-8") as file:
        # Modern reports begin with one line of incident metadata.
        first = file.readline()
        rest = file.read()
        return json.loads(rest) if rest.strip() and first.rstrip().endswith("}") else json.loads(first + rest)


def token(value):
    if isinstance(value, int):
        return value
    if isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_. -]{1,60}", value):
        return value
    return None


def termination(report):
    if report.get("procName") not in {"TurboMiette", "TurboMietteTV"}:
        return None
    term = report.get("termination", {})
    exc = report.get("exception", {})
    result = {"exception": token(exc.get("type")), "signal": token(exc.get("signal")),
              "namespace": token(term.get("namespace")), "code": token(term.get("code"))}
    # Only Apple framework frames from the reported failing thread are relevant.
    thread = next((t for t in report.get("threads", []) if t.get("triggered")), {})
    images = report.get("usedImages", [])
    result["topImages"] = [
        token(images[n].get("name")) for frame in thread.get("frames", [])[:8]
        if isinstance(n := frame.get("imageIndex"), int) and 0 <= n < len(images)
    ]
    if term.get("namespace") == "METAL":
        def display_reason(value):
            if not isinstance(value, str):
                return None
            # Do not publish host paths, device strings, handles or addresses.
            if "/" in value or "@" in value or len(value) > 400:
                return None
            value = re.sub(r"(?i)\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b|\b0x[0-9a-f]+\b|\b[0-9a-f]{12,}\b", "<id>", value)
            return " ".join(value.split())

        values = [term.get("indicator", "")]
        for field in ("reasons", "details"):
            lines = term.get(field, [])
            values.extend(lines if isinstance(lines, list) else [lines])
        for component in ("MTLSimDriver", "Metal", "CoreRE", "libsystem_c.dylib"):
            lines = report.get("asi", {}).get(component, [])
            values.extend(lines if isinstance(lines, list) else [lines])
        result["metalReasons"] = [s for reason in values if (s := display_reason(reason))][:6]
        result["metalDriverFrames"] = []
        for frame in thread.get("frames", [])[:18]:
            index = frame.get("imageIndex")
            if not isinstance(index, int) or not 0 <= index < len(images):
                continue
            if images[index].get("name") not in {"MTLSimDriver", "Metal", "CoreRE", "MetalTools"}:
                continue
            symbol = frame.get("symbol", "")
            if re.fullmatch(r"[a-zA-Z0-9_:+.()&, <>\[\]*~=-]{1,200}", symbol):
                result["metalDriverFrames"].append(symbol)
    return result


def verified_metal_xpc(diagnostic):
    """Only the simulator driver XPC disconnect, with no other cause of death."""
    if diagnostic["jetsam"] or diagnostic["systemLog"] != {"available": True, "indicators": []}:
        return False
    if len(diagnostic["crashes"]) != 1:
        return False
    crash = diagnostic["crashes"][0]
    return (crash["namespace"] == "METAL" and crash["code"] == 102
            and crash["exception"] == "EXC_CRASH" and crash["signal"] == "SIGABRT"
            and "MTLSimDriver" in crash["topImages"] and not crash["metalReasons"]
            and crash["metalDriverFrames"][:1] == ["MTLSimulator_encountered_XPC_error(char const*, int)"])


def jetsam(report):
    return [{"reason": token(item["reason"]), "residentPages": token(item.get("rpages"))}
            for item in report.get("processes", []) if item.get("name") in {"TurboMiette", "TurboMietteTV"} and item.get("reason")]


def system_observations(udid, tv_launch=0):
    # Read the simulator OS log, scoped to this game. Publish only recognised reasons.
    services = ["runningboardd", "SpringBoard", "kernel"]
    interval = ["--last", "30m"]
    if tv_launch:
        services.extend(["PineBoard", "HeadBoard", "watchdogd", "backboardd", "ReportCrash", "launchd_sim"])
        # A second camera may reuse the first simulator. Do not attribute its
        # predecessor's shutdown to the current process.
        interval = ["--start", datetime.fromtimestamp(tv_launch).strftime("%Y-%m-%d %H:%M:%S")]
    predicate = "(" + " OR ".join(f'process == "{name}"' for name in services) + ")"
    predicate += ' AND (eventMessage CONTAINS[c] "TurboMiette")'
    try:
        query = subprocess.run(["xcrun", "simctl", "spawn", udid, "log", "show", *interval,
                                "--info", "--style", "compact", "--predicate", predicate],
                               capture_output=True, text=True, timeout=40)
    except (OSError, subprocess.TimeoutExpired):
        return {"available": False, "indicators": []}
    markers = ("0x8badf00d", "watchdog transgression", "per-process-limit", "highwater",
               "vm-pageshortage", "memory-pressure", "GPU Restart", "SIGABRT", "SIGSEGV")
    if tv_launch:
        markers += ("SIGKILL", "jetsam", "EXC_RESOURCE", "CPU usage limit", "0xdead10cc",
                    "scene-create watchdog", "scene-update watchdog", "exited due to signal",
                    "termination watchdog", "0xdeadfa11")
    return {"available": query.returncode == 0,
            "indicators": [m for m in markers if m.lower() in query.stdout.lower()]}


def rendering_observations(diagnostics):
    markers = {
        "selectiveBloomUnsupported": "BloomComponent is not supported",
        "shadowPipelineCompilationFailed": "meshShadowCasterProgrammableBlending failed compilation",
        "framebufferFetchUnsupported": "reading from a rendertarget is not supported",
        "mainRunLoopBusy": "process main thread busy",
        "imageDecodeFormatMismatch": "kCGImageBlockFormatBGRx8 is called for 48-bpp",
    }
    counts = dict.fromkeys(markers, 0)
    logs = list(diagnostics.rglob("StandardOutputAndStandardError-fr.pieper.turbomiette.txt"))
    for path in logs:
        contents = path.read_text(errors="replace")
        for key, message in markers.items():
            counts[key] += contents.count(message)
    return {"logs": len(logs), "occurrences": counts}


def scan_reports(build, started_at):
    # Keep the process identity local. The exported report stays allowlisted.
    incidents = set()
    library = Path.home() / "Library"
    roots = [build / "ui-diagnostics", library / "Logs/DiagnosticReports", Path("/Library/Logs/DiagnosticReports")]
    devices = library / "Developer/CoreSimulator/Devices"
    roots.extend(devices.glob("*/data/Library/Logs/CrashReporter"))
    roots.extend(devices.glob("*/data/Library/Logs/DiagnosticReports"))
    crashes, memory_events = [], []
    for root in roots:
        for path in root.rglob("*.ips"):
            if not (path.name.startswith(("TurboMiette", "JetsamEvent")) or root == build / "ui-diagnostics"):
                continue
            try:
                if path.stat().st_mtime < started_at:
                    continue
                report = read_ips(path)
                crash = termination(report)
                if crash and started_at:
                    # Xcode can export a copy of the same host report. Check
                    # the actual incident time too, not just the copied file.
                    try:
                        when = datetime.strptime(report["captureTime"], "%Y-%m-%d %H:%M:%S.%f %z")
                        if when.timestamp() < started_at:
                            continue
                        incidents.add((report["procName"], report["pid"], report["captureTime"]))
                    except (KeyError, TypeError, ValueError):
                        incidents.add(None)
                if crash and crash not in crashes:
                    crashes.append(crash)
                for event in jetsam(report):
                    if event not in memory_events:
                        memory_events.append(event)
            except (OSError, ValueError, AttributeError, KeyError, TypeError):
                # An unreadable incident makes an automatic retry unsafe.
                incidents.add(None)
                continue
    return crashes, memory_events, incidents


def collect(build, udid, started_at=0, *, tv=False, wait_for_report=False, system=None):
    # A simulator can close the console before ReportCrash publishes the IPS.
    # Do not requery the system log, or wait once there is conflicting evidence.
    deadline = time.monotonic() + (8 if wait_for_report else 0)
    if system is None:
        system = system_observations(udid, started_at if tv else 0)
    while True:
        crashes, memory_events, incidents = scan_reports(build, started_at)
        remaining = deadline - time.monotonic()
        if remaining <= 0 or crashes or memory_events or incidents or system["indicators"]:
            break
        time.sleep(min(1, remaining))
    xcode_log = build / "ui.log"
    text = xcode_log.read_text(errors="replace") if xcode_log.exists() else ""
    metal = re.search(r"TM_SIMULATOR_METAL=([a-zA-Z0-9 ()_-]{1,80})", text)
    report = {"simulatorMetalDevice": metal.group(1).strip() if metal else None, "crashes": crashes,
              "jetsam": memory_events, "systemLog": system,
              "appRendering": rendering_observations(build / "ui-diagnostics")}
    return report, incidents


def main():
    report, _ = collect(BUILD, "booted")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(report, indent=2) + "\n")
    print(OUTPUT.read_text())


if __name__ == "__main__":
    main()
