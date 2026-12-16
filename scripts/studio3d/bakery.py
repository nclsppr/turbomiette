"""Breakfast plate garnishes, in millimetres. Blender 4.3.

blender -b --factory-startup --threads 2 --python scripts/studio3d/bakery.py
Origin is the centre of the dish at the surface of the porcelain.
"""
from math import copysign, cos, hypot, pi, sin, tau
from pathlib import Path
from random import Random
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from meringue import chick
from sweet_bee import bee
from outdoor_mesh import Set, X, Y, Z, angles, axis_frame, ring

crust = 0xA74711
caramel = 0xD96510
gold = 0xF99E29
honey = 0xFFB343
butter = 0xFFE091
crumb = 0xFFF0BE
jam = (0xC60930, .32, 0)
jelly = (0xE50832, .33, 0)
shine = (0xFF5266, .32, 0)
flesh = 0xFF6D63
pith = 0xFFB898
fruit = (0xEB1A31, .37, 0)
blue = (0x3D4681, .41, 0)
bloom = 0x6966AE
navy = 0x211839
stem = 0x4C8B2F
leaf = 0x85BF25


def polar(a):
    return X*cos(a) + Y*sin(a)


def shaped(f, p):
    return copysign(abs(f)**p, f)


def plate(x, y):
    # WorldArt's 26 cm dish rises after the flat central 56% of the diameter.
    return max(0, (hypot(x, y)-72.8)*.175)


def porcelain(dish):
    # Hand-painted inlay inside the two existing cobalt rings. Follow the
    # 26 cm dish in WorldArt and leave room for the low-poly lip below.
    def circle(r):
        height = 3.64+.225*(r-93.6)+.78
        return ring(Z*height, X*r, Y*r, 96)

    dish.loft((0xFAFAF7, .21, 0), [circle(109),circle(96)], paint=[(0,1,12)])


def crumbs(dish, count):
    rng = Random(4759)
    for i in range(count):
        a = rng.uniform(0, tau)
        x, y, _ = polar(a)*rng.uniform(67, 91)
        r = rng.uniform(1.05, 2.73)
        center = Vector((x, y, plate(x, y)))
        dish.loft(rng.choice([caramel, gold, honey]),
                  [ring(center, X*r*1.3, Y*r, 5), [center+Z*r]])


def blueberry(dish, x, y, r, tilt, base=0):
    mid = Vector((x, y, base+r*.88))
    u, v, n = axis_frame((.55*cos(tilt), .55*sin(tilt), .8))
    dish.bead(blue, mid, (r, r*.95, r*.92), 10, 6, n)
    dish.lathe(navy, mid+n*r*.77, [(0, 0), (.33*r, 0), (.29*r, .171*r),
                                   (0, .13*r)], 10, n)
    # The five-pointed calyx gives each berry a recognisable top.
    dish.loft(bloom, [[mid+n*r*.72]] +
              [[mid+r*((u*cos(t)+v*sin(t))*(radius+.07*cos(5*t))
                       + n*(h+.052*cos(5*t))) for t in angles(10)]
               for h, radius in [(.83, .4), (.984, .33), (.94, .24)]] + [[mid+n*r*.75]])


def mint(dish, origin, direction, length, width, lift):
    p, u, v = Vector(origin), polar(direction), polar(direction+pi/2)
    midrib, sections = [], []
    for t, w in [(0, 0), (.14, .44), (.26, .97), (.43, .91), (.54, 1),
                 (.66, .72), (.79, .69), (1, 0)]:
        c = p + u*(length*t) + Z*(lift*t+3.1*sin(t*pi))
        midrib.append(c)
        sections.append(ring(c, v*width*w, Z*1.33*w, 6) if w else [c])
    dish.loft(leaf, sections)
    dish.cord(stem, [p+Z*.91 for p in midrib[:-1]], .52, 4)


def strawberry(dish, x, y):
    # A resting berry on its side, with a heart-shaped shoulder and raised seeds.
    u, v, n = axis_frame((.76, .64, .25))
    p = Vector((x, y, 13.95))

    def skin(t, z, r):
        return p+n*z + (u*cos(t)+v*sin(t))*(r*(1+.055*cos(2*t)))

    profile = [(-19, 0), (-17, 5), (-13, 8), (-7, 11), (0, 13.65),
               (5, 14), (9, 13), (12, 10), (13, 7), (11.9, 0)]
    dish.canopy(fruit, [[skin(a, z, r) for a in angles(16)] if r else [p+n*z]
                      for z, r in profile])
    for i, (z, r, count) in enumerate([(-13, 7.89, 7), (-7, 10.83, 10), (0, 13.39, 12),
                                        (5, 13.79, 14), (9, 12.77, 12)]):
        for a in angles(count):
            center = skin(a+.41*i, z, r)
            if center.z > 3:
                # Just the raised oval seed. The back is buried in the fruit.
                a += .41*i
                direction = u*cos(a)+v*sin(a)
                dish.loft(butter, [ring(center-direction*.27, n.cross(direction)*.71, n*1.26, 6),
                                   [center+direction*.65]])
    for a in angles(7):
        radial = u*cos(a)+v*sin(a)
        lateral = n.cross(radial)
        dish.loft(leaf if cos(a) > 0 else stem, [[p+n*11.54],
                  ring(p+n*14+radial*5.7, lateral*3.48, n*1.55, 6),
                  ring(p+n*12+radial*10.47, lateral*3, n*1.32, 6),
                  [p+n*9.3+radial*15.3]])
    dish.cord(stem, [p+n*12, p+n*18, p+n*20+Z*3], 1.57, 6)


def croissant():
    dish = Set("croissant")

    def layer(t, a, scale):
        # A bent roll of dough. The individual turns are wider at the back
        # of the crescent, with a natural twist and a flat underside.
        t += .029*cos(a-.69)*(1-abs(t)) + .014*sin(a*2+4*t)
        theta = 1.93*t
        width = 34.8 - 30*abs(t)**1.39
        ripple = 1+.031*sin(4*a+5*t)+.014*cos(9*a-2*t)
        radius = 62.4 + width*scale*shaped(cos(a), .88)*ripple
        x, y = sin(theta)*radius, cos(theta)*radius - 40
        h = width*(.654 + .82*scale*shaped(sin(a), .95)*ripple)
        return Vector((x, y, plate(x, y) + max(0, h+.67+2*t**4)))

    # Plump overlapping whorls, individually puffed out over the exposed
    # pale dough. Leave a narrow golden highlight on the folded edges.
    cuts = [-1, -.865, -.703, -.505, -.262, .235, .478, .692, .857, 1]
    dish.canopy(honey, [[layer(-1, 0, 0)]] +
              [[layer(-1+i/14, a, .884) for a in angles(14)] for i in range(29)] +
              [[layer(1, 0, 0)]])
    for k, (start, end) in enumerate(zip(cuts, cuts[1:])):
        span = end-start
        def at(t, a, r):
            # The centre fold tapers to a point as it wraps over the top.
            position = start+t*span
            if k == 4:
                position += (.5-t)*.195*(1-cos(a))
            return layer(position, a, r*(1-.024*cos(k*8)))

        profile = [(0, .72), (.089, .948), (.135, .995), (.17, .974), (.27, 1.031),
                   (.52, 1.065), (.74, 1.022), (.83, .985), (.881, 1), (.931, .955), (1, .76)]
        dish.loft([caramel, gold, caramel, 0xE47814, caramel, 0xE47814, caramel, gold, caramel][k],
                  [[at(0, 0, 0)]] + [[at(t, a, r) for a in angles(16)] for t, r in profile]
                  + [[at(1, 0, 0)]], paint=[(1,len(profile),1)])
        for t, r, color in [(.104, .973, honey), (.846, .986, gold)]:
            dish.cord(color, [at(t, -.08+j*pi/10, r) for j in range(12)],
                      .32 if k in (0, 8) else .68, 4)
        # Slivers of toasted almond follow the glazed upper surface.
        if k in (3, 4, 5):
            for f, a, angle in [(.29, 1.15, .41), (.49, 1.65, 1.64), (.39, 2.24, -.82),
                                (.72, 1.47, -.16), (.68, 2.02, .86)]:
                a += .15*cos(k*8)
                c = at(f, a, 1.043)
                du = (at(f+.01, a, 1)-at(f-.01, a, 1)).normalized()
                dv = (at(f, a+.01, 1)-at(f, a-.01, 1)).normalized()
                n = dv.cross(du).normalized()
                u = (du*cos(angle)+dv*sin(angle)).normalized()
                v = n.cross(u)
                dish.loft(crumb if a < 1.9 else butter, [[c-n*1.52],
                          ring(c+n*.33, u*4.74, v*2.35, 7),
                          ring(c+n*.98, u*3.97, v*1.93, 7), [c+n*1.24]])
    strawberry(dish, -8, -31)
    blueberry(dish, 19, -36, 8.67, -.27)
    blueberry(dish, 4, -51, 9.39, 2.03)
    blueberry(dish, 23.2, -54.71, 8.02, -1.6)
    mint(dish, (4, -20.6, 12), .49, 26, 7.62, 3)
    mint(dish, (4, -20, 12), 1.46, 22.5, 8.13, 4)
    porcelain(dish)
    crumbs(dish, 18)
    chick(dish, -22, -69, -.83, False)
    save(dish)


def brioche(dish):
    half = [(0, -61), (23, -61.5), (40, -60.7), (46, -59), (49, -55), (50, -49),
            (50, -30), (49, -8), (48, 14), (48.5, 23), (53, 26), (57, 32),
            (58, 39), (56, 46), (50, 52), (40, 57), (26, 60), (12, 61), (0, 60)]
    perimeter = half + [(-x, y) for x, y in half[-2:0:-1]]

    def slice_layer(color, center, profile):
        sections = [[Z*center]]
        for k, z in profile:
            sections.append([Vector((x*k, y*k, z+.53*sin(i*7.44)+.32*sin(i*2.24)))
                             for i, (x, y) in enumerate(perimeter)])
        surface = dish.loft if color == gold else dish.canopy
        surface(color, sections+[[Z*profile[-1][1]]])

    # The shoulders overhang the slice very slightly. Three concentric
    # profiles distinguish the baked crust, toast and pale crumb.
    slice_layer(crust, 0, [(.94, 0), (.986, 1.27), (1, 4.17), (1.004, 12.22),
                           (1, 15.43), (.97, 17.45), (.91, 17.77)])
    slice_layer(gold, 14, [(.969, 16.8), (.942, 18.37), (.889, 18.65)])
    slice_layer(butter, 17, [(.882, 18), (.868, 18.94), (.812, 19.47), (.62, 19.71)])
    rng = Random(2319)
    for i in range(58):
        x, y = rng.choice(perimeter)
        k = rng.uniform(.73, .861)
        r = rng.uniform(.77, 1.74)
        dish.bead(honey, (x*k, y*k, 19.06), (r*1.35, r, .62), 5, 3)


def preserve(dish):
    # Scalloped edges and differential thickness capture the spatula stroke.
    def outline(a, k, z):
        radius = k*(1+.042*sin(a*7)+.035*sin(a*12)+.031*sin(a*4))
        return Vector((38*radius*shaped(cos(a), .69), 46*radius*shaped(sin(a), .7),
                       z+.49*sin(3*a)+.28*cos(7*a)))

    dish.canopy(jam, [[Z*18.6]] +
              [[outline(a, r, z) for a in angles(48)]
               for r, z in [(.93, 18.85), (1, 19.9), (1.014, 21.22), (.99, 22.56),
                            (.91, 23.61), (.78, 24.03), (.62, 24.21)]] + [[Z*24.71]])
    for offset in range(5):
        a = offset*1.25
        dish.cord(shine, [outline(a+t*.084, .94, 23.33) for t in range(5)], .68, 5)
    rng = Random(3390)
    for i in range(34):
        a = i*2.36
        r = rng.uniform(.55, .914)
        c = outline(a, r, 23.37+(1-r)*2.12)
        dish.bead(jelly if i % 4 else honey, c, (2.18, 1.37, 1.14) if i % 4 else (.93, .64, .44), 6, 3)


def berry_slice(dish, center, angle):
    u = polar(angle)
    v = Z.cross(u)
    mid = Vector(center)
    # A cut face is tipped towards the edge of the plate.
    v = (v+Z*.225).normalized()
    n = u.cross(v)

    def cut(t, k, z):
        x = cos(t)*(15.41+4.32*sin(t))
        y = 21*sin(t)-3.4*max(0, sin(t))**34
        return mid+(u*x+v*y)*k+n*z

    for color, profile in [(fruit, [(.81, -6.4), (.993, -3.49), (1, -.76), (.96, 0)]),
                           (flesh, [(.92, -.82), (.88, .43), (.75, .58)]),
                           (pith, [(.62, .28), (.52, .94), (.36, 1.18)])]:
        surface = dish.loft if color == fruit else dish.canopy
        surface(color, [[mid+n*profile[0][1]]] +
                  [[cut(t, k, z) for t in angles(22)] for k, z in profile] +
                  [[mid+n*profile[-1][1]]])
    for a in angles(15):
        dish.bead(butter, cut(a, .82, .53), (.65, 1.14, .44), 5, 3, n)


def tartine():
    dish = Set("tartine")
    brioche(dish)
    preserve(dish)
    berry_slice(dish, (-13, 9.41, 28.64), .55)
    berry_slice(dish, (4.17, 7.64, 32.81), -.08)
    berry_slice(dish, (15.83, -3.82, 36.2), -.73)
    blueberry(dish, -24, -12.64, 8.53, -.85, 23.32)
    blueberry(dish, -10.38, -24.24, 9.57, .33, 23.41)
    blueberry(dish, 6.7, -25.67, 7.8, 2.41, 23.96)
    mint(dish, (9, 21, 33), .71, 24, 7.85, 5)
    mint(dish, (9, 21, 33), .14, 23, 7.34, 3)
    mint(dish, (9, 21, 33), 1.38, 18, 7.21, 4)
    porcelain(dish)
    crumbs(dish, 24)
    chick(dish, 71, -18, -1.19, True)
    bee(dish, Vector((-68, -31, 0)), polar(-1.04), .25, sugar=True)
    save(dish)


def save(dish):
    for verts, _ in dish.parts.values():
        for p in verts:
            p.z = max(p.z, plate(p.x, p.y))
    total = sum(len(f)-2 for _, faces in dish.parts.values() for f in faces)
    assert total < 9000, total
    dish.save()


if __name__ == "__main__":
    croissant()
    tartine()
