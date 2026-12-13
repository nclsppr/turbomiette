"""Turned, inlaid and enamelled bedroom fittings. Same batch as the rails.

All dimensions in millimetres, +Y towards the headboard. The mattress,
ramp decks, guardrails and the five coloured stars belong to BedroomArt.
"""
from math import acos, atan2, cos, pi, sin, tau
from mathutils import Vector

from outdoor_mesh import X, Y, Z, soft_rectangle


def enamel(hex_rgb):
    return hex_rgb, .32, 0


night, ink, iris = map(enamel, (0x302376, 0x241D53, 0x5441AD))
rose, blush, plum = map(enamel, (0xE84497, 0xFF92BA, 0x913B8D))
gold, honey, cream = map(enamel, (0xFFB52E, 0xDE7138, 0xFFF1BF))
teal, sky, mist = map(enamel, (0x12B6C0, 0x8FE5F4, 0xFFF7FD))


def panel(scene, mat, p, u, width, height, r, thickness):
    n = u.cross(Z)
    def edge(inset, h):
        return [p+u*x+Z*y+n*h for x,y in soft_rectangle(width/2-inset,height/2-inset,r-inset,3)]
    b = min(2.5, r*.45, thickness*.4)
    scene.loft(mat, [[p-n], edge(0,-1), edge(0,thickness-b),
                     edge(b,thickness), [p+n*thickness]])


def spark(scene, p, u, r, a=cream, b=gold, tips=4):
    rim = [p+(-u*sin(i*pi/tips)+Z*cos(i*pi/tips))*(r if i%2==0 else r*.37)
           for i in range(2*tips)]
    top = p+u.cross(Z)*(r*.18)
    for i,q in enumerate(rim):
        scene.tile(a if i%2 else b, [q,rim[(i+1)%len(rim)],top])


def cloud(scene, p, u, size, color=mist):
    n = u.cross(Z)
    for x,z,r in ((-.58,0,.36),(.58,.025,.32),(.30,.21,.31),(-.14,.24,.47),(0,0,.5)):
        scene.bead(color,p+(u*x+Z*z+n*(.07+.10*z))*size,
                   (r*size,r*.79*size,r*.48*size),10,4,n)


def moon(scene, p):
    # Follow two intersecting circles, joining the edge exactly at both horns.
    # An inset front and a darker curved bevel make a thick enamel appliqué.
    r, s, dx, dz = 92, 80, 45, 24
    d, tilt = (dx*dx+dz*dz)**.5, atan2(dz,dx)
    start = acos((r*r+d*d-s*s)/(2*r*d))
    notch = acos((r*r-d*d-s*s)/(2*s*d))
    def arc(i, a, radius):
        t = tilt+a+(tau-2*a)*i/40
        return (X*cos(t)+Z*sin(t))*radius

    front = []
    for i in range(41):
        outer = arc(i,start,r)
        inner = arc(i,notch,s)+X*dx+Z*dz if i not in (0,40) else outer
        front.append([p+outer,p+inner])
    for i,(left,right) in enumerate(zip(front,front[1:])):
        quad = [left[0],right[0],right[1],left[1]]
        if i==0:
            quad.pop()
        if i==39:
            quad.pop(2)
        scene.tile(gold, quad)
        for a,b in ((left[0],right[0]),(right[1],left[1])):
            scene.tile(honey,[a+Y*13,b+Y*13,b,a])
    # Highlights and sleepy expression face the pillow.
    scene.cord(cream,[p+arc(i,start,r-7)-Y for i in range(6,18)],2,5,Y)
    eye = [p+X*(-57+t*15)+Z*(8+7*t*t)-Y*2 for t in (i/6 for i in range(-6,7))]
    scene.cord(ink,eye,3.3,7,Y)
    for i in (1,3):
        scene.cord(ink,[eye[i],eye[i]-X*5-Z*6],1.9,5,Y)
    scene.bead(blush,p-X*66-Z*9,(11,6,2.5),12,4,-Y)
    scene.cord(ink,[p+X*(-41+9*t)+Z*(-16+6*t*t)-Y*2 for t in (i/4 for i in range(-4,5))],2,6,Y)


def headboard(scene, center, back):
    # A high central arch with two low shoulders. Tuck the lower edge into
    # the wood above the original stars, leaving their silhouettes intact.
    def at(x,z,h=0):
        return Vector((center+x,back-h,z))

    def arch(x):
        return 882 + 196*cos(x*pi/842)**4 + 18*cos(x*pi/412)

    def border(inset,h):
        # Four millimetres forward of the underlying blue panel. A flush
        # face flickers just above the star pendants at driving distance.
        return [at(x,arch(x)-inset,h+4) for x in range(-420,421,15)]
    top = border(0,0)
    for a,b in zip(top,top[1:]):
        c,d = at(a.x-center,797,4), at(b.x-center,797,4)
        scene.tile(night,[c,d,b,a])
        scene.tile(iris,[a,b,b+Y*29,a+Y*29])
        scene.tile(iris,[c+Y*29,a+Y*29,b+Y*29,d+Y*29])
    for side in (-1,1):
        p=at(side*420,797,4)
        q=at(side*420,arch(420),4)
        scene.tile(iris,[p,p+Y*29,q+Y*29,q][::side])
    for inset,h,r,color in [(0,0,9,gold),(16,2,4,cream),(31,1,5,teal)]:
        scene.cord(color,border(inset,h),r,6,Y)
    scene.cord(gold,[at(-427,797,4),at(427,797,4)],4,6,Y)
    moon(scene,at(0,943,16))
    for x,z,size in ((-142,866,61),(116,851,79),(304,820,44),(-309,832,38)):
        cloud(scene,at(x,z,5),X,size)
    for i,(x,z,r) in enumerate([(-205,884,13),(-131,952,26),(-169,925,7),(-105,826,8),
                                 (41,929,19),(83,974,10),(145,923,15),(201,871,20),
                                 (240,831,8),(-366,859,9),(364,854,13),(25,825,12)]):
        spark(scene,at(x,z,7),X,r,cream,(gold,sky,blush)[i%3],5 if i in (4,7) else 4)
    # The five existing rainbow stars sit 3.125 mm proud of the wood.
    for i in range(-2,3):
        x = 135*i
        scene.cord(gold,[at(x,776,2),at(x,810,2)],2.4,6,Y)
        scene.bead(cream,at(x,793,3),(5,5,3),8,4,-Y)
        scene.cord(gold,[at(x+36*cos(a),747.5+36*sin(a),3) for a in
                          (tau*j/20 for j in range(20))],3.5,5,Y,True)
    for side in (-1,1):
        post = at(side*445,0,-15)
        scene.lathe(iris,post,[(0,303),(25,303),(27,318),(24,340),(24,866),(27,883),(0,883)],12)
        for z in (833,881):
            scene.lathe(gold,post,[(24,z-6),(30,z-3),(30,z+5),(22,z+7)],14)
        scene.bead(rose,post+Z*912,(31,31,30),14,6)
        scene.bead(cream,post+Z*940,(12,12,11),10,4)


def bedside(scene, center, foot):
    # Front and aisle-side fascia, below the track. The long edge captures
    # the bed's real length, while the foot leaves the ascent opening clear.
    for p,u,length in [(Vector((center,foot-27.5,390)),X,890),
                       (Vector((center+465,foot+1000,320)),Y,1960)]:
        n = u.cross(Z)
        panel(scene,iris,p,u,length,56,26,5)
        for side in (-1,1):
            scene.cord(gold,[p+Z*side*24+u*t+n*5 for t in (27-length/2,length/2-27)],3,5,n)
        for i in range(-int(length//205),int(length//205)+1):
            spark(scene,p+u*(100*i)+n*6,u,19 if not i%2 else 10,cream,(gold,blush,sky)[i%3],5)
    for x in (-412.5,412.5):
        for y in (37.5,1962.5):
            p=Vector((center+x,foot+y,0))
            # Encircle the 60 mm square wooden leg. Its diagonal is 84.85 mm.
            scene.lathe(iris,p,[(0,0),(46,0),(49,7),(49,17),(45,38),(45,223),
                                (52,256),(52,276),(46,282)],12)
            for z,r in [(19,51),(230,49),(266,56)]:
                scene.lathe(gold,p,[(r-3,z-5),(r+1,z-3),(r+1,z+3),(r-3,z+5)],12)


def trestles(scene):
    # BedroomArt.makeRamp positions three pairs of square 20 mm uprights
    # at 80% of the half-width. Their feet sit flush on the floor.
    for start,along in ((Vector((1100,1900,0)),X),(Vector((400,1650,0)),-Y)):
        for t,color in ((.16,rose),(.48,teal),(.78,iris)):
            for sign in (-1,1):
                p = start+along*(1300*t)+along.cross(Z)*(.8*90*sign)
                h = 500*(1-t)-18
                scene.lathe(color,p,[(22,0),(22,13),(16,23),(16,h-17),(21,h-9),(21,h)],10)
                for level in (12,h-8):
                    scene.lathe(gold,p,[(20,level-5),(24,level-3),(24,level+3),(20,level+5)],10)


def treasure(scene, item):
    # Front of the original 55 cm chest. Keep the cyan star, slats,
    # hinge line and all fourteen train wheels clear of the hardware.
    a = item['rotation']
    u = Vector((cos(a),sin(a),0))
    n = u.cross(Z)
    origin = Vector((item['x'],item['y'],0))*1.25
    assert abs(item['width']*1.25-550) < .01 and abs(item['depth']*1.25-360) < .01

    def at(x,z,d=170):
        return origin+u*x+Z*z+n*d

    # Contrasting lid lip, two corner protectors and small dome rivets.
    for z,d,tint in ((20,170,gold),(42,170,teal),(251,176,plum),(325,176,cream)):
        scene.cord(tint,[at(-273,z,d),at(273,z,d)],4,7,n)
    for side in (-1,1):
        panel(scene,plum,at(side*262,132),u,28,231,11,5)
        for z in (63,217):
            scene.bead(gold,at(side*262,z,175),(7,7,5),8,4,n)
        axis = -side*n
        p = origin+u*side*275+Z*155
        panel(scene,iris,p,axis,184,80,28,5)
        for s in (-1,1):
            scene.bead(gold,p+axis*s*70+u*side*8,(11,11,9),8,4,u*side)
        scene.cord(cream,[p+axis*x+u*side*d+Z*z for x,d,z in
                          [(-70,8,0),(-66,15,-24),(-52,18,-43),(52,18,-43),(66,15,-24),(70,8,0)]],7,7,u*side)

    # Rounded clasp with a raspberry heart, keyhole and hinge.
    panel(scene,honey,at(0,228,178),u,95,100,23,5)
    panel(scene,gold,at(0,228,182),u,84,92,18,5)
    c = at(0,228,188)
    rim = [(0,-30),(25,-6),(30,7),(28,18),(22,25),(12,26),(5,23),(0,18)]
    rim += [(-x,z) for x,z in rim[-2:0:-1]]
    scene.loft(rose,[[c-n*2]]+[[c+(u*x+Z*z)*k+n*d for x,z in rim]
                               for k,d in [(1,0),(.9,5)]]+[[c+n*5]])
    scene.lathe(ink,c+Z*5,[(7,4),(7,7),(0,7)],12,n)
    scene.tile(ink,[c+u*x+Z*z+n*7 for x,z in [(-7,-13),(7,-13),(2,2),(-2,2)]])
    scene.lathe(cream,at(0,272,188),[(0,-38),(7,-38),(9,-33),(9,33),(7,38),(0,38)],10,u)
    for s in (-1,1):
        scene.bead(cream,at(31*s,200,187),(4,4,3),8,3,n)

    # A bank of low clouds and a shooting star crossing the chest.
    for i,tint in enumerate((teal,cream,rose)):
        path = [at(-116+j*17,67+13*i+116*(j/16)**2,173) for j in range(17)]
        scene.cord(tint,path,5,6,n)
    cloud(scene,at(-95,73,172),u,33)
    cloud(scene,at(205,85,172),u,44)
    for x,z,r in [(181,202,39),(223,159,13),(73,183,15),(-73,142,13),(-217,80,9)]:
        spark(scene,at(x,z,178),u,r,cream,gold,5 if r>16 else 4)


def furnish(scene, room):
    items = {entry['id']:entry for entry in room}
    center = items['bed-head-rail']['x']*1.25
    back = (items['bed-head-rail']['y']+4)*1.25
    foot = (items['bed-foot-left-rail']['y']-4)*1.25
    assert back-foot == 2000
    headboard(scene,center,back)
    bedside(scene,center,foot)
    trestles(scene)
    treasure(scene,items['rainbow-toy-chest'])
