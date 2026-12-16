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
from pit_crew import mechanic
from signal_bot import signal_bot
from outdoor_mesh import Set, X, Y, Z, ring, angles, soft_rectangle
from bicycle_fittings import enamel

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
    parts.lathe(steel,p,[(r*1.35,-1),(r*1.35,1),(0,1)],6,n)
    parts.lathe(graphite,p,[(r,1),(r,5),(0,5)],6,n)


def leg(item):
    half = item['width']*mm/2
    for direction in (X,-X,Y,-Y):
        across = Z.cross(direction)
        # The foot hides the back of each washer and nut.
        pin = direction*(half+1)+Z*36
        parts.lathe(steel,pin,[(9.5,-1),(9.5,1),(0,1)],6,direction)
        parts.lathe(graphite,pin,[(7,.5),(7,5),(0,5)],6,direction)
        # Recessed height adjustment holes and a single chevron on each face.
        for h in (84,113,142):
            p = direction*(half+.5)+Z*h
            parts.tile(navy,ring(p,across*4.5,Z*4.5,8))
        for sign in sides:
            strip(yellow,direction*(half+.6)+Z*235+across*(sign*10),
                  across*10-Z*(sign*5),Z*3.5)


def tyre(item):
    mechanic(parts)
    radius = item['width']*mm/2
    # Carry the forty tread blocks over the shoulder, above the black wall.
    for i,a in enumerate(angles(40)):
        u = X*cos(a)+Y*sin(a)
        v = Z.cross(u)
        foot = u*(radius-1)
        sections = []
        # At 167 mm the slanted blocks of GarageArt have already
        # swept 13 mm around the wheel. Round them back onto the lip.
        for r,z,sweep in [(0,167,13),(4,174,13),(3,186,9),(-4,192,5),(-12,191,3)]:
            p = foot + u*r + v*(sweep if i%2 else -sweep) + Z*z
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


def paint_badge(r, h, liquid, drip):
    # The flat swatch in GarageArt overhangs the curved can by up to
    # 14 mm. Roll a metal escutcheon around it and return the lip into
    # the cylinder. Its stepped edge clears all four corners of the card.
    origin = Y*(r+1.25)+Z*(h*.53)
    def plate(inset, d):
        row = []
        for x,z in soft_rectangle(.62*r-inset,.255*h-inset,.125*r-inset,2):
            depth = d if d is not None else sqrt(r*r-x*x)-3-origin.y
            row.append(origin-X*x+Z*z+Y*depth)
        return row
    parts.loft(navy,[plate(0,None),plate(0,1.6)])
    parts.loft(brass,[plate(0,1.6),plate(1.6,3.3),plate(3,3.3)])
    parts.tile(ivory,plate(3,3.3))
    # Keep the barcode below the enamel paint drop.
    code = origin+Y*3.85-Z*(r*.37)
    for j in range(12):
        strip(navy,code+X*((j-5.5)*r*.049),-X*(.5 if j%3 else .96),Z*(r*.045))

    # Two different expressions facing the racing line. The front of
    # the droplet covers the existing colour sample in both engines.
    center = origin+Z*(.04*r)
    def at(x,z,d):
        return center-X*(r*x)+Z*(r*z)+Y*d
    side = [(.06,.32),(.17,.21),(.265,.09),(.30,-.02),(.28,-.13),
            (.22,-.21),(.12,-.265)]
    contour = [(0,.45)] + side + [(0,-.29)] + [(-x,z) for x,z in reversed(side)]
    def edge(s,d):
        return [at(x*s,z*s,d) for x,z in reversed(contour)]
    parts.loft(navy,[edge(1.08,3.6),edge(1.04,4.8)])
    parts.loft(liquid,[edge(1.04,4.8),edge(.91,6.7)])
    parts.tile(liquid,edge(.91,6.7))
    def dot(mat,x,z,a,b,d=7.1):
        parts.tile(mat,ring(at(x,z,d),-X*(r*a),Z*(r*b),8))
    for sign in sides:
        x = sign*.119
        if sign>0 and r<70:
            patch(ivory,at(x,.006,7.1),-X*r,Z*r,
                  [(-.061,-.009),(0,-.042),(.056,-.01),(.05,.019),(0,-.001),(-.05,.02)])
        else:
            dot(navy,x,0,.044,.061)
            dot(0xFFFFFF,x-.01,.021,.017,.021,7.5)
        dot(0xFF8191,x*1.38,-.082,.049,.023)
        patch(drip,at(sign*.43,.07,3.9),-X*r,Z*r,[(0,.105),(-.058,0),(0,-.105),(.058,0)])
    dot(0xFFFFFF,-.085,.19,.043,.049)
    dot(ivory,-.019,.269,.022,.029)
    patch(navy,at(0,-.078,7.2),-X*r,Z*r,
          [(-.073,.014),(-.059,-.04),(-.025,-.073),(.025,-.073),(.059,-.04),(.073,.014),(0,.001)])
    dot(0xFF8191,0,-.126,.033,.019,7.6)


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

    # The old wire arc crests 4 mm above the flat paint at the centre.
    # Crown the liquid below the rolled rim, covering the buried handle.
    liquid = (0xFF851E,.28,0) if r>70 else (0x1A64E9,.28,0)
    paint_badge(r,h,liquid,drip)
    parts.lathe(liquid,Vector(),[(r-2.8,h+1.2),(.39*r,h+5.4),(0,h+5.4)],24)
    def arc(a, width):
        return (X*cos(a)-Y*sin(a))*(r*.56+width)+Z*(h+5.1)
    for t in (0,.34,.68,1.02):
        parts.tile(drip,[arc(t,1.6),arc(t,-1.6),arc(t+.32,-1.6),arc(t+.32,1.6)])

    # One brush per tin. Its tip disappears into the paint. Keep the
    # handle clear of the carrying loop, which crosses the middle at y=0.
    sign = 1 if r>70 else -1
    tip = X*(sign*r*.22)+Y*(r*.45)+Z*(h-6)
    axis = (Z+X*(sign*.36)-Y*.087).normalized()
    across = Y.cross(axis).normalized()
    face = axis.cross(across)
    def brush_row(z, width, depth):
        return ring(tip+axis*z,across*width,face*depth,10)
    parts.loft(drip,[brush_row(0,21,10),brush_row(16,20,9),brush_row(20,19,8)])
    parts.loft(0xEAB063,[brush_row(19,19,8),brush_row(41,16,7)])
    parts.loft(steel,[brush_row(39,17,8),brush_row(62,16,8),brush_row(70,10,9)])
    for z in (44,58):
        parts.loft(brass,[brush_row(z,17.5,8.6),brush_row(z+3,17.5,8.6)])
    color = teal if sign==1 else ruby
    end = 140 if sign==1 else 121
    parts.lathe(color,tip,[(10,69),(8,89),(11,end-9),(8,end-2),(0,end)],10,axis)
    parts.lathe(ivory,tip,[(9.8,end-24),(10.5,end-19)],10,axis)
    # Flecks on the ferrule and the bristles help identify both colours.
    for j in (-1,1):
        parts.bead(drip,tip+axis*(23+j*5)+across*(j*9)+face*7,(4,3,9),6,3,axis)
        parts.bead(brass,tip+axis*52+across*(j*7)+face*7,(2,2,2),5,3)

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


def pampy_pin(center, lift, front):
    # Die-cut souvenir on the inside of the lid, facing the two tins.
    # Use the same coat, muzzle and ears as the passenger in pampy.py.
    amber, caramel, biscuit = 0xFF801B, 0xDF5309, 0xFFC16E
    ink, pink = 0x251329, 0xFF8191
    def at(x,z,d):
        return center-X*x+lift*z+front*d
    def disc(mat,x,z,a,b,d,n=12):
        parts.tile(mat,ring(at(x,z,d),-X*a,lift*b,n))
    # A little racing rosette with two chequered ribbons.
    for sign in sides:
        base = at(sign*51,4,.7)
        u = (-X*sign+lift*.19)*14
        v = lift*14
        corners = [(0,-1.65),(5.4,-1.65),(5.4,1.65),(0,1.65)][::sign]
        patch(navy,base,u,v,corners)
        for j in range(5):
            for i in range(3):
                if (i+j)%2==0:
                    strip(ivory,base+u*(.6+j)+v*(i-1)+front*.6,u*(sign*.5),v*.5)
    parts.lathe(brass,center,[(70,1),(70,3),(67,5),(0,5)],24,front)
    disc(navy,0,0,63,63,5.6,24)
    disc(teal,0,0,58,58,6,24)
    disc(amber,0,5,41,40,6.4,20)
    disc(biscuit,0,-21,26,21,6.9)
    disc(ink,0,-25,18,15,7.3)
    disc(pink,0,-35,10,12,7.7)
    strip(caramel,at(0,-32,8),-X*.85,lift*6)
    for side in sides:
        edge = [(29,32),(36,33),(47,25),(56,6),(55,-3),(48,-9),(38,-6),(31,16)]
        patch(caramel,at(0,0,7),-X*side,lift,edge[::-side])
        disc(caramel,side*17,10,8,11,7.5)
        disc(ink,side*17,10,6.5,9,8)
        disc(0xFFFFFF,side*17-2,13,2.5,3,8.6,8)
        disc(biscuit,side*10,-13,15,12,8.7)
        for x,z in [(13,-12),(18,-15),(13,-18)]:
            disc(caramel,side*x,z,1.5,1.5,9.2,6)
    disc(ink,0,-6,11,8,9.7)
    disc(0xFFFFFF,-3,-3,3,1.6,10.3,8)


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
    pampy_pin(hinge+lift*(d*.574)-normal*11, lift, -normal)
    handle = hinge+normal*58+lift*(d/2)
    # Bridge the air gap between the case skin and the grip posts.
    for sign in sides:
        parts.lathe(steel,handle+X*(80*sign),[(16,-48),(16,-43),(10,-39),(10,-30),(0,-30)],8,normal)
    for x in (-70,-62,62,70):
        parts.lathe(graphite,handle+X*x,[(8,-2),(11,-1),(11,1),(8,2)],10,X)
    for i in range(4):
        socket = Vector((-130+34*i,55,198.8))
        # Stepped chrome collars around the four hexagonal sockets.
        radius = 11+i
        parts.lathe(steel,socket,[(radius+.9,-6),(radius+.9,-1),(radius,1),(0,1)],10)
        parts.lathe(navy,socket,[(8+i,1.4),(0,1.4)],6)
    # The yellow handle on the liner has a short magnetic bit and a rubber cap.
    stem = Vector((35,30,177))
    axis = Vector((145,10,0)).normalized()
    parts.lathe(steel,stem,[(0,-31),(4,-31),(5,-10),(11,-8),(11,1)],8,axis)
    parts.lathe(navy,stem,[(11,-5),(15.5,-3),(15.5,7),(13,9)],10,axis)
    parts.lathe(navy,stem,[(13,117),(15.5,119),(15.5,123),(13,125)],10,axis)
    parts.lathe(navy,stem,[(13,133),(15.5,135),(15.5,145),(11,149),(0,149)],10,axis)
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
        for j in range(5):
            x = cx+5.5-j*11/4
            y = width*.23*(j-2)/2
            top = 58+40*sqrt(1-((x+2)/(.47*length))**2-(y/(.465*width))**2)
            z = max(top+1.5,96-3*i) + 2.8*sin(pi*j/4)
            p = Vector((x,y,z))
            row.append(p)
            reverse.append(Vector((2*cx-x,y,max(top+.8,95-3*i))))
            if j in (0,4):
                parts.lathe(brass,p,[(6,-7),(6,-1),(5,.5),(2,.5)],6)
        parts.cord(ivory,row,2.4,4)
        parts.cord(ivory,reverse,2.3,4)
    # Rolled heel padding, contrasting lining, loops and two lace ends.
    heel = -X*(length*.25)+Z*110
    rim = ring(heel,X*(length*.175),Y*(width*.32),20)
    # Taper the heel above its footprint to meet a raised padded collar.
    quarters = [ring(Vector((x,0,z)),X*a,Y*b,20) for x,z,a,b in
                [(-63,31,69,42),(-65,39,69,46),(-64,58,72,49),(-65,78,67,48),
                 (-68,99,57,43),(-70,108,52,39)]]
    parts.canopy(leather,quarters+[rim])
    parts.cord(leather,rim,5,6,closed=True)
    parts.cord(0xE79761,ring(heel+Z*3,X*(length*.16),Y*(width*.30),20),2.5,4,closed=True)
    parts.loft(0x302E2C,[rim,ring(heel-Z*12,X*38,Y*28,20),[heel-Z*12]])
    knot = Vector((-5,0,104))
    parts.bead(ivory,knot,(6,6,5),8,4)
    outer = 1 if item['id']=='dad-left-shoe' else -1
    for sign in sides:
        loop = [(0,0,1),(-4,12,8),(-7,26,10),(-6,35,7),(1,36,3),(6,28,1),(5,14,-1),(0,0,-1)]
        reach = 1.08 if sign == outer else .90
        curve = [knot+Vector((x,y*sign*reach,z)) for x,y,z in loop]
        assert min(p.x for p in curve)-2.3 > max(p.x for p in rim)+5
        parts.cord(ivory,[a.lerp(b,t) for a,b in zip(curve,curve[1:]) for t in (.20,.8)],2.3,5)
        tip = [knot+Vector((x,y*sign,z)) for x,y,z in
               [(2,1,-1),(4,14,-3),(0,34,-9),(-7,45,-17),(-14,51,-29),(-20,55,-39)]]
        parts.cord(ivory,tip,2.1,5)
        parts.cord(brass,tip[-2:],2.5,5)
    # Print the foxing stripe on the straight part of the welt, using
    # its exact facets. The earlier round cord was half inside the sole.
    parts.loft(ruby,[contour(h,.502,.504) for h in (15.2,18.8)])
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
    signal_bot(parts)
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
    # The side with no outlets faces the approaching drivers. The three
    # enamel flashes echo the wings on the toolbox across the track.
    face = drum-X*89.7
    parts.lathe(navy,drum,[(43,89.1),(15,89.1)],24,-X)
    for a in angles(3):
        ray = Z*cos(a)+Y*sin(a)
        across = X.cross(ray)
        for i in range(3):
            p = face+ray*(76-i*10)
            strip(ivory if i else yellow,p,across*(28-i*6),ray*3.3+across*4)
        parts.tile(steel,ring(face+ray*34,across*4,ray*4,6))
    # The drum is solid out to 84 mm. Embed the edges of the winding
    # and model just the two visible flanks of its helical ridge.
    turns, segments = 12, 16
    last = None
    for i in range(turns*segments+1):
        a = i/segments*tau
        radial = Z*cos(a)+Y*sin(a)
        center = drum+X*(i/(turns*segments)-.5)*140
        row = [center+radial*r+X*x for x,r in ((-5.8,82),(0,92.8),(5.8,82))]
        if last:
            for j in (0,1):
                parts.tile(navy,[last[j],last[j+1],row[j+1],row[j]])
        last = row
    p = drum+X*89+Y*43+Z*54
    parts.lathe(graphite,p,[(14,0),(12,6),(7,7),(7,22),(0,24)],12,X)
    parts.lathe(yellow,p,[(7,14),(9,16),(9,23),(5,25),(0,25)],10,X)


for item in objects.values():
    if item['id'].startswith('bicycle-'):
        continue
    draw = {'workbenchLeg':leg, 'tire':tyre, 'toolbox':box, 'paintCan':tin,
            'shoe':shoe, 'screwdriver':driver, 'cableReel':reel}[item['kind']]
    apply(item,draw)
apply(objects['bicycle-rear-wheel'],lambda _: enamel(parts, coral, ruby))
parts.save()
