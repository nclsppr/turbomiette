#!/usr/bin/env python3
"""Prepare shareable, matched RealityKit stills and driving clips after both capture runs."""
import argparse
import hashlib
import json
import math
import shutil
from pathlib import Path

from PIL import Image

SCENES = (
    "kitchen-overhead-start", "kitchen-cockpit-passage",
    "bedroom-overhead-start", "bedroom-cockpit-ramp",
    "garage-overhead-passage", "garage-cockpit-passage",
)
DRIVERS = ("rita", "bob", "papi", "gigi", "prune", "baron", "lola", "malia")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_capture(path):
    record = json.loads((path / "capture-manifest.json").read_text())
    if record["mode"] != "driving-proof" or len(record["videoFrames"]) != 80:
        raise ValueError(f"{path}: expected the moving four-second replay")
    shots = {Path(c["file"]).stem: c for c in record["captures"]}
    expected = set(SCENES) | {f"car-{d}-front-three-quarter" for d in DRIVERS}
    if set(shots) != expected:
        raise ValueError(f"{path}: incorrect stills: {set(shots) ^ expected}")
    for item in [*shots.values(), *record["videoFrames"]]:
        if digest(path / item["file"]) != item["sha256"]:
            raise ValueError(f"Native source hash mismatch for {item['file']}")
    return record, shots


def write_set(source, target, record, shots):
    target.mkdir(parents=True, exist_ok=True)
    for name in (*SCENES, "car-lola-front-three-quarter", "car-malia-front-three-quarter"):
        with Image.open(source / shots[name]["file"]) as image:
            image.thumbnail((1000, 625), Image.Resampling.LANCZOS)
            image.save(target / (name + ".webp"), quality=85, method=5)
    sheet = Image.new("RGB", (4 * 320, 2 * 200))
    for index, driver in enumerate(DRIVERS):
        with Image.open(source / shots[f"car-{driver}-front-three-quarter"]["file"]) as image:
            sheet.paste(image.resize((320, 200), Image.Resampling.LANCZOS), (index % 4 * 320, index // 4 * 200))
    sheet.save(target / "eight-drivers.webp", quality=86, method=5)
    shutil.copyfile(source / "driving.mp4", target / "driving.mp4")
    return {"clips": len(record["videoFrames"]), "stills": len(shots),
            "sourcePNG": {k: v["sha256"] for k, v in shots.items()},
            "clipsSHA256": digest(target / "driving.mp4"),
            "finishSeconds": {r["track"]: r["roundTimeSeconds"] for r in record["replays"]}}


def write_quilt_comparison(args):
    paths = (args.reference, args.candidate)
    records = [json.loads((root / "capture-manifest.json").read_text()) for root in paths]
    old, new = records
    if any(r["mode"] != "quilt-proof" for r in records) or any(old[k] != new[k] for k in ("gpu", "pixelSize", "seed")):
        raise ValueError("Incompatible quilt capture sets")
    result = {"base": args.quilt_reference, "capture": "RealityRenderer", "dimensions": new["pixelSize"],
              "gpu": new["gpu"], "seed": new["seed"], "shots": {}}
    args.destination.mkdir(parents=True, exist_ok=True)
    for tag, name in (("overhead", "bedroom-overhead-start"), ("cockpit", "bedroom-cockpit-start"), ("hem", "bedroom-quilt-hem")):
        a, b = [next(shot for shot in r["captures"] if shot["file"] == name + ".png") for r in records]
        keys = ("cameraPositionWorld", "cameraOrientationQuaternion", "fieldOfViewDegrees", "orthographicVerticalHalfScale",
                "positionCore", "replayFrame", "passedCheckpoints")
        if any(a[k] != b[k] for k in keys):
            raise ValueError(f"Camera or race state changed in {name}")
        detail = {k: b[k] for k in keys}
        for path, phase, shot in zip(paths, ("before", "after"), (a, b)):
            raw = path / shot["file"]
            if digest(raw) != shot["sha256"]:
                raise ValueError(f"Native source hash mismatch for {raw.name}")
            filename = tag + "-" + phase + ".webp"
            with Image.open(raw) as image:
                rgb = image.convert("RGB")
                rgb.thumbnail((1100, 688), Image.Resampling.LANCZOS)
                rgb.save(args.destination / filename, quality=88, method=5)
            detail[phase + "SourceSHA256"] = shot["sha256"]
            detail[phase + "WebPSHA256"] = digest(args.destination / filename)
        result["shots"][tag] = detail
    (args.destination / "captures.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--quilt-reference", help="compare the three quilt stills against the specified art revision")
    args = parser.parse_args()
    if args.quilt_reference:
        write_quilt_comparison(args)
        return
    old, old_shots = read_capture(args.reference)
    new, new_shots = read_capture(args.candidate)
    report = {"capture": {"size": old["pixelSize"], "gpu": old["gpu"], "seed": old["seed"],
                          "physicsHz": old["physicsHz"], "simulationUpdateHz": old["replayUpdateHz"],
                          "clipHz": 20, "clipSize": [960, 600]}}
    if any(old[key] != new[key] for key in ("pixelSize", "seed", "physicsHz", "replayUpdateHz")):
        raise ValueError("Runs use different replay or capture settings")
    max_position_delta = 0.0
    pairs = [(old_shots[n], new_shots[n]) for n in SCENES] + list(zip(old["videoFrames"], new["videoFrames"]))
    for a, b in pairs:
        if a["replayFrame"] != b["replayFrame"] or a["passedCheckpoints"] != b["passedCheckpoints"]:
            raise ValueError(f"Replays diverged at {a['file']}")
        max_position_delta = max(max_position_delta, math.dist(a["positionCore"], b["positionCore"]))
        if abs(a["roundTimeSeconds"] - b["roundTimeSeconds"]) > 1e-6 or max_position_delta > 1e-4:
            raise ValueError(f"Replays diverged at {a['file']}")
    report["maxComparedPositionDeltaCore"] = max_position_delta
    for target, path, rec, stills in (("before", args.reference, old, old_shots),
                                       ("after", args.candidate, new, new_shots)):
        report[target] = write_set(path, args.destination / target, rec, stills)
    (args.destination / "visual-comparison.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
