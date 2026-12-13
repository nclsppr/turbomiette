"""Rounded, scalloped foliage for the orchard, oaks and birches. Distances in mm."""
from math import cos, sin
from outdoor_mesh import X, Y, Z, angles


def tuft(scene, paint, center, radii, phase, steps=7, full=False):
    """Wind successive lobes around the same stem, with a lower, uneven hem."""
    x, y, z = radii
    tilt = (X*x*cos(phase) + Y*y*sin(phase))*.17
    profile = ((-.7,.61), (-.08,1), (.64,.79)) if full else ((-.52,.88), (.43,.9))
    layers = [[center - Z*z - tilt*.5]]
    for t, radius in profile:
        row = []
        for a in angles(steps):
            bulge = cos(3*a + phase + .4*t)
            spread = radius * (1 + .14*bulge + .068*sin(2*a-phase))
            lift = t + .105*sin(a + phase) - (.165 if t<0 else .09)*bulge
            angle = a + .24*t
            row.append(center + tilt*t + (X*x*cos(angle) + Y*y*sin(angle))*spread + Z*z*lift)
        layers.append(row)
    scene.canopy(paint, layers + [[center + Z*z + tilt]], round(phase*steps))


def frond(scene, base, outward, length, fall, paints, spray=False):
    """A drooping spray with creased blades and two smaller new leaves."""
    side = Z.cross(outward)
    order = (-1,0,1,-2,2) if spray else (-1,0,1)
    for i in order:
        young = abs(i)==2
        angle = i * (.51 if young else .78)
        aim = outward*cos(angle) + side*sin(angle)
        lift = fall + (1.04 if young else .28*abs(i)) + i*.085
        axis = (aim + Z*lift).normalized()
        across = Z.cross(axis).normalized()
        ridge = axis.cross(across)
        span = length*(.87 - .13*abs(i) + .047*i)
        # Tuck the vein above the shoulders, then curl the tip down.
        mid = base + (axis*.49 + ridge*.14)*span
        wing = across*(.241*span)
        hue = paints[1 if young else i+1]
        scene.loft(hue, [[base],
                         [mid+wing, mid+(ridge*.09 + axis*.26)*span,
                          mid-wing, mid+(axis*.13 - ridge*.076)*span],
                         [base + (axis - ridge*.157)*span]])
