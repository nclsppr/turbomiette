"""Clockwork mascot perched on the rubber grip of the garage cable reel."""
from outdoor_mesh import X, Y, Z, soft_rectangle


def signal_bot(parts):
    # The reel faces the approach to the cable bridge after its half turn.
    right, front = -Y, -X
    navy, ink, ivory = 0x162136, 0x0A2033, 0xFFF3CF
    mint, petrol, aqua = 0x11B9B2, 0x086478, 0x73FFF1
    red, rose, honey = 0xF54138, 0xFF8191, 0xFFCE38
    steel, brass = (0xB9CDDE,.29,.8), (0xF9B955,.28,.66)

    def at(x,h,d=0):
        return right*x + Z*h + front*d

    def rim(c, w, h, r, n=2):
        return [c+right*x+Z*y for x,y in soft_rectangle(w,h,r,n)]

    def shell(mat, c, w, h, r, depth, bevel, n=2):
        # Half dimensions. The rolled lip catches light from either side.
        def edge(d, inset):
            return rim(c+front*d,w-inset,h-inset,r-inset,n)
        parts.loft(mat,[[c-front*depth],edge(-depth,bevel),edge(bevel-depth,0),
                        edge(depth-bevel,0),edge(depth,bevel),[c+front*depth]])

    def plate(mat,c,w,h,r):
        parts.tile(mat,rim(c,w,h,r))

    # A collar grips the 24 mm bar. Leave the red end stops visible.
    parts.lathe(navy,at(0,257),[(12,-22),(16,-22),(16,22),(12,22)],12,front)
    shell(mint,at(0,300),36,31,12,26,5)
    parts.lathe(steel,at(0,330),[(20,-2),(20,9),(17,10),(17,17)],10)
    plate(ivory,at(0,301,26.4),25,19,7)
    heart=[(0,-14),(15,1),(15,8),(10,13),(5,13),(0,8),
           (-5,13),(-10,13),(-15,8),(-15,1)]
    parts.tile(red,[at(x,301+h,27) for x,h in heart])

    # Hanging legs, gold cuffs and big red boots clear of the wound cable.
    for s in (-1,1):
        x=s*30
        parts.cord(petrol,[at(s*22,286),at(x,272,19),at(x,248,23)],9,7,front)
        parts.lathe(brass,at(x,255,23),[(12,-5),(12,4),(9,5)],8)
        shell(red,at(x,242,28),15,12,8,17,4,1)
        plate(ivory,at(x,238,45.6),11,2,1.7)

    # Headphones and a stepped bezel around the dark enamel display.
    head=at(0,382)
    shell(mint,head,62,44,21,35,9,3)
    parts.loft(ivory,[rim(head+front*d,w,h,r,3) for d,w,h,r in
                      [(31,58,40,19),(38,55,37,17),(39,50,32,13)]])
    parts.loft(ink,[rim(head+front*38,51,33,14,3),
                    rim(head+front*42,48,30,12,3),[head+front*42]])
    for s in (-1,1):
        n=right*s
        parts.lathe(petrol,head,[(26,60),(26,68),(22,71),(0,71)],12,n)
        parts.lathe(honey,head,[(18,70),(18,74),(15,77),(0,77)],12,n)
        parts.lathe(steel,head,[(9,77),(9,80),(0,80)],6,n)
        plate(aqua,at(s*21,387,42.6),7,12,6.8)
        plate(ivory,at(s*21-2,393,43.1),2.7,3,2.5)
        plate(rose,at(s*33,372,42.6),7,3,2.8)
    parts.cord(aqua,[at(x,369+.052*x*x,43.2) for x in (-9,-6,-3,0,3,6,9)],2.1,5,front)
    # Twin cream racing stripes follow the bend of the helmet.
    for s in (-1,1):
        for d,e,z,w in [(-35,-26,417,426),(-26,26,426,426),(26,35,426,417)]:
            parts.tile(ivory,[at(s*22+x,h+.65,t) for x,h,t in
                              [(-4,z,d),(-4,w,e),(4,w,e),(4,z,d)]])
    # A spring antenna with a two-tone beacon.
    parts.lathe(brass,at(0,426),[(12,-1),(12,4),(9,7),(0,7)],10)
    end=at(-10,462)
    parts.cord(steel,[at(0,433),end],3.8,7,front)
    parts.bead(red,end,(15,15,15),10,5)
    parts.bead(ivory,end-right*5+Z*6+front*12,(4,3,2.5),6,3,front)

    # One arm down, the other waving a horseshoe magnet at the drivers.
    for s in (-1,1):
        elbow=at(s*69,307+21*s,6)
        wrist=at(s*86,309+43*s,20)
        parts.cord(navy,[at(s*30,316),elbow,wrist],8,7,front)
        parts.lathe(brass,elbow,[(12,-10),(12,9),(9,12),(0,12)],9,front)
        parts.lathe(petrol,elbow,[(6,12),(6,14),(0,14)],6,front)
        step=(wrist-elbow).normalized()
        parts.lathe(steel,wrist,[(10,-7),(13,-5),(13,3),(10,5)],8,step)
        # Keep both poles within the width of the existing spool.
        base=wrist+step*6
        up=Z*s
        across=right*s
        fork=[base+across*x+up*z for x,z in
              [(-13,18),(-13,8),(-10,3),(-6,0),(6,0),(10,3),(13,8),(13,18)]]
        parts.cord(red,fork,(7,5),6,front)
        for tip in (fork[0],fork[-1]):
            parts.cord(steel,[tip,tip+up*7],(7,5),6,front)
