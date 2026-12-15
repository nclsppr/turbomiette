"""Winter wraps with a fox and penguin, stamped snowflakes and double satin bows."""
from math import sin, cos, pi, tau
import runpy
from pathlib import Path
from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).with_name('outdoor_mesh.py')))
sew = runpy.run_path(str(Path(__file__).with_name('parcel_toys.py')))['sew']
X, Y, Z = kit['X'], kit['Y'], kit['Z']
rectangle, ring = kit['soft_rectangle'], kit['ring']

SNOW = 0xFFF9DE
INK = (0x152244, .32, 0)
PINK = 0xFF7E72
ICE = 0xA0F4F4


def oval(x, y, w, h, count=14):
    return [(x + w*cos(t), y + h*sin(t)) for t in kit['angles'](count)]


def star(x, y, radius, tips=5):
    return [(x + cos(t+pi/2)*radius*(.42 if i%2 else 1),
             y + sin(t+pi/2)*radius*(.42 if i%2 else 1))
            for i,t in enumerate(kit['angles'](2*tips))]


def stamp(gift, center, u, v, size):
    """Layered die cuts. Coordinates are local to a motif, heights are in mm."""
    out = u.cross(v)

    def cut(mat, path, level, *, round_edges=False, relief=0):
        if round_edges:
            path = [(.75*x+.25*j, .75*y+.25*k)
                    for i,(x,y) in enumerate(path) for j,k in (path[i-1], path[(i+1)%len(path)])]
        if sum(x*b - y*a for (x,y),(a,b) in zip(path, path[1:]+path[:1])) < 0:
            path = path[::-1]
        rim = [center + size*(u*x + v*y) + out*level for x,y in path]
        if relief:
            base = [p - out*relief for p in rim]
            # Roll the paper edge. Limit the inset to preserve the tips of ears
            # and the forks of a snowflake even on the smaller box.
            bevel = []
            for i,p in enumerate(rim):
                a, b = p - rim[i-1], rim[(i+1)%len(rim)] - p
                inward = out.cross(a.normalized() + b.normalized()).normalized()
                bevel.append(p + inward*min(.27*a.length, .27*b.length, .88*relief))
            # A single sloping edge on the embossed paper keeps the raised
            # silhouettes and frees the second ring for the felt figures.
            gift.loft(mat, [base, bevel])
            rim = bevel
        gift.tile(mat, rim)
    return cut


def mascot(cut, fox, foil):
    # Both inhabitants of the winter garden wear a scarf with two narrow stripes.
    scarf = 0x00CAB6 if fox else 0xED3652
    cut(scarf, [(-.12,-.48),(.24,-.42),(.61,-.8),(.32,-.98)], 1.25, round_edges=True, relief=1.3)
    for x,y in ((.225,-.813),(.277,-.869)):
        cut(foil, [(x,y),(x+.024,y-.026),(x+.209,y+.09),(x+.185,y+.116)], 1.58)
    cut(scarf, [(-.65,-.4),(.65,-.4),(.62,-.65),(0,-.75),(-.62,-.65)], 1.86, round_edges=True, relief=1.94)

    if fox:
        ginger = 0xFF8F31
        # Tufts and inner ears are cut from the same folded ginger paper.
        half = [(0,.56),(.36,.5),(.77,.88),(.81,.23),(.75,.05),(.97,.04),
                (.83,-.13),(.96,-.14),(.62,-.43),(.14,-.61),(0,-.6)]
        cut(ginger, half + [(-x,y) for x,y in half[-2:0:-1]], 2.1, round_edges=True, relief=2.2)
        for side in (-1,1):
            cut(0xB63730, [(x*side,y) for x,y in [(.45,.41),(.7,.68),(.72,.15)]], 2.35, round_edges=True)
        cheeks = [(0,-.28),(.32,.01),(.75,.1),(.9,.03),(.77,-.12),(.91,-.13),
                  (.51,-.45),(.09,-.61),(0,-.59)]
        cut(SNOW, cheeks + [(-x,y) for x,y in cheeks[-2:0:-1]], 2.75, round_edges=True, relief=.8)
        cut(INK, [(-.16,-.225),(.16,-.225),(0,-.41)], 3.45, round_edges=True, relief=.85)
        for side in (-1,1):
            smile = [(0,-.32),(.1,-.41),(.2,-.36),(.13,-.46),(.06,-.46),(0,-.4)]
            cut(INK, [(x*side,y) for x,y in smile], 3.15, round_edges=True)
    else:
        cut(INK, oval(0,0,.78,.68,30), 2.05, relief=2.15)
        half = [(0,.16),(.15,.37),(.43,.35),(.69,.04),(.64,-.33),(.29,-.58),(0,-.59)]
        cut(SNOW, half + [(-x,y) for x,y in half[-2:0:-1]], 2.65, round_edges=True, relief=.7)
        cut(0xEF661E, [(0,-.14),(.22,-.24),(0,-.43),(-.22,-.24)], 3.34, round_edges=True, relief=.83)
        cut(0xFFBF36, [(-.16,-.24),(0,-.115),(.16,-.24),(0,-.31)], 3.52, round_edges=True)
        # Woolly hat, cuff and pompom.
        cut(scarf, [(-.77,.33),(-.62,.76),(-.29,.89),(.21,.82),(.65,.51),(.71,.19)],
            2.28, round_edges=True, relief=2.4)
        cut(foil, [(-.65,.6),(-.29,.68),(.11,.65),(.58,.48),(.6,.4),(.1,.56),(-.27,.6),(-.67,.52)], 2.55)
        cut(PINK, [(-.84,.37),(-.37,.54),(.25,.49),(.78,.24),(.75,.05),(.23,.28),(-.39,.31),(-.82,.16)],
            2.98, round_edges=True, relief=.78)
        for i in range(-4,5):
            x = i*.16
            y = .39-.31*x*x-.09*x
            cut(0xFFA06A, [(x-.027,y-.07),(x-.02,y+.055),(x+.027,y+.05),(x+.02,y-.07)], 3.2)
        cut(SNOW, oval(-.5,.8,.16,.16), 3.24, relief=1.25)
    for side in (-1,1):
        x = side*.33
        y = .035 if fox else -.04
        cut(INK, oval(x,y,.108,.128), 3.54, relief=1.5)
        cut(0xFFFFFF, oval(x-.026,y+.04,.037,.042,10), 3.86)
        cut(ICE, oval(x+.036,y-.058,.017,.018,7), 3.86)
        cut(PINK, oval(side*.48,-.215,.119,.064,10), 3.14)


def snowflake(cut, foil):
    # Six double barbs and a raised faceted star at the heart.
    for angle in kit['angles'](6):
        c,s = cos(angle), sin(angle)
        half = [(.05,.11),(.05,.37),(.2,.5),(.14,.56),(.05,.48),
                (.05,.6),(.26,.76),(.19,.83),(.05,.72),(.05,.89)]
        path = half + [(0,1)] + [(-x,y) for x,y in half[::-1]]
        cut(ICE, [(c*x-s*y, c*y+s*x) for x,y in path], 1.55, relief=1.62)
        cut(SNOW, oval(.6*c,.6*s,.056,.056,8), .65)
    cut(foil, star(0,0,.43,6), 2.58, relief=1.2)
    cut(SNOW, oval(0,0,.12,.12,8), 2.87)


def wrap(gift, fox, w, d, h, band, foil):
    # Orient each print towards the driver. The bow and ribbon keep a clear gutter.
    for index,(u,v,a,b) in enumerate(((X,-Y,w,d),(Y,X,d,w),(-X,Y,w,d),(-Y,-X,d,w))):
        size = min((a-band)*.41, (h-24)*.36)
        paper = v*(b-3) + Z*((h-20)*.5)
        pos = (a+band)*.5
        mascot(stamp(gift, paper - u*pos, u, Z, size), fox, foil)
        snowflake(stamp(gift, paper + u*pos, u, Z, size*.87), foil)
        cut = stamp(gift, paper, u, Z, 1)
        # A staggered border of foil stars around the two motifs.
        for side in (-1,1):
            for row in (-1,1):
                for i in range(3):
                    radius = size*(.13 if (i+index)%2 == 0 else .068)
                    x = side*(pos+(i-1)*(a-band)*.29)
                    cut(foil, star(x, row*(h-20)*.385, radius), .42)
        lid = stamp(gift, v*b + Z*(h-9.5), u, Z, 1)
        for side in (-1,1):
            lid(foil, [(side*x,y) for x,y in [(band,-1),(a-4,-1),(a-4,1),(band,1)]], .35)
    # Keep the paper mascot on all four sides. Its felt twin sits on the lid.
    size = min(w-band,d-band)*.35
    sew(gift, kit, fox, X*(-w*.61) - Y*(d*.57) + Z*h, .90 if fox else .64, foil)
    snowflake(stamp(gift, X*(w*.66) + Y*(d*.62) + Z*h, X,Y,size), foil)
    cut = stamp(gift, Z*h, X,Y,1)
    for x,y,r in [(-.7,.66,.34),(-.41,.78,.18),(-.81,.38,.14),(.81,-.34,.19),(.37,-.83,.14)]:
        cut(foil, star(w*x,d*y,r*size), .42)


def build(name, width, depth, paper, lid, ribbon, trim):
    gift = kit['Set'](name)
    w, d, h = width / 2, depth / 2, width * .61
    band = width * .064
    foil = (trim,.28,.45)

    def parcel(mat, center, a, b, height, fillet, u=X, v=Y, axis=Z):
        def loop(offset, z):
            return [center + u*x + v*y + axis*z for x,y in rectangle(
                a-offset,b-offset,max(.2,fillet-offset),1 if fillet <= 1 else 4)]
        r = fillet*.85
        gift.loft(mat, [[center], loop(r,0), loop(.21*r,.18*r), loop(0,r),
                        loop(0,height-r), loop(.21*r,height-.18*r),
                        loop(r,height), [center+axis*height]])

    parcel(paper,Vector(),w-3,d-3,h-14,6)
    parcel(lid,Z*(h-19),w,d,19,4)
    wrap(gift, name == 'ribbon', w, d, h, band, foil)
    for i,(u,v,a,b) in enumerate([(X,Y,w,d),(Y,-X,d,w)]):
        # Continuous ribbon across the lid and down opposite sides.
        parcel(ribbon, Z*(h+.2+2.6*i), a+.75, band, 2.45, 1, u,v,Z)
        for side in (-1,1):
            parcel(ribbon,u*(a+.06)*side+Z*.8,1.52,band,h+1+2.4*i,1,u,v,Z)
            for edge in (-1,1):
                delta = v*(band-3)*edge
                gift.cord(foil,[delta+u*(a+1.65)*side+Z*3,delta+u*(a+1.65)*side+Z*(h-2),
                                delta+u*(a-2)*side+Z*(h+2.9+2.6*i),delta+Z*(h+2.9+2.6*i)],.78,5,v)
    for i in range(4):
        # Hollow loops. Tilt the four bands individually and roll their rims.
        t = i*pi/2+.38
        vec, perp = X*cos(t)+Y*sin(t), Y*cos(t)-X*sin(t)
        start = Z*(h+9)
        curve = []
        for j in range(21):
            a = tau*j/20
            arm = w*(.22-.045*(i%2))*(1-cos(a))
            rise = .5*arm + .088*w*sin(a)
            curve.append(start+vec*arm+perp*(sin(a)*.04*w)+Z*(7+rise))
        sections = []
        for j,c in enumerate(curve[:-1]):
            tangent = (curve[j+1]-curve[j-1 if j else 19]).normalized()
            across = (perp+.15*Z*cos(tau*j/20)).normalized()
            sections.append(ring(c,across*(band*.69),tangent.cross(across)*1.6,8))
        gift.loft(ribbon,sections,True)
        for j in [0,4]:
            gift.cord(foil,[row[j] for row in sections],.82,5,perp,True)
    gift.bead(foil,Z*(h+23),(17,16,15),12,8)
    # A die-cut tag with a brass eyelet, folded holly leaves and glossy berries.
    p = Vector((w*.49,-d*.56,h))
    u,v = X*.8-Y*.6,Y*.8+X*.6
    tag = stamp(gift,p,u,v,1)
    tag(foil, [(-31,-8),(-22,-18),(30,-18),(30,18),(-22,18),(-31,8)], 1.22, relief=1.35)
    tag(SNOW, [(-29,-7),(-21,-16),(28,-16),(28,16),(-21,16),(-29,7)], 1.6, relief=.5)
    tag(foil, oval(-21,0,5,5), 2.45, relief=1.05)
    tag(INK, oval(-21,0,2.4,2.4), 2.66)
    gift.cord(foil,[Z*(h+22), X*30-Y*27+Z*(h+11),p-u*21+Z*2],1.2,6)
    for sign in (-1,1):
        origin = p + u*2 + Z*1.63
        along = u*.78 + v*(sign*.63)
        across = Z.cross(along)
        leaf = [origin + along*x + across*y for x,y in
                [(0,0),(4,-6),(10,-4),(15,-6),(16,-3),(21,0),(16,3),(15,6),(10,4),(4,6)]]
        vein = origin + along*10 + Z*3.2
        for i,a in enumerate(leaf):
            gift.tile(0x008267 if i<5 else 0x4DC46B,[a,leaf[(i+1)%len(leaf)],vein])
    for t in kit['angles'](3):
        gift.bead((0xE43247,.34,0),p+Z*4.1+u*(2+4*sin(t))+v*4*cos(t),(4.3,4.3,3.6),10,5)
    # Keep all new ornament within the former footprint and bow height.
    for vertices,_ in gift.batches():
        for p in vertices:
            assert abs(p.x) <= w+2.5 and abs(p.y) <= d+2.5 and 0 <= p.z <= h+w*.43
    gift.save()


build('ribbon',340,250,0xA01E43,0xDE3052,(0xFFBC38,.33,.13),0xFFF0A3)
build('square',210,220,0x0F777C,0x1CA1A1,(0xFE6340,.37,0),0xFFE88E)
