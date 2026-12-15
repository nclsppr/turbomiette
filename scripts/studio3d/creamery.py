"""Folded paper around the uncut end of the butter pat, in WorldArt units."""
from math import cos, sin
from mathutils import Vector
from outdoor_mesh import X, Y, Z, angles, ring


def wrapper(table):
    sky, lake, spruce, grass = 0x39C5DA, 0x1560A7, 0x074E51, 0x96D342
    milk, jam, gold = 0xFFF5DC, 0xCB103C, (0xE6AD41, .26, .56)
    # WorldArt's butter runs from x=-400 to 400 with a 350 half-depth.
    # Wrap past the bevel and turn the loose paper edge back on itself.
    def fold(x, lift):
        return [Vector((x,y,z)) for y,z in [
            (-342, 42), (-355-lift, 68), (-355-lift, 261), (-345-lift, 279+lift),
            (-320, 290+lift), (320, 290+lift), (345+lift, 279+lift),
            (355+lift, 261), (355+lift, 68), (342, 42)]]

    # Open underside against the porcelain. The bands share all fold lines.
    bands = [(66, -14), (62, 3), (76, 6), (88, 2), (99, 0),
             (364, 0), (375, 0), (397, -2), (406, -12)]
    for i, mat in enumerate([gold, gold, lake, milk, sky, milk, lake, lake]):
        a, b = fold(*bands[i]), fold(*bands[i+1])
        for j in range(len(a)-1):
            table.tile(mat, [a[j], b[j], b[j+1], a[j+1]])

    # Two side flaps, then the upper and lower triangles on the short end.
    end = fold(*bands[-1])
    for p,q in zip(end, end[1:]+end[:1]):
        table.tile(lake, [p, X*408+Z*161, q])
    for i, tip, mat in [(1, 175, sky), (2, 148, milk)]:
        ends = (end[1], end[-2]) if i == 1 else (end[-3], end[2])
        table.tile(mat, [*ends, Vector((410 if i == 1 else 415, 0, tip))])
    # Wax seal where the two folds meet.
    seal = X*414+Z*165
    table.loft(gold, [ring(seal-X*4, Y*75, Z*51, 16),
                      ring(seal+X*4, Y*70, Z*47, 16), [seal+X*5]])
    heart = [(0, -31), (24, -16), (46, 2), (45, 17), (32, 25), (16, 25), (0, 16)]
    outline = heart+[(-y,z) for y,z in reversed(heart[1:-1])]
    table.loft(jam, [[seal+X*5+Y*y+Z*z for y,z in outline], [seal+X*12]])

    # A miniature landscape in layers of cut paper, upright from the
    # sealed end of the pat. Compensate for WorldArt's 88 by 60 scale.
    def on_top(x, y, h):
        return Vector((231-y, x*88/60, 290+h))

    def panel(mat, h, outline):
        table.tile(mat, [on_top(x,y,h) for x,y in outline])

    def peak(x, y, r, h):
        panel(lake, h, [(x-r,y), (x+r,y), (x,y+r*1.25)])
        panel(milk, h+2, [(x-r*.43,y+r*.74), (x-r*.14,y+r*.87),
                          (x+r*.1,y+r*.69), (x+r*.26,y+r*.84),
                          (x+r*.46,y+r*.72), (x,y+r*1.27)])

    sun = on_top(116, 73, 2)
    table.loft(0xFFBD24, [ring(sun, Y*56, -X*38, 22),
                          ring(sun+Z*5, Y*49, -X*33, 22), [sun+Z*9]])
    for a in angles(10):
        u, v = Y*(88/60)*cos(a)-X*sin(a), -Y*(88/60)*sin(a)-X*cos(a)
        table.tile(milk, [sun+u*43-v*3, sun+u*54, sun+u*43+v*3])
    peak(-81, -40, 125, 3)
    peak(35, -56, 111, 7)
    for mat, h, levels in [(0x2BAB76, 12, [1, -15, -52, -32, -21, -5, 0]),
                           (grass, 15, [-50, -44, -53, -69, -84, -75, -55])]:
        for i,(a,b) in enumerate(zip(levels, levels[1:])):
            x = -216+i*72
            panel(mat, h, [(x,-132),(x+72,-132),(x+72,b),(x,a)])
    panel(milk, 18, [(-68,-93),(32,-93),(32,-25),(-18,14),(-68,-25)])
    panel(milk, 18, [(8,-18),(24,-18),(24,13),(8,13)])
    panel(jam, 21, [(-91,-32),(55,-32),(-18,26)])
    panel(jam, 21, [(5,9),(27,9),(27,17),(5,17)])
    panel(spruce, 21, [(-43,-93),(-15,-93),(-15,-52),(-43,-52)])
    panel(lake, 21, [(1,-73),(22,-73),(22,-52),(1,-52)])
    for x, y in [(-104,-86), (-83,-107), (54,-102), (125,-94), (184,-77)]:
        p = on_top(x,y,18)
        table.loft(milk, [ring(p, Y*8, -X*6, 6), [p+Z*2]])
    for x,y,size in [(-136,-71,32),(90,-90,34),(154,-75,22)]:
        for j in range(2):
            r = size*(1-.26*j)
            base = y+j*size
            panel(spruce, 18+j*2, [(x-r,base),(x+r,base),(x,base+2.3*r)])

    # Daisies on the two long faces are visible from cockpit height.
    for sign in (-1,1):
        out = Y*sign
        for x in (150, 231, 312):
            p = X*x+out*357+Z*166
            size = 61 if x == 231 else 39
            petals = [p+(X*cos(t)-sign*Z*sin(t))*(size*(.79+.21*cos(6*t)))
                      for t in angles(24)]
            table.loft(milk, [petals, [p+out*9]])
            table.loft(0xFFBD24, [ring(p+out*7, X*size*.36, -sign*Z*size*.36, 10),
                                 [p+out*16]])
