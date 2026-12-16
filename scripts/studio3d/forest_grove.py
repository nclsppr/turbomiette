"""Chênes et chouette de la clairière nord. World dimensions in mm."""
from contextlib import nullcontext
from math import cos, sin, tau
from pathlib import Path
from random import Random
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, ring, angles, axis_frame
from foliage import tuft, frond
from woodland import library, spectacles, storybook, twins
from woodland_reader import reader
from dormouse import nap

scene = Set('forest-grove')
rng = Random(9022)
rand, choose = rng.uniform, rng.choice
wood = [0x895033, 0x965837, 0x804731, 0xA2643B]
bark = [0xA56239, 0x6B3F31, 0xA9683D]
green = [
    [0x416D47, 0x598845, 0x599248, 0x85AF43, 0xAAC855],
    [0x49733F, 0x67913D, 0x749841, 0x94B744, 0xC2CE51],
    [0x386F4D, 0x4C7E4D, 0x56904D, 0x81A744, 0x9CC655]
]


def radial(a):
    return cos(a)*X+sin(a)*Y


def limb(color, path, radii, steps=6):
    # Buried ends and tapering cross-sections aligned with the limb.
    tangent = (path[-1]-path[0]).normalized()
    u,v,_ = axis_frame(tangent)
    scene.loft(color, [ring(p,u*r,v*r,steps) if r else [p]
                       for p,r in zip(path,radii)])


def cloud(center, size, colors, level, phase, far=False):
    # A fluted central cushion and two offset tufts per branch. Recess the
    # lower spray into the shade and expose the brighter, smaller tips.
    tuft(scene, colors[level], center, (size, size*.94, size*.88), phase, 6 if far else 10, full=not far)
    for k, turn in enumerate((0, 2.4)):
        ray = radial(phase + turn)
        pos = center + (ray*.67 + Z*(k*.58-.26))*size
        r = size*(.61 if k else .71)
        if far and ray.y > .1:
            continue  # Rear lobes of the distant row face away from the clearing.
        tuft(scene, colors[level+k], pos, (r, r*.96, r*.89), phase+turn+1, 5 if far else 8)
        if far and ray.y > -.78:
            continue
        d = radial(phase + turn + .32*sin(phase))
        root = pos + (d*.44 - Z*.52)*r
        frond(scene, root, d, r*.96, -.53 if k else -.91,
              (colors[level+1], colors[min(level+2,4)], colors[level+1]))
    # Oak leaves hang over the seams on the side facing the clearing.
    if center.y < (4030 if far else 4430):
        front = radial(-1.57 + .59*cos(phase))
        root = center + (front*.69 - Z*.24)*size
        frond(scene, root, front, size*.75, -.84, colors[1:4], spray=True)
        if center.y < 3760:
            side = Z.cross(front)
            bud = root - (Z*.4 + side*.39)*size
            tuft(scene, colors[level+1], bud, (size*.46, size*.44, size*.36), phase+.39, 6)


def canopy(p, height, palette, lean, timber, phase):
    colors = green[palette]
    # Keep the front silhouettes and both moving parts at full resolution.
    # Spend fewer triangles on forks and tufts behind the first row.
    far = p.y >= 4100
    for i in range(5):
        a = phase+tau*i/5
        d = radial(a)
        side = Z.cross(d)
        base = .36+.049*i
        foot = p+(Z+lean)*height*base
        bend = foot+(d*rand(.12,.19)+Z*.128)*height
        center = p+((Z+lean)*(.71+i*.046)+d*.229)*height
        limb(timber, [foot,bend,center], [height*r for r in (.052,.041,.018)], 4 if far else 6)
        fork = bend+(.061*d+.12*Z+side*.094)*height
        if not far:
            limb(timber,[bend,fork,center+side*.119*height],
                 [height*r for r in (.033,.026,.015)], 5)
        cloud(center, rand(.149,.198)*height, colors, i//2, a+1.14, far)
    crown = p+(Z+lean)*height
    cloud(crown,height*.225,colors,3,phase,far)
    tuft(scene, colors[4], crown + Z*height*.117,
         (height*.15, height*.158, height*.145), phase+.9, 6 if far else 8, full=True)


def trunk(p, h, color, lean, phase):
    """Buttressed roots, sinuous raised ribs of bark and a sawn-off branch."""
    n = Z+lean
    sections = [(0,.143),(.145,.097),(.285,.069),(.54,.057),(.81,.039)]
    far = p.y >= 4100
    scene.loft(color,[ring(p+n*t*h,X*r*h,Y*r*h,8 if far else 12) for t,r in sections],paint=[(0,4,1)])
    # Keep the random draws for distant roots and ribs so the rest of the
    # grove, including both animation pivots, keeps its authored layout.
    for i,a in enumerate(angles(6)):
        d = radial(a+phase)
        side = Z.cross(d)
        tip = p+(d*rand(.182,.247)+side*.069)*h
        root_color = choose(wood)
        if far:
            continue  # The bank covers the second row of roots.
        scene.loft(root_color,[
            [p+n*h*.268+d*h*.055],
            ring(p+n*h*.11+d*h*.108, side*h*.043,Z*h*.077,6),
            ring(p+n*h*.06+d*h*.168+side*h*.019, side*h*.03,Z*h*.032,6),
            [tip]
        ])
    for i,a in enumerate(angles(10)):
        d = radial(a+phase)
        radius = h*rand(.008,.015)
        start = p+(n*.115+d*.096)*h
        mid = p+(n*.277+d*.065)*h
        bend = p+(n*.344+radial(a+phase+.105)*.061)*h
        end = p+(n*rand(.37,.59)+radial(a+phase+.14)*.05)*h
        stripe = choose(bark)
        if not far:
            limb(stripe,[start,mid,bend,end],[radius*.47,radius,radius*.67,0],4)
    d = radial(rand(-2.95,-.2))
    if p.x not in (150,1770,3320,3760):
        return
    t = .272 if p.x == 150 else .275+.067*cos(phase)
    cut = p+(n*(t+.058)+d*.102)*h
    axis = d+Z*.56
    limb(color, [p+n*h*t,cut], [.047*h,.036*h], 8)
    for k,mat in enumerate((0xCE8F52,0xF5C47B,0xCF8954)):
        scene.lathe(mat,cut,[(h*(.036-.011*k),k*.0008*h),(0,k*.0008*h)],8,axis)


def sprig(p, direction, size):
    """Spray of folded fresh leaves at the tip of a branch."""
    for i in range(5):
        a = i*tau/5
        axis = (direction*.79+radial(a)+Z*rand(-.39,.51)).normalized()
        u = Z.cross(axis).normalized()
        v = axis.cross(u)
        r = size*rand(.72,1.26)
        scene.loft(choose(green[1][2:]),[
            [p], ring(p+axis*.53*r,u*r*.251,v*r*.086,5),
            [p+axis*r+Z*.13*r]
        ])


def owl(perch):
    """Little tawny owl, looking slightly down toward the cars."""
    russet, wing = 0xBC6236, 0x894637
    custard, cream = 0xF3BA68, 0xFFF0CA
    ink, orange = 0x311E2B, 0xFCA326
    for side in (-1,1):
        for i in (-1,0,1):
            toe = perch+X*(side*37+i*15)-Y*18+Z*4
            scene.bead(orange,toe,(9,24,14),6,4)
    scene.bead(russet,perch+Z*102,(101,79,102),12,7)
    scene.bead(custard,perch+Z*91-Y*39,(80,49,82),10,6)
    for z in range(2):
        for j in range(3-z):
            x = (j-1+z*.5)*37
            center = perch+Vector((x,-87+x*x*.004,101-34*z))
            scene.bead(0xD68D44,center,(10,6,13),6,3)
    head = perch+Z*196-Y*9
    tilt = Matrix.Rotation(.173,3,'X') @ Matrix.Rotation(-.09,3,'Y')

    def apply_tilt(start):
        # Keep the original resting pose for both the folded wings and head.
        for color,(vertices,_) in scene.parts.items():
            for i in range(start.get(color,0),len(vertices)):
                vertices[i] = head+tilt@(vertices[i]-head)

    start = {m:len(vertices) for m,(vertices,_) in scene.parts.items()}
    for side in (-1,1):
        d = X*side
        scene.bead(wing,perch+d*88+Z*105,(36,61,83),8,5,Z-Y*.4)
        for j in range(3):
            feather = perch+d*101-Y*(43-18*j)+Z*(92-18*j)
            scene.bead(0x9E5436,feather,(19,21,36),7,4,Z-Y*.41)
    apply_tilt(start)
    with scene.pivot('LiveOwl', head-tilt@(Z*42)):
        start = {m:len(vertices) for m,(vertices,_) in scene.parts.items()}
        scene.bead(russet,head,(121,96,98),14,8)
        for side in (-1,1):
            d = X*side
            scene.loft(wing,[
                ring(head+d*68+Z*47,X*42,Y*39,8),
                ring(head+d*81+Z*80,X*25,Y*29,8),
                [head+d*108+Z*120]
            ])
            eye = head+d*46-Y*69-Z*6
            scene.bead(cream,eye,(58,32,63),12,6)
            scene.bead(0xD8762E,eye-Y*19,(42,19,44),10,5)
            scene.bead(ink,eye-Y*26,(34,19,37),10,5)
            scene.bead(0xFFFBE4,eye-Y*43-X*10+Z*8,(10,6,10),7,3)
            scene.bead(cream,eye-Y*42+X*11-Z*12,(5,4,5),6,3)
        beak = head-Y*104-Z*29
        scene.loft(orange,[[beak-Z*29],ring(beak,X*18,Y*19,7),[beak+Z*16]])
        spectacles(scene,head)
        apply_tilt(start)


def acorns(p):
    for i in (-1,1):
        axis = (Z+X*i*.41).normalized()
        acorn = p-axis*99
        limb(wood[0],[p,acorn],[9,6])
        scene.lathe(0xD08738, acorn,[(0,-87),(28,-67),(43,-38),(44,0),(0,15)],10,axis)
        scene.lathe(0x704232, acorn,[(40,-13),(51,-11),(51,2),(39,19),(0,27)],10,axis)
        u,v,_ = axis_frame(axis)
        for t in angles(10):
            scene.bead(0x925332,acorn+(cos(t)*u+sin(t)*v)*47,(7,7,9),5,2,axis)


def perch_branch(origin, side, color):
    # Keep both the owl and the acorns below the broadest fork.
    direction = X*side
    bend = origin+direction*207-Y*123+Z*107
    perch = bend+direction*209-Y*51+Z*11
    tip = perch+direction*168-Y*22+Z*36
    limb(color,[origin,bend,perch,tip],[67,52,36,16],8)
    limb(color,[bend,bend+Z*63+Y*43,bend+Z*141-X*31],[24,18,0])
    sprig(bend+Z*111+Y*35-X*18,Z*.63,92)
    sprig(tip,direction,130)
    if side>0:
        owl(perch+Z*31)
        storybook(scene,perch+Z*31)
    else:
        acorns(perch)
        twins(scene,perch)
        nap(scene,perch)


# Leave two sightlines into the distant woods, between small groups of oaks.
# The lower boughs of the front row are high enough for the overhead camera.
trees = [
    (150,3630,1850,1,1), (1325,3660,1580,0,0),
    (2780,3640,1910,1,-1), (3760,3520,1320,0,0),
    (-590,4100,1470,2,0), (870,4470,2020,2,0),
    (1770,4310,1440,1,0), (2260,4700,1950,2,0),
    (3320,4440,1790,0,0), (4280,4170,1660,2,0)
]
for x,y,h,palette,animal in trees:
    p = Vector((x,y,-59))
    lean = radial(rand(0,tau))*.052
    timber = choose(wood)
    phase = rand(0,tau)
    trunk(p,h,timber,lean,phase)
    # Sway above the owl's perch, keeping the bird independent of the canopy.
    hinge = p+(Z+lean)*(.36*h)
    with scene.pivot('LiveBreezeA', hinge) if animal > 0 else nullcontext():
        canopy(p,h,palette,lean,timber,phase)
    if animal:
        perch_branch(p+(Z+lean)*387,animal,timber)
    elif y<4460:
        # A low fork, with a tuft of tiny lobes below the main canopy.
        base = p+(Z+lean)*(.31*h)
        ray = radial(phase*.47-2.95)
        elbow = base+(ray*.104+Z*.064)*h
        tip = elbow+(ray*.083+Z*.026)*h
        limb(timber,[base,elbow,tip],[h*.027,h*.019,h*.009],6)
        cloud(tip, .077*h, green[palette], 1, phase+.32, y>=4100)

reader(scene,library(scene))
assert min(p.y for vertices,_ in scene.batches() for p in vertices) > 2700
scene.save()
