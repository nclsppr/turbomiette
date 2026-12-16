"""The bench behind the sandbox. Distances in mm from the centre of its seat."""
from mathutils import Vector
from outdoor_mesh import X, Y, Z, ring, soft_rectangle

# OutdoorArt.swift mounts the bench at (0.30 * 3200, 2400 + 490, -75).
# Keep the original boards and the four legs as the load-bearing structure.
SEAT = Vector((960, 2890, -75+410+17+1.25))
ink, cream, honey = 0x181D35, 0xFFF9DC, 0xFFCA32
teal, deep, gold = 0x298577, 0x19505A, 0xF5AC44
red, coral, sunset = 0xD12E36, 0xFE5B37, 0xFF813B
blue, sky, mint = 0x1767AD, 0x34C5DF, 0x91EED6
leather, wood, sun = 0x913F28, 0xB76430, 0xF2AA5C


def point(x, y, z):
    return SEAT + X*x + Y*y + Z*z


def trim(parts):
    # A 1.25 mm veneer, one strip per board. Put samples around the landing
    # gear and the bag so the offline contact pass can shade the wood below.
    for row,y in enumerate((-125,-40,45,130)):
        knots = [(-199,-178,-165,-151,-133), (-303,-284,-272,-260,-241),
                 (-134,-115,-105,-93,-74), ()][row]
        stations = [-559,-447,-420,-392,*knots,6,50,103,166,235,304,355,393,420,447,559]
        for a,b in zip(stations,stations[1:]):
            for lo,hi in [(-37,0),(0,37)]:
                parts.tile((0xD79252,0xCD854B,0xD38D4B,0xD08D54)[row],
                           [point(a,y+lo,0),point(b,y+lo,0),point(b,y+hi,0),point(a,y+hi,0)])
    # Rolled lips along the back and the front rail. Short, tapered
    # streaks follow the timber and stop before the iron uprights.
    for i in range(3):
        z = 580 - 427 + i*92
        for t, color in [(1,sun), (-1,wood)]:
            parts.loft(color, [[point(x,y,z+t*h) for y,h in
                                [(121,27),(126,27),(136,39),(123,39)]]
                               for x in (-558*t,558*t)])
        for x, width in [(-395,182+67*i), (84-i*42,237), (139-i*61,194)]:
            h = z-16 if x > 90 else z+12
            parts.tile(wood, [point(a,123,b) for a,b in
                              [(x,h),(x+.4*width,h-3),(x+width,h),(x+.52*width,h+2)]])
    parts.loft(wood, [[point(x,y,z) for y,z in [(-165,-32),(-163,-32),(-163,-2),
                                                (-165,-2),(-168,-6),(-168,-27)]]
                      for x in (-560,560)])
    parts.tile(sun, [point(x,-169,z) for x,z in [(-554,-12),(554,-12),(552,-7),(-552,-7)]])

    for s in (-1,1):
        x = s*420
        # Front and rear ferrules, finials and bolts on all three planks.
        for y in (-120,120):
            parts.lathe(deep, point(x,y,-427), [(42,0),(40,14),(36,19),(35,54)], 8)
            parts.lathe(gold, point(x,y,-376), [(36,0),(36,8)], 8)
        parts.lathe(teal, point(x,130,399), [(37,0),(37,23),(28,32),(0,33)], 8)
        parts.bead(gold, point(x,130,438), (16,16,18), 8,3)
        for height in (153,245,337):
            parts.lathe(gold, point(x,108,height), [(12,0),(12,5),(8,8),(0,8)], 7,-Y)

        # C-shaped cast arm and a smaller inward curl below the seat.
        for path, radius, color in [
                ([(115,182),(48,184),(-29,156),(-110,154),(-145,131),
                  (-153,96),(-143,66),(-116,56),(-92,71),(-94,90)],15,teal),
                ([(-126,1),(-128,32),(-108,57)],12,deep),
                ([(-120,-162),(-97,-122),(-64,-86),(-21,-66),(16,-74),
                  (28,-97),(11,-115),(-6,-108)],12,teal)]:
            parts.cord(color, [point(x,y,z) for y,z in path], radius, 6, X)
        for y,z in [(-94,90),(-6,-108)]:
            parts.lathe(gold,point(x-17,y,z),[(0,0),(16,0),(19,6),(19,28),(16,34),(0,34)],7,X)
        parts.cord(deep, [point(x,-164,-43),point(x,164,-43)], 21, 6, X)


def satchel(parts):
    """Squashy fox schoolbag. Its flat sole rests across three wooden slats."""
    def p(x, y, z):
        return point(176+x, 9+y, z)

    def case(color, depth, profile):
        sections = [[p(x,depth+y,z) for x,y in soft_rectangle(a,b,r,2 if depth else 3)]
                    for z,a,b,r in profile]
        parts.loft(color, [[p(0,depth,profile[0][0])], *sections, [p(0,depth,profile[-1][0])]])

    case(leather, 0, [(0,117,59,30),(8,138,78,41),(33,144,80,41)])
    case(sunset, 0, [(28,143,80,42),(83,151,86,46),(242,148,82,44),
                     (298,133,74,37),(326,106,59,37),(337,68,36,21)])
    for s in (-1,1):
        parts.cord(red, [p(s*x,29,z) for x,z in [(140,60),(157,84),(170,165),
                                                 (164,239),(123,302),(102,310)]], 14,6,Y)
    parts.cord(deep, [p(x,0,z) for x,z in [(-53,324),(-45,359),(-28,373),
                                           (28,373),(45,359),(53,324)]], 12,7,Y)
    # The front panel faces south. Its round bellows keeps the zip visible
    # even in a low cockpit view from the other end of the playground.
    case(deep, -72, [(19,85,25,16),(34,113,48,28),(104,111,49,26),(127,94,36,22)])
    case(teal, -82, [(29,87,31,14),(43,109,45,27),(98,109,46,26),(118,88,30,22)])
    parts.cord(mint, [p(x,y,99) for x,y in [(-108,-84),(-98,-114),(-80,-129),
                                              (80,-129),(98,-114),(108,-84)]], 4,5,Z)
    parts.cord(gold, [p(-67,-128,98),p(-73,-135,78)], 5,5,X)
    parts.bead(honey,p(-73,-135,73),(8,11,4),6,3,-Y)

    def panel(color, profile, depth):
        points = [p(x,depth,z) for x,z in profile]
        if sum(x*b-z*a for (x,z),(a,b) in zip(profile,profile[1:]+profile[:1])) < 0:
            points.reverse()
        parts.tile(color, points)

    for s in (-1,1):
        # Plump ears taper into a darker folded seam.
        parts.loft(coral, [ring(p(s*x,-26,z),X*a,Y*b,9)
                           for x,z,a,b in [(86,266,60,39),(101,313,45,31),
                                           (121,366,21,14),(125,383,9,7)]]
                   + [[p(126*s,-26,387)]])
        panel(leather, [(s*x,z) for x,z in [(79,299),(123,365),(136,304)]], -57)
        panel(0xFFAC8C, [(s*x,z) for x,z in [(94,306),(122,351),(127,309)]], -59)
        parts.bead(cream,p(s*52,-74,176),(71,38,25),14,5,-Y)
        parts.bead(0xFF9672,p(92*s,-92,189),(18,9,5),9,3,-Y)
        parts.bead(ink,p(s*63,-81,233),(15,20,9),10,4,-Y)
        parts.bead(cream,p(s*63-4,-90,240),(5,6,3),7,3,-Y)
        parts.cord(leather,[p(s*x,-101,z) for x,z in
                           [(0,175),(8,164),(20,161),(31,170)]], 3.8,5,Y)
    parts.bead(cream,p(0,-85,188),(36,30,19),11,4,-Y)
    parts.bead(ink,p(0,-105,192),(21,15,11),10,4,-Y)
    parts.bead(cream,p(-6,-115,197),(6,3,2),6,3,-Y)
    # The fox has stolen the little pilot's goggles. Mount them above
    # the eyes with the lenses tipped back against the padded forehead.
    front = (-Y + Z*.26).normalized()
    parts.cord(leather, [p(-141,-18,284),p(-119,-67,289),p(-61,-75,294),
                         p(61,-75,294),p(119,-67,289),p(141,-18,284)], 10,5,Z)
    for s in (-1,1):
        rim = p(s*44,-72,294)
        parts.lathe(deep,rim,[(40,-8),(40,5),(36,11),(0,11)],12,front)
        parts.lathe(gold,rim,[(34,10),(34,14),(0,14)],12,front)
        parts.lathe(sky,rim,[(29,13),(27,18),(0,20)],12,front)
        parts.bead(cream,rim+front*19-X*10+Z*9,(7,5,3),6,3,front)
    # Stitched badge, a pair of cherries just like the ones above the bench.
    for s in (-1,1):
        parts.cord(cream,[p(20,-130,87),p(20+s*13,-130,62)],3,4,Y)
        parts.bead(coral,p(20+s*13,-130,60),(12,12,6),8,3,-Y)
        parts.bead(cream,p(17+s*13,-135,64),(3,3,2),5,3,-Y)
    panel(mint, [(19,85),(33,92),(48,86),(38,80)], -132)


def pampy(parts, p, nose, side):
    """A little wooden copy of Malia's passenger, looking out towards the sand."""
    amber, caramel, biscuit = 0xFF801B, 0xDF5309, 0xFFC16E
    kerchief, tongue, cocoa = 0x29EDB0, 0xFB6570, 0x251329
    # Anchor the chest in the original seat. Both paws curl over its rim.
    parts.lathe(amber,p(-40,0,0),[(17,116),(24,133),(22,171),(13,180)],10)
    for s in (-1,1):
        parts.bead(biscuit,p(-26,21*s,125),(10,10,16),8,4,nose-Z*.32)
    parts.lathe(kerchief,p(-40,0,0),[(21,151),(29,155),(28,165),(19,170)],12)
    # Folded scarf trails on the open side of the biplane, clear of its fin.
    parts.loft(kerchief,[ring(p(x,y,z),-side*r,Z*h,6) for x,y,z,r,h in [
        (-48,16,157,6,7),(-63,30,162,5,9),(-83,37,150,4,10),(-99,42,158,3,8)]]
        + [[p(-115,47,167)]])

    # Keep the smile and the two floppy ears visible over the top wing.
    head = p(-49,0,207)
    def at(x,y,z):
        return head + X*x - Y*y + Z*z

    parts.bead(amber,head,(35,34,37),14,8)
    for s in (-1,1):
        parts.bead(caramel,at(33*s,-5,-5),(12,20,28),10,5,Z-X*.18*s-Y*.27)
        parts.bead(biscuit,at(15*s,25,20),(7,3,4),7,3,-Y)
        parts.bead(cocoa,at(15*s,29,9),(6,8,6),9,5,-Y)
        parts.bead(cream,at(15*s-1.7,34,12),(2.5,2.5,1.6),6,3,-Y)
    parts.bead(cocoa,at(0,34,-17),(14,13,9),10,4,-Y)
    parts.bead(tongue,at(0,41,-23),(8,8,4),8,4,-Y)
    for s in (-1,1):
        parts.bead(biscuit,at(9*s,35,-7),(12,10,13),10,5,-Y)
    parts.bead(cocoa,at(0,47,0),(10,7,7),10,5,-Y)
    parts.bead(cream,at(-3,53,2),(3,1.6,1.5),6,3,-Y)
    # A swept fringe and the pink enamel heart on his mint scarf.
    for s in (-1,0,1):
        root = at(s*9,13,30-abs(s)*2)
        parts.loft(0xFFA02D,[[root-Z*4],
            ring(root-X*3-Y*7+Z*5,X*7,Y*10,7),[root-X*13-Y*14+Z*13]])
    heart = [(0,-6),(6,1),(5,5),(2,5),(0,3),(-2,5),(-5,5),(-6,1)]
    knot = p(-40,0,160)-Y*30
    parts.loft(tongue,[[knot+X*x+Z*z+Y*depth for x,z in heart]
                        for depth in (4,0)]+[[knot-Y*1.5]])


def aeroplane(parts):
    """Painted wooden biplane resting on three tyres, each above a board."""
    nose = X*-.6 - Y*.8
    side = Z.cross(nose)

    def p(x, y, z):
        return point(-173,-19,0) + nose*x + side*y + Z*z

    parts.lathe(sky, p(0,0,94), [(0,-149),(10,-144),(17,-99),(33,-30),
                                 (43,19),(44,73),(41,97)], 12,nose)
    parts.lathe(blue, p(0,0,94), [(42,86),(44,91),(44,102),(41,109),(0,110)],12,nose)
    parts.lathe(cream, p(0,0,94), [(44,85),(45,86),(45,91),(44,93)],12,nose)
    parts.bead(ink,p(-30,0,121),(29,11,20),10,4,side)
    parts.bead(leather,p(-47,0,126),(10,16,19),8,4,side)

    pampy(parts,p,nose,side)

    # Rounded leading edge, slim trailing edge and a red band around each tip.
    def rib(x, y, z, width):
        return [p(x+width*u,y,z+h) for u,h in
                [(-1,0),(-.9,3),(.35,7),(.91,5),(1,0),(.84,-5),(-.84,-4)]]
    for z,x,span in [(77,23,160),(167,42,179)]:
        for s in (-1,1):
            ribs = [rib(x,s*y,z+y*.036,width) for y,width in
                    [(0,44),(span-42,42),(span-23,41),(span-12,38),(span-4,29),(span,14)]]
            for i,color in enumerate([honey,red,honey,honey,honey]):
                parts.loft(color, ribs[i:i+2][::s])
            parts.tile(sunset, ribs[-1][::s])
    # Painted roundels follow the slight dihedral of the upper wing.
    for s in (-1,1):
        mark = p(48,107*s,178.75)
        slope = side + Z*.036*s
        parts.tile(cream, ring(mark,nose*22,slope*22,12))
        parts.tile(red, ring(mark+Z*1.25,nose*15,slope*15,12))
        parts.tile(cream, ring(mark+Z*2.5,nose*7,slope*7,8))
        for dx in (-1,1):
            parts.cord(blue,[p(22+dx*19,117*s,80),p(42+dx*24,132*s,171)],4.4,5,nose)
            parts.cord(deep,[p(35+dx*23,28*s,111),p(45+dx*26,51*s,166)],4,5,nose)
        # A wheel hub on each side, with a chamfered tread and brass button.
        for x in (-11,85):
            parts.cord(deep,[p(x,24*s,76),p(76,61*s,29)],5,5,nose)
        parts.lathe(ink,p(76,67*s,29),[(0,-10),(24,-10),(29,-6),(29,6),(24,10),(0,10)],12,side)
        parts.lathe(coral,p(76,67*s,29),[(17,9),(16,13),(0,13)],8,side*s)
        parts.bead(honey,p(76,80*s,29),(7,7,5),6,3,side)
    parts.cord(deep,[p(76,-67,29),p(76,67,29)],6,6,nose)
    parts.cord(blue,[p(-98,0,85),p(-114,0,15)],5,6,side)
    parts.lathe(ink,p(-114,0,14),[(0,-6),(14,-6),(14,6),(0,6)],12,side)
    parts.bead(honey,p(-117,0,95),(31,6,68),10,4,side)
    parts.bead(coral,p(-121,0,120),(27,39,6),12,5,side)
    for s in (-1,1):
        parts.bead(cream,p(-121,6*s,134),(12,12,2),8,3,side)
        parts.bead(red,p(-121,8*s,134),(7,7,2),8,3,side)
    # Two pitched blades, cream tips and a glossy red spinner.
    prop = side*.79 + Z*.613
    for s in (-1,1):
        tip = p(122,0,94) + prop*s*68
        parts.bead(red,p(122,0,94)+prop*s*40,(13,6,39),8,4,prop)
        parts.bead(cream,tip,(10,5,12),8,3,prop)
    parts.lathe(honey,p(0,0,94),[(14,107),(16,121),(15,131),(11,139),(0,143)],10,nose)
