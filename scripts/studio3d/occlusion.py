"""Bake short-range contact shading into the studio paint, in Blender."""
from math import cos, pi, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree


# A deterministic cosine-weighted hemisphere, shared by all samples.
def hemisphere(count):
    for i in range(count):
        radius = sqrt((i + .5) / count)
        angle = i * pi * (3 - sqrt(5))
        yield radius * cos(angle), radius * sin(angle), sqrt(1 - radius * radius)


RAYS = tuple(hemisphere(32))


def occlusion(tree, point, normal, radius):
    tangent = normal.orthogonal().normalized()
    bitangent = normal.cross(tangent)
    origin = point + normal * (radius * .003)
    blocked = 0
    for x, y, z in RAYS:
        direction = tangent * x + bitangent * y + normal * z
        distance = tree.ray_cast(origin, direction, radius)[3]
        if distance is not None:
            t = distance / radius
            blocked += (1 - t) ** 2 * (1 + 2 * t)
    return blocked / len(RAYS)


def bake_contacts(data):
    # Bake each articulated piece in isolation. A glance, a nod or a gust
    # must not leave a fixed silhouette on the body or the scenery.
    for node in data['nodes']:
        groups = [g for g in data['groups'] if g['node'] == node
                  and g['finish'] not in ('Glass', 'Glow')]
        if not groups:
            continue
        points, faces = [], []
        for group in groups:
            offset = len(points)
            points.extend(Vector(p[:3]) for p in group['vertices'])
            indices = iter(group['indices'])
            faces.extend((a+offset, b+offset, c+offset) for a, b, c in zip(indices, indices, indices))
        tree = BVHTree.FromPolygons(points, faces, all_triangles=True)
        span = max(max(axis) - min(axis) for axis in zip(*points))
        radius = .085 * span
        if not radius:
            continue
        # Don't drag a dark corner across an entire wall or floor.
        longest = [0.] * len(points)
        for a, b, c in faces:
            for i, j in ((a, b), (b, c), (c, a)):
                size = (points[i] - points[j]).length
                longest[i] = max(longest[i], size)
                longest[j] = max(longest[j], size)
        index = 0
        for group in groups:
            shades = []
            for vertex in group['vertices']:
                normal = Vector(vertex[3:6])
                amount = occlusion(tree, points[index], normal, radius)
                weight = radius / max(longest[index], radius)
                shades.append(round(6 * amount * weight))
                index += 1
            group['shade'] = shades
