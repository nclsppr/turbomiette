import Foundation

/// The Web and Apple garages turn the same millimetre profile, split at
/// each bevel and at the UV seam of every 30-degree enamel panel.
struct GaragePlinth: Decodable, Sendable {
    private struct Stop: Decodable, Sendable {
        let row: Int
        let ink: UInt32?

        init(from decoder: Decoder) throws {
            var values = try decoder.unkeyedContainer()
            row = try values.decode(Int.self)
            let paint = try values.decode(String.self)
            ink = UInt32(paint, radix: 16)
            if paint != "accent" && ink == nil {
                throw DecodingError.dataCorruptedError(in: values, debugDescription: "Unknown enamel colour")
            }
        }
    }

    private let profile: [SIMD3<Double>]
    private let bands: [Stop]

    static let design: GaragePlinth? = {
        #if RACE_RENDER_CAPTURE
        let file = URL(fileURLWithPath: "Sources/TurboMiette/GaragePlinth.json")
        #else
        guard let file = Bundle.main.url(forResource: "GaragePlinth", withExtension: "json") else { return nil }
        #endif
        guard let data = try? Data(contentsOf: file),
              let design = try? JSONDecoder().decode(Self.self, from: data),
              design.profile.count == 9, design.profile.first?.x == 0,
              zip(design.profile, design.profile.dropFirst()).allSatisfy({ $0.x != $1.x || $0.y != $1.y }),
              design.bands.first?.row == 0, design.bands.last?.row == 127,
              zip(design.bands, design.bands.dropFirst()).allSatisfy({ $0.row < $1.row }) else { return nil }
        return design
    }()

    struct Geometry {
        var positions = [SIMD3<Float>]()
        var normals = [SIMD3<Float>]()
        var uv = [SIMD2<Float>]()
        var indices = [UInt32]()
    }

    func geometry() -> Geometry {
        var mesh = Geometry()
        let start = atan2(0.96, 1.08) - Double.pi / 12
        for (inner, outer) in zip(profile, profile.dropFirst()) {
            let rise = outer.y - inner.y, run = outer.x - inner.x
            let length = hypot(rise, run)
            for panel in 0..<12 {
                for i in 0...8 {
                    let angle = start + 2 * Double.pi * Double((panel * 8 + i) % 96) / 96
                    let x = sin(angle), z = cos(angle)
                    let p = UInt32(mesh.positions.count)
                    for point in [inner, outer] {
                        mesh.positions.append(SIMD3<Float>(SIMD3(x * point.x, point.y, z * point.x) * 0.001))
                        mesh.normals.append(SIMD3<Float>(SIMD3(-x * rise, run, -z * rise) / length))
                        mesh.uv.append([Float(i) / 8, 1 - Float(point.z + 0.5) / 128])
                    }
                    if i < 8 {
                        if inner.x != 0 { mesh.indices += [p, p + 1, p + 2] }
                        mesh.indices += [p + 2, p + 1, p + 3]
                    }
                }
            }
        }
        return mesh
    }

    /// CGImage starts at the upper edge. The first row lands at V near
    /// one, the centre of the deck. Web DataTexture stores the rows in reverse.
    func pixels(accent: UInt32) -> [UInt8] {
        var rgba = [UInt8](repeating: 255, count: 128 * 128 * 4)
        var stop = 1
        for y in 0..<128 {
            if y > bands[stop].row { stop += 1 }
            let a = bands[stop - 1], b = bands[stop]
            let t = Double(y - a.row) / Double(b.row - a.row)
            func channel(_ shift: Int) -> UInt32 {
                let from = Double(((a.ink ?? accent) >> shift) & 255)
                let to = Double(((b.ink ?? accent) >> shift) & 255)
                return UInt32((from + (to - from) * t).rounded())
            }
            let base = channel(16) << 16 | channel(8) << 8 | channel(0)
            for x in 0..<128 {
                var color = base
                if (41..<63).contains(y) {
                    let check = (x * 10 / 128 + (y < 52 ? 0 : 1)) % 2
                    color = check == 1 ? 0xC0CFEB : 0x1A254D
                }
                let dx = abs(Double(x) - 63.5), dy = abs(Double(y) - 104.5)
                if sqrt(dx / 7) + sqrt(dy / 10) < 1.12 { color = accent }
                if dx >= 11 && dx < 48 && (y == 102 || y == 103 || (y == 107 && dx < 33)) { color = accent }
                let i = 4 * (y * 128 + x)
                rgba[i] = UInt8((color >> 16) & 255)
                rgba[i + 1] = UInt8((color >> 8) & 255)
                rgba[i + 2] = UInt8(color & 255)
            }
        }
        return rgba
    }
}

#if canImport(RealityKit)
import CoreGraphics
import Metal
import RealityKit

/// A single shared lathe and at most three enamel swatches for the garage.
/// Each driver change creates only the entity that owns this particular pose.
@MainActor
enum GaragePedestal {
    private static let mesh: MeshResource? = {
        guard let shape = GaragePlinth.design?.geometry() else { return nil }
        var descriptor = MeshDescriptor(name: "Garage plinth")
        descriptor.positions = .init(shape.positions)
        descriptor.normals = .init(shape.normals)
        descriptor.textureCoordinates = .init(shape.uv)
        descriptor.primitives = .triangles(shape.indices)
        return try? MeshResource.generate(from: [descriptor])
    }()

    private static var finishes = [UInt32: PhysicallyBasedMaterial]()

    static func make(accent: UInt32) -> ModelEntity? {
        guard let mesh, let material = paint(accent: accent) else { return nil }
        return ModelEntity(mesh: mesh, materials: [material])
    }

    private static func paint(accent: UInt32) -> PhysicallyBasedMaterial? {
        if let cached = finishes[accent] { return cached }
        guard let pixels = GaragePlinth.design?.pixels(accent: accent),
              let space = CGColorSpace(name: CGColorSpace.sRGB),
              let provider = CGDataProvider(data: Data(pixels) as CFData),
              let image = CGImage(width: 128, height: 128, bitsPerComponent: 8, bitsPerPixel: 32,
                  bytesPerRow: 128 * 4, space: space,
                  bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                  provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent),
              let texture = try? artTexture(image: image, withName: "Garage enamel \(accent)",
                  options: .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)) else { return nil }
        var sampler = MaterialParameters.Texture.Sampler()
        sampler.modify {
            $0.sAddressMode = .clampToEdge
            $0.tAddressMode = .clampToEdge
            $0.maxAnisotropy = 4
            $0.minFilter = .linear
            $0.magFilter = .linear
            $0.mipFilter = .linear
        }
        var finish = PhysicallyBasedMaterial()
        finish.baseColor = .init(tint: .white, texture: .init(texture, sampler: sampler))
        finish.metallic = .init(floatLiteral: 0.36)
        finish.roughness = .init(floatLiteral: 0.32)
        finishes[accent] = finish
        return finish
    }
}
#endif
