"""Enamel bakery sign above the first straight in Tartines en cavale."""
from math import cos, sin, tau


def baker(scene, wall):
    # Same russet, ivory and strawberry glazes as the breakfast service.
    ink, navy, teal, mint = 0x392740, 0x133E69, 0x258A97, 0x79CFCC
    shell, cream, white = 0xF5DDAE, 0xFFF2CF, 0xFFFEF0
    red, berry, rose, blush = 0xDD2752, 0x942243, 0xFF4F75, 0xFFA38A
    bark, wood, honey, oat = 0x843D2F, 0xBA602E, 0xF59237, 0xFFC665
    copper, orange = 0xB83523, 0xF96428
    cx, cz = -1428, 869

    def point(x, y, d):
        return wall.p(cx+x, cz+y, d)

    def cut(color, d, pts):
        wall.polygon(color, d, [(cx+x, cz+y) for x,y in pts])

    def oval(color, x, y, d, a, b, n=14):
        wall.disk(color, cx+x, cz+y, d, a, b, n)

    def coin(color, x, y, d, a, b, bevel, n):
        # A rolled rim, sunk into the base, with a flat face for the paint.
        def edge(r):
            return [point(x+(a-r)*cos(tau*i/n), y+(b-r)*sin(tau*i/n),
                          d-2*(bevel-r)) for i in range(n)]
        scene.loft(color, [edge(0),edge(bevel),[point(x,y,d)]])

    def mirror(pts):
        return pts + [(-x,y) for x,y in reversed(pts)]

    # Navy shadow, brass trim and a scalloped edge around the green enamel.
    coin(navy,0,-10,29,416,419,14,40)
    coin(honey,0,0,46,412,412,11,40)
    oval(cream,0,0,49,392,392,44)
    oval(teal,0,0,52,377,377,44)
    for s in (-1,1):
        for x,y,r in [(309,54,38),(263,-145,21),(226,223,18)]:
            cut(white,55,[(s*x+cos(i*tau/8)*r*f,y+sin(i*tau/8)*1.3*r*f)
                          for i,f in enumerate([1,.29]*4)])
        for x,y in [(283,134),(330,-34),(231,-207),(281,-82)]:
            oval(mint,s*x,y,55,10,10,8)

    # Raised shoulders, triangular ears and a broad, pointed winter coat.
    coin(orange,0,-199,75,166,127,12,20)
    oval(cream,0,-204,78,87,91,18)
    for s in (-1,1):
        def ear(color, d, pts):
            cut(color,d,[(s*x,y) for x,y in pts])
        ear(copper,62,[(105,130),(193,238),(231,259),(247,253),(256,194),
                       (250,109),(221,12),(141,12)])
        ear(orange,65,[(95,111),(194,228),(231,249),(239,239),(245,175),
                       (229,75),(202,24)])
        ear(berry,68,[(139,109),(212,207),(222,206),(219,121),(194,57)])
        ear(blush,71,[(146,86),(206,173),(207,109),(189,57)])
    face = mirror([(16,171),(109,158),(170,117),(208,58),(237,15),(274,-12),
                   (246,-37),(262,-47),(192,-84),(145,-99),(74,-132),(24,-138)])
    for color,d,drop in [(copper,80,-9),(orange,85,0)]:
        cut(color,d,[(x,y+drop) for x,y in face])
    cut(cream,88,mirror([(7,-31),(65,-3),(135,26),(180,29),(225,12),
                         (254,-11),(219,-34),(230,-42),(173,-70),(65,-116),(17,-123)]))
    for s in (-1,1):
        oval(blush,s*153,-32,92,36,17)
        oval(ink,s*93,25,95,22,29,18)
        oval(white,s*93-6,35,99,8,9,10)
        cut(bark,93,[(s*x,y) for x,y in [(69,80),(79,94),(99,98),(124,84),(99,89)]])
        for x,y in [(54,11),(26,37)]:
            oval(honey,s*x,y,91,7,10,8)
    cut(ink,96,mirror([(3,-67),(48,-59),(32,-89),(17,-98),(5,-100)]))
    oval(rose,0,-88,98,17,8,10)
    coin(ink,0,-35,106,34,22,5,12)
    oval(white,-10,-28,109,10,5,9)

    # Three puffs of flour-white linen, a folded band and a jam heart.
    for x,y,r in [(-100,253,86),(100,253,86),(0,303,104)]:
        oval(shell,x,y,91,r,r,20)
        oval(white,x,y+9,94,r-5,r-4,20)
    cut(white,97,mirror([(8,278),(143,261),(117,151),(9,151)]))
    for s in (-1,1):
        cut(shell,99,[(s*99,264),(s*59,178),(s*73,175)])
        cut(shell,99,[(s*26,285),(s*35,178),(s*21,175)])
        cut(cream,100,[(s*103,246),(s*95,174),(s*77,174)])
    wall.panel(shell,cx,cz+174,106,264,63,17,steps=2)
    wall.panel(white,cx,cz+181,109,260,57,17,steps=2)
    cut(red,112,mirror([(2,195),(14,203),(23,200),(28,188),(23,177),(1,158)]))

    # A knotted scarf behind the paws. Each flake of the crescent overlaps
    # the next from tip to centre, with a toasted edge and butter highlight.
    cut(berry,87,mirror([(5,-115),(124,-92),(122,-140),(36,-173),(7,-173)]))
    cut(red,90,mirror([(3,-119),(122,-96),(117,-130),(20,-155),(4,-155)]))
    cut(red,93,[(100,-117),(141,-92),(205,-91),(179,-128),(128,-150)])
    cut(berry,94,[(102,-134),(148,-130),(187,-159),(140,-177)])
    oval(rose,114,-124,97,28,23)
    for s in (-1,1):
        def fold(color,d,pts):
            cut(color,d,[(s*x,y) for x,y in pts])
        fold(bark,98,[(109,-250),(188,-240),(181,-290),(152,-320),
                      (99,-334),(93,-327),(124,-293)])
        fold(honey,101,[(121,-254),(178,-242),(164,-288),(135,-313),
                        (107,-321),(137,-289)])
        fold(oat,103,[(146,-277),(169,-269),(151,-300),(118,-315)])
        fold(bark,104,[(85,-200),(138,-187),(186,-214),(196,-258),
                       (171,-279),(120,-289),(102,-261)])
        fold(honey,107,[(93,-205),(155,-188),(188,-233),(176,-258),
                        (122,-278),(110,-245)])
        fold(oat,109,[(143,-239),(177,-247),(140,-263),(118,-266)])
        fold(bark,111,[(30,-167),(78,-144),(124,-157),(154,-201),
                       (136,-241),(98,-268),(64,-254),(29,-235)])
        fold(honey,114,[(39,-161),(81,-143),(121,-157),(145,-198),
                        (127,-232),(91,-257),(62,-233)])
        fold(oat,117,[(76,-155),(107,-159),(128,-185),(91,-174),(64,-191)])
        fold(wood,117,[(85,-248),(120,-226),(140,-199),(128,-231),(92,-257)])
    band = mirror([(15,-127),(65,-135),(88,-155),(82,-192),(55,-236),
                   (39,-252),(15,-258)])
    cut(bark,120,band)
    cut(honey,123,[(x*.93,y+9) for x,y in band])
    cut(oat,126,mirror([(14,-126),(60,-132),(74,-150),(59,-176),(26,-159)]))
    oval(cream,-22,-142,129,22,7,10)
    for y in (-210,-222):
        cut(wood,127,mirror([(8,y),(48,y+7),(36,y-1),(7,y-4)]))
    for s in (-1,1):
        coin(copper,s*179,-193,133,46,45,7,14)
        oval(orange,s*179,-185,136,43,37)
        for dx in (-13,13):
            oval(copper,s*179+dx,-209,139,4,11,8)
