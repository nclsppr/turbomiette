"""Blender 4.3.2 • Turbo Miette drivers. X forward, Z up.
Run from the root with blender -b --factory-startup --threads 2 --python scripts/studio3d/drivers.py
Coordinates are measured in helmet widths, with the origin on the seat.
"""
from collections import defaultdict
from math import sin, cos, pi, tau, sqrt
import os
import sys
from pathlib import Path
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from helmet_paint import lip

OUT = Path(os.environ.get('TM_STUDIO_BUILD', '/tmp/tm3d')) / 'drivers'
OUT.mkdir(exist_ok=True, parents=True)
# Use the same metallic and roughness values for both export paths.
TRIM = {
    'chrome': ('D4E5FB', .18, .8), 'copper': ('FC933E', .23, .62),
    'glass': ('0B2149', .14, .3), 'glint': ('94D8FF', .16, .26),
    'black': ('171629', .52, .03), 'leather': ('502018', .44, .03),
    'butter': ('FFE9B3', .38, 0), 'cream': ('FFF2D3', .44, 0),
    'brown': ('411611', .52, 0), 'sienna': ('8E3624', .49, 0),
    'skin': ('EE955D', .60, 0), 'blush': ('EB784C', .59, 0),
    'eye': ('220E1A', .34, 0), 'iris': ('874323', .29, 0),
    'mouth': ('530F21', .61, 0), 'tongue': ('F56370', .5, 0),
    'white': ('FFFCF1', .4, 0), 'silver': ('D7CCB3', .57, 0),
    'yellow': ('FFBF0B', .23, .14), 'pink': ('FF087D', .25, .14),
    'blue': ('00C8ED', .28, .12), 'orange': ('DB520E', .32, .12),
    'navy': ('112348', .46, .06), 'royal': ('102372', .36, .12),
    'azure': ('00CDF2', .2, .28), 'sapphire': ('174D85', .29, .11),
    'midnight': ('120D30', .48, .02), 'gold': ('FBB220', .23, .6),
    'honey': ('D17C15', .43, .12), 'corn': ('FFCC50', .40, .1),
    'berry': ('660B7C', .24, .26), 'fuchsia': ('F400B5', .22, .21),
    'plum': ('43062F', .42, .04), 'red': ('E91B09', .25, .17),
    'wine': ('700407', .43, .12), 'cherry': ('CE1010', .39, .03),
    'leaf': ('7CAB13', .36, .16), 'lime': ('CBEB00', .29, .09),
    'espresso': ('250F18', .50, .02), 'chestnut': ('55200E', .51, .01),
    'violet': ('7B3BE5', .32, .18), 'tangerine': ('FF872B', .33, .09),
    'wheat': ('FFBC57', .45, .05), 'blonde': ('FFD47F', .44, .03),
    'rose': ('EA995E', .25, .45), 'pinklip': ('D02D32', .51, .03)
}


# Helmet, suit, shoulder inlay, cuffs, hair, iris, complexion, height of the eyes.
CAST = {
    'lola':  ('yellow', 'blue', 'yellow', 'pink', 'brown', 'iris', 'EE955D', .83),
    'papi':  ('orange', 'orange', 'cream', 'leather', 'cream', 'iris', 'EE955D', .93),
    'baron': ('yellow', 'yellow', 'butter', 'gold', 'honey', 'sapphire', 'F3AB6F', .84),
    'bob':   ('azure', 'royal', 'navy', 'azure', 'midnight', 'iris', 'C46B37', .89),
    'gigi':  ('lime', 'lime', 'lime', 'navy', 'espresso', 'iris', 'AE522E', .87),
    'malia': ('violet', 'violet', 'violet', 'violet', 'wheat', 'sapphire', 'FFB57F', .84),
    'prune': ('berry', 'berry', 'fuchsia', 'fuchsia', 'plum', 'berry', 'EE966A', .88),
    'rita':  ('red', 'red', 'red', 'leaf', 'wine', 'leaf', 'EB8952', .87)
}


def linear(rgb):
    def channel(x):
        c = x / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(channel(value) for value in bytes.fromhex(rgb)) + (1.0,)


def reset(name):
    global driver, papi, batches, helmet_uv, level, on_head, shell, fabric, accent, trim, hair_tint, iris_tint
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    batches = defaultdict(lambda: ([], []))
    helmet_uv = {}
    driver = name
    papi = driver == 'papi'
    shell, fabric, accent, trim, hair_tint, iris_tint, skin, level = CAST[driver]
    TRIM['skin'] = skin, .60, 0
    on_head = True


def finish(filename):
    head = bpy.data.objects.new('Head', None)
    head.location.z = level - .27
    bpy.context.scene.collection.objects.link(head)
    triangles = 0
    materials = {}
    for (is_head, key), (verts, faces) in batches.items():
        name = ('Head ' if is_head else 'Seat ') + key
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        if mesh.validate():
            raise ValueError(f'Invalid geometry: {name}')
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        if is_head and key == shell and helmet_uv:
            layer = mesh.uv_layers.new(name='Canopy')
            for loop in mesh.loops:
                # Blender may initialise unrelated faces with the unit square.
                layer.data[loop.index].uv = helmet_uv.get(loop.vertex_index, (0, 0))
        triangles += len(mesh.loop_triangles)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        if is_head:
            obj.parent = head
            obj.location.z = .27
        if key not in materials:
            rgb, gloss, metal = TRIM[key]
            mat = bpy.data.materials.new(key)
            mat.diffuse_color, mat.roughness, mat.metallic = linear(rgb), gloss, metal
            materials[key] = mat
        mesh.materials.append(materials[key])
    bpy.context.view_layer.update()
    print(filename, 'triangles', triangles)
    for is_head in (True, False):
        verts = [obj.matrix_world @ v.co for obj in bpy.context.scene.objects
                 if obj.type == 'MESH' and (obj.parent == head) == is_head for v in obj.data.vertices]
        print('head' if is_head else 'body', [(round(min(axis), 4), round(max(axis), 4)) for axis in zip(*verts)])
    if triangles > 12000:
        raise ValueError(f'{filename} exceeds its triangle budget')
    if filename in CAST:
        add_coachwork(filename)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / (filename + '.blend')))


def add_coachwork(filename):
    import bonnet_art
    import coachwork
    import coupes
    import open_cars
    import utility_cars

    # These details share the Body draw batches and the existing car suspension.
    # The driver-only limit above remains independent of the 18k combined limit.
    coachwork.mount(filename)
    existing = set(bpy.context.scene.objects)
    if filename in ('lola', 'rita', 'gigi'):
        open_cars.build(filename)
    elif filename in ('bob', 'prune', 'baron'):
        coupes.build(filename)
    else:
        utility_cars.build(filename)
    bonnet_art.build(filename)
    bpy.context.view_layer.update()
    coachwork.check_wheels(filename, set(bpy.context.scene.objects) - existing)


def surface(key, points, faces, flip=False):
    verts, indices = batches[on_head, key]
    i = len(verts)
    verts.extend(points)
    indices.extend(tuple(i + j for j in (reversed(face) if flip else face)) for face in faces)


def grid(key, nx, ny, position, close=False, flip=False):
    n = nx if close else nx+1
    verts = [position(i / nx, j / ny) for j in range(ny+1) for i in range(n)]
    faces = []
    for j in range(ny):
        for i in range(nx):
            a, b = n*j+i, n*j+(i+1) % n
            faces.append((a, b, b+n, a+n))
    surface(key, verts, faces, flip)


def rings(key, sections, sides, cap=True):
    """Successive loops along an oriented path, wound CCW looking back."""
    points = [v for ring in sections for v in ring]
    faces = []
    for j in range(len(sections)-1):
        for i in range(sides):
            a = j*sides + i
            b = j*sides + (i+1) % sides
            faces.append((a, b, b+sides, a+sides))
    if cap:
        faces.extend([tuple(reversed(range(sides))), tuple(range(len(points)-sides, len(points)))])
    surface(key, points, faces)


def profile(key, rows, n=16):
    # z, center of the section, longitudinal radius, lateral radius
    rings(key, [[(x+a*cos(i*tau/n), b*sin(i*tau/n), z) for i in range(n)]
                for z, x, a, b in rows], n)


def bead(key, p, radii, n=9, k=5, normal=(1, 0, 0)):
    # Ellipsoid with a freely oriented local X axis.
    p = Vector(p)
    transform = Vector((1, 0, 0)).rotation_difference(Vector(normal))
    x, y, z = radii
    def vertex(i, j):
        a, t = i*tau/n, pi*j/k
        return p + transform @ Vector((x*cos(t), y*cos(a)*sin(t), z*sin(a)*sin(t)))
    loops = [[vertex(i, j) for i in range(n)] for j in range(k-1, 0, -1)]
    verts = [v for loop in loops for v in loop] + [vertex(0, k), vertex(0, 0)]
    faces = []
    for i in range(n):
        l = (i+1) % n
        faces.append((len(verts)-2, l, i))
        for j in range(k-2):
            a, b = j*n+i, j*n+l
            faces.append((a,b,b+n,a+n))
        faces.append((i+(k-2)*n, l+(k-2)*n, len(verts)-1))
    surface(key, verts, faces)


def cord(key, rows, n=6, closed=False):
    # Keep a continuous cross section across curved seams and swept locks.
    points = [Vector(row[:3]) for row in rows]
    if closed:
        before = [points[-1]] + points[:-1]
        after = points[1:] + [points[0]]
    else:
        before, after = [points[0]] + points[:-1], points[1:] + [points[-1]]
    loops = []
    last = None
    for p, a, b, row in zip(points, before, after, rows):
        axis = (b-a).normalized()
        if last is None:
            up = Vector((0,0,1)) if abs(axis.z)<.87 else Vector((1,0,0))
            right = axis.cross(up).normalized()
        else:
            right = last.rotation_difference(axis) @ right
        up = axis.cross(right).normalized()
        last = axis
        loops.append([p+row[3]*(right*cos(i*tau/n)+up*sin(i*tau/n)) for i in range(n)])
    if closed:
        loops.append(loops[0])
    rings(key, loops, n, cap=not closed)


def rail(key, length, path, n=6, closed=False):
    cord(key, [path(i/length) for i in range(length if closed else length+1)], n, closed)


def dome(a, t, lift=0):
    return Vector((-.048 + (.499+lift)*cos(a)*sin(t),
                   (.500+lift)*sin(a)*sin(t), .052 + (.476+lift)*cos(t)))


def cap():
    # Mirror the enamel around the fore/aft plane. Start above the
    # brow and follow each cheek down to the gasket. No seam at the back.
    sides, rows = 32, 11
    start = len(batches[on_head, shell][0])
    grid(shell, sides, rows, lambda u,v: dome(u*tau, lip(u*tau)*(1-v)+v*.008), True)
    for j in range(rows+1):
        for i in range(sides):
            u = 2*min(i, sides-i)/sides
            helmet_uv[start+j*sides+i] = (1.05+.90*u, 1-j/rows)
    surface(shell, [dome(i*tau/sides,.008) for i in range(sides)], [tuple(range(sides))])
    rail('leather' if papi else 'black', 40, lambda u: (*dome(tau*u, lip(tau*u), -.005), .026), 7, True)
    # Longitudinal piping and racing stripes on the curved helmet.
    def top(y,t,r):
        radius = sqrt(1-(y/.50)**2)
        return (-.048 + (.499+r)*radius*sin(t), y, .052 + (.476+r)*radius*cos(t))
    if papi:
        for sign in (-1,1):
            rail('copper', 28, lambda t: (*top(sign*.176,1.255-3.34*t,.002), .008), 5)
    elif driver == 'malia':
        grid('tangerine',5,21,lambda u,v:top(.253*(u-.5),1.277-3.36*v,.008))
    elif driver == 'lola':
        for lo,hi,c in [(-.139,-.086,'pink'),(-.086,.034,'blue'),(.034,.080,'pink')]:
            grid(c,3,18,lambda u,v:top(lo+(hi-lo)*u,1.255-3.34*v,.008))
        for sign in (-1,1):
            # A raised star in a cream stripe, visible even from overhead.
            def patch(w,h,r):
                return dome(sign*(1.73+w), .844+h, r)
            grid('cream', 9, 8, lambda u,v:patch((u-.5)*1.36,(v-.5)*.86,.008), flip=(sign==1))
            verts = [patch(0,0,.024)]
            for j in range(10):
                a, r = tau*j/10, .369 if j%2==0 else .169
                verts.append(patch(sin(a)*r*1.34,-cos(a)*r,.025))
            surface('pink',verts,[(0,i+1,1+(i+1)%10) for i in range(10)],flip=sign==1)
    if driver not in ('papi', 'lola'):
        details()
        return
    for sign in (-1,1):
        # Earpiece with a metal pin and a dark gasket.
        r = .120 if papi else .068
        bead('leather' if papi else 'black',(-.002,sign*.479,-.080),(.052,r,r),12,6,(0,sign,0))
        bead('copper' if papi else 'chrome',(.004,sign*.517,-.077),(.031,r*.76,r*.76),12,5,(0,sign,0))
        bead('orange' if papi else 'navy',(.004,sign*.535,-.077),(.021,r*.48,r*.48),9,4,(0,sign,0))


def details():
    """Each lid keeps a distinctive silhouette at race-camera distance."""
    for s in (-1,1):
        radius, gasket, button = {
            'baron':(.060,'gold','butter'), 'bob':(.050,'black','chrome'),
            'gigi':(.055,'navy','chrome'), 'malia':(.081,'violet','plum'),
            'prune':(.124,'fuchsia','chrome'), 'rita':(.095,'chrome','leaf')
        }[driver]
        bead(gasket,(.023,s*.47,-.073),(.055,radius,radius),11,5,(0,s,0))
        bead(button,(.023,s*.515,-.073),(.025,radius*.65,radius*.65),10,4,(0,s,0))
        if driver in ('baron','prune','bob','rita'):
            for t in (1.25,1.87):
                bead('gold' if driver=='baron' else 'chrome',dome(s*1.22,t,.006),(.022,)*3,7,4)
        if driver=='prune':
            bead('plum',(.023,s*.532,-.073),(.016,.054,.054),9,4,(0,s,0))
    if driver in ('baron','prune','rita','malia'):
        rim = {'baron':'gold','prune':'fuchsia','malia':'violet','rita':'red'}[driver]
        rail(rim,40,lambda t:(*dome(t*tau,lip(t*tau)-.025,.016),.021),5,True)
    if driver=='baron':
        # Flared crown with six scallops and individual ball finials.
        def turret(t,v):
            angle=tau*t
            r=.141+.069*v
            return (.044+r*cos(angle),r*sin(angle),.477+(.082+.099*((1+cos(6*angle))/2)**2)*v)
        grid('gold',36,2,turret,True)
        grid('honey',36,1,lambda t,v:Vector(turret(t,v))-.012*Vector((cos(t*tau),sin(t*tau),0)),True,True)
        rail('corn',36,lambda t:(*turret(t,1),.012),5,True)
        rail('gold',20,lambda t:(*turret(t,.18),.021),6,True)
        for i in range(6):
            bead('gold',turret(i/6,1),(.032,)*3,8,4)
    elif driver=='prune':
        # Two-toned swept crest, with individual tapered quills.
        for j in range(11):
            a=1.08-.247*j
            root=dome(0,a,-.024)
            lean=Vector((.29*sin(a)-.27,.19+.072*cos(a),.31*cos(a)+.045))
            def spike(t):
                p=root+t*lean+Vector((.084*sin(pi*t),-.055*sin(pi*t),.091*sin(pi*t)))
                return *p,.106*(1-.98*t*t)
            rail('fuchsia' if j%2==0 else 'berry',6,spike,7)
            for s in (-1,1):
                def tuft(t):
                    x,y,z,r=spike(t)
                    return x-.031,y+s*(r*.69+.035),z-.013,.64*r
                rail('berry' if j%2==0 else 'fuchsia',5,tuft,5)
    elif driver=='rita':
        bead('leaf',(-.045,0,.517),(.142,.134,.043),13,5)
        cord('leaf',[(-.045,0,.526,.070),(-.057,0,.578,.045),(-.087,.008,.645,.035),
                     (-.141,.012,.681,.030),(-.192,.021,.689,.022),(-.208,.024,.669,.014)],9)
        for i in range(5):
            a=tau*i/5
            rail('leaf',4,lambda t:(*dome(a,.19+.222*t,.009),.043*(1.06-t)),6)


def goggles():
    def strap(t):
        rise = .30*sin(pi*t)**2 if papi else .37*sin(pi*t)**.54
        return *dome(tau*t,.981+rise,.010), .028
    rail({'papi':'leather','lola':'pink'}.get(driver,'black'), 30, strap,6,True)
    rim = 'copper' if papi else 'chrome'
    for sign in (-1,1):
        # Superelliptic goggles, swept around the brow.
        a = sign*.399
        pos = dome(a,.911,.044)
        normal = Vector((cos(a)*.783,sin(a)*.783,.622)).normalized()
        across = Vector((-sin(a),cos(a),0))
        up = normal.cross(across)
        def frame(t,r,d):
            def arc(j):
                return (1 if j>=0 else -1)*abs(j)**(.93 if papi else .77)
            h, v = arc(cos(t)), arc(sin(t))
            w,height,rake = {'bob':(.171,.110,.008),'gigi':(.127,.128,.002)}.get(driver,(.153,.099,.021))
            return pos+across*r*h*w+up*r*(v*height-sign*h*rake)+normal*d
        n=14
        for mat, shape in [
            ('leather' if papi else 'black',[(1.00,-.092),(1.112,-.018),(1.065,.017)]),
            (rim,[(1.065,.017),(1.065,.048),(.976,.056),(.842,.053),(.830,.038)]),
            ('sapphire' if driver == 'bob' else 'glass',[(.850,.038),(.64,.056),(.38,.063),(.06,.069)])]:
            rings(mat,[[frame(tau*i/n,r,d) for i in range(n)] for r,d in shape],n,mat in ('glass','sapphire'))
        rail('glint',4, lambda t: (*frame(1.43+t*.84,.65,.059), .006), 4)
    cord(rim,[(.372,-.048,.395,.018),(.382,0,.393,.019),(.372,.048,.395,.018)], 7)


def portrait():
    # A continuous profile down to the chin. Sample it again for inlaid details.
    rows = [
        (-.40,.200,.028,.052),(-.380,.173,.127,.114),(-.342,.15,.197,.173),
        (-.294,.126,.250,.232),(-.241,.106,.294,.278),(-.173,.078,.332,.320),
        (-.095,.049,.364,.363),(-.020,.024,.378,.362),(.062,.009,.407,.371),
        (.134,-.012,.447,.383),(.236,-.014,.370,.336),(.329,0,.225,.173)
    ]
    if papi:
        rows[:4] = [(-.405,.224,.066,.094),(-.389,.196,.165,.141),(-.354,.175,.202,.193),
                    (-.294,.118,.27,.249)]
    elif driver == 'baron':
        rows[:6] = [(-.45,.142,.135,.145),(-.417,.123,.241,.237),(-.373,.101,.337,.289),
                    (-.302,.083,.364,.330),(-.234,.065,.368,.364),(-.168,.059,.358,.369)]
    elif driver == 'malia':
        rows[:6] = [(-.38,.165,.097,.100),(-.361,.138,.178,.169),(-.318,.116,.242,.226),
                    (-.277,.112,.279,.277),(-.224,.093,.316,.311),(-.155,.074,.343,.337)]
    elif driver in ('prune','rita','bob'):
        extra = .037 if driver == 'prune' else 0
        rows[:4] = [(-.430-extra,.224,.070,.075),(-.402-extra,.171,.171,.117),
                    (-.346-extra,.154,.222,.170),(-.294,.126,.255,.226)]
    profile('skin',rows,28)

    def skin(y,z):
        for (z0,x0,a0,b0),(z1,x1,a1,b1) in zip(rows,rows[1:]):
            if z1 >= z:
                m=(z-z0)/(z1-z0)
                x,a,b = (lo+m*(hi-lo) for lo,hi in [(x0,x1),(a0,a1),(b0,b1)])
                return x+a*sqrt(max(.02,1-(y/b)**2))
        return 0
    # Smile boundaries curve up over the cheeks. Closed lips are drawn as
    # a tapering crease, open mouths have separate enamel and tongue surfaces.
    w,high,h,curve,tilt = {
        'papi': (.171,-.236,.058,.041,0),
        'lola': (.226,-.202,.113,.052,0),
        'prune':(.226,-.192,.181,.020,.013),
        'malia':(.163,-.184,.126,.024,.003),
        'gigi': (.153,-.221,.013,.043,-.016),
        'rita': (.167,-.221,.017,.041,.019),
        'baron':(.165,-.271,.013,-.009,-.007),
        'bob':  (.211,-.214,.014,.050,.020)
    }[driver]
    def smile(t,v,lift=.008):
        y = w*t
        z = high + curve*t*t + tilt*t - h*v*(1-t*t)
        return (skin(y,z)+lift,y,z)
    grid('mouth',14,3,lambda u,v:smile(1.996*(u-.5),v),flip=True)
    if h>.03:
        teeth = .49 if driver in ('papi','lola') else .24
        grid('white',12,2,lambda u,v:smile((u-.5)*1.676,.095+teeth*v,.014),flip=True)
        if not papi:
            grid('tongue',10,1,lambda u,v:smile((u-.5)*1.140,.740+.163*v+(u-.5)**2*.14,.015),flip=True)
    elif driver in ('rita','gigi'):
        for lip_z in (0,1.6):
            rail('pinklip',12,lambda t:(*smile((t-.5)*1.72,lip_z,.008),
                                        .014*(1-.96*(2*t-1)**2)),6)
    else:
        for s in (-1,1):
            x,y,z=smile(s*.982,0)
            bead('brown',(x,y,z),(.006,.010,.015),6,3)

    for sign in (-1,1):
        cy = (.169 if driver=='malia' else .153)*sign
        eye_y,eye_z,r = {
            'papi':(.088,.063,.052), 'lola':(.106,.087,.067),
            'bob':(.107,.050,.051), 'prune':(.112,.073,.065),
            'gigi':(.107,.068,.064), 'malia':(.104,.094,.079),
            'rita':(.107,.056,.055), 'baron':(.103,.051,.049)
        }[driver]
        axis = Vector((.935,sign*.354,0))
        c = Vector((skin(cy,-.016)-.018,cy,-.010))
        bead('white', c,(.047,eye_y,eye_z),14,7,axis)
        iris = c + Vector((.033,.001*sign,-.005))
        bead('eye', iris,(.012,r*.90,r),12,4,axis)
        bead(iris_tint, iris+axis*.008,(.010,r*.789,r*.881),12,4,axis)
        bead('eye', iris+axis*.015,(.007,r*.496,r*.59),10,4,axis)
        bead('white', iris+axis*.021+Vector((0,.012,.021)),(.010,.013,.013),6,4)
        if not papi:
            bead('white', iris+axis*.021+Vector((0,-.013,-.012)),(.005,.007,.007),6,3)
        def lid(t):
            y = cy+sign*eye_y*(2*t-1)
            z = eye_z*sqrt(max(0,1-(2*t-1)**2))-.027+t*.039
            return skin(y,z)+.007,y,z,.005+.008*t
        rail('brown' if papi else 'eye',10,lid,5)
        if driver in ('lola','prune','gigi','rita','malia'):
            for j in range(3 if driver!='malia' else 1):
                x,y,z,_=lid(.92-.073*j)
                cord('eye',[(x,y,z,.009),(x-.008,y+sign*.026,z+.012,.007),
                            (x-.012,y+sign*.045,z+.030+j*.006,.001)],4)
        def brow(t):
            y=sign*(.056+.237*t)
            start,arc,slope,thickness = {
                'lola':(.087,.046,.016,.020),'papi':(.047,.073,.016,.035),
                'bob':(.081+.017*sign,.025,.005,.033),'baron':(.048,.083,.012,.035),
                'gigi':(.066,.035,.044,.024),'malia':(.089,.043,.007,.017),
                'rita':(.032,.050,.074,.019),'prune':(.068+.024*sign,.059,.044,.020)
            }[driver]
            z=start+arc*sin(pi*t)+t*slope
            return skin(y,z)+.018,y,z,thickness*(1-.83*t*t)
        rail(hair_tint,9,brow,6)
        if papi:
            for j in range(2):
                rail('silver',6,lambda t: (brow(t)[0],brow(t)[1],brow(t)[2]+.025-j*.046,.010*(1.1-t)),4)
        elif driver in ('lola','malia'):
            for dy,dz in [(.076,-.12),(.04,-.141),(.103,-.147)]:
                y=cy+dy*sign
                bead('sienna',(skin(y,dz)-.002,y,dz),(.007,.009,.009),6,3)

    if papi:
        profile('skin',[(-.194,.509,.024,.023),(-.174,.505,.085,.064),(-.114,.473,.123,.082),
                        (-.063,.45,.105,.068),(.028,.413,.055,.052),(.066,.387,.019,.016)],14)
        for s in (-1,1):
            bead('skin',(.465,s*.062,-.131),(.061,.047,.044),8,5)
            bead('sienna',(.516,s*.076,-.152),(.012,.017,.007),7,3)
            # Moustache sweeps out in front of the side glass. Curled ends
            # taper to fine points and turn back in towards the ears.
            points = [(.433,.00,-.149,.045),(.454,.075,-.139,.058),(.457,.147,-.129,.065),
                      (.446,.226,-.137,.067),(.424,.301,-.161,.062),(.404,.399,-.185,.052),
                      (.388,.487,-.188,.044),(.379,.571,-.172,.035),(.378,.636,-.137,.024),
                      (.377,.667,-.086,.017),(.368,.671,-.040,.009),(.356,.652,.000,.002)]
            cord('cream',[(x,y*s,z,r) for x,y,z,r in points],9)
            cord('white',[(x+r*.88,y*s,z+.37*r,r*.16) for x,y,z,r in points],5)
            cord('silver',[(x+r*.72,y*s,z-.59*r,r*.14) for x,y,z,r in points],4)
            # Bridge wrinkles and the crease from the nose to the cheek.
            cord('blush',[(.413,s*.082,-.108,.008),(.389,s*.175,-.087,.012),
                          (.331,s*.244,-.073,.010),(.288,s*.289,-.102,.003)],5)
    elif driver == 'baron':
        baron()
    else:
        bead('skin',(.403,0,-.082),(.042,.044,.080),9,5)
        bead('blush' if driver in ('lola','malia','prune') else 'skin',(.445,0,-.112),(.041,.062,.041),10,6)
        for s in (-1,1):
            bead('skin',(.423,s*.045,-.125),(.035,.031,.023),7,4)
            bead('sienna',(.453,s*.038,-.135),(.011,.013,.006),7,3)
    hair()


def hair():
    if driver not in ('lola','papi'):
        coiffure()
        return
    main, tone = ('cream','silver') if papi else ('brown','sienna')
    bead(main,(-.082,0,-.151),(.336,.402,.195),14,6)
    for s in (-1,1):
        # Tapered swept locks under the helmet rim.
        for i in range(8):
            a = .84+i*.300
            x, y = .427*cos(a)-.01, .376*sin(a)*s
            tail = [(.91*x,.91*y,-.013,.051),(x,y,-.133,.075),
                    (x-.041,y-.008*s,-.218,.072),(x-.096,y+.015*s,-.275+sin(i)*.04,.054),
                    (x-.181,y+.041*s,-.265+sin(i)*.033,.026),(x-.226,y+.054*s,-.218+sin(i)*.023,.003)]
            if papi:
                tail = [(x-.017,y*.96,z+.045,r*.85) for x,y,z,r in tail[:4]]
                tail += [(x-.147,y+.015*s,-.253+sin(i)*.035,.021),(x-.184,y+.039*s,-.255+sin(i)*.032,.002)]
            cord(main,tail,6)
        strand=[(.259,.249,.077,.046),(.252,.301,.052,.045),(.240,.344,.006,.040),
                (.252,.362,-.036,.025),(.274,.368,-.056,.004)]
        cord(main,[(x,s*y,z,r) for x,y,z,r in strand],6)
    if not papi:
        for i in range(4):
            path=[(.411,-.145,.199,.043),(.439,-.075,.163,.041),(.454,.008,.150,.028),
                  (.448,.067,.135,.021),(.407,.111,.099,.003)]
            cord(main,[(x-.029*i,y+.047*i,z+.009*i,r) for x,y,z,r in path],6)
        cord(tone,[(.445,-.138,.192,.008),(.473,-.055,.173,.007),
                   (.471,.008,.153,.006),(.443,.085,.121,.001)],5)


def suit():
    global on_head
    on_head = False
    # Side elevation of the breastplate.
    z = level-.49
    profile(fabric,[(-.05,-.012,.176,.243),(.06,-.015,.207,.312),(z-.071,.014,.242,.356),
                    (z,.006,.221,.380),(z+.072,-.021,.185,.326),(z+.115,-.009,.143,.181)])
    profile('skin',[(z+.038,0,.156,.162),(z+.197,.015,.130,.147)])
    profile(accent,[(z+.032,0,.17,.176),(z+.081,0,.182,.194),
                    (z+.137,-.032,.228 if papi else .19,.241 if papi else .195)])
    profile(trim,[(z+.014,0,.180,.185),(z+.091,.006,.205,.208)])
    cord(trim,[(.18,0,.014,.034),(.249,0,z-.071,.049),(.225,0,z,.040),(.203,0,z+.061,.029)],7)
    for s in (-1,1):
        bead(fabric,(-.007,.365*s,z-.029),(.165,.157,.15),10,5)
        bead({'papi':accent,'prune':'chrome','gigi':fabric}.get(driver,trim),(-.007,.368*s,z+.026),(.168,.15,.112),10,5)
        cord(fabric,[(.002,.363*s,z,.119),(.109,.455*s,z-.091,.133),(.226,.491*s,z-.139,.124),
                     (.304,.479*s,z-.168,.106),(.406,.451*s,z-.166,.102),(.504,.409*s,z-.121,.096),
                     (.566,.387*s,z-.094,.081)],9)
        cord(accent,[(.507,.409*s,z-.121,.102),(.623,.364*s,z-.069,.095),(.701,.32*s,z-.013,.096)],9)
        cord(trim,[(.679,.33*s,z-.019,.103),(.780 if papi else .746,.320*s,z+.003,.103)],9)
        rail(accent,5,lambda t:(-.004+.309*t,s*(.504+.095*sin(t*2.35)),z-.155*t,.014),5)

    if driver in ('rita','bob','gigi','prune'):
        collar(z)
    if driver in ('gigi','rita','malia'):
        for (is_head,key), (vertices,_) in batches.items():
            if not is_head:
                vertices[:] = [(x,y*.909,z) for x,y,z in vertices]

    wheel_x=.88 if papi else .83
    def wheel(t):
        return wheel_x-.120*cos(t), .30*sin(t), z+.275*cos(t)
    rail('black',28,lambda t:(*wheel(t*tau),.035),7,True)
    for t in (pi/2,pi,3*pi/2):
        x,y,h=wheel(t)
        cord('chrome',[(wheel_x,0,z,.035),(x,y,h,.025)],7)
    bead('black',(wheel_x,0,z),(.054,.092,.093),10,6)
    cord('navy',[(wheel_x,0,z,.053),(wheel_x+.134,0,z-.229,.063)],8)
    for s in (-1,1):
        # Seated hands wrap around the rim, thumbs against its inner surface.
        glove = {'papi':'butter','lola':'yellow'}.get(driver,'skin')
        x,y,h=wheel(s*1.35)
        bead(glove,(x-.036,y,h-.018),(.097,.096,.101),10,6)
        for j in range(3):
            bead(glove,(x+.010-.021*j,y-.015*s,h-.034+.047*j),(.062,.079,.032),8,4)
        bead(glove,(x-.048,y-.062*s,h+.029),(.060,.049,.077),8,5,(.63,-s*.58,.40))


def baron():
    bead('skin',(.477,0,-.116),(.103,.118,.074),13,6)
    bead('skin',(.421,0,-.039),(.047,.050,.106),9,5)
    for s in (-1,1):
        bead('sienna',(.528,s*.056,-.158),(.016,.017,.007),7,3)
        curl=[(.486,.00,-.176,.031),(.493,.075,-.170,.053),(.479,.153,-.192,.048),
              (.450,.242,-.229,.043),(.434,.319,-.232,.034),(.429,.381,-.207,.027),
              (.433,.406,-.160,.019),(.445,.401,-.110,.015),(.451,.362,-.085,.010),
              (.457,.323,-.104,.002)]
        cord('honey',[(x,s*y,z,r) for x,y,z,r in curl],8)
        cord('corn',[(x+r*.82,s*y,z+r*.29,r*.23) for x,y,z,r in curl],5)


def collar(z):
    # The collar fans out away from the chin. Strip the two front edges
    # in the same colour as the cuff for visibility through the windscreen.
    def fold(t,v):
        a=.37+(tau-.74)*t
        r=.161+.132*v
        return r*cos(a),r*sin(a),z+.025+.182*v
    grid(fabric,20,2,fold)
    rail(trim,20,lambda t:(*fold(t,1),.012),5)
    for n in (0,1):
        rail(trim,3,lambda t:(*fold(n,t),.013),5)


def coiffure():
    bead(hair_tint,(-.082,0,-.136),(.350,.391,.181),14,6)
    for s in (-1,1):
        cord(hair_tint,[(.259,.251*s,.069,.056),(.221,.309*s,.015,.066),
                        (.196,.323*s,-.094,.055),(.216,.337*s,-.165,.007)],6)
    if driver=='baron':
        for s in (-1,1):
            for i in range(3):
                x,y=-.119-i*.10,s*(.372-i*.043)
                cord('honey',[(x,y,-.149,.041),(x-.044,y,-.221,.067),
                              (x-.101,y,-.240,.055),(x-.184,y,-.217,.041),(x-.219,y,-.165,.006)],7)
    elif driver=='bob':
        for j in range(7):
            x=.396-j*.024
            y=.173-j*.073
            h=.255-j*.028
            cord('midnight',[(x-.065,y,h-.024,.053),(x+.012,y-.055,h,.091),
                             (x+.050,y-.151,h-.046,.080),(x+.046,y-.241,h-.062,.061),
                             (x+.023,y-.310,h-.047,.031),(x-.014,y-.368,h-.002,.002)],8)
            cord('royal',[(x+.094,y-.079,h+.017,.003),(x+.127,y-.159,h-.027,.013),
                          (x+.096,y-.243,h-.040,.009),(x+.057,y-.305,h-.033,.002)],5)
        for i in range(5):
            for s in (-1,1):
                a=1.36+i*.39
                x=.38*cos(a)-.04
                y=.365*sin(a)*s
                cord('midnight',[(x,y,-.127,.074),(x-.032,y,-.201,.083),
                                 (x-.109,y,-.264,.044),(x-.173,y,-.282,.003)],6)
    elif driver=='malia':
        malia()
    elif driver=='rita':
        rita()
    elif driver=='gigi':
        gigi()


def malia():
    # Blonde bob and a translucent-looking double rim with open centres so
    # the irises survive alpha sorting in the browser as well as on Apple.
    for s in (-1,1):
        for j in range(7):
            a=.777+j*.36
            x,y=.423*cos(a)-.011,s*.392*sin(a)
            strand=[(x*.91,y*.96,.061,.067),(x,y,-.079,.077),
                    (x+.014,y*1.03,-.198,.078),(x+.043,y,-.292,.063),
                    (x+.092,y*.93,-.338,.042),(x+.123,y*.85,-.346,.006)]
            cord('blonde' if j%3==0 else 'wheat',strand,7)
        for j in range(3):
            y0=.063*j
            cord('wheat' if j%2==0 else 'blonde',
                 [(.375,-.024*s,.218,.048),(.418,s*(.064+y0),.153+.003*j,.043),
                  (.416-.028*j,s*(.149+y0),.132,.043),(.358-.04*j,s*(.243+y0),.089,.028),
                  (.343-.052*j,s*(.286+y0),.032,.003)],6)
        def glasses(t):
            a=t*tau
            # Rounded, wide rose-gold frames.
            y=.189+.165*cos(a)
            return .499-.215*y, s*y, -.012+.150*sin(a),.014
        rail('rose',22,glasses,6,True)
        bead('rose',(.427,.355*s,.031),(.027,.026,.032),8,4)
        cord('rose',[(.418,.356*s,.032,.018),(.325,.385*s,.047,.015),
                     (.214,.397*s,.026,.014),(.14,.377*s,.010,.011)],6)
    cord('rose',[(.492,-.031,.020,.013),(.506,0,.030,.015),(.492,.031,.020,.013)],7)


def rita():
    # Low ponytail, wisps and asymmetric curled fringe.
    bead('wine',(-.47,.036,-.268),(.215,.279,.205),13,7)
    bead('leaf',(-.365,.037,-.174),(.136,.259,.095),10,4)
    for j in range(8):
        a=tau*j/8
        cord('cherry' if j%3!=0 else 'wine',
             [(-.403+.105*cos(a),.035+.113*sin(a),-.148,.058),
              (-.502+.157*cos(a),.035+.176*sin(a),-.235,.083),
              (-.538+.159*cos(a),.047+.196*sin(a),-.346,.077),
              (-.573+.111*cos(a),.083+.132*sin(a),-.417,.052),
              (-.625+.072*cos(a),.094+.085*sin(a),-.440,.007)],7)
    for j in range(4):
        h=.036*j
        cord('cherry' if j%2==0 else 'wine',
             [(.382,.176-h,.180,.041),(.424,.055-h,.182-.007*j,.055),
              (.436,-.068-h,.145-.006*j,.059),(.402,-.185-h,.121-.008*j,.048),
              (.372,-.258-h,.092-.009*j,.039),(.331,-.288-h,.044-.009*j,.005)],7)
    for j in range(2):
        curl=[(.284,-.269,.090,.042),(.338,-.321,.015,.057),(.321,-.373,-.052,.049),
              (.301,-.402,-.121,.039),(.315,-.389,-.186,.027),(.342,-.355,-.207,.018),
              (.358,-.335,-.240,.013),(.363,-.351,-.270,.002)]
        cord('cherry' if j==0 else 'wine',[(x-.062*j,y-.05*j,z+.026*j,r) for x,y,z,r in curl],7)


def gigi():
    # Spiral ringlets line both the brow and nape.
    for j in range(7):
        a=-.86+j*.288
        c=dome(a,1.235+.040*cos(1.6*a),-.009)
        bead('espresso',c,(.074,.083,.090),7,4)
        def ring(t):
            angle=tau*t*1.28+.84*j
            span=.048+.015*cos(j)
            return c.x+.040*cos(a)+.045*t, c.y+span*cos(angle), c.z+span*sin(angle)-.116*t, .025-.016*t
        rail('chestnut' if j%3==1 else 'espresso',8,ring,4)
    for s in (-1,1):
        for j in range(5):
            a=1.42+.375*j
            x,y=.429*cos(a)-.041,.404*sin(a)*s
            bead('espresso',(x,y,-.208+.026*cos(j)),(.105,.100,.101),7,4)
            rail('chestnut' if j%2==0 else 'espresso',8,
                 lambda t:(x-.020+.060*cos(7*t),y+s*(.051+.047*sin(7*t)),-.184-.122*t,.030-.017*t),4)
        bead('gold',(.145,.345*s,-.165),(.032,.026,.032),8,4)
        bead('gold',(.154,.359*s,-.208),(.028,.026,.032),8,4)


if __name__ == '__main__':
    for name in CAST:
        reset(name)
        cap()
        if name in ('lola','papi','gigi','bob'):
            goggles()
        portrait()
        suit()
        finish(name)
