"""Continuous, hand-designed paint strips for the three outdoor play sets."""
from math import atan2, cos, sin, hypot, tau
from random import Random

import pier_paint
from leaf_paint import WIDTH, HEIGHT, PERIOD
from toy_paint import mix, shade


def line(distance, radius=1):
    return max(0, min(1, radius+.5-abs(distance)))


def sun_buttons():
    """Three 64 px cotton faces in the top margin of the woodland atlas."""
    chocolate, cream = (66,27,37), (255,253,214)

    def pixel(face,x,y):
        r = hypot(x,y)
        light = min(1,max(0,(y+14)*.018+(r/25)**3*.66))
        c = mix((255,232,113),(250,149,43),light)
        stitch = line(r-20.4,.87) * line(cos(10*atan2(y,x)),.22)
        c = mix(c,cream,stitch)
        # A pair of reflections, a wink or a pair of laughing eyes.
        for side in (-1,1):
            u = x-8*side
            c = mix(c,(249,99,76),.84*line(hypot((u-3.5*side)*.73,y-4),2.45))
            if face==2 or (face==1 and side>0):
                c = mix(c,chocolate,line(y+3.6-.19*u*u,1.5)*line(u,3.5))
            else:
                c = mix(c,chocolate,line(hypot(u,(y+2)*.76),3.35))
                c = mix(c,cream,line(hypot(u+1,y+3.6),1.12))
        if face==2:
            c = mix(c,chocolate,line(hypot(x,(y-5)*.95),4.5)*line(y-8.7,4))
            c = mix(c,(255,121,110),line(hypot(x,(y-8.1)*1.6),2.66))
        else:
            c = mix(c,chocolate,line(y-7.8+.105*x*x,1.23)*line(x,4.1))
        return bytes(round(k) for k in c)

    for y in range(64):
        yield b''.join(pixel(face,x-31.5,y-31.5) for face in range(3) for x in range(64))


def stitch(x, y, width=6):
    # Each pair of slanted loops shares one valley.
    v = (y-abs(x%width-width/2)*.78) % 5
    return line(v-2.1, .95)-line(v-.65, .64)


def crystal(x, y):
    return max(line(x, .94)*line(y, 6.4), line(y, .94)*line(x, 6.4),
               line(abs(y)-abs(x), 1)*line(hypot(x,y), 5))


def skating(key, rgb, x, y):
    snow, frost, gold = (255,244,214), (100,206,228), (255,187,60)
    if key == 0xFFF9E9:
        # The toe is at the wrap seam. Outline the quarters and punch
        # a row of stitches parallel to the welt.
        toe = min(x, PERIOD-x)
        edge = 47+4*cos(tau*x/60)
        color = mix(rgb, (151,212,246), .51*line(y-edge, 3.3))
        color = mix(color, (36,125,176), line(y-edge+3.4, .83))
        color = mix(color, snow, line(y-edge, .76)*line(x%6-3, 1.75))
        # Two tapered blue feathers join each ankle badge to the laces.
        feather = 21+5*sin((toe-16)*tau/46)
        for shift, ink in [(0,(29,112,177)),(5,(77,192,216))]:
            width = max(0,min(2.5,(toe-13-shift)*.2))
            if 13+shift < toe < 37:
                color = mix(color, ink, line(y-feather-shift,width))
        color = mix(color, (70,168,203), crystal((toe-50)*1.5,(y-26)*1.38))
        color = mix(color, (255,175,46), line(hypot(toe-25,y-35),1.74))
        return color
    if key == 0x0C5482:
        color = shade(rgb, 11*cos(tau*x/6))
        return mix(color, frost, .82*line(min(x,PERIOD-x)-8)*line(y%6-3,1.9))
    if key == 0xA7E4F9:
        color = shade(rgb, 13*cos(tau*x/20-y*.16))
        return mix(color, (36,126,174), .78*line(y-47)*line(x%5-2.5,1.5))
    if key == 0xFFF3CF:
        # Four ribs per swatch on both pairs of turned-back cuffs.
        crease = cos(tau*x/30)
        color = shade(rgb, 9*crease+3*stitch(x,y)-6)
        return mix(color, (184,123,76), max(0,-crease)**4*.27)
    if key == 0xE72444:
        # Preserve the sculpted snowflake in the centre of the mitten.
        color = shade(rgb, 10*stitch(x,y)-6*cos(tau*x/6))
        v = abs(x%24-12)*.41
        color = mix(color, snow, line(y-42-v,1.23))
        color = mix(color, gold, line(y-52,.84))
        color = mix(color, snow, line(hypot((x%24-12)*.7,y-47.2),1.38))
        color = mix(color, snow, line(y-9)*line(x%10-5,3))
        return mix(color, snow, line(hypot((abs(x-60)-36)*.62,y-32),1.52))
    assert key == 0x0CA6AD
    # Stockinette with a contrasting diamond border along both selvedges.
    color = shade(rgb, 12*stitch(x,y)-6*cos(tau*x/6))
    edge = min(x%60,60-x%60)
    color = mix(color, (3,84,117), .82*line(edge-13,6))
    color = mix(color, (130,244,200), line(edge-20))
    color = mix(color, snow, line(abs(edge-13)+abs(y%14-7)-5,1.25))
    return mix(color, (171,248,214), line(abs(edge-30)-3.2-2*cos(y*tau/22),1.1))


def beach(key, rgb, x, y, grain):
    if key in (pier_paint.PINE, pier_paint.STAMPS):
        return pier_paint.paint(key, x, y, grain)
    if key == 0x1957C4:
        # Each quarter of the bucket frames one of the modelled animals
        # or sailing boats. Let the water lap below their silhouettes.
        wave = 50+1.55*sin(tau*x/40)+.85*sin(tau*x/24)
        u = min(x,PERIOD-x)
        color = shade(rgb, 14*cos(tau*x/60)+6-y*.28)
        color = mix(color, (11,159,204), (y-wave+2)/7)
        color = mix(color, (12,94,177), (y-55)/7)
        color = mix(color, (141,249,238), line(y-wave,1.1))
        # The seam runs under the mast and the animals' faces. Keep the
        # small flecks out in the gaps between neighbouring emblems.
        color = mix(color, (97,209,232), line(hypot(u-50,y-30),1.4))
        color = mix(color, (255,217,86), line(abs(u-44)+abs(y-17)*.78,2.35))
        return mix(color, (146,228,222), line(x%10-5,2.9)*line(y-57,.8))
    if key == 0xF8BA61:
        # Turned beech, with the grain running along the handle.
        u = x+1.9*sin(tau*x/30+y*.09)+.8*sin(tau*x/40-y*.16)
        color = shade(rgb, 9*sin(tau*u/15)+5*sin(tau*u/6)+grain*4)
        return mix(color, (162,67,25), .46*line(u%24-9,.72))
    assert key in (0xE9A353,0xF2B864)
    # Distinct sand strata left by the mould. The base remains damp.
    level = y+1.68*sin(tau*x/60)+.86*cos(tau*x/24+y*.2)
    color = mix(rgb, (163,83,35), (level-43)/48)
    color = shade(color, grain*7+2*sin(level*.52)+4*cos(tau*x/40+level*.35))
    if key == 0xE9A353:
        # A short course of staggered bricks pressed under the mould.
        joint = abs((x+(10 if y>45 else 0))%20-10)
        seam = min(abs(y-h) for h in (38,45,52))
        if 38<y<52:
            seam = min(seam,joint)
        color = mix(color, (165,87,34), .49*line(seam,.86))
        color = mix(color, (255,212,151), .5*line(seam-1.5,.85))
        color = mix(color, (255,225,165), .75*line(y-7)*line(x%15-7.5,5))
    if grain < -.966:
        return mix(color, (128,65,26), .35)
    if grain > .962:
        return mix(color, (255,242,189), .54)
    return color


def picnic(key, rgb, x, y, grain):
    if key in (0xCF2333,0xF4B217,0x95BE32):
        # Sun-warmed shoulders, narrow streaks of blush, scattered lenticels.
        t = tau*x/PERIOD+.033*cos(y*.24)
        warmth = .32+.33*sin(t)+.12*cos(3*t)+.046*sin(17*t)+.025*cos(29*t)
        tone = (255,145,56) if key==0xCF2333 else (249,91,44)
        skin = mix(rgb, tone, warmth*max(0,1-abs(y-27)/26)*(.52 if key==0x95BE32 else .83))
        color = shade(skin, grain*2.6+4*cos(t*4)-max(0,y-36)*1.03)
        if grain > .976 and 13<y<48:
            return mix(color, (255,238,167), .53)
        return color
    if key == 0xE89532:
        # Toasted crust gets darker towards the underside and the heels.
        top = sin(tau*x/PERIOD)
        color = mix(rgb, (152,60,18), .24*(1-top)+.45*(abs(y-32)/32)**4)
        color = shade(color, grain*8+6*cos(y*.88+top*4))
        flour = (255,224,165)
        if grain>.90:
            color = mix(color, flour, .31+.12*top)
        for k in range(5):
            cut = y-10.25-10.9*k+3.44*cos(tau*x/PERIOD)
            if top>.32:
                color = mix(color, (152,57,8), .58*line(abs(cut)-2,.82))
                color = mix(color, flour, .6*line(cut,1.32))
        return color
    if key == 0xFFF0C9:
        # Red blanket stitch and a thin gold thread along the folded bow.
        u = abs(x%60-30)
        color = shade(rgb, 9*sin(tau*x/20)+4*grain)
        color = mix(color, (227,61,67), line(u-20,2.4))
        color = mix(color, (253,166,48), line(u-15))
        return mix(color, (243,74,81), line(hypot(u-6,y%10-5),1.74))
    assert key == 0xCC233E
    # Enamelled flask. Leave room between the two gold rings for the
    # raised daisies and put a scallop on either side.
    color = shade(rgb, 12*cos(tau*x/40)-8*sin(tau*x/60))
    wave = 2.3*cos(tau*x/24)
    for height in (10+wave,35-wave):
        color = mix(color, (255,227,146), line(y-height,1.2))
    color = mix(color, (255,249,220), line(hypot(x%24-12,y-12),2.15))
    return mix(color, (255,213,116), line(abs(x%20-10)*.62+abs(y-50),2.8))


def pattern(name, rgb):
    key = int.from_bytes(rgb, 'big')
    rng = Random(key)

    def sample(x, y):
        if name == 'skates':
            color = skating(key, rgb, x, y)
        elif name == 'sandbox':
            color = beach(key, rgb, x, y, rng.uniform(-1,1))
        else:
            assert name == 'picnic'
            color = picnic(key, rgb, x, y, rng.uniform(-1,1))
        return bytes(max(0,min(255,round(c))) for c in color)

    rows = []
    for y in range(HEIGHT):
        pixels = [sample(x+.5,y+.5) for x in range(PERIOD)]
        guard = (WIDTH-PERIOD)//2
        rows.append(b''.join(pixels[-guard:]+pixels+pixels[:guard]))
    return rows
