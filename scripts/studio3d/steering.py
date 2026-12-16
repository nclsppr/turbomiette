"""Miniature steering wheels in seat coordinates, X forward and Z up.

Keep the rim inside the existing hands. The coloured grips and stamps
match the driver's view in CockpitGeometry.swift, seen here from outside.
"""
from math import cos, pi, sin, tau

from mathutils import Vector


def emblem(driver, stamp):
    """Use just the contours from the cockpit horn, omitting its fan centres."""
    def dot(x, y, rx, ry, sides=10, inset=1):
        points = []
        for i in range(sides):
            t = i*tau/sides
            scale = inset if i%2 else 1
            points.append((x+rx*sin(t)*scale, y+ry*cos(t)*scale))
        stamp(points)

    if driver == 'rita':
        stamp([(-10,0), (-1,11), (7,11), (2,4), (10,4), (-5,-12), (-2,0)])
    elif driver == 'bob':
        dot(-5,-3,6,6)
        dot(4,6,4,4)
        dot(7,-5,3,3)
    elif driver == 'papi':
        stamp([(-8,-8), (8,-8), (8,3), (11,4), (10,7), (5,10),
               (-5,10), (-10,7), (-11,4), (-8,3)])
    elif driver == 'gigi':
        # Six facets around an open centre.
        for i in range(6):
            stamp([(r*sin(t*pi/3), r*cos(t*pi/3))
                   for t, r in [(i,5), (i,12), (i+1,12), (i+1,5)]])
    elif driver == 'prune':
        for y in (4,-5):
            stamp([(-10,y-4), (-10,y+1), (0,y+7), (10,y+1), (10,y-4), (0,y+1)])
    elif driver == 'baron':
        stamp([(-8,-5), (-11,6), (-5,1), (0,11), (5,1), (11,6), (8,-5)])
        stamp([(-8,-6.5), (8,-6.5), (7,-10), (-7,-10)])
    elif driver == 'malia':
        for side in (-1,1):
            dot(side*9,3,2.5,3.2)
            dot(side*3.25,8,2.5,3.3)
        stamp([(-8,-7), (-6,-3), (-3,1), (0,2), (3,1), (6,-3), (8,-7),
               (7,-10), (4,-11), (0,-9), (-4,-11), (-7,-10)])
    elif driver == 'lola':
        dot(0,0,13,13,10,.48)
    else:
        raise ValueError(driver)


def build(driver, x, z, surface, rings, cord):
    center = Vector((x, 0, z))
    right = Vector((0, 1, 0))
    up = Vector((-.120, 0, .275)).normalized()
    normal = right.cross(up)
    paint = dict(lola='blue', rita='red', gigi='lime', bob='azure', prune='fuchsia',
                 malia='violet', papi='orange', baron='wine')[driver]
    trim = {'malia':'tangerine', 'lola':'pink'}.get(driver, 'butter')

    def face(key, points, depth):
        # Orient each stamp towards the front, including mirrored strips.
        area = sum(u*b-v*a for (u,v), (a,b) in zip(points,points[1:]+points[:1]))
        verts = [center + normal*depth + right*u + up*v for u,v in points]
        surface(key, verts, [tuple(range(len(verts)))], flip=area<0)

    # A tricolour wrap, wider under the palms. Adjacent bands share
    # sections instead of adding sleeves over an entire black torus.
    def rim(i):
        t = i*tau/32
        radial = right*sin(t)+up*cos(t)
        radius = .036+.007*sin(t)**8
        return [center+radial*(.30+radius*cos(j*tau/6))+normal*(radius*sin(j*tau/6))
                for j in range(6)]

    for side in (-1,1):
        for start, end, key in [(0,1,trim), (1,3,'black'), (3,4,trim),
                                (4,6,paint), (6,7,trim), (7,16,'black')]:
            a, b = (start,end) if side>0 else (-end,-start)
            rings(key, [rim(i) for i in range(a,b+1)], 6, cap=False)

    # Three tapered metal spokes with enamel insets. The ends disappear
    # into the centre and grip, so the bars need no end caps.
    for angle in (1.31,-1.31,pi):
        def point(r, w):
            return r*sin(angle)+w*cos(angle), r*cos(angle)-w*sin(angle)
        outline = [point(.08,-.052), point(.295,-.031), point(.295,.031), point(.08,.052)]
        front = [center+right*u+up*v+normal*.025 for u,v in outline]
        surface('chrome', front+[p-normal*.05 for p in front],
                [(0,3,2,1), (4,5,6,7), (0,1,5,4), (2,3,7,6)])
        face(paint, [point(.14,-.019), point(.233,-.012), point(.233,.012), point(.14,.019)], .028)

    cord('navy', [(x,0,z-.04,.035), (x+.134,0,z-.229,.05)], 7)
    # Turn a shallow enamel button and a polished rim in the same plane
    # as the hands. Neither the stem nor the spokes cross the badge.
    def contour(radius, depth):
        return [center+normal*depth+radius*(right*cos(i*tau/14)+up*sin(i*tau/14))
                for i in range(14)]
    back, shoulder, lip, inset = [contour(r,d) for r,d in
                                 [(.126,-.05), (.126,.035), (.115,.069), (.096,.07)]]
    rings(paint, [back,shoulder,lip], 14, cap=False)
    rings('chrome', [lip,inset], 14, cap=False)
    surface('black', back, [tuple(reversed(range(14)))])
    surface('black', inset, [tuple(range(14))])
    emblem(driver, lambda points: face(trim, [(u*.0065,v*.0065) for u,v in points], .074))
