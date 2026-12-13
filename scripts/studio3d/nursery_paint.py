"""Wood, enamel and sewn details on the little train in Dodo Rodéo."""
from math import cos, hypot, sin, tau

from leaf_paint import HEIGHT, PERIOD, WIDTH
from toy_paint import mix, shade

GOLD, CREAM, DEEP = (255,184,54), (255,242,210), (11,88,113)


def band(d, width):
    return max(0,min(1,width+.5-abs(d)))


def sample(key, rgb, x, y):
    a = tau*x/PERIOD
    if key == 0xF5C189:
        # Carved maple end grain on the underframes and turned cab uprights.
        layer = y+.9*cos(a*4)+1.8*sin(a*3+y*.15)
        return shade(rgb, 9*sin(3*a)+4*cos(7*a+y*.27)+5*cos(layer*.71)-6)
    if key == 0x37233A:
        # Soft dark tread with paired rows of grip on all fourteen wheels.
        lug = (x+.34*abs(y-32))%15-7.5
        color = mix((39,38,69),(80,93,128),.58+.4*cos(8*a))
        color = mix(color,(25,22,54),band(lug,1.9))
        return mix(color,GOLD,band(abs(y-32)-25,1.6))
    if key == 0x1DC7B7:
        # Little flutes and fine coach lines set in from the brass rings.
        color = shade(rgb, 9*cos(22*a))
        color = mix(color,DEEP, .58*band((x+6)%12-6,1.05))
        color = mix(color,DEEP, band(abs(y-32)-17,2.9))
        return mix(color,CREAM,band(abs(y-32)-17,1.2))
    if key == 0xDB2A47:
        # Woven tartan scarf in the colours of the engine.
        color = mix(rgb,(127,12,61),.57*band(x%30-15,5))
        color = mix(color,(136,8,47),.44*band(y-33,4))
        color = mix(color,GOLD,band(x%30-5,1.7))
        return mix(color,CREAM,band(y-24,1.7))
    assert key in (0xFFF2D7,0xD9874C)
    # Soft brushed cotton. Flank the muzzle with a chain of stitches,
    # tapering under the chin where the last panel closes.
    color = shade(rgb, 5*sin(45*a+.56*y)*cos(2.5*y)+3*sin(19*a-.51*y)+5*cos(3*a)-4)
    thread = (221,130,137) if key == 0xFFF2D7 else (126,55,35)
    dx = abs(x-60) - 22 - 1.8*cos(tau*(y-20)/54)
    color = mix(color,thread,.42*band(dx,1.1))
    color = mix(color,thread,.88*band(hypot(dx,(y%5-2.5)*.51),.66))
    return mix(color,CREAM,.88*band(hypot(dx+.65,(y%5-2.5)*.54),.38))


def pattern(rgb):
    key = int.from_bytes(rgb,'big')
    guard = (WIDTH-PERIOD)//2
    rows = []
    for y in range(HEIGHT):
        row = []
        for x in range(PERIOD):
            color = sample(key,rgb,x+.5,y+.5)
            row.append(bytes(max(0,min(255,4*round(v/4))) for v in color))
        rows.append(b''.join(row[-guard:]+row+row[:guard]))
    return rows
