"""The ladybird's hollow. Millimetres from the centre of the pinecone."""
from math import cos, sin, pi, sqrt
from mathutils import Vector


def build(scene, front, windows):
    up = Vector((0,0,1))
    right = up.cross(front)
    chestnut, shade, honey, cream = 0x793626, 0x381C35, 0xE38131, 0xFFF0AE
    brass = (0xFFD04D,.34,0)
    leaf, dark = 0x13BAB0, 0x07565F

    def door(x,z,d):
        return right*x + up*z + front*(d-.007*x*x)

    def arch(r, base, depth):
        return [door(r,base,depth)] + [
            door(r*cos(i*pi/12),45+r*sin(i*pi/12),depth) for i in range(13)
        ] + [door(-r,base,depth)]

    # The jambs follow the round body and reach into the core. An inset
    # cream stripe catches the sky just inside the rolled timber surround.
    scene.loft(chestnut,[arch(32,1,21),arch(32,1,64),arch(30,1,69)])
    scene.loft(cream,[arch(30,1,69),arch(27,3,69.5)])
    scene.loft(honey,[arch(27,3,69.5),arch(25,5,67),arch(25,5,61)])
    scene.loft(dark,[arch(26,4,61),[door(0,36,61)]])

    # Five tongue-and-groove boards. The upper ends disappear under the arch.
    for i,color in enumerate([leaf,0x12C8B5,0x14BFB3,0x16CCBD,leaf]):
        x = (i-2)*10
        rows = []
        for dx,depth in [(-5,61.5),(-4.4,64),(4.4,64),(5,61.5)]:
            u = x+dx
            rows.append([door(u,45+sqrt(26**2-u**2),depth),door(u,4,depth)])
        for a,b in zip(rows,rows[1:]):
            scene.tile(color,[*a,*reversed(b)])

    def plate(color,x,z,width,height,d):
        scene.tile(color,[door(x+u*width/2,z+v*height/2,d)
                          for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]])

    # A heart-shaped pane above the brass letter slot.
    def heart(scale,d):
        shape = [(0,-9),(8,-1),(10,3),(9,7),(6,9),(3,9),(0,6),
                 (-3,9),(-6,9),(-9,7),(-10,3),(-8,-1)]
        return [door(x*scale,51+z*scale,d) for x,z in shape]

    scene.loft(dark,[heart(1.24,63),heart(1.24,65.5)])
    scene.loft(cream,[heart(1.24,65.5),heart(.95,67),heart(.84,66)])
    scene.loft((0xFF5162,.32,0),[heart(.84,66),[door(0,51,68)]])
    scene.bead(0xFFE7CB,door(-4,55,67.3),(1.8,1.1,1.4),6,3)
    plate(honey,0,25,15,7,64.5)
    plate(brass,0,26,15,6,65)
    plate(shade,0,26,11,2,65.4)
    # A note from the snail postman, still sticking out of the slot.
    def note(x,z):
        return door(x,z,65.2+(26-z)*.72)
    a,b,c,d = [note(x,z) for x,z in [(-5,19),(5,19),(5,26),(-5,26)]]
    fold = note(0,22.6)
    scene.tile(0xFFF5E5,[a,b,c,d])
    scene.tile(0xFCBA8E,[d+front*.13,fold+front*.13,c+front*.13])
    scene.bead(0xE73054,fold+front*.26,(1.2,1.2,1.2),6,3)
    for z in (15,39):
        scene.tile(shade,[door(x,z+h,66) for x,h in
                          [(-27,-2.5),(-15,-1.6),(-12,0),(-15,1.6),(-27,2.5)]])
        scene.bead(brass,door(-18,z,66),(1.35,1.35,1.35),6,3)
    scene.lathe(shade,door(17,31,63),[(5,0),(5,2),(0,2)],10,front)
    scene.lathe(brass,door(17,31,65),[(2,-1),(3.7,2),(3.1,5),(0,6)],10,front)
    # A bevel on the doorstep leaves the rounded collision boundary clear.
    for low,high,d,e,color in [(0,5,74,74,chestnut),(5,7,74,72,honey)]:
        for x in range(-30,30,10):
            scene.tile(color,[door(x,low,d),door(x+10,low,d),door(x+10,high,e),door(x,high,e)])
    scene.tile(cream,[door(x,7,72) for x in range(-30,31,10)]+[door(30,7,45),door(-30,7,45)])

    for normal in windows:
        origin = up*57
        side = up.cross(normal)
        scene.lathe(chestnut,origin,[(21,29),(21,67),(19,71)],16,normal)
        scene.lathe(cream,origin,[(19,71),(17,72),(15,71)],16,normal)
        scene.lathe(honey,origin,[(15,71),(14,67)],16,normal)
        scene.lathe(0xFFDB59,origin,[(14,67),(0,68)],16,normal)
        for axis in [side,up]:
            cross = normal.cross(axis)
            depth = 69 if axis is up else 68.6
            scene.tile(chestnut,[origin+normal*depth+axis*x+cross*y
                                 for x,y in [(-15,-1.5),(15,-1.5),(15,1.5),(-15,1.5)]])

        # A tiny painted window box. The daisies echo the clasp of the
        # picnic basket. Fold the petals towards a raised golden centre.
        def box(w,d,z):
            return [side*x+normal*y+up*z for x,y in [(-w,d),(w,d),(w,31),(-w,31)]]
        scene.loft(dark,[[normal*48+up*13],box(15,64,13),box(18,68,23)])
        scene.loft(leaf,[box(18,68,23),box(19,69,24),box(19,69,27)])
        scene.tile(chestnut,box(19,69,27))
        for x in (-13,-6,4,11):
            root = normal*60+up*25+side*x
            tip = root+up*11+side*(6 if x>0 else -6)
            mid = root.lerp(tip,.55)
            scene.loft(0x67AF36,[[root],[mid+side*4,mid-normal*2,mid-side*4,mid+normal*2],[tip]])
        for x,z,color in [(-11,31,0xFF788D),(0,32,0xFFFEEC),(11,31,0xFEB1B1)]:
            center = normal*67+side*x+up*z
            petals = []
            for i in range(5):
                for offset,r in [(-.5,2.8),(-.20,5.8),(.20,5.8)]:
                    angle = (i+offset)*2*pi/5
                    petals.append(center+(side*cos(angle)+up*sin(angle))*r+normal*(r*.27))
            scene.loft(color,[petals,[center]])
            scene.lathe(brass,center,[(2.4,.3),(2.3,1.9),(0,2.6)],6,normal)
