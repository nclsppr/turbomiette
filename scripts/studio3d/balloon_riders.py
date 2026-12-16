"""Painted wooden passengers on Dodo Rodéo's wardrobe, in millimetres."""
from dollhouse import Inlay
from outdoor_mesh import Z, ring

ink, white, cream, gold = 0x30214E, 0xFFFCF5, 0xFFDD91, 0xFFB32D
pink, coral, mint, plum = 0xEF4C91, 0xF9585E, 0x25CBC1, 0x76419D
caramel, amber, biscuit, skin = 0xDF5309, 0xFF801B, 0xFFC16E, 0xFFD3A0


def passenger(scene, balloon, front, malia):
    # The back of each wooden portrait sits between the two suspension cords.
    card = Inlay(scene, balloon-Z*122, front)
    patch, oval = card.patch, card.oval
    if malia:
        # Bob, violet jacket and round glasses, as on the fridge magnet.
        patch(0x834230, [(-30,-14),(-28,6),(-22,20),(-10,27),(3,29),
                         (17,25),(26,13),(32,-15),(25,-21),(-23,-22)], 6, 7)
        patch(plum,[(-22,-30),(-18,-18),(0,-11),(18,-18),(22,-30)],9,7)
        patch(amber,[(-2,-16),(2,-16),(2,-30),(-2,-30)],10)
        oval(skin,0,1,23,23,11,6,steps=16)
        patch(0xE39130,[(-25,1),(-24,15),(-18,23),(-8,28),(3,29),(15,26),
                        (23,19),(27,7),(17,10),(9,14),(1,20),(-5,14),(-16,10)],13,7)
        patch(cream,[(-21,16),(-16,23),(-8,26),(-15,21)],14)
        patch(ink,[(-6,-9),(0,-11),(7,-9),(4,-14),(0,-15),(-4,-13)],12)
        patch(coral,[(-3,-13),(1,-12),(4,-13),(1,-14)],13)
        patch(caramel,[(-3,1),(3,1),(3,3),(-3,3)],14,3)
        for side in (-1,1):
            oval(coral,side*15,-7,4,2,12,steps=8)
            eye = card.at(side*10,2,15)
            # A raised copper rim with its outside edge sunk into the face.
            scene.loft(caramel,[ring(eye-front*4.3,card.u*10,Z*10,14),
                                ring(eye,card.u*9.3,Z*9.3,14),
                                ring(eye-front*1.3,card.u*7.3,Z*7.3,14)])
            card.glint(cream,side*10-6,8,1.3,15.45)
    else:
        # Pampy's soft folded ears frame a golden face and a mint kerchief.
        patch(mint,[(-22,-14),(22,-14),(18,-30),(-18,-30)],8,7)
        for side in (-1,1):
            oval(caramel,23*side,1,10,19,9,10,tilt=-6*side,steps=12)
        oval(amber,0,2,23,22,11,7,steps=16)
        patch(gold,[(-14,19),(-6,26),(-10,28),(2,27),(0,30),(9,26),(14,20),
                    (3,22),(6,18),(-4,21)],12,3)
        oval(ink,0,-11,9,8,12,steps=10)
        oval(coral,0,-16,5,5,13,steps=10)
        for side in (-1,1):
            oval(cream,side*11,13,4,2,12,steps=7)
        # One outline around both cheeks keeps the centre seam free of
        # overlapping faces, even under the nose in the oblique view.
        muzzle = [(0,-2.85),(3.2,-1.3),(8.8,-1.3),(13.3,-3.5),(15,-7),
                  (13.3,-10.5),(8.8,-12.7),(3.2,-12.7),(0,-11.15)]
        patch(biscuit, muzzle+[(-x,z) for x,z in muzzle[-2:0:-1]],15,4)
        oval(ink,0,-3,6,4.5,17,4,steps=10)
        oval(white,-2,-1,1.6,.9,18,steps=6)

    for side in (-1,1):
        x, z = side*10, 2 if malia else 5
        oval(ink,x,z,4,5,13,2.2,steps=10)
        oval(white,x-1,z+2,1.6,1.6,14,steps=7)
        # Paws and hands overlap the golden rail of the basket below.
        hand = card.at(side*18,-28,14)
        scene.loft(skin if malia else biscuit,
                   [ring(hand-front*6,card.u*5.7,Z*5.2,9),
                    ring(hand-front,card.u*5.1,Z*4.6,9),[hand]])

    heart = [(0,5),(5,9),(10,8),(12,3),(10,-2),(0,-11),
             (-10,-2),(-12,3),(-10,8),(-5,9)]
    patch(pink if malia else mint, [(x,z-48) for x,z in heart], 10, 4)
    card.glint(white,-5,-44,2,11)
