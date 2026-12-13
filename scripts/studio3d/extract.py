"""Evaluate the Blender models once. Share the same triangles and pivots across engines."""
from collections import defaultdict
import json
from pathlib import Path
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from occlusion import bake_contacts

directory, asset = sys.argv[sys.argv.index('--') + 1:]
directory = Path(directory)
folder = directory / ('drivers' if asset in ('lola','papi','baron','bob','gigi','malia','prune','rita') else asset)
bpy.ops.wm.open_mainfile(filepath=str(folder / (asset + '.blend')))
extras = {'papi': 'van', 'malia': 'pampy', **{i:i+'_shell' for i in ('baron','bob','prune','rita')}}
if asset in extras:
    with bpy.data.libraries.load(str(folder / (extras[asset]+'.blend'))) as (source, target):
        target.objects = source.objects
    for obj in target.objects:
        bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
centers = {'Body': Vector((0, 0, 0))}
parts = {}
motion = sorted(obj.name for obj in bpy.context.scene.objects
                if obj.type == 'EMPTY' and obj.name.startswith('Live'))
for joint in ('Head', 'Pampy', *motion):
    pivot = bpy.context.scene.objects.get(joint)
    if pivot:
        centers[joint] = pivot.matrix_world.translation.copy()
        for child in pivot.children_recursive:
            parts[child] = joint
batches = defaultdict(lambda: dict(vertices=[], indices=[]))
lookup = defaultdict(dict)
colors = []


def y_up(p):
    return [p.x, p.z, -p.y]


def srgb(v):
    c = 12.92 * v if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055
    return round(min(1, max(0, c)) * 255)


def paint(m):
    color = [srgb(x) for x in m.diffuse_color[:3]]
    if color not in colors:
        colors.append(color)
    kind = ('Glass' if m.name.startswith('Glass') else 'Glow' if m.name.startswith('Glow')
            else 'Metal' if m.metallic >= .25 else 'Enamel' if m.roughness < .5 else 'Soft')
    return kind, colors.index(color)


for obj in sorted(bpy.context.scene.objects, key=lambda ob: ob.name):
    if obj.type != 'MESH' or obj.hide_render:
        continue
    part = parts.get(obj, 'Body')
    evaluated = obj.evaluated_get(deps)
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    matrix = obj.matrix_world
    normal = matrix.to_3x3().inverted().transposed()
    mirrored = matrix.to_3x3().determinant() < 0
    materials = [paint(m) for m in mesh.materials]
    glazing = mesh.uv_layers.get('Glazing')
    canopy = mesh.uv_layers.get('Canopy')
    for tri in mesh.loop_triangles:
        if tri.area < 1e-14:
            continue
        kind, color = materials[tri.material_index]
        key = (part, kind)
        batch, cache = batches[key], lookup[key]
        corners = []
        for corner in (reversed(tri.loops) if mirrored else tri.loops):
            pos = matrix @ mesh.vertices[mesh.loops[corner].vertex_index].co - centers[part]
            n = (normal @ mesh.corner_normals[corner].vector).normalized()
            # Solid paint uses a palette index. Preserve continuous glass UVs
            # through triangulation, including corners on the canopy seam.
            swatch = tuple(glazing.data[corner].uv) if kind == 'Glass' else color
            if canopy:
                u,v = canopy.data[corner].uv
                if u >= 1:
                    assert (kind == 'Soft' or (asset == 'fir' and kind == 'Metal')
                            or (asset in ('sandbox','picnic','skates','croissant','tartine','breakfast-details','garage','nursery') and kind == 'Enamel')
                            or (part == 'Head' and kind in ('Enamel','Metal')))
                    swatch = (color, u-1, v)
            corners.append((*y_up(pos), *y_up(n), swatch))
        # Tiny bevels can collapse after transforming to scene precision.
        # Drop them before indexing so USDZ and Meshopt keep the same faces.
        if len({p[:3] for p in corners}) < 3:
            continue
        for vertex in corners:
            if vertex not in cache:
                cache[vertex] = len(batch['vertices'])
                batch['vertices'].append(vertex)
            batch['indices'].append(cache[vertex])
    evaluated.to_mesh_clear()

output = dict(colors=colors, nodes={name: y_up(center) for name, center in centers.items()},
              groups=[dict(node=n, finish=k, **values) for (n, k), values in sorted(batches.items())])
bake_contacts(output)
(directory / (asset + '.json')).write_text(json.dumps(output, separators=(',', ':')))
print(asset, len(colors), 'swatches,', sum(len(g['indices']) // 3 for g in batches.values()), 'triangles')
