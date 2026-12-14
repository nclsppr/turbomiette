"""Wrapped paint for the Christmas fir and its smaller neighbours.

A bough has two sprays, one on each face. Their central stems follow the
long axis of the mesh. The same strip size fits a full turn of enamel.
"""
from math import cos, hypot, pi, sin
from random import Random

from leaf_paint import HEIGHT, PERIOD, WIDTH

CRANBERRY, PEACOCK, GILT = 0xDC1236, 0x10BCBF, 0xFFAA22


def is_ornament(rgb):
    return int.from_bytes(rgb, 'big') in (CRANBERRY, PEACOCK, GILT)


def clamp(t):
    return min(1, max(0, t))


def ink(rgb):
    return bytes(max(0, min(255, round(c))) for c in rgb)


def enamel(rgb):
    # A gold border and a different inlay on each of the three baubles.
    # Nine sides put three facets under each repeat of the large motif.
    kind = int.from_bytes(rgb, 'big')

    def paint(x, y):
        t = y - (HEIGHT - 1) / 2
        d = abs(t)
        u = ((x + .5) % 40) - 20
        a = abs(u)
        edge = abs(d - 9)
        border = clamp(1.4 - edge)
        if kind == CRANBERRY:
            # A four-pointed star and two tiny satellites.
            motif = max(7 - .78*a - d - .26*a*d, 1.9 - hypot(a-13, t))
        elif kind == PEACOCK:
            # Paired diamonds, separated by a dot of honey.
            motif = max(1.25-abs(a*.66+d-6), 1.8-hypot(a,t), 1.65-hypot(a-20,t))
        else:
            # A cranberry wave with little pearls on the gilt spheres.
            motif = max(1.45-abs(t-4*cos(pi*u/10)), 1.65-hypot(min(a,20-a),t+3.5))
        coverage = max(border, clamp(motif+.5))
        trim = (255,218,122) if edge < 1.5 else (255,245,198)
        if kind == GILT and edge >= 1.5:
            trim = (185,26,48)
        glaze = .93 + .07*sin(.09*t) - .085*clamp((d-9)/2)
        return ink(c*glaze*(1-coverage)+k*coverage for c,k in zip(rgb, trim))

    return paint


def needles(rgb):
    rng = Random(int.from_bytes(rgb, 'big'))
    half = PERIOD // 2
    # Alternating fans of long curved needles. Offset the second row from
    # the first so neither side has a mirrored or sawtooth outline.
    light = [[-13.0]*PERIOD for _ in range(HEIGHT)]
    for face in range(2):
        axis = face*half + half/2
        for j in reversed(range(10)):
            for sign in (-1, 1):
                v = 3 + j*5.4 + rng.uniform(-1.6,1.6)
                reach = rng.uniform(19,28)
                rise = rng.uniform(8,16)
                tone = rng.uniform(9,35) - face*6
                for dx in range(29):
                    f = dx/reach
                    if f >= 1:
                        break
                    x = int(axis) + (dx if sign == 1 else -1-dx)
                    centre = v+rise*(.28*f+.72*f*f)
                    radius = 3.2*(1-f**2)+.45
                    for y in range(max(0,int(centre)-5),min(HEIGHT,int(centre)+6)):
                        dist = y-centre
                        weight = clamp(radius+.6-abs(dist))
                        # Painted shadow on one edge and a narrow highlight
                        # on the opposite ridge, softened near the tip.
                        # A lighter waxy tip above a cool groove. The ridges
                        # stay wide enough for the first two mip levels.
                        value = tone + 19*f*f - 17*dist/radius - 19*abs(dist)/radius
                        light[y][x] += weight*(value-light[y][x])

    def paint(x, y):
        f = clamp((y-6)/50)
        d = abs(x%half+.5-half/2)
        detail = light[y][x] + 15*clamp(2-d)
        variation = round(detail*clamp(min(y-5,60-y)/7)/2)*2
        shade = .62+.53*f
        r, g, b = rgb
        return ink((r*shade+variation*.9, g*shade+variation*1.15,
                    b*(.78+.32*f)+variation*.88+10*(1-f)))

    return paint


def pattern(rgb):
    sample = enamel(rgb) if is_ornament(rgb) else needles(rgb)
    guard = (WIDTH-PERIOD)//2
    return [b''.join(sample((x-guard) % PERIOD, y) for x in range(WIDTH))
            for y in range(HEIGHT)]
