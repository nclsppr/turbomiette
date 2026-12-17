"""Pressed petals around little sewn sun buttons. Local units are stem heights."""
from math import cos, sin
from outdoor_mesh import Z, angles, ring


def sun_button(scene, top, right, up, front, smile):
    # Project the two front rings onto a single disk. A cylindrical seam
    # through the smile would stretch the stitches into the central pole.
    honey = 0xFFC038
    vertices, faces = scene.parts[honey]
    first = len(faces)
    scene.loft(honey, [
        [top-front*.046],
        ring(top+front*.024, right*.128, up*.128, 12),
        ring(top+front*.085, right*.109, up*.109, 12),
        [top+front*.109]
    ])
    chart = scene.canopies.setdefault(id(faces), {})
    def uv(i):
        d = vertices[i]-top
        x = d.dot(right)/right.length_squared
        y = d.dot(up)/up.length_squared
        return (smile+.5+3.25*x)/3, .5-3.25*y
    # The first twelve triangles close the back in plain honey paint.
    for i in range(first+12,len(faces)):
        chart[i] = [uv(j) for j in faces[i]]


def blossom(scene, top, h, normal, color, smile):
    # Always face the driver with the top of the button towards the sky.
    right = Z.cross(normal).normalized()*h
    up = normal.cross(right)
    front = normal*h
    large = smile is not None
    edge = {0xF494C1:0xFFBDD8, 0xF7BE52:0xFFDF7E,
            0x909AFA:0xC1B8FF, 0xFFF5DC:0xFFFBE4}[color]
    for i,a in enumerate(angles(6 if large else 5)):
        angle = a+.41*sin(h)
        ray = right*cos(angle)+up*sin(angle)
        side = normal.cross(ray)
        fold = .013+.019*cos(i*2.6+h)
        mid = top+ray*.184+front*fold
        wing = side*(.095 if large else .099)
        lip = mid+ray*.069+front*.033
        hem = [lip-ray*.014-wing*.92, lip+ray*.021-wing*.48,
               lip+ray*.021+wing*.48, lip-ray*.014+wing*.92]
        if large:
            # A notch gives the larger petals two upturned lobes.
            hem.insert(2,lip+front*.023)
        else:
            hem[1:3] = [lip+ray*.023]
        rim = [top+ray*.046, mid-wing, *hem, mid+wing]
        scene.loft(color, [[mid-front*.04],rim])
        # The two fans meet at a shared seam. The inner pair of darker
        # folds forms a small star behind the button.
        apex = mid+front*.068-ray*.012
        for mat,arc in ((edge,rim[2:-1]), (color,[*rim[-2:],*rim[:3]])):
            vertices,faces = scene.parts[mat]
            k = len(vertices)
            vertices.extend([apex,*arc])
            faces.extend((k,k+j,k+j+1) for j in range(1,len(arc)))
    if large:
        sun_button(scene,top,right,up,front,smile)
    else:
        scene.bead(0xFFC038,top+front*.034,(.101*h,.101*h,.065*h),6,3,normal)
