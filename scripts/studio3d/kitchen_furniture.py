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


def plate(color, x, y, z, w, h, r=0, depth=0, steps=2, *, hanging=False):
    """Rounded rectangle facing the driver. y denotes its visible face."""
    path = (soft_rectangle(w/2, h/2, r, steps) if r else
            [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)])
    edge = [point(x+u, y, z+v) for u, v in path]
    room.tile(color, edge)
    if depth:
        rear = [v+Y*depth for v in edge]
        # Only hanging pieces can show their backs from the course.
        if hanging:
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
        room.bead(enamel(brass_light), (250+side*688, 2988, 1598), (31, 31, 42), 9, 5, X)
        # Five converging folds, drawn together by the woven tie.
        levels = [(747, 207), (1015, 101), (1090, 99), (1593, 249)]
        def fabric(i, row):
            z, width = levels[row]
            return point(250+side*(606-width*i/20), 2980+15*cos(i*pi/2),
                         z+(7*cos(i*pi/2) if not row else 0))
        for j in range(len(levels)-1):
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
        room.cord(wheat, edge, 5, 4, Y)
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


def songbird():
    """A turned beech songbird on the ledge, facing the table."""
    sky, teal, marmalade = 0x26BFE8, lagoon, 0xFF6527
    # The feet grip the front lip (y 2991–3020), clear of the lower rail.
    for side in (-1, 1):
        foot = point(8+side*22, 3004, 701.5)
        room.lathe(enamel(honey), foot, [(11,0), (12,6), (7,13), (6,31)], 7)
    # Offset the rings as the head tips to one side.
    body = [ring(point(x, 3002, z), X*w, Y*d, 12) for x,z,w,d in
            [(6,719,31,23), (6,742,57,40), (5,778,64,48),
             (8,827,56,45), (17,851,36,29)]]
    room.loft(enamel(sky), [[point(6,3002,717)]]+body+[[point(22,3002,860)]])
    # A rounded orange breast, eyes with glints and a pointed beak.
    room.loft(enamel(marmalade),
              [ring(point(6,y,z), X*w, Z*h, 12) for y,z,w,h in
               [(2990,766,49,45), (2950,764,44,36), (2938,767,30,26)]]
              + [[point(6,2934,772)]])
    for side in (-1, 1):
        normal = (front+X*(side*.36)).normalized()
        eye = point(10+side*25, 2962+side*1.5, 823-side*3)
        room.lathe(enamel(ink), eye, [(11,-6), (11,1), (9,5), (0,7)], 9, normal)
        glint = eye+normal*7-X*1.5+Z*3
        room.tile(cream, ring(glint, Z.cross(normal)*3.5, Z*3.5, 8))
        cheek = point(9+side*39, 2965+side*1.5, 805-side*3)
        room.loft(coral, [ring(cheek+normal*t, Z.cross(normal)*7, Z*4, 8)
                            for t in (-8, 3)]+[[cheek+normal*4]])
        wing = point(6+side*56, 2995, 768)
        room.loft(enamel(teal), [[wing+X*(side*28)-Y*10-Z*30],
                  ring(wing, X*18, Y*29, 8), [wing+Z*35-X*(side*10)]])
    bill = [point(x,2963,z) for x,z in [(-9,803), (12,791), (33,803), (12,816)]]
    room.loft(enamel(wheat), [bill, [point(16,2915,797)]])
    for i in range(2):
        mid = point(17+15*i, 3000, 863-i*6)
        room.loft(enamel([teal, sky][i]), [[point(8+i*9,3000,845)],
                  ring(mid, X*10, Y*12, 7), [mid+X*16+Z*(21-i*6)]])
    for i in [-1, 0, 1]:
        x, z = 6+15*i, 767+abs(i)*8
        mark = [point(x,2933,z-7), point(x+6,2933,z+3),
                point(x,2933,z), point(x-6,2933,z+3)]
        room.loft(wheat, [[p+Y*7 for p in mark], mark])
        room.tile(wheat, mark)
    # Carved tail, with one ochre feather.
    root = point(-37, 3018, 749)
    for i, color in enumerate([teal, wheat, sky]):
        tip = root+point(-75+13*i, 14, 15+24*i)
        room.loft(enamel(color), [[root], ring((root+tip)*.5, Y*8, Z*13, 7), [tip]])


def utensils():
    # A brass rail sits between the curtain and the wall clock.
    for x in [979, 2211]:
        room.lathe(enamel(copper), (x, 3199, 1135),
                   [(60, 0), (54, 30), (20, 36), (20, 131)], 16, front)
        room.bead(enamel(brass_light), (x, 3069, 1135), (26, 24, 26), 8, 4)
    room.lathe(enamel(brass), (1595, 3069, 1135), [(0, -656), (15, -656), (15, 656), (0, 656)], 10, X)
    for x in [1110, 1440, 1698, 1856, 2060]:
        hook = [point(x, 3069+23*cos(a*.4), 1135+23*sin(a*.4)) for a in range(0, 9, 2)]
        room.cord(enamel(brass_light), hook+[point(x, 3046, 1072)], 7, 4, X)
        room.bead(enamel(brass_light), (x, 3026, 1078), (10, 8, 10), 7, 3)
    # Nested concentric profiles roll the rims over the sides of the pans.
    for x, r, z in [(1110, 162, 696), (1440, 137, 760)]:
        plate(hazel, x, 3028, (z+1097)/2, 52, 1097-z, 25, 23, 3, hanging=True)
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
        plate(honey, x, 3028, 903, 37, 387, 18, 20, 3, hanging=True)
        plate(wheat, x-6, 3025, 883, 6, 317)
        disc(hazel, x, 3022, 1080, 8, 8)
    room.bead(honey, (1698, 3037, 698), (56, 31, 95), 12, 6)
    room.bead(wheat, (1698, 3013, 700), (41, 9, 71), 12, 5)
    plate(honey, 1856, 3018, 713, 122, 169, 23, 25, 3, hanging=True)
    for x in [1821, 1856, 1891]:
        plate(hazel, x, 3015, 709, 14, 92, 7)
    # Quilted oven mitt with citron trim and a woven checker.
    room.cord(berry, [(2060, 3044, 1079), (2031, 3044, 1014), (2082, 3044, 1014),
                      (2060, 3044, 1079)], 9, 6, Y)
    plate(berry, 2060, 3013, 861, 176, 332, 74, 34, 5, hanging=True)
    plate(cherry, 2060, 3008, 856, 161, 307, 71)
    for j in range(6):
        for i in range(3):
            x, z = 2020+i*40+20*(j % 2), 764+j*39
            room.tile(coral, [point(x+17*cos(a), 3005, z+17*sin(a)) for a in angles(4)])
    room.bead(cherry, (2148, 3010, 821), (41, 31, 78), 12, 5, Z-X*.46)
    plate(wheat, 2060, 3000, 996, 192, 64, 16, 53, hanging=True)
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
            plate(ocean, x+side*199, 2556, -260, 12, 582, 5, 12, 1)
            plate(ocean, x, 2556, -260+side*285, 391, 12, 5, 12, 1)
            plate(lagoon, x+side*207, 2553, -260, 6, 568)
            room.lathe(enamel(brass), (x+side*75, 2569, 25),
                       [(24, 0), (24, 11), (11, 15), (11, 48)], 8, front)
        room.lathe(enamel(brass_light), (x, 2521, 25),
                   [(0, -91), (10, -91), (13, -82), (11, 82), (10, 91), (0, 91)], 8, X)
    # Oven trim, paired temperature controls and a warm oven window.
    for side in [-1, 1]:
        plate(steel, 1530+side*235, 2536, -303, 9, 495, 4, 17, 1)
        plate(steel, 1530, 2535, -303+side*244, 461, 11, 4, 16, 1)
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


def keepsake():
    """A hand-cut fridge magnet, just below the shopping list."""
    plum, violet, lilac = 0x482267, 0x8036D9, 0xC994FF
    apricot, skin, blush = honey, 0xFFD3A0, coral
    caramel, amber, biscuit = 0xDF5309, 0xFF801B, 0xFFC16E
    nose, iris, white = 0x321832, 0x267BCD, 0xFFFAED

    def at(x, z, relief):
        return point(-854+x, 2551-relief, 340+z)

    def patch(color, outline, relief, depth=0):
        edge = [at(x, z, relief) for x, z in outline]
        # Hand-drawn outlines may run either way. Wind the enamel towards the table.
        if sum(a.x*b.z - a.z*b.x for a, b in zip(edge, edge[1:]+edge[:1])) < 0:
            edge.reverse()
        if depth:
            room.loft(color, [[p+Y*depth for p in edge], edge])
        room.tile(color, edge)

    def oval(color, x, z, a, b, relief, depth=0, tilt=0, n=12):
        patch(color, [(x+a*cos(t)+tilt*sin(t), z+b*sin(t)) for t in angles(n)], relief, depth)

    # A two-step bevel follows the scalloped edge of the little portrait.
    edge = [(-132, 23), (-121, 65), (-103, 87), (-75, 100), (-47, 101),
            (-22, 94), (-4, 83), (13, 92), (27, 92), (40, 85), (48, 72),
            (80, 72), (106, 62), (125, 42), (139, -8), (136, -34),
            (115, -53), (99, -55), (97, -70), (84, -85), (23, -93),
            (-14, -109), (-41, -96), (-111, -83), (-122, -70), (-120, -52),
            (-134, -38), (-141, -15)]
    patch(enamel(plum), edge, 9, 11)
    patch(enamel(white), [(x*.964, z*.956) for x, z in edge], 14, 5)
    # Malia's bob, violet jacket, orange zip and honey-coloured glasses.
    patch(hazel, [(-123, -31), (-130, -8), (-112, 54), (-95, 75),
                     (-70, 87), (-44, 88), (-17, 77), (7, 47), (16, -28),
                     (-2, -45), (-92, -57), (-113, -44)], 18, 4)
    oval(honey, -103, 9, 21, 51, 19, tilt=9)
    patch(violet, [(-109, -68), (-101, -44), (-77, -31), (-36, -34),
                   (-10, -49), (-6, -77), (-42, -86), (-91, -79)], 22, 5)
    patch(lilac, [(-98, -55), (-85, -41), (-62, -47), (-66, -57), (-89, -49)], 23)
    patch(amber, [(-60, -47), (-52, -47), (-40, -84), (-49, -83)], 24)
    oval(apricot, -103, 5, 11, 15, 24)
    oval(skin, -54, 16, 55, 60, 27, 8, -6, 24)
    patch(brass_light, [(-119, 4), (-111, 49), (-94, 72), (-71, 84),
                     (-48, 85), (-25, 77), (-4, 57), (7, 28), (-14, 35),
                     (-37, 48), (-56, 67), (-61, 55), (-81, 40), (-100, 32),
                     (-103, 12)], 31, 6)
    patch(cream, [(-102, 51), (-90, 68), (-69, 78), (-81, 68)], 32)
    patch(honey, [(-45, 76), (-23, 60), (-8, 39), (-26, 51)], 32)
    patch(hazel, [(-56, 38), (-40, 43), (-29, 40), (-44, 39)], 32)
    for x, z in [(-81, 19), (-29, 9)]:
        oval(blush, x+1, z-18, 11, 5, 28)
        oval(white, x+2, z, 11, 12, 29)
        oval(iris, x+3, z, 9, 11, 30)
        oval(ink, x+3, z+1, 7, 9, 31)
        oval(white, x, z+6, 3.4, 3.4, 32, n=8)
        oval(white, x+6, z-5, 1.5, 1.5, 32, n=6)
        c = at(x, z, 34)
        room.loft(enamel(copper), [ring(c, X*r, Z*r, 18) for r in (22, 18.5)])
        patch(cream, [(x-19, z+5), (x-17, z+11), (x-10, z+17), (x-13, z+11)], 35)
    patch(copper, [(-62, 17), (-48, 14), (-49, 10), (-62, 13)], 34)
    patch(nose, [(-70, -11), (-58, -16), (-38, -15), (-47, -26), (-58, -27),
                 (-66, -21)], 31)
    oval(coral, -55, -23, 8, 3, 32, tilt=2, n=8)
    # Pampy's floppy ears frame the muzzle and mint bandana.
    patch(pine, [(8, -34), (97, -30), (80, -73), (41, -82)], 21, 7)
    patch(mint, [(9, -26), (93, -28), (79, -57), (46, -74)], 26, 5)
    oval(caramel, 105, 4, 21, 43, 24, 9, -10)
    oval(caramel, 10, 3, 21, 42, 35, 10, 12)
    oval(amber, 57, 4, 51, 54, 37, 12, 5, 20)
    patch(brass_light, [(22, 44), (37, 56), (31, 60), (52, 60), (47, 63),
                     (67, 59), (80, 47), (54, 53), (58, 47), (42, 51)], 38, 3)
    oval(nose, 54, -23, 21, 20, 38)
    oval(coral, 53, -37, 12, 11, 39, 2)
    for x, z in [(32, 11), (78, 15)]:
        oval(biscuit, x, z+15, 8, 3, 38)
        oval(nose, x, z, 8, 10, 39)
        oval(white, x-2, z+4, 3, 3, 40, n=8)
    for x in (42, 65):
        oval(biscuit, x, -13, 19, 14, 41, 4)
        for dx in (-4, 3):
            oval(caramel, x+dx, -14+(dx > 0)*3, 1.6, 1.6, 42, n=6)
    patch(enamel(nose), [(39, 0), (43, 5), (62, 6), (67, 2), (65, -6),
                         (55, -13), (49, -12), (41, -6)], 46, 5)
    oval(white, 47, 1, 4, 2, 47, n=8)
    # A tiny heart held between them.
    heart = [(0, 15), (-9, 22), (-20, 22), (-28, 14), (-30, 4), (-25, -7),
             (0, -31), (26, -6), (29, 6), (25, 16), (18, 22), (8, 21)]
    for scale, color, h in [(1.12, berry, 39), (1, 0xFF3368, 43)]:
        patch(enamel(color), [(-14+x*scale, -56+z*scale) for x, z in heart], h, 4 if scale == 1 else 16)
    oval(white, -30, -45, 6, 3, 44, tilt=2, n=8)
    for x, color, side in [(-43, skin, 1), (15, biscuit, -1)]:
        oval(color, x, -58, 10, 12, 45, 22, side*4)


def toaster():
    """Twin-slot toaster on the 150 mm worktop, in front of the recipe book."""
    x, y = 2070, 2665
    jade, glaze = pine, mint
    crust, toasted = hazel, honey

    def shell(a, b, r, z):
        return [point(x+u, y+v, z) for u, v in soft_rectangle(a, b, r, 3)]

    # The two rails land on the counter. The rounded base overhangs them.
    for side in [-1, 1]:
        room.loft(ink, [[point(x+side*94+u, y+v, h) for u, v in
                         [(-15,-58), (15,-58), (15,58), (-15,58)]] for h in (150, 166)])
    room.loft(enamel(jade), [[point(x, y, 160)], shell(134, 78, 32, 160),
                             shell(139, 83, 35, 167), shell(139, 83, 35, 186)])
    room.loft(enamel(cream), [shell(139, 83, 35, 186), shell(139, 83, 35, 193)])
    room.loft(enamel(glaze), [shell(139, 83, 35, 193), shell(139, 83, 35, 284),
                              shell(135, 79, 32, 301), shell(126, 70, 25, 313)])
    lid = shell(120, 64, 19, 318)
    room.loft(enamel(steel), [shell(126, 70, 25, 313), lid])
    room.tile(enamel(steel), lid)

    # Two slightly different crowns. The front slice has a heart toasted
    # into the crumb, the back slice has just popped up above it.
    for side in [-1, 1]:
        cy = y+side*30
        slot = [point(x-9+u, cy+v, 319) for u, v in soft_rectangle(90, 16, 12, 2)]
        room.tile(ink, slot)
        height = 393+side*15
        outline = [(-60, 316), (60, 316), (60, height-33), (70, height-25),
                   (73, height-14), (68, height-3), (56, height+4), (30, height+9),
                   (0, height+11), (-35, height+8), (-61, height+1), (-71, height-10),
                   (-72, height-20), (-66, height-29), (-60, height-32)]

        def slice_edge(k, d):
            return [point(x-9+u*k+side*(v-316)*.06, cy+d, 316+(v-316)*k) for u, v in outline]

        room.loft(enamel(crust), [slice_edge(.95, 10), slice_edge(1, 7),
                                  slice_edge(1, -7), slice_edge(.95, -10)])
        for face in [-1, 1]:
            room.tile(toasted, slice_edge(.95, face*10)[::-face])
            room.tile(wheat, slice_edge(.86, face*11)[::-face])
        if side < 0:
            room.tile(copper, [point(x-12+u, cy-12, 348+v) for u, v in [
                (0,-19), (20,1), (21,9), (16,15), (8,16), (0,10), (-8,16),
                (-16,15), (-21,9), (-20,1)]])
            for dx, z, r in [(-46,356,4), (-33,334,2), (28,363,3), (35,336,4), (44,348,2)]:
                disc(toasted, x-9+dx, cy-12, z, r, r*.8, 7)

    # Red timer knob, browning marks, paw-print badge and the
    # raised handle on its guide. Keep the sides legible from the chair.
    knob = point(x+68, y-82, 238)
    room.lathe(enamel(ink), knob, [(27,0), (27,6), (0,6)], 20, front)
    room.lathe(enamel(cherry), knob, [(23,5), (23,16), (20,19), (0,19)], 16, front)
    plate(cream, knob.x, y-102, 249, 5, 15, 2)
    for i in range(-3, 4):
        disc(ink, knob.x+34*sin(i*.55), y-85, 238+34*cos(i*.55), 3, 3, 6)
    badge = point(x-53, y-82, 243)
    room.lathe(enamel(jade), badge, [(37,0), (37,6), (0,6)], 20, front)
    disc(enamel(cream), badge.x, y-90, 243, 32, 32, 20)
    disc(copper, badge.x, y-91, 235, 15, 10, 12)
    for dx in [-18, -6, 6, 18]:
        disc(copper, badge.x+dx, y-91, 255-abs(dx)*.4, 5, 6, 8)
    for side in [-1, 1]:
        for dz in [-5, 5]:
            plate(cream, badge.x+side*54, y-85, 243+dz, 36, 4)
    room.tile(ink, [point(x+141, y+dy, 238+dz) for dy, dz in soft_rectangle(6, 36, 5, 2)])
    room.lathe(enamel(steel), (x+138, y, 266), [(6,0), (6,25)], 8, X)
    room.bead(enamel(cherry), (x+172, y, 266), (17, 35, 13), 12, 5)


landscape()
curtains()
windowsill()
songbird()
utensils()
cabinetry()
refrigerator()
keepsake()
toaster()
add_chairs(room)
room.save(emissive=emissive)
