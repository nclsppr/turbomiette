"""Windblown roof and a woolly robin. Garden coordinates in millimetres."""
from bisect import bisect_right
from math import cos, sin, tan, pi

from outdoor_mesh import X, Y, Z, angles, ring

snow, frost = 0xF5FAFF, 0xDAEAFC


def roof_snow(parts, point):
    """Cover both 960 × 770 mm stock roof panels, including the overlap.

    The raised inner corners of the two 80 mm slabs cross at the ridge.
    One continuous mesh rolls over both corners, then tucks under the
    outside edges. Leave the existing fascia, cornices and icicles visible.
    """
    def drift(x, y):
        # Height of the upper face of the roof at its 0.36 radian pitch.
        deck = 1080 + 40/cos(.36) + (390-abs(x))*tan(.36)
        crest = max(0, 1-abs(x)/105)
        curl = sin(x/105+y/73) + .7*cos(x/60-y/127)
        return deck + 28 + 42*crest + curl*6 + 6*sin(x/151-y/89)

    # Closer rows at the rounded eaves. Narrow the last band to blend
    # the snow back into the covered boards on each of the four sides.
    east = [0, 45, 84, 157, 232, 310, 405, 496, 577, 658, 739, 816, 851, 871]
    xs = [-t for t in east[:0:-1]] + east
    ys = [3031, 3056, 3097, 3172, 3266, 3364, 3459, 3553, 3656, 3750, 3805, 3824, 3847]
    grid = []
    for y in ys:
        row = []
        for x in xs:
            edge = abs(x) == 871
            lip = y in (3031,3847)
            u = x + (7*sin(y/69) if edge else 0)
            v = y + (8*cos(x/85) if lip else 0)
            z = drift(u,v) - (24 if edge else 0) - (16 if lip else 0)
            row.append(point(u,v,z))
        grid.append(row)

    verts, faces = parts.parts[snow]
    start = len(verts)
    n = len(grid[0])
    for j,row in enumerate(grid):
        verts.extend(row)
        if j:
            for k in range(n-1):
                i = start+(j-1)*n+k
                faces.extend(((i,i+1,i+n+1),(i,i+n+1,i+n)))
    rim = (grid[0][:-1] + [r[-1] for r in grid[:-1]] +
           grid[-1][:0:-1] + [r[0] for r in grid[:0:-1]])
    inset = [p - Z*39 - X*((p.x-980)*.055) - Y*((p.y-3440)*.10) for p in rim]
    parts.loft(frost,[inset,rim])

    def on_snow(x,y):
        # Match the two triangles under each print, including the broad
        # drifts on the slope. The rim curves away outside this footprint.
        i, j = bisect_right(xs,x)-1, bisect_right(ys,y)-1
        assert 0 < i < len(xs)-2 and 0 < j < len(ys)-2
        u = (x-xs[i])/(xs[i+1]-xs[i])
        v = (y-ys[j])/(ys[j+1]-ys[j])
        p = grid[j][i]*(1-max(u,v)) + grid[j+1][i+1]*min(u,v)
        corner = grid[j][i+1] if u>v else grid[j+1][i]
        return p + corner*abs(u-v) + Z*1.3

    # Four short hops. A pair of three-toed tracks turns towards the stack.
    for x,y,angle in [(139,3153,.8),(228,3221,1.1),(326,3304,.68),(399,3417,.49)]:
        for side in (-1,1):
            a, b = x+side*34*cos(angle), y-side*34*sin(angle)
            for toe in (-1,0,1):
                t = angle+toe*.58
                d = 54-abs(toe)*10
                parts.tile(0x90B6D7,[
                    on_snow(a+sin(t)*h+cos(t)*w,b+cos(t)*h-sin(t)*w)
                    for w,h in [(-4,0),(4,0),(5,d/2),(6,d-9),(0,d),(-6,d-9),(-5,d/2)]])



def robin(parts, perch):
    """A little lookout in the same turquoise knit as the fox's scarf."""
    right = X*.94 - Y*.342
    front = -Y*.94 - X*.342

    def at(lateral, depth, height):
        return perch + right*lateral + front*depth + Z*height

    coral, orange, gold = 0xEE4C26, 0xFF7926, 0xFFB229
    cream, white = 0xFFF2CC, 0xFFFEF6
    ink, slate, pearl = 0x19223F, 0x344163, 0x78839F
    teal, mint = 0x008D87, 0x18D9B1

    # Tail fan and folded wing feathers taper away from the body.
    for s in (-1,0,1):
        tip = at(s*52,-226+abs(s)*20,128-abs(s)*12)
        mid = at(s*23,-133,83)
        end = at(s*10,-48,61)
        parts.loft(ink if s else slate,[[tip], ring(mid,right*29,Z*15,7),[end]])
    # The belly, breast and face share their boundary rings. Intersecting
    # spheres left a jagged line at the colour changes, visible from below.
    profiles = [(0,0,0,7), (47,55,51,14), (77,88,83,27), (104,112,104,53),
                (115,123,113,78), (120,130,118,99), (120,133,118,125),
                (113,130,110,153), (109,127,101,176), (110,126,98,197),
                (108,117,97,222), (97,103,91,246), (82,85,79,266), (0,0,0,293)]

    def plumage(a,b,h,z):
        if not a:
            return [at(0,0,z)]
        row = []
        for t in angles(24):
            t -= pi/2
            fore = max(cos(t),0)
            level = z
            if z == 99:
                level -= fore*19
            if z == 153:
                level += fore*11
            row.append(at(a*sin(t), (b if cos(t)>0 else h)*cos(t),level))
        return row

    rows = [plumage(*p) for p in profiles]
    # Split vertices only along the boundary between paint swatches.
    for side,first,last,paint in [(12,0,13,slate),(0,0,5,cream),
                                  (0,5,7,coral),(0,7,13,orange)]:
        verts, faces = parts.parts[paint]
        previous = []
        for row in rows[first:last+1]:
            arc = [row[(side+i)%24] for i in range(13)] if len(row)>1 else row
            indices = list(range(len(verts),len(verts)+len(arc)))
            verts.extend(arc)
            if previous:
                for i in range(12):
                    lo = previous[i:i+2] if len(previous)>1 else previous
                    hi = indices[i:i+2] if len(indices)>1 else indices
                    faces.append(tuple(lo+hi[::-1]))
            previous = indices
    for s in (-1,1):
        wing = at(s*108,-15,112)
        axis = front*.89+Z*.46
        up = axis.cross(right)
        parts.loft(ink,[[wing-axis*121], ring(wing-axis*50,right*27,up*47,12),
                        ring(wing+axis*15,right*34,up*60,12),
                        ring(wing+axis*66,right*18,up*36,12), [wing+axis*80]])
        for i in range(3):
            p = wing+right*(s*(26 if i==1 else 20)) + up*(i*31-29)
            parts.loft((slate,slate,pearl)[i],[[p-axis*92],ring(p,right*13,up*21,9),
                                               ring(p+axis*41,right*9,up*15,9),[p+axis*58]])
        # Three splayed toes per foot sink into the convex chimney cap.
        ankle = at(s*43,35,17)
        for t in (-1,0,1):
            tip = at(s*43+t*21,77-12*abs(t),-21)
            parts.cord(gold,[ankle,ankle.lerp(tip,.51)+Z*8,tip],8,6,X)

    # Cheeks, bib, and a two-piece bill set into the orange mask.
    for s in (-1,1):
        eye = at(s*49,111,199)
        parts.bead(cream,eye-front*9,(28,29,24),16,8,front)
        parts.bead((0x15142D,.3,0),eye+front*4,(19,20,18),14,7,front)
        parts.bead(white,eye+front*19+Z*7-right*5,(5.6,5.6,5.6),7,4)
        parts.bead(coral,at(s*73,96,171),(8,6,14),10,5,right-front*(s*.75))
    for h,w,mat in [(170,21,0xAF431C),(182,27,gold)]:
        parts.loft(mat, [ring(at(0,116,h),right*w,Z*11,10),
                         ring(at(0,139,h),right*(w*.71),Z*9,10), [at(0,162,h-6)]])

    # A tiny heart sewn on the bib, with a slightly raised central seam.
    heart = [(0,130),(-8,137),(-16,135),(-20,127),(-18,120),(0,104),
             (18,120),(20,127),(16,135),(8,137)]
    parts.loft(cream, [[at(0,124,122)], [at(x,134,z) for x,z in heart],
                       [at(0,138,122)]])

    # Ribbed turn-up and narrow cream stripe. The pompom leans to one side.
    def band(r,z,offset=0):
        return ring(at(offset,8,z),right*r,(front*(-.94)+Z*.1)*r,18)
    base = band(122,266)
    stripe = [band(111,290,-4),band(103,304,-7)]
    parts.loft(teal,[base,stripe[0]])
    parts.loft(cream,stripe)
    parts.loft(teal,[stripe[1],band(71,330,-19),band(28,340,-36),[at(-53,8,347)]])
    parts.loft(mint,[band(99,242),band(121,240),band(130,250),band(129,270),band(117,278),band(102,274)])
    for a in angles(26):
        radial = right*cos(a) - front*(.94*sin(a))
        p = at(0,8,258+13*sin(a)) + radial*129
        parts.cord(teal,[p-Z*11,p+Z*11],2.6,4,front)
    tuft = at(-46,5,357)
    parts.bead(cream,tuft,(39,39,38),10,6)
    for a in angles(7):
        parts.bead(white,tuft+right*(28*cos(a))+Z*(28*sin(a))+front*6,(17,18,18),6,4)
