"""Reader seated on the top storybook in the northern clearing, in mm."""
from math import cos, sin, pi, tau
from mathutils.bvhtree import BVHTree
from outdoor_mesh import X, Y, Z, angles, ring
from snail_post import letter
from woodland import aqua, biscuit, chestnut, cocoa, honey, ink, ivory, lime, pink, red, salmon, teal


def reader(scene, seat):
    def at(x, h, depth):
        return seat + X*x + Z*h - Y*depth

    # A pear-shaped body, seated on the cloth cover. Both soles have
    # flat contact patches. The round cuffs wrap around the letter.
    scene.lathe(chestnut, seat, [(0,0),(45,0),(67,23),(71,56),(47,94),(0,98)],12)
    for s in (-1,1):
        foot = seat+X*s*57-Y*46
        scene.loft(biscuit, [ring(foot+Z*h,X*w,Y*d,8) if w else [foot+Z*h]
                             for h,w,d in [(0,0,0),(0,14,19),(11,20,27),(24,16,22),(29,0,0)]])
        for x in (-6,5):
            scene.bead(chestnut, foot+X*x-Y*22+Z*16,(2,3,4),5,2)

    # Folded kerchief, with a two-tone tail blowing off to the right.
    scene.lathe(teal,seat,[(47,67),(72,73),(76,85),(69,95),(46,99)],14)
    scene.lathe(aqua,seat,[(75,79),(77,83)],14)
    scene.bead(teal,at(64,74,39),(18,14,14),8,4)
    for i in range(2):
        p = at(68,74,39)
        q = at(99+21*i,28+45*i,22-13*i)
        t = (q-p).normalized()
        u = Y.cross(t)
        sections = [ring(p.lerp(q,k)-Y*(9*sin(pi*k)),u*w,Y*3,5)
                    for k,w in [(0,7),(.43,14),(.66,12),(.74,11),(1,7)]]
        for j,color in enumerate((teal,teal,honey,teal)):
            scene.loft(color,sections[j:j+2])
        scene.tile(teal,sections[-1])

    # Three offset whorls of swept quills. The cinnamon points at the
    # front frame the cheeks, with darker chestnut layers behind.
    crown = at(0,149,-7)
    scene.bead(cocoa,crown,(91,73,78),14,7,-Y)
    for layer,(count,depth,scale) in enumerate(((13,-34,.84),(16,-7,1),(17,25,.99))):
        for i in range(count):
            a = tau*(i+.43*layer)/count
            x,z = cos(a),sin(a)
            r = X*x+Z*z
            tangent = Z*x-X*z
            base = crown+(X*(71*x)+Z*(62*z))*scale-Y*depth
            length = (43+6*sin(5*a+layer))*scale
            tip = base + r*length + Y*(37-7*layer) + tangent*(9*x)
            mat = (chestnut,cocoa,0x894637,0xA56239)[(i+layer)%4]
            scene.loft(mat,[ring(base,tangent*18,-Y*25,5),[tip]])

    # A russet apple caught in the quills, with a folded green leaf.
    apple = at(-33,233,-5)
    scene.lathe(red,apple,[(0,-19),(14,-18),(21,-10),(26,7),
                           (22,17),(13,22),(0,17)],14)
    scene.bead(salmon,apple-X*11-Y*21+Z*10,(4,7,2),8,4,(-X-Y*2).normalized())
    scene.cord(chestnut,[apple+Z*14,apple+Z*24-X*3,apple+Z*32-X*9],2.6,6,Y)
    stem = apple-X*4+Z*25
    mid = stem+X*13+Z*8
    scene.loft(lime,[[stem],ring(mid,Y*5+Z*9,-Y*3,6),[mid+X*17+Z*2]])

    # A small pair of turned ears, with pink recessed cups.
    for s in (-1,1):
        p = at(69*s,197,30)
        scene.lathe(biscuit,p,[(0,-16),(19,-8),(21,4),(16,12),(12,12)],10,-Y)
        scene.lathe(pink,p,[(12,12),(8,6),(0,6)],10,-Y)

    # Heart-shaped pale mask. The narrowing rings carry the muzzle
    # out to the nose, with a shallow dip between the two eyebrows.
    def mask(w,h,z,d,notch):
        return [at(w*cos(a),z+h*sin(a)-notch*max(0,sin(a))**14,d) for a in angles(20)]
    skin = 0xFFE0A0
    scene.loft(skin,[mask(69,57,148,16,11),mask(83,65,147,44,18),
                     mask(69,56,144,64,15),mask(43,36,138,80,3),
                     mask(19,17,134,98,0),[at(0,136,105)]])

    # Follow the facets even at the sides of the muzzle. Sink half the
    # piping into the felt, so the ends do not float in a side view.
    surface = BVHTree.FromPolygons(*scene.parts[skin])
    def stitch(x, h, lift=0):
        hit = surface.ray_cast(at(x,h,140),Y)[0]
        assert hit is not None
        return hit-Y*lift

    # Domed buttons with inset glints, turned along the cheeks.
    for s in (-1,1):
        center = at(s*37,151,83)
        n = X*(.44*s)-Y*.88+Z*.18
        n.normalize()
        u = Z.cross(n).normalized()
        v = n.cross(u)
        scene.loft(ink, [ring(center+n*d,u*r,v*(r*1.25),12)
                         for d,r in [(-12,7),(-2,10),(3,10),(7,8)]]+[[center+n*9]])
        for x,z,r,mat in [(-2.5,3.5,3.4,ivory),(2,-4,1.6,honey)]:
            scene.bead(mat,center+u*x+v*z+n*8,(r,r,r*.61),7,3,n)
        rim = [stitch(55*s+11*cos(t),131+6*sin(t),1.35) for t in angles(12)]
        scene.loft(pink,[rim,[stitch(55*s,131,1.9)]])
        for x in (-4,3):
            scene.tile(salmon,[stitch(55*s+x+1.4*cos(t),131+1.5*sin(t),2.6)
                               for t in angles(6)])
        brow = [stitch(s*x,h,lift) for x,h,lift in
                [(28,173,0),(31,175,1),(36,176,1),(41,175,1),(45,172,0)]]
        scene.cord(chestnut,brow,2.1,6,Y)
    scene.bead(ink,at(0,138,103),(13,9,8),10,5,-Y)
    scene.bead(ivory,at(-4,141,110),(3.2,1.9,1.4),7,3,-Y)
    scene.cord(cocoa,[stitch(x,115+.035*x*x,1.1)
                      for x in (-14,-11,-8,-4,0,4,8,11,14)],2.4,6,Y)

    # The same folded paper and wax heart carried by the garden snail.
    letter(scene,at(0,51,79),X,Z,95)
    for s in (-1,1):
        scene.bead(chestnut,at(s*58,48,43),(16,16,37),8,4,-Y-X*s*.32)
        scene.bead(biscuit,at(s*50,52,79),(16,13,14),8,4,-Y)
        for z in (49,56):
            scene.cord(chestnut,[at(41*s,z,89),at(45*s,z,91.7),at(49*s,z,92)],1.35,5,Z)
