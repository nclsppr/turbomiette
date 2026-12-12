"""Workshop accessories in millimetres. Origin on top of GarageLayout.benchCenter.

The bench is already rotated into the room. Positive X here runs toward the
bicycle, positive Y toward the pegboard. Leave the vice, drawing and pencil
on the front edge clear and all driving surfaces untouched.
"""
from math import cos, sin, tau, pi
from pathlib import Path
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


def block(mat, center, size, u=X, v=Y, radius=4, bevel=1.5, steps=3):
    """Rounded case in a right-handed local frame, with a fillet on each face."""
    a, b, d = (s / 2 for s in size)
    n = u.cross(v)
    assert 0 < bevel < min(d, radius) <= min(a,b)

    def edge(z, inset):
        return [center + u*x + v*y + n*z
                for x,y in soft_rectangle(a-inset, b-inset, radius-inset, steps)]
    bench.loft(mat, [[center-n*d], edge(-d,bevel), edge(-d+bevel,0),
                     edge(d-bevel,0), edge(d,bevel), [center+n*d]])


def radio():
    # The enamel case is turned toward the centre of the bench.
    a = -.11
    right, front = X*cos(a) + Y*sin(a), X*sin(a) - Y*cos(a)

    def at(x, z, depth=0):
        return Vector((450,170,z)) + right*x + front*depth

    def panel(mat,x,z,depth,w,h,d,r,bev=1.5,steps=3):
        block(mat, at(x,z,depth), (w,h,d), right,Z,r,bev,steps)

    def dial(mat,x,z,depth,profile,sides=20):
        bench.lathe(mat, at(x,z,depth), profile, sides, front)

    for x in (-117,117):
        for depth in (-33,33):
            bench.lathe(rubber, at(x,0,depth), [(0,0),(12,0),(14,13),(0,13)], 10)
    panel(ruby,0,110,-6,350,202,106,38,19,6)
    panel(cherry,0,110,24,352,204,69,39,14,6)
    panel(gilt,0,110,57,330,183,12,32,5,5)
    panel(warm,0,110,62,320,174,10,27,4,5)

    # Recessed fabric behind thirteen ivory louvers. Shorter outer slats
    # leave room for the radiused moulding in the four corners.
    panel(navy,-53,110,67,191,149,5,21,2,4)
    for i in range(-6,7):
        width = 196 - max(0, abs(i)-4)**2 * 3.8
        panel(warm,-53,110+i*11,71,width,7,6,3,1.9,1)
    dial(gilt,-88,110,72,[(0,0),(27,0),(27,3),(25,5),(0,5)])
    dial(teal,-88,110,77,[(0,0),(22,0),(22,1),(20,2),(0,2)])
    # Lightning badge with a pointed end, wound toward the listener.
    outline=[(-2,16),(-12,-2),(-2,-2),(-7,-16),(12,5),(2,5),(9,16)]
    bench.tile(warm,[at(-88+x,110+z,80) for x,z in outline])

    panel(ruby,99,110,67,95,148,5,18,2,4)
    panel(navy,99,150,70,83,39,6,7,2,2)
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
    panel(rubber,99,62,69,80,23,5,7,2,1)
    for i in range(5):
        panel(amber if i == 1 else warm,69+15*i,62,75,12,15,12 if i != 1 else 6,3,2,1)

    # Hinged leather carrying strap, bright brass fittings and telescopic aerial.
    for side in (-1,1):
        block(gilt,at(107*side,213,3),(39,40,9),right,-front,8,2)
    strap=[]
    for x,z in [(-107,213),(-107,248),(-104,256),(-96,260),(-88,261),
                (88,261),(96,260),(104,256),(107,248),(107,213)]:
        strap.append(at(x,z,3))
    bench.cord(leather,strap,(13,6),10,front)
    for side in (-1,1):
        dial(gilt,side*107,231,15,[(0,0),(5,0),(5,2),(0,3)],10)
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
        for j in range(89):
            a = tau*j/8
            spring.append(start.lerp(end,(j+3)/94) + (across*cos(a)+hinge*sin(a))*6)
        spring.append(end)
        bench.cord(chrome,spring,1.35,5,hinge)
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
                           (97,151),(101,154),(101,157),(97,160)],32,axis)
    bench.lathe(warm,head,[(97,160),(94,154),(72,134),(55,110),(45,86),(0,86)],32,axis)
    bench.lathe(gilt,head,[(98,151),(102,153),(102,157),(99,160),(96,160)],32,axis)
    bench.lathe(chrome,head,[(23,84),(23,106),(0,106)],16,axis)
    bench.lathe((0xFFF9E6,.4,0),head,[(17,105),(22,117),(34,139),(36,151),
                                     (32,167),(18,181),(0,185)],20,axis)
    # A loose lead following the bend with clearances for the pivots.
    lead = [foot-hinge*9, foot+horizontal*37, elbow+horizontal*55,
            elbow+horizontal*48+Z*54, elbow+horizontal*7+Z*65,
            head+Z*35, head-horizontal*36+Z*29, head+axis*43]
    bench.cord(rubber,rounded(lead),3.7,7,hinge)


def rounded(points):
    for _ in range(2):
        points = [points[0]] + [a.lerp(b,t) for a,b in zip(points,points[1:])
                                for t in (.25,.75)] + [points[-1]]
    return points


def tools():
    # A reusable tin on the clear rear strip between the cartons and the radio.
    center = Vector((44,172,0))
    bench.lathe(pine,center,[(0,0),(50,0),(53,4),(53,92),(48,92),(48,6),(0,6)],22)
    bench.lathe(teal,center,[(53,4),(54,8),(54,85),(53,90)],22)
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
    bench.cord(rubber,rounded(pipe),6,7)
    tip = pipe[-1]+Z*3
    axis = (pipe[-1]-pipe[-2]).normalized()
    bench.lathe(gilt,tip,[(7,-12),(7,-6),(9,-5),(9,18),(7,23),(0,23)],10,axis)


radio()
lamp()
tools()
gauge()
bench.save()
