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


# Offset the overlapping bracts a little more than half a pitch per tier.
scene.lathe(bark,(0,0,0),[(0,0),(26,0),(33,5),(38,23),(38,49),(34,78),
                          (23,102),(11,123),(3,131),(0,133)],14)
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
        # Chamfered woody lip. A raised diamond catches light on the tip.
        sections = [[start]]
        for k,rise,span,thick in [(.57,-1,.88,6),(.84,0,1,7),(.96,0,.81,6)]:
            p = start.lerp(end,k) + up*rise*size
            sections.append([p+side*(width*span*cos(a))+up*(thick*size*sin(a))
                             for a in angles(6)])
        scene.loft(scales[(i+2*j)%4],sections+[[end]])
        axis = (end-start).normalized()
        p = end-axis*(3.0*size)
        face = [p+side*x*width+up*y*size for x,y in
                [(.82,0),(.42,6),(-.42,6),(-.82,0),(-.34,-5),(.34,-5)]]
        scene.loft(rims[(i+j)%4],[[p-5*size*axis],face,[p+size*5.2*axis]])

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
            scene.cord(edge,[spine(t)+Z*.89,spine(t+.12)+side*(width*.54*s)+Z*2.7],.52,4)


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
    scene.loft([pine,moss,pine,grass][i%4],[[p],ring(p.lerp(end,.36),Z.cross(d)*1.6,Z,4),
               ring(p.lerp(end,.76),Z.cross(d)*1.24,Z*.85,4),[end]])

# An acorn just outside the original 75 mm radius. Scalloped cap and twig.
p = Vector((80,40,13))
axis = radial(2.16)
u = Z.cross(axis)
scene.lathe((0xB96026,.43,0),p,[(0,-21),(2,-19),(6,-16),(9,-12),(11,-6),
            (11,4),(10,9),(8,12),(0,12)],12,axis)
cap = [[p+axis*3]]
for r,h,offset in [(12,4,0),(13,6,0),(12,9,.2),(9,13,0),(5,15,.2)]:
    cap.append([p+axis*h+(u*cos(t+offset)+Z*sin(t+offset))*(r-.76*(i%2))
                for i,t in enumerate(angles(16))])
scene.loft(bark,cap+[[p+axis*16]])
scene.cord(0x875027,[p+axis*14,p+axis*20+Z,p+axis*24+Z*4],1.7,5)
scene.save()
