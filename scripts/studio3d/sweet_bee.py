"""Matching honey-pot knob and hand-rolled marzipan bee, in millimetres."""
from outdoor_mesh import Z, ring


def bee(scene, base, front, scale=1, *, sugar=False):
    right = Z.cross(front)
    r, f, up = right*scale, front*scale, Z*scale
    cocoa, gold, coral, tip = 0x392740, 0xFFDF42, 0xFFA38A, 0xFFAA22
    wing, white = 0x79CFCC, 0xFFFEF0
    if sugar:
        cocoa, gold, tip = (0x3D1C2B, .27, 0), 0xFFDE56, 0xFF994C
        wing, white = 0x87DDEC, 0xFFFFFF

    def p(x, y, h):
        return base+r*x+f*y+up*h

    def dot(side, color, x, y, h, width, height, depth):
        center = p(x*side, y, h)
        normal = (r*(x*side)+f*(y-4)+up*((h-57)*1.4)).normalized()
        across = Z.cross(normal).normalized()
        edge = ring(center, across*(width*scale), normal.cross(across)*(height*scale), 7)
        scene.loft(color, [[center-normal*(3*scale)], edge, [center+normal*(depth*scale)]])

    # Adjacent bands share the same contour. The bottom sits in the lid.
    bands = [ring(p(0, 0, h), r*a, -f*b, 10) for h, a, b in
             [(0, 14, 12), (9, 23, 20), (17, 26, 23), (26, 26, 23),
              (34, 22, 20), (40, 16, 15)]]
    for tint, lo, hi in zip((gold, cocoa, gold, cocoa, gold), bands, bands[1:]):
        scene.loft(tint, [lo, hi])

    scene.bead(gold, p(0, 4, 57), (32*scale, 32*scale, 27*scale), 12, 6)
    for side in (-1, 1):
        # Raised chocolate eyes, pin lights and little dabs of blush.
        dot(side, cocoa, 12, 32.9, 58, 5.3, 6.7, 3.2)
        dot(side, white, 12-side, 35.2, 60, 1.65, 1.7, 1.25)
        dot(side, coral, 19, 26.2, 48, 5.6, 3.3, 2.3)

        end = p(23*side, 5, 98 if side == 1 or not sugar else 94)
        scene.cord(cocoa, [p(10*side, 3, 79), p(15*side, 3, 93), end],
                   1.8*scale, 4, front)
        scene.bead(tip, end, (5*scale,)*3, 5, 3)

        # Fold the confection's wings down, away from the nearby toast.
        rise = 0 if sugar else 11
        scene.loft(wing, [[p(13*side, -7, 21)],
                          ring(p(34*side, -12, 32+rise*.5), up*14, f*(side*7), 7),
                          ring(p(47*side, -12, 40+rise), up*15, f*(side*7), 7),
                          ring(p(56*side, -12, 43+rise), up*10, f*(side*5), 7),
                          [p(59*side, -12, 44+rise)]])
        # A smaller, paler lobe nestles below each forewing.
        scene.loft(0xC5EBE3, [[p(16*side, -10, 24)],
                              ring(p(32*side, -13, 20), up*10, f*(side*6), 6),
                              ring(p(40*side, -13, 20), up*8, f*(side*5), 6),
                              [p(44*side, -13, 20)]])
    scene.cord(cocoa, [p(-5, 33, 50), p(-2, 33.5, 47), p(2, 33.5, 47),
                       p(5, 33, 50)], 1.45*scale, 4, front)
