"""Christmas garden apron, in Core millimetres. East X, north Y, up Z.

Keep the west snow family low, the southern foreground open in chase view
and the party lights beyond the pond. Everything here is non-interactive.
"""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, ring, angles
from penguin import sled

parts = Set('winter-edge')
rng = Random(231224)
snow, powder, packed = 0xF5FAFF, 0xDAEAFC, 0xAECDED
coal, twig, cedar = 0x21223B, 0x743D2A, 0x9C5036
cranberry, ribbon, cherry = 0xB81438, 0xF93148, (0xEF1232,.29,0)
peach, caramel, vanilla = 0xFF9199, 0xFF751D, 0xFFF2C6
# Brass paint and berries share an enamel batch, leaving a draw for the mallets.
gold, brass = (0xFFB32A,.29,0), (0xBD651F,.32,0)
pine, mint = 0x136651, 0x22BEB7
needles = [(0x103739,0x10614F,0x308251), (0x143B49,0x136664,0x3A9585),
           (0x1C4145,0x266F5C,0x5FA671)]


def ground(x, y):
    return X*x + Y*y - Z*59


def polar(a):
    return X*cos(a) + Y*sin(a)


def drift(x, y, length, width, height, angle=0, far=False):
    """Asymmetric windward ridge. The blue foot sinks into the apron."""
    base = ground(x, y)
    u, v = polar(angle), polar(angle+tau/4)
    phase = rng.random()*tau
    skew = rng.uniform(-.27,.27)
    outline = []
    for a in angles(8 if far else 15):
        scale = 1+.08*sin(3*a+phase)+.034*cos(5*a-phase)
        outline.append((u*(length*cos(a))+v*(width*sin(a)))*scale)

    def tier(r, z):
        return [base + d*r + u*(length*skew*z) + v*(width*.18*z)
                + Z*(height*z*(1+.11*sin(phase+d.dot(u)*6/length)) if z>0 else -12)
                for d in outline]

    edge = tier(.82,.43)
    parts.loft(powder, [tier(1,0), edge])
    parts.loft(powder if far else snow, [edge, tier(.51,.84),
                                         [base+u*(length*skew)+v*(width*.18)+Z*height]])


# Recess the second line of snow hills behind the trees. Individual, offset
# crests let the horizon show through the intervals between the groves.
for bank in [
        (-1720,-360,1390,790,321,1.3), (-2300,1600,1570,960,469,1.8),
        (-1190,3750,1740,840,640,.46), (1270,4810,2070,980,428,-.1),
        (3680,4580,1770,940,742,-.18), (5650,3540,1900,870,490,-.69),
        (6200,1140,1880,932,470,1.48), (5770,-1160,1820,953,362,.98),
        (3290,-1570,1910,641,328,-.11), (390,-1840,1840,840,420,.14)]:
    drift(*bank, far=True)

for bank in [
        # West, with a clearing for the snowman.
        (-390,70,542,315,120,1.28), (-239,486,289,152,82,1.65),
        (-980,631,624,435,205,.98), (-905,1820,698,403,219,1.35),
        (-270,2114,403,206,137,1.89), (-360,2730,553,326,161,1.34),
        # North. Low along the front of the fence, deeper on the cottage side.
        (383,2929,362,99,112,.03), (1484,2918,566,88,103,0),
        (2857,2933,494,99,138,.01), (2272,3597,555,431,247,-.4),
        (3207,3500,666,442,267,.22), (3987,3167,620,353,152,-.17),
        # East. Leave the entire skating pond and pair of skates uncovered.
        (4844,2606,525,364,158,-.15), (5368,1603,643,381,172,1.27),
        (5367,488,609,354,240,1.78), (4100,131,522,266,135,.06),
        (4562,-312,685,371,188,.49),
        # South. Leave the gaps between existing small lanterns visible.
        (71,-408,500,304,139,-.18), (616,-308,331,215,93,.25),
        (1171,-740,618,373,174,-.36), (1667,-241,389,151,72,.19),
        (2495,-557,596,371,162,.15), (2959,-287,291,132,90,-.3),
        (3624,-361,557,295,150,.13)]:
    drift(*bank)


def snow_cap(start, end, side, span, far):
    """Roll the outer lip over the branch, with the inner end buried in the needles."""
    axis = end-start
    up = axis.cross(side).normalized()
    across = up.cross(axis).normalized()
    sections = [[start]]
    # Wind gathers one side into a thicker roll. The outer two corners
    # curl down almost to the end, leaving an irregular lip against the sky.
    curl = sin(start.x*.027+start.y*.013)
    for t,r in ((.38,1),(.91,.79)):
        middle = start.lerp(end,t) + up*(span*.47*sin(t*tau*.5))
        middle += across*(curl*t*span*.34)
        sections.append([middle + across*(r*span*1.15*cos(a))
                         + up*(span*r*(.84*sin(a)+.22*curl*cos(a)))
                         + axis*(.055*cos(2*a)*t) for a in angles(3 if far else 5)])
    parts.loft(powder if far else snow, [*sections,[end+across*(curl*span*.3)]])


def conifer(x, y, height, radius, colors, far=False):
    """Stagger the shoots. Snow clings to individual sprays above the green tips."""
    base = ground(x,y)
    trunk = radius*.129
    parts.lathe(twig,base,[(trunk*1.35,0),(trunk,height*.39)],5 if far else 7)
    tilt = polar(rng.random()*tau)*rng.uniform(.05,.19)*radius
    counts = (10,8,8) if far else (16,14,12)
    spread = rng.uniform(.72,.89)
    green = needles[colors]
    # Keep the same outline, lean and random sequence across the garden.
    # A separate wind pattern picks which tips catch the powder.
    wind = Random(10000*x+y)

    for i,(z, width, rise) in enumerate(((.14,1,.43),(.36,spread,.416),(.576,spread*.71,.424))):
        root = base + Z*(height*z) + tilt*z
        phase = rng.random()*tau
        span = width*radius
        outline = []
        for j,a in enumerate(angles(counts[i])):
            u = polar(a+phase+rng.uniform(-.07,.07))
            length = rng.uniform(.9,1.08) if j%2 == 0 else rng.uniform(.58,.72)
            dip = rng.uniform(.05,.089) if j%2 == 0 else rng.uniform(-.015,.023)
            outline.append((u,length,dip))

        def tier(r,h,fold):
            return [root + tilt*(rise*h) + u*(span*r*(1+(length-1)*fold))
                    + Z*(height*(rise*h-dip*fold)) for u,length,dip in outline]

        edge, shoulder = tier(1,.09,1), tier(.63,.35,1.07)
        apex = root + (tilt+Z*height)*rise*.86
        parts.loft(green[0], [[root+Z*(height*.13)],edge])
        parts.spray(green[1], edge, apex)
        # The far branches have a short fork that stays inside the rim.
        loaded = wind.sample(range(0,counts[i],2), (counts[i]+2)//4 if far else counts[i]//4)
        for j in range(0,counts[i],2):
            u = outline[j][0]
            v = Z.cross(u)
            start = apex.lerp(root,.18)+u*span*.08
            if far:
                tip = root.lerp(edge[j],.81) + v*span*.39 + Z*height*wind.uniform(-.022,.029)
            else:
                tip = edge[j] + v*span*(.23+.06*sin(phase+j)) + Z*height*rng.uniform(-.021,.012)
            up = (tip-start).cross(v).normalized()
            # Curl the outer fork away from the next one so its illuminated
            # edge remains visible above the dark underskirt.
            mid = start.lerp(tip,.61) + up*(span*(.074 if j in loaded else .178))
            mid += v*span*.06*sin(phase+2*j)
            leaf = ring(mid,v*span*(.295 if far else .215),up*span*.136,3)
            parts.canopy(green[2] if (j+i)%4 else 0x48965D, [[tip],list(reversed(leaf)),[start]], (i+j)%3)
            if j in loaded:
                crest = shoulder[j].lerp(apex,.55) - u*span*.1
                end = shoulder[j].lerp(edge[j],wind.uniform(.62,.82)) + v*span*wind.uniform(-.08,.04)
                snow_cap(crest,end,v,span*wind.uniform(.206,.307),far)
            else:
                # The upwind tips split apart around a smaller spray.
                branch = edge[j] - v*span*(.32 if far else .18)
                bud = root.lerp(branch,.9) + Z*(span*.056*sin(phase+2*j))
                mid = start.lerp(bud,.63)+up*(span*.18)
                leaf = ring(mid,up*span*.115,-v*span*(.22 if far else .15),3)
                parts.canopy(0x55A974 if (j+i)%3 else 0x77A94F, [[bud],list(reversed(leaf)),[start]], (j+i)%3)

    # Curve the crown towards the original tip, offset from the upper branches.
    count = 4 if far else 5
    crest = base + tilt + Z*height
    root = base + (tilt+Z*height)*.756
    edge, shoulder = [], []
    for j,a in enumerate(angles(count*2)):
        u = polar(a+phase+tau/count*.35)
        r = radius*(.15 if j%2 else wind.uniform(.34,.42))
        edge.append(root+u*r-Z*height*(.045 if not j%2 else 0))
        shoulder.append(root+u*r*.58+Z*height*.108)
    parts.loft(green[1], [[root+Z*height*.08],edge,[crest]])
    for j in range(0,count*2,2):
        u = (edge[j]-root).normalized()
        v = Z.cross(u)
        p = edge[j] + v*radius*.146+Z*height*.018
        mid = p.lerp(crest,.45)+u*radius*.029
        leaf = ring(mid,u*radius*.087,v*radius*.16,3)
        parts.canopy(green[2], [[p],leaf,[crest]], j%3)
    for j in wind.sample(range(0,count*2,2),2):
        v = Z.cross((edge[j]-root).normalized())
        snow_cap(crest.lerp(shoulder[j],.1),shoulder[j].lerp(edge[j],.86),v,radius*.145,far)


# Small sisters live on the near side of each grove. The tallest are in
# the north behind the cottage and to the side of the pond, never over it.
for tree in [
        (-777,147,729,294,1), (-532,526,432,166,2),
        (-665,2329,884,325,0), (-1030,2705,579,243,1),
        (2162,3307,892,323,1), (3440,3386,1133,398,0),
        (4530,2877,776,312,2), (5310,2271,1056,361,1),
        (4950,129,695,255,0), (4397,-257,409,163,1),
        (2596,-745,510,206,1), (548,-782,554,228,0)]:
    conifer(*tree)

for tree in [
        (-1370,1007,1231,402,0),(-1646,1903,1416,477,1),
        (-740,3490,1556,562,1),(83,4027,1326,463,0),
        (2732,4175,1644,600,0),(4238,3920,1312,494,2),
        (5791,1695,1625,572,0),(5593,796,1307,419,1),
        (3676,-1428,900,352,1),(115,-1586,987,385,2)]:
    conifer(*tree,far=True)


def face(head, front, radius):
    right = Z.cross(front)
    for sign in (-1,1):
        eye = (front + right*(sign*.32) + Z*.21).normalized()
        p = head + eye*(.986*radius)
        parts.bead(coal,p,(radius*.101,radius*.123,radius*.057),9,5,eye)
        parts.bead(snow,p+(eye*.052-right*.025+Z*.046)*radius,(radius*.032,)*3,6,3)
        normal = (front+right*(sign*.661)-Z*.064).normalized()
        parts.bead(peach,head+normal*(.979*radius),
                   (radius*.175,radius*.10,radius*.044),8,4,normal)


def star(p, front, radius):
    right = Z.cross(front)
    outline = [p + (Z*cos(t)-right*sin(t))*radius*(.47 if j%2 else 1)
               for j,t in enumerate(angles(10))]
    parts.loft(gold, [[p-front*(radius*.34)],outline,[p+front*(radius*.34)]])


def snowman(base):
    front = polar(-.56)
    right = Z.cross(front)
    # Three hand-packed balls, a line of glossy buttons and a carrot.
    for z, r, h in ((108,154,132),(267,122,113),(425,106,99)):
        parts.bead(snow,base+Z*z,(r,r,h),18,10)
    head = base+Z*425
    face(head,front,106)
    for x in (-.34,-.179,0,.179,.34):
        n = (front+right*x-Z*(.365-x*x)).normalized()
        parts.bead(coal,head+n*104,(6,6,5),6,3,n)
    parts.lathe(caramel,head+front*99,[(16,-5),(17,6),(8,46),(4,54),(0,56)],11,
                front-Z*.072-right*.12)
    for z, reach in ((178,128),(247,119),(303,114)):
        parts.lathe(coal,base+Z*z+front*reach,[(12,-6),(12,4),(9,9),(0,10)],9,front)
    # Slouched cap, folded band, contrasting welt, and a fluffy pompom.
    hat = head+Z*45
    axis = (Z-right*.179).normalized()
    parts.lathe(cranberry,hat,[(101,10),(95,43),(83,68),(57,89),
                                (32,96),(0,97)],17,axis)
    parts.lathe(ribbon,hat,[(85,-8),(104,-8),(111,-3),(111,27),
                             (104,32),(89,32)],24,axis,paint=[(2,3,8)])
    parts.bead(vanilla,hat+axis*111,(35,35,36),12,7)
    pin = (front+right*.58+Z*.29).normalized()
    star(hat+axis*45+pin*92,pin,20)
    # The long end of the scarf wraps around the belly. Continue the
    # knitted stripes around the back so they show up from the shortcut.
    neck = base+Z*348
    axis = (Z+right*.13).normalized()
    parts.lathe(cranberry,neck,[(83,-25),(101,-27),(116,-18),(118,17),
                                (108,25),(79,29)],24,axis,paint=[(2,3,8)])
    fringe = (front+right*.577).normalized()
    across = Z.cross(fringe)
    folds = []
    for z, distance, swing in ((169,142,38),(183,138,31),(196,132,27),(208,128,24),
                               (228,124,20),(258,125,13),(286,123,6),(312,117,1),(342,103,0)):
        p = base+fringe*distance+Z*z+across*swing
        folds.append(ring(p,fringe*10,across*26,8))
    for k in range(len(folds)-1):
        parts.loft(vanilla if k in (1,3) else ribbon,folds[k:k+2])
    for offset in (-15,0,15):
        p = base+fringe*142+Z*171+across*(38+offset)
        parts.cord(cranberry,[p,p-Z*21+across*5+fringe*7],6,5,across)
    # Keep the shoulder inside the snowball when the mitten waves.
    def arm(shoulder, sign):
        elbow = base+right*(sign*170)+Z*295
        up = (right*(sign*.58)+Z*(1 if sign<0 else -.72)+front*.21).normalized()
        wrist = elbow+up*(83 if sign<0 else 56)
        parts.cord(twig,[shoulder,elbow,wrist],10,8,front)
        parts.lathe(vanilla,wrist,[(13,-8),(25,-7),(29,5),(26,16),(15,19)],10,up)
        parts.bead(ribbon,wrist+up*37,(29,27,36),10,6,up)
        thumb = up.cross(front)*sign
        parts.bead(cranberry,wrist+up*27+thumb*23,(12,13,22),8,4,up+thumb*.59)

    shoulder = base-right*91+Z*277
    with parts.pivot('LiveMitten', shoulder):
        arm(shoulder, -1)
    arm(base+right*91+Z*277, 1)


def drum(base, front):
    """The shell rests on the snow. Both sticks ride one cross-shaft in the toy."""
    side = Z.cross(front)
    center = base+front*167
    # A laced drum with rolled rims, the skin just below the upper hoop.
    parts.lathe(0x095D87,center,[(69,9),(69,63)],24,paint=[(0,1,4)])
    parts.lathe(gold,center,[(66,-4),(74,1),(74,8),(71,12),(68,12)],16)
    parts.lathe(gold,center,[(68,60),(74,62),(74,71),(71,74),(65,74),(64,68)],16)
    parts.lathe(vanilla,center,[(67,70),(0,70)],20)

    axle = base+Z*76
    with parts.pivot('LiveDrummer', axle):
        for sign in (-1,1):
            cross = side*sign
            paw = base+cross*77+front*86+Z*96
            shoulder = base+cross*53+front*24+Z*70
            axis = (paw-shoulder).normalized()
            parts.lathe(snow,shoulder,[(16,-9),(19,29),(15,54)],8,axis)
            parts.lathe(mint,shoulder,[(16,45),(21,48),(20,57),(14,61)],8,axis)
            parts.bead(ribbon,paw,(20,18,24),8,5,axis)
            parts.bead(cranberry,paw-cross*12+Z*8,(10,10,14),6,3,axis)
            # At maximum roll, one felt tip reaches the skin. The other
            # clears it by twice the travel of the 34 mm lever.
            tip = base+cross*34+front*181+Z*88
            stick = tip-paw
            parts.lathe(cedar,paw,[(0,-30),(5,-28),(4,stick.length)],7,stick)
            parts.bead(vanilla,tip,(11,11,11),8,5)


def bunny(base):
    """Snow drummer on the western apron, facing the two directions of travel."""
    front = polar(.14)
    right = Z.cross(front)
    body = base+Z*75
    head = base+Z*156+front*16
    parts.bead(powder,body,(88,88,86),13,8)
    parts.bead(snow,body-front*81,(32,32,32),8,5)
    parts.lathe(mint,base+Z*117,[(62,-14),(84,-10),(89,1),(83,15),(62,16)],15)
    parts.bead(gold,base+Z*111+front*85,(15,15,15),9,5)
    for sign in (-1,1):
        parts.bead(snow,base+Z*21+front*44+right*(sign*56),(32,40,23),8,5)
    drum(base,front)
    with parts.pivot('LiveRabbit', head):
        parts.bead(snow,head,(83,83,79),16,9)
        for sign in (-1,1):
            up = (Z+right*(sign*.46)-front*.23).normalized()
            ear = head+right*(sign*23)+up*(114+sign*9)
            parts.bead(snow,ear,(26,26,74),10,6,up)
            parts.bead(peach,ear+front*20,(13,13,54),8,5,up)
        face(head,front,83)
        parts.bead(0x9E515D,head+front*83,(10,8,6),8,5,front)
        for sign in (-1,1):
            parts.cord(coal,[head+front*83-Z*5,head+front*82-Z*11+right*(sign*8),
                             head+front*81-Z*9+right*(sign*15)],2.4,5,front)


def music_box(base):
    # The west bank has 145 mm sprigs, reaching 224 mm from the rail.
    # Keep the drum behind them and lift it above the lip of the snow.
    def row(scale, h):
        return ring(base+Z*h, X*(203*scale), Y*(146*scale), 24)

    parts.loft(pine,[row(.95,-14),row(.97,13),row(.97,79)])
    parts.loft(gold,[row(.97,79),row(1,83),row(1,93),row(.96,97)])
    parts.loft(snow,[row(.96,97),row(.92,105),[base+Z*105]])
    for i in (-1,0,1):
        theta = i*tau/12
        radial = X*(203*cos(theta))+Y*(146*sin(theta))
        normal = (X*(146*cos(theta))+Y*(203*sin(theta))).normalized()
        star(base+radial*.982+Z*48,normal,24 if i==0 else 17)
    bunny(base-X*77-Y*10+Z*105)


snowman(ground(-421,1436))
music_box(ground(-421,1020))
for x,y,r in [(-207,1506,47),(-235,1589,55),(-300,1662,41),(-211,1644,23),
              (-285,720,32),(-373,832,54)]:
    parts.bead(snow,ground(x,y)+Z*(r*.54),(r,r,r),8,4)


bulbs = (0xFFF2A5, 0xFF3B52, 0x28FFD1, 0xFFBD2F)


def string_lights():
    """Party lights over the outer bank, always behind the skating gear."""
    posts = []
    strands = ([], [])
    for x,y,h in ((4863,429,420),(4921,1258,537),(4852,2207,395)):
        foot = ground(x,y)
        top = foot+Z*h
        parts.lathe(cedar,foot,[(28,0),(24,h)],8)
        parts.lathe(pine,foot,[(35,0),(35,52),(27,71)],8)
        parts.lathe(cranberry,top,[(23,-68),(32,-62),(32,-5),(22,9)],8)
        parts.lathe(gold,top,[(33,-48),(33,-35)],8)
        parts.lathe(snow,top,[(34,-12),(38,-4),(34,9),(20,17),(0,17)],8)
        star(top+Z*51,polar(tau/2+(y-1300)*.0005),53)
        posts.append(top-Z*49)
    for k,(a,b) in enumerate(zip(posts,posts[1:])):
        curve = [a.lerp(b,i/7)-Z*((i*(7-i))*(10+k)) for i in range(8)]
        parts.cord(0x263448,curve,4.5,4)
        for i,p in enumerate(curve[1:-1]):
            parts.lathe(brass,p,[(13,-17),(13,1),(8,6),(0,6)],5)
            strands[i%2].append((p,bulbs[(i+k*2)%4]))
            parts.bead(vanilla,p-X*18+Z*(-39)-Y*5,(5,5,8),5,2)
    for name,lamps in zip(('LiveLightsA','LiveLightsB'),strands):
        with parts.pivot(name,posts[1]):
            for p,color in lamps:
                parts.lathe(color,p,[(0,-68),(15,-62),(21,-49),(20,-34),(10,-16)],9)


string_lights()


def holly(x,y,size,angle):
    """Folded leaves poke through the near drifts in little trios."""
    foot = ground(x,y)
    # The lower half of each mound was entirely buried in the snow.
    parts.loft(powder,[ring(foot-Z*2,X*(size*.72),Y*(size*.61),8),
                       ring(foot+Z*(size*.35),X*(size*.51),Y*(size*.43),8),
                       [foot+Z*(size*.50)]])
    crown = foot+Z*size
    # The berries and mound cover both ends of each stem.
    parts.lathe(twig,foot,[(size*.059,0),(size*.059,size)],4)
    for i,offset in enumerate((0,2.2,4.44)):
        along = polar(angle+offset)
        across = Z.cross(along)
        tip = along*size*.8 + Z*(size*(.54 if i==0 else .19))
        for sign in (-1,1):
            # One fan on each side of the crease gives the leaf its teeth.
            edge = [crown+tip*t+across*(size*w*sign)-Z*(size*h)
                    for t,w,h in [(.22,.216,.12),(.39,.159,.09),(.60,.245,.134),
                                  (.72,.127,.073),(1,0,0)]]
            outline = [crown,*edge]
            ridge = crown+tip*.46+Z*(size*.08)
            if sign>0:
                outline.reverse()
            for a,b in zip(outline,outline[1:]):
                parts.tile((0x11816B,pine)[sign>0],[ridge,a,b])
    for i in range(3):
        p = crown + polar(angle+tau*i/3)*(size*.158) + Z*(size*(.132+.055*i))
        parts.bead(cherry,p,(size*.148,)*3,5,3)


for stem in [
        (-200,724,92,.5),(-173,1845,106,0),(-319,2420,141,1.8),
        (862,2921,123,4.8),(2187,2903,91,4.0),(3284,2910,94,5.6),
        (3636,366,93,3.8),(4471,2372,107,3.1),
        (432,-174,94,1.8),(1054,-220,108,3.1),
        (2141,-204,83,.3),(3055,-200,117,1.7)]:
    holly(*stem)

sled(parts, star)

# Include even the buried edges in the clearances. Coordinates are rounded
# outwards from the existing ice bank and both skates, in the same frame.
for vertices,_ in parts.batches():
    for x,y,z in vertices:
        assert not (0 <= x <= 3500 and 0 <= y <= 2800), (x,y,z)
        assert not (3480 <= x <= 4780 and 472 <= y <= 2167), (x,y,z)
        assert not (3820 <= x <= 4160 and 2100 <= y <= 2650), (x,y,z)

triangles = sum(len(face)-2 for _, faces in parts.batches() for face in faces)
assert triangles <= 23_553, triangles
parts.save(emissive=bulbs)
