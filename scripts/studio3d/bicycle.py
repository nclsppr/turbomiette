"""Finishes for the two fixed garage wheels. Dimensions in millimetres.

GarageArt owns the tyre cores, radial spokes and frame. garage-details adds
the reflectors, bottle and chain. Use the same two axle centres for this pass.
"""
import json
from math import cos, sin, pi
from pathlib import Path
import sys
from mathutils import Vector

here = Path(__file__).parent
sys.path.insert(0, str(here))
from outdoor_mesh import Set, Z, angles, ring

bike = Set('bicycle')
layout = {p['id']: p for p in json.loads((here/'placements.json').read_text())['garage-workshop']}
rubber, graphite, grooves = 0x232C3C, 0x39475A, 0x131B28
ivory, honey, yellow, coral = 0xFFF3CF, 0xE6974D, 0xFFCF38, 0xF15735
navy, teal = 0x132C52, 0x10ADA5
steel, brass, gunmetal = (0xC5D8E6, .30, .74), (0xFFC558, .32, .6), (0x6D8396, .3, .75)


def axle(key):
    wheel = layout['bicycle-'+key+'-wheel']
    return Vector((wheel['x'], wheel['y'], wheel['z'] + wheel['depth']/2)) * (1000 / 800)


rear, front = axle('rear'), axle('front')
forward = (front - rear).normalized()
out = forward.cross(Z)  # away from the garage wall


def radial(angle):
    return forward*cos(angle) + Z*sin(angle)


def tyre(center):
    # Round over both shoulders of the 32 mm stock tyre. Carry the original
    # cream pinstripe over the new sidewall and roll the rim into the spokes.
    for material, profile in [
        (rubber, [(310,-12), (315,-18), (330,-21), (340,-18), (342,-13),
                  (343,0), (342,13), (340,18), (335,20), (329,21)]),
        (ivory, [(329,21), (324,21.5)]),
        (honey, [(324,21.5), (318,20)]),
        (grooves, [(318,20), (314,17), (312,13)]),
        (steel, [(312,13), (310,14.5), (305,13), (304,9), (304,-11), (309,-13)]),
    ]:
        paint = [(0,1,6)] if material == honey else []
        bike.lathe(material, center, profile, 72, out, paint=paint)

    # Sweep each lug around the shoulder: its two swept ends and central
    # crest form one rubber block, with a continuous channel to the next.
    for angle in angles(48):
        tip = radial(angle)
        along = out.cross(tip)
        sections = []
        for x, r, lead in [(-21,337,-6), (-16,344,-4), (0,347,5),
                           (16,344,-4), (21,337,-6)]:
            end = abs(x) == 21
            origin = center + out*x + tip*r + along*lead
            height = 5 if end else 8
            sections.append([origin - tip*height - along*11, origin - along*9,
                             origin + along*9, origin - tip*height + along*11])
        bike.loft(graphite, [[center-out*21+tip*334-along*6]] + sections +
                  [[center+out*21+tip*334-along*6]])


def wheel(center, valve):
    tyre(center)
    # Lace a second set of crossed spokes behind the existing reflectors.
    bike.lathe(gunmetal, center, [(25,-8),(29,-7),(29,7),(26,9),(19,10)], 24, out)
    bike.lathe(brass, center, [(26,9),(23,11),(19,10)], 24, out)
    for i, angle in enumerate(angles(16)):
        ray = radial(angle)
        bike.lathe(brass, center + ray*306, [(5,-1),(5,3),(3,7),(3,15),(0,15)], 6, -ray)
        # Opposite twists on alternating sides of the hub.
        sign = 1 if i%2 else -1
        edge = radial(angle + pi/16)
        spoke = center + radial(angle + pi/16 + sign*pi/4)*25 + out*(sign*6)
        bike.cord(gunmetal, [spoke, center + edge*306], 1.35, 5, out)
        bike.lathe(steel, center + edge*306, [(4,0),(4,5),(2.7,10),(0,10)], 6, -edge)

    stem = radial(valve)
    seat = center + stem*305
    bike.lathe(brass, seat, [(8,-2),(8,4),(4,6),(4,25)], 10, -stem)
    bike.lathe(teal, seat, [(4,20),(6,22),(6,31),(4,34),(0,34)], 10, -stem)
    bike.lathe(ivory, seat, [(6.6,24),(6.6,27)], 10, -stem)

    # Yellow dashes trail the two sidewall chevrons at the top and bottom.
    for base in (valve+pi/2, valve-pi/2):
        for j in range(5):
            d = radial(base+j*.061)
            tangent = out.cross(d)
            p = center + d*324 + out*22.5
            u = d*6 - tangent*4
            v = tangent*5
            bike.tile(coral if j < 2 else yellow, [p-u-v, p+u-v, p+u+v, p-u+v])


def fork():
    # Follow the existing steering axis from the axle to the crown.
    up = (-forward*200 + Z*460).normalized()
    nose = up.cross(out)
    crown = front+up*390
    for sign in (-1, 1):
        side = out*sign
        foot = front + side*37
        bike.lathe(steel, front, [(11,8),(11,43),(0,43)], 12, side)
        bike.lathe(gunmetal, foot, [(19,-7),(21,-4),(21,4),(18,8),(0,8)], 16, side)
        bike.lathe(brass, foot, [(10,7),(10,14),(8,16),(0,16)], 6, side)
        bike.cord(coral, [foot, foot+up*56, crown-up*56+side*40,
                          crown-up*20+side*36, crown+side*22, crown], (11,15), 10, nose, paint=[(2,3,1)])
        for z in (72,91):
            bike.lathe(ivory, foot+up*z, [(16,0),(16,10)], 12, up)

        # Brake shoes sit against the inside of the rim, clear of the tyre.
        shoe = front + nose*57 + up*303 + side*24
        bike.cord(grooves, [shoe-nose*22, shoe+nose*22], (7,6), 8, up)
        pivot = crown + nose*51 + side*11
        bike.cord(steel, [shoe, shoe+side*19, pivot+side*29-up*30,
                          pivot+side*18, pivot], 7, 8, nose)
    bike.lathe(steel, crown, [(9,0),(9,58),(13,60),(0,60)], 12, nose)
    bike.lathe(brass, crown, [(8,59),(8,67),(0,67)], 6, nose)
    bike.lathe(navy, crown, [(17,-7),(22,-5),(22,32),(18,36),(0,36)], 18, up,paint=[(1,2,2)])
    bike.lathe(yellow, crown, [(22.6,1),(22.6,8)], 18, up)


def drivetrain():
    # Finish both sprockets within the chain loops from garage-details.
    hub = rear + out*40
    bike.lathe(steel, hub, [(34,5),(33,8),(28,9),(26,7),(12,7),(12,12)], 20, out)
    bike.lathe(brass, hub, [(14,9),(14,17),(11,20),(0,20)], 6, out)
    crank = hub + forward*510 - Z*30
    for center, radius in [(hub, 20), (crank, 70)]:
        for a in angles(5):
            seat = center + radial(a)*radius
            bike.lathe(gunmetal, seat, [(7,3),(7,7),(5,9),(0,9)], 8, out)
            bike.lathe(brass, seat, [(4,8),(4,11),(0,11)], 6, out)

    # Carry the chevrons of the sidewalls onto a small head badge.
    rail = (forward*390 + Z*490).normalized()
    across = out.cross(rail)
    badge = crank - out*40 + rail*456
    bike.lathe(navy, badge, [(18.5,-57),(18.5,57)], 16, rail)
    for h in (-65,65):
        bike.lathe(ivory, badge + rail*h, [(18.5,-4),(18.5,4)], 16, rail)
    for h, color in [(-30,honey),(-3,yellow),(24,ivory)]:
        for sign in (-1,1):
            side = across*sign
            # Conform to the round tube, keeping the whole badge above it.
            corners = [badge + out*d + rail*(h+y) + side*x for x,y,d in
                       [(0,-2,20),(0,14,20),(15,2,14),(15,-14,14)]]
            bike.tile(color, corners if sign > 0 else corners[::-1])


def saddle():
    center = rear + forward*380 + Z*580
    def hoop(width, length, drop):
        return ring(center - Z*drop, out*width, forward*length, 20)

    # A piped lower cushion nests into the stock elliptical saddle.
    bike.loft(grooves, [[center-Z*28],hoop(51,86,26),hoop(73,114,13)])
    bike.loft(honey, [hoop(73,114,13),hoop(78,122,9),hoop(76,119,6)])
    # A stitched, slightly crowned cover over the stock 160 × 250 mm
    # saddle. The piping stays visible below the edge of the hide.
    bike.canopy(0x512934, [hoop(77,120,7),hoop(82,127,2),hoop(82,127,-4),
                            hoop(77,120,-10),hoop(66,98,-16),hoop(45,70,-20),
                            hoop(24,38,-22),[center+Z*23]])
    bike.lathe(steel, center + forward*34, [(24,-48),(24,-33),(19,-30),(0,-30)], 12)
    for side in (-1,1):
        p = center + out*(side*21)
        bike.cord(gunmetal, [p-forward*67-Z*19,p-Z*41,p+forward*49-Z*41,
                             p+forward*77-Z*16], 5, 7, out)


def cockpit():
    # The bell and cable are part of garage-details. Join a bent lever to the
    # cable and wrap the grips without extending the handlebar into the wall.
    bar = rear + forward*860 + Z*640
    bike.lathe(rubber, bar, [(0,22),(19,26),(19,74),(16,84),(0,84)], 14, -out)
    for axis, start, end in ((out,158,240), (-out,20,80)):
        for k in range(7):
            x = start + (end-start)*(k+.5)/7
            bike.lathe(graphite, bar+axis*x, [(17,-4),(20,-2),(20,2),(17,4)], 10, axis,paint=[(0,3,1)])
        bike.lathe(brass, bar+axis*end, [(20,-2),(21,2),(18,6),(0,6)], 14, axis)
    hinge = bar+out*143
    bike.lathe(steel, hinge, [(15,-9),(19,-7),(19,7),(15,11)], 12, out)
    joint = hinge+forward*37-Z*14
    bike.cord(gunmetal, [hinge,joint], 10, 8, out)
    bike.cord(steel, [joint,joint+out*28+forward*15,joint+out*83+forward*24], 5, 8, Z)
    bike.bead(steel, joint+out*83+forward*24, (8,8,8), 8, 4)


wheel(front, -5*pi/16 + pi/32)
wheel(rear, 17*pi/32)
fork()
drivetrain()
saddle()
cockpit()
# Flatten the contact patch against the workshop floor. Do not let the 7 mm
# of extra tread pass through the floor or broaden the obstacle at ground level.
for vertices, _ in bike.batches():
    for p in vertices:
        p.z = max(0, p.z)
bike.save()
