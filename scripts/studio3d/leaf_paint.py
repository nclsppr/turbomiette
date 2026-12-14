"""Small, tileable sprays of leaves for the four deciduous groves.

Coordinates are in the unrolled crown, with the sunny pole at the top.
Each colour gets its own arrangement. No alpha cut-outs or extra material.
"""
from math import sin, cos, pi
from random import Random

WIDTH, HEIGHT = 128, 64
PERIOD = WIDTH - 8


def leaves(rgb, orchard):
    red, green, blue = rgb
    rng = Random((red << 16) + (green << 8) + blue)
    # A cool inner shadow behind the outer leaves, fading to butter yellow
    # on the sunward rim. The darkest band is reserved for contact shading.
    light = [[3-y*.55 for _ in range(PERIOD)] for y in range(HEIGHT)]
    for row in range(5):
        count = rng.randint(6, 8)
        offset = rng.random()
        for k in range(count):
            u = PERIOD*(k+offset+rng.uniform(-.23,.23))/count
            v = 49-10.9*row + rng.uniform(-3,3)
            # Two or three leaves share a stem. Stagger their shoulders.
            tilt = .55*sin(u*2*pi/PERIOD + row*.75)
            for branch in (1,-1,0) if rng.random()<.4 else (1,-1):
                a = tilt + branch*rng.uniform(.55,1.2)
                radius = rng.uniform(10,15) if branch else rng.uniform(9,13)
                half = radius*rng.uniform(.28,.44)
                dx,dy = sin(a),cos(a)
                tone = rng.uniform(1,19) + (5 if not branch else 0)
                for y in range(max(0,int(v)-7), min(HEIGHT,int(v+radius)+2)):
                    for x in range(int(u-radius)-1,int(u+radius)+2):
                        along = ((x-u)*dx+(y-v)*dy)/radius
                        if not 0 < along < 1:
                            continue
                        across = (x-u)*dy-(y-v)*dx
                        # A pointed cherry leaf or a rounder lobed oak leaf.
                        edge = half * sin(pi*along)**(.83 if orchard else .56)
                        if not orchard:
                            edge *= 1-.16*cos(6*pi*along)
                        cover = max(0,min(1,edge-abs(across)+.5))
                        if not cover:
                            continue
                        # Raised central rib with a lighter half facing the sky.
                        ridge = 18*max(0,1-abs(across)*.86)*(1-along)
                        value = 11-y*.38+tone+ridge+(6 if across>0 else -6)
                        value -= 9*max(0,1-edge+abs(across))
                        i = x%PERIOD
                        light[y][i] += (value-light[y][i])*cover

    def colour(x,y):
        # Wrap four texels beyond each edge and soften the convergence
        # at both poles. Restrict the number of inks to keep PNGs small.
        t = light[y][(x-4)%PERIOD]
        strength = max(0,min(1,(y-4)/8,(59-y)/9))
        t = 2*round(((1-strength)*(16-.6*y)+strength*t)/2)
        return bytes(max(0, min(255, round(c+t*d)))
                     for c,d in zip(rgb,(1.46,1,.2 if t>0 else -.14)))

    return [b''.join(colour(x,y) for x in range(WIDTH)) for y in range(HEIGHT)]


def oak(rgb):
    """Continuous fluted bark. Bend the grain around a different knot per ink."""
    phase = (rgb[0]+rgb[1]*2)*.31
    knot = 21+10*sin(phase)
    def grain(x, y):
        u = 2*pi*((x-4) % PERIOD)/PERIOD
        a = u+.05*sin(.16*y+4*u)+.03*cos(.23*y+phase+u)
        b = 9*a+.073*y+phase
        seam = cos(b+.8*sin(3*a+phase+.09*y))
        light = 9*seam - 21*max(0, -seam)**10
        light += 5*sin(26*a+phase)+3*cos(42*a-.1*y)
        # The knot is periodic too, including where it crosses the wrap.
        radius = ((sin((u-phase)*.5)*8)**2 + ((y-knot)/9)**2)**.5
        if radius < 1:
            light = light*radius + (1-radius)*(28*sin(15*radius)-13)
        light += 10-.42*y
        return bytes(max(0,min(255,round(c+2*round(light/2)*scale)))
                     for c,scale in zip(rgb,(1.22,1,.76)))
    return [b''.join(grain(x,y) for x in range(WIDTH)) for y in range(HEIGHT)]
