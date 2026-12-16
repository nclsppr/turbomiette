"""Willow picnic hamper. Blender +Y points up the map, pivot at picnic-basket."""
from math import cos, sin, tau, pi
from pathlib import Path
import json
import runpy

from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).with_name('outdoor_mesh.py')))
scene = kit['Set']('picnic')
X, Y, Z = kit['X'], kit['Y'], kit['Z']
angles, ring = kit['angles'], kit['ring']

rush = [0xCF7939,0xBB632B,0xD78A40,0xCD7230,0xAB572A]
mahogany, willow, trim = 0x7E401E, 0xE49A4A, 0xF5B464
linen, shadow, salmon, jam = 0xFFF0C9, 0xFFCC95, 0xFF9083, 0xD42C3E
brass, silver = (0xFFC55A,.27,.54), (0xD2DADD,.26,.56)
wine, enamel = (0x762031,.31,0), (0xCC233E,.35,0)


def outline(z, extra=0):
    """28 stakes at even intervals around a slightly flared rounded rectangle."""
    r = 62 + extra
    x = 151 + z*.16
    y = 81 + z*.115
    corners = ((x,y),(-x,y),(-x,-y),(x,-y))
    for j,(cx,cy) in enumerate(corners):
        for i in range(4):
            t = (j+i/4)*pi/2
            yield Vector((cx+r*cos(t),cy+r*sin(t),z))
        dx,dy = corners[(j+1)%4]
        count = 12 if j%2==0 else 8
        for i in range(count):
            yield Vector((cx+(dx-cx)*i/count+r*cos((j+1)*pi/2),
                          cy+(dy-cy)*i/count+r*sin((j+1)*pi/2),z))


# Solid lining and crossed willow. Each course steps over alternate stakes.
scene.loft(mahogany, [[Vector((0,0,1))],list(outline(1,-19)),list(outline(12,-6)),
                      list(outline(218,-6)),list(outline(219,-16)),list(outline(44,-15)),
                      [Vector((0,0,44))]])
for i in range(10):
    z = 20+i*20
    strand = list(outline(z))
    inner = list(outline(z,-4))
    path = [p+(p-inner[j])*(-1)**(j+i) for j,p in enumerate(strand)]
    # Keep the full roll at the opening. Below the cloth, join the
    # inner edge straight back to the seam against the solid lining.
    if i == 9:
        scene.cord(rush[i%5],path,(11.4,6),5,closed=True)
    else:
        rows = []
        for j,p in enumerate(path):
            tangent = (path[(j+1)%len(path)]-path[j-1]).normalized()
            rows.append(ring(p,Z*11.4,tangent.cross(Z)*6,5)[:4])
        scene.loft(rush[i%5],rows,closed=True)
# Each upright is straight. Two rings suffice between the rims.
for j in range(0,56,2):
    # The top and bottom rims cover both cut ends.
    radial = (list(outline(0,1))[j]-list(outline(0))[j]).normalized()
    start,end = [list(outline(z,3))[j] for z in (9,220)]
    axis = (end-start).normalized()
    u = (radial-axis*axis.dot(radial)).normalized()
    scene.loft(willow if j%6 else rush[1],[ring(p,u*7,axis.cross(u)*10,5) for p in (start,end)])
for z,r,mat in [(9,9,mahogany),(17,5,willow),(209,7,mahogany),(220,11,rush[2])]:
    scene.cord(mat,list(outline(z,3)),r,4 if r<8 else 5,closed=True)

# Gingham follows the folds of a tucked cloth, including its hanging edge.
def cloth(i,j):
    x = i*21
    y = j*21
    z = 178+5*cos(i*1.35+j*.85)+3.5*sin(j*.95-i*.43)
    if j <= -6 and -9 <= i <= -2:
        y,z = { -6:(-126,187), -7:(-147,217), -8:(-158,236),
                -9:(-178,239), -10:(-190,222), -11:(-192,201),
                -12:(-191,179), -13:(-190,157) }[j]
        y += 2*sin(1.4*i)
        z += 3*sin(i*.91)
    return Vector((x,y,z))


for i in range(-10,10):
    for j in range(-13 if -9<=i<-2 else -7,7):
        corners = [cloth(i,j),cloth(i+1,j),cloth(i+1,j+1),cloth(i,j+1)]
        color = [jam,salmon,linen][i%2+j%2]
        scene.tile(color,corners)
scene.cord(linen,[cloth(i,-13) for i in range(-9,-1)],2.3,5,normal=Y)

# The canes end inside the two rolled brass ferrules. A flattened leather
# grip follows the bend, leaving the clearance below the handle intact.
teal, leaf, honey = 0x07595C, 0x45AD76, 0xFFB21A
cocoa, cream, berry = 0x391E2E, 0xFFF4CF, 0xEC1944


def bend(i):
    t = i*pi/24
    point = Vector((0,174*cos(t),212+232*sin(t)))
    outward = Vector((0,232*cos(t),174*sin(t))).normalized()
    return point, outward


def handle():
    for dx,r,color in [(-9,6.8,rush[1]),(9,6.8,rush[1]),(0,8.5,willow)]:
        for half in (range(9), range(16,25)):
            rows = []
            for i in half:
                point, outward = bend(i)
                rows.append(ring(point+dx*X,X*r,outward*r,6))
            scene.loft(color,rows)

    def section(i, w, h):
        p,n = bend(i)
        p -= Z*(4-abs(i-12))
        return [p+X*x+n*y for x,y in [(w,-h*.54),(w,h*.54),(w-5,h),(-w+5,h),
                                        (-w,h*.54),(-w,-h*.54),(-w+5,-h),(w-5,-h)]]

    scene.loft(teal,[section(i,20,9.5) for i in range(8,17)])
    for s in (-1,1):
        rim = [section(12+s*i,w,h) for i,w,h in
               [(3.32,19,9),(3.4,22,12),(3.91,22,12),(4.1,18,10)]]
        scene.loft(brass,rim[::s])
        scene.tile(brass,rim[-1][::s])
        for j in range(9,15):
            # Saddle stitches run along both edges of the leather.
            stitch = []
            for i,d in [(j+.2,-1),(j+.2,1),(j+.77,1),(j+.77,-1)]:
                p,n = bend(i)
                stitch.append(p+X*(20.4*s)+n*(2*d)-Z*(4-abs(i-12)))
            scene.tile(shadow,stitch[::s])


handle()

for side in (-1,1):
    scene.cord(mahogany,[(0,side*(175+z*.048),z) for z in (114,239)],(17,5),8,X)
    for z in (126,211):
        hub = Vector((0,side*(180+z*.048),z))
        scene.lathe(brass,hub,[(6,-1),(5,2),(0,3)],9,Y*side)


# Curved, double-sided ribbon tails. The centre of each hem turns
# back towards the knot to form a swallowtail, edged in red piping.
def tail(s):
    cuts = [-15,-12,-9,0,9,12,15]
    fabric = [linen,jam,linen,linen,jam,linen]
    def row(x,y,z,fork=0):
        return [Vector((s*(x+.8*u),-y,z+.6*u))+Vector((-.6*s,0,.8))*fork*(1-abs(u)/15)
                for u in cuts]
    rows = [row(5,191,153),row(26,195,134),row(49,191,109),row(70,183,78,18)]
    for a,b in zip(rows,rows[1:]):
        for i,mat in enumerate(fabric):
            scene.tile(mat,[a[i],b[i],b[i+1],a[i+1]][::s])
        if b is not rows[-1]:
            scene.tile(shadow,[a[0],a[-1],b[-1],b[0]][::s])
    a,b = rows[-2:]
    for i,j in [(0,3),(3,6)]:
        scene.tile(shadow,[a[i],a[j],b[j],b[i]][::s])


# Two satin loops, each painted along the woven direction.
for side in (-1,1):
    loop = [(0,-190,156),(25*side,-201,164),(57*side,-203,174),
            (81*side,-200,174),(87*side,-190,168),(82*side,-180,161),
            (61*side,-180,158),(38*side,-181,158),(0,-186,154)]
    sections = []
    for j,p in enumerate(loop):
        v = (Vector(loop[min(j+1,8)])-Vector(loop[max(0,j-1)])).normalized()
        u = (Z - v*Z.dot(v)).normalized()
        width = [9,15,21,24,24,24,21,13,9][j]
        sections.append(ring(p,u*width,v.cross(u)*4,8))
    scene.canopy(linen, [[Vector(loop[0])]] + sections + [[Vector(loop[-1])]])
    tail(side)


def ellipse(x, y, a, b, angle=0, count=10):
    u, v = cos(angle), sin(angle)
    return [(x+a*u*cos(t)-b*v*sin(t), y+a*v*cos(t)+b*u*sin(t)) for t in angles(count)]


def patch(point, mat, outline, depth, thickness=0):
    # A narrow rolled edge for cut-out shapes and a flat embroidered face.
    # Counter-clockwise when viewed from outside, including mirrored pieces.
    assert sum(x*v-y*u for (x,y),(u,v) in zip(outline,outline[1:]+outline[:1])) > 0
    front = [point(x,y,depth) for x,y in outline]
    if thickness:
        cx, cy = [sum(a)/len(a) for a in zip(*outline)]
        scene.loft(mat, [[point(x,y,depth-thickness) for x,y in outline],
                         [point(cx+1.04*(x-cx),cy+1.04*(y-cy),depth-1.3) for x,y in outline],
                         front])
    scene.tile(mat,front)


# The little ladybird on the knot matches the two sentries on the pinecones.
def clasp():
    def face(u,v,d):
        return Vector((u,-d,155+v))

    patch(face,brass,ellipse(0,0,23,24,count=20),205,18)
    patch(face,cocoa,ellipse(0,0,20,21,count=20),205.6)
    wing = [(1,2),(7,3),(13,7),(18,1),(17,-7),(12,-14),(4,-18),(1,-17)]
    for s in (-1,1):
        patch(face,berry,[(s*x,y) for x,y in wing][::-s],207,2)
        for x,y,r in [(10,-2,3.2),(7,-11,2.6)]:
            patch(face,cocoa,ellipse(s*x,y,r,r,count=7),207.6)
        patch(face,cream,ellipse(s*6,11,3.5,4,count=10),206)
        patch(face,cocoa,ellipse(s*6+.45,11.2,2.3,2.9,count=8),206.8)
        patch(face,0xFFFFFF,ellipse(s*6-.12,12.3,.85,.97,count=6),207.6)
        patch(face,salmon,ellipse(s*10,7,2,1.2,count=6),206)
        scene.cord(cocoa,[face(s*7,17,203),face(s*10,24,202),face(s*16,27,199)],1.5,5,Y)
        scene.bead(honey,face(s*16,27,199),(3.5,3.5,3.5),6,3)
    patch(face,cream,[(-2.9,8),(-1.5,5.5),(0,5),(1.5,5.5),(2.9,8)],206)


def embroidery():
    # Match the enamel daisies on the flask. Work on the outside of
    # the curved grip, under its original 451 mm height limit.
    for j in (10,12,14):
        def top(x,y,d):
            i = j-y/23
            p,n = bend(i)
            return p+X*x+n*(9.5+d)-Z*(4-abs(i-12))

        for t in angles(6):
            patch(top,cream,ellipse(7*cos(t),7*sin(t),6,3.2,t,7),.55)
        patch(top,honey,ellipse(0,0,4,4,count=9),1.15)


clasp()
embroidery()


# A rolled brass frame around the leather tie, above the fox. Depth
# follows the same slant as the strap and stays under the rear rivet.
def buckle():
    def tie(u,v,d):
        z = 167+v
        return Vector((-u,175+.048*z+d,z))

    def rim(w,h,r,d):
        return [tie(x,y,d) for x,y in kit['soft_rectangle'](w,h,r,2)]

    scene.loft(brass,[rim(22,21,6,-3),rim(22,21,6,6),rim(20,19,5,8),
                      rim(15,14,3,8),rim(14,13,3,5),rim(14,13,3,1)])
    heart = [(0,-10),(10,0),(10,5),(7,8),(4,8),(0,4),(-4,8),(-7,8),(-10,5),(-10,0)]
    patch(tie,berry,heart,8.8,5)
    patch(tie,cream,ellipse(-5,4,2.4,1.4,.35,7),9.35)
    for s in (-1,1):
        for y in (-36,-25,25,36,47,58):
            patch(tie,shadow,ellipse(10*s,y,1.1,3.4,count=6),4.8)


buckle()


# The felt badges follow the flare of the willow.
def panel(normal, x, z):
    right = Z.cross(normal)
    radius, flare = (213,.16) if normal.x else (143,.115)

    def point(a,b,d):
        return right*(x+a)+Z*(z+b)+normal*(radius+flare*(z+b)+d)

    return point


# A cub with stitched triangular ears above a cream bib, just below the stud.
def fox(p):
    half = [(0,-45),(28,-42),(57,-32),(77,-17),(88,-1),(76,11),(69,22),
            (77,48),(77,67),(73,74),(65,74),(46,65),(26,43),(18,37),(0,40)]
    face = half + [(-x,y) for x,y in reversed(half[1:-1])]
    patch(p, teal, face, 17, 12)
    patch(p, 0xFD692C, [(x*.91,y*.9-1 if y>0 else y*.91) for x,y in face], 18)
    for s in (-1,1):
        def mirror(path):
            return path if s>0 else [(-x,y) for x,y in reversed(path)]
        patch(p, 0xB22039, mirror([(39,37),(60,26),(64,42),(65,60),(49,49)]), 19)
        patch(p, cream, mirror([(0,-38),(24,-36),(51,-26),(71,-13),(80,0),
                                (66,7),(56,9),(44,5),(27,-7),(0,-13)]), 19)
        # Short stitches on the cream cheeks.
        for x,y,t in [(17,-35,.13),(28,-33,.34),(39,-29,.4),(50,-24,.6),(60,-17,.68)]:
            patch(p,0xCF7A42,ellipse(s*x,y,3.5,1.1,t*s,count=6),20)
        patch(p, cocoa, ellipse(s*32,6,7.7,10.5), 21, 4)
        patch(p, 0xFFFFFF, ellipse(s*32-2,10,2.6,3,count=7), 21.7)
        patch(p, salmon, ellipse(s*52,-7,9.5,5), 20)
    patch(p, cream, ellipse(0,-15,25,16,count=14), 20)
    patch(p, cocoa, [(-9,-11),(-4,-16),(0,-18),(4,-16),(9,-11),(8,-7),(-8,-7)], 22, 4)
    scene.cord(cocoa,[p(x,y,21) for x,y in [(-9,-19),(-6,-22),(0,-23),(6,-22),(9,-19)]],1.7,5,Y)


def cherries(p):
    centers = [(-18,-10),(20,-18)]
    for x,y in centers:
        scene.cord(teal,[p(x,y,14),p(x-2,15,16),p(-8,35,16),p(-1,48,16)],3.5,6,Y)
    patch(p,leaf,ellipse(14,32,20,8,-.38),18,8)
    for x,y in centers:
        patch(p,0x952444,ellipse(x,y,19,19,count=14),18,11)
        patch(p,berry,ellipse(x,y+2,17,16,count=13),19)
        patch(p,linen,ellipse(x-7,y+8,6,3,.8,count=8),20)


def bee(p):
    for x,y,angle,d in [(16,27,.75,17),(-8,29,1.92,15)]:
        patch(p,0xB0E9ED,ellipse(x,y,22,12,angle),d,9)
        patch(p,cream,ellipse(x,y,16,6,angle),d+.5)
    patch(p,cocoa,[(-40,1),(-50,-2),(-39,-6)],16)
    patch(p,cocoa,ellipse(0,-3,41,29,count=20),18,11)
    patch(p,honey,ellipse(18,-3,20,24,count=16),19)
    for x,h in [(-23,17),(-7,24)]:
        patch(p,honey,[(x-4,-h-3),(x+4,-h-3),(x+2,-3),
                       (x+4,h-3),(x-4,h-3),(x-6,-3)],19)
    patch(p,cocoa,ellipse(21,1,5.5,7),20)
    patch(p,0xFFFFFF,ellipse(20,4,2.2,2.3,count=6),21)
    patch(p,0xFA5947,ellipse(12,-10,6,4,count=8),20)
    scene.cord(cocoa,[p(x,y,20) for x,y in [(25,-10),(28,-12),(32,-12),(36,-10)]],1.6,5,Y)
    scene.cord(teal,[p(x,y,15) for x,y in [(29,14),(36,22),(46,23)]],2.1,5,X)
    scene.bead(teal,p(46,23,15),(4,4,4),7,4)


def flower(p, petals, pollen):
    for x,t in [(-27,-.46),(26,.58)]:
        patch(p,teal,ellipse(x,-32,28,11,t),14,8)
        patch(p,leaf,ellipse(x,-32,22,6,t),15)
    # Trace one scalloped piece to keep neighbouring petals from overlapping.
    edge = []
    for t in angles(7):
        for a in [-1.2, -.75, -.35, 0, .35, .75, 1.2]:
            x,y = 22+20*cos(a), 12*sin(a)
            edge.append((x*cos(t)-y*sin(t),x*sin(t)+y*cos(t)))
    patch(p,petals,edge,17,10)
    patch(p,pollen,ellipse(0,0,17,17,count=16),20,7)


fox(panel(Y,0,76))
cherries(panel(-Y,-129,91))
bee(panel(-Y,132,108))
flower(panel(-X,0,104),cream,honey)
flower(panel(X,0,104),honey,0xDD542A)

# Dimpled orchard fruit, each with a twig and folded leaf.
def apple(pos, color, size, angle):
    p = Vector(pos)
    axis = Vector((cos(angle),sin(angle),0))
    sections = [[p-29*size*Z]]
    for r,z in [(16,-37),(28,-34),(39,-19),(45,1),(46,12),(43,23),
                (35,31),(25,36),(17,35),(9,29)]:
        sections.append([p+size*(Vector((r*cos(t),r*sin(t),z))*(1+.035*sin(t*5+angle)))
                         for t in angles(16)])
    scene.canopy((color,.4,0),sections+[[p+24*size*Z]])
    scene.cord(0x5F3020,[p+size*(Z*h+axis*dx) for h,dx in [(22,0),(39,2),(56,11)]],
               2.8,7,X)
    q = p+size*(Z*44+axis*5)
    scene.loft(0x528526,[[q]]+[
        ring(q+(axis*d+Z*h)*size, Z.cross(axis)*w, Z*2, 6)
        for d,h,w in [(11,6,9),(26,10,12),(38,10,8)]]+[[q+(axis*52+Z*14)*size]])


apple((-154,50,207),0xCF2333,1.14,2.1)
apple((-73,-30,207),0xF4B217,.94,1.4)
apple((103,74,210),0x95BE32,1,1.7)

# Purple grapes tucked under the risen end of the baguette.
for i, (x,y,z) in enumerate([(-91,86,191),(-59,87,192),(-33,100,191),(-59,118,191),
                            (-90,118,194),(-79,57,195),(-48,56,195),(-100,55,195),
                            (-87,104,219),(-55,103,218),(-71,74,220),(-40,77,217)]):
    scene.bead(([0x563365,0x713567,0x453055][i%3],.38,0),(x,y,z),(17,17,18),7,5)
scene.cord(0x60832A,[(-72,85,220),(-80,91,251),(-101,82,261)],2.5,6,X)

# Two ripe cherries still joined at the stalk.
for x,y in [(156,62),(189,81)]:
    scene.bead((0xB42847,.32,0),(x,y,196),(19,19,19),10,6)
    scene.cord(0x60832A,[(x,y,207),(x+3,y+1,229),(167,71,253)],1.9,6,X)

# A diagonally packed baguette with actual relief under the floury slashes.
origin = Vector((43,2,222))
direction = Vector((-.51,.84,.18)).normalized()
across = Z.cross(direction).normalized()
up = direction.cross(across)
sections = []
for k in range(45):
    x = -176+8*k
    radius = 37*(1-(abs(x)/180)**3)**.5
    def bread(t):
        y = radius*cos(t)
        cut = min(abs(x-y*.58-mark) for mark in (-126,-63,0,63,126))
        height = radius*sin(t)*.91
        height -= max(0,1-cut/12)*8*max(0,sin(t))
        return origin+direction*x+across*y+up*height
    sections.append([bread(t) for t in angles(16)])
scene.canopy(0xE89532,[[origin-direction*180]]+sections+[[origin+direction*180]])
for mark in (-126,-63,0,63,126):
    # Each split swells at the centre, then tapers back into the crust.
    # Caps are buried. Keep the slant of the flour painted on the loaf.
    curve = []
    transverse = (direction-across*.58).normalized()
    for i in range(-4,5):
        y = i*5.4
        x = mark+y*.58
        r = 37*(1-(abs(x)/180)**3)**.5
        h = (r*r-y*y)**.5*(.91-5.8/r)
        center = origin+direction*x+across*y+up*h
        swell = 1-(i/4)**2
        curve.append(ring(center,up*(4.8*swell),transverse*(8*swell),6)
                     if swell else [center-2*up])
    scene.loft(0xFFE197,curve)

# Vacuum flask, rolled stainless cup, gaskets, and enamel trim.
base = (167,-37,145)
# Stop below the cloth and inside the gasket. Neither end is exposed.
scene.lathe(enamel,base,[(46,12),(46,166),(45,172),
                        (42,178),(36,181)],28,paint=[(0,1,4)])
scene.lathe(wine,base,[(39,178),(40,182),(40,187),(38,192)],28)
scene.lathe(silver,base,[(37,190),(39,190),(41,192),(41,232),(39,238),(35,241),
                        (30,242),(27,240),(0,240)],28)
for r,z,mat in [(46,57,brass),(46,68,brass),(46,161,brass),(41,197,mahogany)]:
    # Match the 28 facets of the flask and omit the buried arc of each bead.
    scene.lathe(mat,base,[(r-1,z-2),(r+1.6,z),(r-1,z+2)],28)


def daisy(point, length, width, petal_height, center_height):
    for t in angles(7):
        petal = ellipse(13*cos(t),13*sin(t),length,width,t)
        patch(point,cream,petal,petal_height)
    patch(point,honey,ellipse(0,0,8,8,count=12),center_height)


def flask_print(angle):
    # Wrap the narrow petals around the lacquered cylinder.
    def point(x,y,h):
        a = angle+x/46
        return Vector(base)+(46+h)*(X*cos(a)+Y*sin(a))+(113+y)*Z

    daisy(point,11,7,1.8,3.3)
    for x,t in [(-12,-.41),(13,.42)]:
        patch(point,leaf,ellipse(x,-24,10,4,t,count=8),1.6)


def cap(x,y,h):
    return Vector(base)+X*x+Y*y+Z*h


for i in range(4):
    flask_print(i*pi/2-.89)

# The enamel cap sits inside the rolled steel lip.
patch(cap,teal,ellipse(0,0,28,28,count=28),240.5)
daisy(cap,10,6,241.1,242)


def butterfly():
    # The two sets of wings fold back from the thorax. The hindwings
    # sit behind the forewings and carry the same eyespot on both sides.
    front = .6*X-.8*Y
    right = Z.cross(front)
    up = (12*Z-5*front)/13
    normal = (12*front+5*Z)/13
    origin = Vector(base)+front*22+Z*270
    ink, orange, mango, aqua = 0x172838, 0xF34C23, 0xFFA719, 0x5DE1D5

    def at(x,y,d=0):
        return origin+right*x+up*y+normal*d

    for s in (-1,1):
        def wing(x,y,d):
            return at(s*x,y,d-.34*(x-5))

        def panel(shape, depth):
            rim = [wing(x,y,depth) for x,y in shape[::s]]
            back = [p-normal*2.5 for p in rim]
            scene.loft(ink,[back,rim])
            scene.tile(ink,rim)
            scene.tile(ink,back[::-1])

        def paint(shape, color, depth, lift=0):
            offset = lift+.55
            for side in (-1,1):
                d = depth+(offset if side>0 else -2.5-offset)
                scene.tile(color,[wing(x,y,d) for x,y in shape[::s*side]])

        panel([(4,3),(10,-11),(21,-20),(30,-23),(36,-22),(40,-18),
               (47,-16),(51,-10),(51,-3),(45,7),(20,10)],-4)
        paint([(7,2),(15,-10),(25,-16),(35,-18),(46,-11),(45,4)],orange,-4)
        paint(ellipse(32,-10,8,7,count=10),ink,-4,.66)
        paint(ellipse(32,-10,5,4.4,count=9),aqua,-4,1.32)
        panel([(4,1),(25,-2),(42,0),(53,6),(58,14),(61,27),(60,35),
               (56,38),(48,38),(33,32),(15,21),(5,10)],0)
        paint([(7,4),(24,2),(42,5),(48,12),(42,27),(30,26),(16,18),(8,10)],orange,0)
        for cell in [[(10,9),(23,17),(36,22),(38,25),(30,24),(19,18)],
                     [(11,7),(28,9),(44,13),(41,19),(31,17)],
                     [(18,5),(39,6),(44,10),(31,8)]]:
            paint(cell,mango,0,.65)
        for x,y,r in [(36,30,2),(45,33,2.7),(54,32,3.6),(55,23,2.4),
                      (53,16,1.9),(49,10,1.4),(47,-9,2),(23,-18,1.4)]:
            paint(ellipse(x,y,r,r,count=7),cream,-4 if y<0 else 0,.32)

    # Banded abdomen, toes on the metal lip and curled feelers.
    scene.loft(ink,[[at(0,-24)]]+[ring(at(0,y),right*r,-normal*r,8)
                    for y,r in [(-15,5),(-2,7),(8,6),(13,4)]])
    for y,r in [(-12,5.8),(-6,6.8)]:
        scene.lathe(honey,at(0,y),[(r,-1.3),(r+.45,1.3)],8,up)
    scene.bead(teal,at(0,14,2),(12,11,10),12,6,normal)
    for s in (-1,1):
        scene.cord(ink,[at(s*3,-3),at(s*9,-12,6),
                        at(s*8,-27,-10),at(s*13,-28,-10)],1.35,5,right)
        scene.cord(ink,[at(s*4,21),at(s*9,31),at(s*18,35)],1.2,5,normal)
        scene.bead(honey,at(s*18,35),(3.3,3.3,3.3),7,4)
        scene.bead(ink,at(s*5,15,10),(3.3,4,2.2),8,4,normal)
        patch(at,0xFFFFFF,ellipse(s*5-.7,16,1.2,1.2,count=7),12.4)
        patch(at,salmon,ellipse(s*7,10,2.1,1.35,count=7),9.7)
    patch(at,cream,[(-2.6,11),(-1,9),(1,9),(2.6,11)],11)


butterfly()

runpy.run_path(str(Path(__file__).with_name("squirrel.py")))["stitch"](scene, kit)

runpy.run_path(str(Path(__file__).with_name("blue_tit.py")))["perch"](scene, kit)

# Keep the hamper, including the raised patches, inside the original Core box.
# One game unit is 1.25 mm in this set.
props = json.loads(Path(__file__).with_name('placements.json').read_text())['forest-picnic']
basket = next(prop for prop in props if prop['id'] == 'picnic-basket')
half_width, half_depth = basket['width']*.625, basket['depth']*.625
for points,_ in scene.batches():
    for i,p in enumerate(points):
        points[i] = Vector((p[0]*1.011, p[1]*(.884 if p[1]<0 else .957), p[2]-.89))
        x,y,z = points[i]
        assert abs(x) <= half_width and abs(y) <= half_depth and z >= 0, (x,y,z)
scene.save()
