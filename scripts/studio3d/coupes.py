"""Fixed coachwork in car millimetres. +X nose, +Y left, +Z up."""
from math import copysign, cos, sin, tau

from coachwork import bar, box, paint, solid


def loft(name, mat, sections, power=.65, n=16, hollow=False):
    """Sweep rounded sections along X. Return the lip inside hollow bezels."""
    def rounded(v):
        return copysign(abs(v)**power, v)

    profile = [(rounded(cos(i*tau/n)), rounded(sin(i*tau/n))) for i in range(n)]
    rows = [[(x, y+u*width, z+v*height) for u, v in profile]
            for x, y, z, width, height in sections]
    if hollow:
        rows.append(rows[0])
    solid(name, mat, rows, capped=not hollow)


def glazing(driver, mat):
    # The A-pillars follow the four window rings in van.canopy. Keep their
    # centre lines on the original uprights, clear of the steering wheel.
    profile = {
        'bob': [(73, 109, 198), (59, 108, 247), (28, 103, 304), (-6, 92, 335)],
        'baron': [(50, 106, 201), (33, 103, 259), (8, 99, 309), (-19, 89, 339)],
        'prune': [(63, 105, 182), (40, 101, 228), (-2, 97, 292), (-36, 90, 335)]
    }[driver]
    for s in (-1, 1):
        for (x, y, z), (u, v, w) in zip(profile, profile[1:]):
            bar('Windscreen bead', mat, (x, s*y, z), (u, s*v, w), 4, 8)


def tail_rim(mat, x, y, z, lift=0):
    # Centres come from WorldArt.addTailLights. Clear the 58 x 34 mm lens.
    # Only the inboard edge needs extra depth on Bob's rounded hatch.
    sections = [(-10, 31, 19), (-8, 35, 22), (9, 36, 23), (3, 29, 18), (-8, 29, 18)]
    ring = [(cos(i*tau/20), sin(i*tau/20)) for i in range(20)]
    rows = [[(x+dx-lift*max(0, -copysign(1, y)*u)**2, y+u*w, z+v*h)
             for u, v in ring] for dx, w, h in sections]
    solid('Rolled tail rim', mat, rows + [rows[0]], capped=False)


def bubble():
    aqua = paint('Lagoon', '00BFEA', .23, .16)
    blue = paint('Blueberry', '295CF5', .24, .12)
    ivory = paint('Chantilly', 'FFF8DB')
    dark = paint('Deep water', '0F2042', .43)
    nickel = paint('Satin nickel', 'BEDAF0', .23, .70)
    glazing('bob', blue)

    # Blend the old separate bumper into a smiling front apron. Its oblong
    # opening sits just proud of the blue bumper, below the headlamps.
    loft('Apron', aqua, [(224, 0, 111, 105, 37), (241, 0, 109, 116, 35),
                         (259, 0, 106, 98, 31), (267, 0, 106, 82, 24)])
    loft('Mouth', dark, [(264, 0, 106, 76, 19), (269, 0, 106, 71, 16),
                         (270, 0, 106, 65, 14)], .74)
    for h in (101, 109):
        bar('Intake slat', blue, (270, -56, h), (270, 56, h), 1.8)
    for s in (-1, 1):
        y = 73*s
        loft('Teardrop nacelle', aqua, [(154, y, 157, 36, 21), (208, y, 149, 33, 22),
                                         (233, y, 141, 41, 28), (242, y, 144, 36, 21)], .93)
        loft('Lamp gasket', dark, [(236, y, 146, 36, 21), (244, y, 146, 36, 20),
                                   (247, y, 146, 32, 17), (247, y, 146, 27, 12),
                                   (235, y, 146, 28, 13)], .95, hollow=True)
        loft('Bright rim', nickel, [(244, y, 146, 35, 18), (247, y, 146, 33, 18),
                                    (248, y, 146, 31, 16), (247, y, 146, 28, 14),
                                    (244, y, 146, 29, 15)], .95, hollow=True)
        loft('Surfboard sill', blue, [(-73, 120*s, 101, 14, 14), (-55, 125*s, 97, 23, 18),
                                      (51, 125*s, 97, 22, 18), (69, 120*s, 100, 14, 13)])
        bar('Pearl piping', ivory, (-55, 147*s, 98), (55, 146*s, 98), 3)
        bar('Recessed handle', blue, (-11, 113*s, 202), (-11, 130*s, 202), 9, 12)
        bar('Chrome pull', nickel, (-24, 132*s, 204), (2, 132*s, 204), 3)
    # A short, rolled edge above the hatch and a painted rear valance.
    loft('Hatch peak', blue, [(-198, 0, 316, 74, 3), (-191, 0, 317, 94, 8),
                               (-161, 0, 318, 84, 11), (-141, 0, 322, 70, 5)])
    bar('Hatch peak seam', ivory, (-197, -72, 320), (-197, 72, 320), 3)
    # Three enamel bubbles follow the slope of the peak, echoed in the pull.
    for x, y, radius in [(-180, -25, 8), (-174, -1, 12), (-182, 22, 6)]:
        z = 325 + (x+191)*4/30
        bar('Bubble', aqua, (x, y, z-4), (x-.7, y, z+1.25), radius, 14)
        bar('Glint', ivory, (x-2, y+2, z), (x-2, y+2, z+1.9), radius*.27, 8)
    loft('Tailgate', aqua, [(-262, 0, 134, 41, 22), (-247, 0, 134, 48, 27)], .36)
    loft('Hatch pull', blue, [(-261, 0, 164, 26, 6), (-255, 0, 165, 34, 10),
                              (-244, 0, 166, 40, 14)], .84)
    for y, z, radius in [(-15, 164, 4), (0, 165, 5), (14, 164, 3)]:
        bar('Pearl', ivory, (-260, y, z), (-263, y, z), radius, 10)
    for s in (-1, 1):
        tail_rim(nickel, -242, 90*s, 157, lift=6)
        bar('Bumper guard', blue, (-253, 110*s, 104), (-263, 49*s, 104), 9)
        bar('Bumper bead', ivory, (-261, 106*s, 106), (-271, 49*s, 106), 3)


def butter():
    yellow = paint('Buttercup', 'FFE43B', .21, .16)
    red = paint('Cassis', '8F315F', .23, .16)
    gold = paint('Brass', 'EDC369', .24, .68)
    dark = paint('Plum lacquer', '2A1935', .32)
    glazing('baron', yellow)

    # Low GT lip bridges the two fenders. Leave the existing twin grille
    # bars in front of this moulding and frame each lamp in rolled brass.
    loft('Chin', yellow, [(235, 0, 111, 122, 34), (266, 0, 107, 111, 29),
                          (278, 0, 106, 99, 24), (282, 0, 103, 84, 20)])
    loft('Front lip', red, [(238, 0, 79, 117, 6), (272, 0, 81, 113, 7),
                            (286, 0, 87, 85, 5)])
    for s in (-1, 1):
        y = 117*s
        loft('Fender crest', yellow, [(156, y, 169, 31, 14), (195, y, 169, 33, 19),
                                      (220, y, 161, 30, 28), (236, y, 159, 24, 27)], .96)
        loft('Headlamp collar', gold, [(225, y, 160, 24, 28), (237, y, 160, 24, 28),
                                       (244, y, 160, 22, 26), (247, y, 160, 17, 21),
                                       (234, y, 160, 16, 20)], 1, 20, hollow=True)
        loft('Cooling port', dark, [(273, 90*s, 105, 13, 14), (281, 90*s, 106, 11, 12),
                                    (283, 90*s, 106, 9, 10)], 1, 12)
        # A scalloped waist and a thin bright kick strip between the wheels.
        loft('Sill', red, [(-75, 120*s, 106, 15, 20), (-52, 126*s, 101, 21, 21),
                            (48, 126*s, 98, 21, 16), (69, 120*s, 99, 15, 14)])
        bar('Gold kick', gold, (-54, 146*s, 106), (51, 146*s, 103), 3)
        # Paired louvres emerge from the curved bonnet either side of the
        # original maroon stripe. Their leading edges slope down to the nose.
        loft('Ram scoop', yellow, [(130, s*58, 167, 14, 10), (154, s*58, 169, 23, 15),
                                    (181, s*58, 165, 21, 14), (197, s*58, 161, 17, 10)])
        loft('Scoop opening', dark, [(193, s*58, 164, 15, 6), (198, s*58, 165, 13, 5)], .6, 12)
        bar('Wing strut', yellow, (-211, s*87, 159), (-230, s*87, 234), 9)
        bar('Wing insert', gold, (-217, s*94, 179), (-229, s*94, 230), 4)
        tail_rim(gold, -258, 100*s, 142)
        loft('Tailpipe', gold, [(-271, s*67, 105, 11, 8), (-268, s*67, 105, 13, 10),
                                (-240, s*67, 105, 13, 10), (-240, s*67, 105, 9, 6),
                                (-271, s*67, 105, 9, 6)], .8, 12, hollow=True)
        loft('Tailpipe throat', dark, [(-269, s*67, 105, 10, 7), (-259, s*67, 105, 10, 7)], .8, 12)
    loft('Ducktail', yellow, [(-268, 0, 241, 118, 5), (-260, 0, 239, 127, 10),
                              (-223, 0, 234, 123, 10), (-202, 0, 231, 110, 4)], .48)
    bar('Ducktail piping', red, (-266, -109, 245), (-266, 109, 245), 4)
    # The crown follows the camber of the wing and reads from overhead.
    crown = [(-248, -22), (-228, -29), (-237, -12), (-224, 0),
             (-237, 12), (-228, 29), (-248, 22)]
    solid('Royal crest', red, [[(x, y, h-(x+260)*5/37) for x, y in crown]
                               for h in (245, 250.5)])
    bar('Crown band', red, (-253, -21, 249), (-253, 21, 249), 2)
    loft('Tail panel', yellow, [(-272, 0, 139, 55, 32), (-258, 0, 140, 77, 43),
                                (-229, 0, 144, 123, 53)])


def wedge():
    pink = paint('Orchid', 'D64AF4', .23, .18)
    violet = paint('Aubergine', '582197', .25, .16)
    lime = paint('Acid', 'B8ED27', .3)
    dark = paint('Inlet', '17162D', .54)
    cyan = paint('Ice blue', '6CEAFF', .23, .18)
    glazing('prune', pink)

    loft('Nose', pink, [(237, 0, 107, 123, 22), (266, 0, 104, 134, 20),
                        (285, 0, 102, 122, 15)], .32)
    loft('Splitter', dark, [(232, 0, 80, 124, 6), (277, 0, 81, 142, 6),
                            (292, 0, 83, 131, 3)], .34)
    for s in (-1, 1):
        # The chassis originally ends short of the lights. Bring the pods
        # up beneath the luminous inserts and recess their outer edges.
        loft('Pop-up base', violet, [(181, s*77, 128, 19, 9), (201, s*77, 132, 18, 13),
                                     (218, s*80, 130, 31, 11),
                                     (240, s*81, 126, 43, 11), (249, s*81, 125, 40, 8)], .34)
        box('Nose duct', dark, (284, s*70, 102), (7, 91, 20), 3)
        box('Duct glint', cyan, (288, s*70, 107), (3, 73, 3), 1)
        # Side intake sits between the wheels and ahead of the race disc.
        loft('Hip blade', violet, [(-72, s*128, 105, 22, 20), (-48, s*132, 109, 28, 33),
                                   (57, s*130, 107, 22, 30), (69, s*127, 96, 17, 19)], .35)
        loft('Side duct', dark, [(-44, s*158, 115, 3, 20), (-35, s*159, 116, 4, 18),
                                 (45, s*153, 114, 3, 11)], .45, 12)
        bar('Skirt', lime, (-56, s*153, 92), (58, s*146, 89), 3)
        bar('Mirror stalk', violet, (31, s*92, 206), (50, s*134, 228), 5)
        loft('Mirror', pink, [(36, s*138, 229, 14, 10), (53, s*138, 229, 18, 12),
                               (68, s*138, 230, 9, 7)], .78, 12)
        # Airfoil remains visible between the two pink wing fences.
        box('Wing shoulder', pink, (-242, s*143, 301), (106, 53, 6), 2)
        box('Wing pinstripe', lime, (-242, s*104, 301), (109, 9, 4), 1)
        box('Wing fin', pink, (-241, s*177, 293), (87, 5, 39), 2)
        bar('Wing brace', violet, (-222, s*105, 173), (-240, s*139, 289), 6)
        tail_rim(dark, -281, s*105, 143)
        for x, y, z in [(-264, 87, 82), (-264, 52, 82)]:
            box('Diffuser vane', dark, (x, s*y, z), (53, 8, 28), 2)
    # Prune's shortcut arrows point towards the nose across the cyan wing.
    for x, tint in [(-267, violet), (-241, pink), (-215, violet)]:
        chevron = [(x+3, -50), (x+21, 0), (x+3, 50), (x-10, 50), (x+8, 0), (x-10, -50)]
        solid('Shortcut arrow', tint, [[(u, v, z) for u, v in chevron]
                                       for z in (301, 304)])
    loft('Rear fascia', violet, [(-289, 0, 136, 69, 36), (-277, 0, 139, 108, 46),
                                 (-238, 0, 143, 136, 55)], .36)
    loft('Vent', dark, [(-292, 0, 162, 51, 6), (-285, 0, 162, 59, 10)], .4, 12)
    for s in (-1, 1):
        for i in range(3):
            y = s*(11+14*i)
            bar('Vent slat', lime if i == 0 else cyan, (-292, y-3*s, 159), (-292, y+3*s, 165), 2, 6)
    bar('Wing edge', violet, (-300, -168, 295), (-300, 168, 295), 4)


def build(driver):
    {'bob': bubble, 'prune': wedge, 'baron': butter}[driver]()
