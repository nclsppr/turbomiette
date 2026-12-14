"""The square's boating pond. Dimensions in mm in the same axes as park_edge."""
from math import cos, sin, pi, tau
from mathutils import Vector
from outdoor_mesh import X, Y, Z, angles, ring

# The lawn is 59 mm below the sand. The water is recessed below its own bank.
level = -48
ink, marine, cream = 0x182444, 0x1957C4, 0xFFF9DC
gold, apricot, coral = 0xFFCA32, 0xFF813B, 0xF34869
mint = 0xA1F6E8
gloss = .32


def enamel(color):
    return color, gloss, 0


def wake(parts, center, forward, scale):
    # Broken, tapered crescents. Stagger the joins rather than stacking
    # transparent decals over the water in the two renderers.
    across = Z.cross(forward)
    for radius, length, angle, steps in ((1, 2.5, .14, 13), (1.19, .81, 1.5, 6),
                                        (1.23, .59, -1.74, 5)):
        for i in range(steps+1):
            t = i/steps
            a = angle + length*(2*t-1)
            delta = (forward*(201*cos(a)) + across*(114*sin(a)))*scale
            half = .046*sin(pi*t)
            strip = [center+Z*1.8+delta*(radius+r) for r in (-half,half)]
            if i:
                quad = last+strip[::-1]
                parts.tile(enamel(mint), quad[1:] if i == 1 else quad[:3] if i == steps else quad)
            last = strip


def duck(parts, x, y, angle, scale, captain=False, turn=0):
    """Hollow moulded body, peaked stern, turned head and two-tone bill."""
    p = Vector((x,y,level))
    f = X*cos(angle)+Y*sin(angle)
    side = Z.cross(f)
    plumage = enamel(cream if captain else gold)
    count = 16 if captain else 12

    def pos(a,b,h):
        return p+(f*a+side*b+Z*h)*scale

    # Only the bottom rim sits below the water. The raised tail grows
    # out of the same rings as the back instead of being a separate cone.
    body = []
    for z,a,b,offset,lift in ((-4,122,67,0,0),(29,160,86,-3,8),(70,155,88,-3,17),
                              (104,122,72,-6,41),(125,87,47,1,10)):
        body.append([pos(offset+a*cos(t),b*sin(t),z+lift*max(0,-cos(t))**8) for t in angles(count)])
    parts.loft(plumage,body+[[pos(8,0,130)]])
    for sign in (-1,1):
        # Sweep the last ring off the shoulder into a soft point.
        parts.loft(enamel(0xFFDEA0 if captain else 0xFFAB25),
                   [[pos(-121,sign*49,91)]]+
                   [ring(pos(a,sign*b,h),side*scale*w,Z*scale*r,8)
                    for a,b,h,w,r in ((-73,75,66,18,25),(-12,81,60,26,38),(29,78,59,19,28))]
                   +[[pos(57,sign*69,64)]])
    # Darker turquoise just under the hull, with narrow wakes beyond it.
    parts.loft(0x1B97B2,[ring(p+Z*.8,f*153*scale,side*89*scale,14),[p+Z*.8]])
    wake(parts,p,f,scale)

    # Turn the captain to face the sand. Keep the eyes, bill and hat
    # in head space even when the hull points across the pond.
    front = f*cos(turn)+side*sin(turn)
    left = Z.cross(front)
    head = pos(66,0,166)

    def face(a,b,h):
        return head+(front*a+left*b+Z*h)*scale

    parts.bead(plumage,head,(83*scale,83*scale,80*scale),count,9 if captain else 7)
    for sign in (-1,1):
        normal = front*.83+left*(sign*.56)
        parts.bead(enamel(ink),face(67,sign*45,9),(11*scale,14*scale,8*scale),8,4,normal)
        parts.bead(cream,face(73,sign*48,14),(3.7*scale,)*3,5,2)
        parts.bead(enamel(0xFF8890),face(55,sign*58,-13),(15*scale,8*scale,5*scale),7,3,normal)
    for tint,z,h in ((0xDC4827,-29,9),(apricot,-19,12)):
        parts.loft(enamel(tint),[ring(face(a,0,z+lift),left*w*scale,Z*h*thick*scale,9)
                                for a,w,thick,lift in ((64,26,1,2),(97,40,.91,0),(117,29,.52,2))]
                   +[[face(123,0,z+3)]])
    if not captain:
        for i in (-1,1):
            parts.loft(plumage, [ring(face(-10,i*10,72),front*17*scale,left*12*scale,6),
                                 ring(face(-24,i*14,87),front*10*scale,left*8*scale,6),
                                 [face(-43,i*19,94+i*6)]])
        return

    # A navy collar, sailor's bonnet and cherry pompom. The crown is
    # pitched over one ear, with the ribbon wrapped just below the brim.
    parts.lathe(enamel(marine),pos(66,0,0),[(61,93),(71,105),(71,112),(62,118)],16)
    axis = (Z+left*.21-front*.13).normalized()
    parts.lathe(enamel(marine),head,[(54,52),(62,60),(62,74),(56,76)],16,axis)
    parts.lathe(enamel(cream),head,[(58,72),(74,77),(77,87),(70,95),(40,104),(0,106)],16,axis)
    parts.bead(enamel(coral),head+axis*115,(21,21,19),10,5,axis)
    badge = head+axis*65+front*62
    parts.bead(enamel(gold),badge,(10,10,4),8,3,front)
    # Knotted red neckerchief with two forked ends.
    knot = pos(127,0,101)
    for sign in (-1,1):
        parts.loft(enamel(coral),[[pos(146,sign*40,53)],
                   ring(pos(150,sign*20,75),f*6,side*15,5),[knot]])
    parts.bead(enamel(coral),knot,(17,17,16),9,4)


def lily(parts, x, y, radius, flower=False):
    base = Vector((x,y,level))
    # Leave a notch between the tips of the leaf.
    outline = [base + X*(radius*cos(a)) + Y*(.77*radius*sin(a)) + Z*(3+1.5*cos(2*a))
               for a in (i*tau/14+.25 for i in range(14))]
    for a,b in zip(outline,outline[1:]):
        parts.tile(0x79B351,[base+Z*2,a,b])
    if flower:
        for t in angles(7):
            d = X*cos(t)+Y*sin(t)
            parts.loft(0xFF96B5,[[base+Z*2],ring(base+d*17+Z*14,Z.cross(d)*12,Z*7,5),
                                  [base+d*29+Z*34]])
        parts.bead(gold,base+Z*14,(12,12,14),7,4)


def duck_pond(parts):
    center = Vector((1660,-837,level))
    # Wavy contours shared by the opaque water, shallows and grass banks.
    # Separate swatches meet at the same ring, avoiding coplanar overlays.
    def shore(rise, scale):
        return [center+(X*(742*cos(t))+Y*(431*sin(t)))*scale*(1+.078*cos(3*t)-.045*sin(5*t))
                + Z*rise for t in angles(36)]

    water = shore(0,.94)
    deep = shore(0,.74)
    parts.loft(enamel(0x23B8CF),[deep,[center]])
    parts.loft(enamel(0x37C9D5),[water,deep])
    for color,row in ((0x61DDDD,shore(0,1)),(0x246956,shore(17,1.032)),(0x79B351,shore(24,1.064)),
                      (0x4C9759,shore(-17,1.188))):
        parts.loft(color,[row,water])
        water = row

    # Leave the near waterline low. Clumps of sedge alternate with
    # sandstone on the far rim, tracing the same curve as the shallows.
    rim = shore(4,1.073)
    for i in (0, 4, 14, 17, 20, 24, 28, 33):
        tangent = (rim[(i+1)%len(rim)]-rim[i-1]).normalized()
        outward = tangent.cross(Z)
        for shift,radius,tint in ((-29,48,0xCBA886),(37,33,0xE2C49A)):
            p = rim[i]+tangent*shift
            # tangent × inward points up, so the stones have outward faces.
            parts.loft(tint,[ring(p-Z*17,tangent*radius,-outward*radius*.8,6),
                             ring(p+Z*radius*.61,tangent*radius*.74,-outward*radius*.61,6),
                             [p+Z*radius*.87]])
        if i < 16:
            continue
        root = rim[i]+outward*54-Z*13
        for j in (-1,0,1):
            d = tangent*(j*42)+outward*24
            parts.loft(0x79B351 if j else 0xABCA54,
                       [[root],ring(root+Z*79+d*.35,outward*10,tangent*21,4),
                        [root+Z*(150-j*j*27)+d]])
    # Clear the timber rail from the driver's seat. Stagger the ducklings
    # so that neither bill overlaps the wake of the next hull.
    duck(parts,1415,-788,2.75,1,True,-.82)
    duck(parts,1753,-932,2.95,.79,turn=-.60)
    duck(parts,2040,-785,3.54,.74,turn=-1.39)
    lily(parts,1275,-586,59,True)
    lily(parts,1377,-537,47)
    lily(parts,1810,-1086,45)
    lily(parts,2096,-610,47,True)
    # Sun flecks are opaque slivers to avoid sorting with the foreground.
    for x,y,r in ((1571,-542,46),(1629,-582,15),(1894,-638,29),(1963,-627,36),
                  (1424,-1082,49),(1305,-992,25),(1121,-813,24),(2216,-867,18)):
        q = Vector((x,y,level+1))
        parts.tile(enamel(mint),[q-X*r,q-Y*6,q+X*r,q+Y*6])
    # Bulrushes on the back bank frame the swimmers from the cockpit.
    for x,y,h,lean in ((1180,-1048,188,-28),(1227,-1041,215,29),(2205,-981,148,27)):
        p = Vector((x,y,level))
        tip = p+Z*h+X*lean
        parts.loft(0x338261,[ring(p,X*4,Y*4,5),ring(tip,X*3,Y*3,5)])
        parts.lathe(0x91543D,tip,[(0,-18),(12,-12),(12,36),(0,46)],7,tip-p)
        for sign in (-1,1):
            parts.loft(0xABCA54,[[p],ring(p+X*sign*24+Z*72,X*7,Y*16,4),
                                 [p+X*sign*55+Z*118]])
