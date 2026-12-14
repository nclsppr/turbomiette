"""The first train of the day, from the bedside books to the window.

All coordinates match BedroomArt's baked room (millimetres, Z up). Keep
everything in the existing soft-paint batch, including the clock fittings.
"""
from math import cos, sin, pi, sqrt
from mathutils import Vector

from dollhouse import Inlay
from outdoor_mesh import X, Y, Z, angles, soft_rectangle

cream, white, butter = 0xFFF0D7, 0xFFFCF5, 0xFFDD91
pink, blush, coral, gold = 0xEF4C91, 0xFF99BC, 0xF9585E, 0xFFB32D
ink, plum, mint, lagoon, sky = 0x30214E, 0x76419D, 0x25CBC1, 0x1567AE, 0x67CFF3
violet, mauve, leaf, apple = 0xAC80DD, 0xE6C6F2, 0x389E6C, 0xA6DC68


def band(card, color, x, z, width, height, depth):
    card.patch(color, [(x, z), (x+width, z), (x+width, z+height), (x, z+height)], depth)


def panorama(scene):
    # Blue sky, three clouds and the crossbars already exist. Fit the
    # paper theatre in the 7.875 mm between the clouds and the sash.
    pane = Inlay(scene, Vector((2687.5, 3761, 985)), -Y)
    def patch(col, points, depth):
        assert all(abs(x)<=440 and 0<=h<1080 for x,h in points)
        pane.patch(col, points, depth)

    # The morning sun peeks around the original left cloud.
    for a in angles(12):
        patch(gold, [(-171+r*cos(a+t), 795+r*sin(a+t))
                     for t,r in [(-.132,93),(0,116),(.132,93)]], .5)
    pane.oval(gold,-171,795,89,89,1,steps=24)
    pane.oval(0xFFDA62,-171,799,83,82,1.45,steps=24)
    for sign in (-1,1):
        pane.oval(ink,-171+sign*32,790,6,10,2,steps=8)
        pane.oval(blush,-171+sign*49,773,12,7,2,steps=8)
    patch(ink,[(-187,777),(-171,771),(-155,777),(-159,769),
               (-171,764),(-183,769)],2)

    # A striped aerostat above the right-hand peaks, echoing the wardrobe.
    for side in (-1,1):
        patch(ink, [(207+side*x,z) for x,z in [(37,744),(42,744),(22,667),(17,667)]],1)
    patch(gold,[(177,685),(237,685),(229,643),(185,643)],1.3)
    band(pane,coral,175,676,64,11,1.6)
    for r,col,depth in [(111,pink,1.3),(75,coral,1.75),(39,butter,2.2)]:
        contour = [(207+r*x,z) for x,z in [
            (.31,726),(.87,807),(1,855),(.94,898),(.73,929),(.43,949),(0,957),
            (-.43,949),(-.73,929),(-.94,898),(-1,855),(-.87,807),(-.31,726)]]
        patch(col,contour,depth)
    band(pane,lagoon,170,714,74,19,2.6)
    pane.oval(cream,207,851,39,39,2.7)
    patch(coral,[(207+x,851+z) for x,z in [(0,-25),(26,4),(24,17),(12,21),
                                         (0,13),(-12,21),(-24,17),(-26,4)]],3.1)
    for x,z,r in [(-322,949,15),(-64,924,10),(-42,672,11),(79,755,14),(345,883,12),(306,627,15)]:
        pane.glint(white,x,z,r,1)

    # A paper mountain range. Each pass overlaps the one behind it.
    band(pane,sky,-440,0,880,265,.4)
    for i,(x,z,w) in enumerate([(-266,449,174),(241,474,194),(-83,392,155),(79,383,148)]):
        depth=.75+.44*i
        patch(mauve if i<2 else violet,[(x-w,202),(x+w,202),(x,z)],depth)
        patch(violet if i<2 else plum,[(x+19,202),(x+w,202),(x,z)],depth+.15)
        u=w*78/(z-202)
        patch(white,[(x-u,z-78),(x-u*.34,z-56),(x+8,z-88),(x+u*.4,z-64),
                      (x+u,z-78),(x,z)],depth+.3)
    for k,c in enumerate((mint,leaf,apple)):
        h=252-80*k
        outline=[(-440,0),(440,0)]
        for i in range(21):
            x=440-44*i
            outline.append((x,h+21*sin(2*k+x*.013)+17*cos(k+x*.008)))
        patch(c,outline,2.6+k*.42)

    # Six open arches. The rails span the mullion, the vehicles do not.
    for i in range(6):
        x=(i-2.5)*144
        edge=[(x+53*cos(a*pi/8),65+62*sin(a*pi/8)) for a in range(9)]
        patch(coral,[(x-72,0),(x-72,148),(x+72,148),(x+72,0),(x+53,0)]
              +edge+[(x-53,0)],3.95)
        patch(butter,edge+[(x+63*cos(a*pi/8),65+72*sin(a*pi/8))
                            for a in range(8,-1,-1)],4.32)
    band(pane,ink,-440,148,880,18,4.42)
    band(pane,gold,-440,152,880,9,4.8)

    for x,col in [(-309,plum),(-126,pink),(88,lagoon)]:
        band(pane,col,x-73,189,146,75,4.46)
        band(pane,ink,x-80,256,160,14,4.91)
        for dx in (-45,0,45):
            band(pane,butter,x+dx-16,217,32,28,5)
    # Locomotive in the colours of the wooden pull train.
    band(pane,mint,208,192,68,95,4.45)
    band(pane,coral,196,278,92,15,4.86)
    band(pane,ink,223,234,37,32,4.97)
    band(pane,lagoon,269,192,97,52,4.91)
    band(pane,gold,342,192,13,52,5.3)
    band(pane,ink,310,244,21,38,4.72)
    band(pane,coral,299,276,43,16,5.19)
    for i in range(3):
        pane.oval(white,316-29*i,312+16*i,10+4*i,9+i*3,4,steps=9)
    band(pane,ink,-390,188,771,14,5.35)
    for x in (-354,-264,-171,-81,43,133,241,328):
        pane.oval(ink,x,188,22,22,5.81,steps=10)
        pane.oval(butter,x,188,12,12,6.3,steps=8)
    for x,h in [(-396,183),(-348,105),(-271,88),(319,90),(376,150),(419,113)]:
        for j in range(2):
            r=h*(.32-.07*j)
            q=h*(.21+.29*j)
            patch(leaf if j else lagoon,[(max(-440,x-r),q),(min(440,x+r),q),(x,q+h*.49)],6.75+j*.36)


def bookshelf(scene):
    # The board top is (11.6 + .07) * 125. The three shortest volumes
    # used to stop 6.25 mm short of it. The golden shoe catches all seven.
    board=1458.75
    rack=Inlay(scene,Vector((0,3756.25,board)),-Y)
    sole = [rack.at(461.25+x,0,21-y) for x,y in soft_rectangle(129,57,6,2)]
    scene.loft(gold,[sole,[p+Z*9 for p in sole],[rack.at(461.25,9,21)]])
    for i in range(7):
        x=(2.85+i*.28)*125
        wide=i%2
        def spine(z):
            return x-wide*.025*(z-106.25)
        for z in (17,39,174+20*(i%3)):
            band(rack,cream,spine(z)-8,z,16,4,75.82)
        rack.glint(butter,spine(131),131,7,75.82)
    station(scene,Vector((664,3722,board)))
    alarm(scene,Vector((875,3756.25,1537.5)))


def alarm(scene,center):
    # The existing ceramic orb forms the case. Keep its central gold star
    # visible through the open ring, like a pin in the middle of the dial.
    card=Inlay(scene,center,-Y)
    for sign in (-1,1):
        side=center+X*(sign*52)+Z*61
        axis=(Z+X*(sign*.59)).normalized()
        scene.lathe(lagoon,side,[(21,-14),(35,-5),(35,0),(28,16),(14,24),(0,25)],12,axis)
        scene.lathe(gold,side,[(36,-5),(36,0)],12,axis)
        scene.bead(gold,side+axis*24,(9,9,8),7,3,axis)
        foot=center+X*(sign*45)-Z*78.75
        scene.lathe(lagoon,foot,[(18,0),(14,9),(9,30)],10)
    scene.cord(ink,[center+Z*74,center+Z*98],4.5,6,X)
    scene.bead(coral,center+Z*99,(18,9,8),9,3,Z)
    scene.lathe(lagoon,center,[(76,10),(77,33),(73,43),(66,48)],24,-Y)
    scene.lathe(gold,center,[(66,48),(61,48),(61,29)],24,-Y)
    # Wrap the ink around the existing 1.30 × 1.25 × .80 porcelain
    # ellipsoid. A flat sticker here floats when seen from the bed.
    def decal(col,x,z,a,b,steps):
        def dot(x,z):
            depth = 50*sqrt(1-(x/81.25)**2-(z/78.125)**2)
            return card.at(x,z,depth+.7)
        scene.loft(col,[[dot(x+a*cos(t),z+b*sin(t)) for t in angles(steps)],[dot(x,z)]])
    # The raised hands rotate about a pin tucked into the star.
    scene.lathe(gold,center,[(7,47),(7,55),(0,55)],10,-Y)
    for i,a in enumerate(angles(12)):
        r=5 if i%3==0 else 3
        decal(ink,54*cos(a),54*sin(a),r,r,6)
    for sign,reach in [(-1,39),(1,47)]:
        card.patch(ink,[(sign*x,z) for x,z in [(1,-3),(reach,reach*.65),
            (reach-3,reach*.65+6),(0,4)]],54,3)
    for x in (-26,26):
        decal(ink,x,-16,4,6,8)
        decal(pink,1.4*x,-21,6,3,8)
    card.patch(ink,[(-10,-29),(0,-33),(10,-29),(8,-35),(0,-38),(-8,-35)],47,5)


def station(scene,p):
    """A wooden station bookend, with a line running up to its tunnel."""
    def timber(color,profile,depth):
        faces = [[p+X*x+Y*y+Z*z for x,z in profile] for y in (depth,-depth)]
        scene.loft(color,faces)
        scene.tile(color,faces[0][::-1])
        scene.tile(color,faces[1])

    timber(butter,[(-64,0),(64,0),(64,91),(0,134),(-64,91)],48)
    timber(plum,[(-65,0),(65,0),(65,11),(-65,11)],49)
    timber(lagoon,[(-45,96),(-25,96),(-25,153),(-45,153)],16)
    timber(ink,[(-51,147),(-19,147),(-19,158),(-51,158)],20)
    for c,h in [(cream,0),(coral,7)]:
        timber(c,[(-73,88+h),(0,130+h),(73,88+h),(73,96+h),(0,138+h),(-73,96+h)],58)
    w=Inlay(scene,p-Y*48,-Y)
    for i,(color,r) in enumerate([(cream,41),(lagoon,34),(ink,28)]):
        arch=[(-r,0),(r,0)]+[(r*cos(pi*j/12),43+r*sin(pi*j/12)) for j in range(13)]
        w.patch(color,arch,2+i*3,3)
    w.oval(lagoon,0,102,18,18,3,4)
    w.glint(cream,0,102,11,3.6)
    for sign in (-1,1):
        x=sign*52
        band(w,plum,x-7,33,14,36,1)
        band(w,white,x-5,36,10,30,1.8)
        band(w,plum,x-7,48,14,4,2.5)
        band(w,coral,x-10,64,20,6,3)
    for y in (61,73,85):
        scene.tile(plum,[p+X*x-Y*(y+t)+Z*.55 for x,t in [(-22,3),(22,3),(22,-3),(-22,-3)]])
    for sign in (-1,1):
        scene.cord(gold,[p+X*sign*15-Y*y+Z*1.5 for y in (55,89)],1.5,5,X)
