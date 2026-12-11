"""Export an allowlisted diagnosis from the ephemeral iOS Simulator test runner."""
import json
import re
import subprocess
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
    if isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_ -]{1,60}", value):
        return value
    return None


def termination(report):
    if report.get("procName") != "TurboMiette":
        return None
    term = report.get("termination", {})
    exc = report.get("exception", {})
    result = {"exception": token(exc.get("type")), "signal": token(exc.get("signal")),
              "namespace": token(term.get("namespace")), "code": token(term.get("code"))}
    # Framework names from the crashed thread can distinguish a rendering crash
    # from a failed assertion. Paths, symbols, addresses and UUIDs stay private.
    thread = next((t for t in report.get("threads", []) if t.get("triggered")), {})
    images = report.get("usedImages", [])
    result["topImages"] = [
        token(images[n].get("name")) for frame in thread.get("frames", [])[:8]
        if isinstance(n := frame.get("imageIndex"), int) and 0 <= n < len(images)
    ]
    return result


def jetsam(report):
    return [{"reason": token(item["reason"]), "residentPages": token(item.get("rpages"))}
            for item in report.get("processes", []) if item.get("name") == "TurboMiette" and item.get("reason")]


def system_observations():
    # Read the simulator OS log, scoped to this game. Publish only recognised reasons.
    predicate = ('(process == "runningboardd" OR process == "SpringBoard" OR process == "kernel")'
                 ' AND (eventMessage CONTAINS[c] "TurboMiette")')
    try:
        query = subprocess.run(["xcrun", "simctl", "spawn", "booted", "log", "show", "--last", "30m",
                                "--info", "--style", "compact", "--predicate", predicate],
                               capture_output=True, text=True, timeout=40)
    except (OSError, subprocess.TimeoutExpired):
        return {"available": False, "indicators": []}
    markers = ("0x8badf00d", "watchdog transgression", "per-process-limit", "highwater",
               "vm-pageshortage", "memory-pressure", "GPU Restart", "SIGABRT", "SIGSEGV")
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


def main():
    library = Path.home() / "Library"
    roots = [BUILD / "ui-diagnostics", library / "Logs/DiagnosticReports", Path("/Library/Logs/DiagnosticReports")]
    devices = library / "Developer/CoreSimulator/Devices"
    roots.extend(devices.glob("*/data/Library/Logs/CrashReporter"))
    roots.extend(devices.glob("*/data/Library/Logs/DiagnosticReports"))
    crashes, memory_events = [], []
    for root in roots:
        for path in root.rglob("*.ips"):
            if not (path.name.startswith(("TurboMiette", "JetsamEvent")) or root == BUILD / "ui-diagnostics"):
                continue
            try:
                report = read_ips(path)
                crash = termination(report)
                if crash and crash not in crashes:
                    crashes.append(crash)
                for event in jetsam(report):
                    if event not in memory_events:
                        memory_events.append(event)
            except (OSError, ValueError, AttributeError):
                continue
    xcode_log = BUILD / "ui.log"
    text = xcode_log.read_text(errors="replace") if xcode_log.exists() else ""
    metal = re.search(r"TM_SIMULATOR_METAL=([a-zA-Z0-9 ()_-]{1,80})", text)
    report = {"simulatorMetalDevice": metal.group(1).strip() if metal else None, "crashes": crashes,
              "jetsam": memory_events, "systemLog": system_observations(),
              "appRendering": rendering_observations(BUILD / "ui-diagnostics")}
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(report, indent=2) + "\n")
    print(OUTPUT.read_text())


if __name__ == "__main__":
    main()
