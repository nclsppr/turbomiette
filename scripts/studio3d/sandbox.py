"""Sandcastle, beach pail and rake in Blender +Y-up-map coordinates.

Only the original three obstacles. The set's pivot is the pail centre.
"""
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
scene.lathe(blue,O,[(0,1),(96,1),(99,0),(103,0),(106,3),(107,6),(107,12),
                   (134,234),(136,244),(141,249),(142,258),(140,261),
                   (133,261),(131,257),(129,243),(101,17),(98,13),(0,13)],40)
scene.lathe(sky,O,[(134,249),(144,249),(148,252),(149,257),(148,261),(144,264),
                  (138,264),(134,261)],40,closed=True)
for r,z,color in [(107.5,15,navy),(110,36,sky),(130,199,sun),(131,205,sun)]:
    scene.cord(color,ring(O+Z*z,X*r,Y*r,40),1.9,6,closed=True)
for t in angles(32):
    axis = Vector((cos(t),sin(t),0))
    scene.bead(sun,axis*133+Z*221,(5.1,4,2),8,4,axis)

# Swinging handle with two snap pivots and a ribbed sleeve.
for side in [-1,1]:
    scene.lathe(navy,Z*222,[(0,129),(21,129),(21,136),(19,139),(0,139)],16,X*side)
    scene.lathe(sun,Z*222,[(0,138),(17,138),(17,143),(15,145),(0,145)],16,X*side)
    scene.lathe(yolk,Z*222,[(0,145),(8,145),(9,148),(6,150),(0,150)],12,X*side)

def handle(t):
    return Vector((144*cos(t),68*sin(t),222+131*sin(t)))


scene.cord(sun,[handle(i*pi/40) for i in range(41)],(5.5,4.2),9,X)
scene.cord(yolk,[handle(pi/2+i*.05) for i in range(-7,8)],10,12,Y)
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
    scene.cord(sky,[decal(s,u,58+3*sin(u*.12),.5) for u in range(-72,73,6)],2.3,5)
    for u in (-26,0,26):
        scene.bead(blue,decal(s,u,83,1),(3.8,3.8,2),8,4,Y)

# Sand left in the bucket and a little paper boat, with four folded panels.
scene.loft(dune,[[Z*156]]+[
    [Vector((r*cos(t),r*sin(t),h+3.1*cos(t*4+.04*r)+2*sin(t*3))) for t in angles(32)]
    for r,h in [(121,157),(124,176),(96,184),(66,192),(36,195)]]+[[Z*196]])
for i in range(58):
    t,r = rand.random()*tau,rand.uniform(54,118)
    p = Vector((r*cos(t),r*sin(t),204-r*.217+3*cos(t*4+.04*r)+2*sin(t*3)))
    w = rand.uniform(1,3.2)
    scene.bead(rand.choice((sand,sugar,sandstone)),p,(w,w*.8,w*.67),5,3)

def boat(x,y,z):
    return Vector((x*.92-y*.37+7,x*.37+y*.92-4,188+z-.06*x))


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

# The rake's wood is turned between a soft red end cap and the moulded ferrule.
R = Vector((670,-460,0))
grip = R+Z*18
scene.lathe(wood,grip,[(0,-198),(10,-198),(14,-194),(15,-184),(15,-168),
                      (13,-138),(12,-114),(12,61),(14,87),(14,113),(0,113)],20,X)
for i,t in enumerate(angles(11)):
    path = []
    for j in range(11):
        x = -155+j*22
        a = t+.035*cos(i*4+j*.83)
        r = 12.02+max(0,-114-x)*.065
        path.append(grip+Vector((x,r*cos(a),r*sin(a))))
    scene.cord(grain if i%2 else 0xFFD689,path,.43,4,Y)
scene.lathe(red,grip,[(0,-200),(12,-200),(16,-196),(16,-177),(15,-173),(0,-173)],18,X)
scene.lathe(red,grip,[(0,83),(15,83),(17,85),(17,92),(16,94),(16,111),
                     (18,119),(0,120)],18,X)
for dx in (-181,-176,95,101,107):
    scene.cord(sun if dx<0 else cherry,ring(grip+dx*X,Y*16,Z*16,18),.96,6,X,True)

def block(mat, center, width, depth, height, radius, angle=0, edge=2, steps=2):
    u = X*cos(angle)+Y*sin(angle)
    v = Z.cross(u)
    rings = [[center]]
    for z,b in [(0,edge),(edge,0),(height-edge,0),(height,edge)]:
        corners = rect(width/2-b,depth/2-b,max(.2,radius-b),steps)
        rings.append([center+u*x+v*y+Z*z for x,y in corners])
    scene.loft(mat,rings+[[center+height*Z]])


block(red,R+X*126,34,95,32,8,edge=3)
block(cherry,R+X*126+Z*30,19,78,3,6,edge=1)
block(sun,R+X*126+Z*32,7,48,3,3,edge=1)
for i in range(6):
    y = (i-2.5)*15
    profile = [(134,17,0,0),(137,17,5,8),(147,18,5,7),(163,18,5,6),
               (179,15,5,6),(192,10,5,6),(197,6,5,5),(199,5,4,4),(200,5,0,0)]
    scene.loft(red,[ring(R+X*x+Y*y+Z*z,Y*w,Z*h,10) if w else [R+X*x+Y*y+Z*z]
                    for x,z,w,h in profile])
    scene.cord(cherry,[R+Vector((x,y,z)) for x,z in [(145,25),(162,24),(179,21),(189,17)]],
               1.15,5,Y)

# A four-turret castle made with a wet-sand mould. The arched front is open.
C = Vector((-570,190,0))
for i,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
    c = C+X*(58*sx)+Y*(68*sy)
    h = [113,111,109,112][i]
    scene.lathe(sand,c,[(0,0),(20,0),(22,2),(22,12),(21,16),(18,h-16),
                        (20,h-11),(20,h-6),(19,h),(16,h),(14,h-3),(0,h-4)],16)
    scene.lathe(dune,c,[(17,h-17),(19,h-17),(21,h-14),(21,h-11),(20,h-9),(17,h-10)],
                16,closed=True)
    for j,t in enumerate(angles(6)):
        pos = c+Vector((14*cos(t),14*sin(t),h-2))
        block(dune if j%2 else sand,pos,10,11,12 if j!=i else 10,2,t,1.3,1)
    for t in (sx*X,sy*Y):
        scene.bead(umber,c+t*18+Z*75,(11,4,1.8) if t.x else (4,11,1.8),10,5,t)

for side in (-1,1):
    block(dune,C+X*(56*side),21,139,63,5)
    for i in range(-2,3):
        block(sand,C+X*(56*side)+Y*(19*i)+Z*61,18,13,12,3,edge=1.5,steps=1)
    block(dune,C+X*(side*37)+Y*(-65),42,21,63,4)
block(dune,C+Y*65,112,21,63,5)
for side in (-1,1):
    for i in range(-2,3):
        block(sand,C+Y*(65*side)+X*(17*i)+Z*61,12,18,12,3,edge=1.5,steps=1)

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
for i in range(120):
    u,v = (X,Y) if i%2 else (Y,X)
    s = (-1 if i%4<2 else 1)
    p = C + u*rand.uniform(-53,53) + v*(s*rand.uniform(76 if i%2 else 67,85 if i%2 else 76))
    a = rand.uniform(.85,3.2)
    scene.bead(rand.choice([dune,sugar,sandstone]),p+Z*(a*.44),(a,a*.9,a*.44),5,3)
scene.save()
