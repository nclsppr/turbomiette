"""Bindings for the two sets of picture books in Dodo Rodéo (mm)."""
from math import cos, sin

from outdoor_mesh import Z, angles


def bind(scene, origin, u, v, width, depth, layer, bedtime):
    """Fit the scaled, tilted box in BedroomArt without changing its pose."""
    cream, white, butter, gold = 0xFFF0D7, 0xFFFCF5, 0xFFDD91, 0xFFB32D
    pink, lagoon, plum, mint = 0xEF4C91, 0x1567AE, 0x76419D, 0x25CBC1
    paper, shade = 0xFFF2CB, 0xD7874F
    end, front = width/2, depth*.45

    def point(x, y, z):
        return origin + u*x + v*y + Z*z

    # The old page box is entirely inside the coloured cover. Wrap a
    # continuous sheet around its three free edges, stopping under the lip
    # (112.2 by 82.8 mm from the centre). The uneven folds catch grazing light.
    def edge(z, relief):
        x, y = end+relief, front+relief
        return [point(a,b,z) for a,b in [(-95,-y),(x-4,-y),(x,-y+4),
                                          (x,y-4),(x-4,y),(-95,y)]]

    row = edge(7, .45)
    for z, height, color in [(8,1.45,shade),(14,1.3,paper),(15,.78,shade),
                              (21,1.4,cream),(23,.8,butter),(29,1.35,paper),
                              (30,1.5,white),(31,.45,shade)]:
        above = edge(z, height)
        for a,b,c,d in zip(row,row[1:],above[1:],above):
            scene.tile(color,[a,b,c,d])
        row = above

    # The spine faces the driving line. Raised gold bands follow the
    # rounded binding. One, two or three gilt stars identify each volume.
    color = [pink,lagoon,plum][layer]
    def fold(y, rise):
        return [point(-end-x-rise,y,z) for z,x in [(1,-1),(6,2),(17,3.2),(28,2),(35,-1)]]
    prev = fold(76,0)
    for y, rise, mat in [(72,1,gold),(66,0,butter),(-66,0,color),
                         (-72,1,butter),(-76,0,gold)]:
        curr = fold(y,rise)
        for a,b,c,d in zip(prev,prev[1:],curr[1:],curr):
            scene.tile(mat,[a,d,c,b])
        prev = curr
    for side in (-1,1):
        section = fold(76*side,0)
        scene.tile(color,section if side==1 else section[::-1])
    for i in range(layer+1):
        y = (layer/2-i)*26
        outline = [point(-113.7,y+(11 if k%2==0 else 5)*sin(t),
                         18+(11 if k%2==0 else 5)*cos(t)) for k,t in enumerate(angles(10))]
        scene.loft(butter,[outline,[point(-115.4,y,18)]])
    for side in (-1,1):
        for h in (15,21):
            y0,y1 = sorted([side*(16+13*layer),side*55])
            scene.tile(gold,[point(-113.6,y,z) for y,z in
                             [(y1,h-1),(y0,h-1),(y0,h+1),(y1,h+1)]])

    if layer != 1:
        return
    # A folded bookmark held between two signatures. Stitch a tiny heart
    # onto the bed-side copy and a four-point star onto the other one.
    tint = pink if bedtime else mint
    x = 23 if bedtime else -26
    def ribbon(a,b,lift=0):
        return point(x+a,-front-7-.26*b-lift,17-b)
    for a,b,mat in [(-10,-8,butter),(-8,0,tint),(0,8,tint),(8,10,butter)]:
        scene.tile(mat,[ribbon(a,0),ribbon(b,0),point(x+b,-front,21),point(x+a,-front,21)])
        scene.tile(mat,[ribbon(a,18+.9*abs(a)),ribbon(b,18+.9*abs(b)),ribbon(b,0),ribbon(a,0)])
    emblem = [(0,15),(5,10),(5,7),(3,5),(0,7),(-3,5),(-5,7),(-5,10)] if bedtime else [
        (0,16),(2,12),(6,10),(2,8),(0,4),(-2,8),(-6,10),(-2,12)]
    scene.loft(white,[[ribbon(a,b,.36) for a,b in emblem],[ribbon(0,10,1.1)]])
