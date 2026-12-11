import Foundation
import ImageIO
import Metal
import OSLog
import RealityKit
#if os(macOS)
import AppKit
#else
import UIKit
#endif

/// Calibrated CC0 maps on selected large surfaces; the toy palettes stay authored.
/// NSDataAsset preserves the original PNG bytes instead of treating scalar maps
/// as display images. The app never downloads textures while playing.
@MainActor
enum SurfaceMaterials {
    enum Kind: String, CaseIterable {
        case oak, cotton, plaster

        var assetPrefix: String {
            switch self { case .oak: "SurfaceOak"; case .cotton: "SurfaceCotton"; case .plaster: "SurfacePlaster" }
        }
        var tileMeters: Float {
            switch self { case .oak: 1.83; case .cotton: 0.2638; case .plaster: 1.5 }
        }
        var fallback: HouseholdMaterials.Kind {
            switch self { case .oak: .wood; case .cotton: .fabric; case .plaster: .concrete }
        }
        var roles: [String] { self == .plaster ? ["Normal", "Roughness"] : ["Color", "Normal", "Roughness"] }
    }

    private struct Maps {
        let color: TextureResource?
        let normal: TextureResource
        let roughness: TextureResource
    }
    private static var maps: [Kind: Maps] = [:]
    private static var materials: [String: PhysicallyBasedMaterial] = [:]
    private static var failed: Set<Kind> = []
    private(set) static var loadedKinds: Set<Kind> = []
    private(set) static var requestedKinds: Set<Kind> = []
    private static let logger = Logger(subsystem: "fr.pieper.turbomiette", category: "SurfaceMaterials")

    static func material(_ kind: Kind, tint: UInt32 = 0xFFFFFF) -> PhysicallyBasedMaterial {
        requestedKinds.insert(kind)
        let key = "\(kind.rawValue)-\(tint)"
        if let cached = materials[key] { return cached }
        guard let textures = load(kind) else {
            return HouseholdMaterials.material(kind: kind.fallback, color: kind == .oak && tint == 0xFFFFFF ? 0xD4A76E : tint,
                roughness: kind == .oak ? 0.68 : 0.90)
        }
        var sampler = MaterialParameters.Texture.Sampler()
        sampler.modify {
            $0.sAddressMode = .repeat; $0.tAddressMode = .repeat
            $0.minFilter = .linear; $0.magFilter = .linear; $0.mipFilter = .linear
            $0.maxAnisotropy = 4
        }
        var result = PhysicallyBasedMaterial()
        result.baseColor = .init(tint: nativeColor(tint))
        if let color = textures.color { result.baseColor.texture = .init(color, sampler: sampler) }
        // A painted wall inherits the plaster's relief and matte response,
        // while its clean authored paint replaces the scan's dark mottling.
        result.normal = .init(texture: .init(textures.normal, sampler: sampler))
        // The scanned roughness is calibrated. Multiplying by the old surface's
        // scalar would unintentionally turn cotton or plaster into glossy paint.
        result.roughness = .init(scale: 1, texture: .init(textures.roughness, sampler: sampler))
        if kind == .oak {
            result.clearcoat = .init(floatLiteral: 0.18)
            result.clearcoatRoughness = .init(floatLiteral: 0.30)
        } else if kind == .cotton {
            result.sheen = .init(tint: nativeColor(0x242424))
        }
        materials[key] = result
        return result
    }

    @discardableResult
    static func box(_ parent: Entity, sizeWorld: SIMD3<Float>, origin: SIMD3<Float>,
                    kind: Kind, tint: UInt32 = 0xFFFFFF, name: String = "") -> ModelEntity {
        let mesh = SurfaceTextureGeometry.box(size: sizeWorld, origin: origin,
            tileMeters: kind.tileMeters, woodGrainAlongX: kind == .oak)
            ?? MeshResource.generateBox(size: sizeWorld)
        let entity = ModelEntity(mesh: mesh, materials: [material(kind, tint: tint)])
        entity.position = origin; entity.name = name
        parent.addChild(entity)
        return entity
    }

    /// Used by native qualification tools to prove that all shipped maps decode.
    /// Supplying a bundle also permits a smoke check of the built Assets.car.
    static func validateAssets(in bundle: Bundle = .main) throws {
        for kind in Kind.allCases {
            for role in kind.roles {
                _ = try image(named: kind.assetPrefix + role, in: bundle)
            }
        }
        for name in ["SquareSand","ForestSoil","GardenSnow","MeadowGrass","PicnicWicker","FirNeedles","CanopyLeaves","OakBark"] {
            _ = try image(named: name, in: bundle)
        }
        for name in ["SquareHorizon","ForestHorizon","GardenHorizon"] {
            _ = try image(named: name, in: bundle, minimumDimension: 256)
        }
    }

    private static func load(_ kind: Kind) -> Maps? {
        if let cached = maps[kind] { return cached }
        guard !failed.contains(kind) else { return nil }
        do {
            func texture(_ role: String, semantic: TextureResource.Semantic) throws -> TextureResource {
                let name = kind.assetPrefix + role
                return try artTexture(image: image(named: name, in: .main), withName: name,
                    options: .init(semantic: semantic, mipmapsMode: .allocateAndGenerateAll))
            }
            let value = try Maps(color: kind == .plaster ? nil : texture("Color", semantic: .color),
                normal: texture("Normal", semantic: .normal), roughness: texture("Roughness", semantic: .raw))
            maps[kind] = value; loadedKinds.insert(kind)
            return value
        } catch {
            failed.insert(kind)
            logger.error("PBR maps unavailable for \(kind.rawValue, privacy: .public); procedural fallback: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }

    /// Dairy-wax finish softens the grain across the starting grid while
    /// retaining the original metric UVs, relief and roughness of the oak.
    static func breakfastOak() -> PhysicallyBasedMaterial {
        if let m = materials["breakfast wax finish"] { return m }
        var m = material(.oak)
        if let original = try? image(named: "SurfaceOakColor", in: .main),
           let c = CGContext(data: nil, width: original.width, height: original.height, bitsPerComponent: 8,
                bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) {
            let frame = CGRect(x: 0, y: 0, width: original.width, height: original.height)
            c.draw(original, in: frame)
            c.setFillColor(red: 0.87, green: 0.62, blue: 0.34, alpha: 0.34); c.fill(frame)
            if let img = c.makeImage(), let texture = try? artTexture(image: img, withName: "Waxed breakfast oak",
                options: .init(semantic: .color)), let originalColor = m.baseColor.texture {
                m.baseColor.texture = .init(texture, sampler: originalColor.sampler)
            }
        }
        m.clearcoat = .init(floatLiteral: 0.12); m.clearcoatRoughness = .init(floatLiteral: 0.42)
        materials["breakfast wax finish"] = m
        return m
    }

    static func image(named name: String, in bundle: Bundle, minimumDimension: Int = 512) throws -> CGImage {
        let data: Data
        if let root = ProcessInfo.processInfo.environment["TM_TEXTURE_ASSET_ROOT"] {
            // Direct swiftc render tools have no compiled asset catalogue. They
            // must explicitly pass and hash this root, never guess a cwd path.
            let directory = URL(fileURLWithPath: root).appendingPathComponent(name + ".dataset")
            let contents = try JSONSerialization.jsonObject(with: Data(contentsOf: directory.appendingPathComponent("Contents.json"))) as? [String: Any]
            guard let records = contents?["data"] as? [[String: Any]], let filename = records.first?["filename"] as? String else {
                throw assetError(name)
            }
            data = try Data(contentsOf: directory.appendingPathComponent(filename))
        } else {
            guard let asset = NSDataAsset(name: name, bundle: bundle) else { throw assetError(name) }
            data = asset.data
        }
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary),
              image.width >= minimumDimension, image.height >= minimumDimension else { throw assetError(name) }
        return image
    }

    private static func assetError(_ name: String) -> NSError {
        NSError(domain: "TurboMiette.SurfaceMaterials", code: 1,
            userInfo: [NSLocalizedDescriptionKey: "Missing or invalid texture asset: \(name)"])
    }
}
