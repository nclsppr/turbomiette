"""A carved sled and its little passenger on the south snowbank (Core mm)."""
from math import cos, sin, sqrt
from outdoor_mesh import X, Y, Z, ring, angles


def sled(parts, star):
    red, wine, yellow = 0xF93148, 0xB81438, 0xFFB32A
    orange, cream, pink = 0xFF751D, 0xFFF2C6, 0xFF9199
    ink, blue, black = 0x18244A, 0x203868, 0x100C29
    along = (X*.94+Y*.34).normalized()
    side = Z.cross(along)
    base = X*2460-Y*450+Z*81

    def at(s, d, z):
        return base + along*s + side*d + Z*z

    # Sink the runners into the sloping drift. Two curled tips meet a
    # brass crossbar above the snow, well beyond the passenger's boots.
    for d in (-65,65):
        profile = [(-178,-14),(-122,0),(115,12),(166,20),(188,40),(190,67),(166,82),(149,77)]
        parts.cord(yellow,[at(s,d,z) for s,z in profile],(10,15),5,side)
        for s in (-103,98):
            parts.lathe(wine, at(s,d,0),[(15,0),(15,51)],5)
    parts.cord(red,[at(157,d,79) for d in (-77,77)],9,6,along)
    for d in (-62,0,62):
        # Red lacquer, with a pale centre slat.
        parts.cord(red if d else cream,[at(s,d,54) for s in (-148,136)],(34,13),6,side)

    # The penguin twists towards the first gate, one flipper raised.
    front = (X*.36+Y*.93).normalized()
    right = Z.cross(front)
    p = at(-19,0,0)
    parts.lathe(blue,p,[(0,59),(72,66),(86,99),(79,148),(57,183),(0,189)],12)
    parts.bead(cream,p+front*54+Z*118,(61,60,39),10,5,front)
    for z in (106,137):
        parts.bead(wine,p+front*90+Z*z,(8,8,6),7,3,front)
    for sign in (-1,1):
        toe = at(60,sign*42,88)
        parts.loft(orange,[[toe-along*40-Z*5],
                           ring(toe,side*33,Z*23,9),
                           ring(toe+along*28+Z*6,side*28,Z*22,9),
                           [toe+along*42+Z*10]])
        axis = (right*sign+Z*(.86 if sign>0 else -.49)).normalized()
        root = p+right*sign*63+Z*150
        parts.lathe(ink,root,[(13,-12),(28,20),(22,65),(0,103)],7,axis)

    # A striped scarf, blown back over the tail of the sled.
    neck = p+Z*182
    parts.lathe(wine,neck,[(60,-19),(87,-15),(89,13),(67,21)],12)
    parts.lathe(red,neck,[(89,-6),(90,4)],12)
    tail = [ring(at(s,14,z),side*6,Z*18,5) for s,z in
            [(-79,183),(-130,163),(-167,167),(-181,171),(-208,180)]]
    for i,mat in enumerate((red,red,cream,red)):
        parts.loft(mat,tail[i:i+2])
    parts.loft(red,[tail[-1],[at(-210,14,180)]])

    # Fit the heart-shaped bib to the round head. The two brows dip
    # towards the beak and join at a single curved white cheek patch.
    head = p+Z*244
    parts.bead(ink,head,(86,86,77),14,8)

    def face(x, z, lift=0):
        depth = 86*sqrt(1-(x/86)**2-(z/77)**2)
        return head + right*x + Z*z + front*(depth+lift)

    outline = [(71*cos(a), 51*sin(a)-9-22*max(0,sin(a))**16) for a in angles(16)]
    parts.loft(cream,[[face(x*r,z*r,lift) for x,z in outline]
                      for r,lift in ((1,-4),(.96,5),(.53,7))]+[[face(0,0,8)]])
    for sign in (-1,1):
        normal = (front+right*sign*.39).normalized()
        eye = face(sign*31,2,7)
        # Both eyes share the same vertical, independent of head yaw.
        tangent = Z.cross(normal)
        parts.loft(black,[[eye-normal*6],ring(eye,tangent*12,Z*15,10),
                          ring(eye+normal*6,tangent*9,Z*11,10),[eye+normal*8]])
        parts.bead(0xFFFFFF,eye+normal*7-right*3+Z*5,(4,)*3,6,3)
        cheek = face(sign*48,-16,6)
        parts.loft(pink,[ring(cheek,right*10-front*sign*7,Z*6+front*1.5,8),
                         [cheek+front*4]])
    beak = face(0,-15,4)
    parts.loft(orange,[ring(beak,right*19,Z*11,8),
                       ring(beak+front*13,right*15,Z*9,8),[beak+front*25-Z*6]])

    # Slouched cap with a rolled cuff, a brass star and a wool pompom.
    hat = head+Z*44
    tilt = (Z-right*.13).normalized()
    parts.lathe(red,hat,[(76,3),(73,35),(55,57),(26,68),(0,70)],12,tilt)
    parts.lathe(wine,hat,[(69,-5),(86,-1),(86,23),(65,28)],14,tilt)
    pin = (front-right*.41).normalized()
    star(hat+tilt*12+pin*87,pin,20)
    parts.bead(cream,hat+tilt*80-right*25,(26,26,25),9,5)
