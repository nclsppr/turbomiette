"""Snap-on trim for ten yellow rails and a knitted cardigan for Dodo Rodéo.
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
    'Rose':'E64B93', 'Brass':'F0A128', 'Star':'FFE387',
    'Petal':'FF93BD', 'Berry':'A63574', 'Honey':'FFCB44'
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


# The cardigan lies next to the rug. It uses the same absolute room frame
# and enamel batch as the fittings. Leave the three fallback boxes in place.
rail_triangles = sum(len(f)-2 for f in faces)
assert rail_triangles <= 6000
cardigan_start = len(points)
origin = Vector((7.3, 9.3, 0))


def stitch(x, y, z):
    return point((origin + Vector((x, y, z))) / 8)


def join(a, b, shade, wrap=False):
    """Stitch adjacent rows of the cloth or wrap a closed contour."""
    assert len(a) == len(b)
    for i in range(len(a) if wrap else len(a)-1):
        j = (i+1) % len(a)
        face(shade, a[i], a[j], b[j], b[i])


def diamonds(lower, upper, rising):
    # Flip the diagonals on alternate stitches. Four ivory triangles meet
    # at each diamond without an extra decal, layer of vertices or UV seam.
    lo, hi = ('Rose', 'Porcelain') if rising else ('Porcelain', 'Rose')
    for i in range(len(lower)-1):
        a, b, c, d = lower[i], lower[i+1], upper[i+1], upper[i]
        if (i%2 == 0) == rising:
            face(lo, a, b, d)
            face(hi, b, c, d)
        else:
            face(lo, a, b, c)
            face(hi, a, c, d)


def knit(side):
    # Coordinates and rotations follow BedroomArt.addRoomDetails. Work in
    # game units and convert to metres only when appending a vertex.
    angle = side*.4
    center = (1.1*side, -.30*abs(side))
    a, b, top = (.35, .85, .085) if side else (.9, .95, .075)
    width, length = a+.034, b+.036
    count = 12 if side else 24

    def sew(x, y, z):
        return stitch(center[0]+x*cos(angle)-y*sin(angle),
                      center[1]+x*sin(angle)+y*cos(angle), z)

    # Close ribbing at the hem, then widen the folds along each sleeve.
    rows = []
    pattern = (.72,.81) if side else (.70,.724,.757,.79,.814)
    for j, v in enumerate((0,.035,.081,.104,.138,.19,.27,.36,.45,.54,.63,*pattern,.9,.97,1)):
        row = []
        for i in range(count+1):
            u = 2*i/count-1
            x = u*width
            y = (2*v-1)*length
            if j == 0 or v == 1:
                y *= 1-.022*abs(u)**10
            rib = (.013 if i%2 else 0) if v <= .104 else 0
            fold = sin(u*8 + y*3.2) + .6*cos(u*13 - y*5.2)
            if side:
                # Gather the sleeve toward the seam under the front panel.
                z = .10 + rib + (.032+.017*fold)*(1-u*u)*max(0,1-1.6*v)
            else:
                z = .128 + rib + (.018+.015*fold)*(1-u*u)
                z -= .024*abs(u)**6 if v <= .45 else 0
                # Press the seam under the button band and the patch pocket.
                if abs(x) < .18 or (.18 < x < .78 and -.7 < y < -.1):
                    z = min(z,.148)
            # Keep the whole top surface clear of the underlying primitives.
            assert z > top+.01
            assert i not in (0,count) or abs(x) > a
            assert v not in (0,1) or abs(y) > b
            row.append(sew(x, y, z))
        if rows:
            shade = {1:'Berry', 2:'Rose', 3:'Porcelain', 4:'Rose'}.get(j, 'Petal')
            if not side and v in (.757,.79):
                diamonds(rows[-1], row, rising=v == .757)
            else:
                if not side and v in (.724,.814):
                    shade = 'Rose'
                join(rows[-1], row, shade)
        rows.append(row)
    # Roll the outside of the cloth down to the floor. Share the top edge
    # with the surface so the border has continuous, softly rounded normals.
    rim = rows[0][:-1] + [r[-1] for r in rows[:-1]] + rows[-1][:0:-1] + [r[0] for r in rows[:0:-1]]
    for level, offset, shade in ((.094,.018,'Petal'),(.032,.017,'Rose'),(.004,0,'Berry')):
        lower = []
        for idx in rim:
            p = (points[idx]*8-origin) - Vector((*center,0))
            p.z = 0
            p += p.normalized()*offset
            lower.append(stitch(p.x+center[0], p.y+center[1], level))
        join(lower, rim, shade, True)
        rim = lower


def badge(x, y, profile, count=14, star=False):
    # Stacked elliptical rings, ending in a fan. The brooch's last ring
    # alternates radii so its five points share edges with the ground.
    ring = []
    for shade, a, b, h in profile:
        row = []
        for i in range(count):
            t = tau * (i/count+.25)
            k = .48 if star and i%2 and h == profile[-1][-1] else 1
            row.append(stitch(x+k*a*cos(t), y+k*b*sin(t), h))
        if ring:
            join(ring, row, shade, True)
        ring = row
    hub = stitch(x, y, h+.006)
    for i in range(count):
        face('Star' if star else shade, ring[i], ring[(i+1)%count], hub)


for s in (-1,0,1):
    knit(s)

# Raised button band. The bevel sinks into the body on both sides.
band = []
for y in (-.978,-.92,-.76,.6):
    row = [stitch(x,y,z) for x,z in ((-.124,.106),(-.112,.157),(-.092,.17),
                                     (.092,.17),(.112,.157),(.124,.106))]
    if band:
        join(band, row, 'Rose')
    else:
        face('Rose', *reversed(row))
    band = row
for y in (-.64,-.32,0,.32):
    badge(0,y,[('Brass',.058,.058,.159),('Brass',.075,.075,.183),
               ('Honey',.066,.066,.213),
               ('Brass',.048,.048,.21),('Honey',.042,.042,.203)])
    for x in (-.018,.018):
        badge(x,y,[('Berry',.011,.011,.207),('Berry',.011,.011,.21)],6)

# Contrast collar, berry lining and little star appliqué on the pocket.
badge(0,.746,[('Rose',.535,.247,.115),('Porcelain',.546,.259,.19),
              ('Porcelain',.495,.243,.216),('Porcelain',.333,.158,.209),
              ('Rose',.308,.134,.175),('Berry',.293,.12,.17)],28)
pocket = []
for y,w,shade in ((-.61,.105,'Rose'),(-.57,.188,'Rose'),(-.51,.217,'Rose'),
                  (-.233,.217,'Rose'),(-.19,.217,'Porcelain')):
    row = [stitch(.465+w*x,y,z) for x,z in ((-1,.106),(-.94,.164),(0,.173),(.94,.164),(1,.106))]
    if pocket:
        join(pocket,row,shade)
    else:
        face(shade,*reversed(row))
    pocket = row
face(shade,*pocket)
badge(.465,-.393,[('Brass',.131,.131,.15),('Brass',.124,.124,.184)],10,True)
assert all(abs(p.x*8-7.3)<1.84 and -1.31<p.y*8-9.3<1.03 and 0<p.z*8<.23
           for p in points[cardigan_start:])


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
assert 0 < len(mesh.loop_triangles)-rail_triangles <= 4000
assert all(t.area>1e-14 for t in mesh.loop_triangles)
print('rails:', len(rails), 'tubes,', rail_triangles, 'fitting triangles,',
      len(mesh.loop_triangles)-rail_triangles, 'cardigan triangles')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'rails.blend'))
