import Foundation
import ImageIO
import Metal
import RealityKit
import TurboMietteCore

/// The GLB exporter must always contain the lightweight, self-contained fallback.
/// In game, clone the immutable template so steering never moves another racer.
@MainActor
enum StudioAsset {
    private static var models = [String: Entity]()
    private static var textures = [String: TextureResource]()
    private static var currentTrack: String?

    /// Keep a warm cache on restarts, including a change of race rules on the
    /// same course. Only the eight crew templates travel between courses.
    /// This drops our references, never the resources held by live clones,
    /// materials or an overlapping preview in a second window.
    static func beginTrack(_ id: String) {
        guard currentTrack != id else { return }
        currentTrack = id
        models = models.filter { CrewArt(rawValue: $0.key) != nil }
        textures.removeAll(keepingCapacity: true)
    }

    private static func url(_ filename: String) -> URL? {
        #if WEB_ASSET_EXPORT
        return nil
        #else
        if let root = ProcessInfo.processInfo.environment["TM_STUDIO_ASSET_ROOT"] {
            return URL(fileURLWithPath: root, isDirectory: true).appendingPathComponent(filename)
        }
        return Bundle.main.url(forResource: filename, withExtension: nil, subdirectory: "Studio")
        #endif
    }

    static func instantiate(_ id: String) -> Entity? {
        if let template = models[id] { return template.clone(recursive: true) }
        guard let file = url(id + ".usdz"),
              let model = autoreleasepool(invoking: { try? Entity.load(contentsOf: file) }),
              model.findEntity(named: "Body") != nil,
              id != "plush" || model.findEntity(named: "Head") != nil
        else { return nil }
        if let crew = CrewArt(rawValue: id), !crew.prepareTemplate(model) { return nil }
        models[id] = model
        return model.clone(recursive: true)
    }

    /// Small trim pieces share a single batch in the room coordinate system.
    /// Their placements are verified against Core during every asset check.
    static func addDetails(_ name: String, to world: Entity) {
        guard let details = instantiate(name) else { return }
        details.scale = SIMD3(repeating: Float(HouseholdScale.world(meters: 1)))
        details.name = name
        world.addChild(details)
    }

    private static func texture(_ name: String, _ options: TextureResource.CreateOptions) -> TextureResource? {
        if let cached = textures[name] { return cached }
        // Release ImageIO temporaries before decoding the next mipmapped map.
        return autoreleasepool {
            guard let file = url(name),
                  let src = CGImageSourceCreateWithURL(file as CFURL, nil),
                  let image = CGImageSourceCreateImageAtIndex(src, 0, nil),
                  let map = try? artTexture(image: image, withName: "Studio " + name, options: options)
            else { return nil }
            textures[name] = map
            return map
        }
    }

    static func floorPrint(_ name: String) -> UnlitMaterial? {
        guard let map = texture(name, .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)) else { return nil }
        var material = UnlitMaterial()
        material.color = .init(tint: .white, texture: .init(map))
        material.blending = .transparent(opacity: .init(floatLiteral: 1))
        return material
    }

    /// One set of maps covers the entire room. Keep the original varnish
    /// strength and leave the box's UVs at their native, single repeat.
    static func roomFloor(_ prefix: String, clearcoat: Float) -> PhysicallyBasedMaterial? {
        #if targetEnvironment(simulator)
        // Simulator lighting keeps only the base map of opaque materials.
        // Avoid decoding and retaining two maps that will never be sampled.
        guard let base = texture(prefix + "-color.jpg", .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll))
        else { return nil }
        var material = PhysicallyBasedMaterial()
        material.baseColor.texture = .init(base)
        #else
        guard var material = ground(prefix) else { return nil }
        material.clearcoat = .init(floatLiteral: clearcoat)
        material.clearcoatRoughness = .init(floatLiteral: 0.26)
        #endif
        return material
    }

    static func ground(_ prefix: String, repeatCount: SIMD2<Float> = [1, 1]) -> PhysicallyBasedMaterial? {
        guard let base = texture(prefix + "-color.jpg", .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)),
              let relief = texture(prefix + "-normal.jpg", .init(semantic: .normal, mipmapsMode: .allocateAndGenerateAll)),
              let grain = texture(prefix + "-roughness.jpg", .init(semantic: .raw, mipmapsMode: .allocateAndGenerateAll))
        else { return nil }
        var sampler = MaterialParameters.Texture.Sampler()
        sampler.modify {
            $0.sAddressMode = .mirrorRepeat
            $0.tAddressMode = .mirrorRepeat
            $0.maxAnisotropy = 4
        }
        var mat = PhysicallyBasedMaterial()
        mat.baseColor.texture = .init(base, sampler: sampler)
        mat.normal = .init(texture: .init(relief, sampler: sampler))
        mat.roughness = .init(scale: 0.96, texture: .init(grain, sampler: sampler))
        mat.textureCoordinateTransform = .init(scale: repeatCount)
        return mat
    }

    static func ice(pond: Bool = false) -> PhysicallyBasedMaterial? {
        let prefix = pond ? "pond" : "ice"
        guard let base = texture(prefix + "-color.png", .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)),
              let relief = texture(prefix + "-normal.jpg", .init(semantic: .normal, mipmapsMode: .allocateAndGenerateAll))
        else { return nil }
        var mat = PhysicallyBasedMaterial()
        mat.baseColor.texture = .init(base)
        mat.normal = .init(texture: .init(relief))
        mat.roughness = .init(floatLiteral: pond ? 0.24 : 0.17)
        mat.blending = .transparent(opacity: .init(floatLiteral: 1))
        return mat
    }
}
