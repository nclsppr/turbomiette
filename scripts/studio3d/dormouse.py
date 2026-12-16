"""The last listener has fallen asleep above the acorn twins. Distances in mm."""
from math import cos, sin
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
from outdoor_mesh import X, Y, Z, angles, ring
from woodland import honey, gold, ivory, pink, ink, chestnut


def nap(scene, branch):
    fur, shadow, milk, rose = 0xBA8B80, 0x895A63, 0xFFE1B1, 0xD86268
    # Follow the rising bend back towards the trunk. The hindquarters and
    # the chin both sink a little into the timber instead of balancing on it.
    scene.bead(fur,branch+X*72+Y*20+Z*78,(101,66,61),12,6)
    # The brush turns back over the rump, finishing in a cream tip.
    curl = [(104,38,64,19),(150,10,58,29),(172,-5,80,32),(177,-11,108,34),
            (166,-16,134,33),(144,-23,147,28),(121,-28,145,23),
            (105,-33,135,16),(95,-38,122,8),(94,-40,113,0)]
    sections = []
    for i,(x,y,z,r) in enumerate(curl):
        p = branch+X*x+Y*y+Z*z
        a,b = curl[max(0,i-1)],curl[min(i+1,len(curl)-1)]
        across = (Z*(b[0]-a[0])-X*(b[2]-a[2])).normalized()
        sections.append(ring(p,Y*r,across*r,8) if r else [p])
    scene.loft(shadow,sections[:6])
    scene.loft(milk,sections[5:])

    # Slightly lowered face, tipped onto the left paw, looking into the bend.
    pose = Matrix.Rotation(.29,3,'Z') @ Matrix.Rotation(-.20,3,'Y') @ Matrix.Rotation(.18,3,'X')
    u,v,n = (pose @ axis for axis in (X,Z,-Y))
    center = branch-X*25-Y*16+Z*101

    def at(x,h,d):
        return center+u*x+v*h+n*d

    for s in (-1,1):
        ear = at(s*63,48,4)
        axis = (n+u*s*.35).normalized()
        scene.lathe(shadow,ear,[(0,-17),(26,-12),(32,0),(27,12),(22,13)],10,axis)
        scene.lathe(pink,ear,[(22,13),(17,6),(0,4)],10,axis)
    # Broad cheeks taper to a pointed muzzle. Fit the embroidered eyelids
    # and blush to the actual facets, including near the sides of the face.
    def oval(w,h,z,d):
        return ring(at(0,z,d),u*w,v*h,16)
    rim = oval(77,60,-5,25)
    scene.loft(fur,[[at(0,0,-62)],oval(60,55,4,-39),oval(81,68,1,0),rim])
    mask = [rim,oval(64,45,-10,43),oval(33,26,-16,59),[at(0,-14,74)]]
    scene.loft(milk,mask)
    skin = BVHTree.FromPolygons(*scene.parts[milk])

    def stitch(x,z,lift=1):
        hit = skin.ray_cast(at(x,z,100),-n)[0]
        assert hit is not None
        return hit+n*lift

    for s in (-1,1):
        scene.cord(ink,[stitch(s*x,z) for x,z in
                       [(16,3),(20,-1),(25,-3),(30,-3.5),(35,-2.5),(39,0),(42,4)]],3,5,n)
        blush = [stitch(43*s+11*cos(t),-14+6*sin(t)) for t in angles(10)]
        scene.loft(pink,[blush,[stitch(43*s,-14,3)]])
        scene.cord(chestnut,[stitch(s*x,z) for x,z in [(24,18),(31,20),(37,18)]],1.8,4,n)
        for z in (-11,-17):
            start = stitch(53*s,z,0)
            end = start+u*33*s+v*(z+14)*2+n*2
            scene.loft(shadow,[ring(start,v*1.6*s,n*1.6,5),[end]])
    nose = at(0,-12,72)
    scene.loft(rose,[ring(nose+n*d,u*w,v*h,8) for d,w,h in
                     [(-7,9,6),(1,10,7),(6,6,4)]]+[[nose+n*7]])
    scene.bead(ivory,nose+n*6-u*3+v*2,(2.4,1.5,1.5),6,3,n)
    scene.cord(ink,[stitch(x,-29+.04*x*x) for x in (-11,-6,0,6,11)],1.9,4,n)

    # A padded version of the star on the owl's book, held over the branch.
    star = branch+X*76-Y*62+Z*55
    def points(size,depth):
        return [star-Y*depth+(Z*cos(a)-X*sin(a))*size*(.58 if k%2 else 1)
                for k,a in enumerate(angles(10))]
    edge = points(54,0)
    scene.loft(gold,[[star+Y*30],edge,points(49,12)])
    scene.loft(honey,[points(49,12),points(26,21),[star-Y*25]])
    # A red felt heart to match the seal on the hedgehog's letter.
    heart = [(0,-13),(12,0),(12,6),(9,10),(4,10),(0,6),
             (-4,10),(-9,10),(-12,6),(-12,0)]
    scene.loft(rose,[[star+X*x+Z*z-Y*depth for x,z in heart]
                     for depth in (19,26)]+[[star-Y*30]])
    for s in (-1,1):
        paw = star+X*35*s-Y*10-Z*8
        scene.bead(fur,paw+Y*29,(20,21,39),8,4,-Y-X*s*.27)
        scene.bead(milk,paw,(18,20,16),8,4)
        for dx in (-4,4):
            scene.cord(shadow,[paw+X*dx-Y*19,paw+X*dx-Y*16-Z*8],1.4,4,X)
