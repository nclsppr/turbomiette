"""Small profile modelling kit for the miniature sets. All inputs in mm."""
from collections import defaultdict
from contextlib import contextmanager
from math import cos, sin, tau, pi
import os
from pathlib import Path

import bpy
from mathutils import Vector

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def angles(count):
    return [tau * i / count for i in range(count)]


def axis_frame(axis):
    n = Vector(axis).normalized()
    u = (Y if abs(n.y) < .95 else Z).cross(n).normalized()
    return u, n.cross(u), n


def ring(center, a, b, count):
    return [Vector(center) + a * cos(t) + b * sin(t) for t in angles(count)]


def soft_rectangle(a, b, radius, steps):
    """CCW rectangle of half-extents (a,b), with a circular fillet per corner."""
    for i, (sx, sy) in enumerate(((1,1), (-1,1), (-1,-1), (1,-1))):
        for j in range(steps+1):
            t = (i+j/steps)*pi/2
            yield sx*(a-radius)+radius*cos(t), sy*(b-radius)+radius*sin(t)


def wrap_sections(chart, first, sections, turn=0, repeats=1):
    """Each corner gets its own longitude so a fold never crosses the UV seam."""
    count = len(sections[1])
    assert count % repeats == 0
    span = count // repeats
    last = len(sections)-1
    assert all(len(section) == count for section in sections[1:-1])
    assert len(sections[0]) in (1,count) and len(sections[-1]) in (1,count)
    for row in range(last):
        bottom, top = 1-row/last, 1-(row+1)/last
        for i in range(count):
            left = ((i+turn) % span)/span
            right = left + 1/span
            mid = (left+right)/2
            lower = [(mid,bottom)] if len(sections[row]) == 1 else [(left,bottom),(right,bottom)]
            upper = [(mid,top)] if len(sections[row+1]) == 1 else [(right,top),(left,top)]
            chart[first + row*count+i] = lower + upper


def paint_spans(chart, first, sections, spans):
    # A span goes from one complete ring to another. Caps, bevels and
    # neighbouring rings keep their original, shaded swatch.
    for start, stop, repeats in spans:
        assert 0 <= start < stop < len(sections)
        count = len(sections[start])
        assert count > 1 and all(len(r)==count for r in sections[start:stop+1])
        wrap_sections(chart, first+start*count, sections[start:stop+1], repeats=repeats)


def set_pattern_uv(mesh, chart):
    layer = mesh.uv_layers.new(name='Canopy', do_init=False)
    for index, corners in chart.items():
        loops = mesh.polygons[index].loop_indices
        assert len(loops) == len(corners)
        for loop, (u,v) in zip(loops, corners):
            # Zero is reserved for untextured corners.
            layer.data[loop].uv = (1+u, v)


class Set:
    def __init__(self, name):
        self.name = name
        self.joints = {}
        self.canopies = {}
        self.parts = defaultdict(lambda: ([], []))
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0

    def loft(self, mat, sections, closed=False, paint=()):
        """Join sections in order. A singleton section forms a cap."""
        verts, faces = self.parts[mat]
        if paint:
            paint_spans(self.canopies.setdefault(id(faces), {}), len(faces), sections, paint)
        rows = []
        for section in sections:
            rows.append(list(range(len(verts), len(verts)+len(section))))
            verts.extend(section)
        if closed:
            rows.append(rows[0])
        for a,b in zip(rows, rows[1:]):
            assert len(a) == 1 or len(b) == 1 or len(a) == len(b)
            for i in range(max(len(a),len(b))):
                corners = (a[i%len(a)],a[(i+1)%len(a)],b[(i+1)%len(b)],b[i%len(b)])
                faces.append(tuple(dict.fromkeys(corners)))

    def spray(self, mat, rim, apex):
        # Each pair of triangular panels frames one spray. Continue over
        # the folds and cut the texture only between two neighbouring fans.
        _, faces = self.parts[mat]
        start = len(faces)
        self.loft(mat, [rim, [apex]])
        count = len(rim)
        assert count % 2 == 0 and len(faces)-start == count
        chart = self.canopies.setdefault(id(faces), {})
        for k in range(count):
            left = ((k+1) % 4)*.25
            middle = .25 if left < .5 else .75
            chart[start+k] = [(left,1), (left+.25,1), (middle,0)]

    def canopy(self, mat, sections, turn=0, repeats=1):
        # Unroll a crown like a paper lantern. Keep the cut between
        # adjacent faces, even at the top and bottom fans. Nearby leaves
        # sharing the same green stay on the ordinary paint swatch.
        _, faces = self.parts[mat]
        first = len(faces)
        self.loft(mat, sections)
        assert len(faces)-first == len(sections[1])*(len(sections)-1)
        wrap_sections(self.canopies.setdefault(id(faces), {}), first, sections, turn, repeats)

    def lathe(self, mat, origin, profile, steps=20, axis=Z, closed=False, paint=()):
        u,v,n = axis_frame(axis)
        base = Vector(origin)
        self.loft(mat, [ring(base+n*z,u*r,v*r,steps) if r else [base+n*z]
                        for r,z in profile], closed, paint)

    def bead(self, mat, pos, size, steps=10, rows=6, axis=Z):
        u,v,n = axis_frame(axis)
        p = Vector(pos)
        a,b,h = size
        self.loft(mat, [[p-n*h]] + [
            ring(p - n*(h*cos(i*pi/rows)), u*(a*sin(i*pi/rows)), v*(b*sin(i*pi/rows)), steps)
            for i in range(1,rows)] + [[p+n*h]])

    def cord(self, mat, path, radius, steps=6, normal=Z, closed=False, paint=()):
        """Tube around a path. Keep the requested axis aligned for closed loops."""
        points = list(map(Vector,path))
        u = normal.copy()
        sections = []
        for i,p in enumerate(points):
            before = i-1 if closed else max(i-1,0)
            after = (i+1)%len(points) if closed else min(i+1,len(points)-1)
            n = (points[after]-points[before]).normalized()
            if closed:
                u = normal.copy()
            u = (u - n*n.dot(u)).normalized()
            a,b = radius if isinstance(radius,tuple) else (radius,radius)
            sections.append(ring(p,u*a,n.cross(u)*b,steps))
        self.loft(mat, sections if closed else [[points[0]]]+sections+[[points[-1]]],closed,paint)

    def tile(self, mat, vertices):
        verts, faces = self.parts[mat]
        faces.append(tuple(range(len(verts),len(verts)+len(vertices))))
        verts.extend(vertices)

    @contextmanager
    def pivot(self, name, center):
        """Keep modelling in absolute mm, split only the rigid moving part."""
        assert name.startswith('Live') and name not in self.joints
        body, self.parts = self.parts, defaultdict(lambda: ([], []))
        self.joints[name] = (Vector(center), self.parts)
        try:
            yield
        finally:
            self.parts = body

    def batches(self):
        yield from self.parts.values()
        for _, group in self.joints.values():
            yield from group.values()

    def save(self, emissive=()):
        def linear(channel):
            v = channel/255
            return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4

        output = Path(os.environ.get('TM_STUDIO_BUILD', '/tmp/tm3d')) / self.name
        output.mkdir(parents=True,exist_ok=True)
        total = 0
        def meshes(group, pivot=None):
            nonlocal total
            for finish,(vertices,faces) in group.items():
                color, rough, metallic = finish if isinstance(finish,tuple) else (finish,.79,0)
                # Both exporters recognise emissive swatches by their prefix.
                prefix = 'Glow' if finish in emissive else ''
                mat = bpy.data.materials.new(f'{prefix}{self.name}_{color:06x}')
                mat.diffuse_color = [linear((color>>bit)&255) for bit in (16,8,0)] + [1]
                mat.roughness, mat.metallic = rough, metallic
                mesh = bpy.data.meshes.new(mat.name)
                mesh.from_pydata([Vector(p)*.001 for p in vertices], [], faces)
                assert not mesh.validate(), mat.name
                mesh.materials.append(mat)
                if chart := self.canopies.get(id(faces)):
                    set_pattern_uv(mesh, chart)
                mesh.polygons.foreach_set('use_smooth', [True]*len(faces))
                mesh.update()
                total += len(mesh.loop_triangles)
                obj = bpy.data.objects.new(mat.name, mesh)
                bpy.context.collection.objects.link(obj)
                if pivot:
                    obj.parent = pivot
                    obj.location = -pivot.location

        meshes(self.parts)
        for name, (center, group) in self.joints.items():
            assert group, name
            joint = bpy.data.objects.new(name, None)
            joint.location = center*.001
            joint.empty_display_size = .035
            bpy.context.collection.objects.link(joint)
            meshes(group, joint)
        points = [p for vertices,_ in self.batches() for p in vertices]
        print(self.name, 'triangles',total,'bounds in mm',
              [(round(min(p[i] for p in points),2),round(max(p[i] for p in points),2))
               for i in range(3)])
        bpy.context.view_layer.update()
        bpy.ops.wm.save_as_mainfile(filepath=str(output/(self.name+'.blend')))
