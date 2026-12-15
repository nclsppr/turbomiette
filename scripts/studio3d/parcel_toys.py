"""Two sitting felt toys that match the paper cut-outs on the winter parcels."""
from math import cos, sin, pi
from mathutils import Vector


def sew(gift, kit, fox, lid, scale, foil):
    """Make the toys in one local frame. Their faces tip up towards the two cameras."""
    X, Y, Z = kit['X'], kit['Y'], kit['Z']
    ring = kit['ring']
    snow, ink, blush = 0xFFF9DE, 0x152244, 0xFF8881
    eye = (0x101731, .26, 0)
    coat, scarf = (0xFF8F31, 0x00CAB6) if fox else (ink, 0xED3652)
    # Keep indices of the new vertices so the finished collection can be
    # scaled as one piece, including the folded scarf and the tilted face.
    first = {mat:len(verts) for mat,(verts,_) in gift.parts.items()}

    def ball(mat, center, radii, n=12, m=7):
        gift.bead(mat, center, radii, n, m)

    def profile(mat, rows, n=16):
        gift.loft(mat, [ring(Vector((x,y,z)), X*a, Y*b, n) if a else [Vector((x,y,z))]
                        for x,y,z,a,b in rows])

    # Weight the body towards the haunches. Two flat soles touch the paper.
    profile(coat, [(0,3,0,0,0), (0,3,0,11,10), (0,3,3,15,13), (0,3,10,17,14),
                   (0,3,18,15,13), (0,3,25,10,8), (0,3,27,0,0)])
    ball(snow, (0,-6,12), (11,6,11))
    for side in (-1,1):
        ball(0x713F43 if fox else 0xFF9A1E, (side*10,-9,4), (6,8,4), 10, 6)
        # Two low forepaws on the fox, a waving flipper on the penguin.
        high = not fox and side == 1
        arm = [(13,0,19,2), (16,-2,16,5), (16,-5,11,4.7), (14,-7,8,3), (13,-8,7,0)]
        if high:
            arm = [(12,1,16,3), (18,1,18,5), (23,1,22,4.2), (26,1,27,2.5), (26,1,29,0)]
        if not high:
            arm.reverse()
        profile(coat, [(x*side,y,z,r,r*.87) for x,y,z,r in arm], 10)
        if fox:
            ball(0x713F43, (side*14,-7,9), (3.9,3.8,3.5), 9, 5)
    if fox:
        # A continuous plume sweeping around the left paw. Each station
        # shares a ring with the next so the white tip has no open seam.
        plume = [(-11,5,8,0),(-18,5,8,5),(-23,1,9,7),(-26,-6,10,9),
                 (-25,-12,11,10),(-21,-18,12,9),(-16,-22,14,7.5),
                 (-11,-24,16,6),(-6,-25,20,3.9),(-3,-25,26,0)]
        rings = []
        for i,(x,y,z,r) in enumerate(plume):
            p = Vector((x,y,z))
            if not r:
                rings.append([p])
                continue
            tangent = (Vector(plume[i+1][:3])-Vector(plume[i-1][:3])).normalized()
            axis = Z.cross(tangent).normalized()
            rings.append(ring(p, axis*r, tangent.cross(axis)*r, 12))
        gift.loft(coat, rings[:7])
        gift.loft(snow, rings[6:])

    # The ends of the scarf follow the chest, with two bands of gold thread.
    profile(scarf, [(0,1,17,10,9),(0,1,18,16,15),(0,1,20,17,16),
                    (0,1,23,16,15),(0,1,25,10,10)], 20)
    path = [(6,-13,21),(9,-15,18),(10,-15,14),(12,-16,11),
            (12.4,-16,10),(13,-16,8.8),(13.5,-16,7.8),(14,-16,6.5)]
    bands = [ring(Vector(p),Vector((3.5,0,1.3)), -Y*1.5,8) for p in path]
    for j, (a,b) in enumerate(zip(bands,bands[1:])):
        gift.loft(foil if j in (3,5) else scarf, [a,b])
    gift.tile(scarf, bands[-1])

    # Local +v is up the face, +depth looks out of the parcel towards the road.
    tilt = .42
    up = Y*sin(tilt) + Z*cos(tilt)
    front = X.cross(up)
    face = Vector((0,-1,39 if fox else 38))

    def at(x,v,d):
        return face + x*X + v*up + d*front

    def pad(mat, x,v,d, a,b,r, steps=14, rows=7):
        center = at(x,v,d)
        gift.loft(mat, [[center-front*r]] + [
            ring(center - front*(r*cos(t)), X*(a*sin(t)), up*(b*sin(t)), steps)
            for t in (pi*i/rows for i in range(1,rows))] + [[center+front*r]])

    if fox:
        pad(coat, 0,0,0, 23,18,18, 24,14)
        for s in (-1,1):
            # Ears are rounded triangular pockets with a contrasting lining.
            ear = [(13,8,8,6),(15,14,7,5),(17,21,4,3),(19,26,1.7,1.6),(19,27,0,0)]
            gift.loft(coat, [ring(at(s*x,v,0), X*a, -front*b, 12) if a else [at(s*x,v,0)]
                             for x,v,a,b in ear])
            gift.loft(0xB6373A, [ring(at(s*x,v,d), X*a, -front*b, 10) if a else [at(s*x,v,d)]
                      for x,v,d,a,b in [(15,12,4,4.8,1.7),(16,16,4.2,3.7,1.3),
                                        (17,20,3,1.9,1),(18.5,24,2.3,0,0)]])
            pad(snow, 10*s,-6,10, 12,8.6,5.7)
            # Two tufts echo the cut-paper whiskers on the box.
            for y in (-3,-7):
                gift.loft(snow, [ring(at(17*s,y,10), up*3.2, front*(3*s), 8),
                                 ring(at(21*s,y+.4,10), up*2, front*(1.9*s), 8),
                                 [at(24*s,y+2.3,9)]])
            pad(snow, 4*s,-6,15.5, 6,5,4, 12)
            gift.cord(ink, [at(s*x,v,d) for x,v,d in [
                (0,-6.5,18.9),(1.3,-8,19),(3,-8.3,19.2),(4.5,-7.4,19.4)]], .53, 6, front)
        pad(eye, 0,-4,19, 3.3,2.3,2, 12,6)
    else:
        pad(ink, 0,0,0, 20,18,17, 24,14)
        pad(snow, 0,-6,12, 15,9.2,5.5, 18)
        for s in (-1,1):
            pad(snow, 7*s,-1,12, 9.5,10,5.5)
        pad(0xEB601F, 0,-6,17.4, 4.6,2.6,3.3, 12,6)
        pad(0xFFBF36, 0,-4.6,18.2, 5.2,2,4.6, 12,6)
        cap = [(0,6,18,16),(0,11,18,16),(-1,16,16,14),(-3,20,13,11),
               (-6,23,10,8),(-10,24,6,5),(-13,24,0,0)]
        gift.loft(scarf, [ring(at(x,v,0),X*a,-front*b,20) if a else [at(x,v,0)] for x,v,a,b in cap])
        gift.cord(foil, ring(at(-2,18,0), X*14.7, -front*12.7, 20), .74, 5, up, True)
        ball(snow, at(-14,24,1), (5.6,5.6,5.6))
        gift.loft(0xFF7470,[ring(at(0,v,0),X*a,-front*(a-2),24)
                           for v,a in [(6,18),(6.8,20),(8,21),(11,21),(12.2,20),(13,17)]])
        for t in kit['angles'](22):
            gift.cord(0xFFAC81, [at(21*cos(t),v,19*sin(t)) for v in (7.5,11.5)], .67, 5, up.cross(X))
    for s in (-1,1):
        depth = 15.8 if fox else 17.3
        pad(eye, s*8,1,depth, 2.8,3.4,2.4)
        pad(snow, s*8-.76,2.2,depth+2.04, .92,.96,.52, 8,5)
        pad(blush,s*(14 if fox else 12),-4,15.6 if fox else 16.3, 3.1,1.5,.85,10,5)

    for mat,(vertices,_) in gift.parts.items():
        for i in range(first.get(mat, 0), len(vertices)):
            vertices[i] = lid + scale*Vector(vertices[i])
