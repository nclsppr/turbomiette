"""Miniature steering wheels in seat coordinates, X forward and Z up.

Keep the rim inside the existing hands. The coloured grips and stamps
match the driver's view in CockpitGeometry.swift, seen here from outside.
"""
import json
from math import cos, pi, sin, tau
from pathlib import Path

from mathutils import Vector


# Also used by CockpitGeometry and the printed garage pennants.
art = Path(__file__).resolve().parents[2] / 'Sources/TurboMiette/GarageBackdrop.json'
pins = json.loads(art.read_text())['drivers']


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
    # The horn stamp faces the driver. Its holes reveal the original black
    # recess, with no dark geometry pasted over the enamel.
    pin = pins[driver]
    scale = pin['horn']['scale'] * .0065
    points = [center + normal*.074 + right*((x-46)*scale) + up*((36-y)*scale)
              for ring in pin['mark'] for x, y in zip(ring[::2], ring[1::2])]
    surface(trim, points, pin['horn']['faces'])
