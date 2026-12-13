"""Seamless paint for the bench, floor props and bicycle of Boucan au garage."""
from math import cos, hypot, sin, tau
from random import Random

from leaf_paint import HEIGHT, PERIOD, WIDTH
from toy_paint import mix, shade

MODELS = ('garage', 'garage-details', 'bicycle')
CREAM, HONEY, INK = (255,241,197), (255,183,47), (19,36,60)
PETROL, SKY, RED = (2,84,93), (79,224,212), (205,39,45)


def band(d, width):
    return max(0, min(1, width+.5-abs(d)))


def repeat(x, pitch):
    return (x+pitch/2) % pitch - pitch/2


def seam(color, x, y, pitch=10, thread=CREAM):
    # A recessed stitch casts a fine shadow and leaves a hole at each end.
    u = repeat(x, pitch)
    cut = hypot(max(0,abs(u)-pitch*.22),y)
    color = mix(color, (66,27,24), .75*band(cut,2.1))
    return mix(color, thread, band(cut,1.05))


def stripe(color, y, ink=INK, top=HONEY):
    color = mix(color, ink, band(y,5.8))
    return mix(color, top, band(y,2.5))


def leather(base, x, y):
    # Supple creases in the leather. Use integer harmonics on the wrap.
    a = tau*x/PERIOD
    crease = y+.9*cos(7*a)+1.5*sin(3*a)
    return shade(base, 9*cos(3*a+.04*y)+6*sin(9*a+.15*y)+4*cos(crease*.91))


def floor(key, rgb, x, y):
    if key == 0x242D3C:
        # Eight racing chevrons embossed into the spare tyre. The printed
        # ring stops before the hard mouldings and the outer direction bars.
        dx = x-abs(y-32)*.9
        color = shade(rgb, 6*sin(.5*y)+4*cos(tau*x/6))
        for at,ink in ((27,SKY),(51,CREAM),(75,HONEY)):
            color = mix(color, ink, band(dx-at,7.7)*band(y-32,17))
        color = mix(color,(82,104,129),.85*band(x-108,2)*band(y-32,12))
        return mix(color,(130,148,157),band(abs(y-32)-23,1.1))
    if key == 0xFFF3CF:
        # Twin-coloured paper label, with an open centre for the original
        # paint sample, drips, handle and barcode in the 3D model.
        phase = x-.42*y
        color = mix(rgb, HONEY, band(y-9,3))
        color = mix(color, INK, band(y-15,2))
        for at,ink in ((39,INK),(49,PETROL),(59,HONEY)):
            color = mix(color, ink, band(phase-at,3.3)*band(y-33,12))
        return mix(color,RED,band(y-49,1.4))
    if key == 0xEAD9BA:
        # Fine ridges in the rubber foxing below the existing red piping.
        rib = band(repeat(x+.19*y,6),1.1)*band(y-49,9)
        color = shade(rgb, 13*cos(tau*x/12)-24*rib-21*band(y-33,2))
        return seam(color,x, y-17,12, (255,250,224))
    if key == 0xF6DFAF:
        color = shade(rgb, 8*cos(tau*x/6)+8*sin(y*.3))
        for j in range(3):
            dist = hypot(repeat(x+4*(j%2),10),y-23-j*8)
            color = mix(color,(178,120,75),.8*band(dist,1.45)*band(x-56,29-j*5))
        return stripe(color,y-53.5,(161,87,42),CREAM)
    color = leather(rgb,x,y)
    if key == 0xA65F3E:
        return seam(color,x,y-48,8)
    assert key == 0x784132
    # Registered at the back of the shoe, opposite the tongue. A little
    # tab wraps the back seam and the two stitches turn up at the sides.
    u = x-60
    color = seam(color,x,y-14-5*cos(tau*x/60))
    color = mix(color,(162,67,37),band(u,10))
    color = seam(color,y,abs(u)-8,8,(251,168,87))
    for h in (27,35):
        color = mix(color,CREAM if h==27 else HONEY,band(y-h-.6*abs(u),1.8)*band(u,5.5))
    return color


def workbench(key, rgb, x, y):
    if key == 0x713226:
        return seam(leather(rgb,x,y),y,repeat(x,30),8,(253,182,107))
    if key == 0xEE3A2D:
        # Burgundy rear, a fine gold coachline behind the cream radio face.
        color = mix(rgb,(150,16,42),.32+.18*cos(tau*x/30))
        return stripe(color,y-28+2.8*cos(tau*x/30),(148,16,37),(255,196,91))
    if key in (0xB3172B,0x234692):
        # Soft diamond grip on the pliers and hammer, smooth at the ends.
        ridge = max(band(repeat(x+k*.84*y,12),1.55) for k in (-1,1))
        color = shade(rgb,9-39*ridge*band(y-32,22)+7*sin(tau*x/24))
        return mix(color,HONEY,band(abs(y-32)-24,1.5))
    if key == 0x079D98:
        # A scalloped metal shade with an enamel sunburst and a rolled lip.
        u = repeat(x,30)
        wave = y-24+5*cos(u*tau/30)
        color = mix(rgb, PETROL, .53+.32*cos(u*tau/30))
        color = mix(color, (14,177,165), .88*band(u,10))
        color = mix(color, HONEY, band(wave,1.55))
        color = mix(color, CREAM, band(hypot(u,wave-7),2.9))
        return mix(color, HONEY, band(y-10,1.4))
    assert key == 0x0BA5A0
    # A racing check between the two spun bands of the tool cup.
    color = shade(rgb,14*sin(tau*x/20))
    color = mix(color, CREAM if (int(x//10)+int((y-21)//10))%2 else PETROL,
                band(y-31,10))
    return mix(color, HONEY, band(abs(y-31)-13,1.6))


def bike(key, rgb, x, y):
    if key == 0x512934:
        # A saddle pad stitched in diamonds, with biscuit-coloured piping.
        u = min(abs(repeat(x+k*y,20)) for k in (-1,1))
        color = mix((26,37,56),(80,103,127),min(u/14,.57))
        color = mix(color,INK,band(y-54,14))
        color = mix(color, (230,129,52),band(y-47,2))
        return seam(color,x,y-41,6,CREAM)
    if key == 0xF15735:
        color = mix(rgb, RED,.48+.37*sin(tau*x/30))
        for off in (19,31,43):
            color = stripe(color,y-off+3*cos(tau*x/60),(167,30,35),CREAM if off==31 else HONEY)
        return color
    if key == 0xE6974D:
        # Six runs of staggered bands along the gum sidewall.
        v = x-.17*y
        color = mix(rgb, PETROL, band(v-42,28))
        for off,ink in ((20,HONEY),(31,CREAM),(42,CREAM),(53,CREAM),(64,HONEY)):
            color = mix(color,ink,band(v-off,3.3))
        return color
    if key == 0x39475A:
        return shade(rgb, 12*cos(tau*(x+.19*y)/12)-32*band(abs(y-32)-19,3))
    assert key == 0x132C52
    color = mix(rgb,HONEY,band(abs(y-32)-20,2))
    return mix(color,CREAM,band(abs(x-60)-.94*abs(y-32),4)*band(y-32,14))


def pattern(name, rgb):
    sample = {'garage':workbench,'garage-details':floor,'bicycle':bike}[name]
    key = int.from_bytes(rgb,'big')
    rng = Random(key)
    guard = (WIDTH-PERIOD)//2
    rows = []
    for j in range(HEIGHT):
        row = []
        for i in range(PERIOD):
            color = sample(key,rgb,i+.5,j+.5)
            if key in (0x713226,0x784132,0xA65F3E,0x512934):
                color = shade(color,rng.uniform(-8,8))
            row.append(bytes(max(0,min(255,5*round(c/5))) for c in color))
        rows.append(b''.join(row[-guard:]+row+row[:guard]))
    return rows
