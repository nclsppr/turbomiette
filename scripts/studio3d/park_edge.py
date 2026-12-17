"""Layers outside the square, in Core millimetres. No changes to the playable sand."""
from contextlib import nullcontext
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from duck_pond import duck_pond
from foliage import frond, tuft
from outdoor_mesh import Set, X, Y, Z, ring, angles, axis_frame
from pinwheel_faces import medallion, folded_paper

parts = Set('park-edge')
rng = Random(2138)
pick, vary = rng.choice, rng.uniform
lawn = -59
centre = Vector((1600, 1200, 0))

# Cool shadows, sunlit tips. Keep the most saturated colours on the little toys.
greens = (0x246956, 0x338261, 0x4C9759, 0x79B351, 0xABCA54)
moss = (0x699947, 0x92AC4B, 0x889E42)
stones = (0xC3936D, 0xCBA886, 0xE2C49A, 0xAC8972)
wood = (0x744237, 0x91543D, 0xAA6944)
cream, saffron, apricot, pink = 0xFFF9DC, 0xFFCA32, 0xFF813B, 0xF34869
# Match the yellow enamel of the other toys. Both fixed axles and
# retaining buttons share the existing enamel batch with the pond.
yellow_hub = (0xFFBB42, .32, 0)


def base(x, y):
    return Vector((x, y, lawn))


def heading(angle):
    return X*cos(angle) + Y*sin(angle)


def hummock(mat, p, a, b, h):
    """Shallow asymmetrical hummocks break up the repeating lawn under the beds."""
    phase = vary(0, tau)
    outline = [X*a*cos(t)*vary(.81, 1.12) + Y*b*sin(t)*vary(.84, 1.12)
               for t in angles(12)]
    # Keep the four extremes and four shoulders under the plants. Sample
    # all twelve first so the other beds keep their original seeds.
    outline = [point for i, point in enumerate(outline) if i % 3 != 1]
    crown = p + heading(phase)*min(a, b)*.19 + Z*h
    parts.loft(mat, [[p-Z*18+v for v in outline],
                     [p.lerp(crown, .68)+v*.75 for v in outline], [crown]])


def crown(shade, p, r, h, low=False):
    """Round tops above smaller, darker hanging tufts along the lower forks."""
    phase = vary(0, tau)
    tuft(parts, greens[shade], p, (r,r*.95,h), phase, 8 if low else 6)
    if low:
        # Bring both low tufts around to the playing side of the tree.
        inward = (centre-Vector((p.x,p.y,0))).normalized()
        side = Z.cross(inward)
        for i in (-1,1):
            d = (inward*.69 + side*i).normalized()
            p1 = p + d*r*.72 - Z*h*(.24+.15*i)
            radius = r*(.54+.06*i)
            tuft(parts, greens[shade if i < 0 else shade-1], p1,
                 (radius, radius, h*.55), phase+i, 6)
        frond(parts, p+inward*r*.54-Z*h*.59, inward, r*.82, -.79,
              (greens[shade],greens[shade+1],greens[shade]), spray=True)


def tree(x, y, scale, phase, pivot=None):
    """Forked orchard trees framing gaps between the bench and the skyline."""
    p = base(x, y)
    u = heading(phase)
    v = Z.cross(u)

    def at(a, b, h):
        return p + (u*a + v*b + Z*h)*scale

    parts.loft(wood[0], [ring(at(a, 0, h), X*r*scale, Y*r*scale, 8)
                         for a, h, r in ((0,-20,142), (0,129,86), (-36,515,67),
                                         (48,768,53), (115,1170,30))])
    for a, b, h in ((-1, .2, 478), (.86, -.6, 590), (.4, .94, 732)):
        parts.loft(pick(wood[1:]), [ring(at(i, j, k), X*r*scale, Y*r*scale, 6)
                                    for i,j,k,r in ((-16,0,h,50), (225*a,225*b,h+243,39),
                                                    (306*a,306*b,h+512,22))])
    # Tapered bark ridges on the side of each trunk facing the sand.
    inward = (centre-Vector((x,y,0))).normalized()
    side = Z.cross(inward)
    for sign in (-1, 0, 1):
        normal = (inward+side*(sign*.76)).normalized()
        cross = Z.cross(normal)
        low = at(0,0,123)+normal*scale*87
        high = at(-36,0,515)+normal*scale*63
        parts.loft(wood[1], [[low-normal*scale*12], ring(low.lerp(high,.38),
                    normal*scale*12,cross*scale*16,4), [high-normal*scale*5]])
    # Move the lobes together around the fork. The branch tips stay buried.
    with parts.pivot(pivot, at(0,0,655)) if pivot else nullcontext():
        for i, (a,b,z,r,h) in enumerate(((-312,51,1010,364,324), (289,-130,1090,349,370),
                                         (67,248,1126,330,342), (-16,-46,1395,419,460),
                                         (-152,-278,1295,245,219), (169,98,1593,214,220))):
            crown(pick((1,2,2,3)) if i < 3 else pick((2,3,3,4)),
                  at(a,b,z), r*scale, h*scale*vary(.9, 1.15), low=i<3)
    hummock(greens[1], p, 407*scale, 315*scale, 56*scale)


# The north side already has a mature stand. Leave air around its existing bench.
for place in ((-1460,2820,1.42,.84), (-1110,876,.87,-.4), (-1710,-971,1.15,2.4),
              (703,-2110,1.23,.7), (2995,-1928,.89,2.1), (4590,-693,1.37,1.47),
              (4170,1665,.93,-.7,'LiveBreezeB'), (5088,2875,1.19,.47), (1380,4576,1.51,-.09)):
    tree(*place)


def copse(x, y, radius):
    p = base(x, y)
    hummock(pick(moss), p, 2.3*radius, 1.86*radius, .48*radius)
    phase = vary(0, tau)
    for i, a in enumerate(angles(4)):
        size = radius*vary(.57, .83)
        bud = p + heading(a+phase)*radius + Z*size*.48
        tuft(parts, greens[pick((1,2,3))], bud, (size, size, size*(1.3 if i == 0 else .84)),
             vary(0,tau), 5)
    shade = pick((2,3,4))
    core = p + Z*radius*.79
    tuft(parts, greens[shade], core, (1.1*radius,radius,radius*vary(.85,1.23)),
         vary(0,tau), 6)
    if radius >= 242:
        inward = (centre-Vector((x,y,0))).normalized()
        frond(parts, core+(inward*.78+Z*.25)*radius, inward, radius*.94, -.2,
              (greens[shade-1], greens[shade], greens[shade-1]))


for place in ((-889,2379,275), (-1220,1932,320), (-730,514,209), (-701,-600,225),
              (-407,-893,316), (475,-1019,159), (2019,-1810,235), (2900,-788,199),
              (3845,-429,199), (4244,539,269), (4613,882,314), (3934,2278,226),
              (3607,2910,231), (2750,3302,206), (1680,3580,251), (-186,3266,207)):
    copse(*place)


# No part of the new crowns may enter the sandbox's playable rectangle.
for vertices,_ in parts.batches():
    for x,y,z in vertices:
        assert not (0 <= x <= 3200 and 0 <= y <= 2400), (x,y,z)


def pinwheel(x, y, height, radius, rotation, rotor):
    p = base(x,y)
    # Face the racing line and tip the spindle up to show the folds from above.
    u, v, n = axis_frame((centre-p).normalized()+Z*.25)
    pivot = p + Z*height
    parts.lathe(0xE4AA67, p, [(11,-5), (11,height+11), (8,height+15), (0,height+15)], 9)
    for z in (height*.43, height-39):
        parts.lathe(0xE44041, p+Z*z, [(12,0),(12,17)], 9)
    parts.lathe(yellow_hub, pivot, [(9,-17),(9,68)], 10, n)
    hub = pivot + n*50
    # Blades rotate around n. The spindle and both retaining caps are fixed.
    with parts.pivot(rotor, hub):
        for (tint, lining), a in zip(((0xF5354B,0xFF9285), (0xFFAC16,0xFFE877),
                                      (0x0BB59B,0x7EF8C9), (0x257BD6,0x71D9FF),
                                      (0xA44BCC,0xF9A3EE)), angles(5)):
            r = (u*cos(a+rotation)+v*sin(a+rotation))*radius
            t = n.cross(r)
            # Swollen folded paper, with a returned lip on one side of the vane.
            sections = [[hub]]
            for k, width, sweep, depth in ((.22,.13,.02,.08), (.55,.32,.09,.16),
                                            (.72,.33,.15,.13), (.87,.19,.30,.06)):
                centreline = hub+r*k+t*sweep
                sections.append([centreline+t*(s*width)+n*(d*depth*radius)
                                 for s,d in ((-1,0),(-.78,-.60),(.05,-.75),(1,-.34),
                                             (.22,-.48),(-.62,-.13),(-.79,.65))])
            folded_paper(parts, sections+[[hub+r+t*.47]], tint, lining)
    medallion(parts, hub, n, radius, day=rotor=='LivePinwheelA')


pinwheel(-305, 2650, 411, 147, .39, 'LivePinwheelA')
pinwheel(3433, -211, 315, 116, -.72, 'LivePinwheelB')


def rosette(p, height, count):
    """Creased, arched leaves with a fresh inner whorl, visible from both sides."""
    phase = vary(0,tau)
    for i, a in enumerate(angles(count)):
        radial = heading(a+phase)
        side = Z.cross(radial)
        h = height*vary(.79,1.13)
        upright = i%2 == 0
        reach = h*(.39 if upright else .76)
        top = h*(1 if upright else .53)
        # Preserve the tall blades' arch. Low leaves need one ridge only,
        # with a flat underside instead of a second buried crease.
        sections = [[p]]
        bends = ((.21,.56,.14), (.59,.91,.16)) if upright else ((.45,.91,.18),)
        for k, rise, width in bends:
            c = p + radial*(reach*k) + Z*(rise*top)
            # side x (-radial) points up along the growing leaf.
            vein = (Z*reach-radial*top)*.061
            sections.append([c+side*h*width,c+vein,c-side*h*width])
        parts.loft(greens[pick((2,3,4)) if upright else pick((0,1,2))],
                   sections+[[p+Z*top+radial*reach]])


def bloom(p, height, radius, petal):
    inward = (centre-p).normalized()
    lean = heading(vary(0,tau))
    top = p + Z*height + lean*height*.22
    u, v, n = axis_frame(inward*vary(.54,1.8) + Z + lean*.42)
    parts.loft(greens[1], [ring(q, X*3, Y*3, 4)
                           for q in (p, p.lerp(top,.61)-lean*11, top)])
    for a in angles(7 if petal == cream else 5):
        d = u*cos(a) + v*sin(a)
        side = n.cross(d)*radius
        parts.loft(petal, [[top], ring(top+d*radius*.68+n*radius*.10, side*.32, n*radius*.14, 4),
                           [top+d*radius+n*radius*.29]])
    parts.bead(saffron if petal != saffron else 0xB34D28, top + n*radius*.105,
               (radius*.41,radius*.41,radius*.29), 6, 3, n)


def border(x, y, width, hue):
    """Drifts along the timber edges with gaps between the flower clusters."""
    p = base(x,y)
    along = X if y < 0 or y > 2400 else Y
    back = Z.cross(along)
    if back.dot(p-centre) < 0:
        back.negate()
    hummock(pick(moss), p, width if along == X else 119,
             width if along == Y else 119, vary(29,48))
    for k in (-.68, -.23, .27, .73):
        root = p + along*width*k + back*vary(-34,66)
        h = vary(105,174)
        # Keep the low foreground clear on the approach from Seau express.
        rosette(root, h*(.46 if y < 0 and 1100 < x < 1450 else 1), pick((5,6,7)))
        if hue and rng.random() < .72:
            bloom(root, h+vary(21,62), vary(25,41), hue)
    for k in (-1, 1):
        q = p+along*(width*k)+back*vary(-40,80)
        r = vary(29,56)
        # Only the exposed bevel and top of each pebble are visible.
        parts.loft(pick(stones), [ring(q-Z*3, X*r, Y*r*.77, 6),
                                  ring(q+Z*r*.41, X*r*.71, Y*r*.55, 6),
                                  [q+Z*r*.58]])


for place in ((-217,215,186,cream), (-203,853,240,pink), (-210,1330,159,0),
              (-244,2097,298,saffron), (109,2614,187,apricot), (757,2582,174,cream),
              (1610,2590,214,0), (2267,2606,288,cream), (2868,2630,174,pink),
              (3410,2337,246,pink), (3392,1712,164,0), (3443,1090,254,cream),
              (3418,420,181,saffron), (3041,-247,242,apricot), (2454,-205,184,cream),
              (1224,-215,142,0), (816,-229,265,saffron), (263,-246,166,cream)):
    border(*place)


def sod():
    # The rail bottom sits 12.5 mm above the surrounding grass. Tuck a grassy
    # lip under it, tapering into the lawn at irregular distances.
    rows = [[], [], []]
    corners = [base(0,0), base(3200,0), base(3200,2400), base(0,2400)]
    for i, p in enumerate(corners):
        edge = corners[(i+1)%4] - p
        along = edge.normalized()
        count = round(edge.length / 140)
        for k in range(count):
            t = k/count
            outward = along.cross(Z) + along*(2*t-1)
            q = p+edge*t
            rows[0].append(q+outward*20+Z*37)
            rows[1].append(q+outward*vary(70,93)+Z*vary(15,26))
            rows[2].append(q+outward*vary(170,530)-Z*17)
    parts.loft(0x736336, [rows[1], rows[0]])
    parts.loft(0x749144, [rows[2], rows[1]])


def beach_ball():
    # Six inflated panels meet under the valve. Slightly pinch the welded seams.
    p = base(1852,2817) + Z*110
    u, v, n = axis_frame((-.66,-.48,.78))
    for angle, tint in zip(angles(6), (0xEF384E,cream,0x2187CE,cream,0xFFD025,cream)):
        rows = []
        for i in range(12):
            latitude = (i/11-.5)*2.77
            arc = []
            for j in range(6):
                a = angle + j*tau/30
                r = 116 - 3.8*(abs(j/2.5-1)**5)
                arc.append(p+n*(116*sin(latitude))+(u*cos(a)+v*sin(a))*r*cos(latitude))
            rows.append(arc)
        # Keep each panel open along its meridians, with smooth shared vertices.
        vertices, faces = parts.parts[(tint,.38,0)]
        start = len(vertices)
        for row in rows:
            vertices.extend(row)
        for i in range(len(rows)-1):
            for j in range(5):
                k = start + i*6 + j
                faces.append((k,k+1,k+7,k+6))
    for sign in (-1,1):
        parts.lathe((0x1957C4,.32,0), p, [(23,112),(23,114),(18,116),(0,117)], 12, n*sign)
    parts.lathe(cream, p, [(6,116),(6,119),(0,119)], 8, n)


def footpath():
    # Sandstone stepping stones turn behind the western flower bed.
    for i, (x, y) in enumerate(((-591,2065),(-501,1776),(-602,1494),(-480,1229),
                               (-534,941),(-419,673),(-480,399),(-652,140),
                               (-913,-30),(-1170,-221),(-1456,-311),(-1711,-469))):
        p = base(x,y)
        d = heading(vary(-.4,.4)-min(1.37,max(i-5,0)*.28))
        side = Z.cross(d)
        contour = [(d*cos(a)*156+side*sin(a)*119)*vary(.81,1.10) for a in angles(9)]
        top = vary(12,27)
        parts.loft(pick(stones[1:]), [[p+q-Z*5 for q in contour],
                                      [p+q+Z*(top-7) for q in contour],
                                      [p+q*.89+Z*top for q in contour], [p+Z*(top+1)]])


sod()
beach_ball()
footpath()
duck_pond(parts)
parts.save()
