"""Willow picnic hamper. Blender +Y points up the map, pivot at picnic-basket."""
from math import cos, sin, tau, pi
from pathlib import Path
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
               (11.4,6),6,closed=True)
for j in range(0,56,2):
    scene.cord(willow if j%6 else rush[1],
               [list(outline(z,4))[j] for z in (7,55,110,170,219)],
               (7,10),6,normal=list(outline(0,1))[j]-list(outline(0))[j])
for z,r,mat in [(9,9,mahogany),(17,5,willow),(209,7,mahogany),(220,11,rush[2])]:
    scene.cord(mat,list(outline(z,3)),r,7,closed=True)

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
    path = [(dx,174*cos(i*pi/32),212+232*sin(i*pi/32)) for i in range(33)]
    scene.cord(color,path,r,7,X)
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
    scene.loft(linen, [[Vector(loop[0])]] + sections + [[Vector(loop[-1])]])
    scene.cord(shadow,[(side*9,-187,150),(side*27,-190,138),
                       (side*47,-190,111),(side*67,-185,88)],(14,3.8),7,X)
scene.bead(linen,(0,-197,155),(17,12,22),12,7)

# Dimpled orchard fruit, each with a twig and folded leaf.
def apple(pos, color, size, angle):
    p = Vector(pos)
    axis = Vector((cos(angle),sin(angle),0))
    sections = [[p-29*size*Z]]
    for r,z in [(16,-37),(28,-34),(39,-19),(45,1),(46,12),(43,23),
                (35,31),(25,36),(17,35),(9,29)]:
        sections.append([p+size*(Vector((r*cos(t),r*sin(t),z))*(1+.035*sin(t*5+angle)))
                         for t in angles(16)])
    scene.loft((color,.4,0),sections+[[p+24*size*Z]])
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
    scene.bead(([0x563365,0x713567,0x453055][i%3],.38,0),(x,y,z),(17,17,18),9,6)
scene.cord(0x60832A,[(-72,85,220),(-80,91,251),(-101,82,261)],2.5,6,X)

# Two ripe cherries still joined at the stalk.
for x,y in [(-150,-65),(-183,-78)]:
    scene.bead((0xB42847,.32,0),(x,y,196),(19,19,19),12,7)
    scene.cord(0x60832A,[(x,y,207),(x+3,y+1,229),(-167,-67,253)],1.9,6,X)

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
scene.loft(0xE89532,[[origin-direction*180]]+sections+[[origin+direction*180]])
for mark in (-126,-63,0,63,126):
    curve = []
    for i in range(-4,5):
        y = i*5.4
        x = mark+y*.58
        r = 37*(1-(abs(x)/180)**3)**.5
        h = (r*r-y*y)**.5*(.91-5.8/r)
        curve.append(origin+direction*x+across*y+up*h)
    scene.cord(0xFFE197,curve,(6,3.4),7,direction)

# Vacuum flask, rolled stainless cup, gaskets, and enamel trim.
base = (167,-37,145)
scene.lathe(enamel,base,[(0,0),(40,0),(45,6),(46,12),(46,166),(45,172),
                        (42,178),(36,181),(35,194),(0,194)],28)
scene.lathe(wine,base,[(0,177),(39,178),(40,182),(40,187),(38,192),(0,193)],28)
scene.lathe(silver,base,[(0,190),(39,190),(41,192),(41,232),(39,238),(35,241),
                        (30,242),(0,242)],28)
for r,z,mat in [(46,57,brass),(46,68,brass),(46,161,brass),(41,197,mahogany)]:
    scene.cord(mat,ring(Vector(base)+Z*z,X*r,Y*r,28),1.6,6,closed=True)
# The handle, bow and all the food fit inside the original Core footprint.
for points,_ in scene.parts.values():
    for i,p in enumerate(points):
        points[i] = Vector((p[0]*1.011, p[1]*(.884 if p[1]<0 else .957), p[2]-.89))
scene.save()
