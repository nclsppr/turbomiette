"""Build the GLB and ARKit USDZ from the exact same indexed, Y-up triangles."""
import json
import math
import os
from pathlib import Path
import struct
import subprocess
import sys
import zlib
import leaf_paint
import winter_paint
import toy_paint
import season_paint
import helmet_paint
import bakery_paint
import garage_paint
import nursery_paint
from pxr import Sdf, Usd, UsdGeom, UsdShade, UsdUtils, UsdValidation

folder, name = sys.argv[1:]
work = Path(folder).resolve()
data = json.loads((work / (name + '.json')).read_text())
palette = data['colors']
side = 2 ** math.ceil(math.log2(max(2, math.sqrt(len(palette)))))
finishes = {'Soft': (.79, 0), 'Enamel': (.32, 0), 'Metal': (.26, .47),
            'Glow': (.34, 0), 'Glass': (.22, 0)}
has_glass = any(g['finish'] == 'Glass' for g in data['groups'])

# Ordinary swatches keep their original texel size in the top left.
# Extra rows hold the painted charts without introducing new draw calls.
button = palette.index([255,192,56]) if name == 'forest-edge' else None
foliage = sorted({p[6][0] for g in data['groups'] for p in g['vertices']
                  if isinstance(p[6], list) and len(p[6]) == 3 and p[6][0] != button})
width = height = side*8
helmet = name in helmet_paint.LIVERIES
if helmet:
    assert len(foliage) == 1
if foliage:
    assert height <= 64 and len(foliage) <= 28
    width = height = 256 if len(foliage) <= 6 else 512
    chart = helmet_paint if helmet else leaf_paint
    columns = width//chart.WIDTH
    assert 64 + math.ceil(len(foliage)/columns)*chart.HEIGHT <= height


# Slide U only within a colour's strip. The two outer texels on
# both sides repeat the endpoints, even after Meshopt quantisation.
def uv(index, shade=0):
    if isinstance(index, list) and len(index) == 3:
        color, u, v = index
        assert 0 <= u <= 1 and 0 <= v <= 1
        if color == button:
            # Three 64 px faces alongside the 64 px paint palette.
            return (64+192*u)/width, 64*v/height
        slot = foliage.index(color)
        # Slide occluded leaves a few texels toward the cooler underside.
        x = (slot % columns)*chart.WIDTH + 4 + u*chart.PERIOD
        if helmet or name in garage_paint.MODELS or name in ('nursery', 'croissant', 'tartine', 'breakfast-details', 'plush', 'bedroom-details', 'picnic', 'skates', 'sandbox'):
            # Printed hems, seams and stitches must stay at the same height.
            offset = v*(chart.HEIGHT-6)
        elif name in ('fir', 'winter-edge'):
            # Keep enamel, jacquard and drum lacing level across faces. Occluded needles
            # sample a darker stretch nearer their stem.
            offset = v*58 if winter_paint.fixed_band(palette[color]) else 6 + v*52 - shade
        else:
            offset = v*52 + shade
        y = 64 + slot//columns*chart.HEIGHT + 3 + offset
        return x/width, y/height
    if isinstance(index, list):  # Blender has its origin at bottom left
        u, v = index
        assert 0 <= u <= 1 and 0 <= v <= 1
        return u, 1-v
    return ((index % side * 8 + 2.5 + .5 * shade) / width, (index // side * 8 + 4) / height)


def coordinates(batch):
    shades = batch.get('shade')
    if batch['finish'] not in ('Glow', 'Glass'):
        assert shades and len(shades) == len(batch['vertices'])
        assert all(0 <= s <= 6 for s in shades)
    return [uv(p[6], shades[i] if shades else 0) for i, p in enumerate(batch['vertices'])]


def png(width, height, pixels, rgba=False):
    def chunk(tag, b):
        return struct.pack('>I', len(b)) + tag + b + struct.pack('>I', zlib.crc32(tag + b))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>II5B', width, height, 8, 6 if rgba else 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(pixels, 9)) + chunk(b'IEND', b''))


def atlas():
    def pixel(x, y):
        rgb = palette[min(len(palette)-1, y//8*side+x//8)]
        # Preserve the original colour in the light. A soft cool falloff
        # keeps dark ink readable and gives snow and enamel some depth.
        t = min(1, max(0, (x % 8 - 2) / 3))
        return bytes(round(c - max(0, c - 20) * t * scale)
                     for c, scale in zip(rgb, (.38, .34, .28)))

    pixels = [bytearray(1+width*3) for _ in range(height)]
    for y in range(side*8):
        pixels[y][1:1+side*24] = b''.join(pixel(x,y) for x in range(side*8))
    if button is not None:
        assert side == 8 and width == 256
        for y, row in enumerate(season_paint.sun_buttons()):
            pixels[y][1+64*3:] = row
    for slot, color in enumerate(foliage):
        x, y = (slot%columns)*chart.WIDTH, 64 + slot//columns*chart.HEIGHT
        if helmet:
            pattern = helmet_paint.pattern(name, palette[color])
        elif name == 'forest-grove' and palette[color][0] > palette[color][1]:
            pattern = leaf_paint.oak(palette[color])
        elif name in garage_paint.MODELS:
            pattern = garage_paint.pattern(name, palette[color])
        elif name in ('croissant', 'tartine', 'breakfast-details'):
            pattern = bakery_paint.pattern(name, palette[color])
        elif name in ('picnic', 'skates', 'sandbox'):
            pattern = season_paint.pattern(name, palette[color])
        elif name == 'nursery':
            pattern = nursery_paint.pattern(palette[color])
        elif name in ('plush', 'bedroom-details'):
            pattern = toy_paint.pattern(palette[color])
        elif name in ('fir', 'winter-edge'):
            pattern = winter_paint.pattern(palette[color])
        else:
            pattern = leaf_paint.leaves(palette[color], name.startswith('park-'))
        for j, row in enumerate(pattern):
            pixels[y+j][1+3*x:1+3*x+len(row)] = row
    return png(width, height, b''.join(pixels))


def glazing():
    # Soft sky tint near the seals and two tapered glints at the shoulders.
    # Leave the eye line clear. Both engines filter the same small RGBA map.
    def glint(u, v, x, y, length, width):
        t = (v-y)/length
        if not 0 < t < 1:
            return 0
        d = abs(u - x - .32*(v-y))
        return min(1, max(0, (width*math.sin(math.pi*t)**.6 - d)*180 + .5))

    def pixel(u, v):
        rim = max(abs(2*u-1)**6, v**9, .6*(1-v)**10)
        shine = max(glint(u, v, .043, .45, .51, .021),
                    .7*glint(u, v, .148, .63, .27, .009),
                    .8*glint(u, v, .856, .05, .32, .013))
        return bytes((round(143+94*shine), round(208+40*shine), 255,
                      round(10 + 51*rim + 96*shine)))

    w, h = 128, 64
    pixels = b''.join(b'\x00' + b''.join(pixel((x+.5)/w, 1-(y+.5)/h) for x in range(w))
                      for y in range(h))
    return png(w, h, pixels, rgba=True)


def lantern_light():
    # Use the existing UVs. Four texels per swatch cover the full range
    # of baked occlusion without adding a light or splitting the mesh.
    from pond_lantern import emission
    assert not foliage and not has_glass
    colors = [int.from_bytes(bytes(c), 'big') for c in palette]
    assert emission.keys() <= set(colors)
    size = side*4
    rows = [bytearray(1+size*3) for _ in range(size)]
    for i, color in enumerate(colors):
        if color in emission:
            x, y = i%side*4, i//side*4
            for row in rows[y:y+4]:
                row[1+x*3:1+x*3+12] = emission[color].to_bytes(3,'big')*4
    return png(size, size, b''.join(rows))


lantern = lantern_light() if name == 'pond' else None


def glb():
    binary = bytearray()
    doc = dict(asset=dict(version='2.0', generator='TurboMiette Studio'), scene=0,
               scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[],
               bufferViews=[], textures=[dict(source=0, sampler=0)],
               samplers=[dict(magFilter=9729, minFilter=9729)])

    def view(blob):
        i = len(doc['bufferViews'])
        doc['bufferViews'].append(dict(buffer=0, byteLength=len(blob), byteOffset=len(binary)))
        binary.extend(blob)
        binary.extend(bytes(-len(binary) % 4))
        return i

    def attribute(rows, fmt, typ, scalar=5126, bounds=False):
        pack = struct.Struct('<' + fmt).pack
        data = b''.join(pack(*row) for row in rows)
        desc = dict(bufferView=view(data), componentType=scalar, type=typ, count=len(rows))
        if bounds:
            desc.update(min=list(map(min, zip(*rows))), max=list(map(max, zip(*rows))))
        doc['accessors'].append(desc)
        return len(doc['accessors']) - 1

    doc['images'] = [dict(bufferView=view(atlas()), mimeType='image/png')]
    if lantern:
        doc['images'].append(dict(bufferView=view(lantern), mimeType='image/png'))
        doc['textures'].append(dict(source=1, sampler=0))
    if has_glass:
        doc['images'].append(dict(bufferView=view(glazing()), mimeType='image/png'))
        doc['samplers'].append(dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071))
        doc['textures'].append(dict(source=1, sampler=1))
    for part, pivot in data['nodes'].items():
        prims = []
        for batch in data['groups']:
            if batch['node'] != part:
                continue
            finish = batch['finish']
            rough, metal = finishes[finish]
            info = dict(name=finish,pbrMetallicRoughness=dict(
                baseColorTexture=dict(index=0), metallicFactor=metal, roughnessFactor=rough))
            if finish == 'Glass':
                info['pbrMetallicRoughness']['baseColorTexture'] = dict(index=1)
                info['alphaMode'] = 'BLEND'
            if finish == 'Glow':
                info.update(emissiveFactor=[1,.94,.76], emissiveTexture=dict(index=0))
            if lantern and finish == 'Soft':
                info.update(emissiveFactor=[1,1,1], emissiveTexture=dict(index=1))
            if info not in doc['materials']:
                doc['materials'].append(info)
            v = batch['vertices']
            attrs = dict(POSITION=attribute([p[:3] for p in v], '3f', 'VEC3', bounds=True),
                         NORMAL=attribute([p[3:6] for p in v], '3f', 'VEC3'),
                         TEXCOORD_0=attribute(coordinates(batch), '2f', 'VEC2'))
            indices = batch['indices']
            if part == 'Body' and (name in ('workshop-walls','park-edge','forest-edge') or
                                   (name == 'winter-edge' and finish == 'Soft')):
                # Group opposite walls, flower beds or snowbanks before meshopt. The
                # Web renderer can then trim a hidden side from either
                # end of one draw, even when both share the same paint.
                axis = 2 if name == 'winter-edge' else 0
                triangles = (indices[i:i+3] for i in range(0, len(indices), 3))
                ordered = sorted(triangles, key=lambda face: sum(v[j][axis] for j in face) // 3)
                indices = [j for face in ordered for j in face]
            index = attribute([(n,) for n in indices], 'I','SCALAR',5125)
            prims.append(dict(attributes=attrs, indices=index, material=doc['materials'].index(info)))
        assert prims, part
        doc['scenes'][0]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append(dict(name=part, mesh=len(doc['meshes']), translation=pivot))
        doc['meshes'].append(dict(primitives=prims))
    doc['buffers'] = [dict(byteLength=len(binary))]
    source = json.dumps(doc, separators=(',',':'), allow_nan=False).encode()
    source += b' ' * (-len(source) % 4)
    header = struct.pack('<4sIII4s', b'glTF', 2, 28+len(source)+len(binary), len(source), b'JSON')
    path = work / (name+'.source.glb')
    path.write_bytes(header + source + struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    subprocess.run(['node', '-e', """
      const validator=require('gltf-validator'),file=process.argv[1];
      validator.validateBytes(require('fs').readFileSync(file)).then(({issues})=>{
        if(issues.numErrors || issues.numWarnings) {
          console.error(issues.messages.slice(0,8)); process.exitCode=1;
        }
      });
    """, str(path)], check=True)
    subprocess.run(['gltfpack','-i',str(path),'-o',str(work/(name+'.glb')),
                    '-cc','-ce','ext','-vp','16','-kn','-km'] + (['-vt','16'] if foliage else []),check=True)


def usdz():
    texture = name + '-palette.png'
    (work / texture).write_bytes(atlas())
    images = [work / texture]
    if lantern:
        images.append(work / (name + '-light.png'))
        images[-1].write_bytes(lantern)
    if has_glass:
        images.append(work / (name + '-glass.png'))
        images[-1].write_bytes(glazing())
    stage = Usd.Stage.CreateNew(str(work / (name+'.usdc')))
    root = UsdGeom.Xform.Define(stage, '/Studio')
    stage.SetDefaultPrim(root.GetPrim())
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    t = Sdf.ValueTypeNames
    materials = {}
    for batch in data['groups']:
        kind = batch['finish']
        if kind in materials:
            continue
        rough, metal = finishes[kind]
        base = '/Studio/Looks/'+kind
        mat = UsdShade.Material.Define(stage, base)
        materials[kind] = mat

        def shader(path, node):
            op = UsdShade.Shader.Define(stage, base+'/'+path)
            op.CreateIdAttr(node)
            return op
        pbr = shader('Surface','UsdPreviewSurface')
        pbr.CreateInput('roughness', t.Float).Set(rough)
        pbr.CreateInput('metallic', t.Float).Set(metal)
        coords = shader('Coordinates', 'UsdPrimvarReader_float2')
        coords.CreateInput('varname', t.String).Set('st')
        paint = shader('Palette','UsdUVTexture')
        source = images[1 if kind == 'Glass' else 0]
        paint.CreateInput('file', t.Asset).Set(Sdf.AssetPath('./'+source.name))
        paint.CreateInput('sourceColorSpace', t.Token).Set('sRGB')
        paint.CreateInput('st',t.Float2).ConnectToSource(coords.CreateOutput('result',t.Float2))
        rgb = paint.CreateOutput('rgb',t.Float3)
        pbr.CreateInput('diffuseColor',t.Color3f).ConnectToSource(rgb)
        if kind == 'Glass':
            for axis in ('S', 'T'):
                paint.CreateInput('wrap'+axis, t.Token).Set('clamp')
            pbr.CreateInput('opacity',t.Float).ConnectToSource(paint.CreateOutput('a', t.Float))
        if kind == 'Glow':
            pbr.CreateInput('emissiveColor',t.Color3f).ConnectToSource(rgb)
        if lantern and kind == 'Soft':
            light = shader('Lantern','UsdUVTexture')
            light.CreateInput('file',t.Asset).Set(Sdf.AssetPath('./'+images[1].name))
            light.CreateInput('sourceColorSpace',t.Token).Set('sRGB')
            light.CreateInput('st',t.Float2).ConnectToSource(coords.GetOutput('result'))
            pbr.CreateInput('emissiveColor',t.Color3f).ConnectToSource(light.CreateOutput('rgb',t.Float3))
        mat.CreateSurfaceOutput().ConnectToSource(pbr.CreateOutput('surface',t.Token))
    for part, pivot in data['nodes'].items():
        UsdGeom.Xform.Define(stage, '/Studio/'+part).AddTranslateOp().Set(tuple(pivot))
    for group in data['groups']:
        v, idx = group['vertices'], group['indices']
        mesh = UsdGeom.Mesh.Define(stage, '/Studio/'+group['node']+'/'+group['finish'])
        mesh.CreateSubdivisionSchemeAttr('none')
        mesh.CreatePointsAttr([tuple(p[:3]) for p in v])
        mesh.CreateNormalsAttr([tuple(p[3:6]) for p in v])
        mesh.SetNormalsInterpolation('vertex')
        mesh.CreateFaceVertexIndicesAttr(idx)
        mesh.CreateFaceVertexCountsAttr([3]*(len(idx)//3))
        st = UsdGeom.PrimvarsAPI(mesh).CreatePrimvar('st', t.TexCoord2fArray, 'vertex')
        st.Set([(u,1-y) for u,y in coordinates(group)])
        UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(materials[group['finish']])
    stage.GetRootLayer().Save()
    # OpenUSD stores the input modification times in ZIP headers. Use a
    # stable epoch without repacking (AR readers require 64-byte alignment).
    for source in (stage.GetRootLayer().identifier, *images):
        os.utime(source, (946684800, 946684800))
    target = str(work / (name+'.usdz'))
    if not UsdUtils.CreateNewUsdzPackage(Sdf.AssetPath(stage.GetRootLayer().identifier), target):
        raise RuntimeError(target)
    result = Usd.Stage.Open(target)
    registry = UsdValidation.ValidationRegistry()
    checks = UsdValidation.ValidationContext(registry.GetOrLoadAllValidators())
    problems = [error.GetErrorAsString() for error in checks.Validate(result)]
    if problems:
        raise RuntimeError(problems)
    assert result.GetDefaultPrim() and UsdGeom.GetStageMetersPerUnit(result)==1
    assert sum(len(UsdGeom.Mesh(p).GetFaceVertexCountsAttr().Get()) for p in result.Traverse()
               if p.IsA(UsdGeom.Mesh)) == sum(len(g['indices'])//3 for g in data['groups'])


glb()
usdz()
print(name, 'passed glTF validation and OpenUSD package checks')
