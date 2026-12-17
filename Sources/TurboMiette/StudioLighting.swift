import CoreGraphics
import Foundation
import Metal
import OSLog
import RealityKit
import simd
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
    private static let contactMesh = MeshResource.generatePlane(width: 1, depth: 1)
    // The simulator's GPU can reject RealityKit's programmable shadow-caster
    // pipeline. The scene already has soft ground contacts for cars and props.
    #if targetEnvironment(simulator)
    private static let compactLighting = true
    private static let supportsSelectiveBloom = false
    private static let supportsShadowPass = false
    #else
    // Older mobile GPUs, notably the A12 in Apple TV 4K (2nd generation),
    // keep the sun, the HDR probe and baked contacts without the extra passes.
    private static let device = MTLCreateSystemDefaultDevice()
    #if os(iOS) || os(tvOS)
    private static let compactLighting = device?.supportsFamily(.apple8) != true
    #else
    private static let compactLighting = false
    #endif
    private static let supportsSelectiveBloom = !compactLighting && device?.supportsFamily(.apple7) == true
    private static let supportsShadowPass = true
    #endif

    private enum Room: String, Sendable {
        case kitchen, bedroom, garage, studio
        case square = "sandbox-square", forest = "forest-picnic", christmas = "christmas-garden"

        var outdoors: Bool { self == .square || self == .forest || self == .christmas }

        var keyDirection: SIMD3<Float> {
            switch self {
            case .kitchen: [-0.95, 1.28, -0.66]
            case .bedroom: [0.58, 1.52, -0.86]
            case .garage: [-0.58, 1.13, 0.95]
            case .square: [-0.80, 1.53, -0.55]
            case .forest: [-1.12, 1.27, 0.55]
            case .christmas: [0.69, 1.45, -1.02]
            case .studio: [-0.65, 1.8, -0.85]
            }
        }

        var track: BreakfastTrack? {
            switch self {
            case .kitchen: .standard
            case .bedroom: .unicornBedroom
            case .garage: .garageWorkshop
            case .square, .forest, .christmas: BreakfastTrack.allCircuits.first { $0.id == rawValue }
            case .studio: nil
            }
        }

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
        // Match the key, fill and window palette in web/src/light-rig.js.
        // RealityKit measures directional light intensity in lux.
        var lamps: (sun: UInt32, fill: UInt32, lux: Float, window: Float) {
            switch self {
            case .kitchen:   (0xFFE2AE, 0xBDDFFF, 1830, 7.6)
            case .bedroom:   (0xFFE5D4, 0xC1CCFF, 1640, 6.7)
            case .garage:    (0xFFD8A4, 0xA2D4FF, 1870, 6.2)
            case .square:    (0xFFEBC4, 0xB4DAFF, 1830, 0)
            case .forest:    (0xFFDE9E, 0xAEDCE2, 1780, 0)
            case .christmas: (0xCCDEFF, 0xFFD1A1, 1420, 0)
            case .studio:    (0xFFE7BD, 0xBCCAFF, 1830, 6.8)
            }
        }
    }

    private static func room(in root: Entity) -> Room {
        // A table is either the root (preview) or its direct child (race).
        // Avoid walking the whole model hierarchy for every possible room.
        func identify(_ name: String) -> Room? {
            switch name {
            case "Unicorn bedroom with raised bed": .bedroom
            case "Human-scale garage workshop": .garage
            case "Breakfast table", "Human-scale fitted kitchen": .kitchen
            default: Room(rawValue: name)
            }
        }
        if let room = identify(root.name) { return room }
        for child in root.children {
            if let room = identify(child.name) { return room }
        }
        return .studio
    }

    static func addDirectLights(to root: Entity) {
        guard root.findEntity(named: "Turbo Miette key light") == nil else { return }
        let room = room(in: root)
        let track = room.track
        if let track { addContactShading(to: root, track: track, direction: room.keyDirection) }
        let sun = DirectionalLight()
        sun.name = "Turbo Miette key light"
        sun.light.color = color(room.lamps.sun)
        sun.light.intensity = room.lamps.lux
        // Only the playable area needs sharp shadows. The outdoor sky and
        // 64 m surrounding ground inflated the projection to >700 world units.
        // Leave room for raised furniture, the pond and the outer fencing.
        let target: SIMD3<Float>
        let radius: Float
        if let track {
            let half = SIMD2<Float>(Float(track.size.x), Float(track.size.y)) * 0.005
            target = [half.x, room == .kitchen ? 0 : 2, -half.y]
            radius = simd_length(half) + 8
        } else {
            // A single miniature on its turntable, viewed from ~1.6 units.
            target = [0, 0.14, 0]
            radius = 1.15
        }
        if supportsShadowPass {
            if #available(iOS 27.0, macOS 27.0, tvOS 27.0, *) {
                sun.shadow = .init(shadowProjection: .automatic(maximumDistance: radius * 3), depthBias: 0.45)
                sun.shadow?.cascades = .fixed(1, bias: 0.35)
            } else {
                sun.shadow = .init(shadowProjection: .fixed(zNear: 0.1, zFar: radius * 5, orthographicScale: radius), depthBias: 0.65)
            }
        }
        sun.look(at: target, from: target + room.keyDirection * radius, relativeTo: nil)
        root.addChild(sun)

        let fill = DirectionalLight()
        fill.name = "Turbo Miette fill light"
        fill.light.color = color(room.lamps.fill)
        fill.light.intensity = room == .garage ? 210 : 250
        fill.look(at: target, from: target + [radius, radius, -radius], relativeTo: nil)
        root.addChild(fill)
        // Local coloured bounce gives the toys a readable warm/cool separation.
        // Two shadowless lights complement the single sun shadow map.
        if supportsShadowPass && !compactLighting && room != .studio && !room.outdoors {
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
        #if WEB_ASSET_EXPORT
        // Offline exports have no prepareEnvironment step.
        enableModelShadows(in: root)
        #endif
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
        // Called only on camera / thermal transitions. The two small accent
        // lights are optional; keep the key and fill visible under pressure.
        for child in root.children where child is PointLight && child.name.hasPrefix("Room colour bounce ") {
            child.isEnabled = !conserve
        }
        if #available(iOS 27.0, macOS 27.0, tvOS 27.0, *),
           let sun = root.findEntity(named: "Turbo Miette key light") as? DirectionalLight {
            // Perspective benefits from separate near/far shadow maps. The
            // shallow orthographic view gains little from rendering all three.
            sun.shadow?.cascades = .fixed(!compactLighting && !conserve && cameraMode == .cockpit ? 3 : 1, bias: 0.35)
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
        // The garage may open before any race. Never fall back to an
        // opaque rectangle if a texture is unavailable.
        guard let material = tireContact else { return Entity() }
        let contact = ModelEntity(mesh: contactMesh, materials: [material])
        contact.name = "Soft miniature tire contact"
        contact.scale = TireContactAppearance().scale
        contact.position.y = 0.009
        disableShadows(in: contact)
        return contact
    }

    /// The physical route is smooth. Lift only the decal over the real
    /// textile relief in BedroomArt / ToySurfaceArt and the outdoor patches.
    static func contactLift(at point: TMVector, track: BreakfastTrack) -> Float {
        // A tire can cross onto the 0.0112-high patch before the centre.
        // Keep the whole shadow above it, including in the showcase.
        if track.id == "forest-picnic" || track.id == "christmas-garden" { return 0.018 }
        guard track.id == "unicorn-bedroom" else { return 0.009 }
        if UnicornBedroomLayout.bed.contains(point) {
            return point.y < HouseholdScale.core(meters: 3.05) ? 0.028 : 0.009
        }
        return max(0.009, rugContactLift(x: Float(point.x) * 0.01, north: Float(point.y) * 0.01))
    }

    /// Shared by the soft tire shadow and the fibres leaving each wheel.
    static func rugContactLift(x worldX: Float, north: Float) -> Float {
        let x = (worldX - 14.1) / 6
        let z = (north - 9) / 4.8
        let rug = 1 - x * x - z * z
        return rug > 0 ? 0.025 + 0.029 * sqrt(rug) : 0
    }

    /// The same yaw, pitch, bank order as the Web chassis and tire contact.
    static func contactOrientation(yaw: simd_quatf, plane: (pitch: Double, bank: Double)) -> simd_quatf {
        guard plane.pitch != 0 || plane.bank != 0 else { return yaw }
        return yaw * simd_quatf(angle: Float(plane.pitch), axis: [0, 0, 1])
            * simd_quatf(angle: Float(plane.bank), axis: [1, 0, 0])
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
                    // Keep the CPU synthesis off the main actor. Only the
                    // immutable bytes cross back for the RealityKit upload.
                    let width = compactLighting ? 256 : 512
                    let data = await Task.detached(priority: .userInitiated) {
                        radiance(room: room, width: width)
                    }.value
                    guard let image = environmentImage(data: data, width: width) else {
                        throw CocoaError(.fileReadCorruptFile)
                    }
                    return try await EnvironmentResource(equirectangular: image, withName: "TurboMiette-\(room.rawValue)-linear-window")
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
            let caster = root.name != "Outdoor surrounding ground" && model.materials.contains { material in
                if material is UnlitMaterial { return false }
                if let pbr = material as? PhysicallyBasedMaterial {
                    // Windscreens and the transparent ice sheet must not
                    // project a solid shadow across their full silhouette.
                    if case .opaque = pbr.blending { return true }
                    return false
                }
                return true
            }
            root.components.set(DynamicLightShadowComponent(castsShadow: caster))
            root.components.set(GroundingShadowComponent(castsShadow: caster, receivesShadow: caster))
        }
        for child in root.children { enableModelShadows(in: child) }
    }

    // The car texture follows the actual wheel positions in WorldArt. A
    // second texture contains both round and rectangular object footprints.
    private static let tireContact = contactMaterial(tires: true)
    private static let objectContact = contactMaterial(tires: false)

    private static func contactMaterial(tires: Bool) -> UnlitMaterial? {
        let side = 96, width = tires ? side : side * 2
        var pixels = [UInt8](repeating: 0, count: width * side * 4)
        for y in 0..<side {
            let v = abs(Float(y) / Float(side - 1) * 2 - 1)
            for x in 0..<width {
                let u = abs(Float(x % side) / Float(side - 1) * 2 - 1)
                let square = u * u + v * v
                let alpha: Float
                if tires {
                    let dx = (u * 0.36 - 0.155) / 0.105
                    let dz = (v * 0.26 - 0.148) / 0.080
                    let wheel = max(0, 1 - dx * dx - dz * dz)
                    let underbody = max(0, 1 - square)
                    alpha = 118 * underbody * underbody + 126 * wheel * wheel
                } else {
                    // A soft square for gift boxes and blocks, an ellipse
                    // for the saucers and round toys. Fade to zero at the seam.
                    let d = x < side ? square : u * u * u * u + v * v * v * v
                    let s = max(0, 1 - d)
                    alpha = (x < side ? 112 : 87) * s * s
                }
                let pixel = (y * width + x) * 4
                pixels[pixel] = UInt8(alpha * 0.105)
                pixels[pixel + 1] = UInt8(alpha * 0.085)
                pixels[pixel + 2] = UInt8(alpha * 0.25)
                pixels[pixel + 3] = UInt8(alpha)
            }
        }
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let provider = CGDataProvider(data: Data(pixels) as CFData),
              let image = CGImage(width: width, height: side, bitsPerComponent: 8, bitsPerPixel: 32,
                  bytesPerRow: width * 4, space: space,
                  bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                  provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
        else { return nil }
        do {
            let texture = try artTexture(image: image, withName: tires ? "Tire contact opacity" : "Soft contact opacity",
                                         options: .init(semantic: .color))
            var value = UnlitMaterial()
            value.color = .init(tint: .white, texture: .init(texture))
            value.blending = .transparent(opacity: .init(floatLiteral: 1))
            return value
        } catch {
            logger.error("Contact shading unavailable: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }

    /// One mesh per course. Keep the opening of the dollhouse clear and
    /// skip rails (some span ramps) instead of projecting them onto the floor.
    private static func addContactShading(to root: Entity, track: BreakfastTrack, direction: SIMD3<Float>) {
        guard let material = objectContact else { return }
        var vertices: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
        for obstacle in track.obstacles {
            if obstacle.kind == .bedRail || obstacle.kind == .napkin { continue }
            let ellipse = obstacle.footprint == .ellipse || [.plush, .paintCan, .tire, .shoe].contains(obstacle.kind)
            let width = Float(obstacle.size.x) * 0.01
            let depth = Float(obstacle.size.y) * 0.01
            let spread: Float = ellipse ? 1.65 : 1.35
            let halfX = width * spread * 0.5 + 0.035
            let halfZ = depth * spread * 0.5 + 0.035
            let offset = min(0.13, min(width, depth) * 0.11) / direction.y
            let lift = contactLift(at: obstacle.center, track: track)
            let center = SIMD3<Float>(Float(obstacle.center.x) * 0.01 - direction.x * offset,
                                      Float(track.elevation(at: obstacle.center)) * 0.01 + lift,
                                      -Float(obstacle.center.y) * 0.01 - direction.z * offset)
            let turn = simd_quatf(angle: Float(obstacle.rotation), axis: [0, 1, 0])
            let dx = turn.act(SIMD3<Float>(halfX, 0, 0))
            let dz = turn.act(SIMD3<Float>(0, 0, halfZ))
            let n = UInt32(vertices.count)
            vertices += [center - dx - dz, center - dx + dz, center + dx + dz, center + dx - dz]
            let u: Float = ellipse ? 0 : 0.5
            uv += [[u, 0], [u, 1], [u + 0.5, 1], [u + 0.5, 0]]
            indices += [n, n + 1, n + 2, n, n + 2, n + 3]
        }
        guard !vertices.isEmpty else { return }
        var descriptor = MeshDescriptor(name: "Soft static object contacts")
        descriptor.positions = .init(vertices)
        descriptor.textureCoordinates = .init(uv)
        descriptor.primitives = .triangles(indices)
        do {
            let mesh = try MeshResource.generate(from: [descriptor])
            let contacts = ModelEntity(mesh: mesh, materials: [material])
            contacts.name = "Soft static object contacts"
            root.addChild(contacts)
        } catch {
            logger.error("Static contacts unavailable: \(error.localizedDescription, privacy: .public)")
        }
    }

    private static func applyEnvironment(_ light: Entity, to entity: Entity) {
        if let model = entity.components[ModelComponent.self],
           model.materials.contains(where: { !($0 is UnlitMaterial) }) {
            entity.components.set(ImageBasedLightReceiverComponent(imageBasedLight: light))
        }
        for child in entity.children { applyEnvironment(light, to: child) }
    }

    /// One HDR panorama per room. The window or sun follows the key azimuth
    /// instead of reflecting in the same place in all six sets. A narrow
    /// horizon band catches the shoulders of the toy cars and the menisci.
    /// Precompute columns and rows; no trigonometry per pixel.
    nonisolated private static func radiance(room: Room, width: Int) -> Data {
        let height = width / 2
        let outdoor = room.outdoors
        let daylight: Float = room == .christmas ? 0.45 : 1
        let bounce = room.bounce
        let key = room.keyDirection
        let keyU = 0.5 + atan2(key.x, -key.z) / (2 * Float.pi)
        let keyV = 0.5 - atan2(key.y, hypot(key.x, key.z)) / Float.pi
        var across = [SIMD4<Float>]()
        across.reserveCapacity(width)
        for x in 0..<width {
            // Periodic distances let the edge strip cross the panorama seam.
            let u = Float(x) / Float(width - 1) - keyU
            func gap(_ offset: Float) -> Float {
                let d = u - offset
                return abs(d - d.rounded())
            }
            let center = gap(0)
            if outdoor {
                let sun = exp(-pow(center / 0.09, 2))
                let rim = exp(-pow(gap(0.49) / 0.065, 4))
                // Pinpricks of warm light in the ice, or gaps in the canopy.
                let flashes = room == .christmas
                    ? pow(max(0, cos(u * 24 * Float.pi)), 6)
                    : pow(max(0, cos(u * 12 * Float.pi)), 3)
                let leaves: Float = room == .forest ? 0.68 + 0.32 * flashes : 1
                across.append([sun * leaves, rim, flashes, 0])
            } else {
                let window = exp(-pow(center / 0.095, 8)) * min(1, center / 0.007)
                let softbox = exp(-pow(gap(0.29) / 0.042, 8))
                let edge = exp(-pow(gap(-0.38) / 0.022, 4))
                let wall = exp(-pow(gap(0.48) / 0.23, 2))
                across.append([window, softbox, edge, wall])
            }
        }
        var pixels = Data(count: width * height * 16)
        pixels.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) in
            for y in 0..<height {
                let v = Float(y) / Float(height - 1)
                let fade = min(1, min(v, 1 - v) * 10)
                var base: SIMD3<Float>
                let keyRow, rimRow, edgeRow: SIMD3<Float>
                var wallRow = SIMD3<Float>.zero
                if outdoor {
                    let horizon = exp(-pow((v - 0.48) / 0.17, 2))
                    base = bounce * 0.65
                    base += SIMD3<Float>(0.32, 0.40, 0.62) * ((1 - v) * daylight)
                    base += SIMD3<Float>(0.72, 0.64, 0.48) * (horizon * daylight)
                    let sunlight = room == .christmas ? SIMD3<Float>(0.62, 0.78, 1) : SIMD3<Float>(1, 0.86, 0.68)
                    keyRow = sunlight * (exp(-pow((v - keyV) / 0.09, 2)) * 4)
                    rimRow = SIMD3<Float>(0.42, 0.62, 1) * exp(-pow((v - 0.40) / 0.042, 4))
                    let intensity: Float = room == .christmas ? 3.2 : 1.15
                    edgeRow = SIMD3<Float>(1, 0.63, 0.28) * (exp(-pow((v - 0.445) / 0.015, 2)) * intensity)
                } else {
                    let window = exp(-pow((v - 0.34) / 0.15, 8)) * min(1, abs(v - 0.34) / 0.012)
                    base = SIMD3<Float>(0.09, 0.10, 0.16) + SIMD3<Float>(0.29, 0.32, 0.38) * max(0, 1 - v * 1.6)
                    keyRow = SIMD3<Float>(1, 0.92, 0.76) * (window * room.lamps.window)
                    rimRow = SIMD3<Float>(0.46, 0.70, 1) * (exp(-pow((v - 0.31) / 0.16, 8)) * 2.2)
                    edgeRow = SIMD3<Float>(1, 0.47, 0.25) * (exp(-pow((v - 0.45) / 0.20, 8)) * 1.3)
                    wallRow = bounce * (exp(-pow((v - 0.58) / 0.21, 2)) * 1.25)
                }
                for x in 0..<width {
                    let column = across[x]
                    var light = keyRow * column.x + rimRow * column.y
                    light += edgeRow * column.z + wallRow * column.w
                    let rgba = SIMD4<Float>(base + light * fade, 1)
                    bytes.storeBytes(of: rgba, toByteOffset: (y * width + x) * 16, as: SIMD4<Float>.self)
                }
            }
        }
        return pixels
    }

    private static func environmentImage(data: Data, width: Int) -> CGImage? {
        let height = width / 2
        guard let space = CGColorSpace(name: CGColorSpace.extendedLinearSRGB),
              let provider = CGDataProvider(data: data as CFData) else { return nil }
        return CGImage(width: width, height: height, bitsPerComponent: 32, bitsPerPixel: 128, bytesPerRow: width * 16,
                       space: space,
                       bitmapInfo: [.floatComponents, .byteOrder32Little, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)],
                       provider: provider, decode: nil,
                       shouldInterpolate: true, intent: .defaultIntent)
    }

    private static func color(_ hex: UInt32) -> StudioColor {
        StudioColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
                    blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}
