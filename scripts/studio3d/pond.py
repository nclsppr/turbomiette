"""Snow banks and winter cattails around the decorative ice outside the garden.

Origin on the apron under the centre of the ice. XY = east/north, Z = up.
The ice itself is a textured 1560 x 1080 mm plane supplied by each engine.
"""
from math import cos, sin, exp, tau
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, angles, ring
from skaters import skaters
from sled import cocoa_stop
from pond_lantern import lantern

pond = Set('pond')
rng = Random(201224)
snow, powder, packed = 0xF5FAFF, 0xDAEAFC, 0xA6C8ED


def polar(a):
    return cos(a)*X + sin(a)*Y


def shoreline(a, offset=0):
    # Same contour as snow.mjs. Offset moves the cross-section out from the ice.
    r = .878 + .072*sin(3*a+.55) - .041*cos(2*a-.2) + .052*sin(5*a+.7) + .018*sin(8*a-1.6)
    return X*(780*r*cos(a)) + Y*(540*r*sin(a)) + polar(a)*offset


def bank():
    # Let the lip disappear into the snow beside the skates in the NW.
    def point(a, width, z):
        tuck = 1 - .91*exp(-((a-2.14)/.32)**2)
        breadth = tuck*(.83 + .14*cos(8*a) + .08*sin(17*a-.55))
        height = tuck*(.74 + .26*cos(7*a+.3) + .15*cos(11*a-1.3) + .1*sin(21*a))
        return shoreline(a, breadth*width + 4*sin(27*a)) + Z*(height*z if z>0 else z)
    rows = [[point(a, w, h) for a in angles(96)] for w, h in
            [(169,-6), (109,16), (71,40), (36,49), (7,34), (-2,14), (3,-4)]]
    pond.loft(powder, rows[:3])
    pond.loft(snow, rows[2:5])
    pond.loft(packed, rows[4:])


def boulder(angle, offset, radius, height, color):
    # Flatten the top, then let a pale cap overhang the granite.
    p = shoreline(angle, offset)
    outline = [polar(a+angle)*rng.uniform(.86,1.14) for a in angles(8)]

    def level(r,z):
        return [p+v*(radius*r)+Z*(height*z+v.y*7) for v in outline]

    # The stone ends inside the snow cap. No hidden crown.
    pond.loft(color, [level(.72,-.16), level(1,.34), level(.84,.72)])
    pond.loft(powder, [level(.78,.68), level(.92,.74), level(.86,.95)])
    pond.loft(snow, [level(.86,.95), level(.53,1.10), [p+Z*(height*1.14)]])


def rushes(angle, number, scale):
    foot = shoreline(angle, -10)
    for i in range(number):
        p = foot + polar(angle+tau*i/number)*rng.uniform(11,38)
        height = scale*rng.uniform(136,226)
        axis = (Z + polar(rng.uniform(0,tau))*rng.uniform(.14,.37)).normalized()
        pond.lathe(0xBC934D, p, [(3,-2),(2.3,height+11),(0,height+13)], steps=4, axis=axis)
        head = p+axis*height
        pond.lathe(0x7B3D24, head, [(0,-63),(10,-55),(10,-10),(8,-5)],
                   steps=6, axis=axis)
        pond.lathe(snow, head, [(8,-5),(10,-2),(7,3),(0,4)], steps=6, axis=axis)
    for i in range(number*3):
        a = rng.uniform(0,tau)
        u,v = polar(a), polar(a+tau/4)
        p = foot + u*rng.uniform(9,43)
        distance, height = scale*rng.uniform(29,87), scale*rng.uniform(54,143)
        # Alternate arching and upright blades at the base of each tuft.
        tip = rng.uniform(.47,1.14)
        pond.loft(rng.choice((0x6C7952,0xC5914D,0xDFB562)), [
            ring(p, u*2, v*4, 3),
            ring(p+u*(distance*.17)+Z*(height*.56), u*2, v*7, 3),
            ring(p+u*(distance*.58)+Z*(height*.88), (u-Z)*1.3, v*4, 3),
            [p+u*distance+Z*(height*tip)]])


bank()
granite, slate = 0x69728B, 0x424F67
for stone in [(.20,52,61,68,slate), (.33,60,37,48,granite),
              (1.13,71,77,92,granite), (1.27,60,44,58,slate), (1.38,35,28,40,granite),
              (3.0,41,43,59,slate), (3.12,26,27,42,granite),
              (3.97,49,59,71,granite), (4.11,55,49,57,slate),
              (5.49,48,55,70,slate), (5.64,74,32,45,granite)]:
    boulder(*stone)
for tuft in [(.41,2,.81), (.95,4,1.12), (1.47,2,.89), (3.24,2,.61), (5.33,3,.84)]:
    rushes(*tuft)
lantern(pond)
cocoa_stop(pond)
skaters(pond)
pond.save()
