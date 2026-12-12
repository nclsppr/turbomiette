"""Fixed coachwork in car millimetres. Wheels, lamps and riders stay independent."""
from math import cos, sin, pi, tau

from coachwork import bar, box, paint, solid


def bricabrac():
    iris = paint('Iris mudguards', '824DEB', .23)
    mint = paint('Mint inlay', '3FE5A8', .28)
    apricot = paint('Apricot studs', 'FFAE37', .24)
    lemon = paint('Vanilla pinstripe', 'FFF3BD', .31)

    # A toy arch has a broad, almost flat crown where the fender brick
    # clips in. Give the outer lip a rolled edge. The inner arc clears
    # the steering tyre even between the eight segments (84 mm minimum).
    crown = [(-91, 115), (-85, 156), (-67, 187), (-38, 192), (0, 194),
             (38, 192), (67, 187), (85, 156), (91, 115)]
    for s in (-1, 1):
        for axle in (-155, 155):
            rows = []
            for j, (u, h) in enumerate(crown):
                a = pi * (4 + 3*j) / 32
                x, z = -85*cos(a), 78 + 85*sin(a)
                section = [(x, 128, z), (x, 176, z),
                           (x*.86 + u*.14, 180, z*.86 + h*.14),
                           (x*.14 + u*.86, 180, z*.14 + h*.86),
                           (u, 174, h), (u, 128, h)]
                row = [(axle + px, s*width, height) for px, width, height in section]
                rows.append(row if s > 0 else row[::-1])
            solid('Snap-on arch', iris, rows)

        # Leave the centre of the bonnet for the number eight and run
        # the same two-colour moulded inserts between the wing studs.
        for x, length, height in [(176, 152, 187), (-222, 82, 286)]:
            box('Mint brick insert', mint, (x, 42*s, height), (length, 13, 3))
            box('Vanilla edge', lemon, (x, 52*s, height), (length, 4, 3))
        bar('Bumper stud', apricot, (275, 100*s, 98), (286, 100*s, 98), 13, 10)
        bar('Stud face', lemon, (285, 100*s, 98), (287, 100*s, 98), 7, 8)


def biscotte():
    chrome = paint('Polished bezels', 'D4EDF7', .22, .72)
    caramel = paint('Toasted orange', 'E56824', .28)
    amber = paint('Honey', 'FFB13D', .28)
    butter = paint('Butter', 'FFF2C9')
    navy = paint('Blue enamel', '20395A', .20)
    crust = paint('Baked crust', 'AD491E', .38)

    # The roof's flat central patch is 152 mm wide. Ease the ribbon
    # over the crown at either edge without lifting it above the number.
    def roof_band(name, mat, side, near, far, first, last):
        corners = [(first, near+3), (first+7, near), (last-9, near),
                   (last, near+3), (last-6, far), (first+8, far)]
        rows = [[(x, side*y, 355 + rise - max(0, y-76)/23) for x, y in corners]
                for rise in (-2, .95)]
        solid(name, mat, rows if side > 0 else rows[::-1])

    # The side of the parcel bay tapers 6 mm from the belt to the roof.
    # Layer the biscuit, crust and crumb as a miniature enamel badge.
    def badge(side):
        def stamp(name, mat, profile, offset, depth):
            rows = [[(x-43, side*(134 - (z+42)*6/79 + t), 268+z)
                     for x, z in profile] for t in (offset, offset + depth)]
            solid(name, mat, rows[::-1] if side > 0 else rows)

        disk = [(34*cos(i*tau/24), 34*sin(i*tau/24)) for i in range(24)]
        stamp('Bakery medallion rim', chrome, disk, -1.5, 4)
        stamp('Bakery medallion', navy, [(x*.932, z*.932) for x, z in disk], 2, 1.8)
        toast = [(-16,-19), (16,-19), (18,-17), (18,5), (22,9),
                 (22,15), (16,20), (7,22), (-7,22), (-16,20),
                 (-22,15), (-22,9), (-18,5), (-18,-17)]
        stamp('Biscotte crust', amber, toast, 3, 2.4)
        stamp('Biscotte crumb', butter, [(x*.79, z*.78) for x,z in toast], 5, 1.9)
        for s in (-1, 1):
            stamp('Eye', crust, [(s*7 + 2.2*cos(i*tau/8), 3 + 3*sin(i*tau/8))
                                 for i in range(8)], 6, 2)
            for i, length in enumerate([20, 30, 35]):
                a, b, h = 38, 38 + length, i*8 - 7
                profile = [(a,h-2), (b,h+1), (b+1,h+5), (a,h+3)]
                stamp('Bakery wings', caramel if i == 2 else amber,
                      [(s*x,z) for x,z in profile[::s]], -1, 3)
        stamp('Smile', crust, [(-7,-3), (-3,-7), (3,-7), (7,-3),
                               (5,-2), (2,-4), (-2,-4), (-5,-2)], 6, 2)

    for s in (-1,1):
        badge(s)
        roof_band('Orange roof stripe', caramel, s, 56, 73, -184, 96)
        roof_band('Honey roof stripe', amber, s, 78, 86, -170, 82)
        box('Bumper overrider', chrome, (281, s*76, 110), (18, 19, 47), 5)
        box('Overrider pad', navy, (290, s*76, 110), (5, 11, 33), 2)
        box('Rear overrider', chrome, (-286, s*71, 111), (15, 17, 40), 3)
        # Recessed amber turn signals above the fender, with a bright
        # metal ring around each headlight. Keep the centre clear.
        bar('Turn signal', amber, (270, 96*s, 139), (274, 96*s, 139), 6, 10)
        rows = []
        for x, radius in [(266, 21), (271, 21), (273, 19), (273, 16)]:
            rows.append([(x, 77*s + radius*cos(i*tau/20), 167 + radius*sin(i*tau/20))
                         for i in range(20)])
        solid('Lamp rim', chrome, rows, capped=False)
        for i in range(2):
            bar('Bonnet whisker', chrome, (275, s*14, 185-i*6),
                (274, s*(53-i*12), 189-i*6), 1.8, 6)

        box('Tailgate hinge', chrome, (-266, s*69, 317), (9, 21, 10), 2)

    # Park the single wiper low on the rear pane, clear of the race plaque.
    rubber = paint('Wiper rubber', '121D32', .68)
    bar('Wiper spindle', chrome, (-282, 38, 229), (-293, 38, 229), 7, 10)
    bar('Wiper arm', chrome, (-291, 38, 229), (-291, -26, 244), 2.8)
    bar('Wiper blade', rubber, (-288, -81, 247), (-288, 23, 241), 3.2)
    bar('Wiper knuckle', rubber, (-287, -26, 244), (-294, -26, 244), 4.5)

    bar('Winged badge rim', chrome, (272,0,184), (277,0,184), 15, 16)
    bar('Winged badge', navy, (276,0,184), (278,0,184), 12, 16)
    bar('Biscuit centre', amber, (277,0,184), (279,0,184), 7, 10)


def build(driver):
    if driver == 'malia':
        bricabrac()
    elif driver == 'papi':
        biscotte()
