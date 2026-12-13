"""Close-up details for the existing GarageArt meshes, without new colliders.

Local dimensions follow the Swift parts in millimetres. Rotate each component
once into the exported Core frame, then bake one shared, metre-scale prop.
"""
import json
from math import cos, sin, sqrt, pi, tau
from pathlib import Path
import sys
from mathutils import Vector, Matrix

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from outdoor_mesh import Set, X, Y, Z, ring, angles

parts = Set('garage-details')
layout = json.loads((HERE/'placements.json').read_text())['garage-workshop']
objects = {item['id']:item for item in layout}
steel, brass = (0xB9CDDE,.29,.8), (0xF9B955,.28,.66)
graphite, navy, rubber = 0x455263, 0x162136, 0x101825
yellow, ivory, teal = 0xFFCE38, 0xFFF3CF, 0x129E9B
coral, ruby = (0xFF6241,.36,0), (0xDA293A,.35,0)
mm = 1000/800
sides = (-1,1)


def apply(item, draw):
    start = {k:len(v) for k,(v,_) in parts.parts.items()}
    draw(item)
    rot = Matrix.Rotation(item['rotation'],3,'Z')
    offset = Vector([item[k]*mm for k in ('x','y','z')])
    for k,(vertices,_) in parts.parts.items():
        for i in range(start.get(k,0),len(vertices)):
            vertices[i] = offset + rot @ Vector(vertices[i])


def patch(mat, c, u, v, shape):
    parts.tile(mat,[c+u*x+v*y for x,y in shape])


def strip(mat,c,u,v):
    patch(mat,c,u,v,[(-1,-1),(1,-1),(1,1),(-1,1)])


def bolt(p,n,r=7):
    parts.lathe(steel,p,[(r*1.35,-1),(r*1.35,1),(r,2),(0,2)],9,n)
    parts.lathe(graphite,p,[(r,1),(r,4),(.85*r,5),(0,5)],6,n)


def leg(item):
    half = item['width']*mm/2
    for direction in (X,-X,Y,-Y):
        across = Z.cross(direction)
        bolt(direction*(half+1)+Z*36,direction)
        # Recessed height adjustment holes and a single chevron on each face.
        for h in (84,113,142):
            p = direction*(half+.5)+Z*h
            parts.tile(navy,ring(p,across*4.5,Z*4.5,8))
        for sign in sides:
            strip(yellow,direction*(half+.6)+Z*235+across*(sign*10),
                  across*10-Z*(sign*5),Z*3.5)


def tyre(item):
    radius = item['width']*mm/2
    # Carry the forty tread blocks over the shoulder, above the black wall.
    for i,a in enumerate(angles(40)):
        u = X*cos(a)+Y*sin(a)
        v = Z.cross(u)
        foot = u*(radius-1)
        sections = []
        for r,z in [(0,167),(4,174),(3,186),(-4,192),(-12,191)]:
            p = foot + u*r + v*(z-176)*(.17 if i%2 else -.17) + Z*z
            sections.append([p-v*16+u*2,p+v*16+u*2,p+v*16-u*3,p-v*16-u*3])
        parts.loft(rubber,sections)
    # Printed sidewall, above the tyre body (190 mm), inside the two
    # raised steel rings and below the existing direction marks (191 mm).
    parts.lathe(0x242D3C,Vector(),[(225,190.55),(167,190.55)],96,
                paint=[(0,1,8)])
    for a in (.27,.27+pi):
        for j in range(7):
            t = a+.081*j
            radial = X*cos(t)+Y*sin(t)
            strip(ivory if j<5 else yellow, radial*271+Z*191,
                  radial*10+Z.cross(radial)*4, Z.cross(radial)*6)
        for j in range(4):
            t = a+1.25+.045*j
            radial = X*cos(t)+Y*sin(t)
            strip(graphite,radial*208+Z*191,radial*16,Z.cross(radial)*2)
    parts.bead(yellow,(-42,270,190),(9,9,1.3),12,3)


def tin(item):
    r = item['width']*mm/2
    h = 2.16*r
    drip = (0xFFAD2C,.28,0) if item['id']=='paint-tin' else (0x39ABFF,.28,0)
    parts.lathe(steel,Vector(),[(r,1),(r+2,2),(r+2,7),(r,8)],28)
    for side in sides:
        bolt(X*(side*r)+Z*(h*.55),X*side,8)
    # Raise the grip clear of the paint. Keep the two original pivots.
    bail = [X*(r*x)+Z*(h*.55+r*z) for x,z in
            [(1.05,0),(1.11,.07),(1.11,.94),(1.08,1.08),(.98,1.20),(.73,1.33),(.37,1.38)]]
    parts.cord(steel,bail+[Vector((-v.x,0,v.z)) for v in reversed(bail)],2.3,6,Y)
    grip = Z*(h*.55+r*1.38)
    parts.cord(graphite,[grip-X*(r*.39), grip+X*(r*.39)],6.5,9,Y)

    parts.lathe(ivory,Vector(),[(r+.65,h*.35),(r+.65,h*.70)],36,paint=[(0,1,3)])
    parts.lathe(yellow,Vector(),[(r+.9,h*.35),(r+.9,h*.39)],36)
    # Print the existing rectangular label, leaving its central paint swatch.
    label = Y*(r+2.35)+Z*(h*.395)
    strip(navy,label,-X*r*.37,Z*2)
    for j in range(12):
        strip(navy,label+Z*7+X*((j-5.5)*r*.044),
              -X*(.5 if j%3 else .96),Z*2.7)
    for j in range(3):
        strip(ivory,Y*(r+4.4)+Z*(h*.56+(j-1)*5),-X*(r*(.13-.018*j)),Z*1.1)

    # A glossy pour over the rolled lip. Vary the length and side per can.
    for j,length in enumerate((.27,.52,.33)):
        t = (.77 if r>70 else 2.38) + j*.14
        direction = X*cos(t)+Y*sin(t)
        side = Z.cross(direction)
        rows = [ring(direction*(r+extra)+Z*z,side*w,Z*w,7)
                for extra,z,w in [(-11,h,3),(-3,h+3,6),(4,h+3,6)]]
        for extra,z,w in [(4,h-4,6),(1,h-12,4),(1,h*(1-length),3.7)]:
            rows.append(ring(direction*(r+extra)+Z*z,side*w,direction*(w*.64),7))
        parts.loft(drip,rows)
        parts.bead(drip,direction*(r+1)+Z*(h*(1-length)),(5,5,7),7,4)
    parts.cord(drip,[(X*cos(t)+Y*sin(t))*(r-8)+Z*(h+.2)
                     for t in (3.3,3.55,3.8,4.05,4.3)],1.9,5)


def winged_badge(c, across, up, normal):
    # Enamel medallion and fluted wings on the two faces of the case.
    assert across.cross(up).dot(normal) > .99
    for side in sides:
        for i in range(3):
            span = 35-i*7
            strip(steel, c + normal*1.5 + across*(side*(32+span)) + up*(13-12*i),
                  across*span, up*3.5+across*(side*3))
    parts.lathe(navy,c,[(41,-1),(41,4),(35,6),(0,6)],24,normal)
    parts.lathe(brass,c,[(40,4),(38,7),(34,7),(33,5)],24,normal)
    patch(yellow,c+normal*7,across,up,
          [(-4,26),(-18,-3),(-3,-3),(-11,-27),(19,6),(4,6),(15,26)])


def box(item):
    w,d = item['width']*mm,item['depth']*mm
    lift,normal = (Y+Z).normalized(), (Z-Y).normalized()
    hinge = -Y*(d/2-10)+Z*160
    for side in sides:
        winged_badge(Y*(side*d/2)+Z*74,-X*side,Z,Y*side)
        for x in (-w/2+17,w/2-17):
            for h in (20,129):
                bolt(X*x+Y*(side*d/2)+Z*h,Y*side,5)
            for y in (17,d-17):
                bolt(hinge+X*x+lift*y+normal*(11*side),normal*side,5)
        for h in (12,140):
            strip(navy,Y*(side*(d/2+.5))+Z*h,-X*(w*.44*side),Z*2)
        for n in range(3):
            strip(ivory if n<2 else yellow,hinge+normal*(11.7*side)+lift*114+X*(129+n*23),
                  X*(side*6),lift*55+X*14)
        # Recessed clasp and stamped tongue.
        clasp = X*(w*.30*side)+Y*(d/2+7)+Z*126
        strip(navy,clasp+Y*.5,-X*9,Z*11)
        parts.cord(steel,[clasp+X*x+Z*z+Y*y for x,y,z in
                          [(-11,0,9),(-11,4,-6),(-9,6,-9),(9,6,-9),(11,4,-6),(11,0,9)]],2,5,Y)
    # Ribbed lid grip and corner reinforcement.
    handle = hinge+normal*58+lift*(d/2)
    for x in (-70,-62,62,70):
        parts.lathe(graphite,handle+X*x,[(8,-2),(11,-1),(11,1),(8,2)],10,X)
    for i in range(4):
        socket = Vector((-130+34*i,55,198.8))
        parts.lathe(navy,socket,[(8+i,0),(0,0)],6)
    # A short ratchet behind the four sockets on the rubber tray.
    ratchet = Vector((-151,-24,173))
    parts.cord(steel,[ratchet,ratchet+X*175],(6,10),8)
    parts.cord(teal,[ratchet+X*93,ratchet+X*163],(9,12),9)
    parts.lathe(steel,ratchet,[(0,-9),(18,-9),(21,-6),(21,6),(17,9),(0,9)],16)
    parts.lathe(navy,ratchet,[(15,8),(15,11),(0,11)],12)
    bolt(ratchet+Z*11,Z)
    for i in range(3):
        parts.cord(steel,[Vector((59+i*11,-61,168)),Vector((59+i*11,-17-i*10,168)),
                          Vector((63+i*11,-13-i*10,168)),Vector((165,-13-i*10,168))],3.7,6)


def shoe(item):
    length, width = item['width']*mm,item['depth']*mm
    leather = 0x784132
    # The legacy sole and upper are separate ellipsoids. A broad, flat rubber
    # welt meets the floor and rolls under the leather inside the same footprint.
    def contour(z,rx,ry,cx=0):
        return ring(X*cx+Z*z,X*(length*rx),Y*(width*ry),32)
    parts.loft(0xEAD9BA,[contour(.25,.455,.45),contour(4,.483,.48),
                         contour(14,.5,.5),contour(25,.499,.499),
                         contour(31,.486,.487),contour(33,.467,.467),contour(33,.44,.44,-2)],paint=[(1,5,4)])
    # The old side panels grazed the stock upper at the widest point.
    # Account for the apothem of the 32-sided band, not just its vertices.
    rx,ry = .477,.478
    assert rx*cos(pi/32) > .47 and ry*cos(pi/32) > .465
    def upper(z):
        # Turn the leather inward under the moulded toe. With the full
        # ellipse the two side seams would poke through at the bottom.
        row = contour(z,rx,ry,-2)
        for p in row:
            tuck = max(0, min(1, (p.x-69)/16))
            p.x -= 3.4*tuck
            p.y *= 1-.032*tuck
        return row

    band = [contour(29,.467,.465,-2),upper(34),upper(52),upper(61)]
    parts.loft(0xA65F3E,band,paint=[(1,3,2)])
    # Return laces across the existing five diagonals. Each row rises to
    # follow the ellipsoid tongue, leaving a little room for the crossing.
    for i in range(5):
        cx = -14.5+17*i
        row,reverse = [],[]
        for j in range(7):
            x = cx+5.5-j*11/6
            y = width*.23*(j-3)/3
            top = 58+40*sqrt(1-((x+2)/(.47*length))**2-(y/(.465*width))**2)
            z = max(top+1.5,96-3*i) + 2.8*sin(pi*j/6)
            p = Vector((x,y,z))
            row.append(p)
            reverse.append(Vector((2*cx-x,y,max(top+.8,95-3*i))))
            if j in (0,6):
                parts.lathe(brass,p,[(6,-7),(6,-1),(5,.5),(2,.5)],8)
        parts.cord(ivory,row,2.4,6)
        parts.cord(ivory,reverse,2.3,6)
    # Rolled heel padding, contrasting lining, loops and two lace ends.
    heel = -X*(length*.25)+Z*110
    rim = ring(heel,X*(length*.175),Y*(width*.32),20)
    # Taper the heel above its footprint to meet a raised padded collar.
    quarters = [ring(Vector((x,0,z)),X*a,Y*b,20) for x,z,a,b in
                [(-63,31,69,42),(-65,39,69,46),(-64,58,72,49),(-65,78,67,48),
                 (-68,99,57,43),(-70,108,52,39)]]
    parts.canopy(leather,quarters+[rim])
    parts.cord(leather,rim,5,6,closed=True)
    parts.cord(0xE79761,ring(heel+Z*3,X*(length*.16),Y*(width*.30),20),2.5,5,closed=True)
    parts.loft(0x302E2C,[rim,ring(heel-Z*12,X*38,Y*28,20),[heel-Z*12]])
    knot = Vector((-5,0,104))
    parts.bead(ivory,knot,(6,6,5),8,4)
    outer = 1 if item['id']=='dad-left-shoe' else -1
    for sign in sides:
        loop = [(0,0,1),(-4,12,8),(-7,26,10),(-6,35,7),(1,36,3),(6,28,1),(5,14,-1),(0,0,-1)]
        reach = 1.08 if sign == outer else .90
        curve = [knot+Vector((x,y*sign*reach,z)) for x,y,z in loop]
        assert min(p.x for p in curve)-2.3 > max(p.x for p in rim)+5
        parts.cord(ivory,[a.lerp(b,t) for a,b in zip(curve,curve[1:]) for t in (.20,.8)],2.3,6)
        tip = [knot+Vector((x,y*sign,z)) for x,y,z in
               [(2,1,-1),(4,14,-3),(0,34,-9),(-7,45,-17),(-14,51,-29),(-20,55,-39)]]
        parts.cord(ivory,tip,2.1,5)
        parts.cord(brass,tip[-2:],2.5,5)
    # Thin foxing stripe just above the sole.
    parts.cord(ruby,ring(Z*17,X*(length*.5),Y*(width*.5),36),1.8,5,closed=True)
    # Moulded rubber toe wraps the original upper. The last stations tighten
    # around the front instead of following the leather below the sole.
    toe = []
    for x in (79,88,98,108,117,124,129,131):
        r = sqrt(1-((x+2)/(length*.48))**2)
        depth = width*.481*r
        flare = max(0,1-(x-79)/18)
        toe.append([Vector((x+6*flare,depth*.97,31))]
                   +[Vector((x-4*flare*sin(i*pi/12),depth*cos(i*pi/12),58+42*r*sin(i*pi/12)))
                     for i in range(13)]
                   +[Vector((x,-depth*.97,31))])
    toe.append([Vector((132,0,54))])
    parts.canopy(0xF6DFAF,toe)
    parts.cord(0xCD8354,toe[0],1.5,5)

    # Sweep the lightning badge over the curved upper. Keep the mesh close
    # to the leather as the top of each flash approaches the laces.
    def panel(side,x,z):
        rise = max(0,z-58)
        shoulder = width*.47*sqrt(1-((x+2)/(length*.47))**2-(rise/40)**2)
        return Vector((x,side*(shoulder+2.2),z))

    for side in sides:
        # Split both halves at the same two corners on the middle seam.
        for finish,bottom,top in [
            (yellow,(-7,13,28,56),(24,40,52,76)),
            (yellow,(5,7,9,39),(13,28,38,56)),
            (ivory,(-46,-21,54),(-37,-12,60)),
            (ivory,(-43,-8,64),(-35,0,70))]:
            rows = []
            for j in range(5):
                *xs,z = [a+(b-a)*j/4 for a,b in zip(bottom,top)]
                rows.append([panel(side,x,z) for x in xs])
            for lo,hi in zip(rows,rows[1:]):
                for i in range(len(lo)-1):
                    parts.tile(finish,[lo[i],hi[i],hi[i+1],lo[i+1]][::side])

    # Keep both panels seated on the actual 31 mm welt, inside its 32 facets.
    contacts = quarters[0]+[p for row in toe for p in row if p.z == 31]
    assert all((p.x/(length*.486))**2+(p.y/(width*.487))**2 < cos(pi/32)**2
               for p in contacts)
    for row in quarters+toe:
        assert all(abs(p.x) <= length/2 and abs(p.y) <= width/2 and p.z >= 31 for p in row)


def driver(item):
    # Insulated grip collars and a machined neck flanking the rubber inlays.
    p = Vector((0,0,18))
    for x in (-112,-25):
        parts.lathe(navy,p+X*x,[(16,-5),(18,-4),(18,4),(16,5)],16,X)
        parts.lathe(yellow,p+X*x,[(18,-1),(18.5,-1),(18.5,1),(18,1)],16,X)
    parts.lathe(steel,p,[(9,-15),(9,-8),(6,-5),(4,-4)],10,X)
    parts.lathe(navy,p,[(5,76),(5,98),(4,101)],10,X)
    parts.lathe(steel,p,[(4,100),(5,100),(5,104),(0,104)],8,X)


def reel(item):
    drum = Z*125
    for sign in sides:
        axis = X*sign
        parts.lathe(steel,drum,[(15,88),(16,90),(13,97),(9,99)],15,axis)
        bolt(drum+axis*99,axis)
        # Pair of stamped rims, safety grip and steel handle supports.
        parts.lathe(yellow,drum,[(98,89),(93,89)],32,axis)
        parts.cord(steel,[axis*104+Z*125,axis*104+Z*240,axis*96+Z*257,axis*55+Z*257],6.5,8,Y)
        parts.lathe(coral,Z*257+axis*52,[(11,-7),(14,-5),(14,6),(0,6)],12,X)
        for slot in sides:
            parts.lathe(rubber,Vector((93.7,37*sign+slot*7,127)),[(3,0),(0,0)],8,X)
    # A continuous wound cable, just proud of the existing rubber drum.
    cable = []
    for i in range(241):
        a = i/20*tau
        cable.append(drum+X*(i/240-.5)*140+(Z*cos(a)+Y*sin(a))*87)
    parts.cord(navy,cable,5.8,5,X)
    p = drum+X*89+Y*43+Z*54
    parts.lathe(graphite,p,[(14,0),(12,6),(7,7),(7,22),(0,24)],12,X)
    parts.lathe(yellow,p,[(7,14),(9,16),(9,23),(5,25),(0,25)],10,X)
def wheel(item):
    axle = Z*(item['depth']*mm/2)
    for sign in sides:
        axis = X*sign
        parts.lathe(steel,axle,[(24,0),(24,6),(15,10),(12,17),(0,17)],16,axis)
        bolt(axle+axis*16,axis)
        parts.lathe(ivory,axle,[(328,16.9),(324,16.9)],48,axis)
        # Reflectors clipped across two opposite spokes.
        radial = Y if item['id']=='bicycle-rear-wheel' else (Y+Z).normalized()
        p = axle+radial*(sign*231)
        parts.bead(yellow,p,(8,18,38),10,5,radial)
        parts.bead(ivory,p+X*7,(3,6,26),8,4,radial)


def frame(item):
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
    bolt(crank+X*24,X)
    # Complete the second crank and add amber reflectors to both pedals.
    arm = crank-X*80
    parts.cord(steel,[arm,arm-Y*80+Z*120],9,8,X)
    parts.cord(rubber,[arm-Y*80+Z*120,arm-Y*80+Z*120-X*46],(9,18),8)
    strip(yellow,Vector((90,608.2,190)),-X*30,Z*5)
    strip(yellow,Vector((-66,449,430)),-X*17,Z*5)

    # A two-tone water bottle clipped to the sloping down tube.
    axis = Vector((0,390,490)).normalized()
    cradle = X.cross(axis)
    bottle = Vector((0,565,480))
    parts.lathe(teal,bottle,[(0,0),(31,0),(36,7),(36,114),(31,123),(30,133),(35,143),(35,154),(26,161)],16,axis)
    parts.lathe(ivory,bottle,[(36.6,48),(36.6,98)],16,axis)
    parts.lathe(coral,bottle,[(26,160),(26,174),(11,176),(10,184),(0,185)],14,axis)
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
    back = Vector((0,420,870))
    parts.lathe(navy,back,[(7,6),(9,35),(22,39),(22,48),(0,48)],12,-Y)
    parts.bead(ruby,back-Y*49,(21,21,8),12,4,Y)


for item in objects.values():
    if item['id'].startswith('bicycle-'):
        apply(item,wheel)
    else:
        draw = {'workbenchLeg':leg, 'tire':tyre, 'toolbox':box, 'paintCan':tin,
                'shoe':shoe, 'screwdriver':driver, 'cableReel':reel}[item['kind']]
        apply(item,draw)
apply(objects['bicycle-rear-wheel'],frame)
parts.save()
