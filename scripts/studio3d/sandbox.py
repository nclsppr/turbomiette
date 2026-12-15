"""Sandcastle, beach pail and rake in Blender +Y-up-map coordinates.

The three obstacles and the rideable wooden plank. The set's pivot is the pail centre.
"""
import json
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random
import runpy

from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).with_name('outdoor_mesh.py')))
scene = kit['Set']('sandbox')
X, Y, Z = kit['X'], kit['Y'], kit['Z']
angles, ring, rect = kit['angles'], kit['ring'], kit['soft_rectangle']
rand = Random(23)

navy, blue, sky = (0x123C80,.35,0), (0x1957C4,.32,0), (0x418EF0,.33,0)
sun, yolk = (0xFFCE29,.3,0), (0xFF9019,.35,0)
white, red, cherry = (0xFFFBDF,.35,0), (0xEB353E,.32,0), (0xB01B2C,.35,0)
sand, dune, sugar, sandstone, umber = 0xE9A353, 0xF2B864, 0xFFCF84, 0xD1873F, 0x99512B
wood, grain = 0xF8BA61, 0xD58637
paper, fold, cream = 0xF7EFCE, 0xDCC89F, 0xFFFCF0
O = Vector((0,0,0))


# Flared double-wall pail. Raised toe and lip pick up highlights at wheel height.
# Skip the base against the ground and stop the inner wall under the sand.
scene.lathe(blue,O,[(99,0),(103,0),(106,3),(107,6),(107,12),
                   (134,234),(136,244),(141,249),(142,258),(140,261),
                   (133,261),(131,257),(129,243),(118,150)],40,paint=[(4,5,4)])
scene.lathe(sky,O,[(134,249),(144,249),(148,252),(149,257),(148,261),(144,264),
                  (138,264),(134,261)],40,closed=True)
for r,z,color in [(107.5,15,navy),(110,36,sky),(130,199,sun),(131,205,sun)]:
    # Only the exposed arc needs geometry, the back lies inside the pail.
    scene.lathe(color,O,[(r-1.3,z-1.9),(r+2.25,z),(r-1.3,z+1.9)],40)
for t in angles(24):
    axis = Vector((cos(t),sin(t),0))
    scene.bead(sun,axis*133+Z*221,(5.1,4,2),5,3,axis)

# Swinging handle with two snap pivots and a ribbed sleeve.
for side in [-1,1]:
    scene.lathe(navy,Z*222,[(21,128),(21,136),(19,139),(0,139)],16,X*side)
    scene.lathe(sun,Z*222,[(17,138),(17,143),(15,145),(0,145)],16,X*side)
    scene.lathe(yolk,Z*222,[(8,144),(9,148),(6,150),(0,150)],12,X*side)

def handle(t):
    return Vector((144*cos(t),68*sin(t),222+131*sin(t)))


scene.cord(sun,[handle(i*pi/32) for i in range(33)],(5.5,4.2),8,X)
scene.cord(yolk,[handle(pi/2+i*.05) for i in range(-7,8)],10,10,Y)
for i in range(-5,6):
    t = pi/2+i*.059
    scene.cord(sun,[handle(t-.012),handle(t+.012)],11,10,Y)

# Twin nautical emblems wrap around the curved surface like printed enamel.
def decal(side, u, h, extra=0):
    r = 106.3+.122*h+extra
    return Vector((side*r*sin(u/121),-side*r*cos(u/121),h))


def stripe(side, color, points):
    for (x1,a,b),(x2,c,d) in zip(points,points[1:]):
        scene.tile(color,[decal(side,x1,a),decal(side,x2,c),decal(side,x2,d),decal(side,x1,b)])


for s in (-1,1):
    stripe(s,white,[(-74,104,105),(-58,83,98),(-44,76,95),(-30,74,93),(-15,73,92),
                    (0,73,92),(15,73,92),(30,74,93),(44,76,95),(58,83,98),(74,104,105)])
    stripe(s,sun,[(-57,110,111),(-44,108,124),(-29,106,141),(-14,105,159),(-6,105,169)])
    stripe(s,white,[(2,105,167),(19,105,153),(35,106,137),(49,110,121),(54,113,114)])
    stripe(s,red,[(-6,177,190),(6,181,189),(23,184,185)])
    for u in (-26,0,26):
        scene.bead(blue,decal(s,u,83,1),(3.8,3.8,2),8,4,Y)

# Two embossed panels below the handle pivots. Measure the artwork along
# the arc so the eye spacing and smiles follow the taper of the pail.
aqua, mint, blush = (0x32D4CA,.32,0), (0x9FF4E5,.32,0), (0xFF8793,.32,0)
ink = (0x142746,.32,0)


def enamel(side, x, z, rise):
    a = x/121
    r = 106.3 + .122*z + rise
    return Vector((side*r*cos(a),side*r*sin(a),z))


def badge(side, color, x, z, w, h, depth, angle=0, steps=10):
    # The foot enters the wall. Two bevels catch the low sun in the cockpit.
    def point(a, scale, d):
        u, v = w*scale*cos(a), h*scale*sin(a)
        return enamel(side, x+cos(angle)*u-sin(angle)*v, z+sin(angle)*u+cos(angle)*v, d)

    curve = [(.91,-.8), (1,depth-.85)]
    if w > 8:
        curve.append((.84,depth-.24))
    if w > 23:
        curve.extend([(.58,depth),(.26,depth)])
    scene.loft(color, [[point(a,s,d) for a in angles(steps)] for s,d in curve]
               + [[enamel(side,x,z,depth)]])


def stroke(side, color, depth, path):
    # Vary the width along an open path. Ring axes lie across the stroke
    # and along the outward normal of the curved wall.
    sections = []
    for i, (x,z,width) in enumerate(path):
        a = Vector(path[max(0,i-1)][:2])
        b = Vector(path[min(i+1,len(path)-1)][:2])
        dx,dz = (b-a).normalized()
        if not width:
            sections.append([enamel(side,x,z,depth-.5)])
            continue
        sections.append([enamel(side,x-dz*u*width,z+dx*u*width,d)
                         for u,d in ((1,depth-.9),(.68,depth),(-.68,depth),(-1,depth-.9),(0,-1))])
    scene.loft(color,sections)


def eye(side, x, z):
    badge(side,ink,x,z,6.1,8,7.7)
    badge(side,white,x-1.7,z+2.6,2.2,2.5,8.9,steps=8)


def bubbles(side, locations):
    for x,z,r in locations:
        badge(side,mint,x,z,r,r,2.4,steps=7)
        badge(side,sky,x,z,r*.67,r*.67,3.45,steps=6)
        badge(side,white,x-r*.47,z+r*.49,r*.25,r*.25,4.6,steps=5)


# One continuous wave under the four scenes, with rounded bevels.
scene.loft(sky, [[enamel(1,t*121,58+offset-3.5*cos(16*t),rise) for t in angles(128)]
                 for offset,rise in ((-2.8,-.9),(-2,2.25),(2,2.25),(2.8,-.9))])

# A laughing crab, jointed legs, open pincers and cheeks.
for sign in (-1,1):
    for i in range(3):
        stroke(1,red,3,[(sign*(34-6*i),103-6*i,0),(sign*(47-5*i),99-5*i,4),
                        (sign*(71-11*i),96-6*i,4),(sign*(79-11*i),86-7*i,3),(sign*(80-11*i),80-7*i,0)])
    stroke(1,red,3.5,[(sign*31,105,0),(sign*54,107,5),(sign*70,114,6),
                       (sign*78,134,6),(sign*79,144,0)])
    badge(1,red,sign*77,134,18,12,4.6,sign*.14)
    for tip in (-1,1):
        stroke(1,red,4,[(sign*77+tip*u,z,w) for u,z,w in
                        ((6,130,0),(10,136,8),(13,145,7.6),(13,151,6.7),(11,157,5),(8,162,3),(5,165,0))])
    badge(1,blush,sign*77-8,139,5,1.9,5.6,.55,8)
    badge(1,red,sign*24,139,16,20,4.2,steps=16)
    badge(1,white,sign*24,144,13.6,15.5,6.1,steps=20)
    eye(1,sign*22,144)
badge(1,red,0,108,48,32,5.2,steps=20)
for sign in (-1,1):
    badge(1,blush,sign*29,111,8,4.3,6.55,-.12*sign,10)
stroke(1,ink,7.5,[(i*6,105+i*i*1.26,2.45 if abs(i)<3 else 0) for i in range(-3,4)])
bubbles(1,[(-48,172,6),(-34,181,3.5),(46,165,4.5)])

# A young whale turns up its tail and blows a pair of little fountains.
stroke(-1,aqua,3.9,[(0,107,0),(22,102,19),(37,101,16),(47,104,14),(56,108,11),
                     (64,115,9),(71,126,8),(74,134,8),(75,144,0)])
for branch in [[(74,124,0),(72,137,8),(67,146,10),(60,151,10),(50,155,7),(43,160,0)],
               [(72,123,0),(78,131,7),(88,135,9),(97,141,8),(103,148,6),(108,157,0)]]:
    stroke(-1,aqua,4.1,branch)
badge(-1,aqua,-20,111,54,38,5.4,steps=24)
stroke(-1,white,6.3,[(-70,105,0),(-57,92,5),(-42,85,7),(-22,82,8),(0,85,8),(20,90,6),
                      (37,94,4),(47,99,0)])
badge(-1,mint,-47,135,12,3,6.5,.35)
eye(-1,-47,113)
badge(-1,blush,-30,104,8,4,7,steps=10)
stroke(-1,ink,7.8,[(-69,105,0),(-62,100,1.9),(-54,98,2),(-47,99,2),(-40,104,0)])
stroke(-1,sky,7.7,[(-12,106,0),(-6,100,9),(0,93,11),(8,86,11),(17,81,9),(24,79,6),(29,78,0)])
for sign in (-1,1):
    stroke(-1,mint,3.4,[(-17,149,0),(-17+sign*3,158,3),(-17+sign*9,167,3.4),
                         (-17+sign*17,171,3),(-17+sign*25,169,0)])
    badge(-1,aqua,-17+sign*28,165,4,6,3.2,.58*sign,9)
badge(-1,mint,-17,181,4.6,6.3,3,steps=8)
bubbles(-1,[(-91,117,6),(-88,138,4),(9,137,4.8),(27,153,7.4)])


# Sand left in the bucket and a little paper boat, with four folded panels.
scene.canopy(dune,[[Z*156]]+[
    [Vector((r*cos(t),r*sin(t),h+3.1*cos(t*4+.04*r)+2*sin(t*3))) for t in angles(32)]
    for r,h in [(121,157),(124,176),(96,184),(66,192),(36,195)]]+[[Z*196]])
for i in range(30):
    t,r = rand.random()*tau,rand.uniform(54,118)
    p = Vector((r*cos(t),r*sin(t),204-r*.217+3*cos(t*4+.04*r)+2*sin(t*3)))
    w = rand.uniform(1,3.2)
    scene.bead(rand.choice((sand,sugar,sandstone)),p,(w,w*.8,w*.67),4,2)

def boat(x,y,z):
    return Vector((x*.98+y*.14-4,-x*.14+y*.98+46,190+z-.06*x))


def folded(color, verts):
    # Give the paper a small thickness for back-face culling on both engines.
    normal = (verts[1]-verts[0]).cross(verts[2]-verts[0]).normalized()
    front = [v+normal*.38 for v in verts]
    back = [v-normal*.38 for v in verts]
    scene.tile(color,front)
    scene.tile(color,back[::-1])
    scene.loft(color,[back,front])


for s in (-1,1):
    for end in (-1,1):
        a,b = boat(end*100,0,54),boat(0,s*36,37)
        c,d = boat(end*58,s*19,0),boat(0,s*19,0)
        e,f = a.lerp(c,.13),b.lerp(d,.18)
        folded(0xE9534D,[a,b,f,e])
        folded(paper if end<0 else cream,[e,f,d,c])
        folded(cream if end<0 else fold,
               [boat(52*end,0,12),boat(0,s*24,7),boat(0,0,91)])

# Turn the wooden shaft between two moulded collars. The painted grain
# follows the exposed length. Both ends disappear into the collars.
R = Vector((670,-460,0))
grip = R+Z*18
scene.lathe(wood,grip,[(14,-81),(13,-63),(12,-45),(12,61),(14,87)],20,X,paint=[(0,4,2)])
# Slim streaks rest on individual facets instead of separate cylinders.
for i in range(7):
    t = (3*i+.5)*pi/10
    normal = Y*cos(t)+Z*sin(t)
    across = X.cross(normal)
    path = []
    for j,(x,r) in enumerate(((-74,13.61),(-63,13),(-45,12),(8,12),(61,12),(85,13.85))):
        c = grip+X*x+normal*(r*cos(pi/20)+.08)+across*(.5*cos(4*i+j))
        path.append((c-across*.38,c+across*.38))
    for (a,b),(c,d) in zip(path,path[1:]):
        scene.tile(grain if i%2 else 0xFFD689,[a,b,d,c])

for side,start,tip in ((-1,68,5),(1,83,16)):
    collar = grip+X*(start*side)
    scene.lathe(red,collar,[(13,0),(16,0),(17,2),(16,21),(tip,32)],14,side*X)
    for d in (7,16):
        scene.lathe(sun if side<0 else cherry,collar,[(15,d-2.3),(17.8,d),(15,d+2.3)],14,side*X)

# A little sea turtle swims towards the pail. The domed grip and its
# four paddles fit inside the width of the tines, even at full stretch.
shell = R-X*130
for sign in (-1,1):
    for direction in (-1,1):
        sections = []
        for y,sweep,z,width,h in ((13,0,12,7,5),(25,2,10,10,6),(36,9,6,7,4),
                                  (43,18,4,4,2.7),(46,22,4,0,0)):
            c = shell+X*(direction*(17+sweep))+Y*(y*sign)+Z*z
            sections.append(ring(c,-sign*X*width,Z*h,7) if width else [c])
        scene.loft(aqua,sections)

# Join the raised scutes along a honey-coloured seam. The outer ring
# sits over a contrasting cream belly.
def oval(w,d,z):
    return ring(shell+Z*z,X*w,Y*d,16)


scene.loft(mint,[[shell],oval(23,17,0),oval(34,24,6),oval(36,25,11)])
scene.loft(white,[oval(36,25,11),oval(39,28,14),oval(38,27,17),oval(35,25,18)])
scene.loft(yolk,[oval(35,25,18),oval(17,12,29),[shell+Z*34]])
for t in angles(6):
    panel = [shell+Vector((a*cos(t+i),b*sin(t+i),z)) for i,a,b,z in
             ((-.46,16,11,30),(-.48,29,20,23),(0,35,24,18),(.48,29,20,23),(.46,16,11,30))]
    peak = shell+Vector((26*cos(t),18*sin(t),29))
    scene.loft(sun,[[p-Z*4 for p in panel],panel,[peak]])
scene.loft(sun,[ring(shell+Z*28,X*15,Y*10,6),ring(shell+Z*34,X*12,Y*8,6),[shell+Z*35]])
heart = [(0,-3),(-2,-5),(-5,-4),(-6,-1),(-5,2),(0,6),(5,2),(6,-1),(5,-4),(2,-5)]
scene.loft(red,[[shell+Vector((-x,-y,z)) for x,y in reversed(heart)] for z in (33,35.5)]
           + [[shell+Z*36]])

head = grip-X*178
scene.bead(aqua,head,(21,21,16),18,8)
for sign in (-1,1):
    n = Vector((-.62,.57*sign,.54)).normalized()
    eye_pos = head+Vector((-12,11*sign,9))
    scene.lathe(ink,eye_pos,[(4.2,-1),(4.3,1.5),(3,2.8),(0,3.4)],9,n)
    scene.bead(white,eye_pos+n*2.9+Z*1.4,(1.45,1.45,1),6,3,n)
    scene.bead(blush,head+Vector((-13,sign*16,2.6)),(1.8,3.2,1.3),8,3,Vector((-.62,.76*sign,.2)))
smile = []
for i in range(-3,4):
    t,a = i*.098,.15+.018*i*i
    smile.append(head+Vector((-20.95*cos(t)*cos(a),21*sin(t)*cos(a),16*sin(a))))
scene.cord(ink,smile,1.1,5,X)


def block(mat, center, width, depth, height, radius, angle=0, edge=2, steps=2, embedded=0):
    u = X*cos(angle)+Y*sin(angle)
    v = Z.cross(u)
    rings = [[center]]
    for z,b in [(0,edge),(edge,0),(height-edge,0),(height,edge)]:
        corners = rect(width/2-b,depth/2-b,max(.2,radius-b),steps)
        rings.append([center+u*x+v*y+Z*z for x,y in corners])
    if mat==dune and height==63:
        # Paint the five long walls by distance along the perimeter. A
        # corner must not take up as much of the swatch as a whole rampart.
        _, faces = scene.parts[mat]
        chart = scene.canopies.setdefault(id(faces), {})
        rim = rings[2]
        length = [0]
        for a,b in zip(rim,rim[1:]+rim[:1]):
            length.append(length[-1]+(b-a).length)
        for i in range(len(rim)):
            a,b = length[i]/length[-1],length[i+1]/length[-1]
            chart[len(faces)+2*len(rim)+i] = [(a,1),(b,1),(b,0),(a,0)]
    # Merlons and the fish plaque sit inside their supports. Omit the
    # buried end cap and lower bevel, keep the bevel on the crown.
    if embedded:
        rings=[[p-(edge+embedded)*Z for p in rings[2]],*rings[3:]]
    scene.loft(mat,rings+[[center+height*Z]])


block(red,R+X*126,34,95,32,8,edge=3)
block(cherry,R+X*126+Z*30,19,78,3,6,edge=1,embedded=1)
# A striped fish swims along the moulded grip. Slice the body across
# the stripe boundaries so no painted band floats above the surface.
fish = R+X*126+Z*32
bands = [ring(fish+Y*y,X*width,-Z*depth,8) if width else [fish+Y*y]
         for y,width,depth in [(-26,0,0),(-23,6,2.8),(-15,2,1.6),(-10,4,2.4),
                               (-6,5.4,3),(-1,6,3.5),(5,5.8,3.3),(9,5,3),
                               (15,3,2.1),(17,0,0)]]
for i,(a,b) in enumerate(zip(bands,bands[1:])):
    scene.loft(white if i in (3,6) else sun,[a,b])
scene.bead(ink,fish-X*1.1+Y*12+Z*2.6,(1.75,1.75,.9),8,3)
for x,y,r in ((-2,23,2.4),(2,29,1.9),(-2,34,1.45)):
    scene.bead(mint,fish+X*x+Y*y+Z,(r,r,1.38),6,3)

for i in range(6):
    y = (i-2.5)*15
    profile = [(137,17,5,8),(147,18,5,7),(163,18,5,6),
               (179,15,5,6),(192,10,5,6),(197,6,5,5),(199,5,4,4),(200,5,0,0)]
    scene.loft(red,[ring(R+X*x+Y*y+Z*z,Y*w,Z*h,8) if w else [R+X*x+Y*y+Z*z]
                    for x,z,w,h in profile])
    scene.cord(cherry,[R+Vector((x,y,z)) for x,z in [(145,25),(162,24),(179,21),(189,17)]],
               1.15,5,Y)

# A four-turret castle made with a wet-sand mould. The arched front is open.
C = Vector((-570,190,0))


def turret_window(c, h, side):
    # A recessed arch with a raised, sunlit sand surround. Follow the
    # tower's taper all the way from the sill to the crown.
    along = Z.cross(side)

    def jamb(radius, relief):
        contour = [(-radius,67-radius),(radius,67-radius)]
        contour.extend((radius*cos(t),77+radius*sin(t)) for t in (pi*i/8 for i in range(9)))
        return [c + side*(21-3*(z-16)/(h-32)+relief-x*x/38) + along*x + Z*z
                for x,z in contour]

    scene.loft(sugar,[jamb(7.7,-.8),jamb(7.1,1.5),jamb(5.1,1.7),jamb(4.6,.3)])
    scene.loft(umber,[jamb(4.9,.6),[c+side*20+Z*69]])


for i,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
    c = C+X*(58*sx)+Y*(68*sy)
    h = [113,111,109,112][i]
    scene.lathe(sand,c,[(0,0),(20,0),(22,2),(22,12),(21,16),(18,h-16),
                        (20,h-11),(20,h-6),(19,h),(16,h),(14,h-3),(0,h-4)],16,paint=[(4,5,1)])
    scene.lathe(dune,c,[(17.5,h-17),(21,h-14),(21,h-11),(18,h-9)],16)
    for j,t in enumerate(angles(6)):
        pos = c+Vector((14*cos(t),14*sin(t),h-2))
        block(dune if j%2 else sand,pos,10,11,12 if j!=i else 10,2,t,1.3,1,embedded=2.2)
    for t in (sx*X,sy*Y):
        turret_window(c,h,t)

for side in (-1,1):
    block(dune,C+X*(56*side),21,139,63,5)
    for i in range(-2,3):
        block(sand,C+X*(56*side)+Y*(19*i)+Z*61,18,13,12,3,edge=1.5,steps=1,embedded=1)
    block(dune,C+X*(side*37)+Y*(-65),42,21,63,4)
block(dune,C+Y*65,112,21,63,5)
for side in (-1,1):
    for i in range(-2,3):
        block(sand,C+Y*(65*side)+X*(17*i)+Z*61,12,18,12,3,edge=1.5,steps=1,embedded=1)

# Arch stones run from one shoulder to the other, leaving the gate unobstructed.
arch = C-Y*65
block(dune,arch+Z*43,43,21,20,2)
for i in range(9):
    a,b = pi*i/9,pi*(i+1)/9
    section = [arch+Z*28+(X*cos(t)+Z*sin(t))*r for t,r in [(a,15),(a,25),(b,25),(b,15)]]
    scene.loft(sugar if i%2==0 else sand,[[p+Y*y for p in section] for y in (11,-13)])
    scene.tile(sugar if i%2==0 else sand,[p-Y*13 for p in section])
    scene.tile(sand,[p+Y*11 for p in section[::-1]])
for side in (-1,1):
    for z in (0,10,20):
        block(sugar if z!=10 else sand,arch+X*(side*20)+Z*z,10,24,10,2,edge=1,steps=1)

# The damp sand holds a few small bricks pressed into the three plain walls.
# Colour them on all sides so oblique views pick up the relief.
def brick(p, normal, width, tint):
    side = Z.cross(normal)
    profile = [(-1,width,4.5),(.9,width,4.5),(1.5,width-1.7,3.2)]
    rings = [[p + normal*d + side*x + Z*z
              for x,z in rect(w/2,h/2,.95,1)] for d,w,h in profile]
    scene.loft(tint,rings+[[p+normal*1.6]])


for normal in (-X,X,Y):
    p = C + normal*(75.5 if normal == Y else 66.5)
    for offset,z,w,tint in [(-23,38,13,sand),(-8,38,14,sugar),(-18,44,16,sandstone),
                            (21,24,14,sugar),(28,30,12,sand)]:
        brick(p + Z.cross(normal)*offset + Z*z,normal,w,tint)


def starfish(c, normal, rotation):
    # A five-armed sea star pressed onto the tower. Wrap the tips around
    # the curved face and keep them inside the existing castle footprint.
    def point(x, z, relief):
        return c + Z*(36+z) + normal*(20.2-x*x*.026-.04*z+relief) + Z.cross(normal)*x

    outline = [(r*cos(a+rotation),r*sin(a+rotation))
               for r,a in zip((15,8,6.7,8)*5,angles(20))]
    rings = [[point(x*scale,z*scale,d) for x,z in outline]
             for scale,d in ((.98,-.9),(1,.67),(.81,1.16))]
    scene.loft(0xF06D3E,rings+[[point(0,0,1.65)]])
    for t in angles(5):
        scene.bead(sugar,point(6*cos(t+rotation),6*sin(t+rotation),1.2),(1.45,1.45,.35),5,2,normal)


starfish(C+X*58-Y*68,-Y,.58)
starfish(C-X*58+Y*68,-X,.11)


# A toothpick pennant and a few grains where the walls crumbled.
mast = C+Vector((-58,68,99))
scene.lathe(wood,mast,[(0,0),(1.6,0),(1.6,73),(0,73)],8)
scene.bead(sun,mast+Z*73,(3.4,3.4,3.4),8,5)
for j in range(8):
    def flag(i, high):
        return mast+Vector((i*7,4*sin(i*.88),70+2*sin(i*.68)-(0 if high else 4*(8-i))))
    corners = [flag(j,False),flag(j+1,False),flag(j+1,True),flag(j,True)]
    if j==7:
        corners.pop(1)
    color = sun if j==1 else red
    folded(color,corners)
for i in range(72):
    u,v = (X,Y) if i%2 else (Y,X)
    s = (-1 if i%4<2 else 1)
    p = C + u*rand.uniform(-53,53) + v*(s*rand.uniform(76 if i%2 else 67,85 if i%2 else 76))
    a = rand.uniform(.85,3.2)
    scene.bead(rand.choice([dune,sugar,sandstone]),p+Z*(a*.44),(a,a*.9,a*.44),4,2)

# The ornaments and their supports use the same finish as the bucket.
toys = runpy.run_path(str(Path(__file__).with_name('beach_toys.py')))
toys['make'](scene,kit,C,(red,cherry,white,ink,blush,aqua,mint,sky,sun,yolk))

# Check the source mesh against Core's three collision shapes in millimetres.
# The rounded handle pivots have always overhung the pail by 0.12 mm.
props = json.loads(Path(__file__).with_name('placements.json').read_text())['sandbox-square']
pail = next(p for p in props if p['id'] == 'sand-bucket')


def inside(p, x, y):
    dx = abs(x-(p['x']-pail['x'])*1.25)
    dy = abs(y-(p['y']-pail['y'])*1.25)
    half_width, half_depth = p['width']*.625, p['depth']*.625
    if p['ellipse']:
        return (dx/(half_width+.121))**2+(dy/(half_depth+.121))**2 <= 1
    return dx <= half_width and dy <= half_depth


for vertices,_ in scene.batches():
    for x,y,z in vertices:
        assert z >= 0 and any(inside(p,x,y) for p in props), (x,y,z)

# Keep the rideable surface separate from the obstacle footprint checks.
pier = runpy.run_path(str(Path(__file__).with_name('boardwalk.py')))
pier['make'](scene,kit,pail,(navy,sky,white,red,sun,yolk,ink))
scene.save()
