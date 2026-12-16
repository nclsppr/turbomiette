"""A wooden pull train, its chick engineer and two passengers for Dodo Rodéo.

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
ink = (0x37233A,.33,0)


def board(mat, center, size, radius=6, bevel=1.6):
    p = Vector(center)
    w, d, h = (s / 2 for s in size)
    assert 0 < bevel < min(h,radius) and radius < min(w,d)

    def edge(z,b):
        return [p+Vector((x,y,z)) for x,y in soft_rectangle(w-b,d-b,radius-b,2)]
    toy.loft(mat, [[p-Z*h], edge(-h,bevel), edge(-h+bevel,0),
                   edge(h-bevel,0), edge(h,bevel), [p+Z*h]],
             paint=((2,3,1),) if mat == maple else ())


def star(p,u,v,size):
    points = [p+(u*-sin(i*pi/5)+v*cos(i*pi/5))*(size if i%2==0 else .44*size)
              for i in range(10)]
    for i,point in enumerate(points):
        toy.tile(butter if i%2 else yellow, [point,points[(i+1)%10],p+u.cross(v)*1.8])


def heart(p,u,v,r):
    """Two rounded lobes taper into the point of a domed enamel pin."""
    n = u.cross(v)
    rim = [(0,-1),(.74,-.29),(.95,.02),(1,.32),(.89,.59),
           (.66,.78),(.39,.8),(.14,.69),(0,.51)]
    rim += [(-x,z) for x,z in rim[-2:0:-1]]
    toy.loft(red, [[p-n]] + [
        [p+(u*x+v*z)*r*scale+n*rise for x,z in rim]
        for scale,rise in ((1,0),(.91,.12*r))] + [[p+n*(.19*r)]])
    toy.bead(white,p-u*(r*.55)+v*(r*.45)+n*(.135*r),
             (.16*r,.11*r,.066*r),8,3,n)


def spokes(p,side):
    # Scalloped, tapered spokes in a recessed crimson centre. Leave a full
    # millimetre clear between the raised ridge and the coupling rod.
    normal = side*Y
    toy.lathe(berry,p,[(16,50),(16,52.5),(14,52.5),(14,50)],16,normal)
    toy.lathe(yellow,p,[(5,50),(5,51.6),(4,52),(0,52)],12,normal)
    for i in range(8):
        a = i*pi/4
        ray = X*cos(a) + Z*sin(a)
        tangent = normal.cross(ray)
        rim = [(4,-1.6),(10,-1.15),(15,-2.1),(15,2.1),(10,1.15),(4,1.6)]
        pts = [p+ray*r+tangent*t+normal*51.2 for r,t in rim]
        toy.loft(melon,[pts,[p+ray*9+normal*52.1]])


def truck(center,length,axles,color,driven=False):
    board(maple,(center,0,31),(length,78,17),7,3)
    board(honey,(center,0,20),(length-12,65,6))
    for x in axles:
        # Keep wheel contacts on the wood, clear of the 10.45 mm gaps.
        assert any(abs(x - 550*(i*.147-.365)) < 550*.064-3 for i in range(6))
        for side in (-1,1):
            p = Vector((x,0,21))
            rim = [(0,37),(18,37),(21,40),(21,49),(18,52)]
            # Painted rubber turns between the original bevels. Use both
            # end rings unchanged to keep the slat contacts at 40 and 49.
            toy.lathe(color,p,rim[:3],16,side*Y)
            toy.lathe(ink,p,rim[2:4],16,side*Y,paint=((0,1,2),))
            if driven:
                toy.lathe(color,p,rim[3:]+[(16,52),(14,51)],16,side*Y)
                toy.lathe(0x931F45,p,[(15,51),(0,51)],16,side*Y)
                spokes(p,side)
                pin = p - Z*6
                toy.lathe(dark,pin,[(5,51),(5,55),(7,56.3),(6,57),(0,57)],12,side*Y)
                toy.bead(cream,pin+side*Y*56,(4,4,3),8,4,side*Y)
            else:
                toy.lathe(color,p,rim[3:]+[(0,52)],16,side*Y)
                toy.lathe(butter,p,[(16,51),(16,52.5),(14,52.5),(14,51)],16,side*Y)
                toy.lathe(maple,p,[(10,51),(10,54),(8,56),(0,56)],12,side*Y)
                # Recessed blue screw with a cream slot on each wheel.
                toy.lathe(blue,p,[(5,56),(5.75,57),(4.5,58),(0,58)],12,side*Y)
                angle = (x/18)%pi
                slot = X*cos(angle)+Z*sin(angle)
                toy.cord(butter,[p+side*Y*58+slot*t for t in (-2.9,2.9)],.9,6,Y)
    if driven:
        for side in (-1,1):
            board(yellow,((axles[0]+axles[-1])/2,side*54.5,15),
                  (axles[-1]-axles[0]+7,2.6,7),1.1,.6)


def chick():
    # Peeking over the sill, looking towards the same side as the passengers.
    head = Vector((75,-29,103))
    face = Vector((.13,-1,.2)).normalized()
    right = Z.cross(face).normalized()
    up = face.cross(right)
    down = 0xFFE16C
    toy.bead(down,head-Z*15+Y*8,(16,16,13),12,6)
    toy.bead(down,head,(19,17,16),16,9,up)
    for side in (-1,1):
        eye = head+right*(side*7.4)+face*15
        toy.bead(ink,eye,(2.8,2.8,3.3),10,5,up)
        toy.bead(white,eye+face*2+up*1.3-right*.6,(1,1,1),7,4)
        toy.bead(melon,head+right*(side*12)+face*12-up*4,(3.6,2,1.6),8,4,face)
        toy.bead(down,(75+side*12,-36,87),(6,5,9),10,5,-Y)
        toy.bead(red,(75+side*4,-39,87),(2.6,3.5,4),9,4,X)
    toy.bead(butter,(75,-41,87),(2.7,2.7,2.7),8,4)
    toy.bead(melon,head+face*17-up*5,(5,2,3),10,4,face)
    toy.bead(yellow,head+face*17-up*3,(6,2.6,5),12,5,face)
    toy.bead(down,head+up*16+face*3,(4,4,7),10,5,(up-right).normalized())


def crest(boiler,side):
    # Brass-edged locket on the boiler, flanked by two painted wings.
    n, u = side*Y, -side*X
    p = boiler+X*41.5+Z*3
    for direction in (-1,1):
        for i in range(3):
            length = 24-i*3
            # Follow the curvature of the boiler across the three feathers.
            z = 4-4*i
            def at(x,h):
                return p+u*(direction*x)+Z*h+n*((32**2-(3+h)**2)**.5+.25)
            toy.tile(butter if i==0 else yellow,[
                at(9,z),at(length-2,z),at(length,z+2.5),at(9,z+2.5)][::direction])
    toy.lathe(yellow,p,[(14,26),(14,32),(13,33.5),(0,33.5)],20,n)
    toy.lathe(dark,p,[(12,33),(12,34),(0,34)],20,n)
    heart(p+n*34.25,u,Z,9.5)


def heart_steam(stack):
    # A pair of blown-sugar hearts on a cotton puff. The smaller one
    # leans forwards. The large one curves back over the steam dome.
    # A continuous shoulder on both sides reads even from behind the train.
    rim = [(0,-1),(.29,-.76),(.66,-.40),(.90,-.10),(1,.20),(.97,.45),
           (.82,.68),(.59,.81),(.34,.79),(.14,.68),(0,.5)]
    rim += [(-x,y) for x,y in rim[-2:0:-1]]
    face = Vector((.19,-1,.35)).normalized()
    across = Z.cross(face).normalized()
    up = face.cross(across)

    def puff(mat, offset, r, angle):
        p = stack + Vector(offset)
        u = across*cos(angle) + up*sin(angle)
        v = up*cos(angle) - across*sin(angle)
        rows = [[p-face*(r*.44)]]
        for size, depth in ((.51,-.38),(.87,-.24),(1,0),(.87,.24),(.51,.38)):
            rows.append([p+(u*x+v*y)*(size*r)+face*(depth*r) for x,y in rim])
        toy.loft(mat, rows + [[p+face*(r*.44)]])
        # Seat the point inside a puff, including the upward tilt.
        tip = p - v*r - stack
        assert any((tip-Vector((x,y,h))).length < .94*radius
                   for x,y,h,radius in cloud)
        for side in (-1,1):
            spot = p - u*(side*.54*r) + v*(.47*r) + face*(side*.30*r)
            toy.bead(white,spot,(.115*r,.17*r,.075*r),8,4,face*side-u*side*.5+v*.55)

    cloud = ((0,0,45,10),(-6,0,54,10),(5,-2,55,9),
             (-16,4,60,10),(-6,-5,59,7))
    for x,y,h,r in cloud:
        toy.bead(white,stack+Vector((x,y,h)),(r,r*.94,r),12,6)
    puff(berry,(-25,1,82),24,.36)
    puff(melon,(9,-1,69),12,-.34)


def engine():
    truck(129,182,[63,124,186],red,driven=True)
    board(blue,(129,0,48),(185,80,19))
    board(mint,(76,0,70),(70,75,31))
    chick()
    for x in (47,103):
        for y in (-30,30):
            board(maple,(x,y,107),(13,14,47),4)
    for side in (-1,1):
        star(Vector((76,side*37.7,70)),-side*X,Z,13)
        for x in (50,102):
            board(red,(x,side*37.5,69),(6,2.5,22),1,.65)
        board(yellow,(129,side*40,48),(168,1.8,3.2),.8,.55)
    # Cambered cab roof. Front and back overhang the turned beech posts.
    def roof_top(x):
        return 134+14*(1-((x-75)/44)**2)

    board(red,(75,0,130),(90,94,10))
    for side in (-1,1):
        roof = [Vector((x,side*45,roof_top(x))) for x in range(31,120,4)]
        for a,b in zip(roof,roof[1:]):
            c,d = Vector((a.x,a.y,133)),Vector((b.x,b.y,133))
            toy.tile(melon,[c,d,b,a][:: -side])
            if side == 1:
                toy.tile(red,[a-90*Y,b-90*Y,b,a])
        # The piping follows the roof arc. Seat each rivet normal to it.
        toy.cord(yellow,[p-Y*(side*6) for p in roof[1:-1]],1.55,6,Y)
        for x in (42,108):
            point = Vector((x,side*29,roof_top(x)))
            normal = (Z+X*(28*(x-75)/44**2)).normalized()
            toy.lathe(yellow,point,[(3.9,-2),(4,1),(3,1.8),(0,1.8)],10,normal)
            toy.bead(butter,point+normal*1.8,(2.4,2.4,1.3),8,3,normal)
    # A matching badge on the crown for the overhead race camera.
    toy.lathe(butter,(75,0,148),[(22,-5),(22,0),(20,2),(0,2)],20)
    toy.lathe(blue,(75,0,150),[(18,-1),(18,1),(0,1)],20)
    star(Vector((75,0,151.3)),X,Y,15)

    boiler = Vector((110,0,81))
    toy.lathe(mint,boiler,[(0,-5),(29,-5),(32,1),(32,85),(29,91),(0,91)],22,X,paint=((2,3,1),))
    for side in (-1,1):
        crest(boiler,side)
        # Matching grab irons stand clear of the chimney and cab.
        toy.cord(yellow, [(x,24*side,h) for x,h in
            ((127,100),(127,106),(129,108),(132,109),(172,109),
             (175,108),(177,106),(177,100))],1.55,7,Y)
        for x in (127,177):
            toy.lathe(blue,(x,24*side,102),[(3,-4),(3,1),(2.5,2),(0,2)],10)
    for x in (9,74):
        toy.lathe(yellow,boiler,[(31,x-4),(34,x-3),(34,x+3),(31,x+4)],22,X)
    toy.lathe(blue,boiler,[(28,89),(28,94),(25,97),(0,97)],22,X)
    for i in range(8):
        a = (i+.5)*pi/4
        toy.bead(maple,boiler+X*97+(Y*cos(a)+Z*sin(a))*21,(2.2,2.2,1.7),8,3,X)
    toy.lathe(yellow,boiler,[(15,96),(17,99),(17,104),(14,106),(0,106)],16,X)
    toy.bead(butter,boiler+X*105,(14,14,7),16,5,X)

    # Flared chimney, painted collar and the smaller steam dome.
    stack = Vector((169,0,109))
    toy.lathe(blue,stack,[(16,-7),(12,4),(12,21),(18.5,35)],16)
    toy.lathe(yellow,stack,[(12,8),(14,9),(14,12),(12,13)],16)
    toy.lathe(butter,stack,[(18.5,35),(20,36),(21,38)],16)
    toy.lathe(red,stack,[(21,38),(22,40),(22,44),(20,46),(16,46),(15,44)],16)
    toy.lathe(dark,stack,[(15,44),(11,33),(0,33)],16)
    heart_steam(stack)
    dome = Vector((134,0,107))
    toy.lathe(yellow,dome,[(12,-2),(14,4)],16)
    toy.lathe(butter,dome,[(14,4),(15,5),(15,7),(13.5,8)],16)
    toy.lathe(yellow,dome,[(13.5,8),(12,16),(9,20)],16)
    toy.lathe(blue,dome,[(9,20),(7,23),(5,24),(0,24)],16)
    toy.bead(yellow,dome+Z*26,(4.5,4.5,5),10,5)
    for y in (-23,23):
        toy.lathe(red,(221,y,41),[(8,-2),(9,2),(9,9),(7,11),(0,11)],12,X)


def carriage(x,color,trim):
    truck(x,117,[x-30,x+30],trim)
    board(color,(x,0,52),(114,77,29),10,3)
    board(trim,(x,0,69),(120,80,9),9)
    for side in (-1,1):
        # The trail streams backwards regardless of the viewing side.
        p = Vector((x,side*38.8,52))
        star(p+X*18,-side*X,Z,11)
        for i in range(3):
            trail = [p+X*t+Z*(i*4-4 + .006*(t+18)**2-1) for t in (-41+4*i,-32,-18,-4,5)]
            toy.cord((trim,cream,yellow)[i],trail,.95,5,side*Y)
        star(p+X*36+Z*4,-side*X,Z,4)
        star(p+X*31-Z*5,-side*X,Z,3)
    toy.lathe(dark,(x+54,0,31),[(5,0),(5,30)],8,X)
    toy.bead(yellow,(x+66,0,31),(6,7,7),8,4)


def passenger(x, rabbit):
    # The passengers sit with their paws over the lips of the wagons.
    fur = cream if rabbit else 0xD9874C
    snout = white if rabbit else 0xFFE0A6
    blush = 0xFF96A3 if rabbit else 0xF5A47D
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
        toy.bead(fur,paw,(14,14,17),12,6,front)
        toy.bead(blush,paw+front*15-Z*2,(7.2,5.5,3),9,4,front)
        for toe in (-1,0,1):
            at_toe = paw+right*(toe*5)+Z*(7.4-abs(toe)*1.6)+front*13.8
            toy.bead(blush,at_toe,(2.1,2.5,2),7,3,front)
        arm = Vector((x,0,104)) + right*side*33 + front*10
        toy.bead(fur,arm,(11,12,21),10,6,(right*(side*.48)+front*.35-Z).normalized())

    # Soft cheeks widen the lower half of the head.
    profile = [(-35,0),(-32,21),(-26,33),(-15,41),(-7,43),(5,42),
               (16,38),(25,31),(32,19),(35,0)]
    # Hide the cut at the nape. Keep the two thread seams beside the eyes.
    sides = 28
    toy.canopy(fur,[ring(at(0,h,0),right*r, -face*(.88*r),sides) if r else [at(0,h,0)]
                    for h,r in profile],turn=3*sides//4)
    for side in (-1,1):
        if rabbit:
            # One floppy ear leans toward the other passengers.
            direction = (up + right*(.26 if side>0 else -.42)).normalized()
            base = at(17*side,42,-5)
            toy.bead(fur,base,(12,11,34),16,8,direction)
            toy.bead(blush,base+face*8,(7,6,26),10,6,direction)
        else:
            oval(fur,at(31*side,25,-1),17,17,11,16,7)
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
        # A little enamel flower clips to the base of the floppy ear.
        pin = at(-20,27,19.5)
        n = (face+.67*up-.42*right).normalized()
        u = up.cross(n).normalized()
        v = n.cross(u)
        toy.bead(melon,pin-n*3,(9,9,6),12,5,n)
        for i in range(5):
            a = i*2*pi/5
            axis = v*cos(a)-u*sin(a)
            toy.bead(berry,pin+axis*8,(4.8,4.8,7),10,5,axis)
        toy.bead(butter,pin+n*3,(6,6,3.7),12,5,n)
        heart(pin+n*6.65,u,v,4.35)
        for side in (-1,1):
            wing = (right + up*side*.17).normalized()
            toy.bead(red,at(side*10,-34,22),(6,7,9),9,5,wing)
        toy.bead(yellow,at(0,-34,26),(6,6,5),10,5,face)
        heart(at(0,-34,31),right,up,4)
    else:
        # One loose end of the scarf lies on the bear's cream belly.
        toy.loft(red,[ring(Vector((x,0,z)),right*w, -front*d,22)
                      for z,w,d in [(108,28,28),(110,32,31),(116,33,32),(121,30,27)]],
                 paint=((0,3,1),))
        knot = Vector((x,0,113))+right*14+front*28
        toy.bead(melon,knot,(7,7,6),9,4,front)
        toy.cord(red,[knot,knot+right*4-Z*8,knot+right*9-Z*19+front*3],(5,2),8,right)
        crown = at(0,29,0)
        toy.lathe(blue,crown,[(22,-2),(24,9),(28,15),(26,18),(20,21),(0,22)],20,up)
        toy.lathe(yellow,crown,[(24,3),(25,4),(25,7),(24,8)],20,up)
        toy.bead(dark,crown+face*20+up*3,(24,14,3),14,4,up)
        # The embroidered crown and the locomotive roof share a star.
        toy.lathe(yellow,crown,[(15,20),(15,22),(14,23),(0,23)],16,up)
        toy.lathe(dark,crown,[(12,22),(12,23.6),(0,23.6)],16,up)
        star(crown+up*23.6,right,-face,10)
        star(crown+up*13+face*27,right,up,5)
        for side in (-1,1):
            toy.bead(butter,crown+up*5+right*(18*side)+face*17,(2.6,2.6,2.6),8,4)
        toy.cord(yellow,[crown+face*(20+14*cos(i*pi/14))+right*(24*sin(i*pi/14))+up*3
                         for i in range(-6,7)],1.05,6,up)


engine()
carriage(-39,blue,mint)
passenger(-39,False)
carriage(-171,violet,melon)
passenger(-171,True)
# Only the fourteen tyres may touch the slats. Keep the pins, wings and badge
# within the original width and under the rabbit's ear tips.
points = [p for vertices,_ in toy.batches() for p in vertices]
assert all(-231 <= p.x <= 232 and abs(p.y) <= 59 and 0 <= p.z <= 216 for p in points)
assert {(round(p.x),round(p.y)) for p in points if p.z < .001} == {
    (x,y) for x in (-201,-141,-69,-9,63,124,186) for y in (-49,-40,40,49)}
toy.save()
