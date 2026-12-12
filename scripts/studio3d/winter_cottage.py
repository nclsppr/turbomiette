"""Christmas cottage trim, at the existing garden's north fence.

All dimensions in mm. Keep OutdoorArt.perimeter's lit panes, wall, roof
and fence as the backing, including their original 0.36 radian roof pitch.
"""
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

sys.path.insert(0,str(Path(__file__).parent))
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
    parts.lathe(mat,p,[(r,-2),(r,2),(r*.7,4),(0,4)],7,front)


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
    parts.cord(spruce,ring(center,X*62,Z*62,21),17,8,front,closed=True)
    for i,a in enumerate(angles(15)):
        radial = X*cos(a)+Z*sin(a)
        tangent = Z*cos(a)-X*sin(a)
        p = center+radial*62+front*6
        parts.bead(wintergreen if i%2 else sage,p,(15,18,24),7,4,tangent+radial*.53)
        if i%2:
            parts.bead(gold if i%3 else ruby,p+front*14,(9,9,9),7,4)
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
        parts.cord(spruce,points,4,6)
        for j in range(1,10,2):
            p = points[j]
            parts.lathe(brass,p,[(9,-19),(11,-16),(11,-11),(7,-8),(7,1),(0,3)],7)
            strands[(j//2+i)%2].append(p)
    # Leave the star and the door's fanlight lit continuously.
    for name,color,positions in zip(('LiveLightsA','LiveLightsB'),(honey,candle),strands):
        with parts.pivot(name,point(0,3020,830)):
            for p in positions:
                parts.lathe(color,p,[(0,-55),(11,-50),(15,-40),(14,-29),(8,-17)],10)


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
    parts.bead(snow,base+Z*404,(117,108,38),14,6)


def palisade():
    # The long lower ledge receives less snow than the exposed upper one.
    cornice(point(-1070,2941,391),point(2610,2941,391),29,28,85)
    for x,w in ((-960,363),(-451,502),(254,631),(1006,754),(2022,567)):
        cornice(point(x,2939,139),point(x+w,2939,139),25,17,14)
    for i in range(18):
        x = i*3500/17-980
        # Leave the original white caps in place and extend their snow
        # forward. Unequal lips break up the regular spacing of the posts.
        z = 574+rng.uniform(-7,6)
        cornice(point(x-70,2962,z),point(x+72,2962,z),28,rng.uniform(18,30),6)
        for h in (360,110):
            nail(point(x,2928,h),10,iron)
            nail(point(x,2923,h),6,nails)


shell()
window(-420)
window(420)
door()
wreath()
lights()
chimney()
palisade()

parts.save(emissive=(honey, candle))
