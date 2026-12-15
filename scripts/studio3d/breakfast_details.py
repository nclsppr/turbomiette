"""Small finishing touches for the breakfast props, in their original frames.

blender -b --factory-startup --threads 2 --python scripts/studio3d/breakfast_details.py
The baked set shares the course origin. No plate, cup or other prop is replaced.
"""
import json
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from teatime import biscuit, heart, blush, mint as glaze, sugar_smile
from creamery import wrapper
from outdoor_mesh import Set, X, Y, Z, ring, angles, soft_rectangle

catalog = json.loads(Path(__file__).with_name("placements.json").read_text())["breakfast"]
foam, crema = 0xFFF4D8, 0xEFB367
lemon, rind, zest = (0xFFD52E, .33, 0), 0xFFF7B0, (0xFFAA0F, .34, 0)
pine, leaf, mint = 0x047674, 0xA3C832, 0x52C49E
milk, sugar, caramel = 0xFFFCEC, 0xDFE8ED, 0xD48835
satin, denim, stitch = 0x91B7F6, 0x315BC2, 0xFFF5DC
berry, syrup, silk = (0xCB103C, .32, 0), (0xF72944, .31, 0), 0xFA354C
yellow, sun, butter = 0xFFE880, 0xE7AC3B, 0xFFF4B1
chrome, brass = (0xB9DEF3, .21, .71), (0xE6AD41, .26, .56)


class Table(Set):
    def place(self, prop):
        # Local inputs are thousandths of the corresponding WorldArt model.
        # HouseholdScale uses 800 core units per metre. WorldArt lifts every
        # obstacle by .005 world units, or .625 mm.
        mm = 1000/800
        width = prop["width"]/800
        depth = prop["depth"]/800
        height = width*(.3 if prop["kind"] == "spoon" else 1)
        self.origin = Vector((prop["x"]*mm, prop["y"]*mm, prop["z"]*mm+.625))
        self.transform = Matrix.Rotation(prop["rotation"], 3, Z) @ Matrix.Diagonal((width, depth, height))

    def tile(self, mat, vertices):
        super().tile(mat, [self.origin+self.transform @ p for p in vertices])

    def loft(self, mat, sections, closed=False, paint=()):
        super().loft(mat, [[self.origin+self.transform @ Vector(p) for p in row]
                           for row in sections], closed, paint)


table = Table("breakfast-details")


def radial(t):
    return X*cos(t)+Y*sin(t)


def petal(mat, origin, tip, breadth, normal, thickness, curl=0):
    """Tapered brush strokes, also used to stitch the leaves on the napkin."""
    across = normal.cross(tip-origin).normalized()
    surface = table.canopy if mat == foam else table.loft
    profile = [(.13, .36), (.31, .72), (.49, .96), (.61, 1), (.79, .84), (.91, .53)]
    # Narrow varnished leaves on the label need fewer cross sections.
    if isinstance(mat, tuple):
        profile = [(.21, .54), (.5, .97), (.7, .95), (.88, .61)]
    surface(mat, [[origin]] + [
        ring(origin.lerp(tip, t)+across*curl*q, across*breadth*q, normal*thickness*q, 6)
        for t, q in profile]+[[tip]])


# Local liquid height follows LiquidSurfaces.drink(). Its raised meniscus
# affects only the outer bubbles. The cup body sits off-centre by 70.
drink = Vector((-70, 0, 585+.45*4))


def bubbles(seed, count):
    rng = Random(seed)
    for i in range(count):
        a = i*2.39
        f = rng.uniform(.82, .94)
        p = drink + radial(a)*(302*f) + Z*(.45*15*f**14)
        r = rng.uniform(4.5, 12.5)
        table.bead(foam if i%3 else crema, p, (r, r, r*.45), 6, 3)


def coffee():
    # A poured rosetta. Each wing sweeps back around a stem of milk.
    for side in (-1, 1):
        for i, size in enumerate([188, 180, 145, 98]):
            start = drink+Vector((side*3, -187+i*62, 1))
            end = start+Vector((side*size, 185-i*22, 0))
            petal(foam, start, end, 24-i*1.52, Z, 5, -side*(52-9*i))
    table.cord(foam, [drink+Vector((0, y, 2)) for y in (-206, -135, -24, 108)], 7, 6)
    # A heart at the top finishes the stem.
    p = drink+Y*123
    heart = [p+Vector((-83*sin(a)**3, 64*cos(a)-22*cos(2*a)-9*cos(3*a)-3*cos(4*a), 0))
             for a in angles(24)]
    table.canopy(foam, [[p-Z*3], [q-Z for q in heart], [q+Z*5 for q in heart], [p+Z*7]])
    bubbles(53, 17)


def tea():
    # Lemon wheel with pith, separate citrus segments and a few vesicles.
    p = drink + Vector((54, 22, 0))
    table.lathe(zest, p, [(0, -6), (161, -5), (165, 12), (159, 21), (0, 21)], 32)
    table.lathe(rind, p, [(0, 17), (156, 17), (154, 23), (0, 24)], 32)
    for i in range(8):
        a = i*tau/8+.15
        outline = [(19, -.19), (119, -.365), (134, -.31), (137, 0), (133, .32),
                   (121, .36), (20, .17)]
        center = p+radial(a)*80
        table.canopy(lemon, [[center+Z*21]]+
                   [[p+radial(a+t)*r+Z*h for r, t in outline] for h in (22, 28)]+[[center+Z*33]])
        table.bead(rind, p+radial(a+.12)*103+Z*30, (6, 4, 3), 5, 3)
    bubbles(23, 12)

    # String follows the rolled lip. A chamfered tea tag hangs clear of
    # the blue band on the front, anchored through a brass eyelet.
    table.cord(milk, [(-182, -193, 583), (-175, -274, 629), (-168, -302, 646),
                      (-162, -328, 650), (-156, -354, 636), (-147, -361, 597),
                      (-129, -372, 517), (-125, -381, 428), (-125, -373, 419)], 5, 6, X)
    u = X*cos(.13)-Z*sin(.13)
    v = Z*cos(.13)+X*sin(.13)
    n = -Y
    p = Vector((-136, -362, 332))
    shape = [(-97, -133), (97, -133), (97, 81), (48, 133), (-48, 133), (-97, 81)]
    for color, scale, h in [(crema, 1, 8), (pine, .915, 13)]:
        surface = table.canopy if color == pine else table.loft
        surface(color, [[p]]+[[p+(u*x+v*z)*scale+n*d for x, z in shape]
                                 for d in (h-6, h)]+[[p+n*h]])
    table.lathe(brass, p+v*88+n*13, [(8, 0), (17, 0), (16, 5), (9, 6)], 12, n, True)
    petal(leaf, p-v*45-u*29+n*14, p+v*48+u*58+n*14, 33, n, 4, 17)
    petal(mint, p-v*44-u*30+n*14, p+v*24-u*54+n*14, 19, n, 4)
    table.cord(milk, [p-v*80-u*42+n*15, p-v*35-u*22+n*17, p+v*23+u*31+n*18], 4, 5, n)


def butter_curl():
    wrapper(table)
    # A ribbon lifted off the end of the block curls back on itself. The
    # other knife marks remain visible on the original pat of butter.
    profile = [(-341, 283), (-268, 288), (-206, 300)]
    for i in range(36):
        t = i/35
        a = -1.13 + t*8.46
        r = 106-87*t
        profile.append((-190+r*cos(a), 393+r*sin(a)))
    sections = []
    for i, (x, z) in enumerate(profile):
        a = profile[max(i-1, 0)]
        b = profile[min(i+1, len(profile)-1)]
        up = Vector((a[1]-b[1], 0, b[0]-a[0])).normalized()
        c = Vector((x, -41+19*sin(.27*i), z))
        sections.append([c+Y*w+up*h for w, h in soft_rectangle(168, 12, 9.5, 1)])
    table.canopy(yellow, [[Vector((-342, -41, 282))]]+sections+[[sum(sections[-1], Vector())/8]])
    for offset in (-.72, -.32, .16, .64):
        table.cord(butter, [(x, -41+offset*168+19*sin(.27*i), z+10)
                            for i, (x, z) in enumerate(profile[:6])], 5, 5)
    for x in (-324, -282, -225):
        table.cord(sun, [(x, 167, 283), (x+7, 220, 283), (x+11, 268, 281)], 5, 5)


def spoon():
    # A little jam from the tartine remains in the bowl. Follow the
    # ellipsoidal insert so the lip of the spoon stays visible.
    p = Vector((-312, 0, 84))
    table.loft(berry, [[p-Z*8]]+
               [[p+Vector((93*cos(a), 211*sin(a), 0))*k*(1+.07*sin(5*a))+Z*z
                 for a in angles(22)] for k, z in [(1, -3), (1, 3), (.84, 9)]] + [[p+Z*14]])
    table.bead(syrup, (-227, 86, 85), (28, 54, 8), 8, 4)
    table.bead(milk, (-333, -133, 94), (15, 17, 3), 6, 3)
    for i in range(5):
        table.bead(yellow, (-316+52*cos(i*2.54), 103*sin(i*2.54), 96), (4.8, 12, 3), 5, 3)
    # Fine enamel inlay and a gilded lozenge on the handle.
    for side in (-1, 1):
        table.cord(chrome, [(-95, side*60, 68), (91, side*62, 68),
                            (352, side*62, 68), (401, side*85, 67)], (3.4, 10), 6)
    table.bead(brass, (401, 0, 69), (50, 93, 5), 14, 4)
    table.bead(denim, (401, 0, 72), (36, 67, 6), 12, 4)
    table.bead(milk, (412, -17, 77), (7, 16, 2), 6, 3)


def crystals(seed, second):
    rng = Random(seed)
    for i in range(34):
        r = rng.uniform(14, 42)
        if i < 21:
            center = Vector((rng.uniform(-354, 354), rng.uniform(-351, 351), 826))
        else:
            c, d = rng.uniform(-350, 350), rng.uniform(101, 746)
            center = Vector(((449 if i%2 else -449), c, d) if i%3 else (c, -449, d))
            # Leave the front clear for the piped chocolate and cheeks.
            if center.y == -449 and 280 < d < 630:
                center.y = 449
        # Each grain is half an octahedron. The other four faces were
        # inside the sugar, whose top is at 830 and sides at ±455.
        u, v, w = X*r, Y*(r*.86), Z*(r*.71)
        if center.z < 826:
            if abs(center.x) == 449:
                u, v, w = v, w, u
            else:
                u, v, w = w, u, v
            if center.dot(w) < 0:
                u, w = -u, -w
        table.loft(rng.choice([milk, sugar, stitch]),
                   [[center+u, center+v, center-u, center-v], [center+w]])
    heart(table, Z*836, X, Y, glaze if second else blush, 241)
    sugar_smile(table, second)
    # Sink each little crystal 0.05 mm into the oak, just like the bases.
    floor = (-.55-table.origin.z) / table.transform[2][2]
    for i in range(6):
        p = radial(i*2.4)*rng.uniform(562, 676) + Z*floor
        table.loft(sugar if i%2 else milk, [ring(p, X*22, Y*19, 5),
                   ring(p+Z*37, X*38, Y*32, 5), [p+Z*67]])


def cereal(seed):
    rng = Random(seed)
    for i in range(6):
        a = i*tau/6+rng.uniform(-.25, .25)
        # Sink both edges of each toasted ridge into WorldArt's 160-unit
        # tube. Share the outer crest instead of closing a tube inside it.
        across = radial(a+pi/2)*17
        sections = []
        for b, r in [(.17, 164), (.61, 178), (1.07, 178), (1.57, 179),
                     (2.08, 178), (2.58, 178), (3.01, 164)]:
            direction = radial(a+.06*sin(b*2))
            normal = direction*cos(b)+Z*sin(b)
            base = direction*335 + Z*160
            sections.append((base+normal*150-across, base+normal*r, base+normal*150+across))
        for left, right in zip(sections, sections[1:]):
            for j in (0, 1):
                table.tile(butter if i%3 else caramel, [left[j], left[j+1], right[j+1], right[j]])
        p = radial(a+.24)*305+Z*306
        table.loft(yellow, [ring(p, X*23, Y*34, 6), [p+Z*35]])



def napkin():
    # Folded hem and running stitch clear the existing woven blue checks.
    table.cord(satin, [(x, y, 14) for x, y in soft_rectangle(492, 489, 19, 3)],
               (4, 10), 6, closed=True)
    for axis, cross in [(X, Y), (Y, X)]:
        for side in (-1, 1):
            for i in range(21):
                p = axis*(i-10)*45 + cross*side*462 + Z*16
                # The underside is sewn into the napkin. Two tapered ends
                # meet at the centre of the stitch, just above the cloth.
                table.loft(denim if i%3 else satin, [[p-axis*14],
                           ring(p+Z*2, cross*4, axis.cross(cross)*3, 4), [p+axis*14]])
    # A small embroidered strawberry in one free corner, echoing the fruit
    # on the pastry. Its pointed body and three leaves use raised stitches.
    # Leave the tipped jar and its separate lid in KitchenScene unobstructed.
    p = Vector((34, -252, 18))
    table.canopy(silk, [[p-Y*94]] +
               [ring(p+Y*y, X*w, -Z*h, 12) for y, w, h in
                [(-71, 23, 4), (-24, 49, 5), (19, 57, 6), (52, 48, 5), (64, 34, 4)]]+
               [[p+Y*67]])
    for a in (-1.24, -.25, .74):
        petal(pine if a < -.4 else mint, p+Y*47+Z*4, p+Y*55+radial(a+1.6)*54+Z*4, 16, Z, 5)
    for y, w in [(-50, 1), (-14, 2), (24, 2)]:
        for i in range(-w, w+1):
            table.bead(stitch, p+Vector((i*16, y+i%2*8, 6)), (3.6, 8, 2.6), 5, 3)


def jam_lid():
    # Match the lid from KitchenScene.addJamStory. The original gold lip
    # frames a little ceramic strawberry on a gingham ground. Bands on
    # the jar and lid stay open where embedded. Close the fine gold
    # bands so their rolled edges retain the same specular highlight.
    table.origin += Vector((670, -50, -300)) / 8
    table.transform = Matrix.Identity(3) * .125
    pink = (0xFB5691, .34, 0)
    table.lathe(berry, Vector(), [(312, -34), (323, -34), (329, -28),
                (329, -23), (322, -19), (312, -20)], 40)
    table.lathe(pink, Vector(), [(306, 16), (324, 16), (329, 22),
                (328, 34), (319, 42), (304, 43)], 40)
    # Shallow vertical flutes on the crimped edge.
    for a in angles(40):
        p = radial(a)*322
        u, v = radial(a)*9, radial(a+pi/2)*11
        edge = ring(p, u*1.1, v*1.1, 6)
        # The rear facets lie inside the original lid (radius 324).
        for i in range(-2, 2):
            table.tile(pink, [p-Z*27, edge[i+1], edge[i]])
            table.tile(pink, [p+Z*27, edge[i], edge[i+1]])
    # Paint right up to the rolled lip. Clipping each coloured square
    # against the circle keeps the three colours in a single opaque layer.
    count, cell = 6, 46
    inks = [0xED4576, 0xFF91A6, 0xFFE1D1]
    for i in range(-count, count):
        for j in range(-count, count):
            square = [Vector((x*cell, y*cell, 0)) for x, y in
                      [(i, j), (i+1, j), (i+1, j+1), (i, j+1)]]
            if all(v.length > 274 for v in square):
                continue
            table.tile(inks[i % 2+j % 2], [
                (p.normalized()*274 if p.length > 274 else p)+Z*40 for p in square])

    # Small scallops cast a soft edge around the embossed seal.
    outline = [(195+7*cos(16*a))*radial(a) for a in angles(64)]
    for color, h, size in [(berry, 48, 1.05), (stitch, 56, 1)]:
        table.loft(color, [[p*size+Z*38 for p in outline],
                           [p*(size-.015)+Z*h for p in outline], [Z*h]])
    table.lathe(brass, Vector(), [(164, 55), (173, 55), (172, 60),
                (166, 61)], 40, closed=True)
    # A tapered berry angled on its side, with raised seeds and a calyx.
    u, v = radial(-.39), radial(pi/2-.39)
    p = Z*56-v*16
    table.canopy(syrup, [[p-v*111]] + [
        ring(p+v*y, u*w, -Z*h, 20) for y, w, h in
        [(-103, 24, 8), (-60, 64, 20), (4, 92, 30), (46, 90, 27),
         (78, 65, 18), (86, 29, 9)]] + [[p+v*89]])
    for y, height, seeds in [(-68, 18, 2), (-23, 27, 3), (20, 29, 4)]:
        for i in range(seeds):
            x = (i-(seeds-1)/2)*34
            table.bead(yellow, p+u*x+v*y+Z*(height-.003*x*x),
                       (6, 5, 11), 6, 3, v)
    stem = p+v*86+Z*16
    for i, (x, y, z) in enumerate([(-84, 109, 14), (-49, 38, 34),
                                    (19, 27, 35), (84, 85, 16), (29, 137, 12)]):
        petal(pine if i % 2 else mint, stem, p+u*x+v*y+Z*z, 23, Z, 8, 9)
    table.cord(pine, [stem, stem-v*18+Z*14, stem+v*28-u*27+Z*9], 9, 7, X)


def jam_mouth():
    # The open jar lies on its side. The old end cap becomes the back
    # of the mouth, behind the recessed meniscus and the darker headspace.
    wine = (0x651032, .32, 0)
    table.lathe(wine, Vector(), [(0, 632), (265, 632), (265, 648),
                (249, 643), (233, 638), (0, 639)], 40, Y)
    edge = [Vector((255*cos(a), 0, 255*sin(a))) for a in
            [pi-.18+(pi+.36)*i/24 for i in range(25)]]
    for x, z in [(196, 26), (127, 20), (68, 33), (26, 35),
                 (-50, 18), (-148, 15), (-202, 27)]:
        edge.append(Vector((x, 0, z)))
    center = -Z*95
    table.loft(berry, [[center+Y*637]] + [
        [center.lerp(point, scale)+Y*y for point in reversed(edge)]
        for scale, y in [(1, 637), (.998, 645), (.93, 651), (.84, 649)]
    ] + [[center+Y*648]])
    for x, z, radius in [(-129, -80, 40), (125, -95, 52), (47, -161, 33)]:
        table.bead(syrup, (x, 641, z), (radius, radius*.63, 17), 12, 5, Y)
    for x, y, z in [(-112, 656, -92), (128, 656, -94), (29, 654, -155),
                    (-91, 650, -178), (84, 650, -45)]:
        table.bead(yellow, (x, y, z), (5, 9, 5), 6, 3, Y)
    table.cord(foam, [(-149, 649, -64), (-133, 654, -60), (-118, 651, -62)], 4)
    # Draw the syrup across the lip to meet the very start of the trail.
    # The two moving drops keep their path through the centre of the rim.
    table.cord(berry, [(-86, 642, -196), (-73, 649, -225),
               (-64, 658, -248), (-55, 669, -270), (-53, 671, -297),
               (-48, 674, -320), (-42, 689, -342), (-34, 704, -349)],
               (31, 19), 12, X)
    table.bead(berry, (-30, 709, -347), (46, 58, 14), 12, 5)
    table.cord(syrup, [(-61, 682, -260), (-60, 688, -276), (-58, 688, -303)], 5, 6, X)


def strawberry_blossom():
    # The base is visible from table height. A moulded blossom repeats
    # the fruit motif, surrounded by a thin maker's seal.
    table.lathe(berry, Vector(), [(174, 6), (193, 6), (190, 16),
                (181, 16)], 40, -Y, closed=True)
    for a in angles(5):
        u = X*cos(a)-Z*sin(a)
        v = X*sin(a)+Z*cos(a)
        p = -Y*10
        table.loft(stitch, [[p+u*5]]+[
            ring(p+u*r, v*width, -Y*h, 10) for r, width, h in
            [(27, 17, 7), (79, 52, 15), (108, 56, 16), (137, 38, 12)]
        ]+[[p+u*151]])
    table.bead(sun, -Y*24, (42, 42, 12), 16, 5, -Y)
    for a in angles(10):
        table.bead(brass, (X*cos(a)+Z*sin(a))*221-Y*10, (12, 12, 8), 6, 3, -Y)


def jam_jar(cloth):
    # KitchenScene.addJamStory positions the base relative to the napkin
    # and aims it at KitchenTrack's spill. Local +Y points out of the mouth.
    # All dimensions below are in thousandths of a world unit.
    table.origin = Vector((cloth["x"]/100-.20, cloth["y"]/100+.07, .37))*125
    spill = Vector((.70*8+.23, .85*8+.52, .37))*125
    axis = (spill-table.origin).normalized()
    table.transform = Matrix((axis.cross(Z), axis, Z)).transposed() * .125
    ruby = (0xAF184F, .32, 0)
    rose = (0xDC3062, .32, 0)
    # Moulded base, shoulder and two lips. Leave the original butter-yellow
    # rim intact. The feet touch the napkin without intersecting the table.
    for color, profile in [
        (ruby, [(295, 23), (295, -8), (305, -16), (324, -14), (334, -3),
                (336, 14), (331, 22), (320, 32)]),
        (rose, [(320, 544), (333, 557), (335, 574), (330, 584),
                (317, 592), (287, 597), (281, 587)]),
        (brass, [(290, 597), (300, 598), (304, 603), (300, 610), (291, 611)]),
        (brass, [(267, -2), (268, -13), (278, -15), (286, -11), (286, -3)])]:
        table.lathe(color, Vector(), profile, 40, Y, closed=color == brass)

    for a in angles(24):
        outward = X*cos(a)+Z*sin(a)
        for y in (89, 488):
            # Omit the buried hemisphere of the 48 small raised flutes.
            tangent = Y.cross(outward)
            p = outward*322+Y*y
            table.loft(rose, [ring(p-outward*4, tangent*19, Y*51, 6),
                              ring(p+outward*7, tangent*13.44, Y*36, 6),
                              [p+outward*10]])
    # Fine foil lines on the white paper, with trailing leaves to either
    # side of the original raised fruit. Wrap the ornaments onto the jar.
    for y in (159, 417):
        table.lathe(brass, Vector(), [(324, y-7), (330, y-7),
                    (332, y+6), (325, y+7)], 40, Y, closed=True)
    for sign in (-1, 1):
        path = [(sign*(.37+i*.1), 286+sign*30*sin(i*.45)) for i in range(19)]
        table.cord(pine, [(X*sin(a)+Z*cos(a))*333+Y*y for a, y in path], 5, 5, Y)
        for i in (1, 5, 9, 13, 17):
            a, y = path[i]
            outward = X*sin(a)+Z*cos(a)
            tangent = X*cos(a)-Z*sin(a)
            root = outward*333+Y*y
            for side in (-1, 1):
                # Spot varnish over the raised leaves of the paper label.
                varnish = (pine if side == 1 else mint, .32, 0)
                petal(varnish, root, root+sign*tangent*63+Y*side*68-outward*6,
                      22, outward, 5, 9)
    strawberry_blossom()
    jam_mouth()
    jam_lid()


def supports():
    # WorldArt sets the worktop at -.004 and the props at +.005 in world
    # space. Sink the open lower edges 0.05 mm into the oak to absorb GLB
    # quantisation. The top edges finish inside the original porcelain.
    # Unglazed porcelain and a satin slip keep this broad set of bases
    # in the matte batch. The glossy highlights stay local to the jar.
    ceramic, stripe, aqua = 0xF8F6F0, denim, 0x77D7F1
    oak = -.004*125
    for prop in catalog:
        kind = prop["kind"]
        if kind == "napkin":
            continue
        table.place(prop)
        start = {mat: len(verts) for mat, (verts, _) in table.parts.items()}
        floor = (oak-.05-table.origin.z) / table.transform[2][2]
        if kind in ("plate", "cup"):
            if kind == "plate":
                center, steps, r, lip = Vector(), 44, 321, 11
            else:
                # Both cups have an offset bowl, with the handle at +X.
                center, steps, r, lip = -X*70, 32, 248, 14
            table.lathe(ceramic, center, [(r-16, floor),(r, 0)], steps)
            table.lathe(stripe, center, [(r, 0),(r+1, 4)], steps)
            table.lathe(ceramic, center, [(r+1, 4),(r+9, lip)], steps)
        elif kind == "butter":
            # Keep the existing oval saucer and add a rolled, satin edge.
            def saucer(mat, profile):
                table.loft(mat, [ring(Z*z, X*r, Y*(r*600/560), 36) for r,z in profile])
            saucer(ceramic, [(350,floor), (377,-3), (392,11)])
            saucer(aqua, [(392,11), (530,16), (553,23)])
            saucer(stripe, [(553,23), (559,25), (560,29)])
            saucer(aqua, [(560,29), (560,44)])
            saucer(ceramic, [(560,44), (556,53), (544,58), (524,52), (512,36)])
        elif kind == "spoon":
            # Join the silver bowl and the handle to the table at two
            # independent contact patches. Do not thicken the narrow stem.
            for x, rx, ry, z, steps in ((-306,138,328,36,22),(430,53,108,52,16)):
                table.loft(chrome, [ring(X*x+Z*h,X*(rx*f),Y*(ry*f),steps)
                                    for f,h in ((.34,floor),(.74,(z+floor)*.47),(1,z))])
        elif kind == "sugar":
            table.loft(sugar, [[Vector((x,y,z)) for x,y in soft_rectangle(r,r,58,2)]
                               for r,z in ((337,floor),(401,-5),(413,87))])
        elif kind == "cereal":
            # Follow the torus. The hole is open all the way down to the oak.
            table.lathe(caramel, Vector(), [(243,60),(269,floor)], 14)
            table.lathe(0xD9A34F, Vector(), [(392,floor),(423,60)], 14)

        # Check each support against the original footprint in its own
        # frame. The existing oval butter saucer is wider than its block.
        added = [p for mat, (verts, _) in table.parts.items() for p in verts[start.get(mat, 0):]]
        assert abs(min(p.z for p in added) - (oak-.05)) < .001, prop["id"]
        inverse = table.transform.inverted()
        for p in added:
            x, y, _ = inverse @ (p - table.origin)
            if kind == "butter":
                assert (x/560)**2 + (y/600)**2 <= 1.0001, prop["id"]
            elif prop["ellipse"]:
                assert x*x+y*y < 500**2, prop["id"]
            else:
                assert max(abs(x), abs(y)) < 500, prop["id"]


def build():
    recipes = {"coffee-cup": coffee, "tea-cup": tea, "spoon": spoon,
               "butter": butter_curl, "napkin": napkin}
    for index, prop in enumerate(catalog):
        if prop["kind"] == "plate":
            continue
        table.place(prop)
        if prop["kind"] == "cereal":
            cereal(index)
        elif prop["kind"] == "sugar":
            crystals(index, prop["id"] == "sugar-two")
        else:
            recipes[prop["id"]]()
            if prop["kind"] == "cup":
                biscuit(table, prop["id"] == "tea-cup")
    total = sum(len(f)-2 for _, faces in table.parts.values() for f in faces)
    assert 8_000 <= total <= 13_000, total
    jam_jar(next(prop for prop in catalog if prop["id"] == "napkin"))
    supports()
    total = sum(len(f)-2 for _, faces in table.parts.values() for f in faces)
    assert total <= 24_000, total
    table.save()
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join()
    bpy.context.object.name = "Breakfast details"
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)


if __name__ == "__main__":
    build()
