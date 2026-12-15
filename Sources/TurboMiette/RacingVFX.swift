import Foundation
import RealityKit
import TurboMietteCore
import simd

/// Small, bounded effects attached to the real cars, in either camera mode.
/// Bright meshes are reusable; no scene allocation takes place in update.
@MainActor
final class RacingVFX {
    let root = Entity()
    private static let sphere = MeshResource.generateSphere(radius: 0.5)
    private static let streak = MeshResource.generateBox(size: 1)
    private static let capacity = 72
    private struct Contact {
        let tints: (UInt32, UInt32)
        let life: Double
        let rise, spread, flutter: Float
        let stretch: Float
        var size: SIMD3<Float>
        var lateral = SIMD2<Float>.zero
        var skips = false

        init(_ a: UInt32, _ b: UInt32, _ life: Double, _ rise: Float, _ spread: Float,
             _ radius: Float, _ length: Float = 1, _ thickness: Float = 1, _ flutter: Float = 0, stretch: Float = 0) {
            self.tints = (a, b)
            self.life = life; self.rise = rise; self.spread = spread; self.flutter = flutter; self.stretch = stretch
            // The pooled sphere has a unit diameter. Web uses a unit radius.
            size = SIMD3<Float>(length, thickness, 1) * (2 * radius)
        }
    }

    private static let contacts: [SurfaceKind: Contact] = [
        .toast: Contact(0xFFCD6F, 0xDB8D42, 0.34, 0.082, 0.33, 0.027, 1.2, 0.8),
        .cloth: Contact(0xFFDFFF, 0xC3B5F7, 0.41, 0.107, 0.25, 0.020, 2.1, 0.42, 0.025),
        .table: Contact(0xA1B6CB, 0xFFCF79, 0.21, 0.054, 0.44, 0.014, 3.3, 0.75),
        .sand: Contact(0xF6BF65, 0xFFE6A3, 0.26, 0.068, 0.48, 0.021, 1, 0.88),
        .earth: Contact(0xDEB05B, 0xACC964, 0.42, 0.122, 0.37, 0.036, 1.6, 0.24, 0.048),
        .snow: Contact(0xF6FAFF, 0xBEDAFF, 0.49, 0.138, 0.28, 0.033, 1, 0.86, 0.021),
        .ice: Contact(0xB8EDFF, 0xEAFFFF, 0.28, 0.091, 0.53, 0.019, 2, 0.48),
        .wood: Contact(0xD89A54, 0xFFDAA1, 0.23, 0.053, 0.29, 0.014, 1.8, 0.56),
        .ruler: Contact(0xFFED9A, 0xFFCD5A, 0.19, 0.040, 0.24, 0.012, 1.3, 0.66),
        .jam: Contact(0xE82F62, 0x971440, 0.32, 0.108, 0.27, 0.030, stretch: 0.4),
        .coffee: Contact(0x854020, 0xDD8F47, 0.27, 0.103, 0.38, 0.023, stretch: 0.8),
        .oil: Contact(0x3C415C, 0x63759C, 0.24, 0.074, 0.31, 0.024, stretch: 0.6)
    ]

    private struct Axle {
        var airborne = false
        var speed: Double?
    }
    private var axles = [String: Axle]()
    private var contactPaint = [UInt32: PhysicallyBasedMaterial]()
    private struct Spark {
        let head: ModelEntity
        let tail: ModelEntity
        var origin: SIMD3<Float> = .zero
        var velocity: SIMD3<Float> = .zero
        var age: Double = 0
        var life: Double = 0
        var contact: Contact?
        var spin: Float = 0
        var tint: UInt32 = 0
        var bucket = -1

        // The first frame starts at the current car pose, even after a stall.
        func ageAfter(_ dt: Double) -> Double {
            age + (age == 0 ? min(dt, 0.1) : dt)
        }
    }
    private var sparks: [Spark] = []
    private var jets: [String: [ModelEntity]] = [:]
    private var cached: [UInt32: [PhysicallyBasedMaterial]] = [:]
    private var elapsed: Double = 0
    private var emission = RacingEmissionClock()
    private var cursor = 0
    private var available = RacingVFX.capacity
    private var jetsShowing = false
    private var rightTrack = false
    private(set) var activeParticleCount = 0

    init(parent: Entity, racerIDs: [String]) {
        root.name = "Pooled candy racing sparks and turbo jets"
        parent.addChild(root)
        for tint: UInt32 in [0x36E8FF, 0xFF3BA6, 0xFFE339, 0xFFF6D7] { _ = palette(tint) }
        for contact in Self.contacts.values {
            for tint in [contact.tints.0, contact.tints.1] {
                var paint = PhysicallyBasedMaterial()
                paint.baseColor = .init(tint: nativeColor(tint))
                paint.roughness = .init(floatLiteral: 0.65)
                contactPaint[tint] = paint
            }
        }
        for _ in 0..<Self.capacity {
            let head = ModelEntity(mesh: Self.sphere, materials: [palette(0xFFE339)[7]])
            let tail = ModelEntity(mesh: Self.streak, materials: [palette(0xFFE339)[4]])
            head.isEnabled = false; tail.isEnabled = false
            root.addChild(head); root.addChild(tail)
            sparks.append(Spark(head: head, tail: tail))
        }
        for id in racerIDs {
            axles[id] = Axle()
            jets[id] = (0..<4).map { index in
                let model = ModelEntity(mesh: Self.sphere, materials: [palette(index.isMultiple(of: 2) ? 0x36E8FF : 0xFFF6D7)[7]])
                model.name = "Turbo exhaust \(id) \(index)"
                model.isEnabled = false; root.addChild(model)
                return model
            }
        }
        StudioLighting.disableShadows(in: root)
    }

    func update(engine: RaceEngine, cars: [String: Entity], dt: Double,
                reduceMotion: Bool, conserveEffects: Bool) {
        if reduceMotion {
            if activeParticleCount > 0 || jetsShowing || !axles.isEmpty { reset() }
            return
        }
        guard !engine.paused, dt.isFinite, dt > 0 else { return }
        let step = min(dt, 0.1)
        elapsed += step
        let limit = budget(conserveEffects, advancingBy: dt)
        let emitNow = emission.advance(dt: dt, conserveEffects: conserveEffects)
        if emitNow { rightTrack.toggle() }
        // No exhaust needs switching off if the previous frame was dark.
        // In particular, avoid polling four RealityKit entities per idle car.
        let hadJets = jetsShowing
        jetsShowing = false
        for racer in engine.racers {
            guard let car = cars[racer.id], let exhaust = jets[racer.id] else { continue }
            let active = !racer.isFinished && !racer.isFalling && !racer.isEliminated
            let boost = racer.isBoosting && active
            if boost {
                jetsShowing = true
                let pose = car.transform
                for (index, jet) in exhaust.enumerated() {
                    let inner = !index.isMultiple(of: 2)
                    let visible = !conserveEffects || !inner
                    if jet.isEnabled != visible { jet.isEnabled = visible }
                    guard visible else { continue }
                    let side: Float = index < 2 ? -1 : 1
                    let offset = SIMD3<Float>(-0.32 - (inner ? 0.035 : 0), 0.095, side * 0.105)
                    let pulse = Float(0.88 + sin(elapsed * 29 + Double(index)) * 0.12)
                    let radius: Float = inner ? 0.027 : 0.056
                    jet.transform = .init(scale: [pulse * (inner ? 0.20 : 0.28), radius, radius], rotation: pose.rotation,
                                          translation: pose.translation + pose.rotation.act(offset))
                }
            } else if hadJets {
                for jet in exhaust where jet.isEnabled { jet.isEnabled = false }
            }
            if racer.isHuman {
                if active && engine.phase == .racing && !conserveEffects &&
                    racer.recoveryVisual(at: engine.roundTime, reduceMotion: false).lift == 0 {
                    tireContact(racer, car: car, track: engine.track, dt: dt, rolling: emitNow, limit: limit)
                } else {
                    axles[racer.id] = Axle()
                }
            }
            guard emitNow, engine.phase == .racing, active else { continue }
            if boost || racer.drift > 0.42 {
                let position = car.position + car.orientation.act([-0.25, 0.05, 0])
                emit(at: position, velocity: car.orientation.act([-0.7, 0.22, 0]),
                     tint: boost ? 0x36E8FF : 0xFF3BA6, count: boost ? 2 : 1, limit: limit)
            }
        }
        guard activeParticleCount > 0 else { return }
        activeParticleCount = 0
        for index in 0..<limit {
            guard sparks[index].life > 0 else { continue }
            sparks[index].age = sparks[index].ageAfter(dt)
            if sparks[index].age >= sparks[index].life {
                sparks[index].life = 0
                sparks[index].head.isEnabled = false; sparks[index].tail.isEnabled = false
                continue
            }
            activeParticleCount += 1
            placeSpark(index)
        }
    }

    func burst(at position: SIMD3<Float>, tint: UInt32, count: Int, conserveEffects: Bool) {
        let limit = budget(conserveEffects)
        emit(at: position, velocity: [0, 0.8, 0], tint: tint, count: count, limit: limit)
    }

    /// Reshape only on a thermal transition. Both a burst between frames
    /// and the next simulation tick must retain the newest visible trail.
    private func budget(_ conserve: Bool, advancingBy dt: Double = 0) -> Int {
        let limit = conserve ? 20 : Self.capacity
        guard limit != available else { return limit }
        let kept = RacingParticlePool.packNewest(&sparks, limit: available, cursor: cursor, budget: limit) {
            $0.ageAfter(dt) < $0.life
        }
        for index in kept..<available where sparks[index].life > 0 {
            sparks[index].life = 0
            sparks[index].head.isEnabled = false
            sparks[index].tail.isEnabled = false
        }
        activeParticleCount = kept
        cursor = kept % limit
        available = limit
        return limit
    }

    func reset() {
        for index in sparks.indices {
            sparks[index].life = 0
            sparks[index].head.isEnabled = false; sparks[index].tail.isEnabled = false
        }
        for exhaust in jets.values { for jet in exhaust { jet.isEnabled = false } }
        axles.removeAll(keepingCapacity: true)
        activeParticleCount = 0; emission = RacingEmissionClock(); jetsShowing = false; rightTrack = false
    }

    private static let launchHeight: Float = 0.026

    /// The centre of the chassis and a rear tire can be on different decks.
    /// Preserve the pose over jumps and ramps, lifting only buried origins.
    static func tireHeight(_ wheel: SIMD3<Float>, on kind: SurfaceKind, trackID: String) -> Float {
        if kind == .sand { return max(launchHeight, wheel.y) }
        if kind == .ruler {
            let deck = Float(HouseholdScale.world(meters: KitchenLayout.rulerContactHeight))
            return max(deck + launchHeight, wheel.y)
        }
        if trackID == "unicorn-bedroom" {
            let rug = StudioLighting.rugContactLift(x: wheel.x, north: -wheel.z)
            return max(rug + launchHeight, wheel.y)
        }
        return wheel.y
    }

    private func tireContact(_ racer: RacerState, car: Entity, track: BreakfastTrack, dt: Double, rolling: Bool, limit: Int) {
        let previous = axles[racer.id] ?? Axle()
        let airborne = racer.jumpHeight >= 0.02
        let landing = previous.airborne && !airborne
        axles[racer.id] = Axle(airborne: airborne, speed: racer.speed)
        guard !airborne, landing || (rolling && racer.speed >= 80 &&
            (racer.speed >= 160 || racer.drift >= 0.09 || racer.isBoosting)) else { return }
        let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
        let rear = track.rearTireSurfaces(at: racer.position, forward: forward)
        let acceleration = min(1, abs(racer.speed - (previous.speed ?? racer.speed)) / (dt * 500))
        let force = landing ? 1 : Float(min(1, racer.drift + 0.35 * acceleration))
        let count = landing ? 4 : (force > 0.55 ? 2 : 1)
        let yaw = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0])
        for n in 0..<count {
            let side: Float = rightTrack == n.isMultiple(of: 2) ? 1 : -1
            // Local +Z is the driver's right. Keep each grain's launch
            // material when the other tire has already crossed a seam.
            guard let surface = side > 0 ? rear.right : rear.left else { continue }
            let kind: SurfaceKind = surface == .table && track.id == "breakfast" ? .toast : surface
            guard var contact = Self.contacts[kind] else { continue }
            let spin = Float(cursor + 1) * 2.399963
            let variance = sin(spin)
            // Cache the launch size once per particle, including tire force
            // for liquid drops. The palette entry itself never changes.
            let base: Float = contact.stretch > 0 ? 0.9 + 0.16 * force : 0.95
            contact.size *= base + 0.18 * variance
            contact.skips = kind == .sand
            if contact.flutter > 0 {
                // Local +Z in world XZ. The car may turn while the leaf flies.
                contact.lateral = SIMD2(Float(forward.y), Float(forward.x))
            }
            var wheel = car.position + car.orientation.act([-0.18, Self.launchHeight, side * 0.146])
            wheel.y = Self.tireHeight(wheel, on: kind, trackID: track.id)
            let spread = contact.spread * (1 + force * 0.65 + 0.16 * variance)
            let back = 0.21 + min(1, Float(racer.speed / 430)) * 0.29 + 0.065 * cos(spin)
            let rise = contact.rise * (0.76 + force * 0.52 + 0.21 * variance)
            let velocity = yaw.act([-back, rise, side * spread])
            emit(at: wheel, velocity: velocity, tint: variance > 0 ? contact.tints.1 : contact.tints.0,
                 count: 1, limit: limit, contact: contact)
        }
    }

    private func emit(at position: SIMD3<Float>, velocity: SIMD3<Float>, tint: UInt32, count: Int, limit: Int, contact: Contact? = nil) {
        for n in 0..<min(count, limit) {
            let index = cursor
            cursor = (cursor + 1) % limit
            let angle = Float(cursor) * 2.399963
            let wasActive = sparks[index].life > 0
            sparks[index].origin = position
            sparks[index].contact = contact
            sparks[index].age = 0
            if let contact {
                // At wraparound, use the launch angle of the last slot,
                // not the zero angle of the next free one.
                let spin = Float(index + 1) * 2.399963
                sparks[index].spin = spin
                sparks[index].velocity = velocity
                sparks[index].life = contact.life * (1 + 0.12 * Double(sin(spin)))
            } else {
                sparks[index].velocity = velocity + [cos(angle) * 0.65, Float(n % 3) * 0.12, sin(angle) * 0.65]
                sparks[index].life = 0.5 + Double(n % 3) * 0.08
            }
            sparks[index].tint = tint; sparks[index].bucket = -1
            // Events are drained after the frame's world update. Install the
            // complete small transform before enabling a newly pooled mesh,
            // including when the next sync has dt=0 or the race is paused.
            placeSpark(index)
            sparks[index].head.isEnabled = true; sparks[index].tail.isEnabled = contact == nil
            if !wasActive { activeParticleCount += 1 }
        }
    }

    // The vertical component stores the height of the arc, not a speed.
    // Differentiate the rendered trajectory to keep the long axis tangent.
    static func dropletPose(velocity v: SIMD3<Float>, life: Float, phase t: Float,
                            stretch: Float) -> (rotation: simd_quatf, scale: SIMD3<Float>) {
        let travel = 1 - 0.64 * t, vertical = 1 - 2 * t
        let tangent = SIMD3<Float>(v.x * travel, 4 * v.y * vertical / life, v.z * travel)
        let length = 1 + stretch * vertical * vertical
        let radius = 1 / sqrt(length)
        return (simd_quatf(from: [0, 1, 0], to: simd_normalize(tangent)), [radius, length, radius])
    }

    // One hop in the last quarter of the existing lifetime. Three times
    // shorter under the same gravity gives a ninth of the initial rise.
    static func sandFlight(phase t: Float, rise: Float) -> (travel: Float, height: Float) {
        if t < 0.75 {
            let u = t * 4 / 3
            return (t * (1 - 0.32 * t), 4 * u * (1 - u) * rise - 0.014 * u)
        }
        // 0.75 * (1 - 0.32 * 0.75) = 0.57. Brake after touching down.
        let u = 4 * t - 3
        let height = 4 * u * (1 - u) * rise / 9 - 0.014 - 0.006 * u
        return (0.57 + 0.04 * u * (2 - u), height)
    }

    private func placeSpark(_ index: Int) {
        let age = Float(sparks[index].age)
        if let contact = sparks[index].contact {
            let head = sparks[index].head
            if sparks[index].bucket == -1, let paint = contactPaint[sparks[index].tint] {
                head.model?.materials = [paint]
                sparks[index].bucket = 0
            }
            let life = Float(sparks[index].life)
            let t = age / life
            let arc = 4 * t * (1 - t)
            let spin = sparks[index].spin
            let flutter = contact.flutter == 0 ? 0 : contact.flutter * arc * sin(spin + 8 * t)
            let v = sparks[index].velocity
            var distance = age * (1 - 0.32 * t), height = v.y * arc
            if contact.skips {
                let flight = Self.sandFlight(phase: t, rise: v.y)
                distance = life * flight.travel
                height = flight.height
            }
            let sway = contact.lateral * flutter
            let position = sparks[index].origin + SIMD3<Float>(v.x * distance + sway.x, height, v.z * distance + sway.y)
            let scale = contact.size * (1 - t * t)
            if contact.stretch > 0 {
                let pose = Self.dropletPose(velocity: v, life: life, phase: t, stretch: contact.stretch)
                head.transform = .init(scale: scale * pose.scale, rotation: pose.rotation, translation: position)
                return
            }
            let orientation = simd_quatf(angle: spin + t * 4, axis: [1, 0, 0])
                * simd_quatf(angle: spin + t * 3 + 12 * flutter, axis: [0, 1, 0])
            head.transform = .init(scale: scale, rotation: orientation, translation: position)
            return
        }
        let fresh = sparks[index].bucket == -1
        let bucket = fresh ? 7 : max(0, min(7, Int((1 - sparks[index].age / sparks[index].life) * 7)))
        let position = sparks[index].origin + sparks[index].velocity * age + [0, -0.35 * age * age, 0]
        let head = sparks[index].head
        let tail = sparks[index].tail
        if bucket != sparks[index].bucket {
            sparks[index].bucket = bucket
            head.model?.materials = [palette(sparks[index].tint)[bucket]]
            tail.model?.materials = [palette(sparks[index].tint)[max(0, bucket - 2)]]
            head.transform = .init(scale: SIMD3(repeating: 0.024 + Float(bucket) * 0.002),
                                   rotation: head.orientation, translation: position)
        } else {
            head.position = position
        }
        // Every emission invalidates the slot's bucket, even when a burst
        // replaces a live contact. Velocity is fixed until the next reuse.
        let delta = sparks[index].velocity * 0.08
        if fresh {
            tail.transform = .init(scale: [0.009, simd_length(delta), 0.009],
                                    rotation: simd_quatf(from: [0, 1, 0], to: simd_normalize(delta)),
                                    translation: position - delta / 2)
        } else {
            tail.position = position - delta / 2
        }
    }

    private func palette(_ tint: UInt32) -> [PhysicallyBasedMaterial] {
        if let value = cached[tint] { return value }
        let value = (0..<8).map { bucket in
            var material = PhysicallyBasedMaterial()
            let color = nativeColor(tint)
            material.baseColor = .init(tint: color)
            material.roughness = .init(floatLiteral: 0.38)
            material.emissiveColor = .init(color: color)
            material.emissiveIntensity = Float(bucket) / 7 * 2.0
            return material
        }
        cached[tint] = value; return value
    }
}
