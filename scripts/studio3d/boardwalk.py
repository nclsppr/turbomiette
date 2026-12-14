"""Painted toy pier on the square's original 840 × 360 mm wooden hump."""
from math import cos, sin
from mathutils import Vector


def make(scene, kit, pail, enamel):
    navy, sky, cream, red, brass, amber, ink = enamel
    x0, y0 = 1550-pail['x']*1.25, 1990-pail['y']*1.25
    oak, crest = 0xDB954C, 0xF1BD71

    def level(x):
        return 45*(1-abs(x)/420)

    def at(x, y, z):
        return Vector((x0+x, y0+y, z))

    def edge(x, y, lift):
        return at(x, y, level(x)+lift)

    def band(color, a, b, y, depth, lift, far=None, artwork=None):
        # Horizontal cuts follow each of the two slopes independently.
        points = [edge(a,y,lift), edge(b,y,lift),
                  edge(b,y+depth,far if far is not None else lift),
                  edge(a,y+depth,far if far is not None else lift)]
        if artwork:
            faces = scene.parts[color][1]
            scene.canopies.setdefault(id(faces), {})[len(faces)] = artwork
        scene.tile(color, points)

    for i in range(12):
        start = -420+i*70
        end = start+70
        a, b = start+1, end-1
        # A timber joint and a narrow sunlit arris. The painted surface
        # stays within 1 mm of the sampled height under the wheels.
        for x in (start, end-1):
            band(0x874425 if x==start else 0xF8C374, x,x+1,-180,360,.66)
        # The two emblems face a driver arriving from the east. Each
        # crosses three boards. Keep the joints visible through the print.
        half = i//6
        stamp = i-2 if half==0 else i-7
        cuts = [-150,-105,0,105,150] if 0<=stamp<3 else [-150,0,150]
        for y, high in zip(cuts,cuts[1:]):
            painted = 0<=stamp<3 and abs(y+high)==105
            def uv(x, across):
                if painted:
                    return ((half+.5+across/210)*.5, (stamp+(x-start)/70)/3)
                u = (across+150)/300
                v = (i%2+(x-start)/70)/2
                return (1-u if (i//2)%2 else u, v)
            band(crest if painted else oak,a,b,y,high-y,.95,
                 artwork=[uv(a,y),uv(b,y),uv(b,high),uv(a,high)])
        for side in (-1,1):
            # Painted end blocks, brass piping and a narrow blue bevel.
            for low, high, color, inner, outer in (
                    (150,155,navy,.92,.92), (155,158,brass,.92,1.23),
                    (158,177,cream if i%2 else red,1.23,1.23),
                    (177,180,navy,1.23,.42)):
                if side<0:
                    inner, outer = outer, inner
                band(color,a,b,low if side>0 else -high,high-low,inner,outer)

    # Small hulls close the empty triangular spaces under the stock plank.
    # The old ramp stays underneath as the fallback for a missing asset.
    for side in (-1,1):
        y = side*178.85
        for a,b in ((-408,0),(0,408)):
            for color,lo,hi in ((navy,0,.17),(sky,.17,.28),(navy,.28,.82),(amber,.82,.89),(navy,.89,1)):
                wall = [at(x,y,level(x)*f) for x,f in [(a,lo),(b,lo),(b,hi),(a,hi)]]
                scene.tile(color,wall if side<0 else wall[::-1])
        for x in (-154,-77,0,77,154):
            radius = 10 if not x else 8.2 if abs(x)<100 else 6.2
            c = at(x,y,.46*level(x))
            def rim(r,d):
                return [c+Vector((-side*r*cos(t),side*d,r*sin(t))) for t in kit['angles'](10)]
            outer, lip, glass = rim(radius,0),rim(.88*radius,.98),rim(.7*radius,.54)
            scene.loft(amber,[outer,lip])
            scene.loft(brass,[lip,glass])
            scene.loft(ink,[glass,[c+Vector((0,side*.48,0))]])
            # A small crescent on the glass, inset inside the brass.
            scene.tile(cream,[c+Vector((-side*radius*u,side*.73,radius*v))
                              for u,v in ((-.23,.2),(.12,.54),(-.35,.38),(-.52,.08))])
