"""Sewn hazelnut collector tucked into the checked corner of the hamper."""
from math import cos, pi, sin
from mathutils import Vector


def stitch(scene, kit):
    X, Y, Z = kit['X'], kit['Y'], kit['Z']
    ring = kit['ring']
    rust, copper, caramel = 0xB64119, 0xEA6020, 0xFF942E
    cocoa, black, peach, cream = 0x59202A, 0x271332, 0xFF8971, 0xFFF1BC
    sea, mint = 0x007878, 0x44E8C9
    base = Vector((-148,-104,211))
    side = X*.887 - Y*.462
    front = side.cross(Z)

    def at(x, y, z):
        return base + x*side + y*front + z*Z

    def bead(color, xyz, size, n=8, rows=4, axis=Z):
        # Keep the pair of cheeks and the eyes aligned with the face.
        p = at(*xyz)
        w = axis.normalized()
        v = w.cross(side).normalized()
        u = v.cross(w)
        a,b,h = size
        scene.loft(color, [[p-w*h]] + [
            ring(p-w*(h*cos(i*pi/rows)),u*(a*sin(i*pi/rows)),v*(b*sin(i*pi/rows)),n)
            for i in range(1,rows)] + [[p+w*h]])

    # Sweep a continuous cross-section through three shades of fur.
    # Duplicate only the two shared rings at the colour changes.
    curl = [(-166,-85,215,0),(-192,-66,228,23),(-211,-39,247,30),
            (-217,-12,276,36),(-216,3,311,39),(-211,5,349,40),
            (-202,-3,382,35),(-192,-22,404,25),(-183,-49,411,16),
            (-171,-66,402,9),(-166,-72,391,0)]
    spine = [Vector(p[:3]) for p in curl]
    rings = []
    for i, (_,_,_,r) in enumerate(curl):
        t = (spine[min(i+1,len(spine)-1)]-spine[max(i-1,0)]).normalized()
        v = t.cross(X).normalized()
        rings.append(ring(spine[i],v.cross(t)*r,v*r,10) if r else [spine[i]])
    for lo,hi,color in [(0,5,rust),(5,7,caramel),(7,10,cream)]:
        scene.loft(color, rings[lo:hi+1])

    # Seated just behind the fold. The paws overlap the upper willow rim.
    bead(copper,(0,0,40),(48,45,79),12,7)
    bead(cream,(0,34,38),(30,14,35),10,5)
    for s in (-1,1):
        bead(rust,(33*s,31,15),(17,25,14),10,5,side*s*.17+front*.4+Z)
        bead(caramel,(33*s,44,15),(14,16,11))

    # Rolled neckerchief, knot and a tucked end.
    scene.cord(sea,ring(at(0,0,78),side*43,-front*41,14),9,6,closed=True)
    scene.cord(mint,ring(at(0,0,80),side*50,-front*48,14),2,4,closed=True)
    bead(sea,(-39,29,76),(13,11,12))
    scene.loft(mint, [[at(-40,29,75)],
                      ring(at(-53,30,66),side*9,-front*4,6),
                      [at(-61,30,45)]])

    # A single rounded head with swept, tufted ears, caught highlights
    # and a two-piece muzzle so the silhouette reads at driving height.
    bead(copper,(0,1,125),(65,60,56),18,10)
    for s in (-1,1):
        ear = [(31,150,16),(40,165,22),(47,184,16),(50,200,9),(54,213,0)]
        scene.loft(rust, [[at(30*s,2,143)]] + [
            ring(at(s*x,2,z),side*r,-front*r*.68,10) if r else [at(s*x,2,z)]
            for x,z,r in ear])
        bead(peach,(44*s,13,180),(10,5,17),8,5,Z+side*s*.27-front*.10)
        bead(cream,(28*s,41,103),(29,18,20),12,6)
        bead(peach,(41*s,56.3,108),(9,4,5))
        n = (front+side*s*.47+Z*.09).normalized()
        bead(black,(27*s,54,133),(11.5,13.5,6),12,6,n)
        bead(0xFFFFFF,(27*s-1,60,139),(3.9,3.9,3.9),7,4)
        bead(caramel,(23*s,48.7,154),(8,4,4),7,4)
        bead(cream,(10*s,57,110),(17,11,14),10,5)
    # Two little incisors tucked under the muzzle.
    for s in (-1,1):
        bead(cream,(4*s,60,97),(4.3,5,6),6,3)
    bead(cocoa,(0,66,119),(9,6,6.5),10,5)
    bead(0xFFFFFF,(-2,70,122),(2.2,2,1.6),6,3)

    # Warm ochre nut with a fluted cup, turned stalk and a folded leaf.
    p = at(6,52,49)
    scene.lathe(0xE89836,p,[(0,-31),(11,-23),(20,-12),(23,3),(21,12),(0,13)],12)
    scene.lathe(0x813820,p,[(0,6),(24,6),(26,11),(22,19),(12,24),(0,25)],14)
    scene.lathe(0xAB4B1C,p,[(24,6),(26,8),(26,10)],14)
    scene.cord(cocoa,[p+Z*23,p+Z*29,p+Z*35+side*6],3,6,side)
    scene.loft(0x76B827,[[p+Z*29],ring(p+Z*33-side*10,front*3,Z*6,6),
                        [p+Z*39-side*21]])
    for s in (-1,1):
        scene.cord(rust,[at(s*34,10,65),at(s*42,31,48),at(s*35+4,50,41)],13,8)
        bead(caramel,(s*25+5,59,44),(13,14,12),9,5)
