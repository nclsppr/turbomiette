"""Small parts in the original local frame of the bicycle, in millimetres."""
from math import cos, sin, pi
from mathutils import Vector, Matrix
from outdoor_mesh import X, Y, Z, angles

steel, brass = (0xB9CDDE,.29,.8), (0xF9B955,.28,.66)
graphite, navy, rubber = 0x455263, 0x162136, 0x101825
yellow, ivory, teal = 0xFFCE38, 0xFFF3CF, 0x129E9B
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


def wheel(parts, item):
    axle = Z*(item['depth']*mm/2)
    for sign in sides:
        axis = X*sign
        parts.lathe(steel,axle,[(24,0),(24,6),(15,10),(12,17),(0,17)],16,axis)
        bolt(parts,axle+axis*16,axis)
        parts.lathe(ivory,axle,[(328,16.9),(324,16.9)],48,axis)
        # Reflectors clipped across two opposite spokes.
        radial = Y if item['id']=='bicycle-rear-wheel' else (Y+Z).normalized()
        p = axle+radial*(sign*231)
        parts.bead(yellow,p,(8,18,38),10,5,radial)
        parts.bead(ivory,p+X*7,(3,6,26),8,4,radial)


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
