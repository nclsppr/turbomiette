"""One forest floor cluster. Place twice, pivot at the pinecone centre."""
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random
import runpy

from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).with_name('outdoor_mesh.py')))
scene = kit['Set']('pinecone')
X, Y, Z = kit['X'], kit['Y'], kit['Z']
angles, ring = kit['angles'], kit['ring']
rand = Random(71)
bark = 0x613319
scales = [0x99512A,0x854220,0xA8582C,0x91421F]
rims = [0xD17B3A,0xC26A32,0xDB8A47,0xB96633]
ochre, amber, russet = 0xE2A82F, 0xFECA43, 0xCC5228
pine, moss, grass = 0x47692B, 0x74942E, 0xBDD24B


def radial(angle):
    return X*cos(angle)+Y*sin(angle)


front = radial(-1.82)
right = Z.cross(front)
windows = [radial(-1.82+side*1.42) for side in (-1,1)]


def point(x,y,z):
    return right*x + front*y + Z*z


def rebate(p):
    # Recess the bracts behind the arched door and round windows. The
    # openings stay inside the old footprint, including their outer trim.
    for normal in (front, *windows):
        x, d = p.dot(Z.cross(normal)), p.dot(normal)
        if d < 42:
            continue
        height = max(0,p.z-45) if normal is front else max(0,23-p.z,p.z-57)
        clearance = (x*x + height*height)**.5 - (33 if normal is front else 20)
        if clearance < 18:
            p = p - normal*max(0,d-47-max(0,clearance)*1.5)
    return p


# Offset the overlapping bracts a little more than half a pitch per tier.
scene.lathe(bark,(0,0,0),[(0,0),(26,0),(33,5),(38,23),(38,49),(34,78),
                          (23,102),(11,123),(3,131),(0,133)],9)
tiers = [(8,12,51,20,6),(9,27,64,23,8),(10,42,71,22,10),
         (10,57,73,22,12),(10,72,71,22,14),(10,87,64,20,14),
         (9,102,54,18,16),(8,116,43,16,15),(7,128,31,14,13),
         (5,138,19,11,11),(3,143,8,7,9)]
for j,(count,z,r,w,h) in enumerate(tiers):
    for i in range(count):
        t = i*tau/count + j*tau/10*.53 + rand.uniform(-.046,.046)
        out = radial(t)
        side = Z.cross(out)
        end = out*(r-rand.uniform(.3,2.4)) + Z*(z+rand.uniform(-1.3,1.3))
        start = out*max(1,r*.42) + Z*max(3,z-h-8)
        width = w*rand.uniform(.92,1.04)
        up = (end-start).normalized().cross(side)
        size = min(1,w/20)
        # Share the lip contour with the lighter tip, omitting both hidden
        # caps. The 89 raised diamonds keep their individual silhouettes.
        p = start.lerp(end,.72) - up*.3*size
        shoulder = [rebate(p+side*(width*cos(a))+up*(7*size*sin(a))) for a in angles(6)]
        axis = (end-start).normalized()
        p = end-axis*(3.0*size)
        face = [rebate(p+side*x*width+up*y*size) for x,y in
                [(.72,0),(.37,5),(-.37,5),(-.72,0),(-.31,-4),(.31,-4)]]
        scene.loft(scales[(i+2*j)%4],[[start],shoulder,face])
        scene.loft(rims[(i+j)%4],[face,[rebate(p+size*5.2*axis)]])

# Lobed leaves lie flat against the soil. Their raised veins make the
# silhouette read in low side light, including the cockpit camera.
def leaf(start, angle, length, width, color, edge):
    axis = radial(angle)
    side = Z.cross(axis)
    base = Vector(start)

    def spine(t):
        return base+axis*(length*t)+side*(3*sin(t*pi))+Z*(2*t+3*t**5)

    rings = [[base]]
    for t,w in [(.14,.37),(.29,.83),(.36,.57),(.49,1),(.57,.60),
                (.70,.88),(.76,.46),(.86,.59),(.95,.25)]:
        p = spine(t)
        span = width*w
        rings.append([p+side*span+Z*w*3,p+Z*.65,p-side*span+Z*w*3,p-Z*.75])
    scene.loft(color,rings+[[spine(1)]])
    scene.cord(edge,[spine(t)+Z*.75 for t in (-.11,0,.24,.46,.74,.98)],.75,4)
    for t in (.15,.38,.55):
        for s in (-1,1):
            scene.cord(edge,[spine(t)+Z*.89,spine(t+.12)+side*(width*.54*s)+Z*2.7],.52,3)


leaf((-24,-2,1.2),-2.44,88,21,russet,ochre)
leaf((13,29,1.2),1.27,70,19,ochre,amber)
leaf((-22,16,1.3),2.52,74,18,moss,grass)

# A fallen sprig, tucked just under the cone.
start = Vector((22,-21,1.55))
axis = radial(-.34)
scene.cord(bark,[start,start+axis*61+Z*2],1.45,5)
for i in range(18):
    p = start+axis*(4.7+i*2.9)+Z*1.3
    d = radial(-.34+(-1)**i*(1.06-i*.024))
    end = p+d*rand.uniform(21,37)+Z*rand.uniform(.6,6)
    scene.loft([pine,moss,pine,grass][i%4],[[p],ring(p.lerp(end,.36),Z.cross(d)*1.6,Z,3),
               ring(p.lerp(end,.76),Z.cross(d)*1.24,Z*.85,3),[end]])

# An acorn just outside the original 75 mm radius. Scalloped cap and twig.
p = Vector((80,40,13))
axis = radial(2.16)
u = Z.cross(axis)
scene.lathe((0xB96026,.43,0),p,[(0,-21),(2,-19),(8,-13),(11,-6),
            (11,4),(10,9),(8,12),(0,12)],10,axis)
cap = [[p+axis*3]]
for r,h,offset in [(12,4,0),(13,6,0),(12,9,.2),(9,13,0),(5,15,.2)]:
    cap.append([p+axis*h+(u*cos(t+offset)+Z*sin(t+offset))*(r-.76*(i%2))
                for i,t in enumerate(angles(12))])
scene.loft(bark,cap+[[p+axis*16]])
scene.cord(0x875027,[p+axis*14,p+axis*20+Z,p+axis*24+Z*4],1.7,5)

# A lacquered ladybird grips the last scales. The same local pose looks
# down the track from opposite sides after the two authored cone rotations.
ink, red, ivory = 0x241C3E, (0xFC183E,.32,0), 0xFFEDC0


def button(color, p, w, h, n, count=8):
    # Thin, domed inlays hug the tangent plane without painting the back.
    scene.lathe(color,p,[(w*1.08,-.52),(w,.32),(w*.74,h*.8),(0,h)],count,n)


scene.bead(ink, point(0,-1,151), (16.5,21,6.5), 12,4)
for side in (-1,1):
    # Three bent feet on each side land on different rows of the cone.
    for k in (-1,0,1):
        scene.cord(ink, [point(9*side,k*9,150),point(16*side,k*12,147),
                         point((18-abs(k)*2)*side,k*13,127)],1.6,4,front)

    # Sweep a shell from the lower rim towards the top seam, then
    # wrap three spots onto the dome at its local surface normal.
    def shell(a,t):
        return point(side*(.7+16.6*sin(a)*cos(t)),-3+20*sin(t),151+16*cos(a)*cos(t))

    seam = []
    for i in range(8):
        a = pi*(.5-i/14)
        row = [shell(a, -pi/2+j*pi/10) for j in range(11)]
        if side<0:
            row.reverse()
        seam.append(row)
    # The ends of all arcs coincide. Close them with fans rather than
    # building zero-area quads at the two poles.
    scene.loft(red, [[seam[0][0]]] + [list(col) for col in zip(*(r[1:-1] for r in seam))]
               + [[seam[0][-1]]])
    for a,t,r in [(.47,-.58,3.1),(1.10,-.12,3.9),(.52,.39,3.5)]:
        normal=point(side*sin(a)*cos(t),.8*sin(t),cos(a)*cos(t)).normalized()
        scene.lathe(ink,shell(a,t)-normal*.38,[(r,-.55),(r,.47),(0,.95)],8,normal)
scene.cord(ink,[point(0,-3+20*sin(t),151+16*cos(t)) for t in
                (-1.57,-1.24,-.92,-.61,-.31,0,.31,.61,.92)],1,5,right)
scene.bead(ink, point(0,14,155), (12,10.5,10.5),12,6)
for s in (-1,1):
    n = point(.53*s,1,.37).normalized()
    eye = point(s*5.6,22.2,157.8)
    button(ivory,eye,3.6,1.4,n)
    button(ink,eye+1.1*n,2.73,1.18,n,7)
    scene.bead(0xFFFFFF,eye+2.1*n+Z*.86-right*.32,(1.06,1.06,1.06),5,3)
    scene.bead(0xFF785F,point(s*7.3,21.8,154),(1.8,1.1,1.2),6,3)
    scene.cord(ink, [point(s*4,16,161),point(s*7,20,168),point(s*11.6,19,172)],.84,4,front)
    scene.bead(ink, point(s*11.6,19,172),(2.5,2.5,2.5),6,3)
scene.cord(ivory,[point(-3,24,154),point(-1,24,153),point(1,24,153),point(3,24,154)],.57,4,front)

# Only the existing acorn, leaves and twig may cross the 75 mm footprint.
first = {id(vertices): len(vertices) for vertices,_ in scene.batches()}
runpy.run_path(str(Path(__file__).with_name('pinecone_home.py')))['build'](scene, front, windows)
for vertices,_ in scene.batches():
    for p in vertices[first.get(id(vertices),0):]:
        assert p.z >= 0 and p.x*p.x+p.y*p.y <= 75**2, p
scene.save()
