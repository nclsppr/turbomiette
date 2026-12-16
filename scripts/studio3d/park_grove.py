"""Orchard behind the sandbox bench. Core coordinates, millimetres."""
from contextlib import nullcontext
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from foliage import frond
import park_bench
from outdoor_mesh import Set, X, Y, Z, ring, angles, axis_frame, soft_rectangle

parts = Set('park-grove')
rng = Random(23)
detail = Random(174)
pick, vary = rng.choice, rng.uniform
greens = (0x246956, 0x338261, 0x4C9759, 0x65A549, 0x79B351, 0xABCA54, 0xD6DD6D)
bark, chestnut, hazel, cut = 0x744237, 0x91543D, 0xAA6944, 0xF0AD64
cream, yolk, orange = 0xFFF9DC, 0xFFCA32, 0xFF813B
cherry, red, wine = 0xFE5B37, 0xED373A, 0xA72A38
ink, navy, blue, sky = 0x181D35, 0x194677, 0x277BC6, 0x62BAED


def polar(a):
    return X*cos(a) + Y*sin(a)


def shoot(p, direction, length, tint):
    """Little folded leaves, drawn in pairs on the edge of a cluster."""
    d = direction.normalized()
    t = d.cross(Y if abs(d.y) < .93 else X).normalized()
    n = d.cross(t)
    # A triangular section keeps the ridge and both points at race scale.
    q = p + (d*.52 + n*.115)*length
    parts.loft(tint, [[p], [q+t*.24*length, q+n*.091*length,
                            q-t*.24*length], [p+d*length]])


def lobe(p, r, h, shade, steps):
    """Lean the crown towards the light. Its low skirt hangs in rounded points."""
    phase = vary(0,tau)
    drift = polar(phase)*r*.21
    contour = angles(steps)
    levels = ((-.69,.73),(-.19,1),(.41,.94),(.81,.59)) if steps > 8 else (
        (-.61,.78), (.02,1.03), (.65,.81))
    # On the far side of a tree, keep the silhouette and vary the skirt
    # without subdividing the middle ring inside the larger crown.
    if steps == 6:
        levels = ((-.53,.91), (.56,.93))
    rows = []
    for level,(z,k) in enumerate(levels):
        row = []
        for a in contour:
            scallop = cos(3*a+phase)
            radius = r*k*(1+.11*scallop+.051*cos(3*a+phase*.7))
            tip = .14*scallop+.111*sin(2*a+phase)
            lift = h*(z+tip*(-1 if level==0 else .72))
            row.append(p+drift*z+polar(a+phase+level*.135)*radius+Z*lift)
        rows.append(row)
    parts.canopy(greens[shade], [[p-Z*h-drift*.55]] + rows + [[p+Z*h+drift]], round(phase*steps))
    return rows[0]


def stalk(path, radius, guide):
    # Each stalk starts inside a branch and ends at the heart of a flower
    # or inside a cherry. Neither cut end needs a cap.
    rows = []
    for i,center in enumerate(path):
        axis = (path[min(i+1,len(path)-1)] - path[max(i-1,0)]).normalized()
        across = axis.cross(guide).normalized()
        rows.append(ring(center,across*radius,axis.cross(across)*radius,4))
    parts.loft(hazel,rows)


def blossom(base, center, normal, size):
    """A cup of five blush petals with a raised honey-coloured heart."""
    u, v, n = axis_frame(normal)
    stalk((base,center),2.7,u)
    for a in angles(5):
        d = (u*cos(a)+v*sin(a))*size
        rib = n.cross(d)
        tip = center+d+n*size*.28
        parts.loft(0xFFBCCB, [[center],
                             ring(center+d*.61+n*size*.08,rib*.42,n*size*.129,3),
                             [tip]])
    parts.lathe(yolk,center,[(0,-size*.1),(size*.34,size*.15),(0,size*.36)],5,n)


def cherry_pair(stem, facing, tangent, scale):
    """A shallow dimple around each stalk and a small cream glint on the fruit."""
    base = stem-facing*81+Z*73
    # Both stems attach to the same fork as the fruit, below the moving skirt.
    for sign in (-1,1):
        center = stem + (facing*.41+tangent*sign*.245+Z*(sign*.14-.08))*scale
        blossom(base, center, facing + tangent*sign*.47 - Z*.54, 33+5*sign)
    for sign in (-1,1):
        drop = detail.uniform(.59,.87)
        q = stem + (tangent*sign*.135 + facing*.27 - Z*drop)*scale
        radius = detail.uniform(28,37)
        stalk((base, base.lerp(q,.42)+tangent*sign*17, q),4,tangent)
        profile = ((0,-1),(.65,-.86),(.97,-.33),(1,.39),(.65,.93),(.35,.98),(0,.75))
        parts.lathe(red if sign == -1 else cherry, q, [(r*radius,h*radius) for r,h in profile], 8)
        glint = (facing*.83+Z*.60).normalized()
        parts.lathe(cream,q,[(0,radius-7),(4,radius),(0,radius+5)],5,glint)
        shoot(q+Z*24, tangent*sign+Z*.49, 82, greens[4])


def foliage(p, r, height, shade, fruit):
    """Scalloped silhouettes and a few leaf sprays interrupt the broad masses."""
    lobe(p, r, height, shade, 9)
    phase = vary(0,tau)
    for i, a in enumerate(angles(6)):
        d = polar(phase+a)
        side = Z.cross(d)
        offset = vary(-.31,.45)
        bud = p + d*r*.81 + Z*height*offset
        width = r*vary(.34,.59)
        tone = min(5, max(0, shade + (1 if offset > .12 else pick((-1,0)))))
        rim = lobe(bud, width, width*vary(.77,1.10), tone, 6 if d.y > -.38 else 7)
        # Scallop the silhouette seen from the sand, below the swaying crowns.
        if i%2:
            low = max(rim, key=lambda point: (point-bud).dot(d))
            joint = low.lerp(bud,.14)
            frond(parts, joint, d, width*1.19, -.7,
                  (greens[tone], greens[tone+1], greens[tone]), spray=d.y < .1)
        else:
            tip = bud + (d*.59 + Z*.36)*width
            for sign in (-1, 1):
                shoot(tip, d*.54+Z*.73+side*sign*.65, width*vary(.75,1.12),
                      greens[min(6, tone+pick((1,2)))])
    if fruit:
        facing = polar(detail.uniform(-2.48,-.77))
        tangent = Z.cross(facing)
        stem = p + facing*.77*r - Z*height*.22
        shoot(stem-facing*24, facing+tangent*.68-Z*.79, r*.95, greens[shade+1])
        cherry_pair(stem, facing, tangent, r)


def sapling(x, y, scale, spread, phase, lean, tone, pivot=None):
    origin = Vector((x,y,-59))

    def at(height):
        return origin + Z*height*scale + X*(lean*height/950 + 19*sin(height*.007))

    # Tapered, twisting trunk. Extend the root flare into the turf.
    rings = []
    for z, r in ((-12,156), (61,123), (137,93), (346,83), (594,80), (778,67),
                 (904,56), (1150,40), (1390,31)):
        rings.append([at(z)+polar(a)*r*scale*(1+.07*cos(5*a+z*.003))
                      for a in angles(13)])
    parts.loft(chestnut, rings)
    # Thin tapered strips of raised bark follow individual ridges of the trunk.
    for i, a in enumerate(angles(13)):
        low = detail.choice((1,2,2,3))
        start, bend, end = [row[i] for row in rings[low:low+3]]
        stem = start.lerp(bend,detail.uniform(.07,.53))
        tip = bend.lerp(end,detail.uniform(.22,.75))
        out = polar(a)
        side = Z.cross(out)
        half = detail.uniform(5,12)
        color = detail.choice((hazel,0x814634,0xA45836))
        # No sightline from the sand reaches the back of the trunk.
        if out.y < .35:
            parts.loft(color, [[stem-out*3],ring(bend,out*5,side*half,3),[tip-out*3]])
    for a in angles(6):
        d = polar(a+phase)
        side = Z.cross(d)
        path = []
        for reach, r, z in ((58,43,98), (127,53,36), (214,40,9), (302,16,-24)):
            q = origin + (d*reach + side*reach*reach*.00042 + Z*z)*scale
            path.append(ring(q,side*r*scale,Z*r*scale,4))
        parts.loft(pick((chestnut,bark)), path)
        if d.y < .1:
            for j in range(3):
                shoot(origin+d*156*scale, d+Z*vary(.84,1.88)+side*(j-1), vary(79,152),
                      pick(greens[1:5]))

    # A pruned branch, its lighter cut end and the first leaves growing back.
    out = polar(-.94+phase*.14)
    aim = (out+Z*.63).normalized()
    knot = at(309)
    # The two lighter inlays seal the end grain. Taper each band to
    # the next instead of closing three disks behind one another.
    parts.lathe(bark,knot,[(39,45),(34,114),(30,124),(26,124)],8,aim)
    parts.lathe(cut,knot,[(26,124),(25,126),(14,126)],8,aim)
    parts.lathe(hazel,knot,[(14,126),(12,127),(0,127)],8,aim)
    for sign in (-1,1):
        shoot(knot+aim*92+Z*23, Z+out*sign*.76, 80, greens[4])

    groups = []
    for i, angle in enumerate(angles(3)):
        d = polar(phase+angle)
        side = Z.cross(d)
        reach = spread*vary(306,386)
        h = 655 + i*65
        q = at(h)
        # One branch and a smaller fork support each projecting crown.
        end = q + d*reach + Z*scale*506
        bend = q + d*reach*.77 + Z*scale*258
        parts.loft(pick((chestnut,hazel)),
                   [ring(p, X*r*scale, Y*r*scale, 6) for p,r in (
                       (q,59), (q+d*reach*.35+Z*scale*165,52), (bend,41),
                       (end-d*32-Z*126,33), (end,19))])
        # Tuck the fork into the core so its tip cannot poke through the
        # underside of the scalloped skirt as the crown sways.
        tip = end + side*scale*83 - Z*scale*42
        assert (tip-end).length+16 < .54*min(293*spread, 275*scale)
        parts.loft(bark, [ring(p,X*r,Y*r,4) for p,r in (
            (bend,30), (tip,16))])
        # Small folded leaves at the fork, below the moving crown.
        frond(parts, bend, (d*.83+side*.52).normalized(), 118*scale, -.41,
              (greens[tone], greens[tone+1], greens[tone]))
        groups.append((end, 293*spread, 275*scale, tone+i%2, i != 1))
    groups += [(at(1431)+X*spread*143, 339*spread, 345*scale, tone+1, False),
               (at(1540)-X*spread*166-Y*77, 312*spread, 298*scale, tone+1, True),
               (at(1703)+Y*55, 247*spread, 252*scale, tone+2, False)]
    # Fruit moves with its leaves. Keep the nesting box fixed to the trunk.
    with parts.pivot(pivot, at(800)) if pivot else nullcontext():
        for group in groups:
            foliage(*group)


def blue_tit(feet, forward):
    """Round yellow breast, blue cap and mask, with a folded wing on each side."""
    f = forward.normalized()
    side = Z.cross(f)
    body = feet + Z*54
    head = body + Z*53 + f*28
    for sign in (-1,1):
        parts.bead(orange, feet+side*sign*12, (10,9,16), 7, 4, f)
        parts.cord(orange, (feet+side*sign*12, body+side*sign*13), 5, 5, f)
        parts.bead(navy, body-f*54+side*sign*8, (11,9,56), 7, 4, -f+Z*.52+side*sign*.1)
    parts.bead(yolk, body, (42,48,59), 12, 7, f-Z*.33)
    with parts.pivot('LiveBird', head-Z*22-f*10):
        parts.bead(cream, head, (42,40,44), 13, 7)
        parts.bead(blue, head+Z*17-f*6, (41,39,29), 12, 5)
        parts.lathe(orange, head, [(13,35),(11,45),(0,62)],9,f)
        for sign in (-1,1):
            d = side*sign
            eye = head+(d*.76+f*.66)*37 + Z*4
            parts.bead(navy, head+d*34+Z*5, (11,9,30), 8, 4, f)
            parts.bead(ink, eye, (10,11,11), 9, 5)
            parts.bead(cream, eye+Z*5+d*7+f*3, (3,3,3), 6, 3)
    for sign in (-1,1):
        d = side*sign
        wing = body+d*32-f*6
        parts.bead(blue, wing, (26,23,53), 12, 6, f+Z*.04)
        for i in range(2):
            parts.bead(sky, wing+d*20-f*14+Z*(7-i*13), (5,5,24), 7, 4, f+Z*.14)


def nesting_box():
    """Painted tongue-and-groove box fixed to the middle trunk, facing the start."""
    n = Vector((-.27,-1,0)).normalized()
    u = Z.cross(n)
    p = Vector((2208,3330,400))
    def plank(tint, centre, across, up, half_width, half_height, depth):
        axis = across.cross(up)
        edge = [across*x + up*y for x,y in soft_rectangle(half_width,half_height,3,2)]
        parts.loft(tint, [[centre-axis*depth]] + [
            [centre+axis*h+v*k for v in edge]
            for h,k in ((-depth,.93),(-depth+3,1),(depth-3,1),(depth,.93))
        ] + [[centre+axis*depth]])

    # Warm timber slats, pitched roof and contrasting lower sill.
    parts.loft(hazel, [[p+Z*112+n*h] if cap else
                       [p+u*x+Z*z+n*h for x,z in (
                           (-123,0),(123,0),(123,237),(0,336),(-123,237))]
                       for h,cap in ((0,True),(0,False),(170,False),(170,True))])
    for i, colour in enumerate((0xE79743,cut,0xF7B953,cut,0xE79743)):
        x = (i-2)*49
        height = 328-abs(x)*.79
        plank(colour,p+u*x+n*173+Z*height*.5,u,Z,24,height*.5,6)
    plank(navy,p+n*103,u,Z,145,13,118)
    for sign in (-1,1):
        slope = (u-sign*Z*.8).normalized()
        normal = n.cross(slope)
        eave = p+n*98+u*sign*78+Z*275
        plank(wine,eave,slope,normal,105,14,137)
        plank(red,eave+normal*14,slope,normal,106,11,138)
        plank(cream,eave+n*137,slope,normal,104,8,6)
        for offset in (-99,-33,33,99):
            plank(cherry,eave+normal*25+n*offset,slope,normal,103,4,30)
    parts.lathe(cherry,p+Z*355-n*42,[(0,0),(16,0),(16,280),(0,280)],10,n)
    port = p+Z*175+n*178
    parts.lathe(navy,port,[(58,0),(58,7),(54,12),(0,12)],20,n)
    parts.lathe(cream,port,[(49,11),(49,15),(43,15),(43,11)],20,n)
    parts.lathe(ink,port,[(44,11),(44,13),(0,13)],20,n)
    for sign in (-1,1):
        parts.bead(hazel,p+n*179+u*97*sign+Z*35,(7,7,5),7,3,n)
    peg = p+n*173+Z*46
    parts.lathe(hazel,peg,[(14,0),(14,153),(12,157),(0,157)],10,n)
    blue_tit(peg+n*115+Z*17,-u+n*.41)


sapling(208,3440,1.10,1.08,-.29,-84,2)
sapling(2176,3378,1.13,1.02,.52,48,1,'LiveBreezeA')
sapling(3170,3451,.84,.91,-.76,99,2)
nesting_box()
park_bench.trim(parts)
park_bench.satchel(parts)
park_bench.aeroplane(parts)

# Keep every leaf and fruit outside the northern side of the driving surface.
for vertices,_ in parts.batches():
    assert all(p.y > 2400 for p in vertices)

parts.save()
