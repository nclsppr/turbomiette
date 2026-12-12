"""Model the Christmas garden fir in metres, with its trunk on Blender's XY plane.

blender --background --factory-startup --threads 2 --python-exit-code 1 \
    --python scripts/studio3d/fir.py
"""
import os
from math import cos, sin, tau, pi, hypot
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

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
spruce = paint("Spruce", 0x103739)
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


class Part:
    def __init__(self, name):
        self.name = name
        self.points, self.faces, self.finish = [], [], []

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
        mesh.update()
        assert not mesh.validate(), self.name
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return len(mesh.loop_triangles)

    def skin(self, rows, color, smooth=True):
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
                self.face(ids, color(j, i) if callable(color) else color, smooth)
        for cap in (rings[0][::-1], rings[-1]):
            if len(cap) > 1:
                self.face(cap, color(0, 0) if callable(color) else color, False)

    def lathe(self, base, shape, n, color, smooth=True):
        self.skin([ring(base + UP*z, x*r, y*r, n) for z, r in shape], color, smooth)

    def pearl(self, p, w, h, color, n, steps):
        self.lathe(p, [(-h*cos(pi*j/steps), w*sin(pi*j/steps)) for j in range(steps+1)], n, color)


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
    shape = [(0, .114), (.026, .111), (.088, .096), (.24, .085), (.8, .044), (1.21, .013)]
    o.lathe(Vector(), shape, 16, lambda j, i: wood if i % 3 == 2 else bark, False)
    for i in range(12):
        u = polar(i*tau/12)
        v = UP.cross(u)
        o.skin([ring(UP*z + u*r, u*w, v*w*1.65, 5)
                for z, r, w in [(.008, .103, .012), (.045, .10, .011),
                                (.12, .09, .008), (.23 + .035*sin(i*8), .078, 0)]], bark)
    return o.close()


def frond(o, start, end, cross, width, thickness, arc, color, powder=False, leaflet=False):
    # The ridge follows the bow of the bough. A soft rounded rim of snow
    # stops short of the green tips instead of floating above the foliage.
    delta = end - start
    normal = delta.cross(cross).normalized()
    side = normal.cross(delta).normalized()
    profile = ([(0, 0), (.24, .8), (.62, 1), (.90, .75), (1, 0)] if powder else
               [(0, 0), (.34, .87), (.65, 1), (.84, .59), (1, 0)])
    if leaflet:
        profile = [(0, 0), (.38, 1), (.68, .84), (1, 0)]
    sides = 4 if leaflet else 6 if powder else 5
    o.skin([ring(start+delta*t+UP*(sin(t*pi)*arc), side*(width*r),
                 normal*(thickness*r), sides) for t, r in profile], color)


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
            frond(green, stem, tip, v, breadth*.62, .042*scale, bow,
                  lambda m, i: spruce if m == 0 or i > 2 else (pine if m == 1 else rim))
            # Side shoots individually overlap the central spray and curl down.
            for s in (-1, 1):
                for f in range(3):
                    a = .24 + f*.167
                    b = .68 + f*.125 + rand.uniform(-.04,.04)
                    outer = breadth*(1-.20*f)*s
                    start = stem.lerp(tip,a) + UP*bow*sin(pi*a)
                    end = stem.lerp(tip,b) + v*outer + UP*scale*rand.uniform(-.063,-.018)
                    hue = rand.choice([pine, pine, sage, moss])
                    frond(green, start, end, v, breadth*(.46-.061*f), .033*scale, .023*scale,
                          lambda m, i: spruce if m == 0 else (pine if i > 1 else hue), leaflet=True)
            if (k+j*3+k*k) % 5 > 1:
                continue
            for s in (0,-1,1):
                a, b = (.39, rand.uniform(.82,.93)) if s == 0 else (.51, rand.uniform(.75,.91))
                start = stem.lerp(tip, a) + UP*(.025*scale + bow*sin(pi*a))
                end = stem.lerp(tip, b) + v*(s*breadth*.64) + UP*scale*(.007 if not s else -.035)
                frond(caps, start, end, v, (.54 if not s else .33)*breadth, .032*scale,
                      (.048 if not s else .039)*scale, lambda m, i: snow if i < 3 else frost, True)
    return green.close() + caps.close()


def star():
    jewel = Part("Star")
    right = polar(.15)
    face = right.cross(UP)*cos(.64) + UP*sin(.64)
    high = face.cross(right)
    size = .109
    center = UP*(1.42 - size*high.z)
    jewel.lathe(Vector(), [(1.15,.016),(1.246,.016),(1.29,.009)], 8, gold)
    corners = [right*(-sin(k*pi/5)) + high*cos(k*pi/5) for k in range(10)]
    outline = [jewel.vertex(center + corner*(size if i%2==0 else .44*size))
               for i,corner in enumerate(corners)]
    for side in (-1,1):
        inset = [jewel.vertex(center + corner*(.83*size if i%2==0 else .355*size)+face*(side*.009))
                 for i,corner in enumerate(corners)]
        pole = jewel.vertex(center + face*(side*.038))
        for i in range(10):
            j = (i+side)%10
            jewel.face([outline[i],outline[j],inset[j],inset[i]], gold, False)
            jewel.face([inset[i],inset[j],pole], white if i%2 else bulb, False)
    return jewel.close()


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
               lambda j,i: scarlet if i in (0,1) else red)
        o.skin([ring(at(s*w,h,d), v*r, u*.004, 5) for w,h,d,r in
                [(.004,.003,0,.007),(.013,-.024,-.007,.010),(.026,-.049,0,.012),
                 (.04,-.075,.008,.013)]], scarlet)
    o.pearl(at(0,0,.007), .016*scale, .017*scale, ruby, 7, 4)


def ornaments():
    out = Part("Ribbon and lights")

    def cord(t):
        theta = 3.39*tau*t - .80
        h = .286+.846*t + (.025-.013*t)*cos(5*theta)
        radius = .350 - .146*t - .108*t*t
        return polar(theta)*radius + UP*h, theta

    out.skin([ring(p,polar(a)*.0038,-UP*.0038,4)
              for p,a in (cord(k/128) for k in range(129))], gold)
    for i in range(60):
        p,a = cord((i+.45)/60)
        u = polar(a)
        r = .0125 - .004*i/60
        out.pearl(p + u*.004, r, r*1.12, bulb if i%3==0 else white, 6, 3)
    for i in range(28):
        t = (i+.27)/28
        p,a = cord(t)
        if i in (1, 7, 15, 21):
            bow(out,p,a,1-.28*t)
            continue
        r = .030 - .009*t
        color = [ruby, gold, ruby, teal, ruby][i % 5]
        center = p-UP*(r+.010)
        out.lathe(p, [(-.013,.009),(-.003,.009),(.001,.004)], 6, gold)
        out.pearl(center, r, r*1.02, color, 9, 6)
        out.pearl(center + (polar(a+.48)*.84+UP*.51)*r, r*.16, r*.16, white, 5, 3)
    bow(out,polar(-1.27)*.053+UP*1.167,-1.27,1)
    return out.close()


def build():
    counts = [trunk(), foliage(), star(), ornaments()]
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
