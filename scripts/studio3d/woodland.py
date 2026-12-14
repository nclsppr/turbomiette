"""The lending library in the north oak, in millimetres from the clearing."""
from math import pi, cos, sin, sqrt
from mathutils import Vector
from outdoor_mesh import X, Y, Z, angles, ring, soft_rectangle

pine, teal, aqua = 0x125265, 0x12958D, 0x39C9AC
chestnut, cocoa, biscuit = 0x6B3F31, 0x512937, 0xCE8F52
gold, honey, ivory = 0xFCA326, 0xFFDA76, 0xFFFBE4
red, berry, salmon = 0xDE3943, 0x98243B, 0xFF7456
pink, plum, ink = 0xFF9C93, 0x79458C, 0x311E2B
leaf, lime = 0x599248, 0xAAC855


def plaque(scene, center, u, v, mat, outline, depth=0):
    # Closed front, buried back. The signed area also handles mirrored cuts.
    if sum(x*b-y*a for (x,y),(a,b) in zip(outline,outline[1:]+outline[:1])) < 0:
        outline = outline[::-1]
    face = [center+u*x+v*y for x,y in outline]
    if depth:
        n = u.cross(v).normalized()
        scene.loft(mat,[[p-n*depth for p in face],face])
    scene.tile(mat,face)


def seal(scene, p, r, color, n=-Y, thickness=1, steps=12):
    scene.lathe(color,p,[(r,-thickness),(r,.2),(.87*r,2),(0,2)],steps,n)


def sparkle(scene, p, u, v, r, color):
    plaque(scene,p,u,v,color,[(x*r,z*r) for x,z in
           [(0,1.4),(.26,.32),(1,0),(.26,-.32),(0,-1.4),(-.26,-.32),(-1,0),(-.26,.32)]])


def awning(scene, center):
    # A shallow canopy flares out from the oak. Its back disappears into
    # the trunk. Model just the front semicircle with a scalloped cream hem.
    def point(i, r, z):
        a = pi*i/20
        return center + X*(cos(a)*r) - Y*(sin(a)*r*.86) + Z*(z+cos(10*a)*r*.014)
    def arc(r,z):
        return [point(i,r,z) for i in range(21)]
    def band(col, a, b):
        for i in range(20):
            scene.tile(col,[a[i],a[i+1],b[i+1],b[i]])
    gills, edge = arc(95,6), arc(270,-14)
    for i in range(20):
        scene.tile(ivory if i%2 else honey,[edge[i],edge[i+1],gills[i+1],gills[i]])
    # The sections run clockwise. Reverse each meridian for outward normals.
    stages = [(270,-14),(285,-6),(290,8),(276,43),(224,104),(146,144),(67,166)]
    for i,col in enumerate([ivory,berry,red,red,red,salmon]):
        band(col,arc(*stages[i+1]),arc(*stages[i]))
    for i in range(20):
        scene.tile(salmon,[point(i+1,67,166),point(i,67,166),center+Z*170])
    # Close the back against the tree, including the space above the gable.
    contour = [(r,z+.014*r) for r,z in stages]+[(0,170)]
    plaque(scene,center,-X,Z,berry,contour+[(-r,z) for r,z in contour[-2::-1]])
    # Glazed dots follow the pitch of the cap instead of floating over it.
    for row,(radius,z,angle,size) in enumerate([(275,37,.53,19),(206,112,1.04,26),(122,150,1.29,11)]):
        count = (9,5,6)[row]
        for i in range(count):
            a = (i+.5)*pi/count
            n = Vector((cos(a)*cos(angle),-sin(a)*cos(angle)/.86,sin(angle))).normalized()
            p = point(a*20/pi,radius,z)
            scene.loft(ivory,[ring(p-n*3,Z.cross(n).normalized()*size,n.cross(Z.cross(n)).normalized()*size,9),
                              [p+n*7]])


def volume(scene, p, width, depth, height, angle, color):
    """A storybook laid flat, with the rounded spine facing the clearing."""
    u = X*cos(angle)+Y*sin(angle)
    v = Z.cross(u)
    for z in (0,height-8):
        plaque(scene,p+Z*(z+8),u,v,color,list(soft_rectangle(width,depth,9,2)),9)
    plaque(scene,p+Z*(height-6),u,v,ivory,list(soft_rectangle(width-7,depth-8,6,1)),height-12)
    mid = p-v*(depth-5)+Z*(height*.5)
    scene.cord(color,[mid-u*(width-3),mid+u*(width-3)],(14,height*.5),10,v)
    for s in (-1,1):
        for f in (.59,.79):
            # Gilt bands sunk into the curved spine.
            a = mid+u*(width*f*s)
            for j in range(5):
                t = (j-2.5)*pi/5
                path = [a-v*(14.9*cos(q))+Z*((height*.5+.8)*sin(q)) for q in (t,t+pi/5)]
                scene.tile(honey,[path[0]-u*3,path[0]+u*3,path[1]+u*3,path[1]-u*3])
    for j in (-1,0,1):
        sparkle(scene,mid+u*26*j-v*15,u,Z,10 if j==0 else 5,honey)


def library(scene):
    # The two open banks on each side of the porch are at different heights.
    # Embed the stone footings into the bank, clear of the log line at y=2700.
    p = Vector((1325,3375,184))
    for i in range(3):
        step = p-Y*(155-i*56)-Z*(2-i)*34
        plaque(scene,step,X,Y,[chestnut,biscuit,0xF5C47B][i],
               list(soft_rectangle(172+i*12,92,26,3)),109)
    def arch(color, r, outset, depth):
        outline = [(-r,-4),(r,-4)]+[(r*cos(a*pi/16),207+r*sin(a*pi/16)) for a in range(17)]
        plaque(scene,p-Y*outset,X,Z,color,outline,depth)
    arch(chestnut,204,-9,298)
    arch(biscuit,184,0,12)
    arch(honey,162,6,7)
    arch(pine,151,9,4)
    for i in range(-3,4):
        l,r=i*42-19,i*42+19
        roof = lambda x: 207+(147**2-x**2)**.5
        plaque(scene,p-Y*13,X,Z,teal if i%2 else aqua,[(l,0),(r,0),(r,roof(r)),(l,roof(l))],5)
    # A round window with warm glass. The two muntins span the inner rim.
    q = p+Z*236-Y*17
    for offset,r,col in ((0,79,pine),(6,71,gold),(10,61,honey)):
        seal(scene,q-Y*offset,r,col,thickness=7,steps=20)
    for u,v in [(X,Z),(Z,-X)]:
        plaque(scene,q-Y*15,u,v,chestnut,[(-62,-5),(62,-5),(62,5),(-62,5)],4)
    sparkle(scene,q-Y*14+X*26+Z*24,X,Z,12,ivory)
    # Two strap hinges and a honey-coloured pull.
    for h in (65,228):
        a = p-X*145+Z*h-Y*19
        plaque(scene,a,X,Z,pine,[(-26,-12),(45,-12),(60,0),(45,12),(-26,12)],15)
        for i in (-10,34):
            seal(scene,a+X*i-Y,6,honey,steps=7)
    knob = p+X*101+Z*119-Y*19
    seal(scene,knob,24,chestnut,thickness=7)
    scene.bead(gold,knob-Y*15,(17,17,18),10,5)
    seal(scene,knob-Y*31-X*4+Z*6,4,ivory,steps=7)
    # An open book cut into the lower panel, with a bookmark in the fold.
    for s in (-1,1):
        for col,h,r in [(pine,20,1.13),(ivory,22,1)]:
            plaque(scene,p-Y*h+Z*72,X,Z,col,[(s*x*r,z*r) for x,z in
                   [(0,9),(23,21),(53,22),(53,-23),(25,-24),(0,-33)]],3)
        for z in (-9,2):
            plaque(scene,p-Y*23+Z*(z+72),X,Z,biscuit,
                   [(s*x,t) for x,t in [(11,-3),(41,1),(41,4),(11,0)]])
    for x in (-81,81):
        sparkle(scene,p+X*x-Y*16+Z*75,X,Z,9,honey)
    plaque(scene,p-Y*24+Z*72,X,Z,red,[(-4,10),(4,10),(4,-44),(0,-38),(-4,-44)])
    awning(scene,p+Y*157+Z*366)
    # Ring the porch with small studs along the carved arch.
    for t in (pi*i/10 for i in range(1,10)):
        pos = p+X*(172*cos(t))+Z*(207+172*sin(t))
        plaque(scene,pos-Y*2,X,Z,honey,[(6*cos(a),6*sin(a)) for a in angles(7)])
    # A stack of books. The bank dips 10 cm between the door and the books.
    stack = Vector((1655,3188,86))
    plaque(scene,stack,X,Y,chestnut,list(soft_rectangle(121,87,24,3)),93)
    volume(scene,stack,125,84,55,.075,plum)
    volume(scene,stack+Z*55-X*13,118,79,49,-.16,red)
    volume(scene,stack+Z*104+X*8,111,76,53,.08,teal)
    ribbon = stack+X*78-Y*109+Z*138
    plaque(scene,ribbon,X,Z,red,[(-11,0),(11,0),(13,-52),(0,-41),(-9,-50)],2)
    scene.tile(red,[ribbon-X*11,ribbon+X*11,ribbon+X*11+Y*54,ribbon-X*11+Y*54])
    return stack+X*8+Z*157


def spectacles(scene, head):
    """Keep the eyes, the temples and the frames on the same moving pivot."""
    bridge = head-Y*111-Z*6
    scene.cord(gold,[bridge-X*7,bridge-Y*3+Z*4,bridge+X*7],4,6,Z)
    for s in (-1,1):
        center = bridge+X*46*s
        rim = ring(center,X*43,Z*45,22)
        scene.cord(gold,rim,4.6,5,-Y,closed=True)
        scene.cord(gold,[center+X*43*s,center+X*55*s+Y*26,center+X*54*s+Y*72],4,5,Z)
        # Catch light on the rim and add a cool reflection to the dark eyes.
        scene.cord(honey,rim[4:9],5.2,4,-Y)
        plaque(scene,center-Y*3,X,Z,teal,[(s*x,z) for x,z in
               [(9,-25),(18,-22),(26,-14),(24,-23),(16,-28),(8,-29),(-2,-27)]])
        cheek = head+X*78*s-Y*74-Z*52
        scene.bead(pink,cheek,(15,9,5),8,4,Vector((.67*s,-.76,-.25)))
        # Tiny flashes at the tips of the ear tufts.
        plaque(scene,head-Y*29,X,Z,biscuit,[(s*x,z) for x,z in [(61,72),(90,67),(102,108)]])
    for k in (-1,0,1):
        center = head+X*k*18+Z*(71-7*abs(k))-Y*(69+5*abs(k))
        scene.bead(0xF3BA68,center,(7,6,15),7,4,Vector((k*.23,.76,.67)))


def storybook(scene, perch):
    """An open picture book cradled between two wings below the moving beak."""
    # Keep the top corners below the beak throughout the head turn.
    spine = perch-Y*144+Z*50
    up = (Z-Y*.38).normalized()
    for s in (-1,1):
        right = (X+Y*(s*.29)+Z*(s*.1102)).normalized()
        normal = right.cross(up)
        # The gold page block meets the open cover at the central crease.
        for color,h,x,z,depth in [(ivory,-4,103,37,13),(teal,1,109,42,6),(pine,3,99,35,2)]:
            outline = [(0,-z),(x-4,-z),(x,-z+4),(x,z-4),(x-4,z),(0,z)]
            plaque(scene,spine+normal*h,right,up,color,[(a*s,b) for a,b in outline],depth)
        center = spine + right*54*s + normal*4
        if s == 1:
            # A rising moon on one cover, a small constellation on the other.
            plaque(scene,center,right,up,honey,[(19*cos(t),20*sin(t)) for t in angles(16)])
            plaque(scene,center+normal,right,up,pine,
                   [(7+16*cos(t),7+16*sin(t)) for t in angles(16)])
            sparkle(scene,center+normal*2+right*10+up*9,right,up,7,ivory)
        else:
            sparkle(scene,center,right,up,17,honey)
        for x,z in [(-24,17),(23,-18)]:
            sparkle(scene,center+right*x+up*z,right,up,6,ivory)
        # The wing tips follow the lower corners of the covers.
        for i in (0,1):
            a = perch+X*s*(98+i*5)-Y*46+Z*(46+17*i)
            b = spine+right*s*(91+i*5)+up*(-27+17*i)+normal*8
            scene.cord(0x9E5436,[a,(a+b)*.5+X*s*17,b],(12,10),6,Z)
            scene.bead(biscuit,b,(10,8,7),7,3,normal)
    scene.cord(teal,[spine-up*42,spine+up*42],7,8,X)
    for i in (-1,1):
        scene.cord(honey,[spine+up*i*31,spine+up*i*37],7.7,7,X)


def twins(scene, branch):
    """Two little listeners below the opposite oak. One dozes off."""
    for sign in (-1,1):
        v = (Z+X*sign*.41).normalized()
        u = Vector((v.z,0,-v.x))
        nut = branch-v*99
        def face(x,z):
            # The nut tapers below its cheekbone. Let the features follow
            # the actual radius rather than hovering on a plane in front.
            r = 43+(z+3)*(15/29 if z<-3 else 1/38)
            return nut+u*x+v*(z-35)-Y*sqrt(r*r-x*x)
        for s in (-1,1):
            eye = face(s*15,0)-Y
            if sign>0:
                scene.bead(ink,eye,(5,7,4),8,4,-Y)
                scene.bead(ivory,eye+Z*2-X-Y*3.7,(1.9,1.9,1.4),6,3,-Y)
            else:
                points = [face(15*s+x,z)-Y for x,z in [(-7,0),(0,-4),(7,0)]]
                scene.cord(ink,points,2,4,-Y)
            scene.bead(pink,face(22*s,-10),(6,3,4),7,3,(u*.63*s-Y-v*.38))
        mouth = [face(x,z)-Y for x,z in [(-6,-9),(-3,-12),(3,-12),(6,-9)]]
        scene.cord(ink,mouth,1.9,4,-Y)
        # A stitched line and stem on each cap.
        scene.cord(0xF3BA68,ring(nut-v*9,u*51,-Y*51,14),2.6,4,v,closed=True)
        sprout = nut+v*16
        for i in (-1,1):
            tip = sprout+u*(42*i)+v*(32+8*i)-Y*16
            scene.loft(lime if i>0 else leaf,[[sprout],
                       ring((sprout+tip)*.5,u*11-v*9*i,Y*6,6),[tip]])
