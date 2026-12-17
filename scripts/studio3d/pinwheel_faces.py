"""Fixed enamel buttons for the two spinning paper wheels. Units are mm."""
from math import cos, sin

from outdoor_mesh import Z, angles, ring


def folded_paper(parts, sections, tint, lining):
    """Two continuous skins meeting at the crease. Inlay a small four-point
    star directly into the front panel to avoid a second coplanar surface."""
    for paint, columns in ((tint, (0,1,2,3,4,5)), (lining, (5,6,0))):
        vertices, faces = parts.parts[(paint,.48,0)]
        rows = []
        for section in sections:
            if len(section)==1:
                rows.append([len(vertices)]*len(columns))
                vertices.extend(section)
            else:
                rows.append(list(range(len(vertices),len(vertices)+len(columns))))
                vertices.extend(section[i] for i in columns)
        for i,(a,b) in enumerate(zip(rows,rows[1:])):
            for j in range(len(columns)-1):
                quad = (a[j],a[j+1],b[j+1],b[j])
                if i!=2 or j!=3:
                    faces.append(tuple(dict.fromkeys(quad)))
                    continue
                centre = sum((vertices[k] for k in quad), Z*0)*.25
                star = []
                for k,start in enumerate(quad):
                    end = quad[(k+1)%4]
                    valley = vertices[start].lerp(centre,.78)
                    tip = vertices[start].lerp(vertices[end],.5).lerp(centre,.09)
                    star.extend((valley,tip))
                first = len(vertices)
                vertices.extend(star)
                for k,start in enumerate(quad):
                    end = quad[(k+1)%4]
                    v = first+2*k
                    faces.extend(((start,end,v+1),(start,v+1,v),
                                  (end,first+(2*k+2)%8,v+1)))
                parts.loft((0xFFFCDF,.48,0),[star,[centre]])


def medallion(parts, hub, normal, radius, day):
    # Project the vertical onto the face. Both expressions must be upright
    # when seen from the sand, regardless of the tilt or angle of the vanes.
    right = Z.cross(normal).normalized()
    up = normal.cross(right)
    scale = radius / 147

    def at(x, y, z):
        return hub + (right*x + up*y + normal*z)*scale

    def enamel(color):
        return (color, .32, 0)

    gold, honey, milk = map(enamel, (0xFFBD24, 0xF87620, 0xFFFCDF))
    ink, blush = map(enamel, (0x331D49, 0xFF6267))
    blue, sky = map(enamel, (0x273695, 0x77DEFF))

    def circle(r,z,count=20):
        return ring(at(0,0,z),right*r*scale,up*r*scale,count)

    def button(color,x,y,rx,ry,z,depth,steps=8):
        rim = ring(at(x,y,z),right*rx*scale,up*ry*scale,steps)
        parts.loft(color,[rim,[at(x,y,z+depth)]])

    def arc(color,x,y,width,drop,weight,z):
        # A shallow U with tapered ends. The underside enters the enamel.
        profile = []
        for k in (-1,-.55,0,.55,1):
            p = at(x+k*width,y+drop*k*k,z)
            if abs(k)==1:
                profile.append([p])
            else:
                profile.append([p+up*weight*scale,p+normal*1.8*scale,
                                p-up*weight*scale,p-normal*2*scale])
        parts.loft(color,profile)

    # The rear flange clears the nearest fold throughout a full turn.
    parts.loft(honey if day else blue,[[at(0,0,13)],circle(39,13),circle(42,18)])
    parts.loft(milk if day else sky,[circle(42,18),circle(41,23),circle(36,25)])
    parts.loft(gold if day else blue,[circle(36,25),circle(30,29),[at(0,0,32)]])
    if day:
        for a in angles(10):
            def ray(r,t,z):
                return at(r*cos(a)-t*sin(a),r*sin(a)+t*cos(a),z)
            parts.loft(honey,[[ray(39,-8,18),ray(53,0,16),ray(39,8,18)],
                              [ray(43,0,24)]])
        for s in (-1,1):
            button(ink,14*s,5,4.9,7,31.2,3,10)
            button(milk,14*s-1,7,1.7,2,33.4,1.4,6)
            button(blush,21*s,-6,5.2,3.5,30.2,2)
        arc(ink,0,-11,9,6,2,31.9)
    else:
        # A curved moon cradles a sleeping face. Each strip follows the dome.
        outside = [(-21,23),(-29,14),(-32,1),(-29,-13),(-19,-25),
                   (-4,-31),(11,-29),(23,-21),(30,-10)]
        inside = [(-21,23),(-21,12),(-18,3),(-13,-5),(-6,-11),
                  (3,-14),(13,-15),(22,-14),(30,-10)]
        for i in range(len(outside)-1):
            outline = [outside[i],outside[i+1],inside[i+1],inside[i]]
            parts.tile(gold,[at(x,y,33-.004*(x*x+y*y)) for x,y in dict.fromkeys(outline)])
        for x,y,r in ((6,21,7),(-9,14,3.5),(22,11,4)):
            outline = [at(x+cos(a)*k,y+sin(a)*k,31.7)
                       for a,k in zip(angles(8),[r,r*.36]*4)]
            parts.loft(milk,[outline,[at(x,y,34)]])
        for s in (-1,1):
            arc(milk,5+s*11,2,7,5,1.9,32)
            button(blush,5+s*16,-4,4,2.6,31.6,1.9)
        arc(milk,5,-7,4.2,3,1.5,32)
