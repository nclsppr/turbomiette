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

    def loft(self, mat, sections, closed=False):
        super().loft(mat, [[self.origin+self.transform @ Vector(p) for p in row]
                           for row in sections], closed)


table = Table("breakfast-details")


def radial(t):
    return X*cos(t)+Y*sin(t)


def petal(mat, origin, tip, breadth, normal, thickness, curl=0):
    """Tapered brush strokes, also used to stitch the leaves on the napkin."""
    across = normal.cross(tip-origin).normalized()
    table.loft(mat, [[origin]] + [
        ring(origin.lerp(tip, t)+across*curl*q, across*breadth*q, normal*thickness*q, 6)
        for t, q in [(.105, .29), (.23, .58), (.36, .81), (.49, .96), (.61, 1),
                     (.73, .94), (.84, .74), (.93, .46)]]+[[tip]])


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
    table.loft(foam, [[p-Z*3], [q-Z for q in heart], [q+Z*5 for q in heart], [p+Z*7]])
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
        table.loft(lemon, [[center+Z*21]]+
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
        table.loft(color, [[p]]+[[p+(u*x+v*z)*scale+n*d for x, z in shape]
                                 for d in (h-6, h)]+[[p+n*h]])
    table.lathe(brass, p+v*88+n*13, [(8, 0), (17, 0), (16, 5), (9, 6)], 12, n, True)
    petal(leaf, p-v*45-u*29+n*14, p+v*48+u*58+n*14, 33, n, 4, 17)
    petal(mint, p-v*44-u*30+n*14, p+v*24-u*54+n*14, 19, n, 4)
    table.cord(milk, [p-v*80-u*42+n*15, p-v*35-u*22+n*17, p+v*23+u*31+n*18], 4, 5, n)


def butter_curl():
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
    table.loft(yellow, [[Vector((-342, -41, 282))]]+sections+[[sum(sections[-1], Vector())/8]])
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


def crystals(seed):
    rng = Random(seed)
    for i in range(42):
        r = rng.uniform(14, 42)
        if i < 21:
            center = Vector((rng.uniform(-354, 354), rng.uniform(-351, 351), 826))
        else:
            c, d = rng.uniform(-350, 350), rng.uniform(101, 746)
            center = Vector(((449 if i%2 else -449), c, d) if i%3 else (c, -449, d))
        table.bead(rng.choice([milk, sugar, stitch]), center, (r, r*.86, r*.71), 4, 2)
    for i in range(6):
        x, y, _ = radial(i*2.4)*rng.uniform(562, 676)
        table.bead(sugar if i%2 else milk, (x, y, 7), (38, 32, 34), 5, 3)


def cereal(seed):
    rng = Random(seed)
    for i in range(6):
        a = i*tau/6+rng.uniform(-.25, .25)
        path = [radial(a+.06*sin(b*2))*(335+164*cos(b))+Z*(160+165*sin(b))
                for b in [.15, .55, 1.08, 1.57, 2.13, 2.66, 3.09]]
        table.cord(butter if i%3 else caramel, path, 18, 5, radial(a+pi/2))
        table.bead(yellow, radial(a+.24)*305+Z*317, (23, 34, 22), 5, 3)


def napkin():
    # Folded hem and running stitch clear the existing woven blue checks.
    table.cord(satin, [(x, y, 14) for x, y in soft_rectangle(492, 489, 19, 3)],
               (4, 10), 6, closed=True)
    for axis, cross in [(X, Y), (Y, X)]:
        for side in (-1, 1):
            for i in range(21):
                p = axis*(i-10)*45 + cross*side*462 + Z*16
                table.cord(denim if i%3 else satin, [p-axis*13, p+Z*2, p+axis*13], 3, 4)
    # A small embroidered strawberry in one free corner, echoing the fruit
    # on the pastry. Its pointed body and three leaves use raised stitches.
    # Leave the tipped jar and its separate lid in KitchenScene unobstructed.
    p = Vector((34, -252, 18))
    table.loft(silk, [[p-Y*94]] +
               [ring(p+Y*y, X*w, -Z*h, 12) for y, w, h in
                [(-71, 23, 4), (-24, 49, 5), (19, 57, 6), (52, 48, 5), (64, 34, 4)]]+
               [[p+Y*67]])
    for a in (-1.24, -.25, .74):
        petal(pine if a < -.4 else mint, p+Y*47+Z*4, p+Y*55+radial(a+1.6)*54+Z*4, 16, Z, 5)
    for y, w in [(-50, 1), (-14, 2), (24, 2)]:
        for i in range(-w, w+1):
            table.bead(stitch, p+Vector((i*16, y+i%2*8, 6)), (3.6, 8, 2.6), 5, 3)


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
            crystals(index)
        else:
            recipes[prop["id"]]()
    total = sum(len(f)-2 for _, faces in table.parts.values() for f in faces)
    assert 8_000 <= total <= 13_000, total
    table.save()
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join()
    bpy.context.object.name = "Breakfast details"
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)


if __name__ == "__main__":
    build()
