"""Check the transformed table builder before exporting the full studio."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from breakfast_details import catalog, table, zest
from outdoor_mesh import X, Z

table.place(next(prop for prop in catalog if prop['id'] == 'tea-cup'))
# A plain cap and a painted band share one lathed surface. Passing the
# optional paint spans through Table.loft must preserve the cup transform.
table.lathe(zest, Z*500, [(0, 0), (30, 0), (30, 10), (0, 10)], steps=8,
            paint=[(1, 2, 1)])
vertices, faces = table.parts[zest]
assert len(vertices) == 18 and len(faces) == 24
assert (vertices[1] - table.origin - table.transform @ (X*30+Z*500)).length < .001
chart = table.canopies[id(faces)]
assert set(chart) == set(range(8, 16))
assert chart[8] == [(0, 1), (.125, 1), (.125, 0), (0, 0)]
assert chart[15][1] == (1, 1)
print('Breakfast placement, painted band and plain caps passed')
