"""The snail post on the banks of the woodland race, in millimetres."""
from math import cos, sin, pi, sqrt
from outdoor_mesh import Z, ring, soft_rectangle
from woodland import (plaque, sparkle, pine, teal, aqua, chestnut, honey, ivory, gold,
                       berry, red, pink, ink, plum, biscuit)


def letter(scene, center, u, v, width):
    """Folded stationery with a wax heart. The normal faces the clearing."""
    n = u.cross(v).normalized()
    def paper(color, z, contour, thickness=0):
        plaque(scene, center+n*(width*z), u*width, v*width, color, contour, thickness*width)
    paper(ivory, 0, list(soft_rectangle(.5, .32, .048, 2)), .095)
    paper(biscuit, .013, [(-.5,.25), (0,-.16), (.5,.25)], .016)
    paper(honey, .023, [(-.5,.28), (0,-.10), (.5,.28)], .026)
    paper(red, .037, [(-.15,.01), (-.10,.08), (-.04,.08), (0,.04),
                     (.04,.08), (.10,.08), (.15,.01), (.13,-.05), (0,-.18), (-.13,-.05)], .03)


def courier(scene, origin, right, front):
    """One continuous foot, turned face and a rolled caramel shell."""
    def at(x, y, z):
        return origin + right*x + front*y + Z*z

    def oval(mat, center, u, v, radii, steps=10, rows=5):
        n = u.cross(v)
        x, y, z = radii
        scene.loft(mat, [[center-n*z]] + [
            ring(center-n*(z*cos(k*pi/rows)), u*(x*sin(k*pi/rows)),
                 v*(y*sin(k*pi/rows)), steps) for k in range(1, rows)] + [[center+n*z]])

    # The bottom of each section is tucked into the bank. The front
    # curls up to the head, leaving the throat visible below the chin.
    foot = [(-169,0,-7,0,0), (-127,0,5,24,20), (-66,0,13,48,33),
            (5,0,17,53,37), (67,9,26,50,44), (108,14,23,33,35), (123,12,14,0,0)]
    scene.loft(aqua, [ring(at(x,y,z), -front*w, Z*h, 10) if w else [at(x,y,z)]
                      for x,y,z,w,h in foot])
    scene.loft(teal, [ring(at(66,9,18), right*37, -front*41, 10),
                      ring(at(74,18,71), right*30, -front*32, 10),
                      ring(at(81,28,122), right*43, -front*42, 10)])
    # A spiral follows the ellipsoid, with its centre recessed into
    # the shell so the pipe cannot float off on a grazing view.
    center = at(-37,0,105)
    oval(berry,center,right,Z,(91,92,69),16,10)
    curl = []
    for i in range(41):
        a, r = .65 + .294*i, .035 + .0235*i
        curl.append(center + right*(91*r*cos(a)) + Z*(92*r*sin(a))
                    + front*(69*sqrt(1-r*r)-1.5))
    scene.cord(honey,curl,7.3,5,front)
    # An envelope peeks out of the saddle, well clear of the face.
    side = (right+Z*.24).normalized()
    top = front.cross(side)
    note = at(-89,20,194)
    letter(scene,note,side,top,78)
    # A deep curved pocket wraps the lower edge of the letter.
    scene.loft(chestnut,[ring(at(-93,0,139),right*27,-front*23,8),
                         ring(note-top*17-front*16,side*56,-front*29,8)])
    scene.cord(gold, [note-top*17+side*x+front*y for x,y in
                      [(-55,-15),(-39,5),(0,13),(39,5),(55,-15)]], 3.5, 5, top)
    # Twin antennae frame a tiny postal cap.
    ahead = (front+right*.32).normalized()
    across = Z.cross(ahead)
    head = at(82,28,131)
    def face(x,y,z):
        return head+across*x+ahead*y+Z*z
    oval(aqua,head,across,Z,(62,55,55),14,8)
    for s in (-1,1):
        end = face(s*62,2,82 if s>0 else 91)
        scene.cord(teal,[face(s*36,0,34),face(s*46,0,64),end],5,6,ahead)
        oval(aqua,end,across,Z,(13,14,13),8,4)
        normal = (ahead+across*(s*.36)).normalized()
        tangent = Z.cross(normal)
        eye = face(s*22,51,5)
        oval(ink,eye,tangent,Z,(7.6,10.5,5),9,5)
        oval(ivory,eye+normal*4+Z*4-across*1.6,tangent,Z,(2.6,2.6,1.7),6,3)
        oval(pink,face(s*35,44,-8),tangent,Z,(8,4,3.7),8,3)
    scene.cord(ink,[face(x,53,z) for x,z in
                    [(-10,-7),(-7,-12),(0,-14),(7,-12),(10,-7)]],2.3,5,ahead)
    brim = face(0,12,46)
    oval(pine,brim+ahead*23,across,-ahead,(39,28,5),12,4)
    scene.lathe(pine,brim,[(35,-9),(38,5)],12)
    scene.lathe(gold,brim,[(38,3),(39,7)],12)
    scene.lathe(0x3165BB,brim,[(38,7),(47,15),(43,26),(28,31),(0,34)],12)
    oval(gold,brim+ahead*45+Z*18,across,Z,(10,10,4),9,4)
    sparkle(scene,brim+ahead*49.2+Z*18,across,Z,5,ivory)


def cottage(scene, base, right, front, h, door):
    """Rounded cabins under the taller caps. The door sits above the log."""
    def at(x,y,z):
        return base+(right*x+front*y+Z*z)*h
    scene.lathe(ivory,base,[(.366*h,-.28*h),(.345*h,.33*h),(.303*h,.612*h)],14)
    scene.lathe(chestnut,base,[(.371*h,-.046*h),(.371*h,.062*h),(.36*h,.083*h)],14)
    for r, top, y, color, d in [(.162,.234,.374,chestnut,.104),
                                (.139,.232,.384,honey,.015),(.119,.226,.395,door,.015)]:
        contour = [(-r,.05),(r,.05)] + [(cos(i*pi/10)*r,top+sin(i*pi/10)*r) for i in range(11)]
        plaque(scene,at(0,y,0),right*h,Z*h,color,contour,d*h)
    scene.lathe(biscuit,at(0,.376,.061),[(.158*h,-.069*h),(.158*h,0),(0,0)],10)
    scene.lathe(chestnut,at(0,.42,-.004),[(.18*h,-.134*h),(.18*h,0),(0,0)],10)
    scene.bead(gold,at(.075,.398,.168),(.021*h,)*3,7,3)
    # Each door has its own sign. Model the symbols in relief, with
    # colours from the oak library across the clearing.
    scene.lathe(door,base,[(.327*h,.515*h),(.329*h,.563*h)],14)
    scene.lathe(honey,base,[(.33*h,.559*h),(.33*h,.598*h)],14)
    if door==teal:
        letter(scene,at(0,.406,.275),right,Z,h*.147)
    elif door==plum:
        sparkle(scene,at(0,.398,.261),right,Z,.057*h,honey)
        for s in (-1,1):
            sparkle(scene,at(.07*s,.398,.302),right,Z,.014*h,ivory)
    else:
        for s in (-1,1):
            scene.cord(chestnut,[at(0,.404,.312),at(s*.047,.404,.242)],.006*h,4,front)
            scene.bead(honey,at(s*.047,.406,.235),(.036*h,.036*h,.014*h),8,3,front)
    for x in (-.086,-.032,.032,.086):
        plaque(scene,at(x,.396,.139),right*h,Z*h,pine,
               [(-.002,-.078),(.002,-.078),(.002,.06),(-.002,.06)])
    for sign in (-1,1):
        n = (front*.63 + right*(sign*.78)).normalized()
        across = Z.cross(n)
        p = base+(n*.373+Z*.237)*h
        scene.lathe(chestnut,p,[(.093*h,-h*.064),(.093*h,0),(.079*h,h*.011),(0,h*.011)],10,n)
        scene.lathe(honey,p,[(.07*h,h*.012),(0,h*.015)],10,n)
        for u,v in ((across,Z),(Z,-across)):
            plaque(scene,p+n*h*.018,u*h,v*h,pine,[(-.008,-.071),(.008,-.071),(.008,.071),(-.008,.071)])


def pillar_box(scene, p, right, front):
    """Cast pillar box between the snail and the turquoise door."""
    scene.lathe(pine,p,[(37,-54),(37,20),(33,26)],12)
    scene.lathe(red,p,[(32,18),(32,121)],12)
    scene.lathe(gold,p,[(32.5,112),(32.5,119)],12)
    scene.lathe(berry,p,[(31,118),(40,120),(40,127)],12)
    scene.lathe(red,p,[(40,127),(33,136),(17,142),(0,144)],12)
    scene.lathe(gold,p,[(0,141),(7,143),(8,151),(0,155)],8)
    plaque(scene,p+front*33+Z*94,right,Z,ink,list(soft_rectangle(24,6,2,1)),15)
    plaque(scene,p+front*37+Z*102,right,Z,honey,[(-26,-2),(26,-2),(23,3),(-23,3)],20)
    # The letter is just slipping through the slot.
    slant = (Z-front*.54).normalized()
    letter(scene,p+front*35+Z*82,right,slant,37)
    sparkle(scene,p+front*33+Z*49,right,Z,11,honey)
