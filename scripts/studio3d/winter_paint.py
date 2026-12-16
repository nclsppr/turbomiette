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


def portrait(kind, u, v):
    """One third of the equator. Positive V points towards the hanger."""
    cream, navy, blush = (255,248,213), (22,25,53), (252,105,92)
    a = abs(u)
    if hypot(a-12, 1.45*(v+2))<2.8:
        return blush
    if kind == CRANBERRY:
        # Robin in a woolly hat, with a white ribbed turn-up.
        if v>11:
            return cream if v<14.5 and a<18 else (199,26,47)
        if hypot(a*.85,v)<15:
            return (255,137,45) if v> -10 else cream
    elif kind == PEACOCK:
        # Penguin's two cream eyebrows meet above the beak.
        if hypot(a-6.5,(v+1)*.83)<9.5 or (a<10 and -12<v<0):
            return cream
        if hypot(a*.75,v)<14:
            return navy
    else:
        # A fox with an ivory bib and a copper blaze.
        if v<0 and a<16 and v<.67*a-7:
            return cream
        if hypot(a*.81,v)<14:
            return (250,104,34)
    return None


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
        ground = ink(c*glaze*(1-coverage)+k*coverage for c,k in zip(rgb, trim))
        if 40<=x<80 and d<16:
            # Filter the cheeks and white bibs at atlas resolution.
            samples = [portrait(kind, x+.5-60+dx, t+dy) or ground
                       for dx in (-.35,0,.35) for dy in (-.35,0,.35)]
            return ink(sum(c)/len(c) for c in zip(*samples))
        return ground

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

# Jacquard hems and the little marching drum use the spare rows of the
# surrounding fir atlas. Keep the pattern continuous round a complete turn.
BONNET, SCARF, DRUM = 0xF93148, 0xB81438, 0x095D87


def fixed_band(rgb):
    return is_ornament(rgb) or int.from_bytes(rgb, 'big') in (BONNET, SCARF, DRUM)


def jacquard(rgb):
    kind = int.from_bytes(rgb, 'big')
    ivory, amber, aqua = (255,249,211), (255,190,44), (43,211,185)

    def paint(x, y):
        v = y+.5-HEIGHT/2
        u = x+.5-PERIOD/2
        a, b = abs(u), abs(v)
        if kind == DRUM:
            # Alternating diagonal cords. Little gold fasteners sit under
            # the rim and on either side of a four-point enamel star.
            cord = abs(v-23*(1-a/30))
            pin = hypot(min(a,60-a), b-22)
            if b>24 or pin<5:
                return ink(amber)
            if cord<2.6 or a+.96*b+.29*a*b < 13:
                return ink(ivory)
            if b>20 or cord<5:
                return ink((225,54,63))
            return ink(rgb)

        # One stitch every five texels. The y offset follows the two
        # slanted arms of the stitch, so the stars look knitted close up.
        i, j = int(a//5), int(b//5)
        ground = rgb
        if kind == BONNET:
            # A snowflake framed by turquoise chevrons and gold dots.
            if (i==0 and j<4) or (j==0 and i<4) or (i==j and j<3):
                ground = ivory
            elif i+j==8 and i>4 or i-j==8:
                ground = aqua
            elif i==5 and j==0 or i==11 and j==0:
                ground = amber
        else:
            if abs(i+2*j-6)<=1:
                ground = ivory
            elif i+2*j<4:
                ground = aqua
            elif i==10 and j<2 or i==9 and j==0:
                ground = amber
        if j>=4:
            ground = ivory if j==4 else (151,13,43)
        stitch = abs((u%5)-2.5)
        value = .95+.04*cos((v-stitch*.68)*2*pi/5) + .045*cos(stitch*pi/2.5)
        return ink(c*value for c in ground)
    return paint


def pattern(rgb):
    if is_ornament(rgb):
        sample = enamel(rgb)
    elif fixed_band(rgb):
        sample = jacquard(rgb)
    else:
        sample = needles(rgb)
    guard = (WIDTH-PERIOD)//2
    return [b''.join(sample((x-guard) % PERIOD, y) for x in range(WIDTH))
            for y in range(HEIGHT)]
