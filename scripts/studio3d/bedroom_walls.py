"""Dodo Rodéo. Cockpit wall reliefs in absolute millimetres, floor at Z=0."""
from contextlib import nullcontext
from math import cos, sin, pi
from pathlib import Path
import runpy
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from bedtime_sky import bedtime_sky

kit = runpy.run_path(str(Path(__file__).with_name('outdoor_mesh.py')))
scene = kit['Set']('bedroom-walls')
X, Y, Z = kit['X'], kit['Y'], kit['Z']
angles, ring, rect = kit['angles'], kit['ring'], kit['soft_rectangle']

cream, white, butter = 0xFFF0D7, 0xFFFCF5, 0xFFDD91
pink, blush, coral, gold = 0xEF4C91, 0xFF99BC, 0xF9585E, 0xFFB32D
ink, plum, mint, lagoon, sky = 0x30214E, 0x76419D, 0x25CBC1, 0x1567AE, 0x67CFF3
violet, mauve, honey, peach = 0xAC80DD, 0xE6C6F2, 0xBC6646, 0xFFBB94


class Wall:
    """s increases to the right as seen from the room. d points into the room."""
    def __init__(self, x, y, u):
        self.base = Vector((x, y, 0))
        self.u = u
        self.n = u.cross(Z)

    def __call__(self, s, h, d):
        return self.base + self.u*s + Z*h + self.n*d

    def panel(self, color, s, h, depth, width, height, radius, thickness, bevel=2):
        def layer(d, inset):
            return [self(s+x, h+y, d) for x,y in
                    rect(width/2-inset, height/2-inset, radius-inset, 2 if radius < 26 else 4)]
        scene.loft(color, [[self(s,h,depth-thickness)], layer(depth-thickness,0),
                           layer(depth-bevel,0), layer(depth,bevel),
                           [self(s,h,depth)]])

    def bead(self, color, s, h, d, a, b, depth, tilt=0, steps=14):
        u = self.u*cos(tilt) + Z*sin(tilt)
        v = self.n.cross(u)
        p = self(s,h,d)
        # Shallow appliqués sit against a backing. Retain the front dome
        # and the equator but spend fewer rings on the buried cap.
        rear = (4,) if depth < min(a,b) else (5,4)
        rows = [ring(p+self.n*(depth*cos(t)),u*(a*sin(t)),v*(b*sin(t)),steps)
                for t in (i*pi/6 for i in (*rear,3,2,1))]
        scene.loft(color, [[p-self.n*depth]]+rows+[[p+self.n*depth]])

    def flat(self, color, d, points):
        scene.tile(color, [self(s,h,d) for s,h in points])

    def oval(self, color, s, h, d, a, b, count=16):
        scene.tile(color, ring(self(s,h,d), self.u*a, Z*b, count))

    def stroke(self, color, radius, path):
        scene.cord(color, [self(*p) for p in path], radius, 6, self.n)

    def spark(self, color, s, h, d, r, points=4):
        tips = [self(s-sin(t)*q,h+cos(t)*q,d) for i,t in enumerate(angles(points*2))
                for q in [r if i%2==0 else .4*r]]
        scene.loft(color, [tips,[self(s,h,d+min(.14*r,4))]])


north = Wall(0,3800,X)
west = Wall(0,0,Y)
south = Wall(3400,0,-X)
east = Wall(3400,3800,-Y)


def valley(w, start, end, phase, villages):
    """Layered paper silhouettes above the existing 90 mm skirting.
    Carry the colours around corners but vary the silhouettes and landmarks.
    """
    for h1,h2,d,c in [(8,19,10.5,0xEDCDE5),(79,93,12,white),(93,102,10,butter)]:
        w.flat(c,d,[(start,h1),(end,h1),(end,h2),(start,h2)])
        scene.tile(c, [w(start,h2,d),w(end,h2,d),w(end,h2,0),w(start,h2,0)])

    # Rising behind the hills, faceted peaks with a folded snow cap.
    for i,(s,h) in enumerate(villages):
        q = s+117
        r = 235
        w.flat(0xB9AAE5,2,[(q-r,100),(q+r,100),(q,h)])
        w.flat(0x998BCD,3,[(q+23,100),(q+r,100),(q,h)])
        a = 84*r/(h-100)
        w.flat(white,4,[(q-a,h-84),(q-22,h-67),(q+9,h-102),
                        (q+26,h-74),(q+a,h-84),(q,h)])
        w.spark(white,s-120,h-30,3,29)
        w.spark(butter,s-76,h+16,4,15)
        w.spark(white,s+241,h-91,4,13)

    # Bring the rolling profile back to the same level at each corner.
    def taper(x):
        t = min(1, (x-start)/230, (end-x)/230)
        return t*t*(3-2*t)

    def rear(x):
        return 226+taper(x)*(57*cos(.009*x+phase)+37*sin(.013*x-2*phase))

    def front(x):
        return 157+taper(x)*(29*sin(.012*x+phase)+23*cos(.006*x+phase))

    for profile,d,c in [(rear,5,0x92D4DB),(front,9,0x59B8C6)]:
        n = round((end-start)/32)
        for i in range(n):
            x = start+(end-start)*i/n
            y = start+(end-start)*(i+1)/n
            w.flat(c,d,[(x,99),(y,99),(y,profile(y)),(x,profile(x))])

    for i,(s,h) in enumerate(villages):
        for offset,scale in [(-149,1),(-196,.65),(114,.8)]:
            x = s+offset
            z = front(x)-12
            for j in range(3):
                a = (52-10*j)*scale
                b = z+(22+39*j)*scale
                w.flat(0x4398AD,6,[(x-a,b),(x+a,b),(x,b+77*scale)])
                w.flat(0x387FA1,7,[(x,b),(x+a,b),(x,b+77*scale)])
            w.flat(0x387FA1,6,[(x-7,z),(x+7,z),(x+7,z+32),(x-7,z+32)])
        z = front(s)-15
        w.flat(cream,6,[(s-60,z),(s+60,z),(s+60,z+93),(s,z+144),(s-60,z+93)])
        w.flat([pink,coral,plum][i%3],7,[(s-78,z+80),(s,z+138),(s+78,z+80),
                                        (s+78,z+103),(s,z+164),(s-78,z+103)])
        w.oval(gold,s,z+105,8,11,11,10)
        w.flat(lagoon,8,[(s-15,z),(s+15,z),(s+15,z+63),(s-15,z+63)])
        for x in [s-37,s+37]:
            w.flat(butter,8,[(x-10,z+38),(x+10,z+38),(x+10,z+66),(x-10,z+66)])


valley(north,0,3400,2,[(533,447),(2540,410)])
valley(west,0,3800,3,[(435,438),(1420,399),(2830,450)])
valley(south,0,3400,1,[(480,455),(1585,400),(2580,440)])
# The existing door on the east wall runs from y=310 to y=1150.
valley(east,0,2650,4,[(850,401),(1960,451)])
valley(east,3490,3800,5,[])


def whale_print(w,s,h):
    """A framed cut-paper night sky. A sleepy whale taking the moon for a ride."""
    w.panel(honey,s,h,24,742,844,63,24,5)
    w.panel(cream,s,h,29,721,823,54,9)
    w.panel(0x514695,s,h,32,658,757,34,5)
    for x,y,r in [(-257,287,20),(-195,90,13),(-65,280,9),(30,176,26),
                  (261,282,18),(264,146,23),(-214,-197,25),(178,-211,14),
                  (-52,-261,14),(52,-310,29)]:
        w.spark(butter,s+x,h+y,34,r)
        w.oval(white,s+x+33,h+y-24,34,4,4,8)

    scene.cord(butter, [w(s+x,h+y,31) for x,y in rect(340,390,41,6)],
               4,6,w.n,True)
    # Offset crescents with shared horn vertices.
    for i in range(28):
        def moon(j,r):
            t = pi*j/28
            return (s-121+39*cos(t)-r*sin(t), h+210+92*cos(t))
        band = [moon(i,98),moon(i+1,98),moon(i+1,35),moon(i,35)]
        if i==0:
            band.pop()
        if i==27:
            band.pop(2)
        w.flat(butter,35,band)
    w.spark(gold,s-82,h+222,36,39,5)

    # Whale calf with upturned flukes, belly, waving fin and a fountain.
    x,y = s-76,h-34
    w.bead(mint,x+198,y,41,131,62,7,.38,24)
    w.bead(mint,x+270,y+83,42,37,77,8,.50)
    w.bead(mint,x+312,y+73,43,69,32,8,.43)
    w.bead(mint,x,y,48,184,132,14,0,32)
    w.bead(0xB5F1EC,x-5,y-63,55,156,76,10,-.1,26)
    w.bead(0x3DABC9,x+92,y-70,65,84,38,10,-.56,20)
    for dx,dy,a in [(49,70,19),(98,52,13),(138,39,9)]:
        w.bead(0xB5F1EC,x+dx,y+dy,58,a,a*.77,5,steps=10)
    w.bead(ink,x-89,y+13,60,18,22,6)
    w.oval(white,x-94,y+20,67,6,7)
    w.bead(blush,x-50,y-10,61,23,11,5)
    w.stroke(ink,4,[(x-124+54*j/10,y-21-19*sin(pi*j/10),65) for j in range(11)])
    for dx,dy,tilt in [(-47,162,.82),(14,188,-.16),(61,150,-.98)]:
        w.bead(sky,x+dx,y+dy,36,13,26,7,tilt)
    for dx,dy,width,c in [(-188,-280,85,sky),(204,-301,72,mauve),(141,195,49,blush)]:
        for i in (-1,0,1):
            w.bead(c,s+dx+i*.64*width,h+dy+(1-abs(i))*width*.24,
                   34+i*1.6,width*.58,width*(.58 if i==0 else .35),8,steps=12)


whale_print(west,820,1035)


def coat_rack(w,s,h):
    """Three turned pegs, hanging satchel, contrasting piping and a star pull."""
    w.panel(honey,s,h,24,714,111,46,24,6)
    w.panel(peach,s,h,31,694,94,43,12,4)
    for i,c in [(-1,sky),(0,pink),(1,plum)]:
        p = w(s+i*255,h,31)
        scene.lathe(butter,p,[(24,-2),(24,7),(15,11),(12,49),(19,58)],16,w.n)
        w.bead(c,s+i*255,h,94,33,33,19)
        w.bead(white,s+i*255-9,h+10,110,7,5,3,.3,9)
    for j in [-1,1]:
        w.spark(cream,s+j*132,h,34,32,5)

    # A fabric loop fixed to the top seam, running over the middle peg.
    w.stroke(plum,10,[(s+dx,h+z,d) for dx,z,d in
             [(-69,-153,63),(-25,7,62),(-16,21,62),(0,25,62),
              (16,21,62),(25,7,62),(69,-153,63)]])
    y = h-305
    w.panel(plum,s,y,90,330,375,103,87,20)
    w.panel(pink,s,y,138,326,370,102,77,34)
    # Contrasting gussets and side pockets.
    for j in [-1,1]:
        x = s+j*163
        w.panel(0xBE3E82,x,y-80,97,77,148,34,79,16)
        w.panel(blush,x,y-27,103,82,39,14,92,6)
        w.bead(gold,x,y-57,96,10,10,5,steps=9)
    # Roll-over zipper tapes, piping and little star-shaped pull tab.
    for d,c,r in [(61,blush,7),(73,plum,5)]:
        arc = [(s+163*cos(t),y+79+108*sin(t),d) for t in (pi*j/20 for j in range(21))]
        w.stroke(c,r,[(s+164,y+3,d)]+arc+[(s-164,y+3,d)])
    w.stroke(gold,5,[(s+143,y+137,77),(s+182,y+106,100),(s+181,y+61,109)])
    w.bead(gold,s+181,y+48,109,22,22,7)
    w.spark(cream,s+181,y+48,117,18,5)

    # Padded ears stand proud of the bag. Tiny face and double curved smile.
    for j in [-1,1]:
        w.bead(cream,s+68*j,y+114,130,38,103,22,-.28*j,18)
        w.bead(blush,s+68*j,y+114,147,21,75,10,-.28*j)
    w.panel(0xBE3E82,s,y-41,164,293,222,99,48,18)
    w.panel(cream,s,y-34,187,276,215,100,36,19)
    scene.cord(blush,[w(s+x,y-34+z,185) for x,z in rect(118,87,81,6)],3,5,w.n,True)
    for j in [-1,1]:
        w.bead(ink,s+53*j,y-23,187,13,16,6)
        w.bead(white,s+53*j-4,y-18,193,4,4,2,steps=8)
        w.bead(blush,s+77*j,y-49,188,19,10,4)
        w.stroke(ink,3.2,[(s+j*21*i/8,y-51-9*sin(pi*i/8),190) for i in range(9)])
    w.bead(pink,s,y-44,190,10,8,7)
    # Grosgrain bow at the base of one ear.
    for j in [-1,1]:
        w.bead(mint,s+74+24*j,y+63,176,27,19,11,.46*j)
        w.bead(lagoon,s+74+17*j,y+63,185,13,6,5,.46*j)
    w.bead(mint,s+74,y+63,189,12,16,9)

    # A medal on its satin ribbon.
    x = s-255
    for j in [-1,1]:
        w.stroke(lagoon,10,[(x+j*31,h+2,61),(x+j*46,h-112,59),(x+j*12,h-240,48)])
        w.stroke(sky,5,[(x+j*26,h+2,71),(x+j*41,h-112,69),(x+j*7,h-240,58)])
    w.stroke(lagoon,10,[(x-31,h+2,61),(x-25,h+19,61),(x,h+25,61),
                        (x+25,h+19,61),(x+31,h+2,61)])
    w.panel(gold,x,h-239,65,58,27,10,29)
    scene.lathe(gold,w(x,h-291,50),[(0,-9),(53,-9),(55,-6),(55,7),(51,11),(0,11)],32,w.n)
    scene.lathe(butter,w(x,h-291,59),[(46,1),(46,7),(42,8),(42,1)],32,w.n,True)
    w.spark(cream,x,h-291,63,38,5)


coat_rack(south,2505,1110)


def height_chart(w,s):
    """Birch growth chart with a giraffe silhouette and movable markers."""
    w.panel(honey,s,978,17,204,1070,67,17,5)
    w.panel(butter,s,978,24,196,1061,64,12,4)
    w.panel(cream,s+47,978,28,76,1000,25,8)
    for z in range(500,1500,25):
        length = 59 if z%100==0 else 35 if z%50==0 else 19
        t = 4 if z%100==0 else 2
        w.flat(plum,30,[(s+84-length,z-t),(s+84,z-t),(s+84,z+t),(s+84-length,z+t)])
    for z,c in [(775,pink),(925,mint),(1150,violet)]:
        w.flat(c,32,[(s+61,z),(s+115,z-26),(s+115,z+26)])
        w.bead(c,s+116,z,32,26,26,9)
        w.spark(white,s+116,z,42,18)
    for i in range(12):
        z = 520+i*76
        w.oval(0xE98C47,s-43+(-1)**i*18,z,26,22 if i%3 else 32,30 if i%2 else 21,10)
    for j in [-1,1]:
        w.stroke(gold,14,[(s+j*61,1615,20),(s+j*90,1730,22)])
        w.bead(honey,s+j*90,1730,23,26,29,20)
        w.bead(gold,s+j*146,1602,20,71,38,19,.49*j)
        w.bead(peach,s+j*150,1605,34,48,23,13,.49*j)
    w.bead(gold,s,1549,36,134,144,31,steps=26)
    w.bead(0xE98C47,s-10,1652,58,22,22,5)
    w.bead(cream,s,1471,59,135,81,32,steps=23)
    for j in [-1,1]:
        w.bead(ink,s+j*58,1577,65,15,20,8)
        w.oval(white,s+j*58-4,1584,74,5,6)
        w.bead(honey,s+j*38,1492,89,8,12,5,.22*j)
        w.bead(blush,s+j*91,1543,59,25,13,6,.12*j)
    w.stroke(honey,4,[(s-42+84*i/12,1459-24*sin(pi*i/12),92) for i in range(13)])


height_chart(east,435)


def door_lining(w,s):
    # Beaded casing follows the original 840 mm opening. Leave the knob free.
    for x in (s-400,s+400):
        w.panel(cream,x,1013,21,51,2025,12,20,7)
        w.panel(white,x,1012,26,13,2019,6,9,3)
    w.panel(cream,s,2013,25,852,49,11,23,6)
    for z in (515,1490):
        # The door skin closes the back of both mouldings.
        def rim(offset,depth):
            return [w(s+x,z+y,depth) for x,y in rect(284+offset,370+offset,61+offset,5)]
        scene.loft(0x5478EE,[rim(10,10),rim(9,20),rim(0,26),rim(-9,19)])
        scene.loft(0x143898,[rim(-9,19),rim(-16,20),rim(-21,10)])


door_lining(east,3070)
bedtime_sky(scene, east)


def cloud_mobile(w,s,z):
    # Painted wooden weather beads tucked under the window.
    for x,d,a,r in [(-145,0,9,60),(-64,32,10,87),(47,58,13,104),(154,0,14,71)]:
        w.bead(white,s+x,z+d,a,r,r,a,steps=20)
    w.panel(cream,s,z-5,34,383,117,53,32,10)
    for j in [-1,1]:
        w.stroke(plum,5,[(s+j*65-19+38*i/10,z+6-13*sin(pi*i/10),36) for i in range(11)])
        w.oval(blush,s+j*108,z-18,36,23,10)
    w.stroke(plum,4,[(s-12+24*i/8,z-13-10*sin(pi*i/8),36) for i in range(9)])
    for i,c in enumerate([pink,gold,mint,violet,sky]):
        x = s+80*(i-2)
        y = z-151-((3*i+2)%5)*18
        joint = scene.pivot('LiveMobile', w(x,z-50,18)) if i == 2 else nullcontext()
        with joint:
            w.stroke(honey,3.5,[(x,z-50,18),(x,y,18)])
            w.bead(butter,x,z-86,18,10,11,9,steps=9)
            if i%2:
                w.bead(c,x,y,18,37,37,14)
                w.spark(white,x,y,33,29,5)
            else:
                w.bead(c,x,y,18,26,37,16)
                w.bead(white,x-9,y+8,33,5,11,4,-.23,9)


cloud_mobile(north,2700,730)


def voile(w, side, name):
    # BedroomArt's rod runs along X at 2175 mm, 62.5 mm off the north wall.
    # Slip the liners between the berry drapes and let the hem fall forward
    # of the windowsill. The three brass rings stay on the rod.
    x = 2687.5 + side*333
    for dx in (-51, 0, 51):
        loop = [w(x+dx,2175+15*sin(a),62.5+15*cos(a)) for a in angles(8)]
        scene.cord(gold,loop,2.8,5,X,True)

    def section(t):
        span = 128+52*t
        center = x+side*(38*t+13*sin(pi*t))
        row = []
        for i in range(16):
            u = i/15
            fold = cos(6*pi*u+side*.4*sin(t*4))
            depth = 62.5+88*min(t/.09,1)+(4+14*t)*fold
            height = 2160-1260*t+t*(9*fold+4*cos(pi*u*2))
            row.append(w(center+span*(u-.5),height,depth))
        return [p+w.n*2 for p in row]+[p-w.n*2 for p in reversed(row)]

    with scene.pivot(name, w(x,2175,62.5)):
        rows = [section(t) for t in (0,.035,.09,.22,.46,.70,.90,.93,.95,1)]
        for tint,strip in ((mauve,rows[:2]), (cream,rows[1:7]),
                           (mauve,rows[6:8]), (butter,rows[7:9]), (blush,rows[8:])):
            scene.loft(tint,reversed(strip))
        # Stitch the top and the scalloped lower edge across each pleat.
        for i in range(15):
            for row,tint,sign in ((rows[0],mauve,1),(rows[-1],blush,-1)):
                scene.tile(tint,[row[i],row[i+1],row[-i-2],row[-i-1]][::sign])


voile(north,-1,'LiveCurtainA')
voile(north,1,'LiveCurtainB')
scene.save()
