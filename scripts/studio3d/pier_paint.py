"""Varnished slats and a pair of toy stamps on the two remaining sand atlas strips."""
from math import atan2, cos, hypot, sin, tau
from toy_paint import mix, shade

PINE, STAMPS = 0xDB954C, 0xF1BD71
ink, milk, gold = (26,39,82), (255,251,218), (255,190,44)
teal, rose = (11,157,181), (255,139,119)


def pine(x, y, grain):
    # Two different cuts of the same timber, mirrored down the gangway.
    high = y >= 32
    v = (y-3) % 29
    knots = [(74,13),(18,21)] if high else [(45,8),(108,16)]
    k = min(hypot((x-a)*.33,v-b) for a,b in knots)
    w = v+.52*sin(x*.15+v*.27)+1.8*sin(x*.061+v*.18)+3*cos(k*.45)*max(0,1-k*.13)
    value = 5*cos(w*1.4)+5*sin(w*2.7)+grain*5+4*sin(.1*x+w*.29)
    wood = shade((222,141,67) if high else (240,167,83), value)
    wood = mix(wood, (162,80,34), .31*max(0,1-abs(k-1.9))+.43*max(0,1-k))
    # The cut edge catches a little of the same grain as the board.
    seam = .49+.12*sin(.118*x)+.036*sin(.5*x+w)
    wood = mix(wood, (130,53,25), seam*max(0,abs(v-14.5)-13))
    return mix(wood,(255,222,156),.8*max(0,1-abs(v-1.3)))


def crest(x, y):
    # Looking up the ramp, the first print recalls the spouting whale
    # on the bucket. The one beyond the crest belongs to the crab king.
    whale = x >= 60
    u, v = x%60-30, y-32
    r = hypot(u,v)
    if r > 28:
        return shade((224,152,72), 6*sin(y*2.3+.9*cos(x*.4)))
    if r > 26:
        return ink if r > 27 else gold
    if r > 22:
        return milk if r > 25 or r < 23 or sin(24*atan2(u,v)+r)>.28 else (232,80,57)
    if r > 20.6:
        return ink
    a = abs(u)
    color = shade((36,105,183), -v*1.4)
    for h, hue in [(7,teal),(10,(130,242,224)),(11,(19,160,191)),(15,(9,112,163))]:
        if v>h+1.25*sin(u*.42+h):
            color=hue
    for dx,dy,k in [(-14,-11,1.9),(12,-13,1.6),(16,6,1.25),(-10,14,1.3)]:
        if abs(u-dx)+abs(v-dy)*.78<k:
            color=milk
    if whale:
        # Broad flukes, ivory belly, fountain and glossy eye.
        if ((u-10)*.68)**2+(v+1-(10-u)*.82)**2<10 and 3<u<16:
            color=teal
        if hypot((u-15)*.8,v+6-.8*(15-u))<3.2 or hypot(u-9,v+6-.85*(u-9))<3.3:
            color=(65,234,206)
        d = hypot((u+3)*.82,v-2.5)
        if d < 10:
            color=ink if d>9.1 else milk if v>5+.18*u else shade((52,223,209),-v*5)
        if hypot((u-3)*.73,v-6-.52*(u-3))<2.7:
            color=teal
        if -11<u<-5 and abs(v-5.1+.21*(u+8)**2)<.71:
            color=ink
        if hypot(u+7,v-3)<1.37:
            color=rose
        if abs(u+4)<6 and abs(v+14-.2*(abs(u+4)-4)**2)<1.2 or hypot(u+4,v+17)<1.47:
            color=milk
        eye = hypot(u+8,v)
        glint = hypot(u+8.55,v+.7)
    else:
        # Hinged claws, six small feet and a gilded three-point crown.
        limb = (234,58,45)
        if any(hypot(a-x,v-y)<2.1 for x,y in [(7,11),(10,9),(11,6),(12,3)]):
            color=limb
        if hypot(a-14,v+1.7)<4.1 and v+2.5>-abs(a-14)*1.4:
            color=(255,88,56)
        if hypot(u*.66,v-4)<7.7:
            color=ink if hypot(u*.66,v-4)>6.8 else shade((255,79,56),-v*2.5)
        if abs(u)<4 and abs(v-7+.18*u*u)<.79:
            color=ink
        if hypot(a-7.2,v-4)<1.6:
            color=rose
        if a<5.7 and -9>v>-17+1.45*min(a,5.7-a):
            color=milk if -12<v<-11 else gold
        if hypot(u,v+14)<1:
            color=limb
        eye = hypot(a-5.3,v+3.3)
        glint = hypot(a-5,v+4)
        if eye<5.3:
            color=limb if eye>4.23 else milk
    if eye<2.36:
        color=milk if glint<.82 else ink
    return color


def paint(key, x, y, grain):
    if key == PINE:
        return pine(x,y,grain)
    # Supersample only these tiny decals. Leave the existing sand grain intact.
    shades = [crest(x+i,y+j) for i in (-.25,.25) for j in (-.25,.25)]
    return tuple(sum(c)*.25 for c in zip(*shades))
