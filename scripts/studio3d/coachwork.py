"""Stationary coachwork in millimetres. +X forward, +Y left, +Z up.

The GLB and USDZ use a helmet width relative to the seat as their unit.
The equivalent mounts in CrewArt.swift and crew-art.js use Y up.
"""
from math import cos, sin, pi
import bpy
from mathutils import Vector

MOUNTS = {
    'papi': (148, 38, 174, 99),
    'bob': (-49, 24, 196, 102),
    'prune': (-67, 24, 185, 90),
    'baron': (-64, 24, 196, 94),
    'rita': (-108, 0, 202, 116),
    'gigi': (-41, 0, 188, 110),
    'lola': (-78, 0, 200, 132),
    'malia': (-54, -67, 168, 117),
}


def mount(driver):
    global seat, scale
    x, y, z, scale = MOUNTS[driver]
    seat = (x, y, z)
    return seat


def local(point):
    return tuple((v-origin)/scale for v, origin in zip(point, seat))


def paint(name, rgb, roughness=.32, metallic=0, opacity=1):
    def linear(channel):
        v = channel / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*map(linear, bytes.fromhex(rgb)), opacity)
    mat.roughness, mat.metallic = roughness, metallic
    return mat


def mesh(name, mat, points, faces):
    geo = bpy.data.meshes.new(name)
    geo.from_pydata([local(p) for p in points], [], faces)
    geo.update()
    if geo.validate():
        raise ValueError(f'Invalid geometry: {name}')
    for f in geo.polygons:
        f.use_smooth = len(f.vertices) <= 4
    obj = bpy.data.objects.new(name, geo)
    bpy.context.scene.collection.objects.link(obj)
    geo.materials.append(mat)
    return geo


def solid(name, mat, sections, capped=True):
    n = len(sections[0])
    points = [p for row in sections for p in row]
    faces = []
    if capped:
        faces = [tuple(reversed(range(n))), tuple(range(len(points)-n, len(points)))]
    for j in range(len(sections)-1):
        for i in range(n):
            a, b = n*j+i, n*j+(i+1) % n
            faces.append((a, b, b+n, a+n))
    return mesh(name, mat, points, faces)


def shell(name, mat, rings, **kwargs):
    # Each horizontal contour controls the rake and corner radius independently.
    def rounded(x0, x1, width, radius, height):
        corners = [(x1-radius, width-radius), (x0+radius, width-radius),
                   (x0+radius, radius-width), (x1-radius, radius-width)]
        return [(x+radius*cos(t), y+radius*sin(t), height)
                for k, (x, y) in enumerate(corners)
                for t in ((k+i/5)*pi/2 for i in range(6))]
    return solid(name, mat, [rounded(*row) for row in rings], **kwargs)


def bar(name, mat, start, end, radius, n=8):
    a, b = Vector(start), Vector(end)
    axis = (b-a).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    ring = [radius*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)) for i in range(n)]
    solid(name, mat, [[p+d for d in ring] for p in (a, b)])


def box(name, mat, center, size, bevel=0):
    # Rounded trim and upholstery have just one supporting bevel.
    bpy.ops.mesh.primitive_cube_add(size=1, location=local(center))
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = Vector(size) / scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        edge = obj.modifiers.new('Round', 'BEVEL')
        edge.width = bevel/scale
        edge.segments = 2 if bevel >= 4 else 1
        bpy.ops.object.modifier_apply(modifier=edge.name)


def check_wheels(driver, objects):
    """Check added trim against the tyre cylinders in WorldArt.addDieCastWheels.

    Sample the unloaded chassis at 25 steering angles, including both locks.
    Wheels turn about the vertical axis through the hub. No part of this test
    changes the body's actual racing or collision geometry.
    """
    buggy = driver == 'gigi'
    radius, half_width = (78, 31.5) if buggy else (74, 27.5)
    lock = [(cos(i*.04), sin(i*.04)) for i in range(-12, 13)]
    for obj in objects:
        if obj.type != 'MESH':
            continue
        matrix = obj.matrix_world
        for sample in [v.co for v in obj.data.vertices] + [poly.center for poly in obj.data.polygons]:
            x, y, z = (matrix @ sample) * scale + Vector(seat)
            if abs(z-78) >= radius or abs(abs(x)-155) >= radius + half_width:
                continue
            dx, dy = abs(x)-155, abs(y)-148
            for c, s in (lock if x > 0 else [(1, 0)]):
                if abs(c*dy - s*dx) >= half_width:
                    continue
                if (c*dx+s*dy)**2 + (z-78)**2 < radius**2:
                    raise ValueError(f'{driver} {obj.name} overlaps a tyre at {x:.1f}, {y:.1f}, {z:.1f}')
