"""Dodo Rodéo dollhouse. All dimensions in millimetres, local to houseCenter."""

from math import cos, pi, sin

from outdoor_mesh import X, Y, Z, angles


cream, honey, gold = 0xFFFCF5, 0xFFDD91, 0xFFB32D
ink, plum, violet, mauve = 0x30214E, 0x76419D, 0xAC80DD, 0xE6C6F2
pink, blush, coral, mint = 0xEF4C91, 0xFF99BC, 0xF9585E, 0x25CBC1
night, sky, ginger = 0x343189, 0x67CFF3, 0xED7639


def roof(scene, c, side):
    # The old laths reach 4.4 mm above the pitched panels. Close the two
    # skins against the white ridge, inside BedroomArt's existing overhang.
    # Each 120 x 58 swatch carries three staggered rows of three shingles.
    paint = 0x8D69D3 if side < 0 else 0xB664BA
    vertices, faces = scene.parts[paint]
    chart = scene.canopies.setdefault(id(faces), {})
    at = lambda s, y, rise: c+side*(X*(325*s)+Y*y)+Z*(600-160*s+rise)
    for row in range(9):
        # A rolled lip with a short shaded return below each row.
        s = row/9
        outer = (row+1)/9
        for segment in range(2):
            y = 202*(segment-1)
            strip = []
            for slope, height in [(s, 5), (outer, 8), (outer, 5)]:
                strip.append(len(vertices))
                vertices.extend(at(slope, y+202*i/8, height) for i in range(9))
            v = (row % 3)/3
            for a,b,lo,hi in [(strip[0],strip[1],v,v+.31),
                              (strip[1],strip[2],v+.31,v+1/3)]:
                for i in range(8):
                    # The upper edge belongs to the next tile. Leave an
                    # independent coordinate at the seam even on a shared vertex.
                    u0, u1 = i/8, (i+1)/8
                    chart[len(faces)] = [(u0,hi),(u1,hi),(u1,lo),(u0,lo)]
                    faces.append((b+i,b+i+1,a+i+1,a+i))
        # End grain and binding along both rakes.
        for sign in (-1, 1):
            edge = [at(t, 202*sign, z) for t,z in [(s,0),(outer,0),(outer,8),(s,5)]]
            scene.tile(plum, edge[::-sign])
    for sign in (-1, 1):
        edge = [at(t, 200*sign, z) for t,z in [(0,2),(.993,10)]]
        scene.cord(cream,edge,4.5,6,Y)
    scene.tile(plum,[at(1,y,z) for y,z in [(-202,0),(202,0),(202,5),(-202,5)]])


class Inlay:
    """Stack thin cut-outs on the four vertical faces, as on a wooden toy."""
    def __init__(self, scene, origin, normal):
        self.scene = scene
        self.origin = origin
        self.normal = normal
        self.u = Z.cross(normal)

    def at(self, x, z, h):
        return self.origin + self.u*x + Z*z + self.normal*h

    def patch(self, color, points, h, depth=0):
        if sum(x*b-z*a for (x,z),(a,b) in zip(points,points[1:]+points[:1])) < 0:
            points = points[::-1]
        edge = [self.at(x,z,h) for x,z in points]
        if depth:
            self.scene.loft(color, [[p-self.normal*depth for p in edge],edge])
        self.scene.tile(color, edge)

    def oval(self, color, x, z, a, b, h, depth=0, tilt=0, steps=12):
        self.patch(color, [(x+a*cos(t)+tilt*sin(t),z+b*sin(t)) for t in angles(steps)],h,depth)

    def glint(self, color, x, z, r, h):
        self.patch(color, [(x+a*r,z+b*r) for a,b in [
            (-1,0),(-.24,.24),(0,1.3),(.24,.24),(1,0),(.24,-.24),(0,-1.3),(-.24,-.24)]],h)


def night_window(scene, c, side):
    """A curled fox on the east side, a little rabbit towards the toy chest."""
    n = X*side
    w = Inlay(scene,c+n*300,n)
    fox = side > 0
    cloth = pink if fox else mint

    def arch(r, bottom):
        return [(-r,bottom),(r,bottom)]+[(r*cos(i*pi/16),247+r*sin(i*pi/16)) for i in range(17)]

    w.patch(plum,arch(148,52),5,7)
    w.patch(cream,arch(142,58),8,3)
    w.patch(gold,arch(129,68),9)
    w.patch(night,arch(124,70),10)
    # The waxing moon is a strip so its two tips meet without a fan crossing the sky.
    def limb(j,r):
        t = j*pi/12
        return (54 if fox else 33)+r*sin(t)+14*cos(t),(302 if fox else 318)+35*cos(t)
    for i in range(12):
        segment = [limb(i,-40),limb(i+1,-40),limb(i+1,-20),limb(i,-20)]
        if i == 0:
            segment.pop(0)
        if i == 11:
            segment.pop(2)
        w.patch(honey,segment,11)
    for i,(x,z,r) in enumerate([(-77,296,12),(-34,333,7),(-21,280,8),(-6,351,5),
                                 (84,277,6),(64,229,11),(-85,241,6),(11,242,5)]):
        w.glint(honey if i%2 else cream,x,z,r,11)
    # Folded drapes and brass tiebacks stay clear of the animal's ears.
    for s in (-1,1):
        w.patch(cloth,[(s*x,z) for x,z in [(124,251),(119,282),(98,240),(109,177),
                                            (93,97),(124,87)]],12,3)
        w.patch(cream,[(s*x,z) for x,z in [(105,229),(115,180),(106,130),(119,180)]],13)
        w.oval(gold,s*114,177,13,5,14,steps=8)
    # Ears and face. The snout nestles in the curled tail or the pillow.
    if fox:
        for s in (-1,1):
            w.patch(ginger,[(s*x, z) for x,z in [(17,204),(55,254),(65,231),(60,180)]],13,3)
            w.patch(blush,[(s*x,z) for x,z in [(34,211),(53,240),(57,205)]],14)
        w.oval(ginger,0,176,74,51,15,4,steps=20)
        for s in (-1,1):
            w.patch(cream,[(s*x,z) for x,z in [
                (0,158),(25,178),(57,187),(73,181),(67,156),(37,132),(0,125)]],16)
        w.patch(ink,[(-9,166),(9,166),(8,160),(0,155),(-8,160)],17)
    else:
        for s in (-1,1):
            w.oval(cream,s*34,230,20,58,13,3,10*s)
            w.oval(blush,s*34,239,10,38,14,tilt=7*s)
        w.oval(cream,0,172,71,53,15,4,steps=20)
        w.patch(pink,[(-7,169),(7,169),(0,161)],17)
        w.oval(coral,-40,211,17,9,18,3,tilt=4)
        w.oval(coral,-36,225,14,9,18,4,tilt=-5)
        w.oval(honey,-35,217,6,6,19,steps=8)
    for s in (-1,1):
        w.patch(ink,[(s*x,z) for x,z in [
            (15,184),(21,178),(31,177),(40,180),(44,185),(40,174),(31,171),(21,173)]],17)
        w.oval(blush,s*48,164,11,6,17)
        if not fox:
            for z in (-1,1):
                w.patch(honey,[(s*x,156+z*y) for x,y in [(53,0),(80,7),(80,10),(53,3)]],18)
    if fox:
        w.patch(0xC44E2C,[(-86,100),(-57,123),(11,121),(69,151),(75,171),
                           (96,157),(101,119),(80,90),(12,81),(-69,91)],18,5)
        w.oval(ginger,32,121,66,27,19,tilt=21,steps=16)
        w.patch(cream,[(-87,100),(-62,127),(-41,134),(-6,134),(-19,123),
                       (0,122),(-18,111),(-2,104),(-26,95),(-64,92)],20)
    else:
        w.oval(violet,0,113,104,32,17,5,steps=20)
        for s in (-1,1):
            w.oval(cream,45*s,134,18,12,20,5)
            w.glint(honey,s*21,110,8,19)
            for x in (39,48):
                w.oval(blush,s*x,128,1.6,4,21,steps=6)
    for col, bottom, top, width, h in [(plum,44,72,153,16),(gold,64,93,157,21),(honey,84,95,157,23)]:
        w.patch(col,[(-width,bottom),(width,bottom),(width,top),(-width,top)],h,h-4)
    for x in (-135,-100,-65,65,100,135):
        w.oval(cream,x,75,4,4,22,steps=6)
    w.glint(plum,0,75,7,22)


def kitten_clock(scene, c, side):
    # Use the original clock pin as a nose. Keep the paws and whiskers
    # clear of the hour marks, and both hands visible on the dial.
    n = Y*side
    face = Inlay(scene,c+n*187+Z*504,n)
    for s in (-1,1):
        face.patch(plum,[(s*x,z) for x,z in [(12,41),(44,59),(50,54),(49,12)]],3,5)
        face.patch(blush,[(s*x,z) for x,z in [(24,42),(42,53),(43,26)]],4)
        face.oval(ink,s*15,11,4,5.5,10,steps=10)
        face.oval(cream,s*15-1,13,1.6,1.6,11,steps=6)
        face.oval(blush,s*22,2,5,3,10,steps=8)
        face.patch(ink,[(s*x,z) for x,z in [(0,-2),(4,-6),(9,-5),(6,-8),(3,-8),(0,-6)]],10)
        for h in (-1,1):
            face.patch(plum,[(s*x,z*h) for x,z in [(43,3),(72,11),(72,14),(43,7)]],6)
        face.oval(plum,29*s,-39,17,12,8,9)
        face.oval(cream,29*s,-39,14,9,9)
        for x in (25,33):
            face.oval(blush,s*x,-44,1.5,3,10,steps=6)


def bunting(scene, c, side):
    # Cut felt pennants on a single sagging ribbon above the entry.
    wall = Inlay(scene,c+Y*side*185,Y*side)
    def sag(x):
        return 282+.004*x*x
    for i,col in enumerate([pink,honey,violet,cream,mint,blush,gold]):
        a = 28*i-98
        b = a+28
        wall.patch(plum,[(a,sag(a)),(b,sag(b)),(b,sag(b)+4),(a,sag(a)+4)],2)
        wall.patch(col,[(a+2,sag(a)),(b-2,sag(b)),(a+14,sag(a+14)-28)],3,4)
    for s in (-1,1):
        wall.oval(gold,s*98,sag(98),6,6,4,6,steps=8)


def decorate(scene, c):
    for side in (-1, 1):
        roof(scene, c, side)
        night_window(scene, c, side)
        kitten_clock(scene, c, side)
        bunting(scene, c, side)
    scene.lathe(honey,c+Z*601,[(0,-205),(5,-205),(5,205),(0,205)],10,Y)
