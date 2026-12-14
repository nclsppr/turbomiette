"""Paint the toys on continuous cylindrical strips, shared by GLB and USDZ."""
from math import atan2, cos, hypot, pi, sin, tau

from leaf_paint import HEIGHT, PERIOD, WIDTH


def mix(base, thread, amount):
    weight = min(1, max(0, amount))
    return tuple(a+(b-a)*weight for a,b in zip(base,thread))


def shade(rgb, light):
    return tuple(v+light for v in rgb)


def skirt(rgb, x, y, flower):
    # Two pleats per medallion, with one motif facing the camera.
    u = x/5-12
    fold = cos(tau*u/12)
    color = shade(rgb, fold*9 - max(0, 16-y)*1.5)
    silk, gold = (255,246,225), (255,195,64)
    edge = 49+2.6*cos(tau*u/12)
    color = mix(color, silk, 1.8-abs(y-edge))
    color = mix(color, gold, 2-abs(y-56))
    color = mix(color, silk, 1.5-abs(y-14))
    color = mix(color, silk, 2.3-hypot(abs(u)-10,(y-26)*.61))
    # A printed circle stretches along the circumference of the skirt.
    v = (y-32)*.56
    r, angle = hypot(u,v), atan2(u,-v)
    if flower:
        for k in range(5):
            a = k*tau/5
            color = mix(color, silk, 3.25-hypot(u-4*cos(a),v-4*sin(a)))
        return mix(color, gold, 2.9-r)
    spoke = abs((angle+pi/5)%(tau/5)-pi/5)
    radius = 7/(cos(spoke)+2.5*sin(spoke))
    color = mix(color, silk, radius+1-r)
    return mix(color, gold, radius-.4-r)


def fleece(rgb, x, y):
    # Stagger short pairs of curved stitches. Fade them near the poles.
    row, level = divmod(y+9.5, 12)
    u = (x+9*row)%20-10
    v = level-6
    taper = min(1, y/15, (64-y)/15)
    pile = .7*cos(tau*x/24+row)+.3*sin(tau*x/6-y*.48)
    ground = mix(rgb, (222,193,205), (y/64)**3*.54)
    turn = v+.23*(abs(u)-2)**2
    tuft = min(1, 1.65-abs(turn), 5.7-abs(u))
    color = shade(ground, 5*pile*taper)
    color = mix(color, (208,159,164), .38*tuft*taper)
    return mix(color, (255,255,250), (1.6-abs(turn-1.6))*.65*taper)


def felt(rgb, x, y):
    # Each tuft curves around its own axis from the root to the tip.
    phase = sum(rgb)*.075
    t = tau*x/PERIOD+.19*sin(y*.083+phase)
    wave = 7*t+.48*sin(3*t+phase)
    shine = max(0,cos(wave))**6
    fade = min(1,y/16,(64-y)/15)
    color = shade(rgb, 10-26*y/64+(11*sin(wave)+7*cos(4*t))*fade)
    return mix(color, (255,250,220), shine*fade*(.22 if tuple(rgb)==(118,65,157) else .44))


def slipper(rgb, x, y):
    color = shade(rgb, 8*cos(tau*x/15)+8-y*.45)
    color = mix(color, (255,198,108), 2-abs(y-19))
    stitch = hypot(max(0, abs(x%10-5)-1.8), (y-32)*.76)
    return mix(color, (255,222,213), 2.1-stitch)


def roof(rgb, x, y):
    """An overlapping scallop with a gold pin, lit edge and soft lower shadow."""
    row, v = divmod(y-3, (HEIGHT-6)/3)
    cell, local = divmod(x+20*(int(row)%2), 40)
    u = (local-20)/20
    hem = 17.3-4.6*u*u
    # Peek through to the next course at either end of the curved lip.
    tint = (int(cell)%3+int(row))%3
    color = shade(rgb, (-14, 1, 17)[tint]+v*1.45-16*u*u)
    color = mix(color, (94,47,129), 4*(abs(u)-.88))
    color = mix(color, (243,194,244), .85-abs(v-hem+2))
    color = mix(color, (78,42,116), v-hem+1)
    if tint == 1:
        diamond = abs(local-20)*.7 + abs(v-8)
        color = mix(color, (255,205,109), 3.5-diamond)
        color = mix(color, (255,249,218), 2-diamond)
    else:
        color = mix(color, (255,213,249), 1.6-hypot(local-20,v-7))
    return color


def pattern(rgb):
    key = int.from_bytes(rgb, 'big')

    def sample(x, y):
        if key in (0x8D69D3, 0xB664BA):
            color = roof(rgb, x, y)
        elif key in (0x25CBC1, 0xAC80DD):
            color = skirt(rgb, x, y, key == 0x25CBC1)
        elif key == 0xFFF6EB:
            color = fleece(rgb, x, y)
        elif key == 0xEE5793:
            color = slipper(rgb, x, y)
        else:
            color = felt(rgb, x, y)
        return bytes(min(255,max(0,round(v))) for v in color)

    return [b''.join(sample((x-4)%PERIOD+.5, y+.5) for x in range(WIDTH))
            for y in range(HEIGHT)]
