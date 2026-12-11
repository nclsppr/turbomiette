#!/usr/bin/env python3
"""Analyze actual Apple Metal HUD rows; never include unrelated application logs.

Current Apple schema:
https://developer.apple.com/documentation/xcode/monitoring-your-metal-apps-graphics-performance/
The documented first counter is called a first-frame number. The macOS 27
capture instead reports the ending frame of each batch. Detect both by matching
adjacent counters against the observed number of interval/GPU pairs.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
import re
import statistics

APPLE_SCHEMA = "https://developer.apple.com/documentation/xcode/monitoring-your-metal-apps-graphics-performance/"
APPLE_UNITS = "https://developer.apple.com/videos/play/tech-talks/110339/"


def read_rows(path: Path, expected_pid: int | None = None):
    rows, seen = [], {}
    duplicates = 0
    for line_number, line in enumerate(path.read_text(errors="replace").splitlines(), 1):
        message, pid = line, None
        if line.lstrip().startswith("{"):
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            message = str(item.get("eventMessage", item.get("message", "")))
            pid = item.get("processID")
        else:
            match = re.search(r"\[(\d+):\d+\]", line)
            if match:
                pid = int(match.group(1))
        if expected_pid is not None and pid is not None and int(pid) != expected_pid:
            continue
        match = re.search(r"metal-HUD:\s*(.*)$", message)
        if not match:
            continue
        if "<private>" in match.group(1):
            raise ValueError(f"HUD timing payload is privacy-redacted at line {line_number}; use a complete application HUD log, without inferring hidden values")
        fields = match.group(1).strip().split(",")
        if not fields or not re.fullmatch(r"\d+", fields[0]):
            continue  # A format-string/header is not a sample.
        if len(fields) < 5 or (len(fields) - 3) % 2:
            raise ValueError(f"Malformed numeric HUD row at line {line_number}: incomplete interval/GPU pairs")
        try:
            values = tuple(float(field) for field in fields[1:])
        except ValueError as error:
            raise ValueError(f"Non-numeric HUD metric at line {line_number}") from error
        if not all(math.isfinite(value) and value >= 0 for value in values):
            raise ValueError(f"Invalid HUD metric at line {line_number}")
        pairs = list(zip(values[2::2], values[3::2]))
        if any(interval <= 0 for interval, _ in pairs):
            raise ValueError(f"Nonpositive present interval at line {line_number}")
        counter = int(fields[0])
        if counter in seen:
            if seen[counter] != values:
                raise ValueError(f"Conflicting batches for counter {counter}; select a single process/layer")
            duplicates += 1
            continue
        seen[counter] = values
        rows.append({"counter": counter, "graphicsMemoryHUD_MB": values[0],
                     "processMemoryHUD_MB": values[1], "pairs": pairs})
    if not rows:
        raise ValueError("No valid numeric Metal HUD rows found")
    return rows, duplicates


def counter_semantics(rows):
    if len(rows) < 2:
        return {"interpretation": "unverified-single-batch", "comparisons": 0}
    starts, ends = [], []
    for previous, current in zip(rows, rows[1:]):
        delta = current["counter"] - previous["counter"]
        starts.append(delta == len(previous["pairs"]))
        ends.append(delta == len(current["pairs"]))
    cumulative = 0
    end_offsets = []
    origin = rows[0]["counter"] - len(rows[0]["pairs"])
    for row in rows:
        cumulative += len(row["pairs"])
        end_offsets.append(row["counter"] - (origin + cumulative))
    if all(ends) and not all(starts):
        interpretation = "ending-frame-observed"
    elif all(starts) and not all(ends):
        interpretation = "starting-frame-observed"
    elif all(starts) and all(ends):
        interpretation = "ambiguous-constant-batch-size"
    elif end_offsets[-1] == 0 and max(abs(value) for value in end_offsets) <= 1:
        # The observed macOS 27 run has one batch whose reported counter is
        # behind its accumulated pairs by one, compensated by the next batch.
        # Keep every interval, disclose the anomaly, and use sample ordering.
        interpretation = "ending-frame-observed-with-boundary-jitter"
    else:
        raise ValueError("HUD counters are discontinuous under both known interpretations; do not aggregate missing or mixed layers")
    return {"interpretation": interpretation, "comparisons": len(starts),
            "matchingStartCounterDifferences": sum(starts), "matchingEndCounterDifferences": sum(ends),
            "endCounterOffsetsFromAccumulatedPairs": end_offsets,
            "endCounterOffsetAtFinalBatch": end_offsets[-1],
            "documentedLabel": "first-frame-number-integer"}


def percentile(values, fraction):
    ordered = sorted(values)
    offset = (len(ordered) - 1) * fraction
    low = int(offset)
    return ordered[low] + (ordered[min(low + 1, len(ordered) - 1)] - ordered[low]) * (offset - low)


def distribution(values):
    if not values:
        return None
    return {"min": min(values), "p50": percentile(values, .5), "p95": percentile(values, .95),
            "p99": percentile(values, .99), "max": max(values), "mean": statistics.mean(values)}


def frame_summary(frames):
    if not frames:
        return {"frames": 0}
    present = [frame["presentIntervalMS"] for frame in frames]
    gpu = [frame["gpuTimeMS"] for frame in frames]
    seconds = math.fsum(present) / 1000
    return {"frames": len(frames), "presentationSeconds": seconds,
            "fpsFromTotalPresentIntervals": len(frames) / seconds,
            "presentIntervalMS": distribution(present), "gpuTimeMS": distribution(gpu),
            "hitches": {str(threshold): {"strictlyGreaterThanMS": threshold,
                "count": sum(value > threshold for value in present),
                "percent": 100 * sum(value > threshold for value in present) / len(present)}
                for threshold in [25, 33]},
            "intervalsAtLeast25MS": sum(value >= 25 for value in present)}


def memory_summary(rows):
    if not rows:
        return {"samples": 0}
    return {"samples": len(rows), **{key: {"first": rows[0][key], "last": rows[-1][key],
               "min": min(row[key] for row in rows), "max": max(row[key] for row in rows)}
               for key in ["graphicsMemoryHUD_MB", "processMemoryHUD_MB"]}}


def analyze(rows, warmup_seconds):
    interpretation = counter_semantics(rows)
    elapsed_ms, frames, memory = 0.0, [], []
    cutoff = warmup_seconds * 1000
    for batch_index, row in enumerate(rows):
        n = len(row["pairs"])
        if interpretation["interpretation"].startswith("ending-frame-observed"):
            first_frame = rows[0]["counter"] - len(rows[0]["pairs"]) + 1 + len(frames)
        elif interpretation["interpretation"] == "starting-frame-observed":
            first_frame = row["counter"]
        else:
            first_frame = None
        for index, (present, gpu) in enumerate(row["pairs"]):
            start, end = elapsed_ms, elapsed_ms + present
            phase = "warmup" if end <= cutoff else "steady" if start >= cutoff else "boundary"
            frames.append({"sample": len(frames) + 1, "reconstructedFrameNumber": first_frame + index if first_frame is not None else None,
                "batch": batch_index + 1, "presentationStartSeconds": start / 1000,
                "presentationEndSeconds": end / 1000, "presentIntervalMS": present, "gpuTimeMS": gpu, "phase": phase})
            elapsed_ms = end
        memory.append({"batch": batch_index + 1, "counter": row["counter"],
            "presentationEndSeconds": elapsed_ms / 1000, "phase": "warmup" if elapsed_ms <= cutoff else "steady",
            "graphicsMemoryHUD_MB": row["graphicsMemoryHUD_MB"], "processMemoryHUD_MB": row["processMemoryHUD_MB"]})
    summary = {"counterValidation": interpretation, "recordedBatches": len(rows),
        "warmupPolicy": {"seconds": warmup_seconds, "reference": "Cumulative observed HUD present intervals, not process launch time",
            "boundary": "The interval crossing the cutoff is reported separately and excluded from steady statistics"},
        "whole": frame_summary(frames),
        **{phase: frame_summary([frame for frame in frames if frame["phase"] == phase]) for phase in ["warmup", "boundary", "steady"]},
        "memory": {"whole": memory_summary(memory),
            **{phase: memory_summary([row for row in memory if row["phase"] == phase]) for phase in ["warmup", "steady"]}}}
    return summary, frames, memory


def markdown(summary):
    validation = summary["counterValidation"]
    if validation["interpretation"] == "ending-frame-observed-with-boundary-jitter":
        counter_note = ("This capture has bounded one-frame batch-boundary offsets, compensated by its final batch; "
            "all pairs remain included and the final counter agrees with their total. "
            "The CSV reconstructs indices from sample order and does not assert exact per-batch counter timing. "
            "All boundary offsets are retained in JSON.")
    elif validation["interpretation"] in ("ending-frame-observed", "starting-frame-observed"):
        counter_note = "All adjacent batch counters agree exactly with the detected interpretation."
    else:
        counter_note = "The available batches cannot distinguish counter semantics; CSV frame numbers are left blank."
    lines = ["# Native application Metal HUD analysis", ""]
    if source := summary.get("source"):
        lines += [f"Track: **{source.get('track') or 'unspecified'}**. Observed HUD GPU: **{source.get('observedHUDGPU') or 'unspecified'}**; resolution: **{source.get('observedHUDResolution') or 'unspecified'}**. GPU and resolution are supplied from visual HUD observation, not inferred from timing rows.", ""]
    lines += [
        f"The schema is taken from [Apple's current documentation]({APPLE_SCHEMA}). Intervals and GPU durations are milliseconds; memory retains the HUD's reported MB convention. GPU duration is the HUD command-buffer metric, not isolated encoder-active time.", "",
        "The expected row is a frame counter, graphics-memory value, process-memory value, then alternating present-interval/GPU-duration pairs. Numeric rows are validated against this schema; an absent CSV header is not treated as a reason to guess an older field layout. Redacted, incomplete or inconsistent timing payloads are rejected.", "",
        "| Phase | Frames | Presented seconds | FPS from intervals | Present p50/p95/p99 ms | GPU p50/p95/p99 ms | >25 ms | >33 ms |", "| --- | ---: | ---: | ---: | --- | --- | ---: | ---: |"]
    for phase in ["whole", "warmup", "boundary", "steady"]:
        s = summary[phase]
        if not s["frames"]:
            continue
        p, g = s["presentIntervalMS"], s["gpuTimeMS"]
        lines.append(f"| {phase} | {s['frames']} | {s['presentationSeconds']:.3f} | {s['fpsFromTotalPresentIntervals']:.2f} | {p['p50']:.2f} / {p['p95']:.2f} / {p['p99']:.2f} | {g['p50']:.2f} / {g['p95']:.2f} / {g['p99']:.2f} | {s['hitches']['25']['count']} | {s['hitches']['33']['count']} |")
    lines += ["", "FPS is frame count divided by the sum of the present intervals, not the mean of instantaneous reciprocal intervals. Percentiles use linear interpolation between ordered samples. These are presentation intervals from the real application's Metal layer, not RealityRenderer callback timings.", "",
        f"Warmup removes the first {summary['warmupPolicy']['seconds']:g} seconds of observed presentation intervals. The single interval crossing the cutoff is separate. Startup and shutdown time outside the logged HUD samples is not silently counted as rendering time.", "",
        f"Counter interpretation: **{validation['interpretation']}**, checked over {validation['comparisons']} adjacent batches. The current Apple page labels the counter as the first frame. macOS 27 can instead emit the ending frame: the parser detects this from actual batch lengths. {counter_note} The historical Tech Talk describes an older second field; this parser uses the current graphics-memory field, not estimated frame misses.", "",
        "## Memory snapshots", "", "| HUD field | First MB | Last MB | Minimum MB | Maximum MB |", "| --- | ---: | ---: | ---: | ---: |"]
    for key in ["graphicsMemoryHUD_MB", "processMemoryHUD_MB"]:
        v = summary["memory"]["whole"][key]
        lines.append(f"| {key} | {v['first']:.2f} | {v['last']:.2f} | {v['min']:.2f} | {v['max']:.2f} |")
    lines += ["", "Memory values are once-per-batch snapshots, not allocation peaks. Graphics and process memory overlap and must not be added. They are not relabelled as RSS or converted to MiB.", "",
        "Hitch thresholds are strict and evaluated on values rounded to 0.01 ms by the HUD. Exactly 25.00 ms does not count as >25 ms; intervalsAtLeast25MS is also retained in JSON. Long present intervals do not by themselves identify a CPU or GPU cause.", "",
        "Only Metal HUD metrics and whitelisted run metadata enter these reports. No unrelated application/unified log messages are copied. A Mac run does not establish physical iPhone/iPad performance.", ""]
    return "\n".join(lines)


def self_test():
    import tempfile
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "sample.log"
        path.write_text("metal-HUD: 2,10,20,10,2,20,3\nmetal-HUD: 5,11,21,30,4,40,5,50,6\nmetal-HUD: 5,11,21,30,4,40,5,50,6\n")
        rows, duplicates = read_rows(path)
        result, frames, _ = analyze(rows, .025)
        assert duplicates == 1 and result["counterValidation"]["interpretation"] == "ending-frame-observed"
        assert result["whole"]["frames"] == 5 and math.isclose(result["whole"]["fpsFromTotalPresentIntervals"], 1000 / 30)
        assert result["whole"]["presentIntervalMS"]["p95"] == 48
        assert result["whole"]["hitches"]["33"]["count"] == 2
        assert [frame["phase"] for frame in frames] == ["warmup", "boundary", "steady", "steady", "steady"]
        rows[0]["counter"], rows[1]["counter"] = 1, 3
        assert counter_semantics(rows)["interpretation"] == "starting-frame-observed"
        rows[1]["counter"] = 99
        try:
            counter_semantics(rows)
            raise AssertionError("Missing-frame batches must not aggregate silently")
        except ValueError:
            pass
        jitter_rows = [{"counter": counter, "pairs": [(10.0, 2.0)] * count,
            "graphicsMemoryHUD_MB": 10, "processMemoryHUD_MB": 20}
            for counter, count in [(2, 2), (4, 3), (8, 3)]]
        jitter, jitter_frames, _ = analyze(jitter_rows, 0)
        assert jitter["counterValidation"]["interpretation"] == "ending-frame-observed-with-boundary-jitter"
        assert jitter["counterValidation"]["endCounterOffsetsFromAccumulatedPairs"] == [0, -1, 0]
        assert [frame["reconstructedFrameNumber"] for frame in jitter_frames] == list(range(1, 9))
        assert "bounded one-frame" in markdown(jitter)
        assert "bounded one-frame" not in markdown(result)
        path.write_text('metal-HUD: 62,520.88,359.19<private>\n')
        try:
            read_rows(path)
            raise AssertionError("Redacted timing payloads must not be inferred")
        except ValueError as error:
            assert "privacy-redacted" in str(error)
    print("PASS: observed end/start counters, bounded boundary jitter, duplicate removal, interval-weighted FPS, percentiles, strict hitches, warmup boundary and discontinuity rejection")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path, nargs="?")
    parser.add_argument("--metadata", type=Path)
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--warmup-seconds", type=float, default=10)
    parser.add_argument("--render-size", help="Resolution observed in the HUD; not inferred from timing rows")
    parser.add_argument("--gpu", help="GPU observed in the HUD; not inferred from timing rows")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return
    if args.log is None:
        parser.error("A HUD log is required")
    if not math.isfinite(args.warmup_seconds) or args.warmup_seconds < 0:
        parser.error("Warmup must be finite and non-negative")
    metadata_path = args.metadata or args.log.with_name("metadata.json")
    metadata = json.loads(metadata_path.read_text()) if metadata_path.exists() else {}
    rows, duplicates = read_rows(args.log, metadata.get("pid"))
    summary, frames, memory = analyze(rows, args.warmup_seconds)
    summary["duplicateBatchesRemoved"] = duplicates
    summary["source"] = {"logFile": args.log.name, "logSHA256": hashlib.sha256(args.log.read_bytes()).hexdigest(),
        "executableSHA256": metadata.get("executableSHA256"), "track": metadata.get("track"),
        "recordingWallSeconds": metadata["endUnix"] - metadata["startUnix"] if "endUnix" in metadata and "startUnix" in metadata else None,
        "observedHUDResolution": args.render_size, "observedHUDGPU": args.gpu,
        "observationSource": "Resolution/GPU supplied from visual HUD observation, not derived from these rows"}
    summary["definitionSources"] = [APPLE_SCHEMA, APPLE_UNITS]
    destination = args.output_dir or args.log.parent
    destination.mkdir(parents=True, exist_ok=True)
    (destination / "hud-summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    (destination / "hud-summary.md").write_text(markdown(summary))
    for filename, data in [("hud-frames.csv", frames), ("hud-memory.csv", memory)]:
        with (destination / filename).open("w", newline="") as output:
            writer = csv.DictWriter(output, fieldnames=list(data[0]))
            writer.writeheader(); writer.writerows(data)
    print(json.dumps({"output": str(destination), "whole": summary["whole"], "steady": summary["steady"], "counterValidation": summary["counterValidation"]}, indent=2))


if __name__ == "__main__":
    main()
