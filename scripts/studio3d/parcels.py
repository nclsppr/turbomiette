"""Hand-wrapped presents with folded paper, cut foil stars and double satin bows."""
from math import sin, cos, pi, tau
import runpy
from pathlib import Path
from mathutils import Vector

kit = runpy.run_path(str(Path(__file__).with_name('outdoor_mesh.py')))
X, Y, Z = kit['X'], kit['Y'], kit['Z']
rectangle, ring = kit['soft_rectangle'], kit['ring']


def build(name, width, depth, paper, lid, ribbon, trim):
    gift = kit['Set'](name)
    w, d, h = width / 2, depth / 2, width * .61
    band = width * .064
    foil = (trim,.28,.45)

    def parcel(mat, center, a, b, height, fillet, u=X, v=Y, axis=Z):
        def loop(offset, z):
            return [center + u*x + v*y + axis*z for x,y in rectangle(
                a-offset,b-offset,max(.2,fillet-offset),4)]
        r = fillet*.85
        gift.loft(mat, [[center], loop(r,0), loop(.21*r,.18*r), loop(0,r),
                        loop(0,height-r), loop(.21*r,height-.18*r),
                        loop(r,height), [center+axis*height]])

    parcel(paper,Vector(),w-3,d-3,h-14,6)
    parcel(lid,Z*(h-19),w,d,19,4)
    # Foil starbursts on the wrapper, registered across the corners.
    for sign in (-1,1):
        for u,v,a,b in [(X, -Y, w, d), (Y, X, d, w)]:
            for j in range(3):
                for i in (-2,-1,1,2):
                    radius = (8 if (j+i)%2 == 0 else 4) * width/270
                    c = u*(a*(i*.34+.055*(j%2)))+v*((b-2.6)*sign)+Z*((h-22)*(.22+.28*j))
                    pts = [c+(u*cos(n*pi/5+1.57)+Z*sin(n*pi/5+1.57))*radius*(.46 if n%2 else 1)
                           for n in range(10)]
                    gift.tile(foil, pts if sign==1 else list(reversed(pts)))
    for i,(u,v,a,b) in enumerate([(X,Y,w,d),(Y,-X,d,w)]):
        # Continuous ribbon across the lid and down opposite sides.
        parcel(ribbon, Z*(h+.2+2.6*i), a+.75, band, 2.45, 1, u,v,Z)
        for side in (-1,1):
            parcel(ribbon,u*(a+.06)*side+Z*.8,1.52,band,h+1+2.4*i,1,u,v,Z)
            for edge in (-1,1):
                delta = v*(band-3)*edge
                gift.cord(foil,[delta+u*(a+1.65)*side+Z*3,delta+u*(a+1.65)*side+Z*(h-2),
                                delta+u*(a-2)*side+Z*(h+2.9+2.6*i),delta+Z*(h+2.9+2.6*i)],.78,5,v)
    for i in range(4):
        # Hollow loops. Tilt the four bands individually and roll their rims.
        t = i*pi/2+.38
        vec, perp = X*cos(t)+Y*sin(t), Y*cos(t)-X*sin(t)
        start = Z*(h+9)
        curve = []
        for j in range(21):
            a = tau*j/20
            arm = w*(.22-.045*(i%2))*(1-cos(a))
            rise = .5*arm + .088*w*sin(a)
            curve.append(start+vec*arm+perp*(sin(a)*.04*w)+Z*(7+rise))
        sections = []
        for j,c in enumerate(curve[:-1]):
            tangent = (curve[j+1]-curve[j-1 if j else 19]).normalized()
            across = (perp+.15*Z*cos(tau*j/20)).normalized()
            sections.append(ring(c,across*(band*.69),tangent.cross(across)*1.6,8))
        gift.loft(ribbon,sections,True)
        for j in [0,4]:
            gift.cord(foil,[row[j] for row in sections],.82,5,perp,True)
    gift.bead(foil,Z*(h+23),(17,16,15),12,8)
    # A paper tag tied at the knot, with a stamped holly sprig.
    p = Vector((w*.49,-d*.56,h+.3))
    u,v = X*.8-Y*.6,Y*.8+X*.6
    parcel(0xFFF2C6,p,29,17,1.5,.7,u,v)
    gift.cord(foil,[Z*(h+22), X*36-Y*35+Z*(h+10),p-u*21+Z*2],1.2,6)
    for sign in [-1,1]:
        gift.bead(0x1A9367,p+u*6+v*6*sign+Z*2.2,(10,4,1.2),9,4)
    for a in range(3):
        gift.bead((0xE43247,.34,0),p+Z*4+u*(2+3*sin(a*tau/3))+v*3*cos(a*tau/3),(3.1,3.1,2.7),8,4)
    gift.save()


build('ribbon',340,250,0xA01E43,0xDE3052,(0xFFBC38,.33,.13),0xFFF0A3)
build('square',210,220,0x0F777C,0x1CA1A1,(0xFE6340,.37,0),0xFFE88E)
