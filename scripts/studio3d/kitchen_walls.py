"""Tartines en cavale • breakfast nook. Coordinates in KitchenLayout mm."""
import sys
from pathlib import Path
from math import cos, sin, pi
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, ring, angles, soft_rectangle
from sweet_bee import bee
from pastry_fox import baker

scene = Set('kitchen-walls')
ink, navy, blue, teal, mint, mist = 0x392740, 0x133E69, 0x2257BA, 0x258A97, 0x79CFCC, 0xC5EBE3
shell, cream, white, lemon, amber = 0xF5DDAE, 0xFFF2CF, 0xFFFEF0, 0xFFDF42, 0xFFAA22
rose, red, berry, blush = 0xFF4F75, 0xDD2752, 0x942243, 0xFFA38A
bark, wood, honey, oat = 0x843D2F, 0xBA602E, 0xF59237, 0xFFC665
leaf, lime = 0x167663, 0x94CC50
# Painted brass shares the wall palette so the swinging bob gets its own draw.
brass, silver = 0xE4A446, 0xC6D9E7


class Wall:
    """(right, height above table, depth into room) viewed from the table."""
    def __init__(self, base, right):
        self.base = Vector(base)
        self.right = right
        self.front = right.cross(Z)

    def p(self, x, z, depth):
        return self.base + self.right*x + Z*z + self.front*depth

    def polygon(self, color, depth, points):
        # Winding is also important for flat cut-outs viewed from the table.
        area = sum(x*b-z*a for (x,z),(a,b) in zip(points,points[1:]+points[:1]))
        scene.tile(color, [self.p(x, z, depth) for x, z in
                           (points if area>0 else reversed(points))])

    def disk(self, color, x, z, d, a, b, steps=24):
        scene.tile(color, ring(self.p(x, z, d), self.right*a, Z*b, steps))

    def panel(self, color, x, z, d, width, height, radius=0, thickness=0, steps=4,
              *, flush=False):
        a, b = width/2, height/2
        pts = list(soft_rectangle(a, b, radius, steps)) if radius else [
            (-a,-b), (a,-b), (a,b), (-a,b)]
        front = [self.p(x+i,z+j,d) for i,j in pts]
        scene.tile(color, front)
        if thickness:
            back = [v-self.front*thickness for v in front]
            for i in range(len(pts)):
                scene.tile(color,[back[i-1], back[i], front[i], front[i-1]])
            if not flush:
                scene.tile(color,back[::-1])

    def stroke(self, color, d, points, r):
        # A painted line on a flat surface, with shared edges at the bends.
        previous = None
        for i,(x,z) in enumerate(points):
            a,b = points[max(i-1,0)]
            u,v = points[min(i+1,len(points)-1)]
            dx,dz = (Vector((b-v,u-a)).normalized()*r)
            edge = [(x+dx,z+dz),(x-dx,z-dz)]
            if previous:
                self.polygon(color,d,previous+edge[::-1])
            previous = edge

    def tube(self, color, depth, points, r, steps=7):
        scene.cord(color,[self.p(x,z,depth) for x,z in points],r,steps,self.front)


west = Wall((-1200,0,0), Y)
south = Wall((1200,-1150,0), -X)
east = Wall((3600,0,0), -Y)


def joinery(wall, start, end, count):
    # Three enamel walls share the same dado. Stop the trim short of the
    # adjoining faces so the corners meet without coincident end caps.
    mid, length = (start+end)/2, end-start
    for z, h, depth, color in [
        (-312, 856, 7, teal), (-687,122,34,navy), (-622,15,37,brass),
        (120,66,29,navy), (148,12,34,brass), (171,34,44,cream),
        (194,13,38,shell), (1650,56,35,shell), (1686,30,44,cream),
        (1723,44,56,white)
    ]:
        wall.panel(color, mid,z,depth,length,h,thickness=depth,flush=True)
    step = length/count
    for i in range(count):
        x = start+step*(i+.5)
        wall.panel(mint,x,-252,11,step-7,689,thickness=4,flush=True)
        wall.panel(mist,x,-252,14,step-30,660,10,steps=1)
        wall.panel(cream,x,-252,16,step-42,648,8,steps=1)
        wall.panel(shell,x,-50,17,step-42,9)
        wall.panel(shell,x,-366,17,step-42,9)
        color = (teal, amber, blue, rose)[i%4]
        for r,depth,fill in [(44,18,mint),(35,20,white),(27,22,color)]:
            wall.polygon(fill,depth,[(x-r,17),(x,17-r),(x+r,17),(x,17+r)])
        wall.panel(mist,x,1592,4,step-7,19)


joinery(west, -1090, 3190, 18)
joinery(east, -3190, 1090, 18)
joinery(south, -2398, 2398, 20)


def spark(w, x,z,d,r):
    w.polygon(white,d,[(x+cos(t)*(r if i%2==0 else .29*r),
                        z+sin(t)*(1.3*r if i%2==0 else .29*r))
                       for i,t in enumerate(angles(8))])


def framed(w,x,z,width,height,paint):
    w.panel(bark,x,z,36,width,height,24,36,flush=True)
    w.panel(honey,x,z,47,width-16,height-16,20,12,flush=True)
    w.panel(cream,x,z,50,width-54,height-54,12)
    w.panel(paint,x,z,52,width-104,height-104)


def toast_print(w):
    # A hand-drawn, layered breakfast poster, including a scalloped crust,
    # melted pat of butter and little star-shaped glints.
    x,z = 520,838
    framed(w,x,z,1210,1120,teal)
    for i,t in enumerate(angles(24)):
        if i%2:
            w.polygon(mint,54,[(x,z),(x+463*cos(t),z+463*sin(t)),
                               (x+463*cos(t+.13),z+463*sin(t+.13))])
    w.disk(amber,x,z,56,402,402,64)
    w.disk(lemon,x,z,58,381,381,64)
    crust = [(-211,-260),(211,-260),(235,-250),(247,-225),(247,104),
             (279,135),(292,175),(288,214),(265,252),(223,277),(161,289),
             (100,288),(55,273),(0,281),(-71,288),(-140,289),(-216,277),
             (-263,251),(-287,214),(-294,175),(-280,135),(-247,104),
             (-247,-225),(-235,-250)]
    def at(u,v):
        return x+.98*u-.2*v,z+.2*u+.98*v
    for i,(scale,drop,color) in enumerate([(1,-45,ink),(1,-25,bark),
                                             (1,0,wood),(.954,0,honey),
                                             (.86,0,oat),(.78,0,cream)]):
        w.polygon(color,61+i*3,[at(u*scale,v*scale+drop) for u,v in crust])
    for u,v in [(-150,100),(-132,122),(98,-152),(128,-144),(-140,-132),(148,88)]:
        w.disk(oat,*at(u,v),79,10,8,10)
    for u in (-90,90):
        w.disk(blush,*at(u*1.35,-60),80,36,23)
        w.disk(ink,*at(u,-20),82,20,29)
        w.disk(white,*at(u-6,-10),85,7,9)
    w.stroke(ink,91,[at(k*8,-81+1.5*k*k) for k in range(-5,6)],7)
    for u,v,r in [(-61,120,48),(61,115,37),(50,86,20),(50,67,16)]:
        w.disk(amber,*at(u,v),81,r,r)
    for drop,color,d in [(-18,honey,86),(0,lemon,89)]:
        w.panel(color,*at(0,134+drop),d,160,91,21)
    w.panel(white,*at(0,159),92,103,10,4)
    for u,v,r in [(-448,269,51),(451,-213,40),(370,340,36),
                  (-373,-346,36),(478,238,18),(-463,-193,21)]:
        spark(w,x+u,z+v,81,r)


toast_print(west)

def utensil_rail(w):
    # The existing crockery shelf stops at z=425 and projects to d=203.
    # A brass pot rail underneath it leaves room for the hung tools.
    for x in (-824,264):
        scene.lathe(brass,w.p(x,343,0),[(29,0),(29,18),(22,25),(11,25),
                                       (11,102),(0,102)],14,w.front)
    scene.lathe(brass,w.p(-869,343,104),[(0,0),(16,0),(16,21),(10,26),
                                         (10,1152),(16,1157),(16,1178),(0,1178)],
                12,w.right)
    for x in (-708,-541,-380,-226,48):
        w.tube(brass,121,[(x,351),(x,319),(x-11,305),(x,295),(x+11,305)],5)
    for x,handle in [(-708,rose),(-541,teal),(-380,amber),(-226,blue)]:
        w.panel(handle,x,239,135,34,132,15,23)
        w.panel(cream,x-8,231,137,4,83)
        w.disk(ink,x,292,138,7,7,12)
        w.panel(silver,x,148,133,18,72,thickness=13)
        w.panel(brass,x,177,139,37,17,thickness=27)
    # Balloon whisk in three rotated loops.
    for theta in (0,pi/3,2*pi/3):
        path = [w.p(-708+r*cos(theta),z,121+r*sin(theta))
                for r,z in [(-3,127),(-16,101),(-38,49),(-40,16),(-31,-5),
                            (-19,-17),(0,-21),(19,-17),(31,-5),(40,16),
                            (38,49),(16,101),(3,127)]]
        scene.cord(silver,path,3.8,6,w.front*cos(theta)-w.right*sin(theta))
    # Slotted turner, polished ladle, and a wooden spoon.
    w.panel(silver,-541,57,138,90,134,14,14)
    for x in (-564,-541,-518):
        w.panel(navy,x,57,141,11,82,5)
    scene.lathe(silver,w.p(-380,64,126),[(0,-32),(33,-24),(52,-11),(60,0),
                                        (57,7),(30,14),(0,18)],24,w.front)
    w.disk(navy,-380,63,146,49,49)
    w.disk(teal,-380,58,149,43,39)
    w.disk(mist,-396,75,151,15,10)
    scene.lathe(wood,w.p(-226,62,132),[(0,-18),(42,-8),(46,3),(37,14),
                                       (0,19)],20,w.front)
    w.disk(honey,-226,65,154,32,38)
    # Gingham towel, woven as a single pleated cloth with a turned hem.
    xs = [-122 + 34*i for i in range(11)]
    depths = [112,136,157,144,122,152,168,142,120,143,128]
    heights = [356,321,286,251,216,181,146,111,76,41,6,-29,-64,-99,-109,-125]
    with scene.pivot('LiveTowel', w.p(48,343,104)):
        for row,(high,low) in enumerate(zip(heights,heights[1:])):
            for j in range(len(xs)-1):
                color = (white,blush,red)[row%2+j%2] if row<13 else (red,cream)[row%2]
                def point(i,z):
                    fold = (356-z)/481
                    return w.p(xs[i]+fold*12,z+fold*(depths[i]-135)*.24,
                               137+(depths[i]-137)*(.3+.7*fold))
                scene.tile(color,[point(j,low),point(j+1,low),
                                  point(j+1,high),point(j,high)])


utensil_rail(east)


def awning(w):
    # The pantry hutch sits between the two south-facing chair backs.
    w.panel(navy,0,824,33,1920,1110,39,33,flush=True)
    w.panel(teal,0,824,36,1854,1064,26)
    for i in range(-7,8):
        w.panel(mint,i*118,825,40,113,1022)
        w.panel(mist,i*118-49,825,43,6,1022)
    for x in (-898,898):
        w.panel(blue,x,822,288,88,1112,thickness=262)
        w.panel(cream,x,821,298,54,1041,thickness=10)
        w.panel(shell,x,821,302,31,994)
    for z in (264,788,1370):
        w.panel(bark,0,z,347,1970,54,thickness=343)
        w.panel(honey,0,z+10,353,1980,38,thickness=352)
        w.panel(oat,0,z+22,356,1974,9)
        w.panel(brass,0,z-12,356,1961,8)
    for i in range(-7,8):
        x = i*132
        light,shade = (rose,red) if i%2 else (white,cream)
        scene.tile(light,[w.p(x-66,1280,380), w.p(x+66,1280,380),
                          w.p(x+66,1475,19),w.p(x-66,1475,19)])
        w.polygon(shade,380,[(x-66,1280)]+[
            (x-66*cos(j*pi/10),1234-66*sin(j*pi/10)) for j in range(11)
        ]+[(x+66,1280)])
        # This seam lies flat against the scallop. One facing strip
        # replaces a round cord with five sides along each of the 15 hems.
        for j in range(10):
            w.polygon(shell,382,[(x-(64+r)*cos(k*pi/10),1241-(60+r)*sin(k*pi/10))
                                  for k,r in [(j,-4),(j+1,-4),(j+1,4),(j,4)]])
    for x in (-687,687):
        # Curled metal brackets below the bottom plank.
        w.panel(navy,x,160,63,38,200,thickness=58)
        scene.cord(brass,[w.p(x,z,d) for z,d in [
            (75,53),(97,67),(146,86),(194,146),(218,212),(232,298)]],16,8,w.right)


def tin(w,x,z,height,r,color,berry_color):
    p = w.p(x,z,191)
    # The lid encloses the neck. Leave the covered opening hollow.
    scene.lathe(color,p,[(r-12,0),(r,12),(r,height-47),(r-8,height-34)],20)
    scene.lathe(brass,p,[(r+2,14),(r+2,24)],20)
    scene.lathe(brass,p,[(r+2,height-72),(r+2,height-61)],20)
    scene.lathe(cream,p,[(r-8,height-42),(r+6,height-41),(r+6,height-26),
                         (r-10,height-13),(37,height),(0,height)],20)
    scene.lathe(brass,p,[(15,height-3),(17,height+11),(30,height+20),
                         (25,height+31),(0,height+38)],12)
    z += height*.46
    # Rimmed porcelain labels and fruit motifs.
    scene.lathe(cream,w.p(x,z,191+r),[(73,-39),(73,-2),(67,5),(0,5)],
                18,w.front)
    w.disk(oat,x,z,198+r,58,58)
    w.disk(white,x,z,200+r,54,54)
    for dx in (-13,13):
        w.disk(berry_color,x+dx,z-10,203+r,23,26,16)
    w.stroke(leaf,209+r,[(x,z+4),(x,z+23),(x+14,z+39)],4)
    w.disk(lime,x-12,z+26,210+r,15,8,12)
    w.disk(white,x-19,z-4,212+r,6,9,10)


def bowl(w,x,z,r,color,stacked=False):
    steps = 16 if stacked else 20
    p = w.p(x,z,195)
    scene.lathe(color,p,[(0,0),(.49*r,0),(.52*r,10),(.82*r,r*.37),
                         (.96*r,r*.65),(r,.85*r),(.94*r,.88*r),
                         (.86*r,.65*r),(0,.2*r)],steps)
    scene.lathe(cream,p,[(.887*r,.49*r),(.955*r,.62*r)],steps)
    scene.lathe(brass,p,[(.97*r,.68*r),(1.016*r,.85*r)],steps)


def sugared_rolls(w):
    # Cinnamon spirals peeking over a shallow dish.
    bowl(w,-559,293,149,rose)
    for x,z,d,r in [(-607,440,185,69),(-500,432,237,62),(-547,529,165,65)]:
        scene.lathe(honey,w.p(x,z,d),[(0,-55),(.8*r,-48),(r,-35),
                                    (r,23),(.86*r,32),(0,35)],20,w.front)
        w.disk(oat,x,z,d+36,.9*r,.9*r)
        w.stroke(bark,d+39,[(x+cos(t*.42)*(7+t*1.6),z+sin(t*.42)*(7+t*1.6))
                            for t in range(30)],5)


awning(south)
for x,h,r,c,f in [(-170,304,113,blue,rose),(125,376,129,red,amber),
                  (409,281,108,teal,berry),(665,316,106,amber,red)]:
    tin(south,x,293,h,r,c,f)
sugared_rolls(south)
for x,z,n in [(-595,817,3),(-244,817,2)]:
    for i in range(n):
        bowl(south,x,z+84*i,144,(blue,cream,rose)[i],stacked=i+1<n)

def kettle(w):
    # Bulbous enamel kettle; the spout flares out from the left shoulder.
    p = w.p(375,817,186)
    scene.lathe(amber,p,[(110,0),(145,14),(161,47),(163,98),
                         (151,147),(128,181),(90,206),(74,213),(0,213)],32)
    scene.lathe(brass,p,[(151,19),(164,45),(164,51)],32)
    scene.lathe(red,p,[(90,202),(103,214),(94,225),(47,243),
                       (24,247),(0,247)],24)
    scene.lathe(navy,p,[(16,244),(32,260),(30,274),(0,281)],16)
    for start in (0,12):
        w.tube(navy,186,[(375+184*cos(t*pi/18),914+230*sin(t*pi/18))
                         for t in range(start,start+7)],17,8)
    w.tube(bark,186,[(375+184*cos(t*pi/18),914+230*sin(t*pi/18))
                     for t in range(6,13)],25,10)
    for dx in (-167,167):
        scene.lathe(brass,w.p(375+dx,915,156),[(23,0),(23,60),(19,66),(0,66)],
                    12,w.front)
    axis = (-w.right+Z).normalized()
    tip = w.p(265,903,186)
    scene.lathe(amber,tip,[(79,0),(71,68),(37,145),(32,208),(41,227)],16,axis)
    scene.lathe(brass,tip,[(43,223),(43,237),(35,237)],16,axis)
    scene.lathe(ink,tip,[(35,234),(0,234)],16,axis)
    w.disk(red,375,921,352,67,62)
    for i in range(6):
        w.disk(cream,375+31*cos(i*pi/3),921+31*sin(i*pi/3),354,17,17,12)
    w.disk(lemon,375,921,356,16,16)


def fruit_print(w,x,z,kind):
    # Two companions to the toast poster. Acid colours and cut-paper shapes.
    framed(w,x,z,590,762,blue if kind else red)
    if kind:
        for i,j in [(-104,-102),(78,-132)]:
            w.stroke(leaf,68,[(x+i,z+j),(x+i*.75,z+22),(x+34,z+174)],10)
            w.disk(berry,x+i,z+j,75,97,96,32)
            w.disk(red,x+i,z+j+15,77,95,85,32)
            w.disk(rose,x+i-27,z+j+34,80,54,43)
            w.disk(white,x+i-42,z+j+37,82,17,23)
        w.polygon(lime,75,[(x+32,z+167),(x-34,z+142),(x-92,z+153),
                            (x-172,z+234),(x-81,z+241),(x-16,z+221)])
        w.polygon(leaf,78,[(x+36,z+161),(x+76,z+203),(x+122,z+215),
                            (x+197,z+202),(x+142,z+151),(x+97,z+143)])
        spark(w,x-129,z+42,76,45)
        spark(w,x+129,z+54,76,21)
    else:
        w.disk(honey,x,z-42,65,194,194,44)
        w.disk(lemon,x,z-26,67,193,193,44)
        w.disk(cream,x,z-26,69,170,170,44)
        for i,t in enumerate(angles(9)):
            w.polygon(amber if i%2 else oat,72,[(x+19*cos(t+.35),z-26+19*sin(t+.35))]
                      +[(x+154*cos(t+.06+.145*k),z-26+154*sin(t+.06+.145*k))
                        for k in range(5)])
        w.polygon(leaf,74,[(x-24,z+162),(x+30,z+233),(x+86,z+262),
                            (x+182,z+265),(x+122,z+186),(x+64,z+166)])
        spark(w,x-130,z+201,79,44)
        spark(w,x+171,z-228,79,33)


kettle(south)
fruit_print(south,-1594,850,False)
fruit_print(south,1594,850,True)


def basil(w,x,z,pot):
    # Folded leaves. The ridge lies proud of both sides of each blade.
    w.panel(bark,x,z-19,321,522,38,thickness=321,flush=True)
    w.panel(honey,x,z-9,325,526,15)
    for dx in (-162,162):
        w.panel(brass,x+dx,z-97,45,34,132,thickness=45)
        scene.cord(brass,[w.p(x+dx,z+h,d) for h,d in [
            (-153,21),(-111,76),(-68,142),(-46,206),(-42,267)]],12,6,w.right)
    p = w.p(x,z,173)
    scene.lathe(pot,p,[(0,0),(87,0),(107,15),(130,185),(135,196),(117,213)],18)
    scene.lathe(cream,p,[(134,153),(142,162),(142,190),(138,208),(113,211)],18)
    scene.lathe(bark,p,[(126,207),(0,207)],20)
    scene.lathe(brass,p,[(113,43),(119,64)],18)
    for i,(dx,h,d) in enumerate([(-193,435,99),(-91,550,162),(17,619,93),
                                  (147,517,152),(219,381,172),(29,417,252),
                                  (-134,356,228),(122,329,298)]):
        if pot==blue:
            dx, h = -dx*.91, h*.89
        elif pot==teal:
            h += 21*i
        stem = w.p(x+dx*.53,z+h-71,d)
        tip = w.p(x+dx,z+h,d+39)
        scene.cord(leaf,[p+Z*191,stem,tip],8,5,w.front)
        for side in (-1,1):
            start = stem if side==-1 else tip
            reach = w.right*side*(109+12*cos(i)) + Z*(69+18*sin(i) if i<6 else -70)
            width = (w.right*reach.z - Z*side*99).normalized()*(36+i*1.65)
            center = start+reach*.56
            rim = [start,start+.25*reach+width*.8,center+width,
                   start+reach*.78+width*.58,start+reach,
                   start+reach*.78-width*.58,center-width,start+.25*reach-width*.8]
            if (rim[1]-start).cross(reach).dot(w.front)<0:
                rim.reverse()
            scene.loft((lime,0x68B55E,0x45A668)[(i+side)%3],
                       [rim,[center+w.front*28]])
            scene.loft(leaf,[rim[::-1],[center-w.front*7]])


basil(east,-2248,428,teal)
basil(west,-587,451,blue)
basil(west,1779,565,rose)

def potholder(w,x,z,cloth,thread):
    # Stitched pads on porcelain pegs, hanging under the kitchen clock.
    scene.lathe(brass,w.p(x,z+125,0),[(16,0),(16,35),(22,49),(0,56)],12,w.front)
    w.tube(thread,32,[(x-28,z+65),(x-8,z+139),(x+8,z+139),(x+28,z+65)],6)
    w.panel(thread,x,z,49,195,210,29,25)
    w.panel(cloth,x,z,52,174,189,25)
    for i in range(-2,3):
        for sign in (-1,1):
            a = max(-76,56*i-76)
            b = min(76,56*i+76)
            w.polygon(thread,55+sign,[(a+x,z+sign*(a-56*i)-3),
                                       (b+x,z+sign*(b-56*i)-3),
                                       (b+x,z+sign*(b-56*i)+3),
                                       (a+x,z+sign*(a-56*i)+3)])
    w.disk(cream,x,z,58,39,39)
    w.disk(amber,x,z,60,21,21)


potholder(east,597,411,rose,berry)
potholder(east,886,450,blue,mint)


def apple_clock(w):
    """Dress the existing dial. Its face is 45 mm off the plaster."""
    x,z = 760,1000
    p = w.p(x,z,0)

    def peel(scale,depth):
        # Two lobes at the stalk, a narrower waist towards the bottom.
        return [w.p(x+scale*287*cos(t)*(1+.085*sin(t)),
                    z+scale*sin(t)*(309-69*sin(t)**10),depth)
                for t in angles(48)]

    def circle(r,d):
        return ring(p+w.front*d,w.right*r,Z*r,48)

    scene.loft(berry,[peel(.93,2),peel(.99,20),peel(1,49)])
    scene.loft(0xE31B44,[peel(1,49),peel(.985,73),peel(.93,89),circle(216,94)])
    scene.loft(oat,[circle(216,94),circle(212,101),circle(203,101)])
    scene.loft(brass,[circle(203,101),circle(194,88),circle(194,42)])
    w.tube(bark,43,[(x,z+218),(x-13,z+307),(x-50,z+375)],19,9)
    w.tube(wood,59,[(x+4,z+238),(x-8,z+309),(x-40,z+372)],6,5)
    # A folded leaf, with a pale midrib raised above the two surfaces.
    stem, tip = w.p(x-9,z+296,53),w.p(x+193,z+396,62)
    ridge = w.p(x+81,z+353,95)
    edge = [stem,w.p(x+61,z+288,62),w.p(x+142,z+315,69),tip,
            w.p(x+106,z+415,47),w.p(x+34,z+388,49)]
    for i,a in enumerate(edge):
        b = edge[(i+1)%len(edge)]
        scene.tile(leaf if i<3 else 0x70BC37,[a,b,ridge])
        scene.tile(leaf,[b,a,ridge-w.front*25])
    scene.cord(lime,[stem,ridge,tip],5,5,w.front)
    for a,b,h,c in [(-196,153,21,blush),(-234,96,13,cream),(-243,59,7,blush)]:
        w.disk(c,x+a,z+b,95,h*.56,h,12)
    # The twelve original markers and the hands remain visible in the recess.
    for i,t in enumerate(angles(60)):
        if i%5:
            w.disk(brass,x+176*sin(t),z+176*cos(t),47,3.8,3.8,6)
    scene.lathe(brass,p,[(14,50),(17,57),(14,65),(0,65)],16,w.front)
    w.disk(red,x,z,66,10,10,14)
    # A short heart pendulum in front of the two potholders.
    axle = w.p(x,z-220,108)
    scene.lathe(brass,axle,[(25,-37),(24,2),(20,9),(0,9)],16,w.front)
    w.disk(oat,x,z-220,118,12,12,12)
    with scene.pivot('LivePendulum',axle):
        scene.lathe(brass,axle,[(8,0),(8,143)],8,-Z)
        bob = axle-Z*157
        scene.lathe(brass,bob,[(0,-14),(44,-14),(51,-6),(51,7),(45,13),(0,13)],24,w.front)
        w.disk(oat,x,z-377,122,43,43)
        w.disk(cream,x,z-377,123,38,38)
        w.polygon(red,125,[(x+26*sin(t)**3,z-374+1.57*(13*cos(t)-5*cos(2*t)
                           -2*cos(3*t)-cos(4*t))) for t in angles(24)])
        w.disk(blush,x-12,z-361,126,4,4,8)


apple_clock(east)


def fruit_service(w):
    """Crockery at the exact centres of the plates and cups in FirstPersonTrackArt."""
    for x,band in [(-620,red),(10,teal)]:
        # The base of the dish is 51 mm from the wall, the well 54.6,
        # and the porcelain lip 75. Rest it in a pair of beech shoes.
        for side in (-1,1):
            u = x+side*55
            w.panel(wood,u,879,72,27,103,thickness=35)
            w.panel(honey,u,885,85,32,115,7,14)
            w.disk(oat,u,925,87,8,8,10)
        w.panel(bark,x,846,70,136,19,thickness=26)
        scene.lathe(band,w.p(x,1040,0),[(121,76),(111,76)],32,w.front)
        for t in angles(16):
            w.disk(white,x+116*cos(t),1040+116*sin(t),77,2.7,2.7,6)
        if band==red:
            for sign,c in [(-1,berry),(1,red)]:
                u = x+sign*28
                w.polygon(leaf,56,[(u-3,1020),(u+4,1020),(x+12,1088),(x+6,1088)])
                w.disk(c,u,1019,57,26,26,18)
                w.disk(blush,u-9,1028,58,6,8,9)
            w.polygon(lime,57,[(x+8,1080),(x-20,1071),(x-42,1085),(x-13,1091)])
        else:
            w.disk(amber,x,1040,56,62,62,32)
            w.disk(cream,x,1040,57,54,54,32)
            for i,t in enumerate(angles(8)):
                w.polygon(oat if i%2 else amber,58,
                          [(x+8*cos(t+.39),1040+8*sin(t+.39))]+
                          [(x+49*cos(t+.05+k*.227),1040+49*sin(t+.05+k*.227))
                           for k in range(4)])

    for x,c in [(-650,red),(10,teal)]:
        base = w.p(x,463,91)
        scene.lathe(c,base,[(0,0),(81,0),(90,8),(90,12),(78,8),(0,7)],20)
        scene.lathe(brass,base,[(90,10),(91,14),(84,14)],20)
        scene.lathe(c,base,[(67,104),(69,117)],28)
        scene.lathe(brass,base,[(70,127),(71,131)],28)
        # A cocoa surface below the rim, with two small cream hearts.
        scene.lathe(bark,base,[(61,132),(0,132)],24)
        for i in (-1,1):
            scene.tile(cream,[base+Z*133+w.right*(i*23-17*sin(t)**3)
                              -w.front*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t))
                              for t in angles(24)])


fruit_service(east)


def honey_pot(w):
    # A ribbed honey jar tucked between the two cups.
    x = -299
    p = w.p(x,463,106)
    scene.lathe(honey,p,[(71,0),(86,9),(86,136),(77,155),(60,164),(60,185)],20)
    scene.lathe(amber,p,[(87,24),(88,118),(84,141)],20)
    scene.lathe(wood,p,[(60,180),(64,190),(64,202),(57,207),(0,207)],16)
    scene.lathe(oat,p,[(56,207),(0,209)],16)
    bee(scene, p+Z*208, w.front)
    # A cloth cap with alternating petals and a narrow band of red twine.
    edge = [p+76*(w.right*cos(t)+w.front*sin(t))+Z*(159 if i%2 else 146)
            for i,t in enumerate(angles(24))]
    neck = ring(p+Z*187,w.right*63,w.front*63,24)
    for i in range(24):
        scene.tile(cream if (i//2)%2 else red,[edge[i-1],neck[i-1],neck[i],edge[i]])
    scene.lathe(berry,p,[(68,177),(68,186)],20)
    # A little bee on a white porcelain medallion.
    scene.lathe(wood,w.p(x,538,0),[(51,166),(51,195),(0,196)],20,w.front)
    w.disk(cream,x,538,197,46,46)
    for dx in (-11,10):
        w.disk(mint,x+dx,554,198,10,15,10)
    w.disk(ink,x,530,199,29,17,16)
    for dx in (-9,6):
        w.panel(lemon,x+dx,530,200,8,29)
    w.disk(white,x+18,535,200,4,4,8)


honey_pot(east)
baker(scene, east)
scene.save()
