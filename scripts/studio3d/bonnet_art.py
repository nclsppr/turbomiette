"""Bonnet transfers, in car millimetres. All paint joins the Body enamel batch."""
from math import cos, sin, tau

from coachwork import mesh, paint
from helmet_paint import CREAM, LIVERIES


def transfer(name, material, surface, profile, lift=1):
    """Project the outline onto the coachwork, with the normal facing up."""
    points = [(x, y, surface(x, abs(y)) + lift) for x, y in profile]
    order = tuple(range(len(points)))
    if sum(x*b-y*a for (x, y), (a, b) in zip(profile, profile[1:] + profile[:1])) < 0:
        order = order[::-1]
    mesh(name, material, points, [order])


def roundel(mat, surface, x, y, r, lift, sides=16):
    transfer('Roundel', mat, surface, [(x+r*cos(tau*i/sides), y+r*sin(tau*i/sides))
                                      for i in range(sides)], lift)


def comet(ink, cyan, cream):
    def hood(x, y):
        return 186.8 - .17*(x-100) - .00044*(x-100)**2

    for s in (-1, 1):
        transfer('Stardust', cream, hood, [(54, 11*s), (113, 5*s), (111, 14*s)])
        transfer('Stardust', cyan, hood, [(69, 22*s), (114, 17*s), (100, 14*s)])
    roundel(ink, hood, 119, 0, 26, 1.6, 24)
    roundel(cream, hood, 119, 0, 23, 2.4, 24)
    for mat, r, h in [(ink, 21, 3.2), (paint('Star gold', 'FFCC29'), 15, 4)]:
        star = []
        for i in range(10):
            t = i*tau/10
            radius = r if i%2 == 0 else r*.49
            star.append((119+radius*cos(t), radius*sin(t)))
        transfer('Pop star', mat, hood, star, h)


def flames(ink, yellow, cream):
    def hood(x, y):
        return (169.35 - .182*(x-190) - .0011*(x-190)**2
                - .113*(y-30) - .0069*max(0, y-39)**2)

    # The outside tongue starts behind the inlet. Keep the centre
    # clear of the number one and the forward pair of lamps.
    border = [(154,56), (191,45), (181,36), (216,41), (198,31),
              (233,36), (252,47), (238,54), (215,59), (188,57)]
    fire = [(164,55), (200,44), (189,39), (224,44), (207,34),
            (232,38), (248,47), (235,53), (214,57), (190,55)]
    glint = [(192,51), (218,48), (210,46), (230,46), (239,48), (225,53)]
    for s in (-1, 1):
        for mat, points, height in [(ink, border, 1.5), (yellow, fire, 2.5), (cream, glint, 3.5)]:
            transfer('Pepper flames', mat, hood, [(x, y*s) for x, y in points], height)


def rally(ink, orange, cream):
    def nose(x, y):
        return 168.35 - .59*(x-190) - .0027*y*y

    for mat, radius, h in [(ink, 21, 1.4), (orange, 16, 2.3), (ink, 9, 3.2)]:
        roundel(mat, nose, 199, 0, radius, h, 6)
    roundel(cream, nose, 196, 2, 4, 4, 8)

    # Unroll a little racing flag across the centre rib of each wing.
    # Match the four stations and the first facet on either side of its peak.
    stations = [(121,106,65,193), (155,110,65,199), (184,114,59,193), (211,125,43,172)]

    def wing(x, y):
        x = abs(x)
        for left, right in zip(stations, stations[1:]):
            if x <= right[0]:
                f = (x-left[0])/(right[0]-left[0])
                mid, width, z = (a+(b-a)*f for a, b in zip(left[1:], right[1:]))
                return z - 8.91*abs(y-mid)/width

    for s in (-1, 1):
        for axle in (-1, 1):
            for i, (x0, x1) in enumerate([(124,139), (139,155), (155,170), (170,184), (188,196)]):
                for j in range(2):
                    mat = orange if i == 4 else cream if (i+j)%2 else ink
                    corners = []
                    for x, k in [(x0,j), (x1,j), (x1,j+1), (x0,j+1)]:
                        line = 110 + (x-155)*.14
                        corners.append((axle*x, s*(line+(k-1)*16)))
                    transfer('Pit checks', mat, wing, corners)


def bubbles(ink, cyan, cream):
    def hood(x, y):
        return 175 - .253*(x-160) - .00056*y*y - .00165*max(0, x-208)**2

    blue = paint('Lagoon', '2168DD')
    for x, y, r in [(182, 24, 10), (175, -27, 7), (223, -27, 10), (219, 23, 6), (199, -3, 24)]:
        roundel(ink, hood, x, y, r, 1.1, 20)
        roundel(blue, hood, x, y, r*.83, 1.9, 20)
        roundel(cyan, hood, x+r*.13, y-r*.04, r*.65, 2.7)
        roundel(cream, hood, x-r*.32, y+r*.28, r*.25, 3.5, 10)
    roundel(cream, hood, 204, 7, 2.8, 3.6, 8)


def royal(ink, gold, cream):
    def hood(x, y):
        # The applied centre stripe is 2.3 mm proud of the gold paint.
        if x >= 200:
            return 162.5 - .20*(x-200) - max(0, y-41)*.065
        return 173.1 - .2*(x-160) - max(0, y-20)*.21

    # A little shield between the scoops, the point continues the burgundy sash.
    for r, mat, h in [(1, ink, 1.4), (.89, gold, 2.3), (.75, ink, 3.2)]:
        shield = [(-24,-20), (-17,-27), (3,-25), (17,-16), (28,0),
                  (17,16), (3,25), (-17,27), (-24,20)]
        transfer('Escutcheon', mat, hood, [(161+x*r, y*r) for x, y in shield], h)
    transfer('Crown', gold, hood, [(151,-17), (156,-7), (147,0), (156,7),
                                  (151,17), (166,12), (166,-12)], 4.1)
    transfer('Coronet', cream, hood, [(168,-11), (168,11), (172,9), (172,-9)], 4.2)
    roundel(cream, hood, 160, 0, 3.4, 5, 4)
    for s in (-1, 1):
        for x, y, size in [(212, 44, 9), (227, 36, 6), (208, 61, 5)]:
            roundel(ink, hood, x, s*y, size, 1.4, 4)


def lightning(ink, pink, cream):
    def hood(x, y):
        return 149.2 - .25*(x-130) + .015*max(0, x-162)

    cyan = paint('Electric', '47F4FF')
    for s in (-1, 1):
        for mat, points, h in [
                (ink, [(116,53), (174,22), (168,41), (222,16), (146,67), (152,46), (116,76)], 1.4),
                (cyan, [(119,56), (167,30), (162,49), (191,34), (153,59), (158,36), (119,69)], 2.3),
                (cream, [(125,59), (154,43), (144,52), (125,65)], 3.2),
                (ink, [(130,86), (165,61), (156,80)], 1.4),
                (pink, [(139,81), (160,67), (154,77)], 2.3)]:
            transfer('Shortcut bolt', mat, hood, [(x, s*y) for x, y in points], h)


def bricks(_ink, mint, cream):
    def stud(x, y):
        return 199

    # Sixteen millimetre radius. Only four stud tops are free of the
    # number and Pampy's legs. Stamp hearts on Malia's side and paws on his.
    for x in (135.5, 216.5):
        heart = [(0,-12), (-5,-12), (-9,-9), (-10,-4), (-6,0),
                 (-10,4), (-9,9), (-5,12), (0,12), (12,0)]
        transfer('Heart', cream, stud, [(x+u, v-88) for u, v in heart])
        pad = [(-9,-7), (-4,-8), (2,-4), (3,0), (2,4), (-4,8), (-9,7), (-8,0)]
        transfer('Paw', mint, stud, [(x+u, 88+v) for u, v in pad])
        for u, v in [(2, 10), (8, 4), (8, -4), (2, -10)]:
            roundel(cream, stud, x+u, 88+v, 3.1, 1, 7)


def aviator(ink, honey, cream):
    def roof(x, y):
        return 355 - max(0, x-80)**2*.00074

    # The roof carries the van's number. Keep both the stripe and number
    # visible through a broken, winged ring, like the pilot's leather cap.
    navy = paint('Pilot blue', '1E4265')
    for s in (-1, 1):
        for i, y in enumerate((47, 37, 27)):
            end = -154+i*25
            band = [(end, y), (-44-i*5, y), (-50-i*5, y-7), (end+13, y-7)]
            transfer('Flight feathers', navy if i == 1 else honey, roof,
                     [(x, s*v) for x, v in band])
        for i in range(3):
            x = 74 + 17*i
            transfer('Biscuit chevron', ink if i == 1 else honey, roof,
                     [(x+u, s*y) for u, y in [(0,35), (10,35), (24,0), (14,0)]])
    for mat, inner, outer, height in [(navy, 44, 51, 1.1), (honey, 46, 48, 2)]:
        for start in (0, .5):
            angles = [tau*(start + .02 + .46*i/20) for i in range(21)]
            ring = [(r*cos(a), r*sin(a)) for r, arc in [(inner, angles), (outer, angles[::-1])]
                    for a in arc]
            transfer('Pilot roundel', mat, roof, ring, height)


def build(driver):
    dark, light = LIVERIES[driver]
    design = {'lola': comet, 'rita': flames, 'gigi': rally, 'bob': bubbles,
              'baron': royal, 'prune': lightning, 'malia': bricks, 'papi': aviator}
    design[driver](paint('Keyline', bytes(dark).hex()), paint('Accent', bytes(light).hex()),
                   paint('Ivory', bytes(CREAM).hex()))
