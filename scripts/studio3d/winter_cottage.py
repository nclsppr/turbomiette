"""Christmas cottage trim, at the existing garden's north fence.

All dimensions in mm. Keep OutdoorArt.perimeter's lit panes, wall, roof
and fence as the backing, including their original 0.36 radian roof pitch.
"""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

sys.path.insert(0,str(Path(__file__).parent))
from winter_robin import roof_snow, robin
from outdoor_mesh import Set, X, Y, Z, ring, angles, soft_rectangle

parts = Set('winter-cottage')
rng = Random(251212)
snow, frost = 0xF5FAFF, 0xDAEAFC
walnut, bark, cedar, pinewood = 0x542B26, 0x723422, 0xAD542F, 0xDF9252
boards = (0xB96941, 0xBD7045, 0xB8643C, 0xCB7949)
spruce, sage, wintergreen = 0x12443F, 0x156958, 0x2F866C
berry, scarlet, ruby = 0x9E1730, 0xC52032, (0xF4343B,.33,0)
brass, gold = (0xB57032,.35,.47), (0xFFC358,.29,.45)
iron, nails = (0x384551,.41,.38), (0x82929B,.43,.45)
candle, honey = 0xFFF6B8, 0xFFBD48
sides = (-1,1)
front = -Y


def point(x,y,h):
    """X is relative to the centre of the gable, Y is absolute north."""
    return X*(980+x) + Y*y + Z*h


def beam(mat, a, b, width, depth, bevel=2):
    # Separate end grain from the soft highlights along the moulding.
    up = (b-a).cross(Y).normalized()
    profile = [up*u+front*v for u,v in soft_rectangle(width/2,depth/2,bevel,1)]
    start, end = [[p+d for d in profile] for p in (a,b)]
    parts.loft(mat, [start,end])
    parts.tile(mat,start[::-1])
    parts.tile(mat,end)


def plank(mat,x,y,h,w,d,size,bevel=2):
    p = point(x,y,h)
    along, width = (X*w/2,size) if w>size else (Z*size/2,w)
    beam(mat,p-along,p+along,width,d,bevel)


def nail(p,r=6,mat=brass):
    # The pin shank is inside the wood. A single bevel catches the light.
    parts.lathe(mat,p,[(r,-2),(r*.87,2),(0,4)],5 if r<=6 else 6,front)


def star(p,r,mat):
    edge = [p+(Z*cos(a)-X*sin(a))*r*(.44 if i%2 else 1)
            for i,a in enumerate(angles(10))]
    parts.loft(mat,[[p+Y*(r*.23)],edge,[p+front*(r*.34)]])


def cornice(a,b,width,height,count):
    """Snow rolls forward over a ledge, with a shallower, blue underside."""
    up = (b-a).cross(Y).normalized()
    rows = []
    for j in range(count+1):
        p = a.lerp(b,j/count)
        w = width*rng.uniform(.91,1.08)
        h = height*rng.uniform(.74,1.18)
        if j in (0,count):
            w *= .8
            h *= .53
        lip = rng.uniform(.26,.65)
        rows.append([p+Y*(w*y)+up*(h*z) for y,z in
                     ((-.78,-lip),(-.21,-.37),(.77,-.16),(.93,.43),
                      (.52,.84),(-.08,1.03),(-.78,.76),(-1,.11))])
    if a.y < 3000:
        # Keep both ends of each lip. The snow on the fence needs fewer
        # stations than the gable. Sample first so the seeded shapes stay put.
        rows = rows[:count:2] + [rows[-1]]
    parts.loft(snow,rows)
    parts.tile(snow,rows[0][::-1])
    parts.tile(snow,rows[-1])


def shell():
    # Shadow gaps between clapboards let the original wood show through.
    for i in range(12):
        plank(boards[i%4],0,3125,4+78*i,1496,13,76,3)
    for i,w in enumerate((1316,1018,714,413,136)):
        plank(boards[(i+2)%4],0,3125,938+i*55,w,14,54,3)
    # The ridge is hollow behind the stock roof. Close both gable ends.
    for y in (3129,3751):
        edge = [point(x,y,z) for x,z in ((-691,950),(691,950),(0,1218))]
        parts.tile(bark,edge if y==3129 else edge[::-1])
    plank(walnut,0,3096,909,1435,67,71,7)
    plank(pinewood,0,3058,929,1425,11,11,2)
    for sign in sides:
        x = sign*715
        plank(walnut,x,3110,447,76,70,938,6)
        plank(cedar,x,3073,436,51,13,866,4)
        plank(bark,x,3081,802,89,54,66,5)
        for y,z in ((3066,103),(3054,808),(3062,917)):
            nail(point(x,y,z),10)
        beam(bark,point(sign*282,3098,931),point(sign*158,3098,1112),35,45,4)
        beam(walnut,point(sign*527,3091,937),point(sign*442,3091,1045),54,50,5)
        # Match the centre and length of the existing rotated roof slabs.
        middle = point(sign*390,3055,1080)
        along = X*cos(.36)-Z*(sign*sin(.36))
        up = along.cross(Y)
        for color,dy,dz,width,depth in [(walnut,-10,-15,85,49),
                                        (cedar,-37,-16,48,13),
                                        (pinewood,-45,-27,10,7)]:
            p = middle+Y*dy+up*dz
            beam(color,p-along*480,p+along*480,width,depth,3)
        p = middle+up*32+front*17
        cornice(p-along*478,p+along*478,48,35,25)
        # A few short icicles on the ends, clear of the main focal point.
        for dist,h in ((296,68),(322,39),(363,54),(411,94),(440,45)):
            tip = p+along*(sign*dist)-Y*36
            parts.lathe(frost,tip,[(0,-h),(7,-h*.43),(11,-8),(8,7)],7)
    # Recessed gold star within a turned attic vent.
    center = point(0,3114,1034)
    parts.lathe(walnut,center,[(95,-6),(102,14),(96,29),(87,34),(0,34)],24,front)
    parts.lathe(spruce,center,[(76,31),(73,37),(0,37)],24,front)
    parts.lathe(pinewood,center,[(84,32),(85,40),(79,45),(73,42),(72,32)],24,front)
    star(center+front*44,65,honey)
    for x in (-137,137):
        nail(point(x,3116,1007),10,gold)


def window(x):
    # Leave all four panes open to the original lamp. The narrow, upper
    # transom and the two-tone surrounds sit over the existing mullions.
    for sign in sides:
        plank(walnut,x+sign*152,3092,580,29,39,360,4)
        plank(pinewood,x+sign*141,3071,580,11,10,332)
        plank(bark,x,3090,580+sign*168,343,39,32,4)
        plank(pinewood,x,3069,580+sign*156,292,11,11)
        # Painted shutters with narrow stiles, battens and inset stars.
        mid = x+sign*215
        plank(spruce,mid,3107,580,88,29,321,4)
        for j in (-1,0,1):
            plank(sage if j else wintergreen,mid+28*j,3089,580,26,14,310)
        for h in (457,701):
            plank(spruce,mid,3079,h,89,13,21)
            for dx in (-30,30):
                nail(point(mid+dx,3072,h),4)
        star(point(mid,3082,580),26,pinewood)
    plank(cedar,x,3087,580,16,15,313)
    plank(cedar,x,3086,580,283,15,15)
    plank(bark,x,3098,662,286,13,9)
    plank(walnut,x,3089,397,385,82,29,5)
    cornice(point(x-197,3071,416),point(x+197,3071,416),41,21,13)
    cornice(point(x-178,3088,763),point(x+178,3088,763),36,17,12)


def christmas_window(x):
    """Paper silhouettes between the warm glazing (3108) and frame (3095)."""
    def cutout(color, y, profile):
        # Both windows share one stencil, reversed in the second pane.
        facing = 1 if x > 0 else -1
        edge = [point(x+facing*dx,y,h) for dx,h in profile]
        normal = sum(a.x*b.z-a.z*b.x for a,b in zip(edge,edge[1:]+edge[:1]))
        parts.tile(color,edge if normal>0 else edge[::-1])

    for sign in sides:
        for i,mat in enumerate((berry,scarlet,berry,scarlet)):
            # Taper the folds to the brass tiebacks, then fan out again.
            rows = []
            for h,reach in [(427,49),(531,15),(577,21),(644,48),(696,82),(731,125)]:
                width = reach/4
                rows.append([point(x+sign*(143-(i+j)*width),3070+(j-.5)**2*26,h)
                             for j in (0,.5,1)])
            for a,b in zip(rows,rows[1:]):
                for j in range(2):
                    face = [a[j],a[j+1],b[j+1],b[j]]
                    parts.tile(mat,face if sign<0 else face[::-1])
        beam(gold,point(x+sign*119,3069,531),point(x+sign*143,3069,531),11,15)
        nail(point(x+sign*120,3062,529),7,gold)
        star(point(x+sign*45,3091,688),16,cedar)

    # A spruce, its treetop and the cat watching it from the other side.
    cutout(walnut,3104,[(-63,574),(-63,606),(-55,606),(-55,574)])
    for i in range(3):
        w = 42-i*9
        h = 585+i*18
        cutout((spruce,sage,wintergreen)[i],3103-i,
               [(-59-w,h),(-59,h+32),(-59+w,h)])
    star(point(x+(-59 if x>0 else 59),3098,651),10,scarlet)
    cutout(walnut,3103,[(24,575),(27,592),(37,607),(49,611),
                       (61,606),(70,592),(72,575)])
    cutout(walnut,3102,[(25,627),(25,647),(38,636),(49,638),(58,636),
                       (70,647),(70,622),(64,612),(51,606),(34,610),(26,617)])
    cutout(berry,3100,[(30,601),(30,609),(65,609),(65,601)])
    direction = 1 if x>0 else -1
    for dx in (38,56):
        # A wink from the west window. Keep the paper eyes slightly in
        # front of the dark silhouette, even after mesh quantisation.
        if x<0 and dx==56:
            cutout(candle,3098,[(51,621),(56,625),(61,621),(56,623)])
        else:
            nail(point(x+direction*dx,3101,623),3,candle)
            cutout(walnut,3096,[(dx-1,623),(dx,626),(dx+1,623),(dx,620)])
    cutout(ruby,3098,[(44,618),(50,618),(47,615)])
    for dx,h in [(-64,631),(-52,618),(-74,604),(-47,596)]:
        nail(point(x+direction*dx,3100,h),4,honey)
    star(point(x+direction*47,3098,603),6,honey)
    parts.cord(walnut,[point(x+direction*dx,3101,h) for dx,h in
                       [(65,583),(79,585),(86,594),(84,608),(90,615)]],4,6,Y)


def festival():
    """Five groups follow the post spacing and leave the course side clear."""
    for post in (1,5,9,13,16):
        x = post*3500/17-980
        for s in sides:
            # Evergreen fans peek out from under the folded velvet loops.
            for j in range(3):
                base = point(x+s*32,2918,350)
                tip = point(x+s*(170-j*24),2912,378-j*39)
                axis = (tip-base).normalized()
                up = axis.cross(Y)
                mid = base.lerp(tip,.55)
                parts.loft((spruce,wintergreen,sage)[j],
                           [[base],ring(mid,up*23,front*14,6),[tip]])
            for dx,h,r,mat in [(87,339,15,ruby),(112,351,12,scarlet),(112,327,11,ruby)]:
                p = point(x+s*dx,2901,h)
                parts.bead(mat,p,(r,r,r),5,3)
            base = point(x+s*10,2892,361)
            for j in (-1,1):
                end = point(x+s*(42+j*18),2895,239+j*11)
                edge = [base,point(x+s*(39+j*15),2879,301),end,
                        point(x+s*40,2890,258)]
                parts.tile(berry if j==1 else scarlet,edge if j*s<0 else edge[::-1])
            # Pinched at the knot, broad, hollow and rolled at the edges.
            rows = [ring(point(x+s*d,2888,h),Z*r,front*(r*.66*s),8)
                    for d,h,r in ((5,365,15),(44,374,34),(75,378,46),
                                  (82,379,41),(62,376,27),(17,366,8))]
            parts.loft(scarlet,rows[:2])
            # A narrow gilt stripe follows both faces of the fold.
            rim = [a.lerp(b,.73) for a,b in zip(rows[1],rows[2])]
            parts.loft(berry,[rows[1],rim])
            parts.loft(honey,[rim,rows[2]])
            parts.loft(scarlet,rows[2:4])
            parts.loft(berry,rows[3:])
        center = point(x,2866,360)
        parts.bead(gold,center,(31,22,30),9,5)
        star(center+front*19,23,candle)


def door():
    # Cedar frame, arched planks and a diamond fanlight.
    plank(walnut,0,3100,314,312,44,682,5)
    for i in range(-3,4):
        h = 628-6*i*i
        plank(scarlet if i%2 else berry,i*37,3071,h/2,36,23,h,3)
    for sign in sides:
        plank(cedar,sign*144,3070,274,31,42,566,4)
        plank(pinewood,sign*132,3049,274,8,9,566)
    for radius,y,thick,mat in [(145,3070,20,cedar),(132,3049,5,pinewood)]:
        path = [point(radius*cos(tau*i/32),y,551+radius*.69*sin(tau*i/32))
                for i in range(17)]
        parts.cord(mat,path,thick,8,Y)
    for color,r,y in ((walnut,54,3058),(honey,41,3056)):
        parts.tile(color,[point(dx*r,y,550+dz*r) for dx,dz in ((1,0),(0,1),(-1,0),(0,-1))])
    plank(cedar,0,3053,550,78,6,6)
    plank(cedar,0,3053,550,6,6,78)
    for z in (74,493):
        plank(iron,-98,3053,z,60,8,17)
        nail(point(-79,3048,z),5)
    nail(point(92,3058,284),17)
    parts.bead(gold,point(92,3038,284),(15,15,15),10,6)
    plank(bark,0,3067,7,365,110,43,4)
    cornice(point(-189,3037,28),point(189,3037,28),29,18,11)



def wreath():
    center = point(0,3040,400)
    parts.cord(spruce,ring(center,X*62,Z*62,18),17,6,front,closed=True)
    for i,a in enumerate(angles(15)):
        radial = X*cos(a)+Z*sin(a)
        tangent = Z*cos(a)-X*sin(a)
        p = center+radial*62+front*6
        parts.bead(wintergreen if i%2 else sage,p,(15,18,24),6,4,tangent+radial*.53)
        if i%2:
            parts.bead(gold if i%3 else ruby,p+front*14,(9,9,9),6,3)
    bow = center-Z*61+front*23
    for sign in sides:
        axis = X*sign+Z*.22
        parts.bead(ruby,bow+axis*16,(10,14,18),8,5,axis)
        beam(scarlet,bow,bow+X*(sign*17)-Z*33,12,6)
    parts.bead(gold,bow+front*5,(9,9,9),8,4)


def lights():
    # Keep the cord just under the truss, in four shallow arcs. The two
    # bulb paints are flagged as emissive for both packagers at save time.
    strands = ([], [])
    for i in range(5):
        x = (i-2)*335
        nail(point(x,3062,896),11)
        parts.lathe(brass,point(x,3060,896),[(5,0),(5,34),(0,35)],8,front)
        if i==4:
            break
        points = [point(x+j*33.5,3028-j*(10-j)*.46,896-j*(10-j)*1.69)
                  for j in range(11)]
        parts.cord(spruce,points,4,4)
        for j in range(1,10,2):
            p = points[j]
            parts.lathe(brass,p,[(9,-19),(11,-13),(7,1),(0,3)],6)
            strands[(j//2+i)%2].append(p)
    # Leave the star and the door's fanlight lit continuously.
    for name,color,positions in zip(('LiveLightsA','LiveLightsB'),(honey,candle),strands):
        with parts.pivot(name,point(0,3020,830)):
            for p in positions:
                parts.lathe(color,p,[(0,-55),(11,-50),(15,-40),(14,-29),(8,-17)],8)


def chimney():
    # A short, capped stack behind the ridge. Keep all faces finished
    # for the reverse view from above the circuit.
    base = point(509,3613,997)
    for i,(w,d,h,mat) in enumerate(((164,145,355,bark),(193,184,30,walnut),
                                   (207,195,32,cedar),(222,204,21,frost))):
        z = (0,326,355,385)[i]
        outline = [base+X*x+Y*y for x,y in soft_rectangle(w/2,d/2,11,2)]
        top = [v+Z*(z+h) for v in outline]
        parts.loft(mat,[[v+Z*z for v in outline],top])
        parts.tile(mat,top)
    for row in range(5):
        for j in (-1,1):
            x = 509+j*38+(8 if row%2 else -8)
            plank(boards[(row+j)%4],x,3538,1116+row*45,72+j*(14 if row%2 else -14),
                  10,39,3)
    # Alternating courses on both exposed returns of the stack.
    for s in sides:
        for row in range(4):
            for j in (-1,1):
                split = (1 if row%2 else -1)*10
                w = 33-j*split
                p = base + X*(s*82) + Y*(j*35+split) + Z*(164+row*45)
                parts.loft(boards[(row+j)%4], [
                    [p+X*(s*t)+Y*(s*dy)+Z*dh for dy,dh in
                     ((-r,-h),(r,-h),(r,h),(-r,h))]
                    for t,r,h in ((-1,w,20),(5,w-3,17))] +
                    [[p+X*(s*6)]])
    parts.bead(snow,base+Z*404,(117,108,38),14,6)
    robin(parts,base+Z*442)


def post_cap(x):
    """A single drift around the junction of the stock post and its cap.

    OutdoorArt has a 130 × 45 mm upright centred at depth 2980. Its top
    intersects a 150 × 64 mm oval of snow. Start inside the timber, then
    clear both silhouettes before rolling back towards the crown.
    """
    centre = point(x,2980,0)
    lip = rng.uniform(526,536)
    crest = rng.uniform(605,617)
    wind = rng.uniform(-11,11)
    edge = [(1,0),(.94,.58),(.65,.92),(0,1),(-.65,.92),(-.94,.58),
            (-1,0),(-.94,-.58),(-.65,-.92),(0,-1),(.65,-.92),(.94,-.58)]
    folds = [rng.uniform(-6,5) for _ in edge]

    def contour(w,d,z,sway,drop):
        return [centre+X*(w*u+sway*wind)+Y*(d*v-3*sway)+Z*(z+drop*h)
                for (u,v),h in zip(edge,folds)]

    parts.loft(snow, [
        contour(58,19,lip+6,0,1),
        contour(76,39,lip,0,1),
        contour(83,46,561,0,.8),
        contour(74,38,588,.35,.5),
        [centre+X*wind+Z*crest],
    ])


def palisade():
    # The long lower ledge receives less snow than the exposed upper one.
    cornice(point(-1070,2941,391),point(2610,2941,391),29,28,85)
    for x,w in ((-960,363),(-451,502),(254,631),(1006,754),(2022,567)):
        cornice(point(x,2939,139),point(x+w,2939,139),25,17,14)
    for i in range(18):
        x = i*3500/17-980
        post_cap(x)
        for h in (360,110):
            # The bright head closes the iron socket. Share their hexagonal rim.
            pin = point(x,2928,h)
            parts.lathe(iron,pin,[(10,-2),(8,2)],6,front)
            parts.lathe(nails,pin,[(8,2),(0,9)],6,front)


shell()
window(-420)
window(420)
door()
wreath()
lights()
chimney()
roof_snow(parts,point)
palisade()
christmas_window(-420)
christmas_window(420)
festival()


def fawn():
    """A carved fawn, with its front hooves over the drift on post five."""
    cinnamon, caramel, vanilla = 0xAA4825, 0xEB883B, 0xFFF1C5
    pink, turquoise, mint = 0xFF8276, 0x008A91, 0x6BE5C1
    ink = (0x26132C,.26,0)
    middle = point(5*3500/17-980,2976,724)

    def at(x,h,d=0):
        return middle+X*x+Z*h+front*d

    def oval(mat,x,h,d,w,r,steps=9):
        parts.tile(mat,ring(at(x,h,d),X*w,Z*r,steps))

    def cut(mat,path,d,thick=0):
        rim = [at(x,h,d) for x,h in path]
        if thick:
            back = [p+Y*thick for p in rim]
            parts.loft(mat,[back,rim])
            parts.tile(mat,back[::-1])
        parts.tile(mat,rim)

    # Sink both hooves into the snow. Match the rabbit's knitted stripes.
    parts.bead(cinnamon,at(0,-100),(54,46,48),10,5)
    for s in sides:
        parts.bead(caramel,at(s*44,-98,13),(20,22,33),7,4)
        parts.bead(walnut,at(s*44,-119,27),(21,22,19),8,4)
    c = at(0,-93)
    parts.lathe(turquoise,c,[(43,-8),(58,-6),(59,4)],14)
    parts.lathe(mint,c,[(59,4),(59,11)],14)
    parts.lathe(turquoise,c,[(59,11),(57,18),(42,21)],14)
    parts.bead(gold,at(0,-95,57),(15,12,14),9,4)
    oval(walnut,0,-100,68.6,4,3)
    parts.lathe(brass,at(0,-95,57),[(13,-2),(16,0),(13,2)],10)

    # Broad cheeks taper into a softly squared forehead.
    rows = [ring(at(0,h,d),X*w,Y*r,20) for h,w,r,d in [
        (-81,38,37,0),(-68,69,57,3),(-43,99,73,6),(-20,106,81,6),
        (9,102,78,3),(40,90,68,0),(63,65,49,-2),(73,32,28,-4)]]
    parts.loft(caramel,[[at(0,-84)]]+rows+[[at(0,76,-4)]])
    for s in sides:
        # Flat velvet inside swept ears, with a darker rolled edge.
        def mirror(path):
            return [(x*s,h) for x,h in path[::s]]

        ear = [(68,13),(108,15),(132,25),(147,44),(150,62),
               (143,67),(117,68),(95,63),(76,48)]
        cut(cinnamon,mirror(ear),15,27)
        cut(pink,mirror([(85,24),(113,28),(133,42),(140,58),
                         (118,57),(99,51)]),16.5)
        horn = [(42,50),(58,46),(76,69),(104,80),(107,87),(103,94),
                (94,95),(80,90),(84,113),(80,120),(72,121),(66,115),
                (62,95),(52,106),(44,106),(39,101),(40,93),(58,74)]
        # A light maple face on a darker edge keeps the fork visible against the wood.
        back = [at(x,h,-15) for x,h in mirror(horn)]
        rim = [at(x,h,5) for x,h in mirror(horn)]
        face = [at(x*.94+4*s,h*.94+5,9) for x,h in mirror(horn)]
        parts.tile(walnut,back[::-1])
        parts.loft(cinnamon,[back,rim])
        parts.loft(pinewood,[rim,face])
        parts.tile(0xFFCC72,face)
        parts.bead(snow,at(s*75,118,-2),(11,13,7),7,3)
        # Glazed eyes, cheeks and little cream spots above each brow.
        parts.bead(ink,at(s*45,1,73),(14,19,11),9,5,front)
        parts.bead(snow,at(s*45-3,6,82),(5,5,3.5),6,3,front)
        parts.bead(snow,at(s*45+5,-5,82),(2.5,2.5,2.4),5,3,front)
        parts.bead(pink,at(s*69,-22,66),(7,14,5),8,3,front+X*(s*.68))
        for x,h,d in [(23,40,64),(36,31,66),(12,28,71)]:
            parts.bead(vanilla,at(s*x,h,d),(5,6,4),6,3,front+Z*.4+X*(s*x/110))

    parts.bead(vanilla,at(0,-37,73),(53,33,23),14,5,front)
    parts.bead(ink,at(0,-24,96),(22,14,13),10,5,front)
    parts.bead(snow,at(-7,-20,106),(5,3,3.5),6,3,front)
    parts.cord(walnut,[at(x,h,94) for x,h in
                       [(-16,-43),(-10,-49),(0,-51),(10,-49),(16,-43)]],2.6,5,Y)


fawn()

parts.save(emissive=(honey, candle))
