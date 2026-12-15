"""Piped shortbread decorations in the same units as the kitchen props."""
from math import cos, sin

from outdoor_mesh import X, Y, Z, ring

crust, dough, honey = 0xAE4A1A, 0xF3A43D, 0xDA7826
vanilla, pink, blush = (0xFFEFCD, .34, 0), (0xFF7794, .32, 0), (0xF54666, .32, 0)
cocoa, mint, white = (0x38192A, .32, 0), (0x06AD9E, .32, 0), 0xFFFCEC


def heart(table, center, right, up, color, scale):
    """A small piped heart with a rolled edge. The notch clears the centre."""
    half = [(0, -1), (.69, -.36), (.95, .1), (.93, .53), (.67, .8),
            (.34, .81), (.13, .69), (0, .52)]
    shape = half + [(-x, y) for x, y in reversed(half[1:-1])]
    front = right.cross(up)
    table.loft(color, [[center+scale*(right*x*r+up*y*r+front*d) for x, y in shape]
                       for r, d in [(1, -.06), (.97, .16), (.8, .29)]]
               + [[center+front*(.35*scale)]])


def biscuit(table, rabbit):
    # The long side of the table is driven in opposite directions. The
    # rabbit greets drivers before the first bridge, the bear on the return.
    a = -2.60 if rabbit else 1.18
    n = X*cos(a)+Y*sin(a)
    u = Z.cross(n)
    origin = -X*70+n*310+Z*781

    def point(x, z, depth):
        return origin+u*x+Z*z+n*depth

    def drop(mat, x, z, depth, width, height, rise, count=10, tilt=0):
        # Glaze flows onto a surface, no hidden back hemisphere.
        p = point(x, z, depth)
        w = (u*cos(tilt)+Z*sin(tilt))*width
        h = (Z*cos(tilt)-u*sin(tilt))*height
        table.loft(mat, [ring(p, w, h, count),
                         ring(p+n*(rise*.74), w*.78, h*.78, count), [p+n*rise]])

    def cookie(x, z, width, height, tilt, depth, count, color):
        p = point(x, z, depth)
        w = (u*cos(tilt)+Z*sin(tilt))*width
        h = (Z*cos(tilt)-u*sin(tilt))*height

        def rim(r, d):
            return ring(p+n*d, w*r, h*r, count)

        table.loft(crust, [[p-n*34], rim(.85, -34), rim(.98, -27), rim(1, 10)])
        table.loft(dough, [rim(1, 10), rim(.97, 24), rim(.9, 29), [p+n*29]])
        table.loft(color, [rim(.85, 28), rim(.82, 36), rim(.72, 39), [p+n*41]])

    filling = vanilla if rabbit else honey
    for side in (-1, 1):
        if rabbit:
            tilt = .44 if side < 0 else -.14
            x, z = side*62, 152 if side < 0 else 161
            cookie(x, z, 39, 104, tilt, -9, 14, vanilla)
            drop(pink, x, z+6, 29, 19, 65, 8, 12, tilt)
        else:
            cookie(side*97, 91, 54, 53, 0, -14, 14, honey)
            drop(cocoa, side*97, 91, 24, 29, 28, 7)
    cookie(0, 0, 145, 121, 0, 0, 24, filling)

    # A tiny dedication to Malia and Pampy, only visible from the other
    # side of the table. Reverse the tangent to read the initials upright.
    heart(table, point(0, 0, -33), -u, Z, vanilla, 86)
    letter = ([(-27, -23), (-27, 24), (0, -6), (27, 24), (27, -23)] if rabbit
              else [(-17, -25), (-17, 25), (10, 25), (21, 19),
                    (24, 10), (20, 0), (10, -5), (-17, -5)])
    table.cord(mint if rabbit else blush,
               [point(-x, z+3, -63.5) for x, z in letter], 6.5, 5, -n)

    # Dark chocolate eyes with white sugar pearls, two rosy cheeks and
    # a double curve of chocolate across the vanilla muzzle.
    if not rabbit:
        drop(vanilla, 0, -28, 38, 56, 42, 13, 16)
    for s in (-1, 1):
        drop(cocoa, s*62, 6, 38, 14, 19, 11, 12)
        drop(white, s*62-3, 12, 47, 5, 5, 4, 7)
        drop(pink, s*82, -23, 38, 19, 10, 6)
        depth = 44 if rabbit else 53
        table.cord(cocoa, [point(s*x, z, depth) for x, z in
                           [(0, -25), (5, -34), (12, -37), (20, -36), (25, -31)]], 4, 5, n)
        # Fingers wrap the outer edge of the cup. The baked side reaches
        # down to the rolled lip at radius 321, height 642 in WorldArt.
        cookie(s*80, -125, 43, 39, -s*.24, 47, 12, filling)
        for dx in (-8, 8):
            drop(crust, s*80+dx, -139, 85, 2.5, 7, 4, 6)
    drop(blush if rabbit else cocoa, 0, -19, 40 if rabbit else 50, 16, 11, 9)
    # Ribbon and sugar heart between the paws.
    for s in (-1, 1):
        drop(mint if rabbit else blush, s*24, -97, 32, 20, 16, 21, 9, s*.32)
    heart(table, point(0, -96, 49), u, Z, blush if rabbit else vanilla, 17)


def sugar_smile(table, wink):
    # The race passes in front of the spoon, along local -Y. Set the
    # chocolate into the sugar face (455) within the original half-width.
    def point(x, z, d=458):
        return X*x-Y*d+Z*z

    def icing(mat, p, rx, rz, rise, count):
        table.loft(mat, [ring(p, X*rx, Z*rz, count),
                         ring(p-Y*(rise*.76), X*(rx*.83), Z*(rz*.83), count), [p-Y*rise]])

    for sign in (-1, 1):
        x = sign*181
        if wink and sign == 1:
            table.cord(cocoa, [point(x+dx, z) for dx, z in
                       [(64, 544), (9, 518), (-39, 487), (13, 482), (64, 470)]], 17, 5, Y)
        else:
            icing(cocoa, point(x, 497, 451), 56, 76, 24, 12)
            icing(white, point(x-12, 525, 469), 17, 19, 9, 7)
        icing(pink, point(sign*257, 385, 450), 68, 35, 20, 10)
    table.cord(cocoa, [point(x, z) for x, z in
               [(-81, 394), (-59, 359), (-29, 342), (0, 337),
                (29, 342), (59, 359), (81, 394)]], 16, 5, Y)
