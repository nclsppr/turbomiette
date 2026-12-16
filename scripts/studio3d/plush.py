"""Blender 4.3: sew the bedroom unicorn from shaped profiles, in millimetres.

blender -b --factory-startup --threads 2 --python scripts/studio3d/plush.py
Mesh parts face +X with +Z up and units in metres. Rotate the Head pivot to pose.
"""
import os
import runpy
from collections import defaultdict
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector, Matrix


kit = runpy.run_path(str(Path(__file__).with_name('outdoor_mesh.py')))
patterns = defaultdict(dict)
OUTPUT = Path(os.environ.get('TM_STUDIO_BUILD', '/tmp/tm3d')) / 'plush'
OUTPUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0


def fabric(name, rgb, roughness=.87, metallic=0):
    def linear(channel):
        v = channel / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [linear((rgb >> bit) & 255) for bit in (16, 8, 0)] + [1]
    mat.roughness, mat.metallic = roughness, metallic
    return mat


milk = fabric('Vanilla fleece', 0xFFF6EB)
shell = fabric('Rosewater', 0xFFC9D2)
velvet = fabric('Velvet hoof', 0xEE5793)
rose = fabric('Peony', 0xF8629C)
raspberry = fabric('Raspberry', 0xCB307A)
peach = fabric('Coral', 0xFF9372)
honey = fabric('Buttercup', 0xFFD055)
mint = fabric('Spearmint', 0x56E7C3)
aqua = fabric('Lagoon', 0x11C5E6)
iris = fabric('Iris', 0x9753E7)
plum = fabric('Plum thread', 0x833966)
ink = fabric('Midnight', 0x251A43, .46)
shine = fabric('Eye glints', 0xFFFFFF, .39)
gold = fabric('Satin horn', 0xFFB32D, .41, .32)
glint = fabric('Satin thread', 0xFFE78C, .39, .15)

# Accumulate the cut pieces before building a mesh for each finish. Corners
# in a cross-section are ordered so that its normal follows the spine.
parts = defaultdict(lambda: ([], []))
group = 'Body'
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def loft(material, rings, wrap=False):
    points, faces = parts[(group,material)]
    if wrap:
        kit['wrap_sections'](patterns[(group,material)], len(faces), rings)
    last = []
    for ring in rings:
        current = list(range(len(points), len(points) + len(ring)))
        points.extend(ring)
        if last:
            count = max(len(last), len(current))
            for j in range(count):
                corners = (last[j % len(last)], last[(j+1) % len(last)],
                           current[(j+1) % len(current)], current[j % len(current)])
                faces.append(tuple(dict.fromkeys(corners)))
        last = current


def angles(n):
    return [tau * i / n for i in range(n)]


def button(mat, pos, size, normal=Z, steps=10, rows=6):
    n = normal.normalized()
    u = (Y if abs(n.y) < .9 else X).cross(n).normalized()
    v = n.cross(u)
    rings = []
    for i in range(rows + 1):
        a = i * pi / rows
        mid = Vector(pos) - n * (size[2] * cos(a))
        rings.append([mid + (u * (size[0]*cos(t)) + v * (size[1]*sin(t))) * sin(a)
                      for t in angles(steps)] if i not in (0, rows) else [mid])
    loft(mat, rings)


def tube(mat, sections, normal=Y, steps=9, wrap=False):
    # The first radius is along the requested normal. Use parallel transport
    # to keep locks of hair from flipping at the ends of a curl.
    spine = [Vector(s[:3]) for s in sections]
    u = normal.copy()
    rings = []
    for j, p in enumerate(spine):
        n = (spine[min(j+1, len(spine)-1)] - spine[max(0, j-1)]).normalized()
        u = (u - n * n.dot(u)).normalized()
        a, b = sections[j][3:]
        rings.append([p + u * (cos(t)*a) + n.cross(u) * (sin(t)*b)
                      for t in angles(steps)] if a else [p])
    loft(mat, rings, wrap)


def tuft(mat, controls, normal=Y, steps=10):
    # Catmull-Rom interpolation preserves the rounded crown and tapered tip.
    rows = []
    knots = [controls[0]] + controls + [controls[-1]]
    for j in range(len(controls)-1):
        a, b, c, d = knots[j:j+4]
        rows.extend((b, [(9*(q+r)-p-s)/16 for p, q, r, s in zip(a,b,c,d)]))
    tube(mat, rows + [controls[-1]], normal, steps, wrap=True)


# Rounded haunches, a sagging belly, and a raised chest under the jaw.
body = [(-109,91,0,0),(-107,90,19,17),(-100,88,41,33),(-88,85,58,47),
        (-73,83,70,56),(-59,81,76,62),(-43,80,79,65),(-29,80,80,66),
        (-17,81,79,67),(-3,83,76,67),(13,86,73,67),(28,91,68,66),
        (42,94,58,62),(54,98,46,54),(62,103,34,41),(67,106,20,24),(69,108,0,0)]
loft(milk, [[Vector((x, w*cos(t), z+h*sin(t))) for t in angles(24)]
            if w else [Vector((x,0,z))] for x,z,w,h in body], wrap=True)

# Short stuffed limbs with a tucked ankle seam and crushed velvet soles.
for front in (False, True):
    for side in (-1, 1):
        x = 56 if front else -73
        y = 63 if front else 68
        def paw(z, a, b, dx, dy):
            return [Vector((x+dx+a*cos(t),side*(y+dy)+b*sin(t),z))
                    for t in angles(15)] if a else [Vector((x+dx,side*(y+dy),z))]
        loft(velvet, [paw(*row) for row in [
            (0,0,0,1,1),(0,21,19,1,1),(2,26,23,1,1),(7,30,27,1,0),
            (14,31,28,1,0),(19,29,26,0,0),(22,26,24,0,0),(23,0,0,0,0)]], wrap=True)
        loft(milk, [paw(*row) for row in [
            (16,0,0,0,0),(18,28,25,0,0),(22,32,28,0,0),(31,34,30,-1,0),
            (45,35,31,-3,-3),(58,34,30,-5,-9),(72,31,28,-7,-15),
            (82,23,23,-9,-18),(88,0,0,-12,-22)]], wrap=True)

# Extra stuffing carries the mane all the way up to the head joint.
tube(milk,[(-13,0,100,0,0),(-8,0,122,52,47),(1,0,143,50,45),
           (13,0,161,46,43),(26,0,176,42,37),(39,0,185,29,26),
           (44,0,191,0,0)],Y,20,wrap=True)


def flank(x, z, side, height=0):
    # Wrap appliqués and stitches around the changing curvature of the torso.
    for a,b in zip(body,body[1:]):
        if a[0] <= x <= b[0]:
            t = (x-a[0])/(b[0]-a[0])
            _,mid,w,h = [i+(j-i)*t for i,j in zip(a,b)]
            y = w * (1-((z-mid)/h)**2)**.5
            return Vector((x,side*(y+height),z))
    raise ValueError(x)


def patch(x, z, side, radius, mat, height, rays):
    rings = [[flank(x,z,side,-2)]]
    for layer, rise in ((1,-.7),(.86,.6),(.48,1)):
        ring = []
        for i,t in enumerate(angles(rays*2)):
            r = radius*layer*(1 if i%2==0 else .54)
            ring.append(flank(x+side*r*sin(t),z+r*cos(t),side,height+rise))
        rings.append(ring)
    loft(mat, rings + [[flank(x,z,side,height+1.5)]])


def wing(side):
    # Each feather tucks under the next. The fan opens behind the neck
    # without crossing the moving Head pivot or covering the star below.
    for mat, rows in [
        (mint, [(17,50,114,0,0),(13,60,126,8,11),(3,65,140,10,18),
                (-15,68,155,11,20),(-32,71,168,10,17),(-41,75,185,8,13),
                (-44,77,196,5,8),(-46,77,202,0,0)]),
        (aqua, [(20,57,113,0,0),(13,68,123,8,12),(-3,74,136,11,16),
                (-24,77,144,11,16),(-41,80,154,10,15),(-54,81,166,8,12),
                (-60,81,177,6,8),(-64,81,182,0,0)]),
        (iris, [(17,60,108,0,0),(11,70,118,8,11),(-2,78,128,10,13),
                (-18,81,135,10,13),(-36,83,139,9,12),(-51,84,146,8,11),
                (-60,84,153,5,7),(-66,84,156,0,0)])]:
        tube(mat, [(x,side*y,z,w,h) for x,y,z,w,h in rows], Y,8,wrap=True)

    # A little heart-shaped fastening, with a padded cream border.
    half = [(3,9),(7,11),(11,10.8),(14.5,9),(16.5,6),
            (17,2),(15.5,-2.5),(12,-7),(6,-12)]
    outline = [(0,6)] + half + [(0,-16)] + [(-x,z) for x,z in reversed(half)]
    def pin(x, y, z):
        return Vector((8+side*x,side*y-.21*x,124+z))
    for mat,r,y in [(milk,1,86),(rose,.76,89)]:
        loft(mat, [[pin(0,66,0)]] +
             [[pin(x*r*s,y+d,z*r*s) for x,z in outline] for s,d in [(1,-3),(.93,1)]] +
             [[pin(0,y+4,0)]])


for side in (-1,1):
    wing(side)
    patch(-48,100,side,22,raspberry,.9,5)
    patch(-48,100,side,17,honey,2.4,5)
    patch(-22,98,side,6,aqua,.8,4)
    patch(-35,115,side,7,iris,.8,4)
    for x,z in [(-73,88),(-59,87),(-44,86),(-29,86),(-14,87),(1,89),(16,92),(30,97)]:
        tube(shell,[(*flank(x+dx,z+dz,side,-.55),r,r) for dx,dz,r in [
            (-4,-1,0),(-3,-.9,1.3),(3,.9,1.3),(4,1,0)]],Z,5)

# Folded satin loops rest between the front legs, just below the chin.
# The fastening sits in the chest and stays with the Body pivot.
for side in (-1, 1):
    tube(aqua,[(67,side*2,81,0,0),(69,side*10,81,5,7),(65,side*24,82,6,13),
               (61,side*30,83,5,15),(60,side*33,83,3,12),(59,side*35,83,0,0)], X,10,wrap=True)
    tube(mint,[(65,side*5,80,0,0),(67,side*8,74,3,6),
               (61,side*15,61,3,9),(59,side*18,57,0,0)], X,8)
button(rose,(73,0,81),(9,10,7),X,10,5)
button(honey,(79,0,81),(5,5,2.5),X,8,4)

# The head is one continuous silhouette. The last panels turn pink to form
# the stuffed muzzle. A tiny turn towards the outer side of the rug lets
# riders see the smile on approach.
group = 'Head'
head = Vector((62,-2,168))
turn = Matrix.Rotation(-.24, 3, 'Z') @ Matrix.Rotation(-.08, 3, 'Y')
def face(x, y, z):
    return head + turn @ Vector((x,y,z))


profile = [(-70,0,0,3),(-67,22,18,3),(-59,39,34,3),(-47,51,48,3),
           (-33,61,57,3),(-16,66,64,3),(0,67,65,3),(14,65,63,3),
           (28,60,58,2),(39,55,52,1),(48,49,45,-1),(54,45,38,-5),
           (59,43,32,-10),(62,42,29,-12),(68,41,27,-13),(75,38,25,-14),
           (81,33,22,-14),(86,26,18,-14),(89,19,14,-14),(91,11,8,-14),(92,0,0,-14)]
rings = [[face(x,cos(t)*ry,z+sin(t)*rz) for t in angles(28)] if ry else [face(x,0,z)]
         for x,ry,rz,z in profile]
# Fold both panels inward under their shared seam so each is watertight.
def seam(x):
    return [face(x,41.6*cos(t),-12+28.6*sin(t)) for t in angles(28)]


loft(milk,rings[:14]+[seam(63),[face(64,0,-12)]],wrap=True)
loft(shell,[[face(60,0,-12)],seam(61)]+rings[13:])


def snout(y, z, height):
    # Invert the muzzle profile, so the expression follows the fabric.
    def distance(section):
        _,w,h,mid = section
        return (y/w)**2 + ((z-mid)/h)**2 - 1
    for a,b in zip(profile[13:],profile[14:]):
        if not b[1] or distance(b)>0:
            for _ in range(10):
                mid = [(i+j)*.5 for i,j in zip(a,b)]
                if distance(mid)>0:
                    b = mid
                else:
                    a = mid
            return face(a[0]+height,y,z)
    raise ValueError((y,z))


for side in (-1, 1):
    # Deep embroidered eye, indigo lower rim and two off-centre catchlights.
    n = turn @ Vector((.69,side,.23)).normalized()
    eye = face(44,50.7*side,10)
    up = (Z - Z.dot(n)*n).normalized()
    across = up.cross(n)
    button(plum,eye,(13.5,15,4.2),n,16,6)
    button(ink,eye+1.6*n+up,(12.7,14,4.4),n,16,6)
    button(shine,eye+n*5.7+up*5+across*3.4,(4.1,4.1,1.6),n,9,4)
    button(shine,eye+n*5.4-up*4.7-across*4.1,(1.8,1.8,1),n,7,3)
    button(rose,face(39,53*side,-10),(5,10,1.95),
           turn @ Vector((.51,side,-.22)),12,4)
    button(plum,snout(side*15,-7,.05),(3,3.7,1.4),
           turn @ Vector((1,.32*side,.25)),10,4)
    # Infant ears with pink panels on their inward-facing folds.
    sections = [(36,-19,36,0,0),(42,-20,41,13,16),(50,-22,46,16,18),
                (61,-23,54,15,17),(72,-24,61,12,14),
                (82,-23,66,8,10),(88,-22,69,5,6),(90,-21,70,0,0)]
    loft(milk, [[face(x+a*cos(t),side*y+b*sin(t),z) for t in angles(14)]
                if a else [face(x,side*y,z)] for z,x,y,a,b in sections])
    tube(shell,[(*face(x,side*y,z),w,d) for z,x,y,w,d in [
        (48,-8,45,0,0),(54,-7,50,9,1.5),(63,-9,55,10,2),
        (73,-13,62,7,2.2),(83,-17,66,4,1.5),(86,-18,68,0,0)]],
        turn @ Y,10)

smile = [(-35,-16),(-32,-17),(-28,-20),(-23,-22),(-17,-23.5),(-10,-24.5),
         (0,-25),(10,-24.5),(17,-23.5),(23,-22),(28,-20),(32,-17),(35,-16)]
tube(plum,[(*snout(y,z,0),r,r) for y,z in smile
           for r in [1.4 if abs(y)<35 else 0]],Z,7)

# Spiral ridges are modelled on the gold horn itself. The thread follows the
# raised section, so the tip will keep its silhouette in the cockpit view.
def horn(h, angle, radius):
    return face(25+h*.245,0,53+h) + turn @ Vector((cos(angle),sin(angle),0))*radius


def taper(h):
    return 17*((73-h)/73)**.82


loft(gold, [[horn(0,0,0)]] + [
    [horn(h,a,taper(h)*(1+.12*cos(a-tau*h/21))) for a in angles(12)]
    for h in range(0,73,3)] + [[horn(73,0,0)]])
tube(glint,[(*horn(h,tau*h/21,1.1*taper(h)),r,r) for h in range(3,72,2)
            for r in [0 if h in (3,71) else taper(h)*.133]],Z,5)

# Curled bangs and the layered rainbow mane, broad at the roots and tapering
# where the felt tufts curl over the two cheeks.
for side in (-1,1):
    tuft(aqua if side<0 else mint,[(*face(x,y*side,z),w,h) for x,y,z,w,h in [
        (-49,14,40,0,0),(-36,17,59,13,14),(-12,19,69,16,11),
        (12,22,66,14,10),(30,25,59,10,8),(39,23,51,6,5),(46,17,45,0,0)]])
tuft(iris,[(*face(x,y,z),w,h) for x,y,z,w,h in [
    (-50,0,45,0,0),(-37,0,60,14,13),(-21,1,72,15,11),
    (-3,1,74,13,9),(9,-1,70,8,6),(16,-4,68,0,0)]])

group = 'Body'
for x,z,mat in [(11,206,aqua),(-4,193,mint),(-16,177,honey),(-30,163,peach),(-43,150,rose)]:
    tuft(mat,[(x+14,0,z-21,0,0),(x+3,0,z,29,18),(x-12,-3,z+1,36,16),
              (x-19,-4,z-6,32,14),(x-22,-5,z-17,25,12),(x-22,-6,z-36,0,0)],steps=8)

# Side locks fan out over the neck, leaving the shoulder seams visible.
for side in (-1,1):
    for x,z,mat in [(0,203,aqua),(-13,189,mint),(-27,173,honey),(-39,158,peach)]:
        tuft(mat,[(x+14,11*side,z-9,0,0),(x+3,22*side,z,11,11),
                  (x-4,33*side,z-4,12,10),(x-5,41*side,z-15,11,9),
                  (x,46*side,z-25,7,5),(x+9,48*side,z-31,0,0)],X,8)

# A fan of raised curls leaves a clean margin around the back feet.
for mat,yo,zoff in [(iris,14,-11),(aqua,0,-12),(peach,-15,-10),(rose,-6,5)]:
    tuft(mat,[(-90,0,105,0,0),(-105,yo*.30,116+zoff,12,10),
              (-119,yo*.58,130+zoff,15,12),(-136,yo*.90,136+zoff,16,16),
              (-149,yo,130+zoff,13,15),(-154,yo*1.10,118+zoff,10,10),
              (-150,yo*1.15,105+zoff,6,7),(-140,yo*1.19,100+zoff,0,0)])

# Scale the complete artwork once, including tail and snout.
vertices = [p for points,_ in parts.values() for p in points]
bounds = [(min(p[i] for p in vertices),max(p[i] for p in vertices)) for i in range(3)]
offset = Vector(((bounds[0][0]+bounds[0][1])/2,(bounds[1][0]+bounds[1][1])/2,bounds[2][0]))
factor = .30/(bounds[0][1]-bounds[0][0])
total = 0
pivot = bpy.data.objects.new('Head', None)
pivot.location = (Vector((35,0,131))-offset)*factor
pivot.empty_display_size = .02
bpy.context.collection.objects.link(pivot)
for (name,material), (points,faces) in parts.items():
    mesh = bpy.data.meshes.new(material.name)
    origin = pivot.location if name == 'Head' else Vector((0,0,0))
    mesh.from_pydata([(p-offset)*factor-origin for p in points], [], faces)
    assert not mesh.validate(), material.name
    mesh.materials.append(material)
    if chart := patterns.get((name,material)):
        kit['set_pattern_uv'](mesh, chart)
    mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
    mesh.update()
    total += len(mesh.loop_triangles)
    obj = bpy.data.objects.new(name + '_' + material.name, mesh)
    bpy.context.collection.objects.link(obj)
    if name == 'Head':
        obj.parent = pivot
bpy.context.view_layer.update()
print('Plush pivot', pivot.location)
print('Plush dimensions', [(b-a)*factor for a,b in bounds], 'triangles',total)
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT/'plush.blend'))
