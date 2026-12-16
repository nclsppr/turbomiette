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
    scene.cord(rush[i%5],[p+(p-inner[j])*(-1)**(j+i) for j,p in enumerate(strand)],
               (11.4,6),5,closed=True)
# Each upright is straight. Two rings suffice between the rims.
for j in range(0,56,2):
    scene.cord(willow if j%6 else rush[1],
               [list(outline(z,3))[j] for z in (9,220)],
               (7,10),5,normal=list(outline(0,1))[j]-list(outline(0))[j])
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

# Triple bent canes, with rolled leather anchor straps on the two faces.
for dx,r,color in [(-9,6.8,rush[1]),(9,6.8,rush[1]),(0,8.5,willow)]:
    path = [(dx,174*cos(i*pi/24),212+232*sin(i*pi/24)) for i in range(25)]
    scene.cord(color,path,r,6,X)
for side in (-1,1):
    scene.cord(mahogany,[(0,side*(175+z*.048),z) for z in (114,158,203,220,239)],
               (17,5),8,X)
    for z in (126,211):
        scene.bead(brass,(0,side*(180+z*.048),z),(6,6,3),9,4,Y)

# Satin bow and forked ribbon tails, tied just under the front anchor.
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
    scene.cord(shadow,[(side*9,-187,150),(side*27,-190,138),
                       (side*47,-190,111),(side*67,-185,88)],(14,3.8),7,X)
scene.bead(linen,(0,-197,155),(17,12,22),12,7)


# Embroidered felt follows the basket's flare. Coordinates in the cutter's
# plane run left to right and bottom to top when seen from the driving line.
teal, leaf, honey = 0x07595C, 0x45AD76, 0xFFB21A
cocoa, cream, berry = 0x391E2E, 0xFFF4CF, 0xEC1944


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
