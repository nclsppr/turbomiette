"""Tartines en cavale. Static relief around the playable table, KitchenLayout mm."""
from math import cos, sin, pi
from pathlib import Path
import sys
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from outdoor_mesh import Set, X, Y, Z, ring, soft_rectangle, angles
from dining_chairs import add_chairs

room = Set('kitchen-furniture')
# The wall faces the table. X runs along the countertop. Height zero is
# the tabletop, 750 mm above the tiles, as in KitchenScene.makeFittedKitchen.
front = -Y
cream, wheat, honey, hazel = 0xFFF2D2, 0xFFDA83, 0xE99741, 0x945137
berry, cherry, coral = 0xA52447, 0xF13A51, 0xFF7672
ink, ocean, lagoon, mint = 0x172C53, 0x17519B, 0x168DAB, 0x82E3C4
pine, leaf, lime = 0x0E675C, 0x43AA60, 0xAAD744
brass, brass_light, copper = 0xD6843C, 0xFFCB64, 0xB85030
steel = 0xAFC9D0
emissive = set()


def point(x, y, z):
    return Vector((x, y, z))


def enamel(rgb):
    return (rgb, .35, 0)


def plate(color, x, y, z, w, h, r=0, depth=0, steps=2):
    """Rounded rectangle facing the driver. y denotes its visible face."""
    path = (soft_rectangle(w/2, h/2, r, steps) if r else
            [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)])
    edge = [point(x+u, y, z+v) for u, v in path]
    room.tile(color, edge)
    if depth:
        rear = [v+Y*depth for v in edge]
        room.tile(color, rear[::-1])
        for i in range(len(edge)):
            room.tile(color, [rear[i-1], rear[i], edge[i], edge[i-1]])


def disc(color, x, y, z, w, h, n=16):
    room.tile(color, ring(point(x, y, z), X*w, Z*h, n))


def landscape():
    # A layered paper garden behind the real window bars. Keep the relief
    # between the original glass (3085) and the crossbars (3067.5).
    def lit(rgb):
        swatch = (rgb, .34, 0)
        emissive.add(swatch)
        return swatch

    sky, sun, cloud = map(lit, (0x49AEEC, 0xFFDA64, 0xFFF1CE))
    plate(sky, 250, 3083, 1150, 1040, 790)
    disc(lit(0xFFC073), 499, 3082, 1312, 102, 102, 32)
    disc(sun, 499, 3081, 1312, 87, 87, 32)
    for x, z, scale in [(34, 1315, 1), (434, 1228, .59), (638, 1390, .45)]:
        for i, (u, v, w, h) in enumerate([(-70, 0, 67, 31), (-13, 16, 60, 52),
                                           (61, 6, 58, 35), (0, -10, 137, 19)]):
            disc(cloud, x+u*scale, 3080-i*.55, z+v*scale, w*scale, h*scale, 18)
    for i, (color, level, amp, freq) in enumerate([
        (0x509AB5, 1045, 59, .009), (0x3BA99C, 989, 46, .007), (0x9CBF51, 913, 45, .009)
    ]):
        points = [point(x, 3078-i, level+amp*sin(x*freq+i*3)) for x in range(770, -271, -20)]
        room.tile(lit(color), [point(-270, 3078-i, 755), point(770, 3078-i, 755)]+points)
    for x, z, w in [(50, 928, 91), (116, 911, 54), (546, 959, 77)]:
        plate(cloud, x, 3075, z, w, 56)
        room.tile(lit(0xDE5943), [point(x-w*.63, 3074, z+26), point(x+w*.63, 3074, z+26),
                                  point(x, 3074, z+64)])
        plate(lit(0x376579), x, 3073, z-9, w*.19, 34)
    for i, (x, z, r) in enumerate([(-141, 963, 125), (410, 899, 90), (673, 975, 94),
                                    (198, 871, 58), (305, 861, 63)]):
        plate(lit(0x75564E), x, 3073, (z+755)/2, r*.22, z-755)
        disc(lit(0x288362), x, 3072, z, r, r*1.13)
        disc(lit(0x71BA59), x-r*.15, 3071, z+r*.3, r*.83, r*.82)
        for a in range(3):
            disc(lit(0xFFA239), x+r*.56*cos(a*2+i), 3070, z+r*(.23+.54*sin(a*2+i)),
                 r*.113, r*.113, 8)


def curtains():
    # Deep wooden reveals frame the existing wall, leaving the mullions visible.
    for side in [-1, 1]:
        plate(hazel, 250+side*548, 3041, 1150, 60, 882, 6, 74)
        plate(honey, 250+side*543, 3035, 1150, 48, 884, 5, 12)
        plate(wheat, 250+side*525, 3031, 1150, 8, 874)
    plate(honey, 250, 3027, 716, 1160, 59, 8, 78)
    plate(wheat, 250, 3020, 732, 1138, 14, 6, 14)
    plate(cream, 250, 3021, 1148, 1057, 39, 4, 49)
    plate(cream, 250, 3013, 1150, 38, 810, 4, 56)
    plate(honey, 250, 3007, 1150, 8, 782)
    plate(hazel, 250, 2995, 671, 1280, 34, 10, 115)
    plate(wheat, 250, 2991, 691, 1284, 21, 8, 98)
    room.lathe(enamel(brass), (250, 2988, 1598), [(13, -694), (13, 694)], 10, X)
    for side in [-1, 1]:
        room.bead(enamel(brass_light), (250+side*688, 2988, 1598), (31, 31, 42), 10, 5, X)
        # Five converging folds, drawn together by the woven tie.
        levels = [(747, 207), (1015, 101), (1090, 99), (1306, 167), (1593, 249)]
        def fabric(i, row):
            z, width = levels[row]
            return point(250+side*(606-width*i/20), 2980+15*cos(i*pi/2),
                         z+(7*cos(i*pi/2) if not row else 0))
        for j in range(4):
            for i in range(20):
                fold = [fabric(i, j), fabric(i+1, j), fabric(i+1, j+1), fabric(i, j+1)]
                color = [cherry, coral, cherry, berry][i % 4] if i % 4 else cream
                room.tile(color, fold[::(-side)])
                room.tile(color, fold[::side])
        plate(honey, 250+side*557, 2953, 1050, 125, 48, 12, 50)
        plate(wheat, 250+side*557, 2950, 1054, 123, 23, 7)
        room.bead(cream, (250+side*544, 2944, 1047), (19, 14, 19), 9, 4)
    # Scalloped valance and a line of cream piping.
    for i in range(11):
        x = 250+(i-5)*110
        col = (cherry, cream)[i % 2]
        edge = [point(x+55*cos(a), 2937, 1529+54*sin(a)) for a in [pi+j*pi/10 for j in range(11)]]
        room.tile(col, edge+[point(x+55, 2937, 1592), point(x-55, 2937, 1592)])
        room.cord(wheat, edge, 5, 5, Y)
    plate(berry, 250, 2931, 1590, 1210, 22, 9, 69)
    plate(cream, 250, 2926, 1596, 1207, 6)


def windowsill():
    # Basil in a little glazed pot. The foot stays on the existing ledge.
    p = point(542, 3036, 701)
    room.lathe(enamel(lagoon), p, [(36, 0), (48, 63), (54, 65), (54, 78), (43, 79)], 15)
    room.lathe(enamel(cream), p, [(46, 47), (47, 54)], 15)
    room.lathe(hazel, p, [(46, 74), (0, 74)], 15)
    for j in range(5):
        a = j*2.4
        stem = p + Z*72
        end = p + Z*(149+19*j) + (X*cos(a)+Y*sin(a))*(42-6*j)
        room.cord(pine, [stem, end], 3.3, 5, Y)
        for k in range(3):
            v = a+2*k
            u = X*cos(v)+Y*sin(v)
            middle = end + u*27 - Z*(10*k-5)
            normal = Z.cross(u)
            edge = [middle+(u+Z*.62)*(39*cos(t)) + normal*(22*sin(t)) for t in angles(8)]
            room.loft([pine, leaf, lime][(j+k) % 3], [[middle-Z*6], edge, [middle+Z*11]])
    # The neck follows the 270 × 150 mm tap already on the sink.
    room.lathe(enamel(steel), (250, 3130, 150), [(39, 0), (38, 14), (24, 23),
               (18, 44), (18, 122), (14, 132)], 12)
    room.cord(enamel(steel), [(250, 3130, 275), (250, 3130, 403), (250, 3126, 416),
                               (250, 3113, 420), (250, 2997, 420), (250, 2984, 416),
                               (250, 2980, 403), (250, 2980, 380)], 16, 10, X)
    room.lathe(enamel(ink), (250, 2980, 368), [(0, 0), (21, 0), (21, 16), (15, 21)], 10)
    for i, color in [(-1, cherry), (1, lagoon)]:
        room.lathe(enamel(steel), (250, 3130, 216), [(11, 14), (11, 53), (18, 56), (18, 94),
                   (0, 94)], 10, X*i)
        room.bead(enamel(color), (250+77*i, 3130, 246), (16, 16, 36), 8, 4)


def utensils():
    # A brass rail sits between the curtain and the wall clock.
    for x in [979, 2211]:
        room.lathe(enamel(copper), (x, 3199, 1135),
                   [(60, 0), (54, 30), (20, 36), (20, 131)], 16, front)
        room.bead(enamel(brass_light), (x, 3069, 1135), (26, 24, 26), 10, 4)
    room.lathe(enamel(brass), (1595, 3069, 1135), [(0, -656), (15, -656), (15, 656), (0, 656)], 10, X)
    for x in [1110, 1440, 1698, 1856, 2060]:
        hook = [point(x, 3069+23*cos(a*.4), 1135+23*sin(a*.4)) for a in range(9)]
        room.cord(enamel(brass_light), hook+[point(x, 3046, 1072)], 7, 6, X)
        room.bead(enamel(brass_light), (x, 3026, 1078), (10, 8, 10), 8, 4)
    # Nested concentric profiles roll the rims over the sides of the pans.
    for x, r, z in [(1110, 162, 696), (1440, 137, 760)]:
        plate(hazel, x, 3028, (z+1097)/2, 52, 1097-z, 25, 23, 3)
        plate(honey, x, 3025, (z+1066)/2, 16, 1066-z, 7)
        disc(ink, x, 3022, 1078, 11, 11)
        p = point(x, 3137, z)
        room.lathe(enamel(copper), p, [(0, 0), (r-17, 0), (r, 9), (r, 68),
                                     (r-15, 94), (r-37, 105), (0, 105)], 26, front)
        room.lathe(enamel(brass_light), p, [(r, 43), (r+3, 51), (r, 61)], 26, front)
        room.lathe(enamel(brass), p, [(r-40, 106), (r-45, 110), (r-48, 111), (r-51, 106)], 22, front)
        disc(enamel(hazel), x, 3028, z, 43, 43)
        for a in angles(5):
            disc(enamel(wheat), x+19*cos(a), 3026, z+19*sin(a), 10, 10, 8)
        disc(enamel(honey), x, 3025, z, 9, 9, 10)
    # Carved beech spoon and slotted turner.
    for x in [1698, 1856]:
        plate(honey, x, 3028, 903, 37, 387, 18, 20, 3)
        plate(wheat, x-6, 3025, 883, 6, 317)
        disc(hazel, x, 3022, 1080, 8, 8)
    room.bead(honey, (1698, 3037, 698), (56, 31, 95), 12, 6)
    room.bead(wheat, (1698, 3013, 700), (41, 9, 71), 12, 5)
    plate(honey, 1856, 3018, 713, 122, 169, 23, 25, 3)
    for x in [1821, 1856, 1891]:
        plate(hazel, x, 3015, 709, 14, 92, 7)
    # Quilted oven mitt with citron trim and a woven checker.
    room.cord(berry, [(2060, 3044, 1079), (2031, 3044, 1014), (2082, 3044, 1014),
                      (2060, 3044, 1079)], 9, 6, Y)
    plate(berry, 2060, 3013, 861, 176, 332, 74, 34, 5)
    plate(cherry, 2060, 3008, 856, 161, 307, 71)
    for j in range(6):
        for i in range(3):
            x, z = 2020+i*40+20*(j % 2), 764+j*39
            room.tile(coral, [point(x+17*cos(a), 3005, z+17*sin(a)) for a in angles(4)])
    room.bead(cherry, (2148, 3010, 821), (41, 31, 78), 12, 5, Z-X*.46)
    plate(wheat, 2060, 3000, 996, 192, 64, 16, 53)
    plate(cream, 2060, 2997, 989, 189, 10)
    room.lathe(enamel(brass), (2580, 3060, 1200),
               [(106, -10), (133, -10), (137, 1), (125, 22), (108, 22), (106, 6)], 36, front)
    room.lathe(enamel(wheat), (2580, 3060, 1200), [(116, 23), (108, 23)], 36, front)


def cabinetry():
    plate(hazel, 1250, 2534, 133, 3334, 30, 8, 24)
    plate(honey, 1250, 2531, 139, 3330, 18)
    plate(wheat, 1250, 2528, 146, 3318, 5)
    for x in [-125, 425, 975, 2075, 2625]:
        for side in [-1, 1]:
            # Recessed bead inside the original Shaker frame.
            plate(ocean, x+side*199, 2556, -260, 12, 582, 5, 12)
            plate(ocean, x, 2556, -260+side*285, 391, 12, 5, 12)
            plate(lagoon, x+side*207, 2553, -260, 6, 568)
            room.lathe(enamel(brass), (x+side*75, 2569, 25),
                       [(24, 0), (24, 11), (11, 15), (11, 48)], 12, front)
        room.lathe(enamel(brass_light), (x, 2521, 25),
                   [(0, -91), (10, -91), (13, -82), (11, 82), (10, 91), (0, 91)], 10, X)
    # Oven trim, paired temperature controls and a warm oven window.
    for side in [-1, 1]:
        plate(steel, 1530+side*235, 2536, -303, 9, 495, 4, 17)
        plate(steel, 1530, 2535, -303+side*244, 461, 11, 4, 16)
        p = point(1530+side*180, 2538, -60)
        room.lathe(enamel(ink), p, [(32, 0), (34, 6), (29, 24), (0, 26)], 16, front)
        room.lathe(enamel(brass_light), p, [(25, 23), (24, 29), (0, 29)], 16, front)
        plate(ink, p.x, 2506, -47, 5, 17)
    plate(ink, 1530, 2534, -49, 175, 54, 8, 9)
    for i in range(6):
        plate(enamel(coral if i < 4 else berry), 1470+24*i, 2531, -49, 15, 18, 3)
    for z in [-290, -381, -462]:
        plate(0x324459, 1530, 2529, z, 378, 9)
    # Small loaves visible on the middle tray.
    for x in [1424, 1530, 1636]:
        disc(0x8B4938, x, 2527, -363, 43, 18)
        for j in [-1, 0, 1]:
            plate(0xD0894E, x+j*14, 2524, -354, 5, 9)
    plate(enamel(brass), 1530, 2503, -100, 369, 28, 12, 25)
    plate(wheat, 1530, 2500, -96, 340, 8)
    # Red enamel collar and button on the actual lidded pan.
    room.lathe(enamel(cherry), (1370, 3005, 160), [(91, 0), (97, 9), (98, 54),
                                                (94, 66), (89, 68)], 24)
    room.lathe(enamel(cream), (1370, 3005, 160), [(98, 50), (100, 54), (98, 58)], 24)
    room.lathe(enamel(steel), (1370, 3005, 228), [(90, -4), (96, 1), (94, 8), (58, 19), (0, 22)], 24)
    room.bead(cherry, (1370, 3005, 254), (21, 21, 17), 12, 5)
    # Ribbed roll-top on the existing yellow bread box.
    plate(honey, 2490, 2782, 250, 358, 204, 20, 32)
    plate(wheat, 2490, 2778, 248, 324, 166, 19)
    for i in range(8):
        plate(honey, 2490, 2774, 186+17*i, 302, 4)
    plate(cream, 2490, 2748, 260, 114, 26, 11, 34)


def refrigerator():
    # Preserve the shopping note and give the little character a smiling face.
    for z in [-250, -10]:
        plate(hazel, -525, 2507, z, 44, 201, 21, 43)
        plate(cream, -525, 2500, z, 30, 185, 14, 9)
    for z in [1073, -170, -626]:
        plate(wheat, -750, 2541, z, 537, 10, 4, 13)
    x, z = -640, 330
    room.lathe(enamel(brass), (x, 2552, z), [(58, 0), (59, 7), (53, 15), (0, 15)], 20, front)
    disc(enamel(0xFFE04A), x, 2535, z, 50, 50, 24)
    for sign in [-1, 1]:
        disc(ink, x+sign*15, 2532, z+9, 6, 9)
        disc(coral, x+sign*31, 2532, z-6, 8, 6)
    room.cord(ink, [point(x+i*6, 2530, z-21+.95*i*i) for i in range(-3, 4)], 3, 5, Y)
    # A souvenir of the strawberry grove, framed in cream.
    plate(cream, -694, 2543, 831, 207, 182, 13, 14)
    plate(mint, -694, 2540, 841, 188, 144, 6)
    disc(leaf, -719, 2538, 812, 44, 34)
    for x, z in [(-723, 837), (-672, 861)]:
        room.bead(cherry, (x, 2531, z), (27, 11, 33), 12, 5)
        for i in [-1, 0, 1]:
            room.bead(pine, (x+i*11, 2524, z+28), (7, 5, 15), 7, 4, Z+i*X)
        for i in [-1, 0, 1]:
            disc(wheat, x+11*i, 2517, z+2-(i % 2)*9, 2, 3, 6)
    room.bead(enamel(lagoon), (-695, 2535, 913), (22, 11, 22), 12, 5)
    for i, col in enumerate([coral, lagoon, berry]):
        plate(col, -952, 2540, 118-i*61, 71+i*25, 33, 12, 14)


landscape()
curtains()
windowsill()
utensils()
cabinetry()
refrigerator()
add_chairs(room)
room.save(emissive=emissive)
