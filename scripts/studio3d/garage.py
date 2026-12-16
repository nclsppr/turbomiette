"""Workshop accessories in millimetres. Origin on top of GarageLayout.benchCenter.

The bench is already rotated into the room. Positive X here runs toward the
bicycle, positive Y toward the pegboard. Leave the vice, drawing and pencil
on the front edge clear and all driving surfaces untouched.
"""
from math import cos, sin, tau, pi
from pathlib import Path
import json
import sys
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, ring, soft_rectangle

bench = Set('garage')
ruby, cherry = (0xB3172B, .31, 0), (0xEE3A2D, .32, 0)
gilt, chrome = (0xF5C367, .25, .6), (0xA6B9CB, .2, .8)
warm, amber = (0xFFEDBE, .37, 0), (0xFFB32D, .36, 0)
teal, pine = (0x079D98, .28, 0), (0x075055, .39, 0)
rubber, navy, leather = 0x1B2737, 0x102034, 0x713226


def block(mat, center, size, u=X, v=Y, radius=4, bevel=1.5, steps=3, paint=(), embedded=False):
    """Rounded case in a right-handed local frame, with a fillet on each face."""
    a, b, d = (s / 2 for s in size)
    n = u.cross(v)
    assert 0 < bevel < min(d, radius) <= min(a,b)

    def edge(z, inset):
        return [center + u*x + v*y + n*z
                for x,y in soft_rectangle(a-inset, b-inset, radius-inset, steps)]
    # Omit the hidden back of a plate sunk into a solid support.
    back = [] if embedded else [[center-n*d], edge(-d,bevel)]
    bench.loft(mat, back + [edge(-d if embedded else -d+bevel,0), edge(d-bevel,0),
                            edge(d,bevel), [center+n*d]], paint=paint)


def radio_cat(anchor, right, front):
    """Clip-on tabby wearing a pair of studio headphones, in the radio frame."""
    ginger, cinnamon, rose = (0xFF9C38,.46,0), (0xBB4820,.47,0), (0xF97776,.36,0)
    ink = (0x20162C,.19,0)

    # Sit slightly left of centre, away from the shade of the desk lamp.
    def at(x,z,d):
        return anchor(x-32,z,d)

    def oval(mat,x,z,d,rx,rz,rd,steps=10,rows=4):
        bench.bead(mat,at(x,z,d),(rx,rz,rd),steps,rows,front)

    # Pear-shaped head. Keep the widest section below the ears.
    profile = [(267,19,16),(274,40,29),(289,53,40),(307,56,44),
               (328,52,41),(344,41,34),(355,25,22)]
    bench.loft(ginger, [[at(0,265,5)]] + [
        ring(at(0,z,5),right*w,-front*d,16) for z,w,d in profile] + [[at(0,360,5)]])
    band = [at(60*cos(t*pi/14),313+60*sin(t*pi/14),-9) for t in range(15)]
    bench.cord(navy,band,(9,5),6,front)
    for s in (-1,1):
        ear = [(30,330,22,16),(37,352,15,10),(44,373,5,5)]
        bench.loft(ginger, [ring(at(s*x,z,11),right*w,-front*d,8)
                           for x,z,w,d in ear] + [[at(s*46,378,11)]])
        oval(rose,s*37,351,19,8,14,5,8)
        # A velvet cushion, enamel shell and brass pin on each ear.
        base = at(s*45,310,0)
        axis = s*right*.94+front*.34
        bench.lathe(navy,base,[(14,-3),(23,5),(24,12),(19,17),(0,17)],12,axis)
        bench.lathe(teal,base,[(21,13),(22,19),(19,24),(13,26),(0,26)],12,axis)
        bench.lathe(gilt,base,[(13,25),(13,27),(10,29),(0,29)],12,axis)
        side = Z.cross(axis).normalized()
        bench.tile(pine,[base+axis.normalized()*29.5+side*x+Z*z for x,z in
                         [(-1,7),(-5,-1),(-1,-1),(-3,-7),(5,2),(1,2),(4,7)]])
        oval(ink,s*22,312,43,8.3,10.5,5.5,12,6)
        oval(warm,s*22-2,316,48,2.6,2.8,1.8,8,4)
        oval(rose,s*33,298,39,6,3,2.5,8,3)
        oval(warm,s*22+2,309,48,1.15,1.15,1.1,6,3)
        oval(warm,s*8,293,46,13,10,5)
        bench.cord(ink,[at(s*x,z,51) for x,z in [(0,297),(2,292),(6,291),(10,294)]],1.25,5,front)
        oval(warm,s*27,268,17,13,11,14)
        for x in (23,31):
            bench.cord(cinnamon,[at(s*x,262,28),at(s*x,268,30)],.85,4,front)

    oval(rose,0,300,51,5.5,3.8,3,8)
    for x in (-13,0,13):
        # Taper the stripes and follow the rounded brow, including the crown.
        stripe = [(331,43,1),(338,40,3.6),(345,36,4.6),(351,29,4.4),
                  (354,21,3.5),(354,13,1)] if x else [
                  (326,45,1),(334,43,3.6),(345,38,4.6),(353,29,4.4),
                  (356,21,3.5),(357,13,1)]
        bench.loft(cinnamon, [ring(at(x,z,d),right*r,-front*r,6) for z,d,r in stripe])


def radio():
    # The enamel case is turned toward the centre of the bench.
    a = -.11
    right, front = X*cos(a) + Y*sin(a), X*sin(a) - Y*cos(a)

    def at(x, z, depth=0):
        return Vector((450,170,z)) + right*x + front*depth

    def panel(mat,x,z,depth,w,h,d,r,bev=1.5,steps=3,paint=(),embedded=False):
        block(mat, at(x,z,depth), (w,h,d), right,Z,r,bev,steps,paint,embedded)

    def dial(mat,x,z,depth,profile,sides=16):
        bench.lathe(mat, at(x,z,depth), profile, sides, front)

    for x in (-117,117):
        for depth in (-33,33):
            bench.lathe(rubber, at(x,0,depth), [(0,0),(12,0),(14,13),(0,13)], 10)
    panel(ruby,0,110,-6,350,202,106,38,19,6)
    panel(cherry,0,110,24,352,204,69,39,14,6,paint=[(1,4,1)])
    panel(gilt,0,110,57,330,183,12,32,5,5,embedded=True)
    panel(warm,0,110,62,320,174,10,27,4,5,embedded=True)

    # Recessed fabric behind thirteen ivory louvers. Shorter outer slats
    # leave room for the radiused moulding in the four corners.
    panel(navy,-53,110,67,191,149,5,21,2,4,embedded=True)
    for i in range(-6,7):
        width = 196 - max(0, abs(i)-4)**2 * 3.8
        panel(warm,-53,110+i*11,71,width,7,7,3,1.9,1,embedded=True)
    dial(gilt,-88,110,72,[(0,0),(27,0),(27,3),(25,5),(0,5)])
    dial(teal,-88,110,77,[(0,0),(22,0),(22,1),(20,2),(0,2)])
    # Lightning badge with a pointed end, wound toward the listener.
    outline=[(-2,16),(-12,-2),(-2,-2),(-7,-16),(12,5),(2,5),(9,16)]
    bench.tile(warm,[at(-88+x,110+z,80) for x,z in outline])

    panel(ruby,99,110,67,95,148,5,18,2,4,embedded=True)
    panel(navy,99,150,70,83,39,6,7,2,2,embedded=True)
    for i in range(17):
        height = 15 if i % 4 == 0 else 8
        x = 65+i*4.25
        bench.tile(warm,[at(x+dx,161+dz,73.6) for dx,dz in
                         [(-.6,-height),(.6,-height),(.6,0),(-.6,0)]])
    panel(amber,107,149,75,3,28,3,1.4,.65,1)
    panel(gilt,99,137,74,71,2,1.6,.9,.55,1)
    for x in (78,120):
        dial(gilt,x,104,69,[(0,0),(19,0),(19,5),(17,7),(0,7)])
        dial(navy,x,104,75,[(0,0),(14,0),(16,4),(16,14),(14,16),(0,16)])
        dial(warm,x,104,90,[(0,0),(12,0),(12,2),(10,4),(0,4)])
        bench.cord(ruby, [at(x,104,94.3),at(x+(4 if x==78 else -4),112,94.3)],1.2,5,front)
    panel(rubber,99,62,69,80,23,5,7,2,1,embedded=True)
    for i in range(5):
        panel(amber if i == 1 else warm,69+15*i,62,75,12,15,12 if i != 1 else 6,3,2,1)

    # Hinged leather carrying strap, bright brass fittings and telescopic aerial.
    for side in (-1,1):
        block(gilt,at(107*side,213,3),(39,40,9),right,-front,8,2)
    strap=[]
    for x,z in [(-107,213),(-107,248),(-104,256),(-96,260),(-88,261),
                (88,261),(96,260),(104,256),(107,248),(107,213)]:
        strap.append(at(x,z,3))
    bench.cord(leather,strap,(13,6),10,front,paint=[(1,len(strap),1)])
    for side in (-1,1):
        dial(gilt,side*107,231,15,[(0,0),(5,0),(5,2),(0,3)],10)
    radio_cat(at,right,front)
    socket = at(-112,210,-28)
    bench.bead(gilt,socket,(11,11,13),12,5)
    axis = (-.74*right+.69*Z).normalized()
    bench.lathe(chrome,socket,[(4,8),(4,127),(3,127),(3,234)],10,axis)
    bench.bead(ruby,socket+axis*235,(5,5,5),10,4)


def lamp():
    # Weighted, spun enamel foot above a flat rubber pad.
    base = Vector((844,116,0))
    bench.lathe(rubber,base,[(0,0),(88,0),(91,3),(91,8),(0,8)],32)
    bench.lathe(teal,base,[(88,6),(95,10),(95,17),(90,22),(55,32),(26,35),(0,35)],32)
    bench.lathe(gilt,base,[(94,12),(96,12),(96,15),(94,15)],32)
    bench.lathe(pine,base,[(25,34),(25,40),(19,44),(15,71),(0,71)],18)
    bench.lathe(chrome,base,[(19,48),(19,55),(0,55)],18)
    switch = base + Vector((14,-57,29))
    bench.lathe(pine,switch,[(12,-5),(12,4),(0,4)],14)
    bench.lathe(cherry,switch,[(9,3),(9,9),(7,12),(0,12)],14)

    # The arms share a hinge axis. Their doubled ribs and return springs
    # retract into the gap above the base instead of crossing the radio.
    horizontal = (.74*X+.67*Y).normalized()
    hinge = horizontal.cross(Z)
    foot = base+Z*81
    elbow = foot+horizontal*131+Z*228
    head = elbow-horizontal*389+Z*175
    for p,q in [(foot,elbow),(elbow,head)]:
        axis = (q-p).normalized()
        across = hinge.cross(axis)
        length = (q-p).length
        for sign in (-1,1):
            block(teal,(p+q)*.5+across*(16*sign),(length,15,13),axis,across,6,2.4,2)
        # Exposed, swept-steel coils anchored to two studs.
        start = p + axis*18 + hinge*18
        end = p.lerp(q,.69) + hinge*18
        for pin in (start,end):
            bench.lathe(gilt,pin,[(4,-15),(4,4),(0,4)],8,hinge)
        spring = [start]
        for j in range(67):
            a = tau*j/6
            spring.append(start.lerp(end,(j+2)/70) + (across*cos(a)+hinge*sin(a))*6)
        spring.append(end)
        bench.cord(chrome,spring,1.35,4,hinge)
    for p in (foot,elbow,head):
        bench.lathe(pine,p,[(0,-14),(22,-14),(25,-11),(25,11),(22,14),(0,14)],18,hinge)
        for side in (-1,1):
            bench.lathe(gilt,p,[(18,13),(18,16),(15,18),(0,18)],16,hinge*side)
            bench.lathe(chrome,p,[(8,17),(8,21),(0,21)],6,hinge*side)

    # Rolled edge, contrasting painted liner and a frosted bulb.
    axis = Vector((-.72,-.06,-.69)).normalized()
    bench.lathe(chrome,head,[(9,20),(9,48)],12,axis)
    bench.lathe(pine,head,[(0,42),(32,42),(37,48),(37,80),(0,84)],20,axis)
    bench.lathe(gilt,head,[(37,52),(39,53),(39,58),(37,59)],20,axis)
    bench.lathe(teal,head,[(35,69),(43,71),(47,76),(52,93),(60,110),(75,132),
                           (97,151),(101,154),(101,157),(97,160)],32,axis,paint=[(2,7,4)])
    bench.lathe(warm,head,[(97,160),(94,154),(72,134),(55,110),(45,86),(0,86)],32,axis)
    bench.lathe(gilt,head,[(98,151),(102,153),(102,157),(99,160),(96,160)],32,axis)
    bench.lathe(chrome,head,[(23,84),(23,106),(0,106)],16,axis)
    bench.lathe((0xFFF9E6,.4,0),head,[(17,105),(22,117),(34,139),(36,151),
                                     (32,167),(18,181),(0,185)],20,axis)
    # A loose lead following the bend with clearances for the pivots.
    lead = [foot-hinge*9, foot+horizontal*37, elbow+horizontal*55,
            elbow+horizontal*48+Z*54, elbow+horizontal*7+Z*65,
            head+Z*35, head-horizontal*36+Z*29, head+axis*43]
    bench.cord(rubber,rounded(lead),3.7,6,hinge)


def rounded(points):
    for _ in range(2):
        points = [points[0]] + [a.lerp(b,t) for a,b in zip(points,points[1:])
                                for t in (.25,.75)] + [points[-1]]
    return points


def tools():
    # A reusable tin on the clear rear strip between the cartons and the radio.
    center = Vector((44,172,0))
    bench.lathe(pine,center,[(0,0),(50,0),(53,4),(53,92),(48,92),(48,6),(0,6)],22)
    bench.lathe((0x0BA5A0,.28,0),center,[(53,4),(54,8),(54,85),(53,90)],22,paint=[(1,2,2)])
    for z in (14,69,76):
        bench.lathe(warm,center,[(54.5,z),(54.5,z+3)],22)
    bench.lathe(gilt,center,[(53,88),(55,91),(54,95),(49,95),(48,93),(48,89)],22)
    for i, col in enumerate((amber, cherry, warm, ruby)):
        angle = pi*i/2+.24
        out = X*cos(angle)+Y*sin(angle)
        start = center+out*6+Z*6
        axis = (Z+out*.295).normalized()
        length = (119,157,127,99)[i]
        bench.lathe(chrome,start,[(4,0),(4,length)],9,axis)
        handle = start+axis*length
        bench.lathe(rubber,handle,[(4,0),(15,0),(16,6),(10,22),(10,52)],12,axis)
        bench.lathe(col,handle,[(10,13),(15,24),(16,69),(13,78),(0,79)],10,axis)
        bench.lathe(navy,handle,[(16.5,53),(16.5,68)],10,axis)
        bench.lathe(warm,handle,[(7,78),(7,80),(0,80)],8,axis)


def gauge():
    # The bicycle tyre gauge has a ribbed rubber shroud, a swept needle
    # and a hose curling back toward its brass chuck.
    p = Vector((-162,93,0))
    bench.lathe(rubber,p,[(0,0),(56,0),(64,5),(65,33),(61,41),(0,41)],30)
    for i in range(20):
        a = i*tau/20
        out = X*cos(a)+Y*sin(a)
        bench.bead(navy,p+out*63+Z*21,(5,5,16),6,3)
    bench.lathe(chrome,p,[(54,36),(59,42),(57,46),(51,46),(50,43),(0,43)],32)
    bench.lathe(warm,p,[(50,43),(50,44),(0,44)],32)
    for i in range(41):
        a = 1.25*pi-i*1.5*pi/40
        out = X*cos(a)+Y*sin(a)
        color = ruby if i>30 else navy
        central = 31 if i%5==0 else 37
        side = Z.cross(out)*(1.55 if i%5==0 else .7)
        bench.tile(color,[p+out*r+side*s+Z*44.5 for r,s in
                          [(central,-1),(44,-1),(44,1),(central,1)]])
    bench.tile(cherry,[p+X*x+Y*y+Z*45 for x,y in [(-7,-12),(26,29),(-13,-6)]])
    bench.lathe(gilt,p,[(6,44),(6,47),(0,48)],12)
    bench.lathe(gilt,p+Z*19,[(10,63),(10,87),(6,88)],8,-Y)
    pipe = [p-Y*86+Z*19,Vector((-162,-104,6)),Vector((-3,-119,6)),
            Vector((46,-101,6)),Vector((57,-34,6)),Vector((23,17,6))]
    bench.cord(rubber,rounded(pipe),6,6)
    tip = pipe[-1]+Z*3
    axis = (pipe[-1]-pipe[-2]).normalized()
    bench.lathe(gilt,tip,[(7,-12),(7,-6),(9,-5),(9,18),(7,23),(0,23)],10,axis)


def pit_board():
    """Enamel route board. Coordinates follow the overhead view, not the old pegboard axes."""
    plan = json.loads(Path(__file__).with_name("garage-plan.json").read_text())
    ink, grid, chalk = 0x123355, 0x245178, 0xFFF9E6
    width, height = plan["size"]
    scale = .095
    center = Vector((-869, 561, 519))
    assert width*scale < 310 and height*scale < 366
    block(leather,center+Y*13, (356,426,30),X,Z,17,5,4)
    block(gilt,center+Y*2,(349,419,9),X,Z,16,3,4)
    block(ink,center-Y*2,(335,405,8),X,Z,14,3,4)

    def at(x,y,depth=8):
        return center + (x-width/2)*scale*X + (y-height/2)*scale*Z - Y*depth

    # Fine engraved grid. All route coordinates and transverse gate widths
    # are taken from the same catalogue as the race, including the finish.
    for direction, length, spread in ((X,160,5),(Z,193,4)):
        side = direction.cross(Y)
        for j in range(-spread,spread+1):
            p = center-Y*6.55+side*(j*34)
            bench.tile(grid,[p+direction*(a*length)+side*(b*.6) for a,b in
                             ((-1,-1),(1,-1),(1,1),(-1,1))])
    route = [at(x,y) for x,y in plan['route']]
    bench.cord(chalk,route,3.4,6,-Y,closed=True)
    colors = (0xFFF035,0x00DCEC,0xFF329B)
    figures = [[(-4,4),(1,8),(1,-8)], [(-5,5),(-2,8),(4,8),(6,4),(4,1),(-6,-8),(6,-8)],
               [(-6,8),(5,8),(0,1),(5,0),(6,-4),(3,-8),(-6,-8)]]
    assert len(plan['gates'])==4
    for i, (x,y,dx,dy,w) in enumerate(plan['gates']):
        p = at(x,y,14)
        forward = X*dx+Z*dy
        transverse = forward.cross(Y)
        length = w*scale
        assert abs(forward.length-1) < .00001
        if i == 3:
            step = length/6
            block(amber,p,(length+7,step*3+7,5),transverse,-forward,3,1,2)
            for row in range(3):
                for col in range(6):
                    q = p + transverse*((col-2.5)*step) - forward*((row-1)*step) - Y*3
                    bench.tile(navy if (row+col)%2 else chalk,
                               [q + (transverse*a-forward*b)*(step/2)
                                for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))])
            continue
        block(colors[i],p,(length,8,6),transverse,-forward,3,1.4,2)
        bench.lathe(navy,p,[(0,2),(17,2),(17,7),(16,9),(0,9)],20,-Y)
        bench.lathe(colors[i],p,[(14.5,8),(14.5,10),(13,11),(0,11)],20,-Y)
        bench.cord(navy,[p+X*u+Z*v-Y*11 for u,v in figures[i]],2.2,7,-Y)
    for x in (-153,153):
        for z in (-187,187):
            p = center+X*x+Z*z-Y*6
            bench.lathe(gilt,p,[(7,0),(7,3),(5,5),(0,5)],10,-Y)
            bench.cord(leather,[p+Z*i+X*i-Y*5 for i in (-2.8,2.8)],1,5,Y)
    # Chalk and a felt eraser rest on the raised front lip.
    block(leather,center-Z*218-Y*7,(354,14,66),radius=6,bevel=2)
    block(gilt,center-Z*210-Y*34,(351,21,9),radius=4,bevel=2)
    for x,mat in ((-121,chalk),(-58,colors[1]),(14,colors[2])):
        bench.lathe(mat,center+X*x-Y*14-Z*205,[(0,-26),(5,-26),(6,-24),(6,25),(0,25)],10,X)
    block(navy,center+X*104-Y*13-Z*204,(73,32,14),radius=5,bevel=2)
    block(teal,center+X*104-Y*13-Z*191,(77,34,15),radius=5,bevel=2)


def pegboard():
    """Fit grips over the original GarageArt.swift tools and mount them to the wall."""
    steel, blue = (0x536884,.36,.47), 0x234692
    # Raised tool rail, three individual pegs through the ring spanners.
    block(navy,Vector((660,578,600)),(422,54,20),X,Z,10,4)
    block(teal,Vector((660,568,600)),(410,41,9),X,Z,9,3)
    for i, (length, color) in enumerate(((170,cherry),(210,amber),(260,teal))):
        x = 810-150*i
        hook = Vector((x,569,605))
        bench.lathe(chrome,hook,[(10,0),(10,9),(6,11),(6,31),(0,31)],12,-Y)
        bench.lathe(gilt,hook,[(8,28),(9,31),(8,34),(0,34)],12,-Y)
        # Keep the original open ends and add a shallow stamped face.
        mid = Vector((x,556,580-length/2))
        block(chrome,mid,(30,length-21,23),X,Z,12,4)
        block(steel,mid-Y*12,(21,length-42,4),X,Z,9,1.5,1,embedded=True)
        block(color,mid-Y*14,(13,length-54,3),X,Z,6,1,2,embedded=True)
        for dz,r in ((600,22),(570-length,17)):
            bench.lathe(chrome,Vector((x,556,dz)),[(r-6,4),(r,4),(r+2,6),(r,9),(r-6,9)],
                        16,-Y)
        for z in (-9,0,9):
            bench.cord(warm,[mid-Y*16+Z*z+X*v for v in (-5,5)],1.8,5,-Y)

    # Flared handle, brass collar and the steel cheeks of the existing hammer.
    h = Vector((60,555,280))
    bench.lathe(blue,h,[(0,-5),(19,-5),(23,0),(23,11),(18,28),(18,114),(21,124),(21,136),(0,138)],16,paint=[(4,5,2)])
    for z in (8,33,46,59,72,85,98,128):
        bench.lathe(gilt if z in (8,128) else navy,h,[(18,z-3),(22,z),(22,z+3),(18,z+5)],9)
    bench.lathe(gilt,h,[(16,255),(22,263),(23,281),(20,288)],16)
    for side in (-1,1):
        bench.lathe(steel,h+Z*310,[(18,44),(26,57),(26,68),(23,73),(0,73)],18,X*side)
        x=60+side*38
        bench.cord(chrome,[(x,585,561),(x,527,561),(x,521,564),(x,521,579)],5,8,X)
    block(chrome,h+Z*310,(66,53,52),X,Z,8,3)
    bench.lathe(steel,h+Z*310,[(10,26),(10,29),(7,32),(0,32)],12,-Y)

    # Insulated pliers with a visible joint and metal jaws.
    joint = Vector((-280,555,450))
    for side in (-1,1):
        grip = Vector((side*35,0,-140)).normalized()
        bench.lathe(ruby,joint,[(14,31),(19,34),(18,46),(16,61),(16,118),
                               (20,135),(18,146),(13,151),(0,151)],14,grip,paint=[(2,5,2)])
        for z in (39,128):
            bench.lathe(amber,joint,[(15,z-4),(19,z-1),(19,z+4),(16,z+6)],10,grip)
        jaw = Vector((side*25,0,80)).normalized()
        block(steel,joint+jaw*49,(23,81,25),Y.cross(jaw),jaw,8,3)
        x=-280+side*31
        bench.cord(chrome,[(x,585,449),(x,535,449),(x,529,455),(x,529,467)],4,7,X)
    bench.lathe(chrome,joint,[(0,-14),(21,-14),(24,0),(22,17),(18,20),(0,20)],18,-Y)
    bench.lathe(gilt,joint,[(12,19),(12,22),(10,23),(0,23)],12,-Y)
    bench.cord(steel,[joint+X*i+Z*i-Y*23 for i in (-6,6)],2,6,Y)

    # Tactile thumb lock, retracting tape and a small enamel dial.
    case = Vector((-620,548,440))
    block(navy,case,(86,80,44),X,Z,18,6)
    block(amber,case-Y*13,(84,78,28),X,Z,18,6)
    block(cherry,case+Z*41,(30,21,12),radius=5,bevel=2)
    bench.lathe(navy,case,[(0,25),(26,25),(26,29),(23,32),(0,32)],22,-Y)
    bench.lathe(warm,case,[(18,31),(18,33),(0,33)],22,-Y)
    # Match the lightning badge on the shoes and toolbox.
    bench.tile(ruby,[case+X*x+Z*z-Y*34 for x,z in
                     ((-2,14),(-10,-2),(-1,-2),(-5,-14),(11,4),(3,4),(8,14))])
    block(warm,case+X*84-Z*27,(101,20,4),X,Z,2,.8,1)
    for i in range(11):
        p = case+X*(46+8*i)-Z*36-Y*2.5
        bench.cord(navy,[p,p+Z*(11 if i%5==0 else 5)],1,5,-Y)
    block(chrome,case+X*136-Z*27,(6,22,16),X,Z,2,.8,1)
    bench.cord(chrome,[case+Y*37+Z*9,case+Y*23+Z*9,case+Y*23-Z*36,case-Z*36],4,7,X)

pit_board()
pegboard()
# Every addition belongs on the original 2120 × 680 mm board above the bench.
for vertices, _ in bench.batches():
    assert all(-1090 <= p.x <= 1030 and 495 <= p.y <= 590 and 180 <= p.z <= 860
               for p in vertices)
radio()
lamp()
tools()
gauge()
triangles = sum(len(face)-2 for _, faces in bench.batches() for face in faces)
assert triangles <= 24_000, triangles
bench.save()
