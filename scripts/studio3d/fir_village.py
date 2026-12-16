"""Small garden neighbours for the Christmas fir, dimensions in mm."""
from math import cos, sin, pi


def owlet(part, front, up, ring, paints):
    """A tiny lookout tucked into the north knot, facing the ice."""
    wood, cedar, amber, ink, snow, scarlet, gold = paints
    right = up.cross(front)

    def at(x, z, d):
        return (right*x + up*(122+z) + front*d)*.001

    def pad(x, z, w, h, profile, colour, n=8):
        part.skin([ring(at(x,z,d),right*(w*r*.001),up*(h*r*.001),n)
                   for d,r in profile], colour, open_base=True)

    # Rolled bark, a light inner bevel and a pocket of shadow.
    pad(0,0,32,39,[(74,1),(98,.92),(105,.78),(103,.71),(101,0)],
        lambda j,i: (wood,cedar,amber,ink)[j],12)
    # A little drift straddles the sill and meets the two feet at -22 mm.
    part.skin([ring(at(x,-26,103),front*(r*.007),-up*(r*.0046),6)
               for x,r in [(-17,0),(-9,.94),(7,1),(17,0)]],snow)
    pad(0,-6,14,16,[(101,1),(107,.83),(109,0)],snow,10)
    pad(0,5,18,15,[(100,1),(107,.91),(109,0)],amber,12)
    for s in (-1,1):
        # The two facial discs form a heart beneath the brow.
        pad(s*7.2,5,9.1,9.9,[(106,1),(109,.82),(110,0)],snow,10)
        pad(s*7.2,6,3.6,4.7,[(109,1),(111,.84),(111.7,0)],ink)
        pad(s*7.2-1,7.8,1.12,1.25,[(111.35,1),(111.9,0)],snow,6)
        pad(s*11.4,.8,2.25,1.45,[(109.4,1),(110.2,0)],scarlet,7)
        pad(s*12.5,-10,4.5,7,[(101,1),(107,.8),(109,0)],cedar,7)
        pad(s*6,-20,4.2,3.1,[(101,1),(106,.84),(109,0)],gold,7)
        part.skin([ring(at(s*12,14,103),right*.005,-front*.0038,7),
                   [at(s*16.5,22,103)]],amber,open_base=True)
    # Creased beak and a folded cherry-red scarf.
    part.skin([[at(x,z,109) for x,z in [(0,5),(-3,2),(0,-2),(3,2)]],
               [at(0,2,114)]],gold,False,open_base=True)
    pad(0,-6,13,3.2,[(105,1),(109,.93),(110,0)],scarlet,10)
    star = [at(6+r*cos(a*pi/5),-6+r*sin(a*pi/5),110)
            for a in range(10) for r in [1.2 if a%2 else 2.8]]
    part.skin([star,[at(6,-6,111.5)]],gold,False,open_base=True)


def lodge(part, polar, up, ring, paints):
    wood, cedar, gilt, scarlet, teal, lamp, snow = paints
    # The original snow collar ends at 115 mm. Let the mouldings follow
    # that cylinder so the door and the shutter stay clear of the tyres.
    for angle, entrance in ((-.77, True), (3.28, False)):
        front = polar(angle)
        right = up.cross(front)

        def at(x, z, depth):
            return (right*x + up*z + front*depth)*.001

        def circle(width, depth):
            return ring(at(0, 86, depth), right*(width*.001), up*(width*.001), 16)

        if not entrance:
            part.skin([circle(w,d) for w,d in
                       [(39,72),(40,101),(37,106),(31,107),(28,104),(27,103)]],
                      lambda j,i: (wood,cedar,teal,gilt,wood)[j], lid=lamp, open_base=True)
            # A cruciform sash casts a small shadow on the warm pane.
            for x,z in ((30,0),(0,30)):
                part.skin([ring(at(s*x,86+s*z,104), front*.003,
                                (right*z-up*x).normalized()*.003, 5)
                           for s in (-1,1)], cedar, open_base=True, open_top=True)
            # Paper cut-outs, like the two lit windows in the garden chalet.
            # A kitten peers over the sill, its curved tail in the next pane.
            def paper(points, depth=103.5, paint=wood):
                if sum(x*z1-z*x1 for (x,z),(x1,z1) in zip(points,points[1:]+points[:1]))<0:
                    points = points[::-1]
                xy = [at(x,86+z,depth) for x,z in points]
                part.face([part.vertex(p) for p in xy], paint, False)

            paper([(-21,-25),(-16,-19),(-18,-16),(-19,-6),(-14,-10),
                   (-10,-10),(-5,-6),(-6,-16),(-8,-19),(-4,-26)])
            paper([(-6,-28),(-10,-21),(-4,-18),(3,-19),(7,-21),(10,-20),
                   (11,-18),(10,-12),(13,-9),(16,-11),(13,-15),(14,-20),(9,-25)],103.6)
            for x in (-15,-10):
                paper([(x-1.1,-14),(x,-15.2),(x+1.1,-14),(x,-12.8)],104,lamp)
            for x,z,r in ((-11,12,6),(9,16,4),(17,8,3)):
                paper([(x+cos(k*pi/4)*(r if k%2==0 else .32*r),
                        z+sin(k*pi/4)*(r if k%2==0 else .32*r)) for k in range(8)],
                      paint=cedar)
            continue

        def arch(w, depth, base):
            return ([at(-w,base,depth),at(w,base,depth)] +
                    [at(w*cos(k*pi/12),95+w*sin(k*pi/12),depth) for k in range(13)])

        part.skin([arch(w,d,b) for w,d,b in
                   [(43,67,12),(43,101,12),(40,105,15),(35,107,18),(33,105,19)]],
                  lambda j,i: (wood,cedar,gilt,wood)[j], lid=scarlet, open_base=True)
        # A tiny lit star above a brass letter slot and a turned handle.
        outline = [at(0,102,106)+(up*cos(k*pi/5)-right*sin(k*pi/5))*(.023 if k%2==0 else .011)
                   for k in range(10)]
        part.skin([[at(0,102,103)],outline,[at(0,102,109)]], lamp, False)
        for w,h,z in ((19,4,68),(16,1.7,67)):
            d = 106 if w==19 else 107
            part.skin([[at(s*w,z+t*h,d) for s,t in [(-1,-1),(1,-1),(1,1),(-1,1)]],
                       [at(0,z,d+.7)]], gilt if w==19 else wood, False, open_base=True)
        part.skin([ring(at(24,82,d), right*(w*.001), up*(w*.001), 8)
                   for w,d in [(5,104),(6,108),(0,112)]], gilt, open_base=True)
        # A rolled lip of snow along the semicircular lintel.
        rows = []
        for i in range(11):
            a = pi*(i+1)/12
            radial = right*cos(a)+up*sin(a)
            p = at(0,95,97)+radial*.043
            size = (sin(a)**.5)*(.009+.002*sin(4*a))
            rows.append(ring(p, radial*size, -front*(1.4*size), 6) if i not in (0,10) else [p])
        part.skin(rows, snow)


def animal(part, index, center, radius, front, up, ring, paints):
    """Projecting beaks, muzzle and ears on the three painted baubles."""
    honey, cocoa, vanilla, chestnut, ink, light = paints
    right = up.cross(front)
    def at(x, z, d):
        return center+(right*x+up*z+front*d)*radius

    # The eyes sit on the facets adjacent to the equator, not on a
    # theoretical sphere. Align the rim to the actual nine-sided globe.
    for sign in (-1, 1):
        angle = sign*2*pi/9
        side = right*cos(angle)-front*sin(angle)
        radial = front*cos(angle)+right*sin(angle)
        slope = cos(pi/9)*(1-cos(pi/6))/(1.02*sin(pi/6))
        normal = (radial+up*slope).normalized()
        vertical = normal.cross(side)
        depth = (cos(pi/9)-.16*slope-sign*.434*sin(angle))/cos(angle)
        eye = at(sign*.434,.16,depth)
        # One convex ellipse and a highlight facing the same key light.
        def dot(origin, width, height, lift, color, n):
            part.skin([ring(origin,side*(width*radius),vertical*(height*radius),n),
                       [origin+normal*(lift*radius)]], color, open_base=True)
        dot(eye-normal*(.002*radius), .155,.159,.061,ink,12)
        dot(eye+(-side*.045+vertical*.054+normal*.054)*radius, .046,.046,.008,light,7)

    if index == 6:
        for sign in (-1, 1):
            tip = at(sign*.77,1.10,.29)
            part.skin([ring(at(sign*.51,.61,.23), right*.30*radius, -front*.30*radius, 7),
                       ring(at(sign*.63,.86,.26), right*.18*radius, -front*.18*radius, 7),
                       [tip]], chestnut, open_base=True)
            patch = [at(sign*x,z,d) for x,z,d in ((.5,.76,.53),(.71,.76,.53),(.73,1.02,.40))]
            part.skin([patch[::sign],
                       [at(sign*.65,.85,.5)]], vanilla, False, open_base=True)
        part.skin([ring(at(0,-.19,d), right*w*radius, up*h*radius, 9)
                   for w,h,d in [(.37,.24,.81),(.22,.15,1.07),(.14,.10,1.12),(0,0,1.17)]],
                  lambda j,i: vanilla if j==0 else cocoa, open_base=True)
    else:
        part.skin([ring(at(0,z,d), right*w*radius, up*h*radius, 8)
                   for w,h,z,d in [(.25,.135,-.06,.87),(.19,.11,-.075,1.02),(0,0,-.13,1.28)]],
                  lambda j,i: honey if i<4 else chestnut, open_base=True)
