"""A blue tit with a cherry on the far rim, facing the reverse course."""
from math import cos, sin
from mathutils import Vector


def perch(scene, kit):
    X,Y,Z = kit['X'],kit['Y'],kit['Z']
    ring,angles = kit['ring'],kit['angles']
    ink, blue, sky = 0x122950, 0x1D70CE, 0x61C3EF
    cream, gold, orange = 0xFFF4CF, 0xFFCE38, 0xFF942E
    blush, cherry, leaf = 0xFF8971, (0xEC1944,.32,0), 0x45AD76
    origin = Vector((205,141,228))
    front = .8*X+.6*Y
    side = Z.cross(front)

    def at(x,y,z):
        return origin+side*x+front*y+Z*z

    def oval(x,y,z,w,d,n=12):
        return ring(at(x,y,z),side*w,-front*d,n)

    # Two toes curl around the rolled rim on each foot.
    for x,edge in ((-14,27),(14,19)):
        # The rim curves away under the outer foot. Extend that ankle
        # further so the toes of both feet rest on the same wicker roll.
        scene.loft(orange,[ring(at(x,y,z),side*w,Z*h,8) for y,z,w,h in
                           ((8,14,5,6),(edge-4,9,8,6),(edge+1,6,7,5))]
                   + [[at(x,edge+4,5)]])
        for dx in (-3,3):
            scene.cord(orange,[at(x+dx,edge+d,z) for d,z in ((-2,8),(5,5),(9,-3))],2.7,6,side)

    # Cream collar, yellow breast and two tapered tail feathers.
    scene.loft(gold,[[at(0,2,7)],oval(0,4,13,22,21),oval(0,-2,28,33,34),
                     oval(0,-3,48,35,36),oval(0,-1,64,30,27),oval(0,0,72,21,19)])
    for s in (-1,1):
        scene.loft(blue,[ring(at(x*s,y,z),side*w,-Z*h,6) for x,y,z,w,h in
                         ((5,-24,34,10,6),(8,-53,41,11,5),(13,-75,54,8,4))]
                   + [[at(13*s,-82,58)]])

        # The wing folds against the body. A pale bar follows its taper.
        profile = [(6,20,52,4,7),(-6,29,48,9,18),(-21,30,42,7,15),
                   (-26,28,40,6,13),(-40,20,37,4,7),(-45,16,34,0,0)]
        rings = [ring(at(x*s,y,z),side*w,-Z*h,8) if w else [at(x*s,y,z)]
                 for y,x,z,w,h in profile]
        scene.loft(sky,rings[:3])
        scene.loft(cream,rings[2:4])
        scene.loft(blue,rings[3:])

    # A navy gorget curves up to the temples. The crown dips at the nape.
    bib = oval(0,7,64,30,26,16)
    cheeks = [at(36*cos(t),8-33*sin(t),75-7*max(0,-sin(t))**6) for t in angles(16)]
    brow = [at(35*cos(t),8-32*sin(t),100-6*sin(t)) for t in angles(16)]
    scene.loft(ink,[oval(0,6,58,23,22,16),bib,cheeks])
    scene.loft(cream,[cheeks,oval(0,8,86,38,35,16),brow])
    scene.loft(blue,[brow,oval(0,7,114,25,23,16),oval(0,6,120,15,14,16),[at(0,6,122)]])

    for s in (-1,1):
        # The eye stripe turns down behind each white cheek to meet the bib.
        stripe = [(20,37,91),(28,31,90),(35,20,89),(37.5,8,87),
                  (35,-5,84),(30,-12,78),(23,-16,70)]
        scene.cord(ink,[at(s*x,y,z) for x,y,z in stripe],(3.5,2.9),5,Z)
        normal = .56*s*side+.83*front
        eye = at(20*s,37,91)
        scene.lathe(ink,eye,[(6,-3),(6.5,1),(5.2,4),(0,5.5)],12,normal)
        scene.bead(cream,eye+normal*4.9+Z*2-side*1.4,(2.3,2.3,1.4),8,3,normal)
        scene.bead(blush,at(26*s,33.5,82),(3.7,3.7,2),7,3,normal)
    for s,color in ((-1,orange),(1,0xFFB21A)):
        scene.loft(color,[ring(at(0,39,85+s*3),side*9,Z*5,8),
                          ring(at(0,47,85+s*2),side*6,Z*3,8),[at(0,56,85)]])

    # The fruit hangs freely from its stem, clear of the yellow breast.
    scene.cord(0x60832A,[at(-2,48,84),at(0,52,85),at(5,54,73),at(6,54,56)],1.7,6,side)
    scene.bead(cherry,at(6,54,45),(14,14,14),10,6)
    scene.bead(cream,at(1,65,51),(2.8,2.8,1.4),8,3,front)
    scene.loft(leaf,[[at(5,54,72)],ring(at(-3,54,69),front*3,Z*5,7),
                     ring(at(-10,53,67),front*3,Z*5,7),[at(-17,52,69)]])
