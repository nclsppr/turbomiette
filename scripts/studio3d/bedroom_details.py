"""Small reliefs on the existing Dodo Rodéo props. Absolute map coordinates."""
import json
from math import cos, sin, sqrt, pi, hypot
from pathlib import Path
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, angles, axis_frame, ring, soft_rectangle as rect
from dollhouse import Inlay, decorate
from morning_train import panorama, bookshelf
from storybooks import bind
from balloon_riders import passenger

scene = Set('bedroom-details')
catalogue = json.loads(Path(__file__).with_name('placements.json').read_text())
props = {p['id']: p for p in catalogue['unicorn-bedroom']}

cream, white, butter = 0xFFF0D7, 0xFFFCF5, 0xFFDD91
pink, blush, coral, gold = 0xEF4C91, 0xFF99BC, 0xF9585E, 0xFFB32D
ink, plum, mint, lagoon, sky = 0x30214E, 0x76419D, 0x25CBC1, 0x1567AE, 0x67CFF3
violet, mauve, leaf, apple = 0xAC80DD, 0xE6C6F2, 0x389E6C, 0xA6DC68


def frame(item):
    # The scene kit works in millimetres. Core uses 800 units per metre.
    x,y,z,w,d = (item[k]*1000/800 for k in ('x','y','z','width','depth'))
    a = item['rotation']
    return Vector((x,y,z)),X*cos(a)+Y*sin(a),Y*cos(a)-X*sin(a),w,d


def slab(mat, p, u, v, w, h, depth, r=2):
    n = u.cross(v).normalized()
    shape = [u*x+v*y for x,y in rect(w/2,h/2,r,1)]
    scene.loft(mat,[[p+q-n for q in shape],
                    [p+q+n*depth*.7 for q in shape],
                    [p+.96*q+n*depth for q in shape],[p+n*depth]])


def border(mat, p, u, v, w, h, curve, thickness):
    scene.cord(mat,[p+u*x+v*y for x,y in rect(w/2,h/2,curve,2 if curve>5 else 1)],
               thickness,4,u.cross(v),True)


def star(mat, p, u, v, r, points=5):
    n = u.cross(v).normalized()
    corners = [p+(u*-sin(t)+v*cos(t))*(r if j%2==0 else .44*r)
               for j,t in enumerate(angles(2*points))]
    scene.loft(mat,[[p-n*(r*.1)],corners,[p+n*(r*.22)]])


def circle(mat, p, r, h=2, n=Z, steps=12):
    scene.lathe(mat,p,[(r,-1),(r,h*.7),(.87*r,h),(0,h)],steps,n)


def slipper(center, accent):
    # Keep the gold toe and the original contact at z=0. Both edges of
    # the stripe tuck into the 20 x 29 x 17 mm ellipsoid from BedroomArt.
    def edge(h, scale):
        return ring(center+Z*h, X*(20*scale), Y*(29*scale), 16)

    seam = edge(-10,.93)
    scene.loft(cream,[edge(-13,.58),seam])
    scene.loft(accent,[seam,edge(-5,1.045),edge(-4,.94)])

    # Two folded satin loops and a raised enamel heart on the instep.
    front = Vector((0,-.6,.8))
    up = front.cross(X)
    knot = center - Y*22 + Z*12
    for s in (-1,1):
        rim = [(1,-2),(9,-5),(12,-4),(13,2),(12,5),(8,5),(1,2)]
        border = [knot+X*(s*x)+up*z-front*(.026*x*x) for x,z in rim[::s]]
        scene.loft(accent,[[knot+X*(s*7)-front*5],border,[knot+X*(s*7)+front*2]])
    heart = [(0,-6),(5,-1),(5.5,2),(4,4),(2,4.5),(0,3)]
    heart += [(-x,y) for x,y in heart[-2:0:-1]]
    scene.loft(pink,[[knot-front*2],[knot+X*x+up*y+front*2.5 for x,y in heart],
                     [knot+front*5]])


def dress_doll(x, z, accent, side):
    # Match BedroomArt.addRoomDetails and the baked Web scene. The 1.6x dolls
    # have 200 mm per local unit. Their original shoes are the only contacts.
    origin = Vector((x,-z,0))*125

    def at(a,b,c):
        return origin + Vector((a,b,c))

    def inside(point, center, radii):
        return sum((v/r)**2 for v,r in zip(point-center,radii)) < 1

    for s in (-1,1):
        # Check both ends against the original shoe and body ellipsoids.
        slipper(at(s*32,-11,17),accent)
        leg = at(s*29,-6,0)
        low, high = 18,63
        assert inside(leg+Z*low,at(s*32,-11,17),(20,29,17))
        assert inside(leg+Z*high,at(0,0,98),(51,44,64))
        scene.lathe(cream,leg,[(11,low),(13,high)],8)
        scene.lathe(accent,leg,[(11,34),(13,35),(13,39),(11,40)],8)
        shoulder, wrist = at(s*46,0,138), at(s*70,-20,84)
        arm = (wrist-shoulder).normalized()
        scene.bead(accent,shoulder+arm*6,(20,20,24),8,5,arm)
        scene.lathe(cream,shoulder,[(17,17),(19,18),(17,22),(14,23)],8,arm)
        scene.lathe(accent,wrist,[(15,-10),(18,-9),(18,0),(15,2)],8,arm)
        scene.bead(cream,wrist+arm*5,(17,17,18),9,5,arm)
        scene.bead(cream,wrist+arm*6-Y*12-X*s*7,(8,8,10),7,3,arm)

    # A fluted skirt, its contrast edging and a little star at the collar.
    def pleats(r,h,wave):
        return [at((r+wave*cos(10*t))*cos(t),(.88*r+wave*cos(10*t))*sin(t),h)
                for t in angles(20)]
    hem = pleats(60,57,3)
    # Cover the pink body down to its lowest point at 34 mm, clear of the floor.
    scene.loft(cream,[[at(0,0,33)],pleats(16,34,0),pleats(36,43,1),pleats(58,50,3),hem])
    scene.canopy(accent,[hem,pleats(54,80,1),pleats(51,102,0)],turn=3,repeats=5)
    scene.loft(butter,[pleats(51,97,0),pleats(53,98,0),pleats(52,104,0),pleats(49,105,0)])
    scene.lathe(cream,origin,[(25,149),(34,150),(37,155),(24,162),(19,162)],12)
    collar = Inlay(scene,at(0,-36,154),-Y)
    for s in (-1,1):
        collar.patch(accent,[(s*x,z) for x,z in [(2,3),(14,8),(16,5),(15,-5),(11,-7),(2,-3)]],2,7)
        collar.patch(white,[(s*x,z) for x,z in [(5,0),(12,3),(12,1)]],3)
    star(gold,at(0,-39,154),X,Z,9)

    # Enamel brooches. The backing sinks into the rounded bodice and the
    # contrasting inner ears echo the picture windows on the dollhouse.
    pin = Inlay(scene,at(0,-41,123),-Y)
    fur = butter if side > 0 else white
    for s in (-1,1):
        if side > 0:
            pin.oval(fur,s*11,7,6,6,2,10,steps=10)
            pin.oval(coral,s*11,7,3.5,3.5,3,steps=8)
        else:
            pin.oval(fur,s*6,10,4,10,2,12,4,10)
            pin.oval(blush,s*6,12,2,6,3,tilt=2,steps=8)
        pin.oval(ink,s*6,1,1.55,2.25,5,steps=8)
        pin.oval(blush,s*9,-3,2.5,1.35,5,steps=8)
        # Tilt the little stars along the bodice, with their backs embedded.
        sparkle = at(22*s,-44*sqrt(1-(22/51)**2-((25+4*s)/64)**2),123+4*s)
        normal = Vector((s*.46,-1,.37)).normalized()
        tangent = Z.cross(normal).normalized()
        star(butter,sparkle+normal*.9,tangent,normal.cross(tangent),5,4)
    pin.oval(fur,0,0,14,11,4,7,steps=16)
    pin.oval(cream,0,-4,5,3.5,5,steps=10)
    pin.patch(ink if side > 0 else pink,[(-2,-2),(2,-2),(0,-5)],6)

    # Follow the ellipsoid so the smile reads at an angle. The original
    # eyes sit inside the dark buttons, which each catch a fleck of light.
    def face(a,b):
        return at(a,-38*sqrt(1-(a/41)**2-(b/42)**2),198+b)
    for s in (-1,1):
        eye = at(s*17,-37,200)
        scene.bead(ink,eye,(5,5,6.2),9,5)
        scene.bead(white,eye-Y*4+Z*2-X,(1.9,1.9,1.9),6,3)
        scene.bead(lagoon,eye-Y*4+X*s+Z*-2,(2.2,1.3,1.75),7,4)
        scene.cord(ink,[eye+X*s*3+Z,eye+X*s*6+Z*3,eye+X*s*7+Z*6],1.05,5)
        scene.bead(blush,face(s*25,-9),(4.2,7,2.7),8,4,Vector((s*.6,-.8,-.2)))
    scene.cord(ink,[face(a,-14+.034*a*a)-Y*.7 for a in range(-12,13,4)],1.6,6)

    # A swept fringe just above the eyes. Each lock sinks into the cap.
    def lock(point, a, b, h, axis):
        u,v,n = axis_frame(axis)
        rows = [[point-n*h]]
        for k in range(1,6):
            t = pi*k/6
            rows.append(ring(point-n*h*cos(t),u*(a*sin(t)),v*(b*sin(t)),10))
        scene.canopy(plum,rows+[[point+n*h]])

    lock(at(0,-27,228),10,9,25,Vector((side,.32,.57)))
    lock(at(-side*21,-21,223),9,9,17,Vector((side,-.5,.94)))
    lock(at(side*21,-23,226),9,9,14,Vector((-side,-.32,.67)))
    for s in (-1,1):
        if side > 0:
            # Pigtails gathered at the ear and curling away from the collar.
            locks = [(49,7,172,0),(53,8,174,8),(57,9,179,13),
                     (58,10,187,16),(55,10,197,15),(49,10,207,13),
                     (44,8,221,9),(40,9,227,0)]
            scene.canopy(plum,[ring(at(a*s,b,c),X*r,Y*r,11) if r else [at(a*s,b,c)]
                             for a,b,c,r in locks])
            scene.bead(accent,at(44*s,8,217),(14,14,7),9,4,Vector((-s*.5,0,1)))
        else:
            # Double buns with a band of gold under each bun.
            axis = Vector((s*.84,0,.54))
            scene.bead(butter,at(37*s,11,238),(17,17,8),9,4,axis)
            lock(at(48*s,12,246),21,21,19,axis)

    # Pin each daisy on a different side of the purple hair.
    center = at(side*28,-24,234)
    normal = Vector((side*.6,-.7,.5)).normalized()
    u = Z.cross(normal).normalized()
    v = normal.cross(u)
    for t in angles(5):
        petal = u*sin(t)+v*cos(t)
        scene.bead(cream,center+petal*8,(5.6,5.6,8),7,4,petal)
    scene.bead(gold,center+normal*4,(6.5,6.5,5),8,4,normal)


dress_doll(7.7,-4.9,mint,1)
dress_doll(16.2,-18,violet,-1)


# The five blocks retain their star prints. New inset panels form a counting
# game, with one to five dots on the right face and a gilded frame in front.
for number,item in enumerate((p for p in props.values() if p['kind']=='toyBlock'),1):
    p,u,v,w,d = frame(item)
    side = p+u*w*.47+Z*w*.425
    slab(cream,side,v,Z,w*.67,w*.64,1.15,3.8)
    border(butter,p-v*d*.47+Z*w*.44,u,Z,w*.73,w*.64,w*.068,1)
    border(cream,p+Z*w*.831,u,v,.82*w,.82*d,2.2,.72)
    dots = [(0,0)] if number%2 else []
    if number>=2:
        dots += [(-1,-1),(1,1)]
    if number>=4:
        dots += [(-1,1),(1,-1)]
    color = [plum,lagoon,pink,coral,mint][number-1]
    for i,j in dots:
        # Emboss only the outer cap. Its rim sits in the painted panel.
        center = side+u*1.1+(i*v+j*Z)*w*.15
        scene.loft(color,[ring(center,v*w*.069,Z*w*.069,9),[center+u*1.05]])


# Sew the face to the actual ellipsoid, keeping the original blue eyes inside
# the button rims. The little cloud lobes are at the back of the pillow.
p,u,v,w,d = frame(props['cloud-pillow'])
def cotton(x,y):
    return p+u*x+v*y+Z*(.07*w*(1+sqrt(1-(2*x/w)**2-(y/(.49*d))**2)))


for sign in (-1,1):
    eye = p+u*w*.17*sign-v*d*.06
    scene.bead(ink,eye+Z*85,(20,21,9),14,6)
    scene.bead(white,eye+Z*93-u*5+v*5,(5.6,5.6,2.2),9,4)
    scene.bead(sky,eye+Z*92+u*8-v*7,(3.2,3.2,1.8),8,4)
    cheek = cotton(132*sign,-61)
    scene.bead(blush,cheek,(25,10,5),12,5,(Z+.075*sign*u-.077*v))
    for j in range(2):
        a,b = (sign*(130+8*j),-63)
        scene.cord(cream,[cotton(a-1,b)+Z*4.5,cotton(a+1,b+5)+Z*4.5],1,4)
smile = [cotton(x,-77+20*(x/48)**2)+Z*1.1 for x in range(-48,49,6)]
scene.cord(ink,smile,3.8,7)
for q in (smile[0],smile[-1]):
    scene.bead(ink,q,(3.9,3.8,3.8),7,4)
scene.cord(mauve,[p+u*.5*w*cos(a)+v*.49*d*sin(a)+Z*.07*w for a in angles(48)],
           3.9,6,closed=True)
for j in range(27):
    a = pi+(j+.1)*pi/27
    # The stitches emerge through the cotton. Keep only the visible arch.
    def thread(t, offset=0, rise=0):
        return cotton((.474*w+offset)*cos(t),(.46*d+offset)*sin(t))+Z*rise
    edges = [[thread(t, offset, rise) for offset,rise in
              [(-2,-.6),(-1,1.8),(1,1.8),(2,-.6)]] for t in (a,a+.058)]
    for i in range(3):
        scene.tile(blush,[edges[0][i],edges[0][i+1],edges[1][i+1],edges[1][i]])
    scene.tile(blush,edges[0])
    scene.tile(blush,edges[1][::-1])
for x,y,r,color in [(-177,4,19,blush),(-208,34,11,butter),(-213,-19,8,mint)]:
    star(color,cotton(x,y)+Z,u,v,r,4)


def train(p,u,v):
    # Silhouette and colours echo the wooden pull train on the toy chest.
    for x,y,a,b,h,col in [(-8,-2,83,9,3,cream),(-28,14,30,31,4,mint),
                         (6,11,45,20,5,sky),(-28,32,38,7,5,coral),
                         (-28,18,16,14,6,lagoon),(18,26,10,17,4,ink),
                         (18,36,17,6,5,gold)]:
        slab(col,p+u*x+v*y,u,v,a,b,h,2)
    for x in (-30,-7,18):
        hub = p+u*x-v*7
        scene.lathe(coral,hub,[(9,0),(9,5),(7,6),(0,6)],10)
        scene.lathe(butter,hub,[(4,5.5),(0,8)],8)
    for i in range(3):
        scene.lathe(cream,p+u*(23+i*10)+v*(47+7*i),[(3+i,-.3),(2+i,1.4),(0,2)],8)


def books(item,first):
    c,right,back,width,depth = frame(item)
    for layer in range(3):
        a = (layer-1)*.11
        # The baked Web instances store orthogonal axes. Match their heading
        # and both column lengths, as in BedroomArt.makeToy.
        u = right*cos(a)+back*(depth/width)*sin(a)
        v = Z.cross(u).normalized()*hypot(cos(a),width/depth*sin(a))
        p = c+right*(width*.05*(layer%2))+Z*width*.18*layer
        bind(scene,p,u,v,width,depth,layer,first)

    p += Z*width*.1945
    border(butter,p,u,v,width*.93,depth*.83,6,1.6)
    for x,y,r in [(-84,57,9),(-63,47,5),(85,56,8),(80,-27 if first else -55,8),(-86,-56,6)]:
        star(cream,p+u*x+v*y+Z,u,v,r,4)
    def arc(color,r,start,end,steps):
        # A domed centre catches the light on each foil inlay.
        path = [u*cos(a)+v*sin(a) for a in
                [start+(end-start)*i/steps for i in range(steps+1)]]
        for a,b in zip(path,path[1:]):
            for k,z,h in [(r-3,.5,2.6),(r,2.6,.5)]:
                scene.tile(color,[p+t*d+Z*rise for t,d,rise in
                                  [(a,k,z),(a,k+3,h),(b,k+3,h),(b,k,z)]])
    if first:
        train(p+u*52-v*51,u*.80,v*.80)
        for j,r in enumerate((49,57,65)):
            arc([mint,blush,butter][j],r,pi*.36,pi*.93,15)
    else:
        for i,col in enumerate((sky,mint,butter,blush,coral)):
            r = 43+6*i
            arc(col,r,0,pi,18)
        for side in (-1,1):
            for x,y,r in [(-14,0,11),(0,4,15),(14,0,10)]:
                # Leave out the hidden hemisphere inside the cover.
                cloud = p+u*(56*side+x)-v*(3-y)
                scene.lathe(cream,cloud,[(r,-.3),(.79*r,3.8),(0,5)],10)
        for x,y,r in [(-34,-41,10),(-13,-53,7),(8,-47,9),(38,-34,6)]:
            star(blush,p+u*x+v*y+Z,u,v,r,4)


books(props['bedtime-books'],True)
books(props['corner-books'],False)

# Window boxes and occupants sit outside the existing mullions. The tunnel
# between the rooms remains clear, right up to the original 180 mm lintel.
def kitten(p,u,n):
    fur, muzzle = 0xD57C3E, 0xFFF4D1
    scene.bead(fur,p,(18,15,9),12,6,n)
    mask = Inlay(scene,p,n)
    for sign in (-1,1):
        a = p+u*sign*12+Z*8
        scene.loft(fur,[[a-4*Z],ring(a,u*6,n*-4,7),
                        ring(a+Z*5,u*4,n*-3,7),[a+Z*12+u*sign*4]])
        scene.bead(ink,p+u*6.7*sign+n*8+Z*2,(2,2.4,1.4),7,4,n)
        mask.patch(blush,[(sign*x,z) for x,z in [(10,12),(15,17),(15,9)]],5)
        mask.oval(white,sign*6.7-.6,2.8,.75,.75,9.55,steps=6)
        for z in (-1,1):
            mask.patch(muzzle,[(sign*x,-3+h*z) for x,h in [(8,0),(19,3),(20,4.6),(8,1.5)]],8.5)
        scene.bead(muzzle,p+u*sign*9-Z*12+n*6,(5,4,3.8),8,4,n)
    scene.bead(muzzle,p-Z*4+n*8,(6,4,1.4),8,5,n)
    scene.bead(coral,p-Z*2+n*9,(2,1.6,1.2),7,4,n)


def window(p,u,n,first,floor,front):
    # Warm light behind the original white crossbars. Leave a few panes blue.
    for stripe in (-1,1):
        for row in (-1,1):
            if (first and row<0) or (not first and floor==1):
                q = p+u*(24*stripe)+Z*(26.5*row)-n*2
                # The window frame conceals the sides of each warm pane.
                glass = [q+u*x+Z*z+n*1.6 for x,z in rect(20,22,1,1)]
                scene.tile(butter if row==1 else 0xFFA965,glass)
    for sign in (-1,1):
        color = blush if first else mint
        # The curtain pulls in at the waist, then opens over the sill.
        path = [p+sign*u*x+Z*z+n*5 for x,z in [(34,48),(40,13),(43,-9),(38,-38)]]
        scene.cord(color,path,(9,3.4),6,u)
        clasp = path[-2]+n*2
        scene.loft(gold,[ring(clasp,u*8,Z*3,7),
                         ring(clasp+n*2.4,u*5.6,Z*2.1,7),[clasp+n*3.5]])
        if front:
            # Share the inset panel's rim with the rolled shutter frame.
            def edge(r, depth):
                return [p+u*(sign*69+x)+Z*z+n*depth
                        for x,z in rect(12+r,53+r,4+r,1)]
            inset = edge(-1.8,-8)
            scene.loft(cream,[edge(1.8,-10),edge(1.8,-8),edge(0,-6.2),inset])
            scene.tile(plum if first else lagoon,inset)
            for i in (-2,-1,0,1,2):
                q = p+sign*u*69-n*7+Z*i*16
                scene.tile(mauve if first else sky,[q+u*x+Z*z for x,z in
                           [(-7,-1.5),(7,-1.5),(7,1.5),(-7,1.5)]])
    if floor==1 and front and first:
        kitten(p-u*14-Z*32+n*7,u,n)
    elif floor==1 and not first:
        # A tiny enamel bedside lamp.
        q = p+u*17-Z*46+n*3
        scene.cord(plum,[q,q+Z*24],1.7,5,u)
        scene.bead(coral,q,(9,3,4),8,4,n)
        scene.lathe(coral,q,[(0,17),(13,17),(14,19),(8,34),(0,34)],9)
    elif floor==0:
        q = p-Z*51+n*7
        slab(cream,q,u,Z,82,17,7,3)
        for i,col in enumerate((pink,white,coral)):
            f = q+u*(i-1)*25+Z*(19+5*(i%2))+n*4
            scene.cord(leaf,[f-Z*14,f],1.5,4,u)
            scene.bead(apple,f-u*6-Z*9,(5,3.5,2),6,3,n)
            for a in angles(5):
                petal = f+(u*cos(a)+Z*sin(a))*5.2
                scene.loft(col,[ring(petal,u*4,Z*4,6),[petal+n*2.3]])
            scene.loft(gold,[ring(f+n*2,u*4,Z*4,8),[f+n*4.6]])


left = props['dollhouse-left-rooms']
right = props['dollhouse-right-rooms']
c = (frame(left)[0]+frame(right)[0])*.5
for front in (True,False):
    n = -Y if front else Y
    u = Z.cross(n)
    for item in (left,right):
        p,_,_,w,d = frame(item)
        for floor in range(2):
            window(p+n*(d*.5+11)+Z*(105+210*floor),u,n,item==left,floor,front)
    # Painted triangular gable and little clock beneath the ridge.
    base = c+n*(d*.5+4)+Z*439
    corners = [base-X*325,base+X*325,base+Z*162]
    scene.tile(mauve if front else violet,corners if front else corners[::-1])
    q = base+Z*65+n*3
    # The rings share their rims. Avoid two entire discs under the face.
    outer, inner, dial = [ring(q+n*t,u*r,Z*r,24) for t,r in [(4,48),(7,42),(9,38)]]
    scene.loft(plum,[ring(q-n,u*52,Z*52,24),outer])
    scene.loft(gold,[outer,inner])
    scene.loft(cream,[inner,dial,[q+n*9]])
    for a in angles(12):
        scene.tile(plum,ring(q+n*10+(u*cos(a)+Z*sin(a))*33,u*2.7,Z*2.7,5))
    scene.cord(ink,[q-Z*12-u*19+n*11,q+n*11,q+Z*26+n*11],2.65,7,n)
    scene.bead(coral,q+n*13,(5,5,3),8,4,n)
    for s in (-1,1):
        star(cream,base+u*s*110+Z*41+n,u,Z,19,4)
        star(butter,base+u*s*155+Z*28+n,u,Z,12,4)


decorate(scene,c)


def dome(color, center, a, b, depth, steps, u, v):
    # Only the visible half of the relief. The rim meets the wood a
    # little below its surface to close the joint at shallow angles.
    scene.loft(color,[ring(center-v*h,u*(a*t),Z*(b*t),steps)
                      for t,h in [(1,-2),(.71,.71*depth)]]+[[center-v*depth]])


# Low-relief celestial panels on the existing wardrobe doors. The lower
# landscape sits opposite the toy train, and the moon echoes the pillow.
c,u,v,w,d = frame(props['bedroom-wardrobe'])
n = -v
for s in (-1,1):
    q = c+u*(s*w/4)+n*(d/2+13)
    border(mauve,q+Z*910,u,Z,312,1100,36,4.2)
    for x,z,r in [(-107,1159,14),(-65,1254,25),(95,1277,15),(108,1113,20),
                  (27,1019,21),(-80,974,13)]:
        star(cream if z%2 else butter,q+u*s*x+Z*z,u,Z,r,4)
    if s==1:
        # Outline of a crescent cut from gold felt.
        center = q+Z*1380+n*2
        for i in range(16):
            def arc(j,k):
                a = pi*j/16
                return center+u*(k*sin(a)+17*cos(a))+Z*57*cos(a)
            crescent = [arc(i,-63),arc(i+1,-63),arc(i+1,-16),arc(i,-16)]
            if i==0:
                crescent.pop(0)
            elif i==15:
                crescent.pop(2)
            scene.tile(butter,crescent)
        star(cream,center+u*32-Z*9,u,Z,22)
    # Two hot air balloons cresting different layers of clouds.
    x,z = ((43,815) if s<0 else (-39,755))
    balloon = q+u*x+Z*z
    for j in (-1,1):
        scene.cord(plum,[balloon+u*j*52-Z*45,balloon+u*j*30-Z*158],2.8,5,u)
    dome(pink if s<0 else lagoon,balloon,78,89,13,14,u,v)
    dome(blush if s<0 else sky,balloon,43,88,18,14,u,v)
    star(cream,balloon+n*19,u,Z,26)
    slab(0xB97146,balloon-Z*168,u,Z,68,39,7,7)
    scene.cord(gold,[balloon-u*36-Z*150+n*6,balloon+u*36-Z*150+n*6],5,6,n)
    passenger(scene, balloon, n, s < 0)
    for x,z,sc in [(-87,516,.72),(64,430,.91),(-19,412,.88)]:
        for i in (-1,0,1):
            r = 43 if i==0 else 32
            dome(white,q+u*(x+i*41*sc)*s+Z*(z+(17 if i==0 else 0)),r*sc,r*sc,8,8,u,v)
    for z in (957,1076):
        scene.lathe(gold,c+u*s*25+Z*z,[(0,245),(8,245),(7,259),(0,259)],10,n)

panorama(scene)
bookshelf(scene)
scene.save()
