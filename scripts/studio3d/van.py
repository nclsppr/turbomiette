"""Papi's van and four custom cockpits. Keep the existing arches, wheels, lamps,
numbers and bumpers. Dimensions are mm in car space, +X forward, +Z up.
The merged Blender scene uses helmet widths relative to each driver's seat.
"""
from math import cos, sin, pi
import os
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(os.environ.get('TM_STUDIO_BUILD', '/tmp/tm3d')) / 'drivers'
OUT.mkdir(exist_ok=True, parents=True)

def start(x, y, z, width):
    global seat, scale
    seat, scale = (x, y, z), width
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0


def local(point):
    return tuple((v-origin)/scale for v, origin in zip(point, seat))


def save(name):
    print(name, sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects), 'triangles')
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / (name+'.blend')))


def paint(name, rgb, roughness=.32, metallic=0, opacity=1):
    def linear(channel):
        v = channel / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*map(linear, bytes.fromhex(rgb)), opacity)
    mat.roughness, mat.metallic = roughness, metallic
    return mat


def mesh(name, mat, points, faces):
    geo = bpy.data.meshes.new(name)
    geo.from_pydata([local(p) for p in points], [], faces)
    geo.update()
    if geo.validate():
        raise ValueError(f'Invalid geometry: {name}')
    for f in geo.polygons:
        f.use_smooth = len(f.vertices) <= 4
    obj = bpy.data.objects.new(name, geo)
    bpy.context.scene.collection.objects.link(obj)
    geo.materials.append(mat)
    return geo


def solid(name, mat, sections, capped=True):
    n = len(sections[0])
    points = [p for row in sections for p in row]
    faces = []
    if capped:
        faces = [tuple(reversed(range(n))), tuple(range(len(points)-n, len(points)))]
    for j in range(len(sections)-1):
        for i in range(n):
            a, b = n*j+i, n*j+(i+1) % n
            faces.append((a, b, b+n, a+n))
    return mesh(name, mat, points, faces)


def shell(name, mat, rings, **kwargs):
    # Each horizontal contour controls the rake and corner radius independently.
    def rounded(x0, x1, width, radius, height):
        corners = [(x1-radius, width-radius), (x0+radius, width-radius),
                   (x0+radius, radius-width), (x1-radius, radius-width)]
        return [(x+radius*cos(t), y+radius*sin(t), height)
                for k, (x, y) in enumerate(corners)
                for t in ((k+i/5)*pi/2 for i in range(6))]
    return solid(name, mat, [rounded(*row) for row in rings], **kwargs)


def bar(name, mat, start, end, radius, n=8):
    a, b = Vector(start), Vector(end)
    axis = (b-a).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    ring = [radius*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)) for i in range(n)]
    solid(name, mat, [[p+d for d in ring] for p in (a, b)])


def box(name, mat, center, size, bevel=0):
    # Rounded trim and upholstery have just one supporting bevel.
    bpy.ops.mesh.primitive_cube_add(size=1, location=local(center))
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = Vector(size) / scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        edge = obj.modifiers.new('Round', 'BEVEL')
        edge.width = bevel/scale
        edge.segments = 2 if bevel >= 4 else 1
        bpy.ops.object.modifier_apply(modifier=edge.name)


def pane(name, rows, flip=False):
    n = len(rows[0])
    faces = []
    for j in range(len(rows)-1):
        for i in range(n-1):
            a = n*j+i
            face = (a, a+1, a+n+1, a+n)
            faces.append(face[::-1] if flip else face)
    mesh(name, glass, [v for row in rows for v in row], faces)


start(148, 38, 174, 99)
orange = paint('Tangerine', 'FF942E')
cream = paint('Vanilla', 'FFF2C9')
seam = paint('Biscuit', 'CA8E56')
black = paint('Rubber', '131D32', .62)
leather = paint('Leather', '293550', .64)
chrome = paint('Trim', 'D4EDF7', .22, .72)
glass = paint('Glass windshield', '97D9FF', .12, .02, .13)
rear = paint('Smoked glass', '20395A', .16)


shell('Apricot enamel', orange, [
    (-270, 254, 121, 37, 82), (-279, 263, 129, 36, 90),
    (-283, 267, 134, 36, 110), (-283, 267, 134, 34, 157),
    (-282, 274, 134, 42, 191), (-280, 274, 134, 43, 201),
    (-277, 271, 131, 41, 204), (54, 255, 121, 34, 204),
    (54, 255, 121, 34, 166)])
# Turn back the sill instead of capping it across Papi's lap.
shell('Waist moulding', cream, [
    (-280, 273, 134, 41, 200), (-281, 274, 135, 41, 204),
    (-280, 272, 134, 42, 211), (-277, 268, 132, 41, 214),
    (52, 260, 125, 35, 214), (52, 259, 124, 35, 213),
    (52, 259, 124, 35, 200)], capped=False)
shell('Parcel bay', cream, [
    (-279, 60, 134, 29, 208), (-278, 61, 134, 29, 226),
    (-267, 60, 128, 28, 305), (-263, 58, 124, 26, 329)])
shell('Roof lip', seam, [(-265, 194, 128, 30, 323), (-266, 196, 129, 31, 327)])
shell('Crowned roof', cream, [
    (-266, 197, 129, 31, 326), (-266, 197, 129, 31, 331),
    (-259, 189, 126, 35, 340), (-239, 167, 116, 46, 349),
    (-217, 136, 99, 55, 354), (-177, 91, 76, 52, 355)])
shell('Cockpit tub', black, [
    (49, 258, 124, 32, 211), (55, 252, 119, 32, 209),
    (55, 252, 119, 32, 164)], capped=False)
box('Bench cushion', leather, (130, 0, 174), (112, 220, 32), 14)
box('Cabin lining', black, (61, 0, 266), (9, 225, 118), 4)
box('Bench', leather, (78, 0, 237), (25, 211, 72), 10)
for side in [-1, 1]:
    box('Head rest', leather, (75, side*56, 277), (22, 74, 38), 10)
box('Dashboard', black, (248, 0, 205), (21, 210, 20), 6)

# Raked, gently bowed windscreen. The glass is a single skin with outward
# normals. No centre post in front of Papi's face.
def screen(t, h):
    return (271-76*h-16*t*t, t*(112-5*h), 213+112*h)


pane('Panorama', [[screen(i/6, h) for i in range(-6, 7)] for h in (0, .5, 1)])
for h in (0, 1):
    for i in range(-3, 3):
        bar('Screen seal', black, screen(i/3, h), screen((i+1)/3, h), 3, 6)
for s in [-1, 1]:
    a, b = screen(s, 0), screen(s, 1)
    c, d = (245, 124*s, 213), (169, 122*s, 325)
    bar('Pillar', cream, (250, 118*s, 209), (174, 114*s, 330), 9)
    bar('Gasket', black, a, b, 3)
    bar('Window seal', black, c, d, 3)
    box('Jamb', cream, (48, 122*s, 268), (30, 14, 116), 6)
    pane('Quarterlight', [[(63, 128*s, 213), c], [(63, 126*s, 325), d]], s > 0)
    bar('Sill', black, (63, 128*s, 214), c, 3)
    bar('Jamb seal', black, (63, 128*s, 212), (63, 126*s, 326), 3)
    bar('Roof seal', black, (63, 126*s, 323), d, 3)
    bar('Mirror stalk', chrome, (227, 128*s, 198), (236, 151*s, 222), 3)
    bar('Mirror housing', chrome, (231, 153*s, 226), (240, 153*s, 226), 13, 12)
    bar('Mirror inset', rear, (230, 153*s, 226), (231, 153*s, 226), 11, 12)
    box('Latch', black, (78, 135*s, 191), (33, 4, 9), 2)
    box('Door handle', chrome, (78, 139*s, 192), (29, 6, 6), 2)
    bar('Lamp bezel', chrome, (263, 77*s, 167), (270, 77*s, 167), 19, 16)
    bar('Indicator', orange, (261, 96*s, 139), (271, 96*s, 139), 7, 10)
    for i in range(4):
        box('Louvres', seam, (-214, (132-i*.98)*s, 245+i*13), (55, 5, 6), 2)
    bar('Panel seam', seam, (-128, 134*s, 212), (-128, 127*s, 322), 1.7)
    bar('Wiper', black, screen(s*.68, .01), screen(s*.12, .09), 2)
box('Intake', black, (268, 0, 148), (10, 98, 36), 5)
for z in [140, 148, 156]:
    box('Grille', chrome, (273, 0, z), (3, 93, 2))
box('Registration mount', black, (-286, 0, 182), (16, 86, 45), 6)
box('Rear pane seal', black, (-272, 0, 266), (19, 207, 89), 9)
box('Smoked rear pane', rear, (-278, 0, 266), (14, 196, 78), 6)
box('Tailgate handle', chrome, (-284, 0, 216), (10, 53, 8), 3)
save('van')


def canopy(name, colors, contours, exponent):
    """Sweep a single skin with curved windows and enamel roof. Each row
    gives rear X, nose X, half-width, height, optional rise towards rear.
    The narrow dark rings and two pairs of posts are part of the shell.
    """
    frame, roof = paint('Frame', colors[0]), paint('Roof', colors[1])
    seal = paint('Seal', '12203A', .56)
    smoked = paint('Smoked glass', '20395A', .16)
    clear = paint('Glass canopy', '9BDBFF', .12, .02, .13)
    n = 48

    def curve(t):
        return (-1 if t < 0 else 1)*abs(t)**exponent

    def ring(x0, x1, width, h, rise=0):
        points = []
        for i in range(n):
            angle = 2*pi*i/n
            u = (1-curve(cos(angle)))/2
            points.append((x1-(x1-x0)*u, width*curve(sin(angle)), h+rise*u))
        return points

    sections = [ring(*row) for row in contours]
    geo = solid('Canopy', frame, sections)
    for m in [roof, seal, smoked, clear]:
        geo.materials.append(m)
    geo.polygons[1].material_index = 1
    for j in range(len(contours)-1):
        for i in range(n):
            arc = min(i, n-1-i)
            if j in (2, 6):
                slot = 2
            elif 3 <= j < 6:
                # Fine A-pillars outboard of the driver, opaque C-pillars
                # framing the rear window. Frame and glass share vertices.
                slot = 0 if arc in (8, 15, 16, 17, 18) else (3 if arc > 18 else 4)
            elif j >= 8:
                slot = 1
            else:
                slot = 0
            geo.polygons[2+n*j+i].material_index = slot
    # Match the raked sill with a dark upholstered tub. The track camera sees
    # the tops of the bolsters through the glass.
    x0, x1, w, h, rise = contours[2]
    base = ring(x0+5, x1-5, w-4, h, rise)
    # The old bonnet arches up through the cabin. Fit a gently raised liner
    # over its crown so it cannot hide the wheel or show through a window.
    lift = {'prune': 10, 'bob': 13, 'baron': 3}[name]
    pad = ring(x0+31, x1-28, w-15, h+lift, rise)
    solid('Cockpit', seal, [[(x, y, z-30) for x, y, z in base], base, pad])
    box('Seat', seal, (seat[0]-53, 0, seat[2]+26), (24, 173, 68), 11)
    for s in [-1, 1]:
        box('Headrest', seal, (seat[0]-66, s*45, seat[2]+65), (22, 65, 36), 9)
        box('Piping', frame, (seat[0]-56, s*45, seat[2]+69), (3, 43, 4), 1)
        if name == 'baron':
            bar('Mirror mount', frame, (23, s*112, 225), (25, s*89, 205), 6)
        elif name == 'bob':
            bar('Mirror mount', frame, (35, s*109, 245), (40, s*96, 203), 5)
    box('Instrument pod', seal, (seat[0]+101, seat[1], h+lift+4), (30, 66, 31), 10)
    save(name+'_shell')


# Bob's tall, round hatch, retaining the original cream roof button.
start(-49, 24, 196, 102)
canopy('bob', ('295CF5', 'FFF8DB'), [
    (-195, 141, 107, 154, 7), (-207, 151, 117, 178, 14),
    (-207, 151, 117, 190, 18), (-207, 149, 117, 194, 18),
    (-198, 129, 116, 244, 14), (-179, 84, 111, 302, 11),
    (-151, 33, 99, 335, 2), (-149, 29, 98, 339, 2),
    (-140, 21, 94, 346), (-129, 12, 87, 354),
    (-113, -6, 73, 363), (-100, -29, 54, 367)], .68)

# Prune's low wedge keeps a lime roof inset and clears the fixed rear wing.
start(-67, 24, 185, 90)
canopy('prune', ('7632CF', 'B8ED27'), [
    (-178, 107, 101, 140, 55), (-182, 109, 109, 155, 61),
    (-182, 108, 110, 169, 57), (-182, 106, 110, 173, 57),
    (-181, 79, 106, 222, 42), (-179, 30, 102, 289, 22),
    (-166, -13, 94, 334, 5), (-165, -16, 93, 338, 5),
    (-162, -24, 91, 345), (-160, -32, 84, 352),
    (-157, -52, 74, 356), (-151, -66, 64, 357)], .44)

# Baron's compact domed GT. The raised roof clears his golden crown.
start(-64, 24, 196, 94)
canopy('baron', ('FFE43B', 'FFF2CB'), [
    (-170, 114, 100, 147, 32), (-180, 118, 112, 175, 34),
    (-178, 116, 114, 190, 34), (-178, 114, 114, 194, 34),
    (-174, 91, 111, 254, 21), (-160, 55, 107, 306, 12),
    (-139, 14, 96, 338, 4), (-137, 11, 94, 342, 4),
    (-132, 4, 91, 349), (-125, -3, 84, 359),
    (-116, -14, 71, 367), (-103, -26, 54, 372)], .70)

# Rita's open hot rod. Her original dark windscreen occupied the same space
# as the gloves. A shallow chrome-framed flyscreen leaves the roll hoop intact.
start(-108, 0, 202, 116)
glass = paint('Glass flyscreen', '9BDBFF', .12, .02, .13)
red = paint('Scarlet', 'FF4438')
chrome = paint('Chrome', 'D4EDF7', .22, .72)
leather = paint('Leather', '182439', .62)


def hotrod(t, h):
    return (50-29*h-23*t*t, t*(78-3*h), 176+84*h-11*t*t)


pane('Flyscreen', [[hotrod(i/6, h) for i in range(-6, 7)] for h in (0, 1)])
for s in [-1, 1]:
    bar('Stanchion', chrome, hotrod(s, -.1), hotrod(s, 1.03), 5)
    bar('Foot', red, hotrod(s, -.16), hotrod(s, .18), 8)
for h in (0, 1):
    for i in range(-5, 5):
        bar('Beading', chrome if h else leather, hotrod(i/5, h), hotrod((i+1)/5, h), 3, 6)
box('Seat', leather, (-163, 0, 232), (21, 128, 77), 10)
save('rita_shell')
