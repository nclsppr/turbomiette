"""Lisière du pique-nique. The logs enclose a 3700 × 2700 mm clearing."""
from contextlib import nullcontext
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, ring, angles, axis_frame
from foliage import tuft, frond

scene = Set('forest-edge')
rng = Random(50126)
pick, uniform = rng.choice, rng.uniform
sides = [
    (X*0, X, -Y, 3700),
    (X*3700, Y, X, 2700),
    (X*3700+Y*2700, -X, Y, 3700),
    (Y*2700, -Y, -X, 2700)
]

grass = [0x597D3B, 0x7FA941, 0xB9CC51, 0x9DBD49, 0x56894C]
shade = [0x28594A, 0x376948, 0x4D7B3F]
sun = [0x619343, 0x89AD42, 0xACC448]
cream = 0xFFF0C7
honey = 0xE2B474


def unit(a):
    return X*cos(a) + Y*sin(a)


def stalk(color, points, radius, sides):
    # Both ends are buried in the adjacent pieces.
    u,v,_ = axis_frame(points[-1]-points[0])
    scene.loft(color,[ring(p,u*radius,v*radius,sides) for p in points])


def bank():
    """Continuous contours. A shallow hollow lets the existing tufts show."""
    sections = [[] for _ in range(6)]
    for origin, along, out, length in sides:
        count = round(length/165)
        for i in range(count):
            p = origin + along * (length*i/count)
            # Miter the contours and carry the hollows around the corners.
            direction = out + along * (2*i/count-1)
            for section, (depth, low, high) in zip(sections, (
                (30,-80,-80), (72,-47,-26), (220,-39,8),
                (460,25,156), (910,23,240), (1650,-100,-90)
            )):
                # Vary individual depths to avoid concentric stripes when
                # looking across the clearing from the chase camera.
                sway = .16*sin(2*tau*i/count+depth) + .09*sin(11*tau*i/count-depth)
                section.append(p+direction*(depth*(1+sway))+Z*uniform(low, high))

    # From the outside in, CCW rings give upward normals.
    for i, mat in enumerate((0x78593C, 0x709445, 0x628540, 0x49713E, 0x396549)):
        scene.loft(mat, [sections[i+1], sections[i]])


def grasses(p, height):
    # Curved blades with a folded midrib visible from either side.
    for a in angles(6):
        d = unit(a+uniform(-.27,.27))
        h = height*uniform(.55,1.15)
        u = Z.cross(d)*(.095*h)
        mid = p + (d*.2+Z*.56)*h
        scene.loft(pick(grass), [[p], [mid+u, mid-d*.066*h, mid-u],
                                 [p+(Z+d*uniform(.35,.8))*h]])


def fern(p, h):
    # Compound leaves. Separate leaflets leave slivers of daylight.
    phase = uniform(0,tau)
    for i in range(3):
        d = unit(phase+i*tau/3)
        v = Z.cross(d)
        scale = h*uniform(.78,1.16)
        def stem(t):
            return p + (d*t*t*.87+Z*t*(1.9-t))*scale
        stalk(0x9BBB53,[stem(t) for t in (0,.25,.5,.75,1)],scale*.019,3)
        for j in range(5):
            t = .26+.151*j
            root = stem(t)
            forward = (stem(t+.1)-root).normalized()
            for sign in (-1,1):
                tip = root + (forward*.17+v*sign*(.31-.042*j)+Z*.04)*scale
                w = forward*(.085-.006*j)*scale*sign
                mid = root.lerp(tip,.43)
                scene.loft((0x478343,0x679F3F,0x86B744)[j//2],
                           [[root],[mid-w, mid+Z*(.035*scale), mid+w],[tip]])
        scene.bead(0x86B744,stem(1),(.065*scale,.04*scale,.14*scale),4,2,d)


def toadstool(p, h, color, tilt):
    u,v,n = axis_frame(Z+tilt)
    a = 12 if h>160 else 9
    def profile(mat, points):
        scene.lathe(mat,p,[(r*h,z*h) for r,z in points],a,n)
    profile(cream,[(.19,0),(.16,.27),(.105,.5),(.145,.71)])
    profile(honey,[(.105,.57),(.215,.63),(.45,.658),(.49,.693)])
    profile(color,[(.445,.671),(.49,.69),(.46,.79),(.34,.955),(.17,1.037),(0,1.06)])
    # Raised sugar spots follow the cap, including the ones on its shoulder.
    for j,t in enumerate(angles(7 if a==12 else 4)):
        ray = u*cos(t)+v*sin(t)
        r,z,slope = (.216,1.015,.48) if j%2 else (.391,.882,1.36)
        center = p+(n*z+ray*r)*h
        size = h*uniform(.047,.079)
        scene.lathe(cream,center,[(size,-.009*h),(size*.89,.014*h),(0,.022*h)],
                    6, n+ray*slope)
    scene.bead(cream,p+n*1.058*h,(.079*h,.079*h,.022*h),7,2,n)


def flower(p, h, face, color):
    # Face the flowers partly toward the driver, partly to the sunlight.
    top = p + (face*uniform(-.28,.26)+Z)*h
    stalk(grass[0],[p,p.lerp(top,.57)+face*9,top],h*.017,3)
    root = p.lerp(top,.57)+face*9
    turn = 1 if h>180 else -1
    side = Z.cross(face).normalized() * turn
    mid = root+(side*.14+Z*.13)*h
    width = face*.072*h*turn
    scene.loft(0x478343,[[root], [mid-width,mid+Z*.042*h,mid+width],
                        [root+(side*.3+Z*.195)*h]])
    u,v,n = axis_frame(face+Z*uniform(.4,1.35))
    for t in angles(6):
        ray = u*cos(t)+v*sin(t)
        width = n.cross(ray)*h*.082
        mid = top+ray*h*.176+n*h*.017
        # A rounded lip catches light as the driver passes.
        scene.loft(color, [[top],
                           [mid+width,mid+width*.7+ray*h*.055+n*h*.04,
                            mid+n*h*.053,mid-width*.7+ray*h*.055+n*h*.04,
                            mid-width,mid-n*h*.037],
                           [top+(ray*.256+n*.045)*h]])
    scene.bead(0xFFC038, top+n*h*.034, (.104*h,.104*h,.068*h),7,3,n)


def birch(p, h, lean, pivot=None):
    """Ivory bark interrupted by small dark lenticels and warm branch forks."""
    axis = Z+lean
    bark = 0xEAD7AB
    trunk = ((0,.119), (.22,.067), (.66,.051), (.94,.037))
    scene.loft(bark, [ring(p+axis*h*t, X*r*h, Y*r*h, 8) for t,r in trunk])
    for a in angles(4):
        d = unit(a)
        mid = p+(d*.095+Z*.066)*h
        scene.loft(0xB3906E,[[p+d*h*.026],
                             ring(mid,Z.cross(d)*h*.041,Z*h*.06,4),
                             [p+d*h*.219]])

    def on_bark(t, a):
        # Follow the real taper and wrap at the trunk's octagonal ridges.
        (t0, r0), (t1, r1) = trunk[:2] if t < .22 else trunk[1:3]
        radius = r0 + (r1-r0)*(t-t0)/(t1-t0)
        return p + (axis*t + unit(a)*(radius+.00065))*h

    for i in range(8):
        t = .19 + i*.061
        a = round(i*2.35/(tau/8)) * (tau/8)
        span = uniform(.43,.88)
        pigment = pick([0x79594A,0x957664])
        edge = on_bark(t, a)
        for sign in (-1, 1):
            width = span*(.95 if (i+sign)%3 else .59)
            side = edge.lerp(on_bark(t, a+sign*tau/8), width)
            rise = .004*sin(i*3.7)*sign
            strip = [on_bark(t-.007, a), side+Z*h*(rise-.003),
                     side+Z*h*(rise+.005), on_bark(t+.01, a)]
            scene.tile(pigment, strip if sign > 0 else strip[::-1])
    phase = uniform(0,tau)
    # The branches pivot at the trunk, below the first fork.
    with scene.pivot(pivot, p+axis*h*.5) if pivot else nullcontext():
        for j in range(3):
            ray = unit(phase+j*tau/3)
            center = p+(axis*(.72+j*.087)+ray*.181)*h
            stalk(bark, [p+axis*h*(.5+j*.084), center], h*.029, 5)
            # Offset clusters instead of a continuous horizontal band of shade.
            low = center+(Z.cross(ray)*.113-Z*.064)*h
            angle = phase + j*tau/3
            tuft(scene, shade[j], low, (h*.17, h*.154, h*.148), angle, 6)
            tuft(scene, sun[j], center, (h*.206, h*.194, h*.179), angle+1.4, 7, full=True)
            # Let the ends droop below the skirt where a driver sees them.
            outward = unit(angle-.82)
            frond(scene, low + (outward*.081 - Z*.079)*h, outward, .16*h,
                  -.88, (sun[0], sun[1], sun[j]))
            # A drooping lower bough on the open side of the fork.
            if j == 0:
                toward = (X*(1850-p.x) + Y*(1350-p.y)).normalized()
                bud = low + (toward*.078 - Z*.092)*h
                tuft(scene, shade[2], bud, (h*.111,h*.104,h*.093), angle+2.5, 6)
                frond(scene, bud+(toward*.054-Z*.041)*h, toward, .128*h,
                      -.93, (sun[0],sun[1],sun[0]), spray=True)
        tuft(scene, sun[1], p+axis*h, (h*.229, h*.221, h*.197), phase, 7, full=True)


def grove():
    # Keep the south canopy far enough back for the raised race camera.
    # The two northern rows are modelled separately in forest_grove.py.
    for x,y,h in ((-1170,90,1750),(-835,900,1280),(-1260,2170,1890),
                  (4710,-15,1540),(5170,1140,1810),(4490,2460,1380),
                  (640,-1220,1690),(2220,-1120,1390),(3350,-1550,1830)):
        pivot = 'LiveBreezeB' if (x,y) == (2220,-1120) else None
        birch(Vector((x,y,-59)), h, unit(uniform(0,tau))*.079, pivot)
    for origin, along, out, length in sides:
        for i in range(9):
            p = origin + along*uniform(-420,length+420) + out*uniform(775,1430)
            h = uniform(165,438)
            phase = h*.031
            lower = p+Z*80
            upper = lower + (Z*.46 + along*.6)*h
            # The lower layer is mostly buried in the grass bank. Spend
            # the extra detail on the sunlit crowns and the tallest bushes.
            tuft(scene, pick(shade), lower, (h*1.46, h*1.22, h), phase, 5)
            tuft(scene, pick(sun), upper, (h, h*.9, h*.76), phase+.9)
            if h < 319:
                continue
            face = (-out + along*.61*sin(phase)).normalized()
            frond(scene, upper + face*h*.56, face, h*.99, .54*cos(phase),
                  (sun[1], sun[2], sun[0]))


def border():
    # Deliberately different visual rhythm along each log line.
    # Along each edge, positions are measured from the preceding corner.
    clusters = (
        [(345,194), (2290,215)],
        [(860,241), (2100,163)],
        [(310,224), (1810,181), (3260,229)],
        [(560,205), (2070,187)]
    )
    for k,(origin, along, out, length) in enumerate(sides):
        def place(s, d, z=-42):
            return origin + along*s + out*d + Z*z
        for s,h in clusters[k]:
            red, orange = [0xDC4330,0xB92938,0xDF5235], [0xF47D23,0xFFAB32]
            sign = 1 if s < 1200 else -1
            toadstool(place(s,165),h,red[s%3],along*(sign*.11)-out*.09)
            toadstool(place(s-h*.63*sign,112),h*.61,orange[s%2],-along*(sign*.19))
            for j in range(3):
                size = h*(.75-.11*j)
                scene.bead(sun[j],place(s+(j-1)*143,378-32*j,39),
                           (size,size*.85,size*.79),6,4)
        for i in range(18):
            s = (i+uniform(.1,.87))*length/18
            grasses(place(s,uniform(139,255)),uniform(90,170))
        for fraction in ((.24,.46,.91),(.089,.49,.93),(.27,.62,.75),(.055,.37,.58))[k]:
            s = fraction*length
            fern(place(s,226),uniform(142,191))
            for j in range(2):
                size = uniform(46,102)
                scene.bead(pick([0x847563,0xA29B81,0xA08A6F]),place(s+165+j*72,202-j*72,-12),
                           (size,size*.83,size*.67),7,3)
        for fraction in ((.34,.83),(.2,.62),(.16,.79),(.481,.887))[k]:
            s = fraction*length
            color = pick([0xF494C1,0xF7BE52,0x909AFA])
            flower(place(s,151),uniform(202,257),-out,color)
            flower(place(s+105,129),uniform(136,181),-out-along*.42,color)
            flower(place(s-97,191),uniform(144,225),-out+along*.33,0xFFF5DC)


bank()
grove()
border()
# Leave a margin for the projection of the south edge at race camera pitch.
for vertices, _ in scene.batches():
    for v in vertices:
        if 0 <= v.x <= 3700:
            assert v.y > 2700 or v.y + max(0, .268*v.z) < 0, v
scene.save()
