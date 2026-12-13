"""Fixed castings for the three open cars in WorldArt's millimetre frame.

The wheel assemblies, race numbers, luminous lenses and bars on the base car
stay in place. All brightwork here shares the crew's metal palette.
"""
from math import cos, sin, tau

from coachwork import bar, box, paint, shell, solid


def collar(name, material, center, axis, sections, count=12):
    """Turn a radial profile around the axis of a lamp, intake or outlet."""
    from mathutils import Vector
    origin, normal = Vector(center), Vector(axis).normalized()
    u = normal.orthogonal().normalized()
    v = normal.cross(u)
    unit = [u*cos(i*tau/count)+v*sin(i*tau/count) for i in range(count)]
    solid(name, material, [[origin+normal*x+d*radius for d in unit]
                           for x, radius in sections], capped=False)


def tail_fittings(body, trim, chrome, lamp_x, height, spacing, plate_x):
    # WorldArt.addTailLights places the lenses beyond the tapered end of
    # the shell. Extend the body up to the backs of their dark bezels.
    # Each lens is 58 mm across. Narrow the backing on the buggy so the
    # original 77 mm plate is still the only overlap with its lamps.
    frame_width = min(85, 2*spacing-58)
    box('Number frame', trim, (plate_x+5, 0, 133), (13, frame_width, 43), 3)
    for s in (-1, 1):
        bar('Plate stud', chrome, (plate_x-2, s*31, 133), (plate_x-4, s*31, 133), 3.5, 6)
        solid('Lamp fairing', body, [
            [(lamp_x+dx, s*spacing+width*sin(i*tau/16), height+radius*cos(i*tau/16))
             for i in range(16)]
            for dx, width, radius in [(48, 31, 20), (11, 36, 23), (4, 34, 21)]])


def pop_roadster(chrome, deep):
    cyan = paint('Pop blue', '19D9F4')
    yellow = paint('Lemon', 'FFE43B')
    pink = paint('Bubblegum', 'FF299C')
    ocean = paint('Polarised blue', '367DA9', .23, .42)
    for s in (-1, 1):
        # The louvres follow the crown between the bonnet stripe and fender.
        for i in range(5):
            x = 155 + i*12
            y = s*(72 - i*1.6)
            z = 172.4 - i*2.7
            box('Louvre recess', deep, (x, y, z-1.6), (8, 29-i, 6), 2)
            bar('Louvre lip', cyan, (x-4, y-s*14, z+2), (x-4, y+s*14, z), 2, 6)

        # A stepped gold rim leaves the working white headlight exposed.
        collar('Lemon bezel', yellow, (250, 108*s, 163), (1, 0, 0),
               [(-14, 23), (-4, 24), (1, 22), (2, 19.7), (-5, 19.4)], 16)
        collar('Fog trim', pink, (268, s*92, 109), (1, 0, 0),
               [(-18, 12), (0, 14), (5, 12), (5, 8), (1, 7)], 14)
        bar('Fog well', deep, (267, s*92, 109), (270, s*92, 109), 8, 14)
        bar('Mirror glass', ocean, (-9, s*145, 229), (-13, s*145, 229), 9, 12)
        # Match the side plaque to the star helmet and rear roll hoop.
        bar('Sill piping', pink, (-59, s*134, 116), (52, s*134, 116), 4, 9)
        for x in (-57, 34):
            bar('Plaque screw', chrome, (x, 130*s, 156), (x, 134*s, 156), 3, 6)
        for height in (218, 311):
            bar('Hoop sleeve', pink, (-164-(height-185)*.059, s*88, height),
                (-164-(height-169)*.059, s*88, height+16), 12.6, 12)

    # The megaphone slopes up by 1:10 along the negative Y axis.
    mount = (-217, 67, 331)
    for distance in (9, 93):
        collar('Speaker band', yellow, mount, (0, -1, .1),
               [(distance-4, 21), (distance-2, 25), (distance+4, 25), (distance+6, 21)])
    collar('Flared bell band', pink, mount, (0, -1, .1),
           [(164, 31), (168, 36), (174, 38), (178, 36)], 20)
    bar('Megaphone end cap', pink, (-217, 65, 331), (-217, 73, 330), 18, 16)
    bar('Megaphone button', yellow, (-217, 72, 330), (-217, 76, 330), 10, 12)

    tail_fittings(cyan, pink, chrome, -249, 150, 91, -268)
    # Lola's helmet star, mounted between the horn mast and the roll hoop.
    # The medallion sits just below the optional luggage rack.
    badge = (-218, 0, 230)
    collar('Star bezel', chrome, badge, (-1, 0, 0),
           [(-8, 19), (-4, 24), (3, 24), (6, 21), (4, 19)], 20)
    bar('Star enamel', pink, (-227, 0, 230), (-209, 0, 230), 20, 20)
    points = [(r*sin(i*tau/10), r*cos(i*tau/10)) for i, r in enumerate([18, 8]*5)]
    solid('Pop star', yellow, [
        [(x, y*scale, 230+z*scale) for y, z in points]
        for x, scale in [(-225, 1), (-229, 1), (-231, .86)]])
    for s in (-1, 1):
        bar('Star wing', chrome, (-216, s*15, 231), (-167, s*88, 246), 5, 8)
        bar('Star piping', pink, (-216, s*15, 221), (-167, s*88, 236), 3, 7)


def piment_gt(chrome, deep):
    alloy = paint('Gunmetal', '435379', .23, .58)
    gold = paint('Brass', 'FFAE28', .23, .55)
    cherry = paint('Chilli red', 'FF4438')
    # Three ram tubes on the existing blower scoop, with dark recessed throats.
    box('Blower plate', alloy, (160, 0, 224), (17, 107, 35), 7)
    for y in (-34, 0, 34):
        collar('Velocity stack', chrome, (160, y, 224), (1, 0, 0),
               [(-22, 12), (-3, 14), (10, 17), (14, 16), (14, 13), (3, 11)], 14)
        bar('Intake throat', deep, (167, y, 224), (170, y, 224), 13, 14)
        bar('Intake vane', gold, (171, y-13, 224), (171, y+13, 224), 1.7, 6)
    bar('Belt pulley', alloy, (152, 0, 193), (173, 0, 193), 17, 14)
    bar('Pulley face', chrome, (173, 0, 193), (177, 0, 193), 12, 14)
    bar('Pulley nut', gold, (177, 0, 193), (181, 0, 193), 6, 6)
    for s in (-1, 1):
        box('Valve cover', cherry, (118, 47*s, 190), (74, 22, 23), 5)
        for x in (94, 110, 126, 142):
            box('Valve ribs', chrome, (x, 47*s, 200), (5, 20, 6), 1)
        # Tuck the pipes just inside the front wheel's steering envelope.
        for x in (8, 43, 78):
            end = (x-10, s*143, 119)
            direction = (-.56, s, -.15)
            collar('Side pipe', chrome, end, direction,
                   [(-20, 9), (-7, 13), (0, 15), (3, 14), (3, 11), (-3, 10)], 12)
            bar('Carbon outlet', deep, (end[0]+5, end[1]-s*9, 120),
                (end[0]+1, end[1]-s*2, 119), 10.6, 12)
        collar('Wing lamp', chrome, (254, 92*s, 138), (1, 0, 0),
               [(-24, 11), (-15, 20), (0, 24), (5, 23), (5, 20)], 16)
        bar('Lamp bracket', alloy, (241, 53*s, 129), (245, 90*s, 137), 6)
        bar('Roll hoop grip', cherry, (-169, 82*s, 259), (-171, 78*s, 321), 12, 12)

    tail_fittings(cherry, alloy, chrome, -264, 132, 88, -279)
    # The short swept spoiler from Rita's portrait curls into the shoulders
    # of the hot rod. The narrower Sprint uprights start at 81 mm on Apple.
    blade = [(-210, 214), (-217, 209), (-271, 217), (-276, 224),
             (-272, 228), (-221, 221), (-213, 219)]
    solid('Chilli tail', cherry, [
        [(x+sweep, y, z-drop) for x, z in blade]
        for y, sweep, drop in [(-79, 19, 32), (-75, 14, 13), (-66, 8, 3),
                               (-50, 0, 0), (50, 0, 0), (66, 8, 3),
                               (75, 14, 13), (79, 19, 32)]])
    for s in (-1, 1):
        bar('Wing post', alloy, (-228, s*56, 180), (-241, s*56, 216), 8)
        bar('Wing foot', chrome, (-228, s*56, 185), (-232, s*56, 195), 11)
    bar('Trailing edge', gold, (-273, -49, 226), (-273, 49, 226), 3)


def buggy(chrome, deep):
    lime = paint('Boulon green', 'B8ED27')
    orange = paint('Shock orange', 'FF8A28')
    blue = paint('Chassis', '163C6A')
    for s in (-1, 1):
        # Pressed wings arc above the suspension. Each crown clears the
        # 78 mm tyre, tapering back into the narrower nose and tail.
        for axle in (-1, 1):
            rings = []
            for x, mid, width, height in ((69, 84, 36, 149), (88, 98, 56, 166),
                                          (121, 106, 65, 184), (155, 110, 65, 190),
                                          (184, 114, 59, 184), (211, 125, 43, 163),
                                          (219, 128, 37, 151)):
                ring = [(x*axle, s*mid+width*cos(i*tau/12),
                         height+9*sin(i*tau/12)-13*cos(i*tau/12)**2) for i in range(12)]
                rings.append(ring)
            solid('Moulded mudguard', lime, rings[::axle])
            # The front spring sits higher to clear steering lock.
            def mount(z):
                return (axle*(130-(z-123)*.5), s*(105-(z-123)*.9), z)
            for i in range(3):
                h = 143 + 7*i if axle > 0 else 128 + 9*i
                bar('Damper coil', blue, mount(h), mount(h+4), 12 if axle > 0 else 16, 10)
            bar('Fender brace', blue, (axle*137, s*45, 136),
                (axle*137, s*91, 181), 6)
        # Connect the chrome crash bar to the tub with two swept wishbones.
        bar('Bumper mount', deep, (174, s*56, 115), (240, s*92, 115), 7)
        bar('Bumper return', chrome, (240, s*112, 115), (211, s*113, 155), 8)
        bar('Cage sleeve', orange, (-113, s*83, 329), (-69, s*83, 321), 10.8, 10)
        bar('Front cage sleeve', orange, (84, s*77, 228), (94, s*74, 193), 10.5, 10)
    box('Light bar', blue, (153, 0, 194), (22, 182, 14), 4)
    for y in (-77, -26, 26, 77):
        collar('Headlamp collar', orange, (173, y, 214), (1, 0, 0),
               [(-12, 18), (-6, 20), (2, 18), (2, 14), (-4, 14)], 12)
    box('Skid plate', blue, (221, 0, 96), (39, 93, 18), 6)
    for y in (-30, -10, 10, 30):
        box('Skid rib', chrome, (240, y, 95), (6, 6, 14), 1)

    tail_fittings(blue, orange, chrome, -230, 134, 65, -245)
    # A moulded bucket hugs the existing seat, clear of Gigi's turning head.
    shell('Bucket seat', blue, [(-93, -54, 46, 10, 175), (-94, -62, 55, 11, 199),
                                (-99, -68, 52, 12, 231), (-98, -74, 43, 9, 238)])
    for s in (-1, 1):
        box('Seat strap', orange, (-95, s*25, 212), (10, 13, 54), 3)
        box('Buckle', chrome, (-100, s*25, 218), (6, 19, 13), 2)
        box('Webbing', deep, (-103, s*25, 218), (2, 12, 5))
        bar('Cage stay', blue, (-117, s*83, 293), (-197, s*66, 154), 7)
        bar('Stay sleeve', orange, (-134, s*79, 264), (-149, s*76, 238), 9)
    # An exposed, finned engine between the rear mudguards.
    box('Motor', deep, (-162, 0, 175), (84, 92, 42), 7)
    for x in range(-194, -126, 11):
        bar('Cooling fin', chrome, (x, -40, 196), (x, 40, 196), 3, 6)
    for s in (-1, 1):
        box('Valve bank', orange, (-162, s*42, 191), (86, 14, 20), 3)
    for z in (170, 178, 186):
        bar('Cooling rib', blue, (-204, -30, z), (-204, 30, z), 2.5, 6)
    box('Vent mount', blue, (-222, 0, 98), (32, 101, 32), 3)


def build(driver):
    chrome = paint('Bright chrome', 'D4ECFC', .2, .75)
    deep = paint('Deep recess', '0F1E3B', .66)
    {'lola': pop_roadster, 'rita': piment_gt, 'gigi': buggy}[driver](chrome, deep)
