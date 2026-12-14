"""Two hand-painted clockwork toys. Millimetres from the centre of the pond."""
from math import cos, sin
from outdoor_mesh import X, Y, Z, angles, ring

cream, white, ink, rose = 0xFFF1CD, 0xFFFDF6, 0x211936, 0xFA7980
russet, ginger, cocoa = 0xC94B1C, 0xFF812B, 0x602738
teal, mint, gold = 0x008C89, 0x69ECBD, 0xFFBB2E
navy, blue, red, berry = 0x172856, 0x334D82, 0xEE304B, 0xA01342


def skate(p, side, lifted):
    # One inside edge on the ice. The free leg kicks out behind the coat.
    base = (X*(side*181)-Y*53+Z*52 if lifted else X*(side*115)+Z*1.4)
    up = (Z+Y*.50-X*(side*.27)).normalized() if lifted else Z
    right = Y.cross(up).normalized()
    forward = up.cross(right)

    def at(y, z):
        return base+forward*y+up*z

    p.cord(0x7097C3, [at(y,z) for y,z in [(-32,5),(-23,3),(16,3),(29,6),(34,12)]],
           (2,3), steps=8, normal=right)
    for y in (-16,16):
        p.cord(white, [at(y,4),at(y,17)], 4, normal=right)
    p.bead(cocoa, at(3,17), (19,32,6), rows=4, axis=up)
    p.bead(russet if side>0 else gold, at(3,25), (19,31,13), steps=12, axis=up)
    p.bead(ginger if side>0 else gold, at(-8,37), (18,19,20), steps=8, rows=5, axis=up)
    for y in (7,14):
        p.cord(cream, [at(y,34)+right*x+up*z for x,z in [(-12,0),(0,4),(12,0)]], 2, steps=4)
    p.cord(cocoa if side>0 else navy, [at(-8,40),X*(side*133)-Y*5+Z*84], 15, normal=X)


def scarf(p, side, color, stripe):
    # One loose end sweeps up, the other folds back onto the shoulder.
    neck = X*(side*126)+Z*154
    for length, drop in ((1,0),(.78,26)):
        def hem(x, y, z):
            return ring(neck+X*(side*x*length)-Y*(y*length)+Z*(z-drop*x/100),
                        X*13, Z*5, 8)
        cloth = [hem(*v) for v in [(0,30,0),(12,63,-13),(41,84,-18),
                 (73,95,-6),(84,99,-1),(95,106,2),(105,114,0)]]
        p.loft(color, cloth[:4])
        p.loft(stripe, cloth[3:5])
        p.loft(color, cloth[4:]+[[neck+X*(side*105*length)-Y*(114*length)-Z*(drop*1.05)]])
    for z,r,c in [(-8,57,color),(1,59,stripe),(9,58,color)]:
        p.bead(c, neck+Z*z, (r,r-3,10), steps=18, rows=4)
    p.bead(color, neck+X*(side*42)+Y*37, (15,14,16))


def badge(p, center):
    # Raised enamel star on the folded brim. The front faces local +Y.
    points = [center+(X*sin(a)+Z*cos(a))*(12 if i%2==0 else 5.9)
              for i,a in enumerate(angles(10))]
    p.loft(gold, [[v-Y*4 for v in points], points, [center+Y*3]])


def eyes(p, face, separation):
    for side in (-1,1):
        eye = face+X*(side*separation)
        p.bead(ink, eye, (8,6,11), steps=12)
        p.bead(white, eye+X*2+Y*5+Z*4, (3,2,3), steps=8, rows=4)
        p.bead(rose, eye+X*(side*13)-Y*2-Z*15, (9,5,5))


def fox(p):
    head = X*132+Y*4+Z*216
    # Brush curled behind the raised boot, ending in a separate ivory tip.
    brush = [ring(X*x-Y*y+Z*z,Y*r,Z*r,12) for x,y,z,r in [
        (142,34,94,19),(182,64,89,28),(223,74,94,33),(252,71,108,28),(271,59,124,19)]]
    p.loft(ginger,brush[:4])
    p.loft(cream,brush[3:]+[[X*291-Y*50+Z*149]])
    for side in (-1,1):
        ear = head+X*(side*43)-Y*4+Z*30
        tip = ear+X*(side*17)+Z*58
        p.loft(ginger,[ring(ear,X*27,Y*23,12),ring(ear.lerp(tip,.34),X*23,Y*18,12),
                       ring(ear.lerp(tip,.90),X*6,Y*5,12),[tip]])
        p.loft(cocoa,[ring(ear+Y*18+Z*9,X*16,Y*7,10),[ear.lerp(tip,.81)+Y*9]])
        p.bead(rose,ear+Y*23+Z*16,(9,4,12))
    p.bead(ginger,head,(76,62,64),steps=22,rows=14)
    for side in (-1,1):
        p.bead(cream,head+X*(side*33)+Y*35-Z*20,(39,25,26),steps=16,rows=8)
        p.cord(cocoa,[head+X*(side*x)+Y*52+Z*z for x,z in [(20,28),(27,30),(34,27)]],2)
    eyes(p,head+Y*56+Z*6,29)
    p.bead(cream,head+Y*54-Z*16,(30,22,23),steps=14,rows=8)
    p.bead(ink,head+Y*75-Z*8,(12,8,8))
    p.bead(white,head+Y*82+X*3-Z*6,(3,2,1.6),steps=6,rows=4)
    p.cord(cocoa,[head+X*x+Y*75+Z*z for x,z in [(-10,-19),(-5,-22),(0,-19),(5,-22),(10,-19)]],1.6)
    scarf(p,1,teal,mint)


def penguin(p):
    head = -X*129+Y*6+Z*209
    p.bead(navy,head,(70,61,62),steps=22,rows=14)
    for side in (-1,1):
        p.bead(white,head+X*(side*22)+Y*34-Z*3,(37,31,43),steps=16,rows=10)
    eyes(p,head+Y*62+Z*2,26)
    p.bead(russet,head+Y*64-Z*17,(14,15,7))
    p.bead(gold,head+Y*65-Z*12,(17,19,8),steps=12)
    # Slouchy striped stocking cap with a folded brim and snowball pompom.
    crown = head+Z*33
    cap = [ring(crown-X*x-Y*y+Z*z,X*r,Y*(.90*r),20)
           for x,y,z,r in [(0,0,0,63),(1,0,17,61),(4,2,29,54),(10,4,38,45),
                            (19,9,46,33),(29,14,51,21),(38,17,54,12)]]
    p.loft(red,cap[:3])
    p.loft(cream,cap[2:4])
    p.loft(red,cap[3:])
    p.cord(berry,ring(crown,X*62,Y*55,22),10,steps=8,closed=True)
    p.cord(red,ring(crown+Z*7,X*62,Y*55,22),8,steps=8,closed=True)
    p.bead(white,crown-X*43-Y*18+Z*58,(21,21,21),steps=12,rows=8)
    badge(p,crown+Y*66+Z*4)
    scarf(p,-1,red,cream)


def skaters(p):
    with p.pivot('LiveSkaters', (0,0,0)):
        for side, coat, sleeve, mitten in [(1,ginger,russet,teal),(-1,navy,blue,red)]:
            skate(p,side,False)
            skate(p,side,True)
            body = X*(side*124)+Z*103
            p.bead(coat,body,(57,53,64),steps=16,rows=10)
            p.bead(cream if side>0 else white,body+Y*32,(43,26,49),steps=14,rows=7)
            for z in (-10,11):
                button = body+Y*58+Z*z
                # Stamp the two eyelets into a flat button face.
                p.lathe(gold,button,[(5,-3),(6,1),(5,3),(0,3)],10,Y)
                for x in (-2,2):
                    p.tile(cocoa,ring(button+Y*3.3+X*x,X,-Z,6))
            for reach in (-1,1):
                shoulder = body+X*(side*reach*39)+Z*13
                hand = X*(side*(10 if reach<0 else 224))+Y*(19 if reach<0 else 2)+Z*(138 if reach<0 else 160)
                direction = (hand-shoulder).normalized()
                p.cord(sleeve,[shoulder,shoulder.lerp(hand,.5)-Z*12,hand-direction*12],17,steps=10)
                p.lathe(cream,hand,[(17,-26),(20,-23),(20,-16),(14,-14)],steps=10,axis=direction)
                p.bead(mitten,hand,(17,18,21),axis=direction)
                p.bead(mitten,hand+Y*9+Z*12,(9,9,10),steps=8,rows=4)
        fox(p)
        penguin(p)
