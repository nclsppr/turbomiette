"""Small parts in the original local frame of the bicycle, in millimetres."""
from math import cos, sin, pi
from mathutils import Vector, Matrix
from outdoor_mesh import X, Y, Z, angles, ring

steel, brass = (0xB9CDDE,.29,.8), (0xF9B955,.28,.66)
graphite, navy, rubber = 0x455263, 0x162136, 0x101825
yellow, ivory, teal = 0xFFCE38, 0xFFF3CF, 0x129E9B
orange, poppy, down = 0xFF7625, 0xEB3C30, 0xFFE36B
mm = 1000/800
sides = (-1,1)
bottle_axis = Vector((0,390,490)).normalized()
bottle = Vector((0,565,480))
back = Vector((0,420,870))


def enamel(parts, coral, ruby):
    # These two glossy inserts share the garage's existing enamel draw.
    parts.lathe(coral,bottle,[(26,160),(26,174),(11,176),(10,184),(0,185)],14,bottle_axis)
    parts.bead(ruby,back-Y*49,(21,21,8),12,4,Y)


def strip(parts,mat,c,u,v):
    parts.tile(mat,[c-u-v,c+u-v,c+u+v,c-u+v])


def bolt(parts,p,n,r=7):
    parts.lathe(steel,p,[(r*1.35,-1),(r*1.35,1),(r,2),(0,2)],9,n)
    parts.lathe(graphite,p,[(r,1),(r,4),(.85*r,5),(0,5)],6,n)


def duck_badge(parts, p):
    # Spokes run through the centre of the amber reflector. The moulded
    # duck on the room side echoes the bell even from floor level.
    parts.lathe(yellow,p,[(0,-7),(36,-7),(44,0),(43,7),(39,11)],16,X)
    parts.lathe(ivory,p,[(39,11),(37,12),(34,12)],16,X)
    parts.lathe(teal,p,[(34,12),(0,12)],16,X)
    face = p + X*12
    parts.bead(yellow,face-Y*3-Z*9,(12,22,5),10,4,X)
    parts.bead(yellow,face-Y*20-Z*3,(6,4,11),7,3,-Y+Z*.65)
    parts.bead(down,face-Y*6-Z*8+X*4,(6,12,3),10,3,X)
    parts.bead(down,face+Y*6+Z*8,(14,14,6),12,5,X)
    parts.bead(orange,face+Y*21+Z*5,(4,8,4),8,4,X)
    parts.bead(navy,face+Y*10+Z*11+X*5,(3,3,2),6,3,X)


def duck_bell(parts, base):
    # Rubber pilot, turned towards the room. The flattened belly sits
    # over the brass crown, leaving the striker accessible on the right.
    face = (X*3+Y*2).normalized()
    side = Z.cross(face)
    head = base+face*12+Z*72
    body = [ring(base+Z*h+face*d, side*w, -face*l, 16) for h,d,w,l in
            [(0,0,24,26),(5,-3,36,43),(18,-6,47,56),(32,-7,48,59),
             (43,-6,41,51),(51,1,28,32)]]
    parts.loft(yellow,[[base]]+body+[[base+Z*55]])
    parts.bead(down,base-face*57+Z*38,(18,10,22),10,5,(-face+Z).normalized())
    # The upper half of the head ends inside the helmet.
    parts.lathe(down,head,[(21,-35),(32,-27),(40,-15),(43,-5),(43,10)],18)
    parts.lathe(teal,head-Z*29,[(26,-4),(34,-3),(36,1),(35,6),(29,9)],16)
    for sign in sides:
        wing = base+side*(sign*43)+Z*26-face*9
        parts.bead(0xFFB523,wing,(16,10,33),10,5,-face+Z*.26)
        parts.bead(down,wing+side*(sign*4)+Z*3,(13,9,31),10,5,-face+Z*.34)

    # A two-piece bill with a dark smile between the lips.
    bill = head+face*42-Z*14
    for color, z, w, h, d in [(orange,-4,17,5,16),(0x961F18,0,19,2,18),
                              (0xFF8F27,3,21,5,19)]:
        parts.bead(color,bill+Z*z,(h,w,d),12,4,face)

    # Racing helmet with rolled edging, padded ear covers and brass goggles.
    parts.lathe(poppy,head,[(45,9),(46,15),(43,25),(36,35),(24,42),(12,46),(0,47)],20)
    parts.lathe(ivory,head,[(44,8),(46,9),(46,12)],20)
    parts.lathe(navy,head,[(43,1),(45,3),(45,9)],20)
    for sign in sides:
        ear = side*sign
        parts.lathe(poppy,head+ear*37,[(15,0),(16,6),(13,10),(0,11)],12,ear)
        parts.lathe(brass,head+ear*47,[(8,0),(8,2),(0,2)],10,ear)
        cheek = (face+ear*.78).normalized()
        parts.bead(0xFF8664,head+cheek*40-Z*12,(4,7,2),8,4,cheek)
        axis = (face+ear*.46).normalized()
        lens = head+axis*39+Z*7
        parts.lathe(navy,lens,[(17,-6),(19,1),(18,7)],16,axis)
        parts.lathe(brass,lens,[(18,6),(18,9),(16,11),(14,11)],16,axis)
        parts.lathe(0x10325B,lens,[(15,10),(13,12),(9,13.5),(0,14)],16,axis)
        horizontal = Z.cross(axis)
        parts.bead(0xFFFFFF,lens+axis*13.7-horizontal*4+Z*5,(4,4,1.6),8,4,axis)
        parts.bead(0x77EFFF,lens+axis*13.5+horizontal*5-Z*6,(2.6,2.6,1.4),6,3,axis)

    # Fixed two-blade propeller. Round tips and a raised centre pin keep
    # its silhouette distinct against the pale workshop wall.
    hub = head+Z*57
    parts.lathe(brass,hub,[(6,-12),(6,1),(4,6),(0,6)],10)
    parts.bead(poppy,hub+Z*4,(8,8,6),10,4)
    for sign in sides:
        axis = (side+face*.38+Z*.16).normalized()*sign
        across = Z.cross(axis).normalized()
        sections = [ring(hub+axis*d+across*s,across*w,axis.cross(across)*h,8)
                    for d,s,w,h in [(4,0,4,2),(24,4,10,3),(38,6,11,3),(46,6,7,2)]]
        parts.loft(teal,sections[:3])
        parts.loft(ivory,sections[2:]+[[hub+axis*49+across*6]])


def wheel(parts, item):
    axle = Z*(item['depth']*mm/2)
    for sign in sides:
        axis = X*sign
        parts.lathe(steel,axle,[(24,0),(24,6),(15,10),(12,17),(0,17)],16,axis)
        bolt(parts,axle+axis*16,axis)
        parts.lathe(ivory,axle,[(328,16.9),(324,16.9)],48,axis)
        # Reflectors clipped across two opposite spokes.
        if item['id']=='bicycle-front-wheel':
            duck_badge(parts,axle+(Y+Z).normalized()*(sign*231))
            continue
        p = axle+Y*(sign*231)
        parts.bead(yellow,p,(8,18,38),10,5,Y)
        parts.bead(ivory,p+X*7,(3,6,26),8,4,Y)


def frame(parts, item):
    # Local origin under the rear axle. The outward side of the bicycle
    # is +X in this frame, before the room's half-turn.
    rear = Vector((40,0,340))
    crank = Vector((40,510,310))
    parts.lathe(steel,rear,[(15,-28),(15,3),(0,3)],12,X)
    parts.lathe(graphite,rear,[(44,-5),(44,4),(30,6),(0,6)],18,X)
    chain = [rear+(Z*cos(a)-Y*sin(a))*46 for a in [i*pi/10 for i in range(11)]]
    chain.extend(crank+(Y*sin(a)-Z*cos(a))*92 for a in [i*pi/17 for i in range(18)])
    parts.cord(navy,chain,5,6,X,closed=True)
    for a in angles(5):
        d = Y*cos(a)+Z*sin(a)
        parts.cord(steel,[crank,crank+d*59],(4.5,9),5,X)
    parts.lathe(steel,crank,[(14,-80),(14,24),(0,24)],14,X)
    bolt(parts,crank+X*24,X)
    # Complete the second crank and add amber reflectors to both pedals.
    arm = crank-X*80
    parts.cord(steel,[arm,arm-Y*80+Z*120],9,8,X)
    parts.cord(rubber,[arm-Y*80+Z*120,arm-Y*80+Z*120-X*46],(9,18),8)
    strip(parts,yellow,Vector((90,608.2,190)),-X*30,Z*5)
    strip(parts,yellow,Vector((-66,449,430)),-X*17,Z*5)

    # A two-tone water bottle clipped to the sloping down tube.
    axis = bottle_axis
    cradle = X.cross(axis)
    parts.lathe(teal,bottle,[(0,0),(31,0),(36,7),(36,114),(31,123),(30,133),(35,143),(35,154),(26,161)],16,axis)
    parts.lathe(ivory,bottle,[(36.6,48),(36.6,98)],16,axis)
    parts.cord(steel,[bottle+axis*18-cradle*54,bottle-axis*4-cradle*45,
                      bottle-axis*4,bottle-axis*4+cradle*22],4,6,X)
    for sign in sides:
        parts.cord(steel,[bottle+axis*38-cradle*53,bottle+axis*42-cradle*18+X*sign*35,
                          bottle+axis*61+cradle*16+X*sign*35,
                          bottle+axis*65+cradle*37],3.4,6,X)
    for y in (515,544,573):
        parts.lathe(ivory,(0,y,790+(y-440)/46),[(17.8,0),(17.8,16)],12,(Y+Z/46).normalized())

    # Front lamp, curled brake cable, bell and rear reflector under the saddle.
    mount = Vector((0,900,811))
    parts.cord(steel,[mount,mount+Y*43+Z*28],9,8,X)
    parts.lathe(navy,mount+Z*28,[(0,28),(22,32),(35,54),(35,77),(0,78)],16,Y)
    parts.lathe(brass,mount+Z*28,[(35,70),(37,73),(37,80),(31,81)],16,Y)
    parts.bead(ivory,mount+Y*79+Z*28,(30,30,12),14,5,Y)
    cable = [Vector(p) for p in [(146,860,980),(120,951,962),(87,998,907),
                                 (60,1035,819),(32,1039,721),(7,981,660)]]
    for _ in range(2):
        cable = [cable[0]] + [a.lerp(b,t) for a,b in zip(cable,cable[1:])
                              for t in (.25,.75)] + [cable[-1]]
    parts.cord(rubber,cable,3.4,6,X)
    bell = Vector((125,860,980))
    parts.lathe(graphite,bell,[(10,7),(12,22),(28,25),(28,30),(0,30)],14)
    parts.lathe(brass,bell,[(29,29),(26,42),(14,52),(0,54)],16)
    duck_bell(parts,bell+Z*49)
    parts.cord(steel,[bell+Z*27,bell+X*35+Z*37],3.6,6)
    parts.bead(navy,bell+X*35+Z*37,(7,7,9),8,4)
    parts.lathe(navy,back,[(7,6),(9,35),(22,39),(22,48),(0,48)],12,-Y)


def add_fittings(parts, layout):
    # Both wheel hubs use their own axle. The frame starts at the rear wheel.
    rear = layout['bicycle-rear-wheel']
    front = layout['bicycle-front-wheel']
    for item, draw in ((rear,wheel), (front,wheel), (rear,frame)):
        start = {k:len(v) for k,(v,_) in parts.parts.items()}
        draw(parts,item)
        rot = Matrix.Rotation(item['rotation'],3,'Z')
        offset = Vector([item[k]*mm for k in ('x','y','z')])
        for k,(vertices,_) in parts.parts.items():
            for i in range(start.get(k,0),len(vertices)):
                vertices[i] = offset + rot @ Vector(vertices[i])
