"""Unroll the pastry layers, berry cuts and porcelain onto the existing palettes."""
from math import atan2, cos, hypot, sin, tau
from random import Random

from leaf_paint import WIDTH, HEIGHT, PERIOD
from toy_paint import mix, shade


def band(distance, width):
    return min(1, max(0, width+.5-abs(distance)))


def crockery(rgb, x, y):
    # Each section spans 30 degrees of the rim. Two atlas rows take up
    # roughly the same space as one column on the curved porcelain.
    u, v = abs(x-60), (y-32)*.5
    cobalt, turquoise, yolk = (39,78,173), (4,161,180), (250,161,32)
    color = mix(rgb, cobalt, band(abs(v)-11.4, .64))
    # The same double brushstroke and dots as the mugs.
    color = mix(color, turquoise, band(hypot(u-39,v)-4.9, 1.05))
    color = mix(color, cobalt, band(hypot(u-39,v), 2.55))
    color = mix(color, yolk, band(hypot(u-60,v), 2.65))
    for i in (-1,1):
        leaf = hypot((u-20)*.46, v-i*(4+.18*(u-20)))
        color = mix(color, cobalt if i>0 else turquoise, band(leaf,2.65))
    radius = hypot(u,v)
    color = mix(color, cobalt, band(radius, 7.6+1.65*cos(6*atan2(v,u))))
    color = mix(color, rgb, band(radius, 4.55))
    return mix(color, yolk, band(radius, 3.45))


def pastry(key, x, y):
    # X runs around the rolled dough, Y across its folds. Keep the deeper
    # toast at the crown, flour on the shoulders and honey in the valleys.
    a = tau*x/PERIOD
    if key == 0xFFB343:
        # One continuous soft centre shows through the gaps in the pastry.
        sheen = .36+.22*sin(6*y+1.8*sin(3*a))+.16*cos(3*a+2*y)+.16*sin(7*a)
        return mix((255,201,97), (191,79,16), sheen)
    phase = {0xD96510:0, 0xF99E29:1.77, 0xE47814:3.1}[key]
    curl = y+1.22*sin(4*a+phase)+.52*cos(9*a-phase+.18*y)
    edge = abs(curl-32)
    bake = .39+.23*sin(a)+.14*cos(2*a+phase)+.06*sin(6*a+.24*curl)
    color = mix((255,191,58),(164,51,9),bake)
    color = mix(color,(255,193,64),.67*band(edge-22,5.4))
    color = mix(color,(122,43,14),.74*band(edge-27,1.7))
    # A broken egg wash follows the grain without baking the scene lighting.
    ribbon = curl+.8*cos(3*a+phase)+.62*sin(4*a+.4*y)
    color = mix(color,(255,218,114),.29*band((ribbon+3)%7-3.5,.92))
    color = mix(color,(137,37,6),.32*band(ribbon%7-3.5,.76))
    glaze = .5+.5*cos(5*a+phase+.43*y)
    return mix(color,(255,221,121),glaze**2*.79*band(edge-14,2.2))


def toast(key, x, y):
    a = tau*x/PERIOD
    if key == 0xA74711:
        bake = .22+.58*band(y-37,11)+.12*cos(9*a)+.05*sin(27*a+.2*y)
        return mix((241,144,48),(119,39,8),bake)
    if key == 0xFFE091:
        # Cellular crumb, with an irregular toasted halo near the crust.
        rim = y+2.8*sin(7*a)+1.8*cos(13*a-.24*y)
        return mix((255,228,149),(188,86,21),.64*band(rim-42,7)+.14*cos(a*19+.4*y))
    if key == 0xC60930:
        curl = y+2*cos(5*a)+1.6*sin(7*a-.24*y)
        color = mix((245,22,54),(126,0,36),.49+.31*cos(7*a-.3*y)+.16*sin(11*a))
        return mix(color,(255,128,96),.5*band(curl-31,1.36))
    if key == 0xFF6D63:
        # Radial veins beneath the raised seeds of a cut strawberry.
        vein = abs(cos(13*a+.6*sin(a*5)+y*.12))
        return mix((255,161,120),(222,23,49),.15+.52*vein+.25*band(y-32,7))
    assert key == 0xFFB898
    return mix((255,219,171),(254,113,104),.35+.19*sin(7*a+.07*y)+.26*band(y-34,6))


def tabletop(key, x, y):
    if key == 0xFFF4D8:
        # Only the outer edges of the rosetta pick up the colour of crema.
        pour = abs(sin(tau*x/PERIOD))
        return mix((255,248,220),(210,141,74),.64*(1-pour)**2+.16*cos(y*.75))
    if key == 0xFFD52E:
        pulp = .46+.23*sin(x*tau/10+.45*sin(y*.37))+.15*cos(.51*y+x*tau/6)
        return mix((255,166,9),(255,250,116),pulp+.22*band(y-20,4))
    if key == 0x047674:
        # A foil line and pinholes on the folded edge of the green tea tag.
        paper = mix((7,85,86),(13,151,126),.5+.19*cos(tau*x/20))
        edge = max(band(y-20,.92),band(hypot(x%10-5,y-17),1.23))
        return mix(paper,(255,203,95),edge)
    if key == 0xFFE880:
        groove = x+.24*sin(.5*y)
        return mix((255,242,171),(229,163,36),.22+.21*cos(tau*groove/6)+.12*cos(tau*x/15))
    if key == 0xFA354C:
        # Satin stitch, short threads gathered around the raised white seeds.
        stitch = cos(tau*(y+1.3*sin(tau*x/10))/4)
        return mix((194,16,63),(255,108,94),.61+.27*stitch+.12*sin(tau*x/6))
    assert key == 0xF72944
    # Fruit on the lid is glazed ceramic, with no thread pattern.
    return mix((255,89,68),(166,5,48),.38+.28*cos(tau*x/24+.2*sin(y*.38))+.18*sin(.27*y))


def pattern(name, rgb):
    key = int.from_bytes(rgb, 'big')
    if name == 'breakfast-details':
        sample = lambda x,y: tabletop(key,x,y)
    elif key == 0xFAFAF7:
        sample = lambda x,y: crockery(rgb,x,y)
    elif key == 0xEB1A31:
        sample = lambda x,y: mix((255,72,54),(153,6,39),.5+.22*cos(tau*x/24)+.26*cos(y*.15))
    elif name == 'croissant':
        sample = lambda x,y: pastry(key,x,y)
    else:
        sample = lambda x,y: toast(key,x,y)

    rng = Random(key)
    pixels = [[sample(x+.5,y+.5) for x in range(PERIOD)] for y in range(HEIGHT)]
    if key != 0xFAFAF7 and name != 'breakfast-details':
        # Tiny cavities, jam pulp and flour flakes. Give each a warm rim.
        bread = key in (0xFFE091,0xA74711)
        fruit = key in (0xEB1A31,0xC60930,0xFF6D63,0xFFB898)
        for _ in range(285 if bread else 115):
            i, j = rng.randrange(PERIOD), rng.randrange(2,HEIGHT-2)
            strength = rng.uniform(.38,.88)
            wide = rng.randrange(1,4)
            for k in range(wide):
                x = (i+k)%PERIOD
                pixels[j][x] = shade(pixels[j][x],strength*(-77 if bread else -45))
                pixels[j-1][x] = mix(pixels[j-1][x], (255,170,139) if fruit else (255,237,158),strength)
    guard = (WIDTH-PERIOD)//2
    # Quantise the paint before lossless PNG compression. Keep the thin
    # porcelain brushstrokes in their original colours.
    step = 1 if key == 0xFAFAF7 else 6
    rows = []
    for row in pixels:
        strip = row[-guard:]+row+row[:guard]
        rows.append(bytes(max(0,min(255,step*round(c/step))) for rgb in strip for c in rgb))
    return rows
