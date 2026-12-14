"""Pocket mechanic in the spare wheel. Dimensions in the tyre's local mm."""
from math import cos, sin
from mathutils import Vector
from outdoor_mesh import X, Y, Z, angles, ring


def mechanic(parts):
    # Turn towards the racing line. The spare wheel itself is rotated by π.
    front = (Y - .28*X).normalized()
    right = Z.cross(front)
    caramel, cocoa, milk = 0xC67B51, 0x804035, 0xFFE6B7
    melon, peach, ink = 0xF58987, 0xFFAD8F, 0x231932
    teal, petrol, navy = 0x15BDB4, 0x086478, 0x162136
    red, wine, sun = 0xF7443E, 0x9D273F, 0xFFCE38
    gold, silver = (0xF9B955,.28,.66), (0xB9CDDE,.29,.8)
    bead, cord, turn = parts.bead, parts.cord, parts.lathe

    def at(x,y,z):
        return right*x + front*y + Z*z

    # The overall stands on the floor inside the bore (142.6 mm radius).
    turn(petrol,Vector(),[(70,0),(81,33),(76,109),(65,164),(42,206)],14)
    turn(teal,Vector(),[(77,92),(79,96),(77,113),(73,118)],14)
    for sign in (-1,1):
        # Lift the spanner hand so its ring clears the rim of the tyre.
        lift = 18 if sign==1 else 10
        cord(teal,[at(sign*x,y,z) for x,y,z in
                   [(43,5,176),(74,41,164),(73,82,189+lift*.5),(76,112,212+lift)]],(24,23),8,Z)
        cord(navy,[at(75*sign,100,205+lift),at(sign*76,118,219+lift)],(26,25),9,Z)
        cord(sun,[at(75*sign,105,209+lift),at(sign*76,110,213+lift)],(27,26),9,Z)
    # Gold buttons and a lightning patch on the front of the bib.
    for sign in (-1,1):
        cord(teal,[at(37*sign,47,201),at(36*sign,58,158),at(31*sign,65,138)],
             (5,12),6,front)
        turn(gold,at(36*sign,61,159),[(6,0),(6,5),(0,6)],8,front)
    center = at(0,71,157)
    turn(navy,center,[(19,-12),(21,1),(19,4),(0,4)],12,front)
    parts.tile(sun,[center+right*x+Z*z+front*5 for x,z in
                    [(-7,-15),(-1,-2),(-9,-2),(2,14),(10,14),(3,3),(11,3)]][::-1])
    # One hand rests on the raised lip. The other holds the spanner.
    bead(milk,at(-75,141,211),(25,26,16),10,5)
    for x in (-89,-76,-63):
        bead(peach,at(x,154,203),(7,13,11),7,4)
    bead(milk,at(80,141,235),(23,25,21),9,5)
    bead(peach,at(65,158,240),(11,12,12),8,4)

    # Open-ended spanner with recessed handle and a ring at the other end.
    axis = (Z+right*.44).normalized()
    side = axis.cross(front)
    palm = at(82,153,234)
    turn(gold,palm-axis*28,[(13,-4),(14,3),(9,5),(8,-4)],10,front,closed=True)
    cord(silver,[palm-axis*18,palm+axis*89],(5,10),8,front)
    cord(petrol,[palm+axis*23+front*5,palm+axis*71+front*5],(1.5,3),5,front)
    jaw = palm + axis*102
    contour = [(-12,-20),(12,-20),(24,-9),(24,10),(14,21),(12,20),
               (12,1),(0,-6),(-12,1),(-12,20),(-14,21),(-24,10),(-24,-9)]
    rim = [jaw+side*x+axis*y for x,y in contour]
    lips = [[jaw+(v-jaw)*scale+front*d for v in rim]
            for scale,d in [(.93,-6),(1,-4),(1,4),(.93,6)]]
    parts.loft(silver,lips)
    parts.tile(silver,lips[0][::-1])
    parts.tile(silver,lips[-1])

    # Rounded cheeks taper into a little pink nose. Tilt the face up so
    # both the driver and the overhead camera catch the reflected light.
    look = (front+.4*Z).normalized()
    up = look.cross(right)
    origin = at(0,24,272)

    def face(x,y,z):
        return origin + right*x + look*y + up*z

    def oval(color, c, a, b, depth, steps=10, rows=5):
        # Front-facing ellipse, widest in the right/up plane.
        parts.loft(color, [[c-look*depth]] + [
            ring(c+look*(depth*z),right*(a*r),up*(b*r),steps)
            for z,r in [(-.7,.71),(0,1),(.67,.74),(.91,.41)][:rows-1]] + [[c+look*depth]])

    # Paired, cupped ears with a rolled cocoa edge and a peach inner rim.
    for sign in (-1,1):
        c = face(sign*78,-12,53)
        sections = [[c-look*22]] + [ring(c+look*d,right*r,up*r,16)
                   for r,d in [(36,-16),(48,-3),(46,12),(39,19),(32,17),(26,11)]] + [[c+look*8]]
        parts.loft(cocoa,sections[:4])
        parts.loft(caramel,sections[3:5])
        parts.loft(peach,sections[4:6])
        parts.loft(melon,sections[5:])
    parts.loft(caramel,[[face(0,0,-75)]] + [
        ring(face(0,y,z),right*w,-look*d,18) for z,y,w,d in
        [(-66,8,46,46),(-45,9,78,67),(-21,6,91,76),(8,0,87,74),
         (40,-2,76,65),(62,-4,56,46),(74,-5,27,26)]] + [[face(0,-5,78)]])
    for sign in (-1,1):
        eye = face(sign*37,67,4)
        oval(cocoa,eye-look*2,19,24,10)
        oval(ink,eye+look*3,16,21,10)
        oval(0xFFFFFF,eye+look*12+up*8-right*5,5,6,2.8,7,3)
        oval(0x88F4EB,eye+look*11-up*9+right*4,3,3,2.8,6,3)
        oval(melon,face(sign*62,60,-25),13,8,6,9,4)
        oval(milk,face(sign*17,79,-32),28,20,24,12)
        for x,z in [(21,-28),(29,-34),(18,-37)]:
            oval(cocoa,face(sign*x,102,z),1.8,1.8,1.7,5,3)
    oval(wine,face(0,101,-24),15,10,9)
    oval(melon,face(0,104,-21),13,8,8)
    oval(milk,face(-4,112,-18),4,2,1.2,6,3)
    for sign in (-1,1):
        oval(0xFFFFFF, face(sign*5,88,-50),5,8,6,6,4)

    # A red kerchief with a tied bow and two brass-framed driving goggles.
    parts.loft(red,[ring(face(0,0,z),right*w,-look*d,20)
                    for w,d,z in [(83,72,32),(83,72,39),(73,64,55),(62,53,61)]])
    for t in angles(20):
        p = face(77*cos(t),68*sin(t),46)
        n = right*cos(t)+look*sin(t)
        turn(milk,p,[(4,0),(4,3),(0,3.4)],6,n+up*.45)
    for sign in (-1,1):
        cord(wine,[face(0,-46,53),face(sign*21,-64,69),face(sign*46,-72,72)],
             (13,8),6,Z)
    oval(red,face(0,-57,62),16,14,17,8,4)
    for sign in (-1,1):
        lens = face(sign*32,64,52)
        n = (look+right*(.36*sign)+up*.52).normalized()
        turn(navy,lens,[(0,-24),(26,-16),(30,-11),(30,3),(0,4)],14,n)
        turn(gold,lens,[(30,-4),(31,1),(28,7),(23,7),(22,4)],16,n)
        turn(petrol,lens,[(24,4),(19,9),(0,10)],16,n)
        u = up.cross(n).normalized()
        v = n.cross(u)
        for length,z,r in [(13,1,2.7),(6,10,1.8)]:
            cord(teal,[lens+n*10+v*z+(u+.46*v)*x for x in (-length,length)],r,5,n)
    cord(gold,[face(-8,67,53),face(0,70,56),face(8,67,53)],4,6,up)

    # A tail curls out of the opening behind the body and rests on the tread.
    path = [at(-28,-43,116),at(-33,-96,163),at(-29,-127,196),at(-11,-151,213)]
    path += [at(27+45*cos(t),-177+45*sin(t),198.5) for t in
             [2.65,2.25,1.85,1.45,1.05,.65,.25,-.15,-.55,-.95,-1.35,-1.75,-2.15,-2.55,-2.95]]
    cord(melon,path,7.5,7,X)
    bead(peach,path[-1],(8,8,8),7,4)
