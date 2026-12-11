#!/usr/bin/env python3
"""Summarize presented frames from successive RealityView layers within one app launch."""
import argparse
import importlib.util
import json
from pathlib import Path
from statistics import median
import tempfile

spec = importlib.util.spec_from_file_location('metal', Path(__file__).with_name('analyze-metal-hud.py'))
metal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(metal)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("folder", type=Path)
parser.add_argument("out", type=Path)
args = parser.parse_args()
data = json.loads((args.folder / 'measurements.json').read_text())
log = (args.folder / 'metal.log').read_text().splitlines()
groups, current, previous = [], [], -1
for row in log:
    counter = int(row.split(':', 1)[1].split(',', 1)[0].strip())
    if counter < previous:
        groups.append(current)
        current = []
    current.append(row)
    previous = counter
if current:
    groups.append(current)
segments = []
frames = []
validated = []
with tempfile.TemporaryDirectory() as temp:
    file = Path(temp)/'layer.log'
    for index, group in enumerate(groups, 1):
        file.write_text('\n'.join(group)+'\n')
        rows, _ = metal.read_rows(file)
        try:
            counters = metal.counter_semantics(rows)['interpretation']
        except ValueError as error:
            counters = str(error)
        # Each pair is an observed display interval and GPU duration from the HUD.
        # Gaps between disappearing and newly created layers have no presented-frame data.
        samples = [dict(presentIntervalMS=interval, gpuDurationMS=gpu) for row in rows for interval,gpu in row['pairs']]
        frames.extend(samples)
        continuous = not counters.startswith('HUD counters are discontinuous')
        if continuous: validated.extend(samples)
        segments.append(dict(layer=index, reportedBatches=len(rows), samples=len(samples), counterValidation=counters))
def distribution(samples):
    present = [v['presentIntervalMS'] for v in samples]; gpu = [v['gpuDurationMS'] for v in samples]
    return dict(observedFrames=len(samples), observedSeconds=round(sum(present)/1000,3),
                meanPresentedFPS=round(1000*len(samples)/sum(present),2),
                presentP50MS=round(metal.percentile(present,.5),2),
                presentP95MS=round(metal.percentile(present,.95),2),
                gpuPositiveSamples=sum(x>0 for x in gpu),
                gpuPositiveP95MS=(round(metal.percentile([x for x in gpu if x>0],.95),2)
                                  if any(x>0 for x in gpu) else None),
                over33msPercent=round(100*sum(v>33 for v in present)/len(present),2))
result = {k:v for k,v in data.items() if k != 'samples'}
result['observedTrackIDs'] = sorted({s['track'] for s in data['samples']})
result['thermalSamples'] = {str(n):sum(s['thermal']==n for s in data['samples']) for n in range(4)}
result['sampledFootprintMiB'] = [s['footprintMiB'] for s in data['samples']]
result['sceneUpdateWindowsByTrack'] = {}
for track in result['observedTrackIDs']:
    windows = [sample for sample in data['samples'] if sample['track'] == track]
    rates = [sample['fps'] for sample in windows]
    result['sceneUpdateWindowsByTrack'][track] = dict(
        count=len(rates), medianFPS=round(median(rates), 2), minimumFPS=min(rates),
        windowsUnder60FPS=sum(rate < 60 for rate in rates))
result['metalLayers'] = segments
if frames: result['presented'] = distribution(frames)
if validated: result['counterValidatedSubset'] = distribution(validated)
if frames:
    result['scope'] = 'Observed HUD interval pairs. View recreation starts a new counter; gaps between layers are excluded. The counter-validated subset also excludes segments with discontinuous batch counters.'
else:
    result['scope'] = 'Scene-update intervals and sampled process footprint and thermal state. No display presentation intervals were recorded.'
args.out.parent.mkdir(parents=True,exist_ok=True)
args.out.write_text(json.dumps(result,indent=2)+'\n')
