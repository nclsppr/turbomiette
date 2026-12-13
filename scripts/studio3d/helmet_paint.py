"""Hand-painted racing lids. One mirrored cheek per driver, in the crew palette."""
from math import cos, sin, hypot, pi, tau

from toy_paint import mix, shade

# Fill the unused rectangle below the ordinary 64-pixel palette.
# Four columns on either side repeat the artwork across the seam.
WIDTH, HEIGHT, PERIOD = 256, 192, 248
CREAM = (255, 249, 218)
# Dark keyline and bright sign paint, sampled from each driver's car.
LIVERIES = {
    'lola':  ((222, 14, 110), (36, 222, 245)),
    'malia': ((73, 22, 143),  (66, 246, 184)),
    'baron': ((144, 35, 56),  (255, 218, 98)),
    'bob':   ((20, 41, 133),  (130, 255, 248)),
    'gigi':  ((27, 44, 83),   (255, 131, 32)),
    'papi':  ((104, 38, 17),  (255, 196, 85)),
    'prune': ((46, 12, 77),   (255, 45, 173)),
    'rita':  ((145, 12, 26),  (255, 192, 18)),
}


def lip(a):
    # Open around the brow, descending over the ear before the rear edge.
    # Shared with the Blender surface so paint follows the same curvature.
    return 1.278 + 1.086 * min(1, max(0, (1-cos(a))/.79))**1.65 - .28*max(0, -cos(a))


def stroke(distance, width=1):
    return min(1, max(0, width+.5-abs(distance)))


def paint(name, rgb, x, y):
    dark, accent = LIVERIES[name]
    # From forehead (6) to nape (114). Keep the apex plain where the
    # spokes converge and lay a double pinstripe just inside the trim.
    color = shade(rgb, 7*cos((y-17)*pi/48) - 16*(y/61)**3)
    color = mix(color, dark, stroke(y-55, 2.9))
    color = mix(color, accent, stroke(y-53.5, 1))
    if name == 'malia':
        # Mint comet trails behind Pampy's paw, between the orange stripe
        # and the ear stud. Shorter lower arc to follow the hairline.
        for j, ink in enumerate((accent, CREAM)):
            t = (x-51)/(65-13*j)
            if 0 < t < 1:
                color = mix(color, ink, stroke(y-32-5*j+18*t*t, (3-j)*(1-t*t)))
        # Reproject from the sloping brow to a level cheek. This follows
        # the mesh, where one row spans a different arc per spoke.
        arc = lip((x-6)*pi/108)
        u, v = (x-54)*.665, (y-3)*arc/2.364-25
        d = hypot(u, v)
        color = mix(color, dark, 12-d)
        color = mix(color, CREAM, stroke(d-11, 1))
        for dx, dy in ((-6,-1), (-2.2,-5), (2.2,-5), (6,-1)):
            color = mix(color, accent, stroke(hypot(u-dx, (v-dy)*.8), 1.81))
        pad = hypot(abs(u)-2, v-4)
        return mix(color, accent, max(3-pad, 3.85-hypot(u, v-2)))
    if name == 'rita':
        # Piment GT. Three tapered tongues, joined under the leaf stem.
        for j in range(3):
            t = (x-7)/(68+15*j)
            if 0 < t < 1:
                edge = 27+j*7-12*t+4*sin(t*tau-.72*j)
                w = (6-j*.5)*(1-t*t)
                color = mix(color, dark, stroke(y-edge, w+1))
                color = mix(color, accent, stroke(y-edge, w))
                color = mix(color, CREAM, stroke(y-edge+.6, w*.5))
    elif name == 'prune':
        # Lightning bolts fan out under the raised mohawk.
        for i, ink in enumerate((accent, CREAM, accent, accent)):
            t = x-27-i*22
            if y < 32:
                bolt = min(y-16, t-9+.92*(y-16), 17-.80*(y-16)-t)
            else:
                bolt = min(47-y, t+3+.40*(y-32), 6-.20*(y-32)-t)
            color = mix(color, ink, 1.7*bolt+.45)
    elif name == 'baron':
        # Ermine diamonds and a scalloped band below the raised crown.
        sweep = y-31-3.6*cos(tau*(x-6)/36)
        color = mix(color, dark, stroke(sweep, 6))
        color = mix(color, CREAM, stroke(abs(sweep)-6, 1.2))
        lozenge = abs((x-6)%18-9)*.68+abs(sweep)
        color = mix(color, accent, 4.7-lozenge)
        color = mix(color, CREAM, 2.8-lozenge)
    elif name == 'bob':
        # Bulle Express. Keep the bubbles above the goggle strap.
        wave = y-43-3*sin(tau*(x-27)/72)
        color = mix(color, dark, stroke(wave, 4))
        color = mix(color, accent, stroke(wave+3, 1.2))
        for cx, cy, r in ((44,23,5), (69,21,8), (89,29,3.2), (97,13,4.4)):
            u, v = (x-cx)*.52, y-cy
            d = hypot(u, v)
            color = mix(color, dark, .82*stroke(d, r))
            color = mix(color, accent, stroke(d-r+1, .95))
            color = mix(color, CREAM, stroke(hypot(u+r*.32,v+r*.33), r*.22))
    elif name == 'gigi':
        # A nut and a second row of contrasting pitside checks.
        cell = (x-6)/9 + (y-41)/19
        if 37 < y < 48:
            color = dark if (int(cell+2) + int((y-37)/5))%2 else CREAM
        color = mix(color, accent, stroke(abs(y-42.5)-5.5, 1))
        u, v = (x-62)*.48, y-21
        hexagon = max(abs(u*cos(i*pi/3)+v*sin(i*pi/3)) for i in range(3))
        color = mix(color, dark, 9.3-hexagon)
        color = mix(color, accent, 7.1-hexagon)
        color = mix(color, dark, 4.2-hypot(u,v))
    elif name == 'papi':
        # Warm stitched leather with aviator wings beside the copper piping.
        for shift in range(3):
            distance = y-18-shift*4+(.12+.06*shift)*(x-53)
            if 44+shift*6 < x < 93-shift*6:
                color = mix(color, CREAM, stroke(distance, 1.3))
        color = mix(color, dark, stroke(y-42, 3.7))
        color = mix(color, accent, stroke(y-42, .95)*stroke(x%8-4, 2.5))
    else:
        # Lola's existing raised star sits on a cream panel. Extend its
        # colours towards the back, clear of the pink goggle strap.
        for j, ink in enumerate((accent, CREAM, dark)):
            color = mix(color, ink, stroke(y-20-j*3.8+(x-63)*.21, 1.72)*stroke(x-88, 26))
        color = mix(color, dark, stroke(y-42, 3.1))
        color = mix(color, CREAM, stroke(y-42, 1.4)*stroke(x%10-5, 2.3))
    return color


def pattern(name, rgb):
    guard = (WIDTH-PERIOD)//2
    for y in range(HEIGHT):
        pixels = []
        for x in range(PERIOD):
            u = (x+.5)*120/PERIOD
            v = 3+(y+.5-3)*58/(HEIGHT-6)
            color = paint(name, rgb, u, v)
            color = mix(rgb, color, (v-4)/6)
            pixels.append(bytes(round(min(255, max(0, c))) for c in color))
        yield b''.join(pixels[-guard:]+pixels+pixels[:guard])
