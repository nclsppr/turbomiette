import CoreGraphics
import Foundation
import Metal
import OSLog
import RealityKit
import TurboMietteCore
#if os(macOS)
import AppKit
private typealias StudioColor = NSColor
#else
import UIKit
private typealias StudioColor = UIColor
#endif

/// Shared lighting for the real game and garage. The environment is a small
/// original panoramic light map. Keep the last three rooms, including the garage.
@MainActor
enum StudioLighting {
    private static var environments: [Room: Task<EnvironmentResource, Error>] = [:]
    private static var recentRooms: [Room] = []
    private static let logger = Logger(subsystem: "fr.pieper.turbomiette", category: "StudioLighting")
    private static let environmentName = "Turbo Miette studio environment"
    private static var contactMaterial: UnlitMaterial?
    private static let contactMesh = MeshResource.generatePlane(width: 1, depth: 1)
    // The simulator's GPU can reject RealityKit's programmable shadow-caster
    // pipeline. The scene already has soft ground contacts for cars and props.
    #if targetEnvironment(simulator)
    private static let supportsSelectiveBloom = false
    private static let supportsShadowPass = false
    #else
    private static let supportsSelectiveBloom = MTLCreateSystemDefaultDevice()?.supportsFamily(.apple7) == true
    private static let supportsShadowPass = true
    #endif

    private enum Room: String {
        case kitchen, bedroom, garage, studio
        case square = "sandbox-square", forest = "forest-picnic", christmas = "christmas-garden"

        var outdoors: Bool { self == .square || self == .forest || self == .christmas }

        var bounce: SIMD3<Float> {
            switch self {
            case .kitchen: [0.12, 0.37, 0.46]
            case .bedroom: [0.48, 0.14, 0.40]
            case .garage: [0.12, 0.26, 0.48]
            case .square: [0.44, 0.37, 0.19]
            case .forest: [0.30, 0.38, 0.22]
            case .christmas: [0.27, 0.36, 0.53]
            case .studio: [0.27, 0.33, 0.42]
            }
        }
        var sunColor: UInt32 {
            switch self {
            case .forest: 0xFFE3AE
            case .christmas: 0xDEE7FF
            case .garage: 0xFFDCB2
            case .bedroom: 0xFFE8DA
            default: 0xFFE7BD
            }
        }
        var sunPower: Float { self == .garage ? 1660 : self == .bedroom ? 1640 : 1830 }
        var windowPower: Float { self == .garage ? 6.4 : self == .bedroom ? 5.9 : 6.8 }
    }

    private static func room(in root: Entity) -> Room {
        for setting in OutdoorArt.Setting.allCases where root.name == setting.rawValue || root.findEntity(named: setting.rawValue) != nil {
            if let room = Room(rawValue: setting.rawValue) { return room }
        }
        if root.name == "Unicorn bedroom with raised bed" || root.findEntity(named: "Unicorn bedroom with raised bed") != nil { return .bedroom }
        if root.name == "Human-scale garage workshop" || root.findEntity(named: "Human-scale garage workshop") != nil { return .garage }
        if root.findEntity(named: "Human-scale fitted kitchen") != nil { return .kitchen }
        return .studio
    }

    static func addDirectLights(to root: Entity) {
        guard root.findEntity(named: "Turbo Miette key light") == nil else { return }
        let room = room(in: root)
        addContactShading(to: root, room: room)
        let sun = DirectionalLight()
        sun.name = "Turbo Miette key light"
        sun.light.color = color(room.sunColor)
        sun.light.intensity = room.sunPower
        // Fit the fixed shadow volume to the actual room. The three rooms
        // share their physical scale but have different dimensions/heights.
        let bounds = root.visualBounds(relativeTo: nil)
        let target = bounds.center
        let radius = max(12, max(bounds.extents.x, bounds.extents.z) * 0.70)
        if supportsShadowPass {
            if #available(iOS 27.0, macOS 27.0, tvOS 27.0, *) {
                sun.shadow = .init(shadowProjection: .automatic(maximumDistance: radius * 3), depthBias: 0.45)
                sun.shadow?.cascades = .fixed(3, bias: 0.35)
            } else {
                sun.shadow = .init(shadowProjection: .fixed(zNear: 0.1, zFar: radius * 5, orthographicScale: radius), depthBias: 0.65)
            }
        }
        let keyDirection: SIMD3<Float> = switch room {
        case .kitchen: [-0.95, 1.28, -0.66]
        case .bedroom: [0.58, 1.52, -0.86]
        case .garage: [-0.58, 1.13, 0.95]
        case .square: [-0.80, 1.53, -0.55]
        case .forest: [-1.12, 1.27, 0.55]
        case .christmas: [0.69, 1.45, -1.02]
        case .studio: [-0.65, 1.8, -0.85]
        }
        sun.look(at: target, from: target + keyDirection * radius, relativeTo: nil)
        root.addChild(sun)

        let fill = DirectionalLight()
        fill.name = "Turbo Miette fill light"
        fill.light.color = color(room == .bedroom ? 0xE2CCFF : 0xBCCAFF)
        fill.light.intensity = room == .garage ? 210 : 250
        fill.look(at: target, from: target + [radius, radius, -radius], relativeTo: nil)
        root.addChild(fill)
        // Local coloured bounce gives the toys a readable warm/cool separation.
        // Two shadowless lights complement the single sun shadow map.
        if supportsShadowPass && room != .studio && !room.outdoors {
            let stage = room == .kitchen ? SIMD3<Float>(9.6, 0, -4.4)
                : room == .bedroom ? SIMD3<Float>(12, 1.5, -17)
                : SIMD3<Float>(16, 0, -24)
            for (index, offset) in [SIMD3<Float>(-3.5, 2.4, -2), SIMD3<Float>(3, 1.8, 2.5)].enumerated() {
                let accent = PointLight()
                accent.name = "Room colour bounce \(index)"
                accent.position = stage + offset
                accent.light.color = color(index == 0 ? 0x738FFF : room == .bedroom ? 0xFF6FB0 : 0xFFC768)
                accent.light.intensity = room == .garage ? 360 : 260
                accent.light.attenuationRadius = 7
                root.addChild(accent)
            }
        }
        enableModelShadows(in: root)
    }

    #if targetEnvironment(simulator)
    // Keep silhouettes, base textures, UVs and transparency on the simulator.
    // Avoid compiling a distinct advanced lighting pipeline for each surface.
    private static let defaultNormal = PhysicallyBasedMaterial().normal
    static func prepareSimulatorMaterials(in entity: Entity) {
        if var model = entity.components[ModelComponent.self] {
            model.materials = model.materials.map { source in
                guard var surface = source as? PhysicallyBasedMaterial else { return source }
                // Hosted simulators have timed out in Metal even without shadows.
                // Keep geometry, tint, textures and double-sided leaves, while
                // removing the per-fragment lighting pass on opaque models.
                if case .opaque = surface.blending {
                    var flat = UnlitMaterial()
                    flat.color = .init(tint: surface.baseColor.tint, texture: surface.baseColor.texture)
                    if case .none = surface.faceCulling { flat.faceCulling = .none }
                    if case .front = surface.faceCulling { flat.faceCulling = .front }
                    return flat
                }
                surface.normal = defaultNormal
                surface.roughness = .init(floatLiteral: max(0.55, surface.roughness.scale))
                surface.clearcoat = .init(floatLiteral: 0)
                surface.anisotropyLevel = .init(floatLiteral: 0)
                surface.sheen = nil
                return surface
            }
            entity.components.set(model)
        }
        for child in entity.children { prepareSimulatorMaterials(in: child) }
    }
    #endif

    /// Recent OS releases offer selective bloom. Older supported systems retain
    /// the same geometry, HDR reflections and lighting without this final pass.
    static func configureFinish(root: Entity, camera: Entity) {
        if #available(iOS 27.0, macOS 27.0, tvOS 27.0, *) {
            camera.components.set(ToneMappingComponent(exposure: 0, toeStrength: 0.30,
                toeLength: 0.30, shoulderStrength: 1.05, shoulderLength: 0.65, shoulderAngle: 1))
            guard supportsSelectiveBloom else { return }
            var bloom = BloomOptionsComponent()
            bloom.strength = 0.20
            bloom.threshold = 0.90
            bloom.blurRadius = 3
            camera.components.set(bloom)
            for name in ["Pooled finish fireworks", "Pooled candy racing sparks and turbo jets"] {
                root.findEntity(named: name)?.components.set(BloomComponent(scope: .hierarchical))
            }
            func lamps(_ entity: Entity) {
                if entity.name == "Car brake lamps" || entity.name == "Car turbo glow" || entity.name == "Car headlight lens" {
                    entity.components.set(BloomComponent(scope: .hierarchical))
                }
                for child in entity.children { lamps(child) }
            }
            lamps(root)
        }
    }

    static func setConservingEffects(_ conserve: Bool, on root: Entity, cameraMode: RaceCameraMode = .overview) {
        if #available(iOS 27.0, macOS 27.0, tvOS 27.0, *),
           let sun = root.findEntity(named: "Turbo Miette key light") as? DirectionalLight {
            // Perspective benefits from separate near/far shadow maps. The
            // shallow orthographic view gains little from rendering all three.
            sun.shadow?.cascades = .fixed(!conserve && cameraMode == .cockpit ? 3 : 1, bias: 0.35)
        }
    }

    static func disableShadows(in root: Entity) {
        if root.components.has(ModelComponent.self) {
            root.components.set(DynamicLightShadowComponent(castsShadow: false))
            root.components.set(GroundingShadowComponent(castsShadow: false, receivesShadow: false))
        }
        for child in root.children { disableShadows(in: child) }
    }

    static func makeCarContact() -> Entity {
        let contact = ModelEntity(mesh: contactMesh,
            materials: [contactMaterial ?? UnlitMaterial(color: color(0x182441))])
        contact.name = "Soft miniature tire contact"
        contact.scale = [0.66, 1, 0.44]
        contact.position.y = 0.009
        disableShadows(in: contact)
        return contact
    }

    /// Call after adding the full scene, including the cars. A failed ambient
    /// upload leaves direct lighting and gameplay intact, and records the error.
    static func prepareEnvironment(on root: Entity) async {
        enableModelShadows(in: root)
        let room = room(in: root)
        do {
            // Evict only the cache reference. Visible scenes retain their own
            // probe while a new track or garage preview is being installed.
            recentRooms.removeAll { $0 == room }
            recentRooms.append(room)
            if recentRooms.count > 3 { environments.removeValue(forKey: recentRooms.removeFirst()) }
            let task: Task<EnvironmentResource, Error>
            if let pending = environments[room] {
                task = pending
            } else {
                let created = Task { @MainActor in
                    try await EnvironmentResource(equirectangular: environmentImage(room: room), withName: "TurboMiette-\(room.rawValue)-linear-window")
                }
                environments[room] = created
                task = created
            }
            let resource = try await task.value
            guard !Task.isCancelled else { return }
            let light = root.findEntity(named: environmentName) ?? Entity()
            light.name = environmentName
            #if targetEnvironment(simulator)
            // This fully virtual scene shares one room panorama. A global probe
            // avoids one explicit IBL receiver per mesh on the simulator driver.
            let probe = VirtualEnvironmentProbeComponent.Probe(environment: resource, intensityExponent: 0)
            light.components.set(VirtualEnvironmentProbeComponent(source: .single(probe)))
            if light.parent == nil { root.addChild(light) }
            #else
            light.components.set(ImageBasedLightComponent(source: .single(resource), intensityExponent: 0))
            if light.parent == nil { root.addChild(light) }
            applyEnvironment(light, to: root)
            #endif
        } catch {
            // Permit a later scene to retry an interrupted or unavailable GPU.
            environments[room] = nil
            logger.error("Ambient lighting unavailable: \(error.localizedDescription, privacy: .public)")
        }
    }

    static func enableModelShadows(in root: Entity) {
        guard supportsShadowPass else {
            disableShadows(in: root)
            return
        }
        if ["Shared handmade race decorations", "Pooled finish fireworks",
            "Pooled candy racing sparks and turbo jets", "Soft miniature tire contact"].contains(root.name) {
            disableShadows(in: root)
            return
        }
        if let model = root.components[ModelComponent.self] {
            // Unlit route marks, UI rings and contact decals must not project
            // more shadows; only the physical room and toys take part.
            let physical = !model.materials.allSatisfy { $0 is UnlitMaterial }
            root.components.set(DynamicLightShadowComponent(castsShadow: physical))
            root.components.set(GroundingShadowComponent(castsShadow: physical, receivesShadow: physical))
        }
        for child in root.children { enableModelShadows(in: child) }
    }

    /// Static soft contacts complement the sun's directional shadow map.
    /// One shared 128² decal and mesh, only under substantial objects. This
    /// works on the minimum OS without an extra full-screen rendering pass.
    private static func addContactShading(to root: Entity, room: Room) {
        let track: BreakfastTrack
        switch room {
        case .kitchen: track = .standard
        case .bedroom: track = .unicornBedroom
        case .garage: track = .garageWorkshop
        case .square, .forest, .christmas:
            guard let outdoor = BreakfastTrack.allCircuits.first(where: { $0.id == room.rawValue }) else { return }
            track = outdoor
        case .studio: return
        }
        let group = Entity(); group.name = "Soft static object contacts"
        let material: UnlitMaterial
        if let cached = contactMaterial { material = cached }
        else {
            let size = 128
            var pixels = [UInt8](repeating: 0, count: size * size * 4)
            for y in 0..<size {
                for x in 0..<size {
                    let u = Float(x) / Float(size - 1) * 2 - 1
                    let v = Float(y) / Float(size - 1) * 2 - 1
                    let edge = max(0, 1 - (u * u + v * v))
                    // Cool violet contact, premultiplied so the soft edge
                    // cannot leave a coloured halo on bright snow or wood.
                    let alpha = pow(edge, 1.65) * 78
                    let pixel = (y * size + x) * 4
                    pixels[pixel] = UInt8(alpha * 0.105)
                    pixels[pixel + 1] = UInt8(alpha * 0.085)
                    pixels[pixel + 2] = UInt8(alpha * 0.25)
                    pixels[pixel + 3] = UInt8(alpha)
                }
            }
            let cgImage = CGImage(width: size, height: size, bitsPerComponent: 8, bitsPerPixel: 32,
                bytesPerRow: size * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                provider: CGDataProvider(data: Data(pixels) as CFData)!, decode: nil, shouldInterpolate: true, intent: .defaultIntent)!
            do {
                let texture = try artTexture(image: cgImage, withName: "Soft contact opacity", options: .init(semantic: .color))
                var value = UnlitMaterial()
                value.color = .init(tint: .white, texture: .init(texture))
                value.blending = .transparent(opacity: .init(floatLiteral: 1))
                contactMaterial = value; material = value
            } catch {
                logger.error("Contact shading unavailable: \(error.localizedDescription, privacy: .public)")
                return
            }
        }
        let supported: Set<ObstacleKind> = [.plate, .cup, .butter, .pillow, .plush, .toyChest, .bookStack, .toolbox, .paintCan, .shoe, .cableReel]
        for obstacle in track.obstacles where room.outdoors || supported.contains(obstacle.kind) {
            let contact = ModelEntity(mesh: contactMesh, materials: [material])
            contact.name = "Soft contact under \(obstacle.id)"
            contact.position = [Float(obstacle.center.x) * 0.01,
                                Float(track.elevation(at: obstacle.center)) * 0.01 + 0.006,
                                -Float(obstacle.center.y) * 0.01]
            contact.scale = [Float(obstacle.size.x) * 0.0135, 1, Float(obstacle.size.y) * 0.0135]
            contact.orientation = simd_quatf(angle: Float(obstacle.rotation), axis: [0, 1, 0])
            group.addChild(contact)
        }
        root.addChild(group)
    }

    private static func applyEnvironment(_ light: Entity, to entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(ImageBasedLightReceiverComponent(imageBasedLight: light))
        }
        for child in entity.children { applyEnvironment(light, to: child) }
    }

    /// Linear floating-point radiance, including values above one. A wide
    /// four-pane window produces coherent highlights on glaze, paint and spills.
    /// Separate horizontal and vertical lobes keep powers and exponentials
    /// out of the 131,072-pixel inner loop. This only runs on a cache miss.
    private static func environmentImage(room: Room) -> CGImage {
        let width = 512, height = 256
        var pixels = [Float](repeating: 1, count: width * height * 4)
        let outdoor = room.outdoors
        let daylight: Float = room == .christmas ? 0.45 : 1
        let bounce = room.bounce
        let key = room.windowPower
        var across = [SIMD4<Float>]()
        across.reserveCapacity(width)
        for x in 0..<width {
            let u = Float(x) / Float(width)
            if outdoor {
                let sun = exp(-pow((u - 0.23) / 0.09, 2))
                let rim = exp(-pow((u - 0.72) / 0.065, 4))
                across.append([sun, rim, 0, 0])
            } else {
                let window = exp(-pow((u - 0.22) / 0.095, 8)) * min(1, abs(u - 0.22) / 0.007)
                let softbox = exp(-pow((u - 0.51) / 0.042, 8))
                let edge = exp(-pow((u - 0.84) / 0.022, 4))
                let wall = exp(-pow((u - 0.70) / 0.23, 2))
                across.append([window, softbox, edge, wall])
            }
        }
        for y in 0..<height {
            let v = Float(y) / Float(height - 1)
            var base: SIMD3<Float>
            let keyRow, rimRow: SIMD3<Float>
            var edgeRow = SIMD3<Float>.zero, wallRow = SIMD3<Float>.zero
            if outdoor {
                let horizon = exp(-pow((v - 0.48) / 0.17, 2))
                base = bounce * 0.65
                base += SIMD3<Float>(0.32, 0.40, 0.62) * ((1 - v) * daylight)
                base += SIMD3<Float>(0.72, 0.64, 0.48) * (horizon * daylight)
                keyRow = SIMD3<Float>(1, 0.86, 0.68) * (exp(-pow((v - 0.33) / 0.09, 2)) * 4)
                rimRow = SIMD3<Float>(0.42, 0.62, 1) * exp(-pow((v - 0.40) / 0.042, 4))
            } else {
                let window = exp(-pow((v - 0.34) / 0.15, 8)) * min(1, abs(v - 0.34) / 0.012)
                base = SIMD3<Float>(0.09, 0.10, 0.16) + SIMD3<Float>(0.29, 0.32, 0.38) * max(0, 1 - v * 1.6)
                keyRow = SIMD3<Float>(1, 0.92, 0.76) * (window * key)
                rimRow = SIMD3<Float>(0.46, 0.70, 1) * (exp(-pow((v - 0.31) / 0.16, 8)) * 2.2)
                edgeRow = SIMD3<Float>(1, 0.47, 0.25) * (exp(-pow((v - 0.45) / 0.20, 8)) * 1.3)
                wallRow = bounce * (exp(-pow((v - 0.58) / 0.21, 2)) * 1.25)
            }
            for x in 0..<width {
                let column = across[x]
                var rgb = base + keyRow * column.x + rimRow * column.y
                if !outdoor { rgb += edgeRow * column.z + wallRow * column.w }
                let offset = (y * width + x) * 4
                pixels[offset] = rgb.x
                pixels[offset + 1] = rgb.y
                pixels[offset + 2] = rgb.z
            }
        }
        let data = pixels.withUnsafeBytes { Data($0) }
        return CGImage(width: width, height: height, bitsPerComponent: 32, bitsPerPixel: 128, bytesPerRow: width * 16,
                       space: CGColorSpace(name: CGColorSpace.extendedLinearSRGB)!,
                       bitmapInfo: [.floatComponents, .byteOrder32Little, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)],
                       provider: CGDataProvider(data: data as CFData)!, decode: nil,
                       shouldInterpolate: true, intent: .defaultIntent)!
    }

    private static func color(_ hex: UInt32) -> StudioColor {
        StudioColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
                    blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}
