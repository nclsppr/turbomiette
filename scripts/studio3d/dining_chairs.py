"""Bentwood crests and fruit inlays over KitchenArt's six dining chairs."""
from math import cos, sin

from mathutils import Vector
from outdoor_mesh import X, Y, Z, angles, ring, soft_rectangle


def enamel(rgb):
    return rgb, .43, 0


maple, honey, oak, toast = map(enamel, (0xF7BA6E, 0xE99848, 0xAE572A, 0x703427))
gold, cream = map(enamel, (0xFFCC52, 0xFFF4CA))
lemon, sky, pink = map(enamel, (0xFFE43B, 0x19D9F4, 0xFF2FA8))
green, mint, red, cherry = map(enamel, (0x057E61, 0x63C351, 0xFC343A, 0xC31146))


def leaf(scene, paint, start, end, width, normal):
    """Two facets along a raised midrib."""
    middle = (start + end) * .5
    side = normal.cross(end - start).normalized() * width
    tip = middle + normal * 4
    foot = middle - normal * 6
    edge = [start, middle-side, end, middle+side]
    for i in range(4):
        scene.tile(paint, [edge[i-1], edge[i], tip])
        scene.tile(paint, [edge[i], edge[i-1], foot])


def fruit(scene, center, u, n, color):
    def at(x, z, relief):
        return center + u*x + Z*z + n*relief

    def sprig(x, z, h):
        stem = at(x, z, h)
        leaf(scene, green, stem, at(x-31, z+15, h+2), 10, n)
        leaf(scene, mint, stem, at(x+22, z+21, h+2), 9, n)

    if color == lemon:
        c = at(0, -7, 0)
        scene.lathe(honey, c, [(42, -2), (44, 6), (42, 10), (0, 10)], 20, n)
        scene.lathe(cream, c, [(37, 10), (37, 13), (0, 13)], 20, n)
        def spoke(r, t):
            return c + (u*cos(t) + Z*sin(t))*r + n*15

        for a in angles(8):
            pulp = [spoke(6, a), spoke(32, a-.34), spoke(34, a), spoke(32, a+.34)]
            scene.loft(lemon, [[p - n*3 for p in pulp], pulp])
            scene.tile(lemon, pulp)
        sprig(3, 30, 9)
    elif color == sky:
        for side, paint in [(-1, cherry), (1, red)]:
            x, z = 22*side, -16-4*side
            scene.cord(green, [at(x, z, 2), at(16*side, 13, 5), at(5, 33, 6)], 3.4, 5, n)
            scene.lathe(paint, at(x, z, 0), [(21, -2), (23, 7), (19, 15), (11, 19), (0, 20)], 12, n)
            scene.lathe(cream, at(x-8, z+8, 0), [(4, 16), (4, 20), (0, 21)], 6, n)
        sprig(5, 32, 7)
    else:
        berry = [(0,-44), (16,-35), (30,-18), (36,2), (34,16), (23,25), (0,27),
                 (-23,25), (-34,16), (-36,2), (-30,-18), (-16,-35)]
        shape = [[at(x*r, z*r, h) for x,z in berry]
                 for r,h in [(1, -2), (1, 7), (.87, 13), (.6, 18)]]
        scene.loft(red, shape + [[at(0, 0, 20)]])
        for x,z in [(-19,6), (0,8), (19,6), (-11,-10), (11,-10), (0,-25)]:
            scene.loft(lemon, [ring(at(x,z,h), u*3, Z*5, 6) for h in (14,21)] + [[at(x,z,22)]])
        sprig(0, 22, 13)
        leaf(scene, green, at(0, 39, 13), at(0, 10, 22), 9, n)


def backrest(scene, base, u, n, color):
    # The existing rectangular back is 32 mm thick, centred at 210.7 mm
    # behind the seat. Keep the wood grain visible on both faces.
    rail = base - n*210.7
    profile = [(0,151), (35,148), (60,141), (96,124), (126,117),
               (189,115), (205,113), (216,104), (218,92)]
    arch = [(-x, z) for x,z in reversed(profile[1:])] + profile
    sections = [[rail + u*x + n*d + Z*level for d,level in
                 [(-21,83), (-21,z-5), (-15,z), (15,z), (21,z-5), (21,83)]]
                for x,z in arch]
    scene.loft(honey, [[rail-u*218 + Z*85]] + sections + [[rail+u*218 + Z*85]])
    # Inlaid strip and the front lip follow the same bent rail.
    trim = [[rail + u*x + Z*(z-k) + n*d for k,d in [(11,20), (5,20), (6,23), (10,23)]]
            for x,z in arch[1:-1]]
    ends = rail + Z*85 + n*19
    scene.loft(maple, [[ends-u*218]] + trim + [[ends+u*218]])
    for side in (-1, 1):
        edge = rail + u*(side*211)
        scene.lathe(honey, edge, [(0,-62), (9,-62), (11,-57), (11,91), (0,91)], 8)
        pin = rail + u*(side*176) + Z*45
        scene.lathe(toast, pin, [(12, 16), (13, 23), (0, 23)], 8, n)
        scene.lathe(gold, pin, [(9, 23), (8, 28), (0, 30)], 8, n)
        # A wheat ear carved into the original panel on either side of the fruit.
        def stalk(t):
            return rail + n*18 + u*(side*(85+t*62)) + Z*(10+36*t+12*t*t)
        scene.cord(oak, [stalk(t) for t in (0,.35,.65,1)], 2.5, 4, n)
        for t in (0,.3,.6):
            root = stalk(t)
            leaf(scene, honey, root, root + Z*27 + u*side*4, 7, n)
            leaf(scene, oak, root, root - Z*2 + u*side*28, 6, n)
        leaf(scene, honey, stalk(.86), stalk(1.13), 6, n)

    pendant = rail + Z*49 + n*19
    # The enamel insert closes the front of the wood ring.
    scene.lathe(toast, pendant, [(80,-5), (82,1), (79,5)], 24, n)
    scene.lathe(color, pendant, [(79,5), (76,8), (66,8)], 24, n)
    scene.lathe(cream, pendant, [(68,8), (65,10), (0,10)], 24, n)
    fruit(scene, pendant + n*10, u, n, color)


def cushion(scene, base, u, n, color):
    c = base + n*5 - Z*290
    # Preserve the original woven fabric between the buttons and edge piping.
    loop = [c + u*x + n*y for x,y in soft_rectangle(197, 192, 19, 3)]
    scene.cord(cream, loop, 4, 4, Z, closed=True)
    for side in (-1, 1):
        for end in (-1, 1):
            button = c + u*(side*99) + n*(end*95)
            scene.lathe(cream, button, [(11,-2), (10,3), (0,3)], 6)
            scene.lathe(color, button, [(7,3), (0,5)], 6)
        # Ferrules beside the crossbar, aligned to the original slanted uprights.
        post = base + u*(176*side) - n*199 - Z*125
        scene.lathe(oak, post, [(17,-12), (20,-9), (20,9), (17,12)], 8)
        scene.lathe(gold, post, [(19,-5), (22,-3), (22,3), (19,5)], 8)


def add_chairs(scene):
    # KitchenLayout.chairCenters and KitchenArt's seat colours. n points
    # from each backrest to the table, u is right as seen from the course.
    for x,y,n,color in [(560,-360,Y,lemon), (1830,-360,Y,sky),
                        (560,1460,-Y,pink), (1830,1460,-Y,lemon),
                        (-370,550,X,sky), (2770,550,-X,pink)]:
        u = Z.cross(n)
        base = Vector((x,y,0))
        backrest(scene, base, u, n, color)
        cushion(scene, base, u, n, color)
