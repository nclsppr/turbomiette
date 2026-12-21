import CoreGraphics
import Foundation
import OSLog
import RealityKit
import TurboMietteCore
#if os(macOS)
import AppKit
private typealias LiquidColor = NSColor
#else
import UIKit
private typealias LiquidColor = UIColor
#endif

/// Opaque PBR liquid: the colour carries absorption and the real curved
/// surface, normal map and clear coat catch the room lighting. No transparent
/// layers, screen-space reflection pass or per-frame mesh upload are needed.
@MainActor
enum LiquidSurfaces {
    enum Kind: String, CaseIterable { case coffee, jam, oil }
    private static var meshes: [String: MeshResource] = [:]
    private static var finishes: [String: PhysicallyBasedMaterial] = [:]
    private static let log = Logger(subsystem: "fr.pieper.turbomiette", category: "LiquidSurfaces")

    /// Normalized footprint, matching the existing hazard's scale/rotation.
    /// All decoration stays within the old silhouette and has no collisions.
    static func spill(_ kind: Kind) -> Entity {
        let result = Entity(); result.name = "PBR \(kind.rawValue) spill"
        let surface = ModelEntity(mesh: surfaceMesh(kind, circular: false), materials: [material(kind)])
        surface.name = "\(kind.rawValue) curved wet film and meniscus"
        result.addChild(surface)
        if kind == .jam {
            let seeds = ModelEntity(mesh: seedMesh(), materials: [plain(0xEDBC72, roughness: 0.31)])
            seeds.name = "Strawberry seeds, one batched mesh"; result.addChild(seeds)
        }
        // Two preallocated waves per hazard. Hidden until a car disturbs it.
        for index in 0..<2 {
            let ripple = ModelEntity(mesh: rippleMesh(), materials: [plain(kind == .jam ? 0xC64652 : kind == .coffee ? 0x95785E : 0x667278, roughness: 0.12)])
            ripple.name = "liquid-wake-\(index)"; ripple.isEnabled = false
            result.addChild(ripple)
        }
        result.components.set(LiquidMotion(kind: kind))
        return result
    }

    /// The drink remains inside the mug. Its raised rim reads as a meniscus;
    /// a restrained crema swirl is part of the same texture and draw call.
    static func drink(radius: Float) -> Entity {
        let result = ModelEntity(mesh: surfaceMesh(.coffee, circular: true), materials: [material(.coffee, cup: true)])
        result.name = "Coffee with crema and a curved meniscus"
        result.scale = [radius * 2, 0.45, radius * 2]
        return result
    }

    static func jamTrail(from mouth: SIMD3<Float>, via bend: SIMD3<Float>, to destination: SIMD3<Float>) -> ModelEntity {
        let key = "jam-trail-\(mouth)-\(bend)-\(destination)"
        let shape: MeshResource
        if let existing = meshes[key] { shape = existing }
        else {
            var positions: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            for step in 0...24 {
                let t = Float(step) / 24, remaining = 1 - t
                var point = mouth * (remaining * remaining) + bend * (2 * t * remaining) + destination * (t * t)
                point.y = 0.017
                let width = 0.073 + sin(t * .pi) * 0.045 + pow(sin(t * 17), 2) * 0.018
                let tangent = simd_normalize((bend - mouth) * remaining + (destination - bend) * t)
                let across = simd_normalize(SIMD3<Float>(tangent.z, 0, -tangent.x)) * width
                for stripe in 0...4 {
                    let f = Float(stripe) / 2 - 1
                    positions.append(point + across * f + [0, (1 - f * f) * 0.014, 0])
                    uv.append([Float(stripe) / 4, t])
                    if step < 24 && stripe < 4 {
                        let i = UInt32(step * 5 + stripe)
                        indices += [i, i + 5, i + 6, i, i + 6, i + 1]
                    }
                }
            }
            shape = makeMesh(name: "Viscous strawberry trail", positions: positions, uv: uv, indices: indices)
            meshes[key] = shape
        }
        return ModelEntity(mesh: shape, materials: [material(.jam)])
    }

    static func material(_ kind: Kind, cup: Bool = false) -> PhysicallyBasedMaterial {
        let key = kind.rawValue + (cup ? "-cup" : "-spill")
        if let result = finishes[key] { return result }
        var result = PhysicallyBasedMaterial()
        result.baseColor = .init(tint: .white)
        result.roughness = .init(floatLiteral: kind == .jam ? 0.20 : 0.105)
        result.metallic = .init(floatLiteral: kind == .oil ? 0.18 : 0)
        result.clearcoat = .init(floatLiteral: 1)
        result.clearcoatRoughness = .init(floatLiteral: kind == .jam ? 0.15 : 0.075)
        // One set per liquid, 256²: small enough to retain all three families
        // on a mobile GPU, large enough for the tightest supported race view.
        let size = 256
        var color = [UInt8](repeating: 255, count: size * size * 4)
        var normals = color, roughness = color
        func byte(_ value: Float) -> UInt8 { UInt8(max(0, min(255, Int(value * 255)))) }
        for y in 0..<size {
            for x in 0..<size {
                let u = Float(x) / Float(size - 1), v = Float(y) / Float(size - 1)
                let point = SIMD2<Float>(u - 0.5, v - 0.5)
                let radius = simd_length(point), angle = atan2(point.y, point.x)
                let noise = sin(u * 157 + sin(v * 31) * 4) * cos(v * 139 + sin(u * 23) * 4)
                let shade: SIMD3<Float>
                let matte: Float
                switch kind {
                case .coffee:
                    let body = 0.5 + sin(u * 8 + v * 5) * 0.5
                    let rim = smoothstep(0.31, 0.48, radius)
                    var base = mix([0.125, 0.053, 0.026], [0.27, 0.115, 0.040], body * 0.38 + rim * 0.44)
                    if cup {
                        let spiral = abs(sin(angle * 1.4 + radius * 24 + sin(angle * 3) * 0.5))
                        let cream = (1 - smoothstep(0.045, 0.18, spiral)) * (1 - smoothstep(0.29, 0.39, radius)) * smoothstep(0.045, 0.10, radius)
                        base = mix(base, [0.68, 0.42, 0.19], cream * 0.70)
                        let cremaRim = smoothstep(0.43, 0.48, radius) * (0.68 + 0.18 * noise)
                        base = mix(base, [0.59, 0.33, 0.12], cremaRim)
                    }
                    shade = base; matte = 0.095 + rim * 0.05
                case .jam:
                    let pulp = pow(max(0, sin(u * 37 + cos(v * 15) * 2) * cos(v * 29 + sin(u * 11))), 3)
                    let fibre = sin(u * 59 + sin(v * 23) * 5) * sin(v * 63) * 0.025
                    shade = mix([0.38, 0.010, 0.029], [0.64, 0.033, 0.061], 0.56 + pulp * 0.18 + fibre)
                    matte = 0.16 + pulp * 0.11
                case .oil:
                    // Restrained thin-film hue bands in the albedo, not neon
                    // emission. Actual highlights still follow room lighting.
                    let swirl = radius * 35 + sin(angle * 3 + radius * 7) * 1.3 + sin(u * 12 + v * 9)
                    let tint = SIMD3<Float>(0.047 + pow(max(0, sin(swirl)), 5) * 0.040,
                                            0.057 + pow(max(0, sin(swirl + 2.1)), 5) * 0.045,
                                            0.070 + pow(max(0, sin(swirl + 4.2)), 5) * 0.055)
                    shade = tint; matte = 0.10 + (sin(swirl) * 0.5 + 0.5) * 0.028
                }
                // Analytic low-amplitude capillary waves; these modulate the
                // specular lobe instead of painting white fake reflections.
                let epsilon: Float = 1 / Float(size)
                let dx = (height(kind, u + epsilon, v) - height(kind, u - epsilon, v)) / (2 * epsilon)
                let dy = (height(kind, u, v + epsilon) - height(kind, u, v - epsilon)) / (2 * epsilon)
                let normal = simd_normalize(SIMD3<Float>(-dx, -dy, 1))
                let offset = (y * size + x) * 4
                for channel in 0..<3 {
                    color[offset + channel] = byte(shade[channel])
                    roughness[offset + channel] = byte(matte)
                }
                normals[offset] = byte(normal.x * 0.5 + 0.5)
                normals[offset + 1] = byte(normal.y * 0.5 + 0.5)
                normals[offset + 2] = byte(normal.z * 0.5 + 0.5)
            }
        }
        func image(_ pixels: [UInt8], color: Bool) -> CGImage {
            CGImage(width: size, height: size, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: size * 4,
                    space: CGColorSpace(name: color ? CGColorSpace.sRGB : CGColorSpace.linearSRGB)!,
                    bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                    provider: CGDataProvider(data: Data(pixels) as CFData)!, decode: nil,
                    shouldInterpolate: true, intent: .defaultIntent)!
        }
        do {
            let albedo = try artTexture(image: image(color, color: true), withName: "Liquid \(key) absorption", options: .init(semantic: .color))
            let normal = try artTexture(image: image(normals, color: false), withName: "Liquid \(key) capillary normal", options: .init(semantic: .normal))
            let rough = try artTexture(image: image(roughness, color: false), withName: "Liquid \(key) roughness", options: .init(semantic: .raw))
            result.baseColor.texture = .init(albedo)
            result.normal = .init(texture: .init(normal))
            result.roughness = .init(scale: 1, texture: .init(rough))
        } catch {
            result.baseColor = .init(tint: tint(kind == .coffee ? 0x55301A : kind == .jam ? 0xA81735 : 0x202936))
            log.error("Liquid maps unavailable: \(error.localizedDescription, privacy: .public)")
        }
        finishes[key] = result
        return result
    }

    private static func height(_ kind: Kind, _ u: Float, _ v: Float) -> Float {
        let x = u - 0.5, z = v - 0.5
        let distance = sqrt((x + 0.09) * (x + 0.09) + (z - 0.08) * (z - 0.08))
        if kind == .jam {
            return sin(u * 37 + cos(v * 15) * 2) * cos(v * 29 + sin(u * 11)) * 0.0024
                + sin(u * 67 + v * 51) * 0.00035
        }
        return sin(distance * 72) * exp(-distance * 5) * (kind == .coffee ? 0.0009 : 0.00035)
            + sin(u * 21 + v * 16) * 0.00045
    }

    private static func jamFilm(x: Float, z: Float, fraction: Float) -> Float {
        let pulp = max(0, sin(x * 23 + 1.3) * cos(z * 26 - 0.4))
        return 0.002 + (1 - pow(fraction, 5)) * (0.018 + pulp * 0.021)
    }

    /// Invert the spill transform from WorldArt. The drop can leave the
    /// irregular rim even when the tire still touches the jam.
    static func jamHeight(at point: SIMD3<Float>, track: BreakfastTrack) -> Float {
        guard let jam = track.hazards.first(where: { $0.kind == .jam }) else { return 0 }
        let units = HouseholdScale.coreUnitsPerWorldUnit
        let core = TMVector(x: Double(point.x), y: -Double(point.z)) * units
        let local = (core - jam.center).rotated(by: -jam.rotation)
        let x = local.x / jam.size.x, z = -local.y / jam.size.y
        let radius = TrackHazard.spillRadius(angle: atan2(z, x), oil: false)
        let fraction = hypot(x, z) / radius
        guard fraction < 1 else { return 0 }
        let film = jamFilm(x: Float(x), z: Float(z), fraction: Float(fraction))
        return 0.012 + Float(jam.size.x / units) * film
    }

    private static func surfaceMesh(_ kind: Kind, circular: Bool) -> MeshResource {
        let key = kind.rawValue + (circular ? "-drink" : "-spill")
        if let mesh = meshes[key] { return mesh }
        let segments = 64, rings = 12
        var positions: [SIMD3<Float>] = [], uvs: [SIMD2<Float>] = [], indices: [UInt32] = []
        for ring in 0...rings {
            let fraction = Float(ring) / Float(rings)
            for segment in 0...segments {
                let angle = Float(segment) * 2 * .pi / Float(segments)
                let boundary: Float = circular ? 0.5 : Float(TrackHazard.spillRadius(angle: Double(angle), oil: kind == .oil))
                let radius = fraction * boundary, x = cos(angle) * radius, z = sin(angle) * radius
                let y: Float
                if circular {
                    y = 0.004 + pow(fraction, 14) * 0.015
                } else if kind == .jam {
                    y = jamFilm(x: x, z: z, fraction: fraction)
                } else {
                    // Narrow convex rim, with its outermost edge on the table.
                    y = 0.001 + (1 - fraction) * 0.003 + exp(-pow((fraction - 0.90) / 0.07, 2)) * 0.004
                }
                positions.append([x, y, z]); uvs.append([x + 0.5, z + 0.5])
                if ring < rings && segment < segments {
                    let a = UInt32(ring * (segments + 1) + segment), b = a + UInt32(segments + 1)
                    indices += [a, a + 1, b + 1, a, b + 1, b]
                }
            }
        }
        let shape = makeMesh(name: key, positions: positions, uv: uvs, indices: indices)
        meshes[key] = shape; return shape
    }

    private static func seedMesh() -> MeshResource {
        if let mesh = meshes["seeds"] { return mesh }
        var positions: [SIMD3<Float>] = [], uvs: [SIMD2<Float>] = [], indices: [UInt32] = []
        // Little tapered grains all share one mesh and one material.
        for index in 0..<22 {
            let angle = Float(index) * 2.399963, r = sqrt(Float(index + 1) / 23) * 0.33
            let x = cos(angle) * r, z = sin(angle) * r
            let y = jamFilm(x: x, z: z, fraction: r / 0.44)
            let start = UInt32(positions.count)
            for ring in 0...4 {
                let a = Float(ring) * .pi / 4
                for side in 0...6 {
                    let b = Float(side) * .pi / 3
                    let local = SIMD3<Float>(sin(a) * cos(b) * 0.0035, cos(a) * 0.002, sin(a) * sin(b) * 0.006)
                    positions.append([x + local.x * cos(angle) - local.z * sin(angle), y + local.y, z + local.x * sin(angle) + local.z * cos(angle)])
                    uvs.append([0, 0])
                    if ring < 4 && side < 6 {
                        let i = start + UInt32(ring * 7 + side)
                        indices += [i, i + 8, i + 7, i, i + 1, i + 8]
                    }
                }
            }
        }
        let mesh = makeMesh(name: "Batched strawberry seeds", positions: positions, uv: uvs, indices: indices)
        meshes["seeds"] = mesh; return mesh
    }

    private static func rippleMesh() -> MeshResource {
        if let mesh = meshes["ripple"] { return mesh }
        var positions: [SIMD3<Float>] = [], uvs: [SIMD2<Float>] = [], indices: [UInt32] = []
        // Three separated arcs, not a bright complete target around the car.
        for arc in 0..<3 {
            let start = UInt32(positions.count)
            for segment in 0...16 {
                let angle = Float(arc) * 2.3 + Float(segment) * 0.075
                let taper = sin(Float(segment) / 16 * .pi)
                for across in 0...2 {
                    let radius = 0.08 + Float(across - 1) * 0.0025 * taper
                    positions.append([cos(angle) * radius, across == 1 ? 0.0015 * taper : 0, sin(angle) * radius])
                    uvs.append([0, 0])
                    if segment < 16 && across < 2 {
                        let i = start + UInt32(segment * 3 + across)
                        indices += [i, i + 4, i + 1, i, i + 3, i + 4]
                    }
                }
            }
        }
        let mesh = makeMesh(name: "Subtle capillary wake arcs", positions: positions, uv: uvs, indices: indices)
        meshes["ripple"] = mesh; return mesh
    }

    private static func makeMesh(name: String, positions: [SIMD3<Float>], uv: [SIMD2<Float>], indices: [UInt32]) -> MeshResource {
        var normals = [SIMD3<Float>](repeating: .zero, count: positions.count)
        for index in stride(from: 0, to: indices.count, by: 3) {
            let a = Int(indices[index]), b = Int(indices[index + 1]), c = Int(indices[index + 2])
            let normal = simd_cross(positions[b] - positions[a], positions[c] - positions[a])
            normals[a] += normal; normals[b] += normal; normals[c] += normal
        }
        for index in normals.indices {
            normals[index] = simd_length_squared(normals[index]) > 1e-15 ? simd_normalize(normals[index]) : [0, 1, 0]
        }
        var descriptor = MeshDescriptor(name: name)
        descriptor.positions = .init(positions); descriptor.normals = .init(normals)
        descriptor.textureCoordinates = .init(uv); descriptor.primitives = .triangles(indices)
        return try! MeshResource.generate(from: [descriptor])
    }

    private static func plain(_ color: UInt32, roughness: Float) -> PhysicallyBasedMaterial {
        let key = "plain-\(color)-\(roughness)"
        if let result = finishes[key] { return result }
        var result = PhysicallyBasedMaterial()
        result.baseColor = .init(tint: tint(color)); result.roughness = .init(floatLiteral: roughness)
        result.clearcoat = .init(floatLiteral: 0.85); result.clearcoatRoughness = .init(floatLiteral: 0.12)
        finishes[key] = result; return result
    }

    private static func tint(_ hex: UInt32) -> LiquidColor {
        LiquidColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
    private static func mix(_ a: SIMD3<Float>, _ b: SIMD3<Float>, _ t: Float) -> SIMD3<Float> { a + (b - a) * max(0, min(1, t)) }
    private static func smoothstep(_ a: Float, _ b: Float, _ value: Float) -> Float {
        let t = max(0, min(1, (value - a) / (b - a))); return t * t * (3 - 2 * t)
    }
}

private struct LiquidMotion: Component { let kind: LiquidSurfaces.Kind }

/// Decorative response only. The authoritative hazards and collisions stay in
/// Core. Bind once when constructing the world; subsequent frames only alter
/// a maximum of six tiny wake transforms across the entire map.
@MainActor
final class LiquidAmbience {
    private struct Wake {
        let entity: Entity
        var age: Float = 2
        var origin: SIMD3<Float> = .zero
    }
    private struct Surface {
        let entity: Entity
        let kind: LiquidSurfaces.Kind
        var wakes: [Wake]
        var cooldown: Float = 0
        var nextWake = 0
    }
    private let root: Entity
    private var surfaces: [Surface] = []

    init(root: Entity) {
        self.root = root
        func collect(_ entity: Entity) {
            if let motion = entity.components[LiquidMotion.self] {
                let wakes = entity.children.filter { $0.name.hasPrefix("liquid-wake-") }.map { Wake(entity: $0) }
                surfaces.append(Surface(entity: entity, kind: motion.kind, wakes: wakes))
            }
            for child in entity.children { collect(child) }
        }
        collect(root)
    }

    func update(dt: Double, racers: [RacerState], paused: Bool, reduceMotion: Bool) {
        guard !paused else { return }
        let step = Float(max(0, min(0.1, dt)))
        for index in surfaces.indices {
            surfaces[index].cooldown -= step
            if !reduceMotion && surfaces[index].cooldown <= 0 {
                for racer in racers where !racer.isFalling && !racer.isEliminated && racer.jumpHeight < 0.05 && abs(racer.speed) > 70 {
                    let position = SIMD3<Float>(Float(racer.position.x) * 0.01, 0.03, -Float(racer.position.y) * 0.01)
                    let local = surfaces[index].entity.convert(position: position, from: root)
                    // Leave enough space for the largest wake: no wave is
                    // allowed to leak beyond the visible liquid footprint.
                    guard local.x * local.x + local.z * local.z < 0.055 && abs(local.y) < 0.15 else { continue }
                    let next = surfaces[index].nextWake
                    guard !surfaces[index].wakes.isEmpty else { break }
                    surfaces[index].wakes[next].age = 0
                    surfaces[index].wakes[next].origin = [local.x, surfaces[index].kind == .jam ? 0.028 : 0.009, local.z]
                    surfaces[index].nextWake = (next + 1) % surfaces[index].wakes.count
                    surfaces[index].cooldown = 0.34
                    break
                }
            }
            for wakeIndex in surfaces[index].wakes.indices {
                surfaces[index].wakes[wakeIndex].age += step
                let wake = surfaces[index].wakes[wakeIndex]
                let t = wake.age / 0.65
                wake.entity.isEnabled = !reduceMotion && t < 1
                if wake.entity.isEnabled {
                    let expansion = 0.4 + t * 1.25
                    wake.entity.position = wake.origin
                    wake.entity.scale = [expansion, (1 - t) * 0.65, expansion]
                }
            }
        }
    }
}
