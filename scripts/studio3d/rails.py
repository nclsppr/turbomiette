"""Snap-on enamel trim for the ten yellow rails of Dodo Rodéo.
Build with blender -b --factory-startup --threads 2 --python scripts/studio3d/rails.py
One mesh, absolute Blender XY coordinates, one enamel batch in each export.
"""
import json
from math import cos, sin, tau, radians
import os
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(os.environ.get('TM_STUDIO_BUILD', '/tmp/tm3d')) / 'rails'
OUT.mkdir(exist_ok=True, parents=True)
room = json.loads(Path(__file__).with_name('placements.json').read_text())['unicorn-bedroom']
rails = [item for item in room if item['kind'] == 'bedRail']
assert len(rails) == 10
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

CORE = 800
# BedroomArt.makeRail uses 8 scene units per metre. The centre of each
# round yellow tube stands 0.22 units above the local surface.
LIFT = .22 / 8
RADIUS = .09 / 8
BED = next(item['z'] for item in rails if item['id']=='bed-left-rail') / CORE
PALETTE = {
    'Porcelain':'FFF4DA', 'Lilac':'865ABB', 'Azure':'30AAD7',
    'Rose':'E64B93', 'Brass':'F0A128', 'Star':'FFE387'
}

points, faces, swatches = [], [], []


def point(pos):
    points.append(pos)
    return len(points)-1


def face(color, *indices):
    faces.append(indices)
    swatches.append(color)


def rail_axis(item):
    """Use the end heights of BedroomArt.makeRail, including the uphill return.
    The catalogue centres of the ramp rails are outside the 18 cm deck, so
    their ground z is zero and cannot be used for the height of the rod.
    """
    assert item['rotation'] == 0
    along_x = item['width'] > item['depth']
    half = max(item['width'], item['depth']) / (2*CORE)
    x, y = item['x']/CORE, item['y']/CORE
    dx, dy = (half,0) if along_x else (0,half)
    if item['id'].startswith('descent-'):
        z0,z1 = BED,0
    elif item['id'].startswith('return-'):
        z0,z1 = 0,BED
    else:
        z0=z1=item['z']/CORE
    return Vector((x-dx,y-dy,z0+LIFT)), Vector((x+dx,y+dy,z1+LIFT))


def saddle(center, axis, side, up, color):
    # A thin, rolled upper shell. Each open edge sinks into the underlying
    # yellow rod and all points stay inside its lateral silhouette.
    rows = []
    for offset, radius in [(-.011,.0107),(-.009,.0127),(.009,.0127),(.011,.0107)]:
        row=[]
        for i in range(-4,5):
            angle=radians(15*i)
            r=.0105 if abs(i)==4 else radius
            pos=center+axis*offset+r*(up*cos(angle)+side*sin(angle))
            row.append(point(pos))
        rows.append(row)
    for j in range(len(rows)-1):
        for i in range(8):
            face(color if j==1 else 'Porcelain',rows[j][i],rows[j+1][i],rows[j+1][i+1],rows[j][i+1])


def screw(center, axis, side, up):
    # Ten vertices per ring give the cap and the raised inlay a common
    # perimeter. The tip faces up the incline on either ramp.
    rows=[]
    for z,outer,inner in [(.0099,.008,.008),(.0139,.008,.008),
                          (.0148,.007,.007),(.0148,.0064,.003)]:
        row=[]
        for i in range(10):
            a=tau*i/10
            r=inner if i%2 else outer
            pos=center+up*z+r*(axis*cos(a)+side*sin(a))
            row.append(point(pos))
        rows.append(row)
    for j,material in enumerate(('Lilac','Brass','Lilac')):
        for i in range(10):
            k=(i+1)%10
            face(material,rows[j][i],rows[j][k],rows[j+1][k],rows[j+1][i])
    hub=point(center+up*.0158)
    for i in range(10):
        face('Star',rows[-1][i],rows[-1][(i+1)%10],hub)


for item in rails:
    a,b=rail_axis(item)
    axis=(b-a).normalized()
    side=Vector((0,0,1)).cross(axis).normalized()
    up=axis.cross(side).normalized()
    length=(b-a).length
    # The two short bed corners have only enough space for three clips.
    # Inset the end clips to stay clear of perpendicular and sloped joints.
    posts=(0,.5,1) if length<.21 else (0,.25,.5,.75,1)
    for t in posts:
        distance=min(length-.019,max(.019,t*length))
        center=a+distance*axis
        color='Azure' if t==.5 else 'Rose' if t in (0,1) else 'Porcelain'
        start=len(points)
        saddle(center,axis,side,up,color)
        screw(center,axis,side,up)
        for pos in points[start:]:
            assert abs((pos-center).dot(side)) < RADIUS
            assert 0 < (pos-a).dot(axis) < length


def linear(channel):
    v=channel/255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4


mesh=bpy.data.meshes.new('Rainbow rail fittings')
mesh.from_pydata(points,[],faces)
mesh.update()
assert not mesh.validate()
for name,rgb in PALETTE.items():
    material=bpy.data.materials.new(name)
    material.diffuse_color=tuple(linear(value) for value in bytes.fromhex(rgb))+(1,)
    material.roughness=.32
    mesh.materials.append(material)

for polygon,name in zip(mesh.polygons,swatches):
    polygon.material_index=mesh.materials.find(name)
    polygon.use_smooth=name not in ('Star','Brass','Lilac')
bpy.context.scene.collection.objects.link(bpy.data.objects.new('Rails',mesh))
mesh.calc_loop_triangles()
assert len(mesh.loop_triangles)<=6000
assert all(t.area>1e-14 for t in mesh.loop_triangles)
print('rails:',len(rails),'tubes,',len(mesh.loop_triangles),'triangles')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'rails.blend'))
