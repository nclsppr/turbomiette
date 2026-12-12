"""A wooden pull train and two little passengers for Dodo Rodéo.

Millimetres in the frame of the rainbow toy chest. Origin on top of the
painted slats. The local +X axis follows the train, -Y faces the room.
"""
from math import cos, sin, pi
from pathlib import Path
import sys
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, ring, soft_rectangle

toy = Set('nursery')
maple, honey = 0xF5C189, 0xC5804F
cream, white = 0xFFF2D7, 0xFFFEFA
red, melon = (0xDB2A47,.36,0), (0xFF6D63,.34,0)
blue, dark, mint = (0x066B97,.39,0), 0x233359, (0x1DC7B7,.38,0)
yellow, butter = (0xFFB32D,.39,0), (0xFFF2AB,.34,0)
violet, berry = (0x8051B4,.38,0), (0xF485A9,.39,0)


def board(mat, center, size, radius=6, bevel=1.6):
    p = Vector(center)
    w, d, h = (s / 2 for s in size)
    assert 0 < bevel < min(h,radius) <= min(w,d)

    def edge(z,b):
        return [p+Vector((x,y,z)) for x,y in soft_rectangle(w-b,d-b,radius-b,2)]
    toy.loft(mat, [[p-Z*h], edge(-h,bevel), edge(-h+bevel,0),
                   edge(h-bevel,0), edge(h,bevel), [p+Z*h]])


def star(p,u,v,size):
    points = [p+(u*-sin(i*pi/5)+v*cos(i*pi/5))*(size if i%2==0 else .44*size)
              for i in range(10)]
    for i,point in enumerate(points):
        toy.tile(butter if i%2 else yellow, [point,points[(i+1)%10],p+u.cross(v)*1.8])


def truck(center,length,axles,color):
    board(maple,(center,0,31),(length,78,17),7,3)
    board(honey,(center,0,20),(length-12,65,6))
    for x in axles:
        # Keep wheel contacts on the wood, clear of the 10.45 mm gaps.
        assert any(abs(x - 550*(i*.147-.365)) < 550*.064-3 for i in range(6))
        for side in (-1,1):
            p = Vector((x,0,21))
            toy.lathe(color,p,[(0,37),(18,37),(21,40),(21,49),(18,52),(0,52)],16,side*Y)
            toy.lathe(maple,p,[(10,51),(10,54),(8,56),(0,56)],12,side*Y)
            toy.bead(cream,p+side*Y*56,(4,4,3),8,3,side*Y)


def engine():
    truck(129,182,[63,124,186],red)
    board(blue,(129,0,48),(185,80,19))
    board(mint,(76,0,70),(70,75,31))
    for x in (47,103):
        for y in (-30,30):
            board(maple,(x,y,104),(13,14,55),4)
    for side in (-1,1):
        star(Vector((76,side*37.7,70)),-side*X,Z,13)
    # Cambered cab roof. Front and back overhang the turned beech posts.
    board(red,(75,0,130),(90,94,10))
    for side in (-1,1):
        roof = [Vector((x,side*45,134+14*(1-((x-75)/44)**2))) for x in range(31,120,11)]
        for a,b in zip(roof,roof[1:]):
            c,d = Vector((a.x,a.y,133)),Vector((b.x,b.y,133))
            toy.tile(melon,[c,d,b,a][:: -side])
            if side == 1:
                toy.tile(red,[a-90*Y,b-90*Y,b,a])

    boiler = Vector((110,0,81))
    toy.lathe(mint,boiler,[(0,-5),(29,-5),(32,1),(32,85),(29,91),(0,91)],22,X)
    for x in (9,74):
        toy.lathe(yellow,boiler,[(31,x-4),(34,x-3),(34,x+3),(31,x+4)],22,X)
    toy.lathe(blue,boiler,[(28,89),(28,94),(25,97),(0,97)],22,X)
    toy.lathe(yellow,boiler,[(15,96),(17,99),(17,104),(14,106),(0,106)],16,X)
    toy.bead(butter,boiler+X*105,(14,14,7),16,5,X)

    # Flared chimney, painted collar and the smaller steam dome.
    stack = Vector((169,0,109))
    toy.lathe(blue,stack,[(16,-7),(12,4),(12,21),(20,38),(20,43),(0,43)],16)
    toy.lathe(red,stack,[(19,36),(22,38),(22,44),(20,46),(0,46)],16)
    toy.lathe(dark,stack,[(15,46),(14,47),(0,47)],16)
    toy.lathe(yellow,(134,0,107),[(12,-2),(14,5),(12,16),(7,22),(0,23)],14)
    for y in (-23,23):
        toy.lathe(red,(221,y,41),[(8,-2),(9,2),(9,9),(7,11),(0,11)],12,X)


def carriage(x,color,trim):
    truck(x,117,[x-30,x+30],trim)
    board(color,(x,0,52),(114,77,29),10,3)
    board(trim,(x,0,69),(120,80,9),9)
    for side in (-1,1):
        star(Vector((x,side*38.7,52)),-side*X,Z,11)
    toy.lathe(dark,(x+54,0,31),[(5,0),(5,30)],8,X)
    toy.bead(yellow,(x+66,0,31),(6,7,7),8,4)


def passenger(x, rabbit):
    # The passengers sit with their paws over the lips of the wagons.
    fur = cream if rabbit else 0xD9874C
    snout = white if rabbit else 0xFFE0A6
    blush = 0xFF96A3 if rabbit else 0xF5A47D
    ink = (0x37233A,.33,0)
    yaw, tilt = (.23,.18) if rabbit else (.08,.29)
    right = X*cos(yaw)+Y*sin(yaw)
    front = right.cross(Z)
    face = front*cos(tilt)+Z*sin(tilt)
    up = face.cross(right)
    center = Vector((x,0,143))

    def at(a,b,c):
        return center + right*a + up*b + face*c

    def oval(mat, p, w, h, d, sides, rows):
        toy.loft(mat, [[p-face*d]] + [
            ring(p-face*(d*cos(i*pi/rows)), right*(w*sin(i*pi/rows)),
                 up*(h*sin(i*pi/rows)), sides)
            for i in range(1,rows)] + [[p+face*d]])

    toy.bead(fur,(x,0,98),(34,31,34),16,8)
    toy.bead(snout,Vector((x,0,94))+front*25,(19,18,8),12,5,front)
    for side in (-1,1):
        paw = Vector((x,0,88)) + right*side*20 + front*29
        toy.bead(fur,paw,(14,14,17),10,6,front)
        toy.bead(blush,paw+front*15,(8,8,3),8,4,front)
        arm = Vector((x,0,104)) + right*side*33 + front*10
        toy.bead(fur,arm,(11,12,21),10,6,(right*(side*.48)+front*.35-Z).normalized())

    # Soft cheeks widen the lower half of the head.
    profile = [(-35,0),(-32,21),(-26,33),(-15,41),(-7,43),(5,42),
               (16,38),(25,31),(32,19),(35,0)]
    toy.loft(fur,[ring(at(0,h,0),right*r, -face*(.88*r),20) if r else [at(0,h,0)]
                  for h,r in profile])
    for side in (-1,1):
        if rabbit:
            # One floppy ear leans toward the other passengers.
            direction = (up + right*(.26 if side>0 else -.42)).normalized()
            base = at(17*side,42,-5)
            toy.bead(fur,base,(12,11,34),12,8,direction)
            toy.bead(blush,base+face*8,(7,6,26),10,6,direction)
        else:
            oval(fur,at(31*side,25,-1),17,17,11,12,7)
            oval(snout,at(31*side,26,7),10,10,5,10,5)

        eye = at(side*16,2,34)
        toy.bead(ink,eye,(5,5,6),12,6,up)
        toy.bead(white,eye+face*4+up*2-right*1.1,(1.8,1.8,1.8),8,4)
        oval(blush,at(side*25,-8,30),7,4,3.8,10,5)
    oval(snout,at(0,-10,34),15,12,7,16,7)
    oval(berry if rabbit else ink,at(0,-6,41),5.4,3.6,3,10,5)
    for side in (-1,1):
        toy.cord(ink,[at(0,-8,41.5),at(0,-11,41.6),at(side*3,-14,41),
                      at(side*6,-13,40.5),at(side*8,-11,40)],.95,6,face)

    if rabbit:
        for side in (-1,1):
            wing = (right + up*side*.17).normalized()
            toy.bead(red,at(side*10,-34,22),(6,7,9),9,5,wing)
        toy.bead(melon,at(0,-34,26),(5,5,5),10,5)
    else:
        crown = at(0,29,0)
        toy.lathe(blue,crown,[(22,-2),(24,9),(28,15),(26,18),(20,21),(0,22)],20,up)
        toy.lathe(yellow,crown,[(24,3),(25,4),(25,7),(24,8)],20,up)
        toy.bead(dark,crown+face*20+up*3,(24,14,3),14,4,up)
        star(crown+up*13+face*27,right,up,5)


engine()
carriage(-39,blue,mint)
passenger(-39,False)
carriage(-171,violet,melon)
passenger(-171,True)
toy.save()
