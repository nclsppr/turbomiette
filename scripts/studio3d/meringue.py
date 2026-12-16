"""Two piped lemon chicks on the breakfast plates. All measurements in mm."""
from math import cos, sin

from mathutils import Vector
from outdoor_mesh import Z, angles, ring


def chick(dish, x, y, angle, asleep):
    forward = Vector((cos(angle), sin(angle), 0))
    right = Z.cross(forward)
    base = Vector((x, y, 0))
    lemon, vanilla, peach = 0xFFDE56, 0xFFF6CF, 0xFF994C
    chocolate, glint = (0x3D1C2B, .27, 0), 0xFFFFFF
    raspberry, blueberry = (0xEA1944, .32, 0), (0x4049A0, .33, 0)
    bow, knot = (blueberry, raspberry) if asleep else (raspberry, blueberry)
    shell, cream = (vanilla, lemon) if asleep else (lemon, vanilla)

    def point(u, v, h):
        return base+right*u+forward*v+Z*h

    def drop(tint, center, width, height, thickness, axis, steps=7):
        # Keep the oval level even when the cheek turns sharply away.
        outward = axis.normalized()
        across = Z.cross(outward)*width
        dish.loft(tint, [ring(center+outward*(thickness*f), across*r, Z*(height*r), steps)
                         for f,r in [(-.65,.63), (0,1), (.68,.78)]]
                  + [[center+outward*thickness]])

    # The eight ridges of the piping tip spiral up to the collar. The
    # first ring is seated on the curved plate by bakery.save.
    def swirl(h, r, turn, ripple, lean=0):
        return [point(lean, 0, h)+(right*cos(t+turn)-forward*sin(t+turn))
                *r*(1+ripple*cos(8*t)) for t in angles(16)]

    dish.loft(shell, [swirl(h, r, turn, ripple) for h, r, turn, ripple in [
        (0, 12, 0, .045), (4.5, 15.3, .14, .062), (8, 15.4, .24, .088),
        (13, 13.9, .43, .075), (17, 10, .58, .06), (18, 7.5, .64, .04)]])
    # A smooth face gives way to a second, smaller twist leaning left or right.
    tilt = -1 if asleep else 1
    dish.loft(cream, [swirl(h, r, turn, ripple, lean*tilt) for h, r, turn, ripple, lean in [
        (14.1, 8.4, 0, 0, 0), (17, 11.5, 0, 0, 0), (21, 13, 0, 0, 0),
        (25, 12.6, 0, 0, 0), (29.2, 10, .1, .018, .6),
        (32, 6.3, .33, .1, 1.6), (35.1, 3.4, .62, .13, 3.6)]]
        + [[point(7.9*tilt, 0, 37.7)]])

    for side in (-1, 1):
        # Folded wings end in little points behind the shoulders.
        dish.loft(cream, [[point(side*12, 7, 8)],
            ring(point(side*14.5, 3.2, 10.5), right*3.9, -Z*5.2, 7),
            ring(point(side*15, -3, 13), right*3.3, -Z*4, 7),
            [point(side*14, -10.5, 18)]])
        foot = point(side*6, 13.55, 4.3)
        dish.loft(peach, [ring(foot+Z*h, right*(3.8*r), -forward*(5*r), 8)
                          for h,r in [(-3.7,.68), (0,1), (1.73,.74)]]
                  + [[foot+Z*2.38]])
        # Two folded loops of fruit icing gathered into a contrasting knot.
        dish.loft(bow, [[point(side*1.2, 14.1, 14.4)],
                         ring(point(side*4.9, 14.13, 14.5), forward*(-side*2.35), Z*3.42, 8),
                         ring(point(side*6.65, 13.3, 14.5), forward*(-side*1.67), Z*3.1, 8),
                         [point(side*7.26, 12.85, 14.5)]])
        drop(glint, point(side*5.14, 16.04, 15.22), .67, .65, .56, forward+right*(side*.4), 5)
        normal = (forward*.91+right*(side*.41)).normalized()
        if asleep:
            dish.cord(chocolate, [point(side*u, v, h) for u,v,h in
                       [(3.2,12.18,24.2),(4.6,11.99,23),(6.2,11.1,23),(7.5,10.17,24.2)]],
                      .67, 5)
        else:
            eye = point(side*5.28, 11.42, 23.46)
            drop(chocolate, eye, 2.04, 2.47, 1.65, normal, 9)
            dish.bead(glint, eye+normal*1.26-right*.38+Z*.77, (.68,.68,.63), 5, 3)
        drop(0xFF836B, point(side*8.4, 9.5, 20.52), 2.13, 1.23, .87,
             forward+right*(side*.86))

    drop(knot, point(0, 15.54, 14.4), 2.48, 2.49, 2.07, forward, 8)
    for h, r, tint in [(20.8, 1.3, 0xE86118), (22, 1.68, 0xFF9421)]:
        dish.loft(tint, [ring(point(0,11.86,h), right*3.25, Z*r, 8),
                         ring(point(0,14.15,h), right*2.54, Z*r*.8, 8),
                         [point(0,16.83,h-.56)]])
