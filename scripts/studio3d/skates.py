"""Model the Christmas pond skating set in Blender 4.3.

blender -b --factory-startup --threads 2 --python scripts/studio3d/skates.py
Lengths are in centimetres while modelling, metres in the scene. Front is -Y.
"""
from math import copysign, cos, pi, radians, sin, tau
import os
import runpy
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


kit = runpy.run_path(str(Path(__file__).with_name("outdoor_mesh.py")))
OUT = Path(os.environ.get("TM_STUDIO_BUILD", "/tmp/tm3d")) / "skates"
bpy.ops.wm.read_factory_settings(use_empty=True)
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def paint(name, rgb, rough=.78, metal=0):
    def linear(channel):
        c = channel / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    m = bpy.data.materials.new(name)
    m.diffuse_color = [linear((rgb >> i) & 255) for i in (16, 8, 0)] + [1]
    m.roughness, m.metallic = rough, metal
    return m


leather = paint("Porcelain leather", 0xFFF9E9, .39)
ice = paint("Ice blue patent", 0xA7E4F9, .33)
marine = paint("Petrol blue", 0x0C5482, .38)
lining = paint("Felt lining", 0x324764)
inside = paint("Inside", 0x171C38)
honey = paint("Honey welt", 0xCC7337)
suede = paint("Chestnut sole", 0x64312A)
blade = paint("Silver", 0xC2E8FF, .23, .6)
edge = paint("Honed steel", 0xFCFCFF, .19, .5)
steel = paint("Steel", 0x497499, .25, .6)
brass = paint("Brass", 0xFFAB21, .22, .45)
red = paint("Cherry cord", 0xE72444)
ruby = paint("Cranberry", 0xBB0E39)
melon = paint("Poppy", 0xFF4246)
snow = paint("Vanilla shearling", 0xFFF3CF)
cream = paint("Cream piping", 0xFBD891)
knit = paint("Teal wool", 0x0CA6AD)
teal = paint("Ocean wool", 0x046B88)
mint = paint("Peppermint", 0x63E8CF)
blush = paint("Rose felt", 0xFF8592)
vanilla = paint("Vanilla plush", 0xFFF1D5)
caramel = paint("Caramel plush", 0xDF8648)


def oval(center, u, v, n, power=1):
    def shape(s):
        return copysign(abs(s)**power, s)
    return [center + u*shape(cos(i*tau/n)) + v*shape(sin(i*tau/n)) for i in range(n)]


class Piece:
    def __init__(self, name, center=(0, 0, 0), angle=0):
        self.name = name
        self.center = Vector(center)
        self.rotation = Matrix.Rotation(radians(angle), 3, Z)
        self.vertices, self.faces, self.finish = [], [], []
        self.patterns = {}

    def loft(self, rings, color, smooth=True, loop=False, paint=(), caps=(True, True)):
        """Sweep oriented sections, optionally painting each span separately."""
        def emit(indices, i, j, soft):
            self.faces.append(tuple(dict.fromkeys(indices)))
            self.finish.append((color(i, j) if callable(color) else color, soft))

        if paint:
            # This builder adds a flat polygon before open-ended sweeps.
            cap = int(caps[0] and not loop and len(rings[0]) > 1)
            kit['paint_spans'](self.patterns, len(self.faces)+cap, rings, paint)
        last = []
        for i, ring in enumerate(rings):
            first = len(self.vertices)
            self.vertices.extend((self.center + self.rotation @ p)*.01 for p in ring)
            current = list(range(first, first + len(ring)))
            if last:
                for j in range(max(len(current), len(last))):
                    emit((last[j % len(last)], last[(j+1) % len(last)],
                          current[(j+1) % len(current)], current[j % len(current)]), i-1, j, smooth)
            elif loop:
                initial = current
            elif caps[0] and len(current) > 1:
                emit(current[::-1], 0, 0, False)
            last = current
        if loop:
            for j in range(len(last)):
                k = (j+1) % len(last)
                emit((last[j], last[k], initial[k], initial[j]), i, j, smooth)
        elif caps[1] and len(last) > 1:
            emit(last, i-1, 0, False)

    def rope(self, points, radius, color, sides=6):
        """Carry a section along the curve without twisting at bends."""
        points = [Vector(p) for p in points]
        u = Z if abs((points[1]-points[0]).normalized().z) < .8 else X
        rings = []
        for i, p in enumerate(points):
            d = (points[min(i+1, len(points)-1)] - points[max(i-1, 0)]).normalized()
            v = d.cross(u).normalized()
            u = v.cross(d)
            rings.append(oval(p, u*radius, v*radius, sides))
        self.loft(rings, color)

    def close(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        materials = {}
        for face, (m, smooth) in zip(mesh.polygons, self.finish):
            if m not in materials:
                materials[m] = len(materials)
                mesh.materials.append(m)
            face.material_index = materials[m]
            face.use_smooth = smooth
        mesh.update()
        assert not mesh.validate(), self.name
        if self.patterns:
            kit['set_pattern_uv'](mesh, self.patterns)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return len(mesh.loop_triangles)


def runner(part):
    # The silver rail curves up at the toe and ends in a saw-tooth pick.
    path = [(-13, .52), (-10, .16), (-6, 0), (6.2, 0), (8.5, .15), (10.4, .52),
            (11.4, .96), (12, 1.41), (12.6, 1.37), (12.49, 1.85), (13.05, 1.87),
            (12.9, 2.37), (13.43, 2.4), (13.25, 2.84), (13.22, 3.21),
            (12.1, 3.01), (10.6, 2.15), (8.2, 1.62), (6, 1.47),
            (-9.8, 1.47), (-13, 1.83)]
    part.loft([[Vector((x, y, z)) for x, z in path] for y in (.39, -.39)],
              lambda i, j: blade if not j else edge if j < 15 else steel, False)
    for x, w in [(-7.3, 2.6), (3.4, 1.85), (9.1, 1.8)]:
        part.loft([oval(Vector((x, 0, z)), X*w*r, Y*b, 8, .55)
                   for z, r, b in [(1.08, 1.16, .43), (1.72, .9, .54), (2.12, .68, .57),
                                   (3.82, .67, .69), (4.53, 1, 1.4), (4.88, 1.07, 1.9)]],
                  lambda i, j: steel if i == 0 else blade)
    for x, r in [(-7.2, 3.65), (6.1, 6.26)]:
        part.loft([oval(Vector((x, 0, z)), X*r*k, Y*3.4*k, 12, .65)
                   for z, k in [(4.42, .84), (4.68, 1), (5.24, 1)]], steel)
    for x, r, w in [(-7.2, 3.9, 3.8), (6.1, 6.5, 4.56)]:
        part.loft([oval(Vector((x, 0, z)), X*r*k, Y*w*k, 16, .68)
                   for z, k in [(5, .91), (5.2, .99), (6, 1)]], suede)


# Front, back, half width, height. Follow the instep up to a hollow ankle.
BOOT = [(13, -11.2, 4.96, 5.85), (13.4, -11.55, 5.22, 6.22),
        (13.4, -11.55, 5.22, 6.79), (13.02, -11.26, 4.96, 7.18),
        (13.2, -11.4, 5, 7.48), (13.4, -11.48, 5.18, 8.82),
        (13.1, -11.4, 5.22, 10.02), (12.46, -11.35, 5.16, 10.92),
        (11.3, -11.28, 5.1, 11.68), (8.91, -11.21, 5.08, 12.29),
        (6.14, -11.18, 5, 13.10), (4.21, -11.23, 4.87, 14.6),
        (2.92, -11.28, 4.78, 16.38), (2.33, -11.25, 4.8, 18.42),
        (2.04, -11.24, 4.97, 20.46), (2.18, -11.37, 5.18, 22.56),
        (2.35, -11.5, 5.3, 23.55), (1.81, -10.78, 4.69, 24.44),
        (1.18, -10.3, 4.23, 24.27), (.69, -9.93, 3.95, 22.9),
        (.57, -9.83, 3.77, 21.3)]


def upper(row, angle):
    front, back, width, height = BOOT[row]
    c, s = cos(angle), sin(angle)
    return Vector(((front + back)/2 + (front-back)*copysign(abs(c)**.8, c)/2,
                   width*copysign(abs(s)**.8, s)*(1 + .058*c), height))


def leatherwork(part):
    def hue(i, j):
        if i < 4:
            return [suede, honey, cream, marine][i]
        if i >= 16:
            return [snow, snow, cream, lining, inside][i-16]
        if i >= 8 and min(j, 23-j) < 2:
            return marine
        if 5 <= i <= 7 and 6 <= j < 18:
            return marine if i == 5 else ice
        if i == 4 or i == 15:
            return marine
        return leather

    part.loft([[upper(i, j*tau/24) for j in range(24)] for i in range(len(BOOT))], hue,
              paint=[(5,15,1)])
    # Three inset stars sit on the toe below the first crossing of the
    # laces. Follow the actual boot facets rather than a tangent plane.
    def toe(column, row):
        j, i = int(column+24), int(row)
        def sample(k):
            a, b = upper(k,j*tau/24), upper(k,(j+1)*tau/24)
            return a.lerp(b,column+24-j)
        return sample(i).lerp(sample(i+1),row-i)

    for offset, size in [(-1.39,.43),(0,.98),(1.39,.43)]:
        def sparkle(k, scale, depth):
            a = k*pi/4
            r = size*scale*(.34 if k%2 else 1)
            return toe(offset+.65*r*cos(a),6.13+1.07*r*sin(a))+X*depth
        part.loft([[sparkle(k,r,h) for k in range(8)]
                   for r,h in [(1,-.12),(1,.09),(.76,.14)]]+[[toe(offset,6.13)+X*.22]],
                  lambda i,j: marine if i<2 else brass, False)

    # The first and last rings disappear inside the leather. Leave
    # buried faces out to spend the triangles on the felt appliqués.
    part.loft([[Vector((-4.55 + r*cos(t), .81*r*sin(t), z + .12*cos(16*t)))
                for t in (tau*k/64 for k in range(64))]
               for z, r in [(21.83, 6.35), (22.36, 7.11), (23.48, 7.28),
                             (24.47, 6.67), (24.70, 5.92), (24.22, 5.32),
                             (23.18, 5.15)]], snow, caps=(False, False), paint=[(0,6,4)])
    for s in (-1, 1):
        # Star badge on each side so the pair reads from either bank.
        mid = Vector((-6, s*4.49, 16.78))
        u, v, n = X, Z*(-s), Y*s
        part.loft([oval(mid+n*h, u*r, v*r, 16) for h, r in
                   [(-.22, 3.12), (.55, 3.12), (.8, 2.84), (.84, 2.52), (.76, 2.42)]],
                  lambda i, j: red if i == 3 else brass, caps=(False, True))
        star = [(-u*sin(k*pi/5) + v*cos(k*pi/5))*((2.26 if k % 2 == 0 else 1.05)*-s)
                for k in range(10)]
        part.loft([[mid+n*h+p*r for p in star] for h, r in [(.74, 1), (.96, .91)]] +
                  [[mid+n*1.1]], snow, False, caps=(False, False))
        # Little enamel faces on the stars, visible from either bank.
        for sign in (-1, 1):
            eye = mid + n*1.04 + u*(sign*.46) + Z*.19
            part.loft([oval(eye, u*.16, v*.23, 8), [eye+n*.1]], inside, False,
                      caps=(False, False))
            cheek = mid + n*1.02 + u*(sign*.7) - Z*.21
            part.loft([oval(cheek, u*.18, v*.1, 6), [cheek+n*.06]], blush, False,
                      caps=(False, False))
        part.rope([mid+n*1.096+u*t+Z*z for t, z in [(-.23,-.12), (0,-.28), (.23,-.12)]],
                  .065, inside, 4)

    part.rope([(-10.68, 0, 20.92), (-12.44, 0, 22.14), (-12.58, 0, 24.7),
               (-12.11, 0, 25.57), (-11.26, 0, 25.6), (-10.43, 0, 24.06)], .43, ruby)


def laces(part):
    # Tie the two rows through the metal rings. The crossed cords track
    # the curved upper including the steep transition over the ankle.
    def at(i, f):
        t = f*.578
        n = (upper(i, t+.02)-upper(i, t-.02)).cross(upper(i+1, t)-upper(i-1, t)).normalized()
        return upper(i, t), n

    for side in (-1, 1):
        for i in range(9, 16):
            p, n = at(i, side)
            u = n.cross(Y).normalized()
            v = n.cross(u)
            # The foot of each eyelet is sunk into the leather. A single
            # bevel and recessed centre keep the gold rim at racing distance.
            part.loft([oval(p+n*h, u*r, v*r, 7) for h, r in
                       [(-.17, .67), (.28, .63), (.31, .36), (.1, .32)]],
                      lambda j, k: brass if j < 2 else inside, caps=(False, True))
            if i == 15:
                continue
            points = []
            for j in range(7):
                t = j/6
                f = side*(1-2*t)
                start, n0 = at(i, f)
                end, n1 = at(i+1, f)
                lift = .27 + (.60 if side == 1 else .13)*sin(pi*t)
                points.append(start.lerp(end, t) + n0.lerp(n1, t)*lift)
            part.rope(points, .254, melon if side == 1 else red, 5)
        part.rope([(1.28, side*3.25, 22.36), (2.37, side*2.15, 22.53),
                   (3.18, 0, 22.77), (3.35, side*2.18, 23.9),
                   (3.4, side*4.23, 24.52), (3.22, side*5, 24.2),
                   (3.29, side*5.22, 23.36), (3.49, side*4.52, 22.66),
                   (3.58, side*2, 22.19), (3.62, 0, 22.44)], .32, red)
        tip = Vector((3.45, side*5.25, 18.45 + .62*side))
        last = Vector((3.91, side*5, 20.03))
        part.rope([(3.71, 0, 22.45), (4.02, side*2.17, 22.21),
                   (4.1, side*3.72, 21.74), last, tip], .27, red)
        part.rope([last.lerp(tip, .66), tip.lerp(last, -.2)], .31, brass)
    part.rope([(3.4, -.6, 22.51), (3.4, .6, 22.51)], .8, melon, 9)


def bunny(part, sleepy):
    """A plush tucked inside the rolled cuff, with its paws resting over it."""
    fur = caramel if sleepy else vanilla
    wool, trim = (knit, mint) if sleepy else (ruby, melon)
    ankle = Vector((-4.55, 0, 0))
    center = ankle + Z*(29.8 if sleepy else 30.5)
    turn = Matrix.Rotation(radians(-13 if sleepy else 6), 3, X) @ Matrix.Rotation(
        radians(4 if sleepy else -9), 3, Y)

    def face(x, y, z):
        return center + turn @ Vector((x, y, z))

    def bead(p, u, v, w, color, n=8):
        part.loft([[p-w], oval(p-w*.65, u*.76, v*.76, n), oval(p, u, v, n),
                   oval(p+w*.65, u*.76, v*.76, n), [p+w]], color)

    # The lower end stays inside the boot. The folded scarf widens only
    # above the shearling, continuing the colours of the knitted accessories.
    part.loft([oval(ankle+Z*h, X*a, Y*b, 12) for h, a, b in
               [(21.25,3.4,3.1), (25.1,4.1,3.65), (26.8,3.8,3.4), (28,3.1,2.8)]], fur)
    part.loft([oval(ankle+Z*h, X*r, Y*(r*.92), 14) for h, r in
               [(25.3,3.8), (25.6,4.47), (26,4.58), (26.3,4.56), (27.45,4.2)]],
              lambda i, j: trim if i == 2 else wool)
    # A miniature version of the star stamped into the leather toe.
    star = ankle+Vector((4.48,0,26.57))
    rays = [(Y*cos(k*pi/4)+(Z-X*.26)*sin(k*pi/4))*(.32 if k%2 else .94)
            for k in range(8)]
    part.loft([[star+p for p in rays], [star+X*.24]], snow, False)
    a, b, c = (turn @ axis for axis in (X,Y,Z))
    part.loft([[face(0,0,-3.82)]]+
              [oval(face(0,0,z), a*d, b*w, 18) for z, d, w in
               [(-3.35,2.2,2.7), (-2.35,3.53,4.29), (-.9,4.12,4.95),
                (.6,4,4.79), (2.19,3.38,4.06), (3.39,2.09,2.61)]]+
              [[face(0,0,3.92)]], fur)
    for side in (-1, 1):
        # Shift the top rings outwards to bend one ear. Pink panels are
        # part of the shell so they cannot float above the ear at grazing angles.
        bend = 2.45 if sleepy and side == 1 else .6
        rings = []
        for t, r in [(0,1.03), (.19,1.41), (.6,1.57), (.86,1.2), (.99,.61)]:
            along = (b*(7.1-bend)-c*(side*(1+2*bend*t))).normalized()
            p = face(-.6+.65*t*t,side*(1.72+t+bend*t*t),2.6+t*(7.1-bend))
            rings.append(oval(p,a*(r*.64),along*r,10))
        rings.append([p+a.cross(along)*.19])
        part.loft(rings,lambda i,j: blush if 1 <= i <= 2 and j in (0,9) else fur)

        # Stitched eyelids on the sleeping toy, shiny buttons on its neighbour.
        y = side*2.04
        if sleepy:
            part.rope([face(3.76-side*t*.44, y+t, .19+.73*t*t)
                       for t in (-.72,-.36,0,.36,.72)], .17, inside, 4)
        else:
            eye = face(3.64,y,.46)
            bead(eye,b*.57,c*.73,a*.46,inside,10)
            bead(eye+a*.4-b*.13+c*.23,b*.19,c*.19,a*.14,leather,5)
        bead(face(3.26,side*2.99,-.87),b*.78-a*(side*.49),c*.41,a*.23,blush)
        bead(face(3.93,side*.67,-1.13),b*1.03,c*.88,a*.54,leather)
        part.rope([face(4.46,0,-1.07),face(4.5,.38*side,-1.37),
                   face(4.45,.8*side,-1.18)],.095,suede,4)

        if not sleepy and side == -1:
            # Raised paw and pink pad, turned out towards the course.
            arm = [oval(ankle+Vector(p), X*r, Y*r, 10) for p,r in
                   [((1,-2.2,25.6),1.25), ((1.9,-4.7,26.4),1.52),
                    ((2.1,-6,28.39),1.59), ((2.1,-6.23,29.6),1.16)]]
            part.loft(arm+[[ankle+Vector((2.1,-6.23,30.04))]],fur)
            pad = ankle+Vector((3.66,-6.08,28.43))
            bead(pad,Y*.67,Z*.61,X*.25,blush)
            for i in (-1,0,1):
                bead(pad+Vector((-.25,i*.57,1.05-.18*abs(i))),
                     Y*.21,Z*.26,X*.19,blush,4)
        else:
            bead(ankle+Vector((4.63,side*2.85,25.49)),X*2.32,Y*1.39,Z*1.52,fur,10)
    bead(face(4.47,0,-.61),b*.58,c*.39,a*.37,suede,10)
    part.rope([face(4.54,0,-.81),face(4.46,0,-1.1)],.095,suede,4)


def skate(name, x, y, angle, sleepy):
    part = Piece(name, (x, y, 0), angle)
    runner(part)
    leatherwork(part)
    laces(part)
    bunny(part, sleepy)
    return part.close()


def scarf():
    part = Piece("Folded scarf", (16, 0, 0), -6)
    # A single padded strip bends over itself at the back. Alternating
    # thicknesses let the lifted end settle into the fold.
    stations = [(-12, .91, 0), (-10.9, .92, 0), (-10, .93, 0), (-9.3, .94, 0),
                (-8, .97, 0), (-6.6, .99, 0), (-4, 1, 0), (3, .98, 0),
                (8, .92, 0), (12, .96, 0), (14, 1.24, 23), (14.84, 1.94, 60),
                (15, 2.67, 94), (14.62, 3.38, 133), (13.73, 3.85, 165),
                (12.09, 3.97, 180), (9.03, 3.67, 180), (8, 3.37, 180),
                (7, 3.18, 180), (6.34, 3.12, 180), (5, 3.01, 180),
                (1, 2.93, 180), (-2.4, 2.9, 180), (-5.06, 2.71, 180),
                (-6, 2.6, 180), (-7.23, 2.28, 180), (-8.06, 2, 180)]
    trim = [teal, mint, snow, teal, mint, knit]
    bands = trim + [knit]*9 + trim + [knit, teal, mint, snow, teal]
    rings = []
    for i, (y, z, angle) in enumerate(stations):
        a = radians(angle)
        d = Y*sin(a) - Z*cos(a)
        x = -.1*y if i < 10 else -1.2 + max(0, 13-y)*.205
        rings.append(oval(Vector((x, y, z)), X*7.52, d*.91, 18, .4))
    part.loft(rings, lambda i, j: bands[i], paint=[(5,15,1),(20,22,1)])
    for h, dx, dy in [(.72, 1.2, -11.85), (1.97, 3.07, -7.78)]:
        for i in range(-6, 7):
            x = dx+i*1.1
            part.rope([(x, dy, h), (x+.11*sin(i), dy-1.11, h*.86),
                       (x-.52, dy-2.49, .63), (x-.84+.23*sin(i*7), dy-3.68+.72*cos(i*27), .45)],
                      .39, snow if i % 2 else mint, 5)
    return part.close()


def mitten(name, x, y, angle, side):
    part = Piece(name, (x, y, 0), angle)
    # The cuff is raised over the scarf, the fingertips slope to the ground.
    profile = [(-8.57, 2.35, 1.8, 1.15), (-7.95, 2.56, 3.31, 1.48),
               (-6.72, 2.91, 4.12, 1.82), (-4.86, 3.8, 4.43, 2.05),
               (-2.87, 4.65, 4.52, 2.33), (-.68, 5.1, 4.47, 2.38),
               (1.4, 5.28, 4.15, 2.25), (2.18, 5.33, 3.97, 2.12),
               (2.63, 5.33, 3.88, 2.04), (3.19, 5.34, 3.75, 1.97),
               (4.39, 5.32, 3.68, 1.9), (6.49, 5.2, 3.8, 1.9)]
    part.loft([[Vector((0, -8.81, 2.33))]] +
              [oval(Vector((0, dy, z)), X*w, -Z*h, 16, .86) for dy, z, w, h in profile],
              lambda i, j: [ruby, red, red, red, red, red, red, red, cream, red, ruby, ruby][i],
              paint=[(1,8,2)])
    # Rounded thumb, angled away from the fingers.
    part.loft([oval(Vector((side*dx, dy, z)), X*r, -Z*r, 10)
               for dx, dy, z, r in [(6.12, -3.49, 4.43, .71), (6.16, -2.94, 4.6, 1.27),
                                     (5.8, -1.41, 4.73, 1.67), (5, -.11, 4.84, 1.89),
                                     (3.76, 1.1, 5.1, 1.66), (2.53, 2.17, 5.22, .88)]], red)
    # Ribbing across the turned-up cuff.
    part.loft([[Vector((r*cos(t)*w, dy, 5.22 - r*sin(t)*h))
                for t in (tau*k/48 for k in range(48)) for r in [1+.037*cos(16*t)]]
               for dy, w, h in [(3.88, 3.57, 1.79), (4.05, 4.21, 2.12),
                                 (4.62, 4.54, 2.48), (6.77, 4.54, 2.43),
                                 (7.21, 4.1, 2.14), (7.23, 3.24, 1.64),
                                 (6.42, 3.14, 1.5)]], lambda i, j: cream if i == 5 else snow,
              paint=[(0,5,3)], caps=(False, False))
    # Two felt snowmen, awake and asleep like the rabbits in the boots.
    # Fit every layer to the knitted shell, including the sloping fingertips.
    def stitch(x, y, lift):
        for a, b in zip(profile, profile[1:]):
            if a[0] <= y <= b[0]:
                t = (y-a[0])/(b[0]-a[0])
                z, w, h = [lo*(1-t) + hi*t for lo, hi in zip(a[1:], b[1:])]
                top = z + h*(1 - abs(x/w)**(2/.86))**(.86/2)
                return Vector((x, y, top+lift))
        raise ValueError("Stitch outside the mitten")

    def felt(x, y, rx, ry, levels, color, count=12, power=1, tilt=0):
        shape = oval(Vector((0, 0, 0)), X*rx, Y*ry, count, power)
        rings = [[stitch(x+p.x*r, y+(p.y+p.x*tilt)*r, h) for p in shape]
                 if r else [stitch(x, y, h)] for r, h in levels]
        part.loft(rings, color, caps=(False, False))

    # A dark stitched outline, ivory felt and two turned-up, striped hats.
    felt(0, -2.64, 2.25, 1.95, [(1, -.06), (1, .11), (.92, .2), (.62, .3), (0, .39)],
         lambda i, j: teal if i < 2 else snow, 20)
    tilt = side*.105
    wool, stripe = (knit, mint) if side < 0 else (marine, ice)
    felt(side*.14, -.48, 1.89, 1.28, [(1, -.05), (1, .18), (.78, .29), (0, .4)],
         wool, 14, .8, tilt)
    felt(0, -1.38, 2.29, .46, [(1, .02), (1, .39), (.77, .48), (0, .56)],
         lambda i, j: teal if i == 0 else stripe, 16, .44, tilt)
    felt(side*.6, .88, .68, .67, [(1, 0), (1, .23), (.72, .54), (0, .67)], snow, 12)
    # One end of each scarf trails towards the thumb. The contrasting
    # bands share the same vertices as the wool even along the fold.
    tail = []
    for d, y, w in [(1.2, -4.16, .29), (1.56, -4.65, .38), (1.96, -4.98, .4),
                    (2.25, -5.07, .41), (2.48, -5.1, .43), (2.82, -5.09, .46)]:
        rim = oval(Vector((0, 0, 0)), Y*(side*w), Z*.19, 8, .64)
        tail.append([stitch(side*d+p.y*(2.8-d)*.42, y+p.y, .16+p.z) for p in rim])
    part.loft(tail, lambda i, j: stripe if i in (1, 3) else wool, caps=(False, True))
    felt(0, -4.25, 1.82, .37, [(1, .01), (1, .36), (.82, .4), (0, .46)],
         lambda i, j: wool if i == 0 else stripe, 12, .58, -tilt)

    for sign in (-1, 1):
        felt(sign*1.45, -3.09, .42, .26, [(1, .27), (.82, .37), (0, .41)], blush, 8)
        x = sign*.96
        if side < 0:
            felt(x, -2.49, .26, .34, [(1, .24), (.92, .46), (0, .54)], inside, 10)
            felt(x-.065, -2.39, .087, .094, [(1, .53), (0, .56)], snow, 6)
        else:
            part.rope([stitch(x+t, y, .39) for t, y in
                       [(-.36,-2.43), (-.17,-2.62), (.12,-2.65), (.34,-2.45)]], .09, inside, 5)
        # A pair of four-point snow crystals at the sides of the hat.
        star = []
        for k in range(8):
            t, r = k*pi/4, .16 if k%2 else .56
            star.append(stitch(sign*2.99+cos(t)*r, -.88+sin(t)*r*1.35, .01))
        part.loft([star, [stitch(sign*2.99, -.88, .27)]], snow, False, caps=(False, False))

    # Carrot tips turn towards each other.
    part.loft([oval(stitch(0, -2.92, .31), X*.33, Y*.29, 9),
               oval(stitch(0, -2.92, .59), X*.34, Y*.31, 9),
               [stitch(-side*.65, -3.03, .86)]],
              lambda i, j: honey if i == 0 else brass, caps=(False, False))
    part.rope([stitch(t, y, .38) for t, y in
               [(-.54,-3.39), (-.29,-3.6), (.07,-3.66), (.37,-3.55), (.52,-3.4)]],
              .074, inside, 5)
    return part.close()


def build():
    counts = [skate("Front skate", -12.4, -7.24, -23, sleepy=False),
              skate("Rear skate", -7.4, 7.56, -34, sleepy=True),
              scarf(), mitten("Left mitten", 10.69, -1.32, -12, -1),
              mitten("Right mitten", 21.34, .54, 15, 1)]
    points = [p.co for ob in bpy.context.scene.objects for p in ob.data.vertices]
    print(counts, sum(counts), "triangles", [(min(p[i] for p in points), max(p[i] for p in points))
                                            for i in range(3)])
    assert 14_000 <= sum(counts) <= 18_000
    assert min(p.z for p in points) == 0
    OUT.mkdir(exist_ok=True, parents=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"skates.blend"), compress=True)


if __name__ == "__main__":
    build()
