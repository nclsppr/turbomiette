"""The hot chocolate stop. Local X goes screen right from the rink."""
from math import sin, cos, pi
from outdoor_mesh import X, Y, Z, angles, ring, soft_rectangle
from skaters import cream, white, ink, rose, cocoa, gold, red, berry, navy, teal, mint

right, forward = -X, Y
origin = -X*112 - Y*578
birch, maple, oak = 0xFFCC76, 0xCF6E31, 0x713328
fur, shadow, apricot = 0xFFE4B3, 0xD38356, 0xFFAD81


def at(x, y, height):
    return origin+right*x+forward*y+Z*height


def sleigh(p):
    def board(x,y,z,w,d,h,color):
        profile = [at(x+u,y-v,z) for u,v in soft_rectangle(w/2,d/2,3,2)]
        top = [v+Z*h for v in profile]
        p.loft(color,[profile,top])
        p.tile(color,top)
        p.tile(color,profile[::-1])

    # Fold two wooden runners back onto the deck. The steel edges sink
    # below the snow, keeping the curled tips above the uneven bank.
    for sign in (-1,1):
        y = 48*sign
        curve = [at(x,y,z) for x,z in
                 [(-128,46),(-108,21),(-73,10),(89,10),(128,24),(148,43),
                  (151,64),(143,80),(126,86),(112,79),(107,65)]]
        p.cord(berry,curve,(9,11),8,Y)
        p.cord(red,[v+forward*(8*sign) for v in curve],(2,6),6,Y)
        p.cord(navy,[v-Z*10 for v in curve[:6]],(7,4),6,Y)
        for x in (-80,81):
            board(x,y,15,25,17,42,oak)
            p.lathe(gold,at(x,y+sign*8,44),[(5,0),(5,2),(0,3)],8,forward*sign)
        board(0,y,54,224,14,12,maple)
        board(sign*80,0,57,22,121,9,oak)
    for i in range(-2,3):
        y = 25*i
        board(0,y,66,243-4*i*i,23,10,birch if i%2 else maple)
        for x in (-80,80):
            p.lathe(oak,at(x,y,76),[(3,0),(3,1),(0,1)],7)
    p.cord(red,[at(127,y,z) for y,z in
                [(-50,80),(-42,99),(-29,105),(0,108),(29,105),(42,99),(50,80)]],4,6,X)
    p.lathe(birch,at(127,0,108),[(4,-24),(8,-23),(7,23),(4,24)],10,Y)


def cocoa_cup(p):
    base = at(-7,60,118)
    p.lathe(red,base,[(0,0),(21,0),(27,7),(30,50),(26,50),(24,42),(0,42)],18)
    p.lathe(cream,base,[(30,44),(31,49),(29,52),(26,51),(25,46)],18)
    p.lathe(cocoa,base,[(0,45),(26,45),(26,46),(0,46)],18)
    p.cord(red,[base+right*(26+16*sin(t*pi/10))+Z*(25+14*cos(t*pi/10))
                for t in range(11)],4,6,Y)
    for x,y in [(-9,4),(6,-4)]:
        p.lathe(white,base+right*x+Y*y,[(8,44),(8,52),(6,54),(0,54)],9,Z+right*(x*.019))
    center = base+forward*30+Z*25
    star = [center+(Z*cos(a)-right*sin(a))*(15 if i%2==0 else 7)
            for i,a in enumerate(angles(10))]
    p.loft(gold,[[center-forward*6],star,[center+forward*4]])


def bear(p):
    def bead(mat,x,y,z,size,steps=10,rows=6,axis=Z):
        p.bead(mat,at(x,y,z),size,steps,rows,axis)

    bead(fur,-9,-7,131,(59,50,61),16,10)
    bead(white,-9,25,127,(46,21,46))
    for sign in (-1,1):
        # Two little feet resting on the front plank with separately
        # pressed pads and three toe marks facing the ice.
        x = -10+sign*59
        bead(fur,x,29,100,(24,29,34),12,7,Y)
        bead(shadow,x,60,98,(14,9,4),9,4,Y)
        for dx in (-10,0,10):
            bead(apricot,x+dx,58,111-abs(dx)*.4,(4,4,5),7,4)
    cocoa_cup(p)
    for sign in (-1,1):
        d = (Y*.82-right*(sign*.59)).normalized()
        bead(cream,-9+sign*48,29,146,(18,18,38),11,7,d)
        bead(fur,-9+sign*36,55,142,(17,17,19),11,6,d)

    # Jacquard neck warmer and its loose end blowing back over the sled.
    p.lathe(teal,at(-9,-5,174),[(38,-15),(54,-13),(59,-5),(59,9),(50,14),(37,15)],20)
    p.lathe(mint,at(-9,-5,174),[(60,-5),(60,0)],20)
    tail = [at(x,y,z) for x,y,z in [(-50,0,178),(-74,-2,169),(-85,-8,150),
                                    (-100,-13,142),(-110,-15,140),(-115,-16,138),(-126,-18,132)]]
    for a,b,mat in ((0,4,teal),(4,5,mint),(5,6,teal)):
        p.cord(mat,tail[a:b+1],(14,5),8,Y)
    for j in (-8,0,8):
        v = tail[-1]+Y*j
        p.cord(mint,[v,v-right*9-Z*8],3,5,Y)

    bead(fur,-9,-4,222,(72,61,58),20,13)
    for s in (-1,1):
        x = -9+s*59
        bead(fur,x,-3,255,(23,23,15),13,7,Y)
        bead(shadow,x,9,255,(14,14,6),11,6,Y)
        bead(apricot,x,13,254,(10,10,4),9,4,Y)
        x = -9+s*29
        bead(ink,x,51,226,(7,9,5),10,6,Y)
        bead(white,x-2,55.5,229,(2.5,)*3,7,4)
        bead(rose,-9+s*41,43,211,(5,10,4),9,4,Y+right*s*.66)
        p.cord(shadow,[at(x+i,47-i*s*.35,240+2*cos(i*.2)) for i in (-6,0,6)],1.8,5,Y)
    bead(white,-9,51,207,(28,20,18),16,8,Y)
    bead(ink,-9,68,214,(11,7,6),12,6,Y)
    bead(white,-12,73,216,(2.2,)*3,7,4)
    for s in (-1,1):
        p.cord(cocoa,[at(-9,69,209),at(-9,69,203),at(-9+s*6,68,201),
                      at(-9+s*10,67,204)],1.4,5,Y)
    hat = at(-9,-4,260)
    rows = [ring(hat+right*dx+Z*h,right*r,-Y*(r*.88),20)
            for dx,h,r in [(0,-7,55),(0,5,57),(1,16,54),(4,26,47),
                           (13,36,37),(25,42,25),(39,45,12)]]
    p.loft(red,rows[:3])
    p.loft(cream,rows[2:4])
    p.loft(red,rows[3:]+[[hat+Z*45+right*52]])
    p.cord(berry,rows[1],9,8,Z,closed=True)
    for a in angles(15):
        out = right*cos(a)-Y*sin(a)
        v = hat+right*(57*cos(a))-Y*(50*sin(a))+Z*5
        p.cord(red,[v+out*6-Z*7,v+out*9,v+out*6+Z*7],2.2,5,out)
    bead(white,37,-5,311,(20,)*3,12,8)


def cocoa_stop(pond):
    sleigh(pond)
    bear(pond)
