"""Double-sided star and sweets for the garden fir. Coordinates in millimetres."""
from math import sin, cos, pi, tau
from mathutils import Vector


def decorate(out, cord, ring, up, polar, paint, palette):
    gold, lamp, crystal, cherry, mint = palette
    sugar = paint("Vanilla icing", 0xFFF7DE, .33)
    crust = paint("Ginger", 0xAC4520)
    honey = paint("Baked crumb", 0xF49440)
    blush = paint("Rosehip", 0xF9536B, .34)
    cocoa = paint("Chocolate", 0x32162B, .27)

    def icing(center, right, sky, size):
        # Work in a local plane so icing sits just proud of the biscuit.
        face = right.cross(sky)
        unit = size * .001

        def at(x, y, z=0):
            return center + (x*right + y*sky + z*face)*unit

        def dot(material, x, y, z, w, h, n=8):
            p = at(x, y, z)
            circle = ring(p, right*(w*unit), sky*(h*unit), n)
            ids = [out.vertex(a) for a in circle]
            tip = out.vertex(p+face*(unit*min(w,h)*.38))
            for i in range(n):
                out.face([ids[i-1], ids[i], tip], material)

        def smile(y, s):
            for sign in (-1, 1):
                dot(cocoa, sign*16*s, y+4*s, .2, s*6.5, s*8.4, 10)
                dot(sugar, sign*16*s-s*1.3, y+7*s, 2.55*s+.45, s*2.25, s*2.25, 6)
                dot(sugar, sign*16*s+s*2, y+2*s, 2.6*s+.4, s*.95, s*.95, 5)
                dot(blush, sign*25*s, y-5*s, .25, s*6, s*3.6)
            rows = []
            for i in range(9):
                t = pi*i/8
                r = 1.25 + .55*sin(t)
                rows.append([out.vertex(at((9+r*j)*cos(t)*s, y-(5+(6+r*j)*sin(t))*s, .6))
                             for j in (-1, 1)])
            for a,b in zip(rows,rows[1:]):
                out.face([a[1],a[0],b[0],b[1]], cocoa, False)
        return at, dot, smile

    # A rolled gilt edge around a luminous border. The top of the crown
    # stays at 1.42 m, including the tilt toward the overhead camera.
    right = polar(.15)
    normal = right.cross(up)*cos(.64) + up*sin(.64)
    sky = normal.cross(right)
    outline = []
    for k in range(10):
        t, r = k*pi/5, 107 if k%2 == 0 else 54
        for d in (-1, 0, 1):
            angle = t + d*(.054 if k%2 == 0 else .12)
            length = r + abs(d)*(4 if k%2 else -5)
            outline.append((-sin(angle)*length, cos(angle)*length))
    profile = [(-13,.76), (-12,.86), (-6,.975), (0,1), (6,.975), (12,.86), (13,.76)]
    peak = max(z*normal.z + scale*y*sky.z for z,scale in profile for _,y in outline)
    origin = up*(1.42-peak*.001)
    out.lathe(Vector(), [(1.15,.016),(1.246,.016),(1.29,.009)], 8, gold)
    fronts = [icing(origin+normal*(sign*.013),right*sign,sky,1) for sign in (1,-1)]
    at = fronts[0][0]
    # Close the bevel with flat faces so their glow stays even.
    layers = [[at(x*k,y*k,z-13) for x,y in outline] for z,k in profile]
    out.skin(layers, lambda j,i: crystal if j in (0,5) else gold, lid=lamp)
    for place,dot,smile in fronts:
        smile(0, 1.24)
        for i in range(5):
            a = i*tau/5
            # A small gilt four-point star in each arm, tipped with light.
            x, y = -sin(a)*62, cos(a)*62
            outline = [place(x-sin(a+k*pi/4)*r, y+cos(a+k*pi/4)*r, .46)
                       for k,r in enumerate((10,3,7,3,10,3,7,3))]
            ids = [out.vertex(q) for q in outline]
            tip = out.vertex(place(x,y,3))
            for k in range(8):
                out.face([ids[k-1],ids[k],tip], gold if k%2 else crystal, False)

    def hanger(index, reach, drop):
        # Hang each sweet between existing lamps. Tilt the hanging thread
        # outward to clear the lower boughs on this particular side.
        p, angle = cord((index+.27)/28)
        radial = polar(angle)
        start = p + radial*(reach*.001) - up*(drop*.001)
        axis = (start-p).normalized()
        tangent = up.cross(radial)
        out.skin([ring(q, tangent*.0017, axis.cross(tangent)*.0017, 4) for q in (p,start)], gold)
        return start, radial, tangent

    def biscuit(index, reach, tilt, buttons):
        top, radial, tangent = hanger(index, reach, 27)
        u, v = tangent*cos(tilt)+up*sin(tilt), up*cos(tilt)-tangent*sin(tilt)
        at, dot, smile = icing(top-v*.033, u, v, 1)
        # Rounded die-cut silhouette with a toasted edge and a piped outline.
        side = [(0,34),(13,31),(24,22),(31,11),(32,-2),(27,-15),(16,-25),
                (28,-25),(48,-18),(56,-22),(59,-31),(56,-40),(34,-52),
                (25,-54),(26,-65),(43,-89),(42,-98),(35,-105),(23,-105),
                (0,-84)]
        path = side[:0:-1]+[(-x,y) for x,y in side[:-1]]
        inset = []
        for i,p in enumerate(path):
            a, b = Vector(path[i-1]), Vector(path[(i+1)%len(path)])
            edge = (Vector(p)-a).normalized()+(b-Vector(p)).normalized()
            inset.append(Vector((-edge.y,edge.x)).normalized())
        def layer(w,z):
            return [at(x+w*d.x, y+w*d.y,z) for (x,y),d in zip(path,inset)]
        out.skin([layer(2,-18),layer(0,-15),layer(0,-4),layer(3,0)],
                 lambda j,i: crust if j<2 else honey, lid=honey)
        # A slightly raised sugar line is visible from glancing angles.
        outer,inner = [[out.vertex(p) for p in layer(w,.43)] for w in (4,7)]
        for i in range(len(path)):
            out.face([outer[i-1],outer[i],inner[i],inner[i-1]],sugar,False)
        smile(3,.74)
        for y in (-51,-68):
            dot(buttons,0,y,.25,5.5,5.5,10)
            dot(sugar,-1.4,y+1.5,2.4,1.5,1.5,5)
        for d in (-1,1):
            dot(cherry,d*10,-34,.4,10,6.8)
            # Piped cuffs and three little sugar pearls on each boot.
            for i in range(3):
                dot(sugar, d*(19+i*4.7), -84-i*3, .4, 2, 2, 6)
            cuff = [out.vertex(at(d*x,y,.42)) for x,y in ((32,-33),(35,-31),(42,-48),(39,-49))]
            out.face(cuff if d<0 else cuff[::-1], sugar, False)
        dot(gold,0,-34,2.4,5,5)

    def peppermint(index, reach, tilt):
        top, radial, tangent = hanger(index, reach, 16)
        u, v = tangent*cos(tilt)+up*sin(tilt), up*cos(tilt)-tangent*sin(tilt)
        # A bent stick with oblique sugar stripes. Displace each sector
        # along the curve so the seam continues across the round hook.
        def point(s, a):
            t = max(0,min(pi,s/20))
            r = 20 + 7.6*cos(a)
            h = (s if s<0 else min(0,20*pi-s))
            return top + (u*(-r*cos(t)) + v*(h+r*sin(t)-20) + radial*(7.6*sin(a)))*.001
        rows = []
        for i in range(19):
            s = i*9 - 91
            rows.append([point(s + (3*sin(a) if i not in (0,18) else 0),a)
                         for a in (tau*j/6 for j in range(6))])
        out.skin(rows, lambda j,i: cherry if j%2 else sugar)

    biscuit(7.52, 53, .12, mint)
    biscuit(2.49, 25, -.13, cherry)
    peppermint(8.48, 49, .24)
    peppermint(13.54, 41, -.31)
    peppermint(19.52, 37, .22)
    peppermint(23.35, 44, -.25)
