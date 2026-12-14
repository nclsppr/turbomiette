"""The two enamel pictures on the pail, made into little bath toys.

Dimensions in mm relative to the pail. Both share its enamel palette.
"""
from math import cos, sin, pi
from mathutils import Vector


def make(scene, kit, castle, palette):
    X, Y, Z = kit['X'], kit['Y'], kit['Z']
    ring, angles = kit['ring'], kit['angles']
    red, cherry, white, ink, blush, aqua, mint, sky, sun, yolk = palette
    bead = scene.bead

    def taper(color, points, normal=Y, steps=6):
        # Sections perpendicular to the curve keep fins and pincers plump.
        path = [pos for pos, _, _ in points]
        sections = []
        for i, (p, a, b) in enumerate(points):
            if not a:
                sections.append([p])
                continue
            tangent = (path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
            side = tangent.cross(normal).normalized()
            sections.append(ring(p,side*a,tangent.cross(side)*b,steps))
        scene.loft(color,sections)

    def body(center, size, color, sides):
        # The ivory belly shares its rim with the back. Two overlapping
        # ellipsoids would leave a sawtooth line in the glossy finish.
        a, b, h = size
        bands = [ring(center+Z*(h*sin(t)),X*(a*cos(t)),Y*(b*cos(t)),sides)
                 for t in (i*pi/10 for i in range(-4,5))]
        scene.loft(white,[[center-Z*h]]+bands[:4])
        scene.loft(color,bands[3:]+[[center+Z*h]])

    def cheek(p, facing, r):
        n = facing.normalized()
        u = Z.cross(n).normalized()
        scene.loft(blush,[[p-n*2],ring(p,u*r,Z*(r*.5),10),[p+n*2.2]])

    def eye(p, r, out):
        bead(ink,p,(r,r*1.08,r*.57),12,5,out)
        bead(white,p+out*(.51*r)+Z*(.37*r)-X*(.22*r),(.32*r,.32*r,.13*r),7,3,out)
        bead(white,p+out*(.53*r)-Z*(.25*r)+X*(.27*r),(.13*r,.13*r,.1*r),5,2,out)

    def smile(p, x, rise, curve):
        # The centre of the mouth is further forward on the curved face.
        taper(ink,[(p+X*(i*x/3)+(Z*rise+Y*curve)*(i/3)**2, w, w)
                   for i,w in zip(range(-3,4),(0,1.45,1.5,1.5,1.5,1.45,0))],steps=5)

    # A little king, raised on a sand mould behind the arch. The closest
    # feet hook over the crenels. The back legs rest on the mould.
    c = castle-Y*19+Z*99
    scene.lathe(0xE9A353,c-Z*99,[(0,0),(33,0),(30,63),(33,67),(33,71),(27,76),(0,76)],12)
    for s in (-1,1):
        for i in range(3):
            joint = c+X*((24+7*i)*s)+Y*(14*i-27)-Z*16
            foot = c+(X*(21*s)+Y*(15*i-24)-Z*26 if i else X*(33*s)-Y*46-Z*30)
            taper(red,[(c+X*(15*s)-Z*11,0,0),(joint+Z*7,4.8,4.6),
                       (joint,4.6,4.1),(foot+Z*4,3.5,3),(foot,0,0)],X if not i else Y,5)
        wrist = c+X*(48*s)-Y*11+Z*(9+6*s)
        scene.cord(cherry,[c+X*(25*s),c+X*(43*s)-Y*4-Z*4,wrist],4.3,7,Y)
        bead(red,wrist,(12,9,10),10,5)
        for tip in (-1,1):
            taper(red,[(wrist+X*(s*dx*tip)+Z*dz, w, .96*w)
                       for dx,dz,w in [(1,0,0),(6,4,6),(9,11,4.7),(8,16,3.2),(3,21,0)]])
        bead(blush,wrist-X*3-Y*8+Z*2,(3.6,1.9,1.2),7,3,-Y)
    body(c,(36,26,24),red,16)
    for s in (-1,1):
        p=c+X*(17*s)-Y*9+Z*17
        bead(red,p,(13,12,15),12,6)
        bead(white,p-Y*4+Z*2,(11,11,12),12,7)
        eye(p-Y*13+Z*2-X*(s*1.5),6.4,-Y)
        cheek(c+X*(s*21)-Y*21+Z*2,X*(.48*s)-Y,5.5)
    smile(c-Y*26+Z,8,4,1.4)

    # Rolled gold band, hollow crown with a turquoise stone at the front.
    base=c+Y*4+Z*20
    scene.lathe(yolk,base,[(10,-1),(13,-1),(13,3),(10,4)],12,closed=True)
    def crown(r,h):
        return [base+Vector((r*cos(t),r*sin(t),h+(i%2)*8))
                for i,t in enumerate(angles(12))]
    scene.loft(sun,[ring(base+Z*2,X*12,Y*12,12),crown(15,9),crown(13,9),
                    ring(base+Z*2,X*10,Y*10,12)],closed=True)
    for point in crown(14,9)[1::2]:
        bead(sun,point,(2.3,2.3,2.3),6,3)
    bead(aqua,base-Y*14+Z*9,(3.6,4,1.7),8,4,-Y)

    # The paper boat sails behind a whale riding an enamel wave. The roll
    # touches the mound of sand under it, inside the lip and under the handle.
    w = Vector((-21,-64,272))
    scene.lathe(sky,Vector((0,-53,0)),[(0,174),(61,177),(65,209),(59,231),(46,245),(0,255)],16)
    for i in range(9):
        t = pi+i*pi/8
        bead(mint,Vector((52*cos(t),-48+50*sin(t),232+3*sin(4*t))),(15,15,14),8,4)
    # Sweep an S-shaped tail out to the right, then split into flukes.
    taper(aqua,[(w+Vector((x,y,z)),a,b) for x,y,z,a,b in
                [(9,6,-4,0,0),(24,8,-6,34,30),(49,16,-14,24,24),
                 (66,23,-16,17,16),(83,31,-5,13,12),(88,36,14,11,10),
                 (90,38,23,0,0)]],steps=10)
    for s in (-1,1):
        taper(aqua,[(w+Vector((88+s*x,36+y,z)),a,b) for x,y,z,a,b in
                    [(0,0,8,0,0),(3,1,17,9,7),(11,4,25,11,8),
                     (23,7,34,8,6),(32,9,45,0,0)]],steps=8)
    body(w,(49,42,40),aqua,20)
    for s in (-1,1):
        out=Vector((s*.55,-1,.16)).normalized()
        eye(w+X*(s*24)-Y*35+Z*8,7.4,out)
        cheek(w+X*(s*32)-Y*31-Z*2,out,6)
        taper(sky,[(w+Vector((x*s,-y,-z)),a,b) for x,y,z,a,b in
                   [(29,8,9,0,0),(39,12,10,9,9),(47,14,15,11,8),
                    (55,16,24,7,5),(58,16,33,0,0)]],steps=8)
    smile(w-Y*42,12,4.8,1.5)
    for s in (-1,1):
        taper(mint,[(w+Vector((x*s,3,z+extra)),a,a) for x,z,extra,a in
                    [(0,33,0,0),(2,43,0,4),(6,51,s*2,4),(14,55,s*3,4.5),
                     (21,54,s*4,5),(26,49,s*4,3),(25,47,s*4,0)]])
    bead(mint,w+Z*66-Y*2,(4.2,4.2,6.7),8,4)
    bead(white,w-X*29-Y*20+Z*26,(4.8,3,1.5),8,3,Vector((-.48,-.5,.68)))
