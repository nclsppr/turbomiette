"""Isolate small contacts, fixed geometry, moving pivots and unlit paint."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from occlusion import bake_contacts


def tile(z, size, kind='Soft', node='Body'):
    vertices = [[x*size, y*size, z, 0, 0, 1, 0] for x, y in
                ((-1,-1), (1,-1), (1,1), (-1,1))]
    return dict(node=node, finish=kind, vertices=vertices, indices=[0,1,2,0,2,3])


def sample(blocker):
    paint = tile(0, .01)
    floor = tile(-.1, 1)
    # A distant floor sets the same model scale in every test.
    data = dict(nodes=['Body','LiveTest'], groups=[paint, floor, blocker])
    bake_contacts(data)
    assert max(floor['shade']) <= 1, 'Shading spread across a large face'
    return paint['shade']


shade = sample(tile(.01, .2, 'Metal'))
assert min(shade) >= 5
assert sample(tile(.01, .2, 'Metal')) == shade
assert not any(sample(tile(.3, .2)))
assert not any(sample(tile(-.01, .2)))
assert not any(sample(tile(.01, .2, node='LiveTest')))
for finish in ('Glass', 'Glow'):
    panel = tile(.01, .2, finish)
    assert not any(sample(panel))
    assert 'shade' not in panel
print('Studio contacts, distance, pivots, glass and lights passed')
