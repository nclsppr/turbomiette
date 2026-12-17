"""Two enamel flight scenes on the sectional garage door, in Core mm."""


def flight_panels(w, brass, chrome):
    ink, navy, denim = 0x15243A, 0x233956, 0x385C83
    cream, lemon, amber = 0xFFF4D7, 0xFFDE55, 0xFFA537
    scarlet, red = 0xFF613D, 0xB63336
    mint, sea, ice = 0x80EBDA, 0x168998, 0xE2F8FF

    # The two badges share a horizon and gold edging. Stop just short of
    # the embossed lip on each leaf. Leave all the hinges uncovered.
    z = 919
    for x, sky in [(670, 0xFD915A), (1630, navy)]:
        w.panel(navy, x,z,36,41,714,179,16,flush=True)
        w.paint(brass, x,z,42,704,169,13)
        w.paint(sky, x,z,43,694,159,9)
        for dx in (-331,331):
            w.screw(x+dx,z+61,43)

    def paint(mat, d, pts):
        # Single-sided enamel must face the racers in both renderers.
        assert sum(u*b-v*a for (u,v),(a,b) in zip(pts,pts[1:]+pts[:1])) > 0
        w.shape(mat, d, [(x+u,z+v) for u,v in pts])

    def glint(u, v, r):
        paint(cream, 48, [(u+r*a,v+r*b) for a,b in
            [(-1,0),(-.23,-.22),(0,-1.25),(.23,-.22),(1,0),(.23,.22),(0,1.25),(-.23,.22)]])

    # Dawn. A little racing plane over three receding ridges.
    x = 670
    w.disk(lemon, x+194,z+7,44,64,26)
    for u,v,width in [(-220,44,124),(-264,30,130),(111,29,120),(187,14,174)]:
        w.paint(cream,x+u,z+v,45,width,7,3)
    paint(0xC35658,46,[(-344,-73),(344,-73),(344,13),(281,-8),(234,19),
                       (127,-39),(-105,-47),(-224,12),(-275,-15),(-344,7)])
    paint(sea,47,[(-343,-77),(343,-77),(343,-18),(267,-37),(202,-12),
                  (122,-54),(-170,-60),(-304,-22),(-343,-35)])
    paint(navy,48,[(-341,-78),(341,-78),(341,-56),(258,-42),(139,-68),
                   (-178,-64),(-240,-39),(-341,-65)])
    for i, length in enumerate((163,116,139)):
        w.paint(cream,x-119-length/2,z-4-i*12,49,length,5,2)

    # Domed cockpit, two wings, a pale stripe on the rudder and a silver prop.
    w.disk(navy,x+8,z+13,50,31,18)
    w.disk(mint,x+8,z+13,51,25,16)
    w.paint(ice,x+15,z+29,52,18,5,2)
    paint(red,53,[(20,14),(-55,60),(-80,57),(-42,9)])
    paint(ink,54,[(-28,-34),(49,-29),(76,-13),(74,14),(53,20),
                  (-96,1),(-128,29),(-156,28),(-138,-14)])
    paint(scarlet,55,[(-32,-20),(66,-14),(66,10),(51,15),
                      (-99,-5),(-131,24),(-149,23),(-134,-10)])
    paint(lemon,56,[(-144,12),(-115,10),(-122,17),(-146,18)])
    paint(cream,56,[(-107,-11),(52,1),(52,6),(-86,-6)])
    paint(red,57,[(-77,-67),(-52,-69),(16,-13),(-31,-11)])
    paint(amber,58,[(-65,-61),(-55,-62),(2,-18),(-27,-17)])
    w.paint(brass,x+64,z-3,57,21,40,5)
    w.paint(chrome,x+83,z-1,58,9,92,4)
    w.disk(navy,x+83,z-1,59,13,12)
    w.disk(lemon,x+83,z-1,60,7,10)

    # Night. A crescent cut from a gold disc and a folded mountain skyline.
    x = 1630
    w.disk(lemon,x+221,z+15,44,47,24)
    w.disk(navy,x+238,z+24,45,44,24)
    for u,v,r in [(-292,26,10),(-219,53,6),(-157,19,8),(-92,52,10),
                  (77,-32,7),(149,11,10),(105,47,5),(291,21,9)]:
        glint(u,v,r)
    paint(denim,46,[(-344,-74),(344,-74),(344,-17),(313,-32),(242,-2),(139,-55),
                    (79,-46),(-44,-73),(-191,-42),(-292,-2),(-344,-35)])
    paint(ice,47,[(208,-20),(234,-15),(242,-22),(253,-12),(276,-16),(242,-2)])
    paint(ice,47,[(-327,-26),(-303,-16),(-298,-22),(-280,-13),(-250,-20),(-292,-2)])
    paint(sea,48,[(-341,-78),(341,-78),(341,-36),(232,-64),(186,-41),
                  (104,-65),(-183,-74),(-274,-47),(-341,-56)])

    # The rocket climbs away from the ridge. Layered fins flank a porthole.
    paint(scarlet,49,[(-260,-49),(-64,-41),(-59,-14)])
    paint(lemon,50,[(-192,-41),(-55,-38),(-57,-20)])
    paint(red,51,[(-88,7),(-33,-23),(-14,8),(-51,17)])
    paint(red,51,[(-72,-70),(-21,-59),(-1,-21),(-33,-25)])
    paint(chrome,52,[(-72,-44),(-39,-38),(-46,-13),(-77,-14)])
    paint(mint,53,[(-56,-45),(-17,-42),(51,-20),(115,51),(22,47),(-22,23),(-61,-8)])
    paint(ice,54,[(-52,-15),(50,6),(87,47),(26,43),(-19,18)])
    paint(scarlet,55,[(51,-20),(81,6),(115,51),(55,51),(23,46)])
    paint(scarlet,56,[(-108,-53),(-37,-39),(6,-9),(-49,-18)])
    w.knob(brass,x+3,z+4,54,[(27,0),(27,5),(23,8),(0,8)],14)
    w.disk(navy,x+3,z+4,63,20,16)
    w.disk(mint,x+9,z+10,64,6,10)
