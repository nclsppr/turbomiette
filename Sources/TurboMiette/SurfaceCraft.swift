import CoreGraphics
import Foundation
import RealityKit

/// One repeat of each manufactured or natural surface. The maps are small,
/// share their relief with existing material families, and are reused at
/// physical scales by the objects and terrain that carry them.
@MainActor
enum SurfaceCraft {
    enum Finish: String {
        case sugar, cereal, butter, velvet, terry, wicker, sand, woodland, snow, grass, leaves, gingham, bark, needles

        var family: HouseholdMaterials.Kind {
            switch self {
            case .gingham, .terry, .velvet: .fabric
            case .wicker, .bark, .needles, .leaves: .wood
            case .butter: .ceramic
            default: .concrete
            }
        }
        var palette: (UInt32, UInt32, UInt32) {
            switch self {
            case .sugar: (0xF5EFD8, 0xD5C9B6, 0xFFFFFF)
            case .cereal: (0xCC914B, 0x8B4F28, 0xFAD18A)
            case .butter: (0xF6CE6E, 0xDEA956, 0xFFF0A3)
            case .velvet: (0xF2EDE3, 0xBCACA7, 0xFFFAEC)
            case .terry: (0xE2BBD5, 0xB480B4, 0xF7DAEE)
            case .wicker: (0xBD8650, 0x784D33, 0xE6B77C)
            case .sand: (0xE0B477, 0xBA8D55, 0xF5D99A)
            case .woodland: (0x94613C, 0x684A32, 0xC19B66)
            case .leaves: (0x687D4B, 0x3D5A36, 0xA6AA61)
            case .grass: (0x75914F, 0x4D633E, 0x9DA35A)
            case .snow: (0xE0ECF5, 0xB7D0E3, 0xFFF9E6)
            case .gingham: (0xFFF3D6, 0xAA3448, 0xE98582)
            case .bark: (0x875B3E, 0x553D32, 0xB88858)
            case .needles: (0x255B47, 0x174535, 0x689461)
            }
        }
    }

    private static var maps: [Finish: TextureResource] = [:]
    private static var folds: MeshResource?
    private static var thawingIce: PhysicallyBasedMaterial?

    /// One transparent, cracked sheet. A feathered superellipse follows the
    /// Core rectangle closely but lets the snow show through its ragged edge.
    static func icePatch() -> PhysicallyBasedMaterial {
        if let thawingIce { return thawingIce }
        var mat = HouseholdMaterials.material(kind: .ceramic, color: 0xC2DFEC, roughness: 0.19)
        mat.clearcoat = .init(floatLiteral: 0.75); mat.clearcoatRoughness = .init(floatLiteral: 0.18)
        mat.blending = .transparent(opacity: .init(floatLiteral: 0.86))
        let side = 256
        var pixels = [UInt8](repeating: 0, count: side*side*4)
        for y in 0..<side {
            for x in 0..<side {
                let u = (Float(x)+0.5)/Float(side)*2 - 1, v = (Float(y)+0.5)/Float(side)*2 - 1
                let angle = atan2(v,u)
                let radius = pow(pow(abs(u),6) + pow(abs(v),6),1/6.0)
                let edge: Float = 0.91 + 0.025*sin(5*angle) + 0.017*cos(11*angle+0.6) + 0.012*sin(19*angle)
                let dist = edge-radius
                let feather = max(0,min(1,dist/0.115))
                let grain = sin(u*27 + sin(v*13))*cos(v*19-u*6)
                let crackA = abs(v - 0.15 - u*0.52 - sin(13*u)*0.024)
                let crackB = abs(u + 0.24 - v*0.26 - cos(15*v)*0.019)
                let cracks = max(max(0,1-crackA/0.011) * max(0,1-abs(u+0.22)*1.5),
                                 max(0,1-crackB/0.009) * max(0,1-abs(v-0.42)*2.1))
                let rim = exp(-pow((dist-0.055)/0.07,2))
                let alpha = feather * (0.77 + 0.10*rim + 0.03*grain)
                let frost = min(1,0.42*rim + 0.55*cracks)
                let rgb = SIMD3<Float>(0.38,0.60,0.75) + SIMD3<Float>(0.53,0.36,0.22)*frost + SIMD3<Float>(repeating:0.018*grain)
                let i = (y*side+x)*4
                pixels[i] = UInt8(rgb.x*alpha*255); pixels[i+1] = UInt8(rgb.y*alpha*255)
                pixels[i+2] = UInt8(rgb.z*alpha*255); pixels[i+3] = UInt8(alpha*255)
            }
        }
        let bytes = Data(pixels)
        if let provider = CGDataProvider(data: bytes as CFData),
           let image = CGImage(width: side,height: side,bitsPerComponent: 8,bitsPerPixel: 32,bytesPerRow: side*4,
                space: CGColorSpace(name: CGColorSpace.sRGB)!,bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                provider: provider,decode: nil,shouldInterpolate: true,intent: .defaultIntent),
           let texture = try? artTexture(image: image,withName: "Thawing pool of ice",options: .init(semantic: .color,mipmapsMode: .allocateAndGenerateAll)) {
            mat.baseColor = .init(tint: .white, texture: .init(texture))
        }
        thawingIce = mat; return mat
    }

    static func material(_ finish: Finish, repeatCount: SIMD2<Float> = [1, 1]) -> PhysicallyBasedMaterial {
        let roughness: Float = finish == .butter ? 0.43 : 0.89
        var mat = HouseholdMaterials.material(kind: finish.family, color: 0xFFFFFF, roughness: roughness,
                                               repeatCount: repeatCount)
        if let texture = maps[finish] ?? makeTexture(finish) {
            var sampler = MaterialParameters.Texture.Sampler()
            sampler.modify {
                $0.sAddressMode = .repeat; $0.tAddressMode = .repeat
                $0.mipFilter = .linear; $0.minFilter = .linear; $0.magFilter = .linear; $0.maxAnisotropy = 4
            }
            mat.baseColor.texture = .init(texture, sampler: sampler)
        }
        if finish == .needles || finish == .leaves || finish == .bark || finish == .wicker {
            mat.clearcoat = .init(floatLiteral: 0)
        }
        return mat
    }

    private static func makeTexture(_ finish: Finish) -> TextureResource? {
        let imageName: String? = switch finish {
        case .sand: "SquareSand"
        case .woodland: "ForestSoil"
        case .snow: "GardenSnow"
        case .grass: "MeadowGrass"
        case .wicker: "PicnicWicker"
        case .bark: "OakBark"
        case .needles: "FirNeedles"
        case .leaves: "CanopyLeaves"
        default: nil
        }
        if let imageName, let image = try? SurfaceMaterials.image(named: imageName, in: .main),
           let texture = try? artTexture(image: image, withName: imageName, options: .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)) {
            maps[finish] = texture; return texture
        }
        let side = 256
        guard let c = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
                                space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        let (base, dark, pale) = finish.palette
        func color(_ rgb: UInt32, _ alpha: CGFloat = 1) -> CGColor {
            CGColor(red: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
                    blue: CGFloat(rgb & 255) / 255, alpha: alpha)
        }
        c.setFillColor(color(base)); c.fill(CGRect(x: 0, y: 0, width: side, height: side))
        var seed: UInt32 = 9473
        func random() -> CGFloat {
            seed = 1664525 &* seed &+ 1013904223
            return CGFloat(seed >> 8) / 16777216
        }
        if finish == .gingham || finish == .wicker {
            let count = finish == .gingham ? 4 : 16
            let cell = side / count
            for i in 0..<count {
                let offset = i * cell
                if finish == .gingham {
                    c.setFillColor(color(dark, 0.48))
                    c.fill(CGRect(x: offset, y: 0, width: cell / 2, height: side))
                    c.fill(CGRect(x: 0, y: offset, width: side, height: cell / 2))
                } else {
                    c.setFillColor(color(dark, 0.65))
                    c.fill(CGRect(x: offset, y: 0, width: 3, height: side))
                    for j in 0..<count where (i + j).isMultiple(of: 2) {
                        c.setFillColor(color(pale, 0.65)); c.fill(CGRect(x: offset, y: j * cell + 2, width: cell + 2, height: 6))
                    }
                }
            }
        }
        let fibers = [.bark, .needles, .velvet, .terry, .wicker, .gingham].contains(finish)
        for i in 0..<2100 {
            let x = random() * 256, y = random() * 256
            let r = random(), length = 0.55 + r * r * (fibers ? 12 : 3.8)
            let shade = i.isMultiple(of: 3) ? pale : dark
            c.setFillColor(color(shade, 0.12 + random() * 0.42))
            let rect = CGRect(x: x, y: y, width: length * (fibers ? 0.27 : 1), height: length)
            if finish == .sugar { c.fill(rect) } else { c.fillEllipse(in: rect) }
            // Wrap edge-crossing grains so the repeat also joins at wheel height.
            if rect.maxY > 256 { c.fillEllipse(in: rect.offsetBy(dx: 0, dy: -256)) }
            if rect.maxX > 256 { c.fillEllipse(in: rect.offsetBy(dx: -256, dy: 0)) }
        }
        if finish == .bark || finish == .butter {
            c.setStrokeColor(color(dark, 0.24))
            c.setLineWidth(finish == .bark ? 2 : 0.7)
            for _ in 0..<24 {
                let x = random() * 256, y = random() * 210
                c.move(to: CGPoint(x: x, y: y)); c.addQuadCurve(to: CGPoint(x: x + 5, y: y + 32),
                    control: CGPoint(x: x + 9 * random(), y: y + 14)); c.strokePath()
            }
        }
        guard let image = c.makeImage(), let texture = try? artTexture(image: image,
                withName: "Craft " + finish.rawValue, options: .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)) else { return nil }
        maps[finish] = texture
        return texture
    }

    /// A hanging panel whose pleats cast real shadows along the silhouette.
    static func curtain() -> MeshResource {
        if let folds { return folds }
        let columns = 32, rows = 8
        var p: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], index: [UInt32] = []
        for j in 0...rows {
            let v = Float(j) / Float(rows)
            for i in 0...columns {
                let u = Float(i) / Float(columns)
                let fold = cos(8 * .pi * u + 0.25 * sin(v * 4))
                p.append([(u - 0.5) * (1 - 0.11 * v), v - 0.50 + 0.012 * fold * (1 - v), fold * (0.28 + 0.22 * v)])
                uv.append([u, v])
                if i < columns && j < rows {
                    let a = UInt32(j * (columns + 1) + i), b = a + UInt32(columns + 1)
                    index += [a, a + 1, b, a + 1, b + 1, b]
                }
            }
        }
        var d = MeshDescriptor(name: "Gathered curtain with scalloped hem")
        d.positions = .init(p); d.textureCoordinates = .init(uv); d.primitives = .triangles(index)
        let mesh = (try? MeshResource.generate(from: [d])) ?? .generateBox(size: 1)
        folds = mesh
        return mesh
    }
}
