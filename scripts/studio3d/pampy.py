"""Pampy rides on Malia's left. Use the same helmet-width units as drivers.py."""
from math import cos, sin, tau
from pathlib import Path
import sys
import bpy

sys.path.insert(0, str(Path(__file__).parent))
import drivers as d
from drivers import bead, cord

d.reset('malia')
d.level = 1.01
d.TRIM.update({
    'amber': ('FF801B',.65,0), 'caramel': ('DF5309',.64,0),
    'biscuit': ('FFC16E',.70,0), 'honey': ('FFA02D',.68,0),
    'nose': ('251329',.31,0), 'mint': ('29EDB0',.39,0),
    'gum': ('5B1726',.81,0)
})
# The muzzle is made of two lobes with a soft underbite and an open smile.
bead('amber',(0,0,.03),(.446,.442,.422),18,12)
bead('honey',(.30,0,-.015),(.203,.32,.294),14,9)
bead('biscuit',(.453,0,-.233),(.241,.225,.124),14,7)
bead('gum',(.509,0,-.178),(.220,.243,.124),16,8)
bead('tongue',(.675,0,-.274),(.128,.128,.066),13,7,(1,0,-.46))
cord('gum',[(.699,0,-.222,.007),(.748,0,-.259,.005),(.758,0,-.271,.001)])
for side in [-1,1]:
    def mirrored(material, pos, size, n=10, k=6, normal=(1,0,0)):
        x,y,z = pos
        a,b,c = normal
        bead(material,(x,y*side,z),size,n,k,(a,b*side,c))
    mirrored('biscuit',(.514,.107,-.048),(.213,.163,.149),13,8)
    mirrored('cream',(.653,.159,-.173),(.028,.028,.041),7,4,(1,.3,-1))
    for j in range(3):
        mirrored('caramel',(.702-.012*j,.172+.025*j,-.038-.035*(j%2)),(.012,.012,.013),6,4)
    mirrored('caramel',(.368,.212,.157),(.047,.108,.073),11,6,(1,.48,.09))
    mirrored('nose',(.399,.222,.150),(.063,.086,.084),13,7,(1,.46,0))
    mirrored('iris',(.443,.247,.131),(.025,.069,.056),10,6,(1,.46,0))
    mirrored('eye',(.46,.238,.16),(.022,.055,.057),10,6,(1,.42,0))
    mirrored('white',(.482,.222,.184),(.013,.023,.024),7,5)
    mirrored('white',(.469,.263,.137),(.008,.010,.011),6,4)
    mirrored('biscuit',(.321,.212,.278),(.078,.039,.037),10,5,(-.27,1,-.38))
    # Layered floppy ears, cheek tufts and a swept fringe.
    mirrored('caramel',(-.08,.424,-.025),(.338,.149,.238),14,8,(-.29,.17,-1))
    mirrored('amber',(-.061,.509,.040),(.266,.070,.171),12,7,(-.37,.13,-1))
    for j in range(3):
        mirrored('caramel',(.018-.095*j,.493,-.168+.014*j),(.163,.07,.07),9,5,(-.45-.17*j,.04,-1))
        mirrored('honey',(.166-.072*j,.299,-.137-.037*j),(.169,.071,.081),9,5,(-.68,.22,-1))
        mirrored('honey',(.103-.071*j,.103,.38+.017*j),(.161,.075,.05),8,5,(-1,.11,.41))

bead('nose',(.712,0,.042),(.102,.156,.095),15,9)
bead('black',(.789,0,.069),(.039,.098,.047),10,6)
bead('glint',(.818,.022,.097),(.006,.039,.011),8,4)
for s in [-1,1]:
    bead('eye',(.789,s*.081,.05),(.022,.036,.027),9,5)
d.on_head = False
bead('amber',(.243,1.15,.297),(.575,.366,.331),15,9,(.47,0,1))
bead('biscuit',(.543,1.15,.402),(.302,.29,.238),12,7,(.25,0,1))
# Rolled bandana with a two-tone, folded point.
cord('mint',[(.41+.36*cos(a),1.15+.375*sin(a),.679-.096*cos(a),.073)
             for a in (i*tau/20 for i in range(20))],8,True)
for x,z,r in [(.766,.542,.213),(.79,.481,.141),(.82,.419,.072)]:
    bead('mint',(x,1.15,z),(.054,r,.09),11,5)
# A tiny enamel heart on the mint bandana. Two closed contours and a
# convex bevel avoid a sticker floating in front of the knot.
outline = [(0,.031),(.038,.069),(.075,.058),(.086,.025),(.073,-.012),
           (0,-.084),(-.073,-.012),(-.086,.025),(-.075,.058),(-.038,.069)]


def heart_rings(key, sections):
    d.rings(key, [[(x, 1.15+s*y, .505+s*z) for y,z in reversed(outline)]
                  for x,s in sections], len(outline))


heart_rings('yellow', [(.821,.95),(.857,1.08),(.873,.99)])
heart_rings('pink', [(.872,.78),(.880,.72)])
for s in [-1,1]:
    y = 1.15+.251*s
    cord('amber',[(.332,y,.32,.141),(.647,y,.365,.129),(.97,y,.322,.111),(1.31,y,.298,.117)],10)
    bead('honey',(1.37,y,.305),(.174,.152,.096),11,7)
    for i in [-1,0,1]:
        bead('honey',(1.476-.024*abs(i),y+i*.094,.274),(.088,.064,.079),9,5,(1,0,-.28))

d.finish('pampy')
pivot = bpy.data.objects['Head']
pivot.name = 'Pampy'
pivot.location.x = .42
pivot.location.y = 1.15
pivot.rotation_euler = (.066,-.035,.13)
bpy.ops.wm.save_as_mainfile(filepath=str(d.OUT / 'pampy.blend'))
