"""Model the Christmas garden fir in metres, with its trunk on Blender's XY plane.

blender --background --factory-startup --threads 2 --python-exit-code 1 \
    --python scripts/studio3d/fir.py
"""
import os
import sys
from math import cos, sin, tau, pi, hypot
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fir_sweets import decorate
from fir_village import lodge, animal, owlet

OUT = Path(os.environ.get("TM_STUDIO_BUILD", "/tmp/tm3d")) / "fir"
UP = Vector((0, 0, 1))
rand = Random(231225)
bpy.ops.wm.read_factory_settings(use_empty=True)


def paint(name, rgb, rough=.62, metal=0.0):
    def linear(channel):
        c = channel / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    m = bpy.data.materials.new(name)
    m.diffuse_color = [linear((rgb >> i) & 255) for i in (16, 8, 0)] + [1]
    m.roughness, m.metallic = rough, metal
    # Keep the editable Blender file ready to relight in Cycles as well.
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = m.diffuse_color
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    if name.startswith("Glow"):
        shader.inputs["Emission Color"].default_value = m.diffuse_color
        shader.inputs["Emission Strength"].default_value = 1.5 if name == "GlowHoney" else 3.2
    return m


bark = paint("Chestnut", 0x7E4225)
wood = paint("Heartwood", 0x572C20)
cedar = paint("Cedar", 0xA8512A)
amber = paint("Cambium", 0xD27B40)
tips = paint("Fresh tips", 0x55A974)
pine = paint("Pine", 0x105D45)
sage = paint("New growth", 0x308251)
moss = paint("Sunlit tips", 0x77A94F)
snow = paint("Powder", 0xF5FAFF, .86)
frost = paint("Packed snow", 0xCDDEF9, .86)
ruby = paint("Cranberry", 0xDC1236, .2, .38)
red = paint("Velvet", 0xBD0929, .4)
scarlet = paint("Scarlet", 0xFF2B31, .4)
gold = paint("Gilt", 0xFFAA22, .26, .55)
antique = paint("Bronze", 0xA25617, .35, .50)
teal = paint("Peacock", 0x10BCBF, .19, .45)
bulb = paint("GlowHoney", 0xFFCE55, .25)
white = paint("GlowCandle", 0xFFF9BD, .25)
ink = paint("Midnight", 0x1D1531, .32)


class Part:
    def __init__(self, name):
        self.name = name
        self.points, self.faces, self.finish = [], [], []
        self.patterns = {}

    def vertex(self, p):
        self.points.append(tuple(p))
        return len(self.points)-1

    def face(self, indices, paint, smooth=True):
        self.faces.append(indices)
        self.finish.append((paint, smooth))

    def close(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        materials = {}
        for face, (m, smooth) in zip(mesh.polygons, self.finish):
            if m not in materials:
                materials[m] = len(materials)
                mesh.materials.append(m)
            face.material_index = materials[m]
            face.use_smooth = smooth
        if self.patterns:
            layer = mesh.uv_layers.new(name="Canopy", do_init=False)
            for face, coords in self.patterns.items():
                loops = mesh.polygons[face].loop_indices
                assert len(loops) == len(coords)
                for index, (u, v) in zip(loops, coords):
                    layer.data[index].uv = (1 + u, v)
        mesh.update()
        assert not mesh.validate(), self.name
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return len(mesh.loop_triangles)

    def skin(self, rows, color, smooth=True, wrap=False, lid=None,
             open_base=False, open_top=False):
        rings = [[self.vertex(p) for p in row] for row in rows]
        for j, (a, b) in enumerate(zip(rings, rings[1:])):
            n = max(len(a), len(b))
            for i in range(n):
                ids = [a[i % len(a)]]
                if len(a) > 1:
                    ids.append(a[(i + 1) % n])
                if len(b) > 1:
                    ids.append(b[(i + 1) % n])
                ids.append(b[i % len(b)])
                if wrap:
                    # Each segment owns its two sides of the longitude cut.
                    # Keep the ends at the midpoint of the adjacent fan.
                    # Ordinary baubles repeat the same three-facet band.
                    # The centre third of each strip is reserved for a face.
                    sector = i%3 if wrap == 'band' else i
                    left, right, mid = sector/n, (sector+1)/n, (sector+.5)/n
                    lo, hi = j/(len(rows)-1), (j+1)/(len(rows)-1)
                    lower = [(mid, lo)] if len(a) == 1 else [(left, lo), (right, lo)]
                    upper = [(mid, hi)] if len(b) == 1 else [(right, hi), (left, hi)]
                    self.patterns[len(self.faces)] = lower + upper
                self.face(ids, color(j, i) if callable(color) else color, smooth)
        for cap, omit in ((rings[0][::-1], open_base), (rings[-1], open_top)):
            if not omit and len(cap) > 1:
                self.face(cap, lid or (color(0, 0) if callable(color) else color), False)

    def lathe(self, base, shape, n, color, smooth=True):
        self.skin([ring(base + UP*z, x*r, y*r, n) for z, r in shape], color, smooth)

    def pearl(self, p, w, h, color, n, steps, wrap=False):
        self.skin([ring(p - UP*h*cos(pi*j/steps), x*w*sin(pi*j/steps),
                        y*w*sin(pi*j/steps), n) for j in range(steps+1)], color, wrap=wrap)


x = Vector((1, 0, 0))
y = Vector((0, 1, 0))


def polar(a):
    return x*cos(a)+y*sin(a)


def ring(c, u, v, n):
    if u.length < .000001:
        return [c]
    return [c + u*cos(tau*i/n) + v*sin(tau*i/n) for i in range(n)]


def trunk():
    # The visible collar matches the 23 cm diameter used by the race engine.
    o = Part("Trunk")
    # Taper the bark in vertical ridges. The bottom ring is circular and
    # the folds wind a little as they climb past the driver's eye line.
    # The snow collar hides the bottom of the bark.
    heights = [(0, .103), (.071, .098), (.118, .091),
               (.212, .083), (.38, .071), (.8, .044), (1.21, .013)]
    rings = []
    for z, r in heights:
        row = []
        for i in range(24):
            phase = tau*i/24
            twist = min(z/.15, 1)*(.071*sin(phase*4 + z*24)+z*.41)
            depth = .058*sin(4*phase) - (.095 if i%2 else 0)
            row.append(UP*z + polar(phase+twist)*(r*(1+depth if z else 1)))
        rings.append(row)
    o.skin(rings, lambda j, i: wood if i%5 == 2 else bark, False, open_base=True, open_top=True)

    # Long split flakes catch the warm light on one side, with the darkest
    # folds at the join. Their points melt into the narrower core above.
    for i in range(12):
        if i in (6, 10, 11):
            continue  # Now covered by the little house.
        angle = i*tau/12
        def ridge(z, r, w, twist):
            u = polar(angle+twist)
            return ring(UP*z+u*r, u*w*.72, UP.cross(u)*w*1.32, 5)
        turn = .085*sin(3.7*i)
        o.skin([ridge(.006,.098,.009,0), ridge(.053,.099,.014,turn),
                ridge(.124,.087,.011,-turn), ridge(.223+.07*sin(i*8),.073,0,.094)],
               lambda j, f: cedar if f == 0 else wood if f == 3 else bark, open_base=True)

    owlet(o, polar(1.21), UP, ring, (wood, cedar, amber, ink, snow, scarlet, gold))
    lodge(o, polar, UP, ring, (wood, cedar, gold, scarlet, teal, white, snow))

    # The snow collar lives within the physical footprint. Vary both
    # contour and crest height to break the join with the ground.
    def collar(r, z):
        return [polar(a)*(r+.002*cos(7*a)) + UP*z*(1+.29*sin(3*a)+.21*sin(7*a))
                for a in (tau*i/32 for i in range(32))]
    o.skin([collar(.113,0),collar(.113,.023),collar(.109,.038),collar(.087,.053)],
           lambda j, i: frost if j == 0 else snow, open_base=True)
    assert .11499 <= max(hypot(px,py) for px,py,_ in o.points) <= .11501
    return o.close()


def frond(o, start, end, cross, width, thickness, arc, color, powder=False, leaflet=False):
    # The ridge follows the bow of the bough. A soft rounded rim of snow
    # stops short of the green tips instead of floating above the foliage.
    delta = end - start
    normal = delta.cross(cross).normalized()
    side = normal.cross(delta).normalized()
    # The six visible sprigs hide most of the central core. Use those
    # triangles for the turned snow lip and the ornaments instead.
    profile = [(0, 0), (.38, 1), (.68, .84), (1, 0)]
    sides = 4
    if powder:
        profile = ([(0, 0), (.26, .89), (.74, 1), (.94, .66), (1, 0)] if not leaflet else
                   [(0, 0), (.36, 1), (.81, .89), (1, 0)])
        sides = 6 if not leaflet else 5
    o.skin([ring(start+delta*t+UP*(sin(t*pi)*arc), side*(width*r),
                 normal*(thickness*r), sides) for t, r in profile], color, wrap=not powder)


def sprig(o, start, end, side, scale, color):
    """A short fork on a drooping branch, seen from below in cockpit view."""
    axis = end - start
    up = axis.cross(side).normalized()
    across = up.cross(axis).normalized()
    mid = start.lerp(end,.61) + UP*(.008*scale)
    o.skin([[start], ring(mid, across*(.018*scale), up*(.015*scale), 3), [end]],
           lambda j, i: pine if j == 0 else color)


def foliage():
    green, caps = Part("Balsam"), Part("Snow on boughs")
    # Stagger the angles and vary the span, downward flex and curl of each fan.
    # z and radius describe the outer tip, not the attachment to the trunk.
    tiers = [(13, .20, .378), (12, .326, .352), (11, .450, .321),
             (10, .57, .290), (9, .676, .261), (8, .782, .228),
             (7, .875, .195), (6, .973, .155), (5, 1.055, .116),
             (4, 1.120, .077)]
    profiles = [(.40, .12, .22), (.45, .05, .26), (.53, .10, .29), (.57, .08, .32)]
    for k, (count, z, radius) in enumerate(tiers):
        scale = (radius/.38)**.7
        for j in range(count):
            angle = tau*(j + rand.uniform(-.115,.115))/count + k*2.39
            u = polar(angle)
            v = UP.cross(u)
            r = radius * rand.uniform(.89, 1.00)
            flex, curl, spread = rand.choice(profiles)
            breadth = min(.098, radius*spread + .012)
            tip = u*r + UP*(z + scale*rand.uniform(-.032, .028)) + v*(rand.uniform(-.025,.025)*scale)
            stem = u*(.04*scale) + UP*(z+flex*r + .05)
            bow = curl*r
            rim = rand.choice([pine, sage, sage])
            frond(green, stem, tip, v, breadth*.62, .042*scale, bow, rim)
            # Side shoots individually overlap the central spray and curl down.
            for s in (-1, 1):
                for f in range(3):
                    a = .24 + f*.167
                    b = .68 + f*.125 + rand.uniform(-.04,.04)
                    outer = breadth*(1-.20*f)*s
                    start = stem.lerp(tip,a) + UP*bow*sin(pi*a)
                    end = stem.lerp(tip,b) + v*outer + UP*scale*rand.uniform(-.063,-.018)
                    hue = rand.choice([pine, pine, sage, moss])
                    arc = (.023 + .008*sin(7*j+2*f+s))*scale
                    frond(green, start, end, v, breadth*(.46-.061*f), .033*scale, arc, hue, leaflet=True)
                    if k < 2 and f > 0:
                        joint = start.lerp(end,.45) + UP*arc
                        fork = start.lerp(end,.88) + v*s*.034*scale
                        # Keep the low forks above the parent tips. A droop here
                        # obscures the first gate from the special stage grid.
                        drop = (.023+.012*cos(angle*5+s))*scale
                        fork.z = end.z + (.012 if k == 0 else -drop)
                        first = len(green.points)
                        sprig(green, joint, fork, v, scale, sage if (j+f+s)%3 else tips)
                        if k == 0:
                            assert min(p[2] for p in green.points[first:]) >= end.z
            if (k+j*3+k*k) % 5 > 1:
                continue
            for s in (0,-1,1):
                a, b = (.39, rand.uniform(.82,.93)) if s == 0 else (.51, rand.uniform(.75,.91))
                start = stem.lerp(tip, a) + UP*(.031*scale + bow*sin(pi*a))
                # Twin drifts curl over the ridge, exposing a band of green.
                end = stem.lerp(tip, b) + v*(s*breadth*.57) + UP*scale*(.017 if not s else -.014)
                frond(caps, start, end, v, (.68 if not s else .46)*breadth, .036*scale,
                      (.045 if not s else .036)*scale, lambda m, i: snow if i < 3 else frost,
                      powder=True, leaflet=bool(s))
    # Keep the lowest needles above the driveable space around the trunk.
    assert min(p[2] for p in green.points) >= .105
    return green.close() + caps.close()


def bow(o, p, a, scale):
    u = polar(a)
    v = UP.cross(u)

    def at(w, h, d=0):
        return p + (v*w + UP*h + u*d)*scale

    for s in (-1,1):
        # Sculpted ribbon loops, turned out to catch the highlights.
        o.skin([ring(at(s*w, h, d), u*(-s*.012*r), UP*(.018*r), 7)
                for w,h,d,r in [(.004,0,0,.39),(.031,.01,.004,.8),(.05,.013,0,1.1),
                                (.063,.015,-.004,.86),(.068,.015,-.005,0)]],
               lambda j,i: scarlet if i in (0,1) else red, open_base=True)
        o.skin([ring(at(s*w,h,d), v*r, u*.004, 5) for w,h,d,r in
                [(.004,.003,0,.007),(.013,-.024,-.007,.010),(.026,-.049,0,.012),
                 (.04,-.075,.008,.013)]], scarlet, open_base=True)
    o.pearl(at(0,0,.007), .016*scale, .017*scale, ruby, 7, 4)


def ornaments():
    out = Part("Ribbon and lights")

    def cord(t):
        theta = 3.39*tau*t - .80
        h = .286+.846*t + (.025-.013*t)*cos(5*theta)
        radius = .350 - .146*t - .108*t*t
        return polar(theta)*radius + UP*h, theta

    # Sample the wire independently of the bulbs and baubles. Keep the
    # chord error inside the 3.8 mm wire, including the widest turn.
    segments = 104
    out.skin([ring(p,polar(a)*.0038,-UP*.0038,4)
              for p,a in (cord(k/segments) for k in range(segments+1))], gold)
    for i in range(60):
        p,a = cord((i+.45)/60)
        u = polar(a)
        r = .0125 - .004*i/60
        out.pearl(p + u*.004, r, r*1.12, bulb if i%3==0 else white, 5, 3)
    for i in range(28):
        t = (i+.27)/28
        p,a = cord(t)
        if i in (1, 7, 15, 21):
            bow(out,p,a,1-.28*t)
            continue
        # Leave room for the robin's beak in the outermost 38 cm.
        r = .024 if i==0 else .030 - .009*t
        color = [ruby, gold, ruby, teal, ruby][i % 5]
        center = p-UP*(r+.010)
        # One end is embedded in the globe, the other inside the wire.
        out.skin([ring(p+UP*h,x*w,y*w,6 if i < 7 else 5) for h,w in
                  [(-.013,.009),(-.003,.009),(0,.002)]], gold, open_base=True, open_top=True)
        if i in (0,3,6):
            # Centre the face on the outward facet. The two side panels
            # carry the same gilt border as the neighbouring ornaments.
            radial = polar(a)
            out.skin([ring(center-UP*r*1.02*cos(pi*j/6), -radial*r*sin(pi*j/6),
                           -UP.cross(radial)*r*sin(pi*j/6), 9) for j in range(7)],color,wrap=True)
            animal(out, i, center, r, radial, UP, ring, (gold,wood,snow,cedar,ink,white))
            continue
        out.pearl(center, r, r*1.02, color, 9, 6, wrap='band')
        # Embed a glint in the enamel instead of adding a full second sphere.
        normal = (polar(a+.48)*.84+UP*.51).normalized()
        tangent = UP.cross(normal).normalized()
        outer = ring(center + normal*r*.93, tangent*r*.20, normal.cross(tangent)*r*.20, 6)
        out.skin([outer, [center + normal*r*1.05]], white)
    bow(out,polar(-1.27)*.053+UP*1.167,-1.27,1)
    decorate(out, cord, ring, UP, polar, paint, (gold, bulb, white, scarlet, teal))
    return out.close()


def build():
    counts = [trunk(), foliage(), ornaments()]
    points = [p.co for ob in bpy.context.scene.objects for p in ob.data.vertices]
    print(counts, sum(counts), "triangles", max(p.z for p in points), "m tall",
          max(hypot(p.x,p.y) for p in points), "m radial extent")
    assert sum(counts) <= 24_000
    assert all(0 <= p.z <= 1.42001 and hypot(p.x, p.y) <= .38 for p in points)
    OUT.mkdir(exist_ok=True, parents=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"fir.blend"), compress=True)


if __name__ == "__main__":
    build()
