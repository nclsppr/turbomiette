"""Cut paper and painted wooden reliefs above Dodo Rodéo's little villages.

Millimetres along the east wall, looking out from the starting grid.
"""
from math import cos, hypot, pi, sin, tau


cream, white, butter, gold = 0xFFF0D7, 0xFFFCF5, 0xFFDD91, 0xFFB32D
pink, blush, coral, peach = 0xEF4C91, 0xFF99BC, 0xF9585E, 0xFFBB94
ink, plum, mint, sky = 0x30214E, 0x76419D, 0x25CBC1, 0x67CFF3
violet, mauve, caramel, amber = 0xAC80DD, 0xE6C6F2, 0xBC6646, 0xE98C47


def bedtime_sky(scene, wall):
    def oval(color, x, y, depth, a, b, slant=0, steps=14, bevel=2):
        # Sides sunk into the preceding layer and a shallow bevel. The
        # planar front keeps the markings at a constant depth, even on ears.
        def contour(d, inset):
            def at(t):
                u, v = (a-inset)*cos(t), (b-inset)*sin(t)
                return wall(x+u*cos(slant)-v*sin(slant), y+u*sin(slant)+v*cos(slant), d)
            return [at(tau*i/steps) for i in range(steps)]
        scene.loft(color, [contour(depth-2*bevel,0),contour(depth,bevel),
                           [wall(x,y,depth)]])

    def heart(x,y,d,r,color):
        outline = [(0,-1),(.88,-.12),(1,.34),(.84,.75),(.4,.86),(0,.55)]
        outline += [(-u,v) for u,v in outline[-2:0:-1]]
        scene.loft(color, [[wall(x+r*u,y+r*v,d) for u,v in outline],[wall(x,y,d+6)]])
        wall.oval(white,x-r*.55,y+r*.46,d+5,r*.14,r*.1,8)

    def eyelids(x,y,d,spacing):
        for sign in (-1,1):
            lid = [(x+sign*(spacing+u),y+v) for u,v in
                   [(-19,4),(-12,-4),(-4,-7),(6,-6),(14,-1),(21,9),
                    (13,5),(4,2),(-5,1)]]
            wall.flat(ink,d,lid[::sign])

    def cloud(x,y,asleep):
        for dx,dy,a,b,d in [(-110,-6,82,62,14),(111,-5,82,65,15),(0,21,108,86,19)]:
            oval(cream,x+dx,y+dy,d,a,b,steps=18,bevel=5)
        oval(white,x,y-23,25,151,56,steps=20,bevel=5)
        if asleep:
            eyelids(x,y,28,50)
        for j in (-1,1):
            if not asleep:
                wall.oval(ink,x+j*50,y,28,11,14,12)
                wall.oval(white,x+j*50-3,y+5,30,4,4,8)
            wall.oval(blush,x+j*77,y-16,28,17,8,10)
        wall.stroke(plum,4,[(x+17*cos(t*pi/6),y-16-12*sin(t*pi/6),28) for t in range(7)])

    # Six strips sharing their edges. The existing garland hangs above
    # the arch and the two paper clouds hide its ends.
    for i,color in enumerate((coral,peach,butter,mint,sky,violet)):
        def band(index):
            return [wall(1650+(813-41*index)*cos(t*pi/30),
                         516+(680-39*index)*sin(t*pi/30),6) for t in range(31)]
        outer, inner = band(i), band(i+1)
        for j in range(30):
            scene.tile(color,[outer[j],outer[j+1],inner[j+1],inner[j]])
    cloud(928,509,False)
    cloud(2372,509,True)

    # A folded letter from one cloud to the other. The dotted trail curls
    # into a loop without forming another line of race arrows.
    last = (1080,530)
    for i in range(241):
        t = i/240
        x = 1080+709*t+208*sin(t*tau)
        y = 530+88*t+162*sin(t*pi)**2
        if hypot(x-last[0],y-last[1]) >= 36:
            wall.oval(plum,x,y,9,9,9,8)
            last = (x,y)
    tip, tail = (2033,810),(1680,745)
    wall.flat(mauve,10,[(1796,643),tip,tail])
    wall.flat(plum,11,[(1796,643),(1785,555),tip])
    wall.flat(violet,12,[(1785,555),tip,(1857,628)])
    wall.flat(pink,14,[(1724,598),(1901,553),tip])
    wall.flat(blush,15,[(1724,598),tip,(1761,600)])
    heart(1924,666,17,31,cream)
    for x,y,r in [(1160,802,42),(1310,451,20),(1472,874,32),(1570,506,39),
                  (1648,810,18),(2115,518,26),(2110,902,29)]:
        wall.spark(butter,x,y,10,r)
    moon_cradle(wall,oval,eyelids,heart)


def moon_cradle(w,oval,eyelids,heart):
    # Upper recessed panel. The moon rises over the bottom of Pampy's
    # muzzle, with both paws resting on its inner edge.
    s, h = 3070, 1490
    for x,y,r,color in [(-204,-30,26,mint),(-104,58,15,white),(-94,251,38,butter),
                        (-147,200,10,cream),(172,200,18,white),(205,117,26,blush),
                        (-143,-212,23,sky),(-51,-266,12,white),(194,-205,32,butter)]:
        w.spark(color,s+x,h+y,17,r,5 if r>30 else 4)
    for x,y,r in [(-207,-89,7),(-42,262,6),(209,16,6),(133,-245,7),(44,-278,5)]:
        w.oval(cream,s+x,h+y,16,r,r,8)

    x,y = s+34,h+44
    # The mint kerchief meets both paws and tucks behind the crescent.
    oval(mint,x,y-118,21,90,76,steps=20,bevel=6)
    w.spark(butter,x+15,y-116,23,16)
    for j in (-1,1):
        oval(caramel,x+j*107,y-17,23,48,82,-.28*j,16,5)
        oval(peach,x+j*119,y-42,28,23,44,-.28*j,12,3)
    oval(amber,x,y,30,110,105,steps=28,bevel=6)
    for j in (-1,1):
        w.oval(cream,x+j*45,y+34,32,16,8,10)
        w.oval(blush,x+j*72,y-19,32,19,10,12)
        oval(cream,x+j*28,y-39,36+j,43,34,steps=18,bevel=4)
    eyelids(x,y+5,34,46)
    oval(ink,x,y-22,42,25,17,steps=14,bevel=4)
    w.oval(white,x-8,y-16,44,7,4,9)
    for j in (-1,1):
        w.stroke(caramel,3.1,[(x,y-35,39),(x+j*4,y-46,39),
                              (x+j*14,y-51,39),(x+j*24,y-48,39)])
    # Mint nightcap with a rolled brim and a soft pompom.
    w.flat(mint,32,[(x-92,y+64),(x+88,y+46),(x+81,y+102),(x+56,y+151),
                    (x+17,y+179),(x-32,y+182),(x-84,y+156),(x-134,y+102),
                    (x-85,y+115)])
    oval(white,x-133,y+98,38,29,30,steps=14,bevel=7)
    oval(cream,x,y+66,40,108,24,-.1,20,6)
    w.spark(butter,x+13,y+127,34,34,5)
    w.spark(white,x-38,y+142,34,14)

    def moon(i,r):
        a = pi*i/36
        u = -211*cos(a)
        return (s+u,h+94-.44*u-r*sin(a))

    for i in range(36):
        for a,b,color in [(330,286,gold),(286,165,butter)]:
            face = [moon(i,a),moon(i+1,a),moon(i+1,b),moon(i,b)]
            if i==0:
                face.pop()
            if i==35:
                face.pop(2)
            w.flat(color,46,face)
    for u,v,r in [(-139,-4,14),(-121,-44,8),(-113,-19,6),(103,-148,12),(131,-129,6)]:
        w.oval(gold,s+u,h+v,48,r,r,10)
    for j in (-1,1):
        paw = x+65*j
        base = h-68-23*j
        oval(peach,paw,base,54,34,24,-.23*j,14,5)
        for k in (-1,1):
            w.oval(caramel,paw+10*k,base-13,56,2.5,7,7)
    heart(s+16,h-158,49,35,coral)

    # A trail of soft paw prints on the lower panel, clear of the knob.
    for i,(dx,z,angle) in enumerate([(-96,300,-.25),(72,427,.38),(-58,575,.26)]):
        def pad(u,v,a,b,tilt):
            oval(cream if i!=1 else mint,s+dx+u*cos(angle)-v*sin(angle),
                 z+u*sin(angle)+v*cos(angle),18,a,b,angle+tilt,12)
        pad(0,-16,50,35,0)
        for side in (-1,1):
            pad(20*side,49,16,24,-.12*side)
            pad(55*side,22,14,21,-.46*side)
    heart(s+67,724,17,57,blush)
