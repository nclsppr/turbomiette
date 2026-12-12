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
            spread = radius * (1 + .105*bulge + .06*sin(2*a-phase))
            lift = t + .08*sin(a + phase) - .095*bulge
            row.append(center + tilt*t + (X*x*cos(a) + Y*y*sin(a))*spread + Z*z*lift)
        layers.append(row)
    scene.loft(paint, layers + [[center + Z*z + tilt]])


def frond(scene, base, outward, length, fall, paints):
    """Three solid folded blades. The crease catches light from either camera."""
    side = Z.cross(outward)
    for i, hue in zip((-1, 0, 1), paints):
        angle = i*.91
        aim = outward*cos(angle) + side*sin(angle)
        axis = (aim + Z*(fall + .28*i*i + i*.09)).normalized()
        across = Z.cross(axis).normalized()
        ridge = axis.cross(across)
        span = length*(1 - .19*abs(i) + .055*i)
        # Put the fold forward of the broad shoulders. The tip curls back
        # down, while the underside stays visible without two-sided shading.
        mid = base + (axis*.51 + ridge*.115)*span
        wing = across*.325*span
        scene.loft(hue, [[base],
                         [mid+wing, mid+(ridge*.145 + axis*.14)*span,
                          mid-wing, mid+(axis*.11 - ridge*.108)*span],
                         [base + (axis - ridge*.105)*span]])
