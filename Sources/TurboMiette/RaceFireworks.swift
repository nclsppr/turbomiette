import Foundation
import RealityKit
import simd

/// A finite, pooled show in the same 3D world as the toys. The owner decides
/// which finish events to celebrate; this object never advances a race clock.
@MainActor
final class RaceFireworks {
    private static let capacity = 168
    private static let rocketCapacity = 8
    private static let headMesh = MeshResource.generateSphere(radius: 1)
    private static let trailMesh = MeshResource.generateBox(size: 1)
    private static let colors: [UInt32] = [0xFFD400, 0x00CBFF, 0xFF168F, 0x28E39E, 0xFF6A13, 0x8E45FF, 0xFFF0A0]

    private let group = Entity()
    private let light = PointLight()
    private var particles: [Spark] = []
    private var rockets: [Rocket] = []
    private var materials: [UInt32: [PhysicallyBasedMaterial]] = [:]
    private var serial = 0
    private var lightRemaining: Double = 0
    private var motionSuppressed = false
    private var conserve = false
    private(set) var activeParticleCount = 0
    var isActive: Bool { activeParticleCount > 0 || rockets.contains { $0.active } }

    init(root: Entity) {
        group.name = "Pooled finish fireworks"
        root.addChild(group)
        for tint in Self.colors { _ = palette(tint) }
        for index in 0..<Self.capacity {
            let spark = Spark(index: index)
            group.addChild(spark.head)
            group.addChild(spark.nearTrail)
            group.addChild(spark.farTrail)
            particles.append(spark)
        }
        for index in 0..<Self.rocketCapacity {
            let rocket = Rocket(index: index)
            group.addChild(rocket.head)
            group.addChild(rocket.trail)
            rockets.append(rocket)
        }
        light.name = "Small firework bounce light"
        light.light.attenuationRadius = 2.2
        light.light.intensity = 0
        light.isEnabled = false
        group.addChild(light)
        group.isEnabled = false
    }

    func trigger(position: SIMD3<Float>, tint: UInt32, champion: Bool = false) {
        guard !motionSuppressed, position.x.isFinite, position.y.isFinite, position.z.isFinite else { return }
        // Driver colours are cached once per show, never generated per frame.
        _ = palette(tint)
        serial &+= 1
        let count = conserve ? (champion ? 3 : 2) : (champion ? 5 : 3)
        for index in 0..<count {
            guard let rocket = rockets.first(where: { !$0.active }) else { break }
            let angle = Float(index) * 2.399963 + Float(serial % 7) * 0.4
            let radius: Float = index == 0 ? 0.32 : 0.90
            rocket.origin = position + [cos(angle) * radius, 0.12, sin(angle) * radius]
            rocket.target = position + [cos(angle) * (radius + 0.4), 1.35 + Float(index % 3) * 0.24, sin(angle) * (radius + 0.4)]
            rocket.delay = Double(index) * (champion ? 0.31 : 0.38)
            rocket.duration = 0.76 + Double(index % 3) * 0.09
            rocket.age = -rocket.delay
            rocket.tint = index == 0 ? tint : Self.colors[(index + serial) % Self.colors.count]
            rocket.pattern = (index + serial) % 3
            rocket.champion = champion
            rocket.active = true
            rocket.head.model?.materials = [palette(rocket.tint)[7]]
            rocket.trail.model?.materials = [palette(rocket.tint)[4]]
        }
        group.isEnabled = isActive
    }

    func update(dt: Double, paused: Bool, reduceMotion: Bool, conserveEffects: Bool) {
        if reduceMotion {
            reset()
            motionSuppressed = true
            return
        }
        motionSuppressed = false
        conserve = conserveEffects
        guard !paused, dt.isFinite, dt > 0, isActive else { return }
        // A stalled renderer must not jump a complete rocket/explosion at once.
        let step = min(dt, 0.1)
        let limit = conserveEffects ? 48 : Self.capacity
        if activeParticleCount > limit {
            for spark in particles.reversed() where spark.active && activeParticleCount > limit { retire(spark) }
        }

        for rocket in rockets where rocket.active {
            rocket.age += step
            guard rocket.age >= 0 else { continue }
            if rocket.age >= rocket.duration {
                burst(rocket, limit: limit)
                rocket.active = false
                rocket.head.isEnabled = false
                rocket.trail.isEnabled = false
                continue
            }
            let point = rocket.position(at: rocket.age)
            rocket.head.isEnabled = true
            rocket.head.position = point
            rocket.head.scale = [0.027, 0.052, 0.027]
            segment(rocket.trail, from: rocket.position(at: max(0, rocket.age - 0.18)), to: point, width: 0.012)
        }

        for spark in particles where spark.active {
            spark.age += step
            if spark.age >= spark.lifetime { retire(spark); continue }
            let remaining = max(0, 1 - spark.age / spark.lifetime)
            let bucket = min(7, max(0, Int(min(1, remaining * 2.2) * 7)))
            if bucket != spark.bucket {
                spark.bucket = bucket
                let colors = palette(spark.tint)
                spark.head.model?.materials = [colors[bucket]]
                spark.nearTrail.model?.materials = [colors[max(0, bucket - 1)]]
                spark.farTrail.model?.materials = [colors[max(0, bucket - 3)]]
            }
            let point = spark.position(at: spark.age)
            spark.head.position = point
            let size = spark.size * Float(0.45 + remaining * 0.55)
            spark.head.scale = SIMD3<Float>(repeating: size)
            // Two successive segments follow the curved ballistic path, rather
            // than leaving a straight screen-space sticker behind each star.
            let near = spark.position(at: max(0, spark.age - 0.14))
            let far = spark.position(at: max(0, spark.age - 0.28))
            segment(spark.nearTrail, from: near, to: point, width: size * 0.48)
            segment(spark.farTrail, from: far, to: near, width: size * 0.25)
        }

        lightRemaining = max(0, lightRemaining - step)
        light.isEnabled = !conserveEffects && lightRemaining > 0
        light.light.intensity = Float(lightRemaining / 0.30) * 140
        if !isActive { group.isEnabled = false; light.isEnabled = false }
    }

    func reset() {
        for spark in particles where spark.active { retire(spark) }
        for rocket in rockets {
            rocket.active = false
            rocket.head.isEnabled = false
            rocket.trail.isEnabled = false
        }
        lightRemaining = 0
        light.light.intensity = 0
        light.isEnabled = false
        group.isEnabled = false
    }

    private func burst(_ rocket: Rocket, limit: Int) {
        let count = min(conserve ? 16 : (rocket.champion ? 36 : 32), limit - activeParticleCount)
        guard count > 0 else { return }
        for index in 0..<count {
            guard let spark = particles.first(where: { !$0.active }) else { break }
            let fraction = Float(index) / Float(max(1, count - 1))
            let angle = Float(index) * 2.399963 + Float(serial) * 0.37
            let vertical: Float
            let radial: Float
            switch rocket.pattern {
            case 1: // A palm: rising ribs open and fall under gravity.
                vertical = 0.22 + fraction * 0.85
                radial = 0.65 + Float(index % 4) * 0.12
            case 2: // A tilted crown reads from the cockpit and from above.
                vertical = sin(angle) * 0.55 + 0.26
                radial = 1
            default: // Golden-angle shell, with an even spherical distribution.
                vertical = fraction * 1.8 - 0.7
                radial = sqrt(max(0.08, 1 - vertical * vertical * 0.68))
            }
            let speed: Float = 1.65 + Float((index * 7) % 11) * 0.095
            spark.origin = rocket.target
            spark.velocity = [cos(angle) * radial * speed, vertical * speed, sin(angle) * radial * speed]
            spark.age = 0
            spark.lifetime = 1.35 + Double(index % 7) * 0.115
            spark.size = index.isMultiple(of: 5) ? 0.034 : 0.024
            spark.phase = angle
            // A coherent coloured shell reads as a firework, while alternate
            // gold tips separate its ribs from a bright domestic background.
            spark.tint = index.isMultiple(of: 7) ? 0xFFD400 : rocket.tint
            spark.bucket = -1
            spark.active = true
            spark.head.isEnabled = true
            activeParticleCount += 1
        }
        if !conserve {
            light.position = rocket.target
            light.light.color = nativeColor(rocket.tint)
            lightRemaining = 0.30
            light.isEnabled = true
        }
    }

    private func retire(_ spark: Spark) {
        spark.active = false
        spark.head.isEnabled = false
        spark.nearTrail.isEnabled = false
        spark.farTrail.isEnabled = false
        activeParticleCount -= 1
    }

    private func palette(_ tint: UInt32) -> [PhysicallyBasedMaterial] {
        if let cached = materials[tint] { return cached }
        let values = (0..<8).map { index -> PhysicallyBasedMaterial in
            var value = PhysicallyBasedMaterial()
            let color = nativeColor(tint)
            value.baseColor = .init(tint: color)
            value.roughness = .init(floatLiteral: 1)
            value.emissiveColor = .init(color: color)
            // HDR radiance lets selective bloom pick up the bright cores.
            // Dying embers lower both emission and opacity without new materials.
            value.emissiveIntensity = Float(index + 1) * 0.65
            if index < 4 { value.blending = .transparent(opacity: .init(floatLiteral: Float(index + 1) / 4)) }
            return value
        }
        materials[tint] = values
        return values
    }

    private func segment(_ entity: ModelEntity, from start: SIMD3<Float>, to end: SIMD3<Float>, width: Float) {
        let direction = end - start
        let length = simd_length(direction)
        entity.isEnabled = length > 0.002
        guard entity.isEnabled else { return }
        entity.position = (start + end) * 0.5
        entity.scale = [width, length, width]
        entity.orientation = simd_quatf(from: [0, 1, 0], to: direction / length)
    }

    private static func model(mesh: MeshResource, name: String) -> ModelEntity {
        let entity = ModelEntity(mesh: mesh, materials: [UnlitMaterial(color: nativeColor(0xFFF8D8))])
        entity.name = name
        entity.isEnabled = false
        entity.components.set(DynamicLightShadowComponent(castsShadow: false))
        entity.components.set(GroundingShadowComponent(castsShadow: false, receivesShadow: false))
        return entity
    }

    @MainActor
    private final class Spark {
        let head: ModelEntity
        let nearTrail: ModelEntity
        let farTrail: ModelEntity
        var active = false
        var origin = SIMD3<Float>.zero
        var velocity = SIMD3<Float>.zero
        var age = 0.0
        var lifetime = 1.8
        var size: Float = 0.024
        var phase: Float = 0
        var tint: UInt32 = 0xFFE43B
        var bucket = -1

        init(index: Int) {
            head = RaceFireworks.model(mesh: RaceFireworks.headMesh, name: "Firework star \(index)")
            nearTrail = RaceFireworks.model(mesh: RaceFireworks.trailMesh, name: "Firework near trail \(index)")
            farTrail = RaceFireworks.model(mesh: RaceFireworks.trailMesh, name: "Firework far trail \(index)")
        }

        func position(at time: Double) -> SIMD3<Float> {
            let t = Float(time)
            let drag = (1 - exp(-0.65 * t)) / 0.65
            let curl: Float = 0.045 * t
            return origin + velocity * drag + [sin(phase + t * 3.4) * curl, -0.68 * t * t, cos(phase + t * 3.4) * curl]
        }
    }

    @MainActor
    private final class Rocket {
        let head: ModelEntity
        let trail: ModelEntity
        var active = false
        var origin = SIMD3<Float>.zero
        var target = SIMD3<Float>.zero
        var age = 0.0
        var delay = 0.0
        var duration = 0.8
        var tint: UInt32 = 0xFFE43B
        var pattern = 0
        var champion = false

        init(index: Int) {
            head = RaceFireworks.model(mesh: RaceFireworks.headMesh, name: "Firework rocket \(index)")
            trail = RaceFireworks.model(mesh: RaceFireworks.trailMesh, name: "Firework lift trail \(index)")
        }

        func position(at time: Double) -> SIMD3<Float> {
            let t = Float(min(1, max(0, time / duration)))
            return origin + (target - origin) * t + [sin(t * .pi) * 0.18, sin(t * .pi) * 0.18, sin(t * .pi) * -0.12]
        }
    }
}
