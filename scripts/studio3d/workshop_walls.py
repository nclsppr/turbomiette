"""Cockpit trim and enamel illustrations for the workshop. Absolute Core mm."""
import sys
from pathlib import Path
from math import cos, sin, tan, tau

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, angles, soft_rectangle
from flight_panels import flight_panels

parts = Set('workshop-walls')
chrome = (0xC1D5DD, .28, .64)
pewter = (0x607991, .42, .38)
brass = (0xEEAE51, .33, .38)
navy, ink, denim, blue = 0x233956, 0x15243A, 0x385C83, 0x2566D4
cream, lemon, amber, coral, cherry = 0xFFF4D7, 0xFFDE55, 0xFFA537, 0xFF613D, 0xB63336
mint, sea, sky, cloud = 0x80EBDA, 0x168998, 0x87CFED, 0xE2F8FF


class Wall:
    """Horizontal positions run from left to right when facing the wall."""
    def __init__(self, base, right):
        self.base = base
        self.right = right
        self.normal = right.cross(Z)

    def point(self, x, z, depth):
        return self.base + self.right*x + Z*z + self.normal*depth

    def shape(self, mat, depth, points):
        parts.tile(mat, [self.point(x, z, depth) for x, z in points])

    def panel(self, mat, x, z, back, front, w, h, r=0, *, flush=False):
        # Separate face vertices keep reflected highlights on the lip.
        # Clip the tiny corners of the steel straps and vent slats once.
        steps = 1 if r <= 6 and back < front else 2
        outline = list(soft_rectangle(w/2, h/2, r, steps)) if r else [
            (-w/2,-h/2), (w/2,-h/2), (w/2,h/2), (-w/2,h/2)]

        def section(d, inset=0):
            return [self.point(x+u*(1-2*inset/w), z+v*(1-2*inset/h), d)
                    for u, v in outline]

        bevel = min(3, r/3, (front-back)*.4)
        if back < front:
            rows = [section(back), section(front-bevel)]
            if bevel:
                rows.append(section(front, bevel))
            parts.loft(mat, rows)
            # A wall or a larger solid panel already seals a flush mount.
            if back > 0 and not flush:
                parts.tile(mat, rows[0][::-1])
        parts.tile(mat, section(front, bevel))

    def paint(self, mat, x, z, d, w, h, r=0):
        self.panel(mat, x, z, d, d, w, h, r)

    def disk(self, mat, x, z, depth, r, count=32):
        self.shape(mat, depth, [(x+r*cos(a), z+r*sin(a)) for a in angles(count)])

    def knob(self, mat, x, z, d, profile, n=20):
        parts.lathe(mat, self.point(x,z,d), profile, n, self.normal)

    def screw(self, x, z, d):
        self.knob(chrome, x, z, d, [(8,0),(6,5),(0,5)], 6)
        self.paint(navy, x, z, d+6, 8, 2)

    def tube(self, mat, path, depth, radius, steps=8):
        parts.cord(mat, [self.point(x,z,depth) for x,z in path],
                   radius, steps, self.normal)


north = Wall(Y*4600, X)
south = Wall(X*3800, -X)
east = Wall(X*3800 + Y*4600, -Y)
west = Wall(X*0, Y)


def baseboard(wall, start, end):
    center = (start+end)/2
    length = end-start
    wall.panel(navy, center, 18, 12, 19, length, 30)
    wall.panel(pewter, center, 126, 8, 21, length, 15)
    wall.paint(chrome, center, 129, 22, length, 4)
    wall.paint(cream, center, 105, 17, length, 9)
    wall.paint(sky, center, 93, 17, length, 5)
    for x in range(start+170, end-40, 710):
        wall.panel(denim, x, 66, 14, 20, 32, 116, 5)
        wall.screw(x, 65, 20)


baseboard(north, 22, 3778)
baseboard(south, 22, 3778)
baseboard(east, 22, 4578)
baseboard(west, 2200, 4578)


def flying_wheel(w, x, z):
    # Three swept feathers on each side of a whitewall tyre, below the bench.
    for sign in (-1, 1):
        for i, color in enumerate((cream, lemon, coral)):
            tip, h = 525-78*i, 136-81*i
            for pad, d, fill in ((13,15,navy), (0,20,color)):
                shape = [(132,h-89-pad), (tip-56,h-60-pad),
                         (tip+pad,h+pad), (132,h-26+pad)]
                outline = [(x+sign*u,z+v) for u,v in shape[::sign]]
                if pad:
                    parts.loft(fill, [[w.point(a,b,h) for a,b in outline]
                                      for h in (0,d+i)])
                w.shape(fill, d+i, outline)
    w.knob(brass, x,z,0, [(202,0),(202,24),(195,31),(0,31)], 48)
    w.knob(ink, x,z,30, [(186,0),(183,8),(173,11),(0,11)], 48)
    for radius, color, depth in [(164,cream,43), (146,blue,45), (129,navy,47)]:
        w.disk(color, x,z,depth,radius,48)
    for a in angles(10):
        w.disk(mint, x+114*cos(a), z+114*sin(a), 49, 6, 8)
    for dx,dz,d,c in ((-6,-6,51,cherry), (0,0,53,lemon)):
        w.shape(c,d,[(x+dx+u,z+dz+v) for u,v in [
            (-84,-13),(-14,-13),(-49,-104),(86,16),(15,16),(49,96),(0,96)]])
    w.shape(cream,55,[(x-65,z-3),(x+22,z+84),(x+3,z+84)])


def grille(w,x,z):
    w.panel(pewter,x,z,0,19,254,320,24)
    w.panel(chrome,x,z,19,26,242,308,20,flush=True)
    w.paint(navy,x,z,27,186,248,13)
    for i in range(-3,4):
        h = z+34*i
        w.panel(pewter,x,h,26,42,188,21,6,flush=True)
        w.paint(chrome,x,h-5,43,182,6)
    for a in (-1,1):
        for b in (-1,1):
            w.screw(x+97*a,z+128*b,26)


flying_wheel(north,2300,416)
grille(north,1540,400)
grille(north,3060,400)

# Screen print one diagonal sweep across all thirteen ribs. Keep the
# gaps and bevels clear so that it still reads as a heater from the side.
def racing_stripe(x):
    for low, high, color in [(-71,-56,navy),(-49,-23,coral),(-23,6,amber),
                             (6,24,lemon),(31,66,denim)]:
        north.shape(color,100,[(u,520 + .23*(u-435) + v)
                               for u,v in [(x-23,low),(x+23,low),(x+23,high),(x-23,high)]])


def spanner_badge(w,x,z):
    # Brass trim and four slotted rivets hold a pressed enamel roundel.
    w.knob(navy,x,z,98,[(133,0),(133,9),(130,13),(0,13)],36)
    w.knob(brass,x,z,110,[(126,0),(126,8),(122,11),(0,11)],36)
    w.disk(cream,x,z,122,115,36)
    w.disk(blue,x,z,123,109,36)
    w.disk(navy,x,z,124,97,36)
    for i in (-1,1):
        for j in (-1,1):
            w.screw(x+74*i,z+74*j,124)

    # A combination spanner with a punched hex socket and an open jaw.
    def at(u,v):
        return x + .8*u - .6*v, z + .6*u + .8*v
    outline = [(-65,-19),(-48,-13),(25,-13),(41,-26),(62,-30),(80,-18),
               (54,-18),(44,-6),(48,11),(59,17),(79,17),(67,26),(46,29),
               (26,13),(-48,13),(-65,19)]
    w.shape(cream,126,[at(*p) for p in outline])
    w.disk(cream,*at(-60,0),127,24,18)
    w.disk(navy,*at(-60,0),128,14,6)
    w.shape(sky,128,[at(-33,-5),at(26,-5),at(33,3),at(-29,3)])
    for u,v,r in [(46,-48,14),(-43,49,11),(-61,31,6)]:
        w.shape(lemon,126,[(x+u+rx*r,z+v+ry*r) for rx,ry in [
            (0,-1.25),(.25,-.25),(1,0),(.25,.25),(0,1.25),(-.25,.25),(-1,0),(-.25,-.25)]])


# Ribbed enamel heater below the high workshop window.
for z in (286, 705):
    north.panel(pewter,610,z,0,54,834,71,22)
for i in range(13):
    x = 226+64*i
    north.panel(0xB1BFC3,x,500,18,85,59,509,27)
    north.panel(0xE6DFCE,x,500,83,98,53,492,23,flush=True)
    north.paint(cream,x-12,500,99,9,440,4)
    racing_stripe(x)
spanner_badge(north,425,541)
north.tube(pewter,[(1040,705),(1080,705),(1094,692),(1094,80),(1094,0)],36,12)
north.knob(chrome,1094,705,10,[(34,0),(34,48),(26,60),(0,60)])
north.knob(coral,1094,705,68,[(29,0),(29,10),(25,16),(0,16)])
north.paint(cream,1094,720,86,5,12)
north.knob(brass,1094,705,51,[(36,0),(36,10),(29,14),(0,14)],8)
north.panel(chrome,1094,396,0,56,57,29,7)
north.screw(1094,396,56)
north.tube(pewter,[(993,286),(1058,286),(1084,270),(1094,244)],36,12)
north.knob(brass,1094,247,16,[(22,0),(22,40),(15,44),(0,44)],8)

# Embossed sections, paired hinges and pull handles on the existing door.
for x in (670,1630):
    for i in range(4):
        z = 565+360*i
        west.panel(0x869DB2,x,z,17,26,782,244,30)
        west.panel(0xD5E1E3,x,z,26,35,750,210,25,flush=True)
        west.paint(0xC2D3DA,x,z-6,36,727,189,19)
    for y in (x-356,x+356):
        for z in (385,1105,1825):
            west.panel(pewter,y,z,24,38,53,118,7)
            west.tube(chrome,[(y-30,z),(y+30,z)],42,13)
            for a in (-1,1):
                west.screw(y,z+39*a,38)
    west.panel(navy,x,240,17,35,288,97,32)
    west.panel(pewter,x,240,35,42,252,76,23)
    west.panel(ink,x,240,42,45,213,50,21)
    west.panel(lemon,x,251,45,64,222,21,9)
    west.paint(cream,x,255,65,194,5)
    west.panel(navy,x,105,14,34,929,43)
    west.paint(amber,x,110,35,880,9)

flight_panels(west, brass, chrome)

# Six sides across the narrow hose leave room for the enamel scenes.
cx, cz = 3330, 580
west.knob(navy,cx,cz,0,[(302,0),(302,28),(290,36),(0,36)],40)
west.knob(pewter,cx,cz,35,[(204,0),(204,35),(0,35)],32)
for i in range(4):
    path = [(cx+(201+i*23)*cos(a),cz+(201+i*23)*sin(a)) for a in angles(38)]
    parts.cord(coral, [west.point(x,z,72) for x,z in path],13,6,west.normal,True)
west.tube(coral,[(cx+268,cz+40),(cx+282,cz-79),(3655,366),
                 (3688,300),(3740,272),(3790,275),(3840,310),(3865,421)],72,13)
parts.lathe(brass,west.point(3865,415,72),
            [(14,0),(20,13),(20,37),(12,37),(12,62),(0,62)],12)
# Wall clip for the brass coupler at the free end.
west.panel(navy,3865,443,0,16,74,108,10)
west.screw(3865,478,16)
west.panel(pewter,3865,439,16,56,51,22)
west.knob(denim,cx,cz,70,[(191,0),(191,26),(185,31),(0,31)],36)
west.disk(cream,cx,cz,103,166)
west.disk(blue,cx,cz,105,147)
for a in angles(6):
    x,z = cx+107*cos(a), cz+107*sin(a)
    west.disk(sky,x,z-4,107,21,12)
    west.disk(navy,x,z,108,21,12)
west.knob(chrome,cx,cz,106,[(58,0),(58,17),(54,22),(0,22)])
west.knob(amber,cx,cz,128,[(35,0),(35,13),(29,17),(0,17)],8)

# Narrow wall shelf beyond the hose reel. The lower brackets leave the
# driving surface clear, and the tins are turned around vertical axes.
def tin_label(w, center, r, icon):
    # Match the tin's 14 facets exactly, including the two seams either
    # side of the label. The decals bend around the wall of the cylinder.
    def at(u, v, inset):
        d = r - inset
        return center + w.right*u + w.normal*(d - abs(u)*tan(tau/28)) + Z*v

    for a,b,color in [(-16,0,amber),(0,15,lemon)]:
        def band(v):
            arc = [i*tau/14 for i in range(-3,4)]
            return [center+(w.right*sin(t)+w.normal*cos(t))*(r-3)
                    + Z*(v+14*sin(t)) for t in arc]
        base,top = band(a),band(b)
        for i in range(len(base)-1):
            parts.tile(color,[base[i],base[i+1],top[i+1],top[i]])

    # Cream border, dark blue field and a small identifying pictogram.
    def rim(radius,inset):
        return [at(radius*cos(t),radius*sin(t),inset) for t in angles(16)]
    parts.loft(cream,[rim(24,1.5),rim(20,1.5)])
    parts.loft(navy,[rim(20,1.5),[at(0,0,1.5)]])
    # Split each pictogram at the front ridge. A single polygon can span
    # the two flats and disappear under the blue field after triangulation.
    for sign in (-1,1):
        face = []
        for i,(u,v) in enumerate(icon):
            a,b = icon[i-1]
            if a*u < 0:
                face.append(at(0,b-a*(v-b)/(u-a),.3))
            if sign*u >= 0:
                face.append(at(u,v,.3))
        parts.tile(lemon,face)


def pit_helmet(w,x,z,r,shell,trim):
    # The coloured lid is also the collar of a little tin wind-up toy.
    # The lacquered dome tucks into it, with two brass headset buttons.
    base = w.point(x,z,74)
    parts.lathe(shell,base,[(r-14,-1),(r-8,9),(r-8,36),(r-14,50),
                            (r-27,58),(0,60)],14)
    for sign in (-1,1):
        parts.lathe(brass,base+Z*24,[(16,r-14),(16,r-4),(12,r),(0,r)],10,sign*w.right)
        parts.lathe(trim,base+Z*24,[(9,r),(8,r+3),(0,r+3)],8,sign*w.right)

    # Flexible sleeves. The chief waves above the shorter neighbour.
    # The other two keep their mittens on the sides of their own tins.
    for sign in (-1,1):
        if shell == cherry and sign == 1:
            sleeve = [(45,-37,23),(71,-45,35),(84,-31,37),(88,2,36)]
        elif shell == sea:
            sleeve = [(42,-35,27),(52,-39,49),(42,-32,62),(25,-29,65)]
        else:
            sleeve = [(r-12,-37,21),(r+1,-42,37),(r+3,-64,39)]
        path = [base+w.right*(u*sign)+Z*v+w.normal*t for u,v,t in sleeve]
        parts.cord(pewter,path,7,6,w.normal)
        hand = path[-1]
        axis = (hand-path[-2]).normalized()
        parts.lathe(brass,hand,[(6,-18),(9,-18),(9,-10),(7,-8)],8,axis)
        parts.bead(cream,hand,(12,13,15),8,4)
        parts.bead(cream,hand-w.right*(11*sign)+Z*4,(7,7,8),6,3)

    # A raised bezel seats the flat smoked visor into the curved helmet.
    d = 74+r-4
    def bezel(a,b,depth):
        return [w.point(x+u,z+24+v,depth) for u,v in soft_rectangle(a,b,12,2)]
    parts.loft(trim,[bezel(37,22,d-28),bezel(36,21,d-4),bezel(33,18,d)])
    parts.tile(ink,bezel(33,18,d))
    def print_face(color,points):
        w.shape(color,d+1.4,[(x+u,z+24+v) for u,v in points])

    for sign in (-1,1):
        u = 14*sign
        if shell == sea or (shell == blue and sign == 1):
            # A sleepy pair of eyelids on the smallest tin and a wink on blue.
            bend = -4 if shell == sea else 5
            print_face(cloud,[(u-7,0),(u,bend),(u+7,0),(u+7,4),(u,4+bend),(u-7,4)])
        else:
            w.paint(cloud,x+u,z+27,d+1.4,9,15,4)
        w.paint(coral,x+sign*22,z+18,d+1.4,8,3)
    print_face(sky,[(-4,14),(1,16),(-19,16),(-27,13)])
    if shell == sea:
        w.disk(mint,x,z+17,d+1.4,3,8)
    else:
        print_face(lemon,[(-8,-4),(-4,-10),(0,-11),(4,-10),(8,-4),(3,-6),(-3,-6)])

    if shell == cherry:
        parts.lathe(brass,base,[(4,58),(4,78)],8)
        parts.bead(lemon,base+Z*81,(10,10,10),8,4)
    elif shell == sea:
        for sign in (-1,1):
            ear = base+w.right*(29*sign)
            parts.lathe(trim,ear,[(15,44),(5,69),(0,72)],8)
    else:
        # A short flat winding key, with two contrasting rivets.
        w.panel(brass,x,z+65,70,78,9,16)
        w.panel(brass,x,z+76,70,78,40,13,5)
        for sign in (-1,1):
            w.disk(ink,x+sign*12,z+76,79,3,8)


def polish_shelf(w,x,z):
    w.panel(navy,x,z,0,148,482,27,7)
    w.paint(amber,x,z,149,463,8)
    for dx in (-177,177):
        w.panel(denim,x+dx,z-59,0,17,28,94)
        w.screw(x+dx,z-91,17)
        w.panel(pewter,x+dx,z-29,17,108,24,33)
    drop = [(0,15),(-9,1),(-10,-5),(-7,-10),(0,-13),(7,-10),(10,-5),(9,1)]
    flash = [(-13,-2),(-1,-2),(-5,-15),(13,3),(2,3),(7,15),(-4,15)]
    spark = [(0,16),(-4,4),(-14,0),(-4,-4),(0,-16),(4,-4),(14,0),(4,4)]
    for dx,r,h,shell,cap,icon in [(-143,53,160,blue,sky,drop),(0,60,221,cherry,coral,flash),
                                (147,59,128,sea,mint,spark)]:
        center = w.point(x+dx,z+13.5,74)
        parts.lathe(chrome,center,[(r,0),(r,10),(r-4,12)],14)
        parts.lathe(shell,center,[(r-4,12),(r-4,h-28)],14)
        parts.lathe(cream,center,[(r-4,h-28),(r-4,h-18),(r-8,h-15)],14)
        parts.lathe(cap,center,[(r-8,h-15),(r-8,h-3),(r-11,h),(0,h)],14)
        tin_label(w,center+Z*(h*.46),r,icon)
        pit_helmet(w,x+dx,z+13.5+h,r,shell,cap)


polish_shelf(west,4240,315)

# Screen-printed Alpine rally souvenir. A switchback road and tiny pines
# are cut out of stacked colour fields. Coordinates are local to the print.
def alpine_print(w, x, z):
    def layer(color, d, points):
        w.shape(color, d, [(x+u,z+v) for u,v in points])

    w.panel(navy, x,z,0,22,1500,818,40)
    w.panel(brass, x,z,22,31,1470,788,34)
    w.paint(cream,x,z,33,1450,768,27)
    for dx in (-705,705):
        for dz in (-361,361):
            w.screw(x+dx,z+dz,33)
    w.paint(0xFD915A,x,z,35,1350,666)
    w.disk(lemon,x+248,z+122,37,187,54)
    # Wisps split the sun into horizontal bands.
    for u,v,b,h,c in [(-428,192,305,24,cream),(-560,140,159,16,amber),
                      (-64,267,223,13,cream),(505,189,309,14,cream),
                      (363,155,190,11,0xFD915A),(254,74,401,12,0xFD915A),
                      (232,43,362,14,0xFD915A),(290,8,388,17,0xFD915A)]:
        w.paint(c,x+u,z+v,39,b,h,h*.45)
    layer(0xC35658,41,[(-675,-170),(675,-170),(675,131),(609,100),(475,214),
                        (303,48),(267,61),(130,-9),(-120,152),(-675,-18)])
    layer(0x704567,43,[(-675,-190),(410,-190),(85,31),(-38,142),(-80,99),
                        (-218,231),(-385,100),(-451,142),(-591,84),(-675,120)])
    layer(cream,45,[(-325,147),(-248,167),(-219,146),(-191,172),(-122,139),(-218,231)])
    layer(lemon,45,[(-96,82),(-36,110),(16,94),(-38,142)])
    layer(cream,45,[(396,138),(441,155),(458,129),(488,170),(539,156),(475,214)])
    layer(sea,47,[(-675,-333),(675,-333),(675,64),(549,7),(417,-23),
                  (212,-70),(-88,-78),(-366,19),(-540,-30),(-675,-9)])
    layer(mint,49,[(-675,-333),(675,-333),(675,-184),(351,-134),
                   (214,-109),(-106,-120),(-401,-93),(-675,-101)])
    # The road flares out towards the lower edge.
    road = [(-218,-333,367),(88,-260,221),(249,-230,185),(301,-204,131),
            (289,-182,119),(228,-168,100),(-100,-123,60),(-103,-114,59),
            (-80,-103,48),(120,-80,15)]
    for i, ((u,v,a),(s,t,b)) in enumerate(zip(road,road[1:])):
        for c,d,k in [(cream,51,.55),(denim,53,.48),(lemon,55,.018)]:
            if k < .03 and i%2:
                continue
            layer(c,d,[(u-k*a,v),(u+k*a,v),(s+k*b,t),(s-k*b,t)])
    layer(navy,57,[(-675,-333),(-440,-333),(-238,-215),(-149,-192),
                   (-326,-168),(-525,-108),(-675,-85)])
    layer(navy,57,[(675,-333),(675,-102),(469,-157),(418,-235),(229,-333)])
    for u,v,size,c in [(-549,-157,257,navy),(-438,-180,170,navy),(-378,-198,101,navy),
                       (584,-180,314,navy),(486,-200,177,navy),(418,-263,100,navy),
                       (-304,-111,85,sea),(368,-140,114,sea),(318,-130,66,sea)]:
        w.paint(c, x+u,z+v+size*.22,59, size*.063,size*.44)
        for i in range(3):
            h, r = v+size*(.16+.19*i), size*(.24-.049*i)
            layer(c,61+i,[(u-r,h),(u+r,h),(u,h+.46*size)])


alpine_print(south,940,690)

# Two-tone enamel tool chest on a wall bracket with inset label holders.
south.panel(ink,2850,580,0,75,1184,734,32)
for i in range(4):
    z = 330+163*i
    south.panel(cherry,2850,z,75,97,1138,156,15,flush=True)
    south.panel(coral,2850,z+8,97,103,1126,135,13,flush=True)
    south.panel(navy,2850,z+25,103,113,505,55,18,flush=True)
    south.panel(chrome,2850,z+37,111,135,485,26,10)
    south.paint(cloud,2850,z+42,137,461,6)
    south.panel(brass,2430,z,103,111,180,69,7,flush=True)
    south.paint(cream,2430,z,113,148,48)
    south.paint((sea,amber,blue,cherry)[i],2382,z,115,31,30,4)
    for k in range(2):
        south.paint(denim,2450,z+9-18*k,115,67+11*k,6)
    south.knob(chrome,3310,z,103,[(19,0),(19,7),(16,11),(0,11)],12)
    south.paint(ink,3310,z,116,6,20)
south.panel(navy,2850,966,0,145,1214,53,13)
south.paint(lemon,2850,965,147,1186,14)

# Copper supply with an oversized needle and a glazed pressure dial.
def manometer(w,x,z):
    w.knob(navy,x,z,0,[(224,0),(224,49),(217,57),(0,57)],48)
    w.knob(brass,x,z,56,[(212,0),(215,11),(211,23),(202,28),(0,28)],48)
    w.disk(ink,x,z,86,195,48)
    w.disk(cream,x,z,88,181,48)
    for i in range(37):
        a = tau*(i-6)/48
        def at(r,t):
            return x+r*cos(a)-t*sin(a), z+r*sin(a)+t*cos(a)
        r, t = (115,6) if i%3==0 else (141,3)
        w.shape(cherry if i<9 else navy,90,[at(r,-t),at(161,-t),at(161,t),at(r,t)])
    with parts.pivot('LiveNeedle', w.point(x,z,92)):
        # Raised enamel pointer, balanced about the same spindle as the cap.
        def pointer(r,t):
            return x+.753*r-.658*t, z+.658*r+.753*t
        rim = [pointer(r,t) for r,t in ((-73,-13),(0,-19),(148,0),(0,19),(-73,13))]
        parts.loft(ink,[[w.point(a,b,d) for a,b in rim] for d in (92,96)])
        w.shape(ink,96,rim)
        w.shape(coral,97,[pointer(r,t) for r,t in ((-69,-10),(0,-15),(138,0),(0,15),(-69,10))])
        w.shape(cream,98,[pointer(25,6),pointer(86,3),pointer(25,10)])
        a,b = pointer(-55,0)
        w.disk(ink,a,b,98,8,12)
        w.disk(amber,a,b,99,5,12)
    w.knob(navy,x,z,94,[(28,0),(28,8),(20,13),(0,13)],24)
    w.disk(chrome,x,z,109,14)
    w.paint(sea,x,z-86,91,92,17,8)
    w.paint(amber,x,z-115,91,54,10,4)


copper = (0xDA7545,.39,.39)
manometer(east,3440,540)
east.tube(copper,[(3440,327),(3440,282),(3429,257),(3403,245),(2755,245),
                  (2726,260),(2715,287),(2715,1025),(2727,1050),
                  (2753,1063),(2842,1063)],31,17)
for z in (330,617,904):
    east.panel(chrome,2715,z,1,55,68,31,8)
    east.screw(2715,z,55)
east.panel(navy,2900,1063,0,67,156,169,17)
east.knob(brass,2900,1063,67,[(39,0),(39,10),(19,14),(19,34),(0,34)])
parts.cord(coral,[east.point(2900+64*cos(a),1063+64*sin(a),103) for a in angles(24)],
           11,7,east.normal,True)
for a in angles(3):
    east.tube(coral,[(2900,1063),(2900+64*cos(a),1063+64*sin(a))],103,8)
east.knob(brass,2900,1063,100,[(19,0),(19,15),(0,15)],6)
for x in (2960,3240):
    east.panel(pewter,x,245,0,57,36,82,9)
    for s in (-1,1):
        east.screw(x,245+27*s,57)

# Twin push-buttons for the roller door and a steel conduit with clips.
west.tube(pewter,[(2180,2020),(2460,2020),(2490,2005),(2500,1982),
                  (2500,1130)],27,13)
for z in (1250,1660,1920):
    west.panel(chrome,2500,z,0,45,57,25,7)
    west.screw(2500,z,45)
west.panel(navy,2500,967,0,57,203,350,18)
west.panel(lemon,2500,967,57,70,181,325,15,flush=True)
for z, light, dark in [(1037,mint,sea),(897,coral,cherry)]:
    west.knob(navy,2500,z,70,[(61,0),(61,15),(55,19),(0,19)],24)
    west.knob(dark,2500,z,89,[(45,0),(45,17),(39,25),(0,25)],24)
    west.disk(light,2500,z,115,38,24)
    west.paint(cream,2500,z+17,117,35,7,3)
for dz in (-138,138):
    for dx in (-64,64):
        west.screw(2500+dx,967+dz,71)

# Edge strip with two low service grilles beside the bicycle and the dial.
# Behind the bicycle all relief stays within 50 mm of the wall.
grille(east,1760,409)
grille(east,4210,409)
for start,end in ((128,1570),(1950,2140),(3690,4020)):
    x = (start+end)/2
    for z,col,h in [(398,denim,56),(449,amber,22),(478,cream,12)]:
        east.paint(col,x,z,3,end-start,h)

# Diamond decals align with the seams of the door's lowest panels.
for x in (350,990,1310,1950):
    for r, color, depth in ((47,denim,24),(36,cream,26),(24,amber,28)):
        west.shape(color,depth,[(x-r,240),(x,240-r),(x+r,240),(x,240+r)])

triangles = sum(len(face)-2 for _, faces in parts.batches() for face in faces)
assert triangles <= 22_998, triangles
parts.save()
