import CoreGraphics
import Foundation
import Metal
import OSLog
import RealityKit
#if os(macOS)
import AppKit
private typealias HouseholdColor = NSColor
#else
import UIKit
private typealias HouseholdColor = UIColor
#endif

/// Original, tileable material maps shared by all three rooms. Maps are
/// generated once per material family, then reused by every tinted instance.
/// Physical repeat sizes belong to the object, not to the camera or car scale.
@MainActor
enum HouseholdMaterials {
    enum Kind: String, CaseIterable { case wood, fabric, concrete, plastic, ceramic, rubber, metal, paper }
    private struct Maps {
        let albedo: TextureResource
        let normal: TextureResource
        let roughness: TextureResource
    }
    private static var maps: [Kind: Maps] = [:]
    private static var cache: [String: PhysicallyBasedMaterial] = [:]
    private static var failed: Set<Kind> = []
    private static let log = Logger(subsystem: "fr.pieper.turbomiette", category: "HouseholdMaterials")

    static func material(kind: Kind, color: UInt32, roughness: Float,
                         metallic: Float = 0, repeatCount: SIMD2<Float> = [1, 1]) -> PhysicallyBasedMaterial {
        let key = "\(kind.rawValue)-\(color)-\(roughness)-\(metallic)-\(repeatCount)"
        if let existing = cache[key] { return existing }
        var result = PhysicallyBasedMaterial()
        let tint = HouseholdColor(red: CGFloat((color >> 16) & 255) / 255,
                                  green: CGFloat((color >> 8) & 255) / 255,
                                  blue: CGFloat(color & 255) / 255, alpha: 1)
        result.baseColor = .init(tint: tint)
        result.roughness = .init(floatLiteral: roughness)
        result.metallic = .init(floatLiteral: metallic)
        if let textures = textures(for: kind) {
            var sampler = MaterialParameters.Texture.Sampler()
            sampler.modify {
                $0.sAddressMode = .repeat; $0.tAddressMode = .repeat
                $0.minFilter = .linear; $0.magFilter = .linear; $0.mipFilter = .linear
                $0.maxAnisotropy = 4
            }
            result.baseColor.texture = .init(textures.albedo, sampler: sampler)
            result.normal = .init(texture: .init(textures.normal, sampler: sampler))
            result.roughness = .init(scale: roughness, texture: .init(textures.roughness, sampler: sampler))
            result.textureCoordinateTransform = .init(scale: repeatCount)
        }
        // Material-specific reflection lobes keep glazed crockery, varnished
        // wood and cotton visibly different under the same room lighting.
        switch kind {
        case .wood:
            result.clearcoat = .init(floatLiteral: 0.24)
            result.clearcoatRoughness = .init(floatLiteral: 0.26)
        case .plastic:
            result.clearcoat = .init(floatLiteral: 0.68)
            result.clearcoatRoughness = .init(floatLiteral: 0.13)
            result.specular = .init(floatLiteral: 0.58)
        case .ceramic:
            result.clearcoat = .init(floatLiteral: 0.80)
            result.clearcoatRoughness = .init(floatLiteral: 0.10)
        case .fabric:
            result.sheen = .init(tint: HouseholdColor(white: 0.16, alpha: 1))
        case .metal where metallic > 0.2:
            result.anisotropyLevel = .init(floatLiteral: 0.32)
            result.anisotropyAngle = .init(floatLiteral: 0.25)
        default: break
        }
        cache[key] = result
        return result
    }

    private static func textures(for kind: Kind) -> Maps? {
        if let existing = maps[kind] { return existing }
        guard !failed.contains(kind) else { return nil }
        let size = kind == .wood || kind == .fabric ? 512 : 256
        var heights = [Float](repeating: 0, count: size * size)
        var shades = heights, mattes = heights
        let tau = Float.pi * 2
        // Periodic, smoothly interpolated noise: no seams, white-noise shimmer
        // or directional lighting painted into the colour map. Macro grain
        // remains visible after minification; pores live mainly in the normal.
        func hash(_ x: Int, _ y: Int, periodX: Int, periodY: Int) -> Float {
            let px = (x % periodX + periodX) % periodX
            let py = (y % periodY + periodY) % periodY
            var n = UInt32(px) &* 374761393 &+ UInt32(py) &* 668265263
            n = (n ^ (n >> 13)) &* 1274126177
            return Float((n ^ (n >> 16)) & 65535) / 65535
        }
        func noise(_ u: Float, _ v: Float, _ cellsX: Int, _ cellsY: Int) -> Float {
            let x = u * Float(cellsX), y = v * Float(cellsY)
            let ix = Int(floor(x)), iy = Int(floor(y))
            let fx = x - Float(ix), fy = y - Float(iy)
            let sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
            let a = hash(ix, iy, periodX: cellsX, periodY: cellsY)
            let b = hash(ix + 1, iy, periodX: cellsX, periodY: cellsY)
            let c = hash(ix, iy + 1, periodX: cellsX, periodY: cellsY)
            let d = hash(ix + 1, iy + 1, periodX: cellsX, periodY: cellsY)
            return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy
        }
        for y in 0..<size {
            for x in 0..<size {
                let u = Float(x) / Float(size), v = Float(y) / Float(size)
                let fine = noise(u, v, 128, 128)
                let medium = noise(u, v, 32, 32)
                let macro = noise(u, v, 4, 4)
                let height: Float, shade: Float, matte: Float
                switch kind {
                case .wood:
                    // Broad growth rings and stretched pores read as timber at
                    // racing distance. Board joints belong to the actual mesh:
                    // baking joints/isolated knots here would repeat them on
                    // every chair leg and across the table gap.
                    let warp = (noise(u, v, 8, 3) - 0.5) * 0.005
                    let ring = pow(noise(u + warp, v, 56, 2), 2)
                    let pore = pow(noise(u + warp * 0.82, v, 192, 12), 3)
                        * (0.3 + noise(u, v, 32, 8) * 0.7)
                    let earlyWood = noise(u, v, 16, 2)
                    height = 0.5 - pore * 0.075 - ring * 0.011 + (fine - 0.5) * 0.006
                    shade = 0.965 - ring * 0.085 - pore * 0.09 + (earlyWood - 0.5) * 0.035
                    matte = 0.74 + pore * 0.18 + ring * 0.07 + (macro - 0.5) * 0.05
                case .fabric:
                    // Alternating over/under cotton yarn. The broad, low-amplitude
                    // variation is dye, not fake shadows; the cylindrical yarn
                    // height supplies a coherent grazing highlight and soft sheen.
                    let warp = 0.5 + 0.5 * cos(u * tau * 32)
                    let weft = 0.5 + 0.5 * cos(v * tau * 32)
                    let over = (Int(u * 32) + Int(v * 32)) % 2 == 0
                    let yarn = over ? warp * (0.55 + weft * 0.45) : weft * (0.55 + warp * 0.45)
                    let valley = min(warp, weft)
                    height = 0.32 + yarn * 0.26 + valley * 0.09 + (fine - 0.5) * 0.015
                    shade = 0.86 + yarn * 0.10 + (macro - 0.5) * 0.10 + (medium - 0.5) * 0.025
                    matte = 0.94 - yarn * 0.07 + (fine - 0.5) * 0.02
                case .concrete:
                    let aggregate = noise(u, v, 64, 64)
                    let pit = max(0, 0.27 - aggregate) / 0.27
                    height = 0.5 + (medium - 0.5) * 0.065 + (fine - 0.5) * 0.030 - pit * 0.08
                    shade = 0.93 + (macro - 0.5) * 0.035 + (medium - 0.5) * 0.055 - pit * 0.075
                    matte = 0.93 + (macro - 0.5) * 0.08 + pit * 0.04
                case .rubber:
                    height = 0.5 + (medium - 0.5) * 0.045 + (fine - 0.5) * 0.035
                    shade = 0.91 + (medium - 0.5) * 0.045
                    matte = 0.94 + (medium - 0.5) * 0.08
                case .metal:
                    let brushed = noise(u, v, 4, 128)
                    height = 0.5 + (brushed - 0.5) * 0.027 + (fine - 0.5) * 0.003
                    shade = 0.96 + (brushed - 0.5) * 0.026
                    matte = 0.78 + (brushed - 0.5) * 0.23 + (macro - 0.5) * 0.08
                case .paper:
                    let pulp = noise(u, v, 96, 48)
                    height = 0.5 + (pulp - 0.5) * 0.045
                    shade = 0.96 + (macro - 0.5) * 0.025 + (pulp - 0.5) * 0.045
                    matte = 0.96 + (pulp - 0.5) * 0.05
                case .plastic:
                    // Broad moulding waviness affects reflected light very
                    // slightly while the candy-coloured body remains clean.
                    height = 0.5 + (medium - 0.5) * 0.008 + (fine - 0.5) * 0.004
                    shade = 0.99 + (macro - 0.5) * 0.012
                    matte = 0.74 + (macro - 0.5) * 0.10 + (medium - 0.5) * 0.025
                case .ceramic:
                    height = 0.5 + (medium - 0.5) * 0.013 + (fine - 0.5) * 0.003
                    shade = 0.99 + (macro - 0.5) * 0.008
                    matte = 0.71 + (macro - 0.5) * 0.07 + (medium - 0.5) * 0.025
                }
                let index = y * size + x
                heights[index] = height; shades[index] = shade; mattes[index] = matte
            }
        }
        var albedo = [UInt8](repeating: 255, count: size * size * 4)
        var normal = albedo, rough = albedo
        // Derivatives use the same periodic height field as the pores/yarns.
        // In particular, albedo contrast is never mistaken for surface relief.
        let strength: Float = kind == .fabric ? 2.1 : kind == .wood ? 3.4 : 2.0
        func byte(_ value: Float) -> UInt8 { UInt8(max(0, min(255, Int(value * 255)))) }
        for y in 0..<size {
            for x in 0..<size {
                let index = y * size + x, offset = index * 4
                let horizontal = (heights[y * size + (x + 1) % size] - heights[y * size + (x + size - 1) % size]) * strength
                let vertical = (heights[((y + 1) % size) * size + x] - heights[((y + size - 1) % size) * size + x]) * strength
                let norm = simd_normalize(SIMD3<Float>(-horizontal, -vertical, 1))
                let shade = byte(shades[index]), matte = byte(mattes[index])
                for channel in 0..<3 { albedo[offset + channel] = shade; rough[offset + channel] = matte }
                normal[offset] = byte(norm.x * 0.5 + 0.5)
                normal[offset + 1] = byte(norm.y * 0.5 + 0.5)
                normal[offset + 2] = byte(norm.z * 0.5 + 0.5)
            }
        }
        func cgImage(_ pixels: [UInt8], color: Bool) -> CGImage {
            CGImage(width: size, height: size, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: size * 4,
                    space: CGColorSpace(name: color ? CGColorSpace.sRGB : CGColorSpace.linearSRGB)!,
                    bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                    provider: CGDataProvider(data: Data(pixels) as CFData)!, decode: nil,
                    shouldInterpolate: true, intent: .defaultIntent)!
        }
        do {
            let name = "Household \(kind.rawValue)"
            let value = Maps(
                albedo: try TextureResource(image: cgImage(albedo, color: true), withName: name + " albedo", options: .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)),
                normal: try TextureResource(image: cgImage(normal, color: false), withName: name + " normal", options: .init(semantic: .normal, mipmapsMode: .allocateAndGenerateAll)),
                roughness: try TextureResource(image: cgImage(rough, color: false), withName: name + " roughness", options: .init(semantic: .raw, mipmapsMode: .allocateAndGenerateAll)))
            maps[kind] = value
            return value
        } catch {
            failed.insert(kind)
            log.error("Material maps unavailable for \(kind.rawValue, privacy: .public): \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }
}

#if os(macOS)
typealias TMNativeColor = NSColor
#else
typealias TMNativeColor = UIColor
#endif

func nativeColor(_ hex: UInt32) -> TMNativeColor {
    TMNativeColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
}

