"""Enamel lantern on the west bank. Dimensions in millimetres."""
from math import cos, sin, pi

plum, berry, red, coral = 0x481A42, 0x972040, 0xED2D3A, 0xFF5B41
ochre, brass, honey, milk = 0xBD5617, 0xFFAC2F, 0xFFDD56, 0xFFF7BD
ember, flame, amber = 0xFD7122, 0xFF9326, 0xFFC741

# Diffuse swatch to emitted sRGB. Keep the frame, snow and toys dark.
emission = {ember: 0xBC2208, flame: 0xE54805, amber: 0xF8840C,
            honey: 0xFFBE30, milk: 0xFFF4AD}


def lantern(p):
    from outdoor_mesh import X, Y, Z, angles, ring

    base = -607*X-237*Y
    front = X*.5+Y*cos(pi/6)
    side = front.cross(Z)

    def at(z):
        return base+Z*z

    # The skirt is bedded below the snow. The two rolled lips stand
    # proud of the perforated metal face and catch the blue sky light.
    p.lathe(plum, base, [(72,-5),(91,37),(94,45),(92,49)], 16)
    p.lathe(red, base, [(92,49),(94,53),(87,59),(76,68),(75,81)], 16)
    p.lathe(brass, base, [(76,72),(80,74),(80,80),(75,82)], 16)
    p.lathe(berry, base, [(75,82),(0,82)], 16)
    for a in angles(12):
        out = X*cos(a)+Y*sin(a)
        p.loft(plum, [ring(at(64)+out*82, Z*3, out.cross(Z)*6, 6), [at(64)+out*84]])

    # A folded brass star on each of the six panes. The folds are
    # actual relief so the highlights turn with the inspection camera.
    for a in angles(6):
        out = front*cos(a)+side*sin(a)
        edge = out.cross(Z)

        def point(x,z,d=0):
            return at(z)+out*(63+d)+edge*x

        for low, high, tint in [(81,93,ember),(93,105,flame),(105,179,amber),
                                (179,199,flame),(199,211,ember)]:
            p.tile(tint,[point(-37,low),point(-37,high),point(37,high),point(37,low)])
        p.cord(berry,[point(36.4,h) for h in (80,213)],(6,7),6,out)
        p.cord(coral,[point(36.4,h,5) for h in (81,211)],(3,5),4,out)
        rays=[(sin(t),cos(t)) for t in angles(10)]

        def star(r,d):
            return [point(x*s,143+z*s,d) for i,(x,z) in enumerate(rays)
                    for s in [r if i%2==0 else r*.5]]
        p.loft(ochre, [star(33,-.5),star(33,2),star(28,4)])
        facets = star(28,4)
        for i,(v,w) in enumerate(zip(facets, facets[1:]+facets[:1])):
            p.tile(honey if i%2 else milk,[v,w,point(0,143,12)])

    p.lathe(berry,base,[(0,210),(84,210),(90,217),(90,224)],16)
    p.lathe(red,base,[(90,224),(93,230),(87,233),(60,246),(39,271),(0,271)],16)
    p.lathe(brass,base,[(39,267),(43,270),(43,278),(33,280),(0,280)],14)
    for sign in (-1,1):
        p.lathe(plum,at(218),[(13,82),(13,96),(0,96)],10,side*sign)
        p.lathe(brass,at(218),[(8,96),(7,103),(0,105)],10,side*sign)

    # The snow has slipped lower where its overhang is thickest.
    def cap(r,z,sag):
        return [at(z+sag*(.55*cos(3*t)+.45*sin(5*t)))+
                (X*cos(t)+Y*sin(t))*(r-sag*.45*sin(5*t)) for t in angles(20)]
    p.loft(0xC2E5FF,[cap(73,233,3),cap(88,233,7),cap(87,241,6)])
    p.loft(0xF7FCFF,[cap(87,241,6),cap(57,263,3),cap(40,271,0)])

    # Two folded holly leaves pinned to the brass lid. The turned tips
    # keep the underside clear of the conical snow rather than floating.
    sprig = at(281)+front*9
    for sign in (-1,1):
        along = (side*sign+front*.35).normalized()
        across = Z.cross(along)
        ridge = sprig+along*31+Z*11
        for half in (-1,1):
            edge = [sprig+along*x+across*(half*y)+Z*z for x,y,z in
                    [(0,0,0),(14,16,4),(23,10,5),(33,20,4),(40,10,3),
                     (52,12,1),(63,0,-3)]]
            if half>0:
                edge.reverse()
            for v,w in zip(edge,edge[1:]):
                p.tile(0x0B8563 if half>0 else 0x12AE72,[ridge,v,w])
                p.tile(0x105145,[ridge,w,v])
        p.cord(0x9DCB53,[sprig+Z,ridge+Z,sprig+along*60-Z],1.4,4,across)
    for dx,dy,h in [(-11,7,10),(11,7,10),(0,-8,19)]:
        berry_centre = sprig+side*dx+front*dy+Z*h
        p.bead(red,berry_centre,(12,12,12),9,5)
        p.bead(0xFFD3A9,berry_centre+Z*9+front*7,(3,3,2),6,3)

    # The two ends of the wire enter the brass hinge bosses.
    p.cord(plum,[at(218+152*sin(i*pi/14))+side*(90*cos(i*pi/14))
                 for i in range(15)],5.5,6,front)
    p.lathe(berry,at(368),[(0,-32),(10,-32),(12,-25),(12,25),(10,32),(0,32)],10,side)
    for sign in (-1,1):
        p.lathe(brass,at(368),[(12,20),(13,21),(13,25),(11,26)],8,side*sign)
