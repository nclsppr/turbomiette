"""Personal effects in the three glazed coupés. All dimensions in millimetres."""
from math import cos, hypot, sin, tau

from coachwork import bar, box, mesh, paint, solid


def scuttle(path, floor, mat, radius, lift):
    # Share the section at each turn, with a mitre on the angle bisector.
    edges = []
    for (x,y),(u,v) in zip(path,path[1:]):
        length = hypot(u-x, v-y)
        edges.append(((y-v)/length,(u-x)/length))
    rows = []
    for (x,y),a,b in zip(path,[edges[0]]+edges,edges+[edges[-1]]):
        scale = radius/(1+a[0]*b[0]+a[1]*b[1])
        dx,dy = (a[0]+b[0])*scale,(a[1]+b[1])*scale
        rows.append([(x+dx*cos(t), y+dy*cos(t), floor(x)+lift+radius*sin(t))
                     for t in (i*tau/6 for i in range(6))])
    solid('Scuttle',mat,rows)


def cabin(driver, seat, liner, frame, seal):
    # The liner is a sloping plane. Fit the shelf, welts and passenger
    # to it rather than burying them in the steep nose of Prune's car.
    rear, nose, height, rise = liner
    slope = rise/(nose-rear)

    def floor(x):
        return height + (nose-x)*slope

    bright, dark = {
        'bob': ('19D9E9', '1B4899'),
        'prune': ('FF39AE', '542085'),
        'baron': ('FFD259', '93334F')
    }[driver]
    piping = paint('Seat welt', bright)
    bolster = paint('Upholstery', dark, .56)
    cream = paint('Biscuit icing', 'FFF2CB')
    x = seat[0]+101
    for side in (-1, 1):
        # A head restraint and vertical piping on each side of the bench.
        y = side*45
        box('Headrest', bolster, (seat[0]-66, y, seat[2]+65), (22, 65, 36), 9)
        box('Headrest inset', piping, (seat[0]-56, y, seat[2]+69), (3, 43, 4), 1)
        bar('Side bolster', bolster, (seat[0]-42, y+side*29, seat[2]+11),
            (seat[0]-48, y+side*29, seat[2]+52), 9)
        bar('Cord', piping, (seat[0]-35, y+side*28, seat[2]+14),
            (seat[0]-41, y+side*28, seat[2]+48), 2, 6)

    # Hood over the instruments. The tall edge faces the steering wheel.
    # Leave room for both gloves and keep the centre emblem visible.
    def hood(dx, width, h):
        return [(x+dx, 24+u*width, floor(x+dx)+v*h) for u,v in
                [(-1,-.3),(1,-.3),(.95,.44),(.78,.85),(.48,1),(-.48,1),(-.78,.85),(-.95,.44)]]

    solid('Instrument hood', bolster, [hood(-12,36,11),hood(-6,36,11),hood(15,30,7),hood(22,24,1)])
    solid('Hood seam', piping, [hood(-9,36.6,11.6),hood(-6,36.6,11.6)], capped=False)
    for dy in (-10,0,10):
        bar('Demister', seal, (x+9,24+dy,floor(x+9)+8.7), (x+9,29+dy,floor(x+9)+8.7), 1.45, 6)

    # A two-tone roll at the base of the windscreen, following its rake.
    route = [(seat[0]-29,82),(x-9,82),(x+19,73),(x+34,51),(x+36,0)]
    route += [(u,-v) for u,v in reversed(route[:-1])]
    scuttle(route,floor,bolster,5,0)
    scuttle(route,floor,piping,1.7,4.8)

    # The little passenger sits clear of the wheel on a folded cloth.
    cx, cy = seat[0]+65, -49
    def at(u,v,d=0):
        return cx+d, cy+u, floor(cx)+v

    def oval(mat, u,v,d, a,b,depth, count=10):
        rows = []
        sections = [(-1,.23),(-.64,.79),(0,1),(.64,.79),(1,.23)] if count >= 10 else [(-1,.35),(0,1),(.91,.53)]
        for z,r in sections:
            rows.append([at(u+r*a*cos(i*tau/count),v+r*b*sin(i*tau/count),d+z*depth)
                         for i in range(count)])
        solid('Cabin charm',mat,rows)

    def relief(mat, edge, back, front):
        solid('Appliqué',mat,[[at(u,v,d) for u,v in edge] for d in (back,front)])

    def stroke(mat, r, *points):
        for a,b in zip(points,points[1:]):
            bar('Embroidery',mat,at(*a),at(*b),r,5)

    for v,w,d,mat in [(1,51,37,bolster),(4.5,50,36,cream),(7,48,34,piping)]:
        row = [(-.5,-.38),(-.42,-.5),(.42,-.5),(.5,-.38),(.5,.38),(.42,.5),(-.42,.5),(-.5,.38)]
        solid('Fold',mat,[[(cx+j*d,cy+k*w,floor(cx+j*d)+z) for j,k in row] for z in (v-4,v)])

    if driver == 'bob':
        # A sleeping whale from the bedroom print, with a forked tail.
        relief(frame,[(-16,22),(-11,25),(-17,35),(-16,43),(-22,41),(-24,36),
                      (-30,37),(-34,35),(-29,30),(-21,30)],-6,1)
        oval(piping,2,21,0,21,16,14,14)
        oval(cream,4,16,3,17,9,12,12)
        oval(frame,-12,17,10,8,4,4,8)
        for u,d in [(-3,12.6),(13,11)]:
            tilt = (2-u)*.14
            stroke(seal,1.1,(u-3,26,d-tilt),(u-1,24.5,d+.5),(u+1,24.5,d+.5),(u+3,26,d+tilt))
        stroke(seal,.85,(2,19.5,14.7),(5,18,15),(8,19.5,14.2))
        coral = paint('Peach','FF8296')
        oval(coral,-8,21,12,2.8,1.5,1,7)
        oval(coral,16,21,10,2.4,1.5,1,7)
        # Three lobes and two curved spouts make a single moulded plume.
        for s in (-1,1):
            stroke(cream,1.35,(2,35,0),(2+3*s,41,0),(2+6*s,42,0),(2+9*s,40,0))
            oval(cream,2+9*s,40,0,2.5,2.6,2.6,7)
        oval(cream,2,40,0,2.4,5,2.4,7)
    elif driver == 'baron':
        # His biscuit butler wears a cherry bow and a curled moustache.
        crust = paint('Gingerbread','B75B26')
        honey = paint('Shortbread','FFBD65')
        oval(crust,0,16,0,14,12,8)
        oval(crust,0,34,0,18,17,9,14)
        oval(honey,0,34,2,16,15,9,14)
        for s in (-1,1):
            oval(seal,s*6,37,10,2.2,3,1.8,7)
            oval(cream,s*6-.4,38,11.4,.9,1,.7,5)
            oval(cream,s*5,29,10,6,2.7,2,8)
            stroke(cream,1.2,(s*9,29,10),(s*12,30,9),(s*13,33,8))
            relief(bolster,[(0,16),(s*11,11),(s*11,21)][::s],6,10)
        oval(piping,0,16,10,3.6,3.6,2,7)
        oval(crust,0,32,11,3,2,2,7)
        for s in (-1,1):
            oval(cream,13*s,12,6,4.2,4.6,4,8)
        relief(piping,[(-10,46),(10,46),(13,56),(6,52),(0,60),(-6,52),(-13,56)],-4,4)
        oval(bolster,0,51,4,2,2,1,6)
    else:
        # Prune's cardboard shortcut. Bend the image with the folds.
        route_map(at,cream,frame,piping,seal)


def route_map(at, paper, ink, pink, black):
    cols = [-25,-9,9,25]
    depths = [-2,4,-3,3]
    def point(u,v,d):
        i = next(i for i in range(3) if u <= cols[i+1])
        t = (u-cols[i])/(cols[i+1]-cols[i])
        return at(u,v,d+depths[i]*(1-t)+depths[i+1]*t-.52*(v-16))

    # Each fold is a slab with print on the visible face.
    crease = paint('Crease','F1C989')
    for a,b in zip(cols,cols[1:]):
        outline = [(a,5),(b,5),(b,39),(a,39)]
        solid('Cereal carton',paper,[[point(u,v,d) for u,v in outline] for d in (-1,0)])
        for y in (11,23,35):
            mesh('Grid',crease,
                 [point(u,v,.15) for u,v in [(a,y),(b,y),(b,y+1),(a,y+1)]],[(0,1,2,3)])

    def line(mat,r,path):
        for p,q in zip(path,path[1:]):
            bar('Shortcut',mat,point(*p,.58),point(*q,.58),r,6)
    def mark(mat,path,d):
        solid('Map stamp',mat,[[point(u,v,h) for u,v in path] for h in (-.1,d)])

    # A loop, an oversized turn arrow and a dotted shortcut to the flag.
    line(ink,1.25,[(-20,12),(-20,26),(-16,31),(-9,31),(2,31),(5,27),
                   (2,23),(-4,20),(-4,15),(0,12),(9,12),(17,12),(20,16),(20,28)])
    line(ink,1.25,[(20,28),(16,28),(11,26)])
    start = paint('Start','50CB98')
    for r,mat,d in [(3.4,ink,1.97),(2.25,start,2.3)]:
        mark(mat,[(-20+r*cos(i*tau/10),12+r*sin(i*tau/10)) for i in range(10)],d)
    for u in (1,7,13):
        line(pink,.85,[(u,20+(u-1)/2),(u+2,21+(u-1)/2)])
    mark(pink,[(-22,19),(-22,16),(-18,16),(-18,19),(-16,19),(-20,25),(-24,19)],2.1)
    mark(pink,[(0,10),(0,8),(7,12),(0,16),(0,14),(-2,14),(-2,10)],2.1)
    line(black,.75,[(11,25),(11,38)])
    for i in range(4):
        for j in range(2):
            if (i+j)%2==0:
                mesh('Finish',black,[point(11+3.3*(i+u),31+3.5*(j+v),.25)
                     for u,v in [(0,0),(1,0),(1,1),(0,1)]],[(0,1,2,3)])
