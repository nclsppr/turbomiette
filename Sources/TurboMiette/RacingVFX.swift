import CoreGraphics
import Foundation
import Metal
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
        var life: Double
        let rise, spread, flutter: Float
        let stretch: Float
        var size: SIMD3<Float>
        var lateral = SIMD2<Float>.zero
        var launchYaw = simd_quatf(real: 1, imag: .zero)
        var climb: Float = 0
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
        var playerTrail = false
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
    private var frozenPlayerJets: UInt8?
    private var rightTrack = false
    private(set) var activeParticleCount = 0

    private var prints: TirePrints?

    init(parent: Entity, racerIDs: [String], track: BreakfastTrack? = nil, players: Int = 1) {
        if let track, (1...2).contains(players), racerIDs.count >= players {
            prints = TirePrints(track: track, racers: racerIDs.prefix(players), parent: parent)
        }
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
                reduceMotion: Bool, conserveEffects: Bool, cockpit: Bool = false) {
        let moving = !engine.paused && dt.isFinite && dt > 0
        // During the coast, step existing marks without sampling new tire positions.
        let allowPrints = !reduceMotion && !conserveEffects && (engine.phase == .racing || engine.phase == .finishing)
        let trail = allowPrints && !cockpit ? prints : nil
        if !allowPrints || (moving && cockpit) { prints?.reset() }
        if reduceMotion {
            if activeParticleCount > 0 || jetsShowing || !axles.isEmpty { reset() }
            return
        }
        // A paused camera cut is reversible. Once time advances in the
        // cockpit, retire the old trail in the normal pool sweep below.
        if !moving && cockpit {
            if frozenPlayerJets == nil { maskFrozenTrail(engine: engine, hide: true) }
            return
        }
        if frozenPlayerJets != nil {
            if !cockpit { maskFrozenTrail(engine: engine, hide: false) }
            frozenPlayerJets = nil
        }
        guard moving else { return }
        let step = min(dt, 0.1)
        elapsed += step
        let limit = budget(conserveEffects, advancingBy: dt, cockpit: cockpit)
        let emitNow = emission.advance(dt: dt, conserveEffects: conserveEffects)
        if emitNow { rightTrack.toggle() }
        // No exhaust needs switching off if the previous frame was dark.
        // In particular, avoid polling four RealityKit entities per idle car.
        let hadJets = jetsShowing
        jetsShowing = false
        for racer in engine.racers {
            guard let car = cars[racer.id], let exhaust = jets[racer.id] else { continue }
            // RaceWorld hides only the driver's car. Its rear axle must
            // forget jumps and acceleration while out of view.
            let active = !(cockpit && racer.isPlayer) && !racer.isFinished && !racer.isFalling && !racer.isEliminated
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
                    tireContact(racer, car: car, track: engine.track, dt: dt, rolling: emitNow, limit: limit, trail: trail)
                } else {
                    trail?.step(racer, dt: dt)
                    axles[racer.id] = Axle()
                }
            }
            guard emitNow, engine.phase == .racing, active else { continue }
            if boost || racer.drift > 0.42 {
                let position = car.position + car.orientation.act([-0.25, 0.05, 0])
                emit(at: position, velocity: car.orientation.act([-0.7, 0.22, 0]),
                     tint: boost ? 0x36E8FF : 0xFF3BA6, count: boost ? 2 : 1, limit: limit,
                     playerTrail: racer.isPlayer)
            }
        }
        trail?.draw()
        guard activeParticleCount > 0 else { return }
        activeParticleCount = 0
        for index in 0..<limit {
            guard sparks[index].life > 0 else { continue }
            sparks[index].age = sparks[index].ageAfter(dt)
            if (cockpit && sparks[index].playerTrail) || sparks[index].age >= sparks[index].life {
                sparks[index].life = 0
                sparks[index].head.isEnabled = false; sparks[index].tail.isEnabled = false
                continue
            }
            activeParticleCount += 1
            placeSpark(index)
        }
    }

    // Keep the exact exhaust subset (two or four jets) and the live
    // simulation slots frozen. Event bursts and rivals remain visible.
    private func maskFrozenTrail(engine: RaceEngine, hide: Bool) {
        prints?.setFrozenHidden(hide)
        var mask: UInt8 = 0
        if let id = engine.player?.id, let exhaust = jets[id] {
            for (i, jet) in exhaust.enumerated() {
                let bit: UInt8 = 1 << i
                if hide && jet.isEnabled {
                    mask |= bit
                    jet.isEnabled = false
                } else if !hide && (frozenPlayerJets ?? 0) & bit != 0 {
                    jet.isEnabled = true
                }
            }
        }
        if hide { frozenPlayerJets = mask }
        for spark in sparks where spark.life > 0 && spark.playerTrail {
            spark.head.isEnabled = !hide
            spark.tail.isEnabled = !hide && spark.contact == nil
        }
    }

    func burst(at position: SIMD3<Float>, tint: UInt32, count: Int, conserveEffects: Bool) {
        let limit = budget(conserveEffects)
        emit(at: position, velocity: [0, 0.8, 0], tint: tint, count: count, limit: limit)
    }

    /// Reshape only on a thermal transition. Both a burst between frames
    /// and the next simulation tick must retain the newest visible trail.
    private func budget(_ conserve: Bool, advancingBy dt: Double = 0, cockpit: Bool = false) -> Int {
        let limit = conserve ? 20 : Self.capacity
        guard limit != available else { return limit }
        let kept = RacingParticlePool.packNewest(&sparks, limit: available, cursor: cursor, budget: limit) {
            !(cockpit && $0.playerTrail) && $0.ageAfter(dt) < $0.life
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
        prints?.reset()
        for index in sparks.indices {
            sparks[index].life = 0
            sparks[index].head.isEnabled = false; sparks[index].tail.isEnabled = false
        }
        for exhaust in jets.values { for jet in exhaust { jet.isEnabled = false } }
        axles.removeAll(keepingCapacity: true)
        frozenPlayerJets = nil
        activeParticleCount = 0; emission = RacingEmissionClock(); jetsShowing = false; rightTrack = false
    }

    private static let launchHeight: Float = 0.026

    private static func hasWoodDeck(_ track: BreakfastTrack) -> Bool {
        track.id == "unicorn-bedroom" || track.id == "sandbox-square" || track.id == "forest-picnic"
    }

    private static func woodDeck(_ p: SIMD3<Float>, track: BreakfastTrack) -> Float {
        let units = HouseholdScale.coreUnitsPerWorldUnit
        let point = TMVector(x: Double(p.x), y: -Double(p.z)) * units
        // Outdoor specials inherit the same plank and root as the circuits.
        if track.id != "unicorn-bedroom" {
            return Float(track.elevation(at: point) / units)
        }
        let descent = UnicornBedroomLayout.downhill, ascent = UnicornBedroomLayout.uphill
        let deck: Float
        if descent.contains(point) { deck = Float(descent.elevation(at: point) / units) }
        else if ascent.contains(point) { deck = Float(ascent.elevation(at: point) / units) }
        else { return 0 }
        // Keep a chip below the side fascia under the ramp (BedroomArt).
        return deck - p.y > 0.20 ? 0 : deck
    }

    /// Fit the baseline once at emission using the full damped travel.
    /// A descending surface must never pull the particle down.
    static func tireClimb(on kind: SurfaceKind, from wheel: SIMD3<Float>, velocity: SIMD3<Float>,
                          life: Double, track: BreakfastTrack) -> Float {
        guard kind == .jam || (kind == .wood && hasWoodDeck(track)) else { return 0 }
        let travel = Float(life) * 0.68
        let point = wheel + SIMD3(velocity.x, 0, velocity.z) * travel
        let end = kind == .jam ? LiquidSurfaces.jamHeight(at: point, track: track) : woodDeck(point, track: track)
        return max(0, (end + launchHeight - wheel.y) / travel)
    }

    /// The centre of the chassis and a rear tire can be on different decks.
    /// Sand and earth stay on the ground beside the plank or the root.
    static func tireHeight(_ wheel: SIMD3<Float>, on kind: SurfaceKind, track: BreakfastTrack) -> Float {
        if kind == .sand { return track.id == "sandbox-square" ? launchHeight : max(launchHeight, wheel.y) }
        if kind == .earth && track.id == "forest-picnic" { return launchHeight }
        if track.id == "breakfast" {
            if kind == .table { return launchHeight }
            if kind == .jam { return max(wheel.y, LiquidSurfaces.jamHeight(at: wheel, track: track) + launchHeight) }
            if kind == .toast {
                return Float(HouseholdScale.world(meters: KitchenLayout.toastContactHeight)) + launchHeight
            }
        }
        if kind == .ruler {
            let deck = Float(HouseholdScale.world(meters: KitchenLayout.rulerContactHeight))
            return max(deck + launchHeight, wheel.y)
        }
        let bedroom = track.id == "unicorn-bedroom"
        guard bedroom || (kind == .wood && hasWoodDeck(track)) else { return wheel.y }
        let rug = bedroom ? StudioLighting.rugContactLift(x: wheel.x, north: -wheel.z) : 0
        let deck = kind == .wood ? woodDeck(wheel, track: track) : 0
        // The chassis levels out before the rear tires on ramps, the plank and the root.
        if deck > 0 { return deck + launchHeight }
        if bedroom && kind == .cloth {
            let units = HouseholdScale.coreUnitsPerWorldUnit
            let point = TMVector(x: Double(wheel.x), y: -Double(wheel.z)) * units
            let bed = UnicornBedroomLayout.bed
            if bed.contains(point) { return Float(bed.startHeight / units) + launchHeight }
        }
        return max(max(rug, deck) + launchHeight, wheel.y)
    }

    private func tireContact(_ racer: RacerState, car: Entity, track: BreakfastTrack, dt: Double,
                             rolling: Bool, limit: Int, trail: TirePrints?) {
        let previous = axles[racer.id] ?? Axle()
        let airborne = racer.jumpHeight >= 0.02
        let landing = previous.airborne && !airborne
        axles[racer.id] = Axle(airborne: airborne, speed: racer.speed)
        if airborne {
            trail?.step(racer, dt: dt)
            return
        }
        let emitGrains = landing || (rolling && racer.speed >= 80 &&
            (racer.speed >= 160 || racer.drift >= 0.09 || racer.isBoosting))
        guard emitGrains || trail != nil else { return }
        let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
        let rear = track.rearTireSurfaces(at: racer.position, forward: forward)
        trail?.step(racer, dt: dt, forward: forward, rear: rear)
        guard emitGrains else { return }
        let acceleration = min(1, abs(racer.speed - (previous.speed ?? racer.speed)) / (dt * 500))
        let force = landing ? 1 : Float(min(1, racer.drift + 0.35 * acceleration))
        let count = landing ? 4 : (force > 0.55 ? 2 : 1)
        let yaw = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0])
        for n in 0..<count {
            let side: Float = rightTrack == n.isMultiple(of: 2) ? 1 : -1
            // Local +Z is the driver's right. Keep each grain's launch
            // material when the other tire has already crossed a seam.
            guard let kind = side > 0 ? rear.right : rear.left else { continue }
            // Share crumb colours without losing the tire's contact plane.
            let palette: SurfaceKind = kind == .table && track.id == "breakfast" ? .toast : kind
            guard var contact = Self.contacts[palette] else { continue }
            let spin = Float(cursor + 1) * 2.399963
            let variance = sin(spin)
            // Cache the launch size once per particle, including tire force
            // for liquid drops. The palette entry itself never changes.
            contact.size *= 0.9 + 0.16 * force + 0.18 * variance
            if contact.stretch == 0 {
                // A solid chip keeps its launch heading even as the car turns.
                contact.launchYaw = simd_quatf(angle: Float(racer.heading) + spin, axis: [0, 1, 0])
            }
            contact.skips = kind == .sand
            if contact.flutter > 0 {
                // Local +Z in world XZ. The car may turn while the leaf flies.
                contact.lateral = SIMD2(Float(forward.y), Float(forward.x))
            }
            var wheel = car.position + car.orientation.act([-0.18, Self.launchHeight, side * 0.146])
            wheel.y = Self.tireHeight(wheel, on: kind, track: track)
            let spread = contact.spread * (1 + force * 0.65 + 0.16 * variance)
            let back = 0.21 + min(1, Float(racer.speed / 430)) * 0.29 + 0.065 * cos(spin)
            let rise = contact.rise * (0.76 + force * 0.52 + 0.21 * variance)
            let velocity = yaw.act([-back, rise, side * spread])
            contact.life *= 1 + 0.12 * Double(variance)
            contact.climb = Self.tireClimb(on: kind, from: wheel, velocity: velocity, life: contact.life, track: track)
            emit(at: wheel, velocity: velocity, tint: variance > 0 ? contact.tints.1 : contact.tints.0,
                 count: 1, limit: limit, playerTrail: racer.isPlayer, contact: contact)
        }
    }

    private func emit(at position: SIMD3<Float>, velocity: SIMD3<Float>, tint: UInt32, count: Int, limit: Int,
                      playerTrail: Bool = false, contact: Contact? = nil) {
        for n in 0..<min(count, limit) {
            let index = cursor
            cursor = (cursor + 1) % limit
            let angle = Float(cursor) * 2.399963
            let wasActive = sparks[index].life > 0
            sparks[index].origin = position
            sparks[index].contact = contact
            sparks[index].playerTrail = playerTrail
            sparks[index].age = 0
            if let contact {
                // At wraparound, use the launch angle of the last slot,
                // not the zero angle of the next free one.
                let spin = Float(index + 1) * 2.399963
                sparks[index].spin = spin
                sparks[index].velocity = velocity
                sparks[index].life = contact.life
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
                            stretch: Float, climb: Float = 0) -> (rotation: simd_quatf, scale: SIMD3<Float>) {
        let travel = 1 - 0.64 * t, vertical = 1 - 2 * t
        let tangent = SIMD3<Float>(v.x * travel, 4 * v.y * vertical / life + climb * travel, v.z * travel)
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
            var distance = age * (1 - 0.32 * t)
            var height = v.y * arc + distance * contact.climb
            if contact.skips {
                let flight = Self.sandFlight(phase: t, rise: v.y)
                distance = life * flight.travel
                height = flight.height
            }
            let sway = contact.lateral * flutter
            let position = sparks[index].origin + SIMD3<Float>(v.x * distance + sway.x, height, v.z * distance + sway.y)
            let scale = contact.size * (1 - t * t)
            if contact.stretch > 0 {
                let pose = Self.dropletPose(velocity: v, life: life, phase: t,
                                            stretch: contact.stretch, climb: contact.climb)
                head.transform = .init(scale: scale * pose.scale, rotation: pose.rotation, translation: position)
                return
            }
            // Same XYZ tumble as writeTumble in race-effects.js. Only the
            // first and last rotations change over the particle's lifetime.
            let orientation = simd_quatf(angle: spin + t * 4, axis: [1, 0, 0])
                * contact.launchYaw
                * simd_quatf(angle: t * 3 + 12 * flutter, axis: [0, 0, 1])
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

/// One distance sampler per rear tire. Positions use scene units, with
/// north positive until the final conversion to RealityKit coordinates.
struct TireTrail {
    struct Stamp {
        var center = TMVector.zero
        var forward = TMVector.zero
        var age = 0.0
    }

    private var previous = TMVector.zero
    private var heading = 0.0
    private var remaining = 0.0
    // Distance to the next stamp controls the fade only while rolling.
    // Breaking contact restarts the spacing but must not revive old marks.
    private var tailFraction = 1.0
    private var next = 0
    private var stamps: [Stamp]
    private(set) var count = 0
    let life: Double

    init(capacity: Int, life: Double) {
        self.life = life
        stamps = Array(repeating: Stamp(), count: capacity)
    }

    func stamp(_ newestFirst: Int) -> Stamp {
        stamps[(next + stamps.count - 1 - newestFirst) % stamps.count]
    }

    func opacity(_ newestFirst: Int) -> Double {
        let t = stamp(newestFirst).age / life
        // A fast driver can fill the ring before the oldest imprint expires.
        let tail = Double(stamps.count - 1 - newestFirst) + tailFraction
        return (1 - t * t) * min(1, tail / 4)
    }

    mutating func reset() {
        count = 0
        remaining = 0
        tailFraction = 1
    }

    mutating func step(to point: TMVector?, heading angle: Double, dt: Double) {
        guard dt.isFinite, dt > 0 else { return }
        for i in 0..<count {
            let index = (next + stamps.count - 1 - i) % stamps.count
            stamps[index].age += dt
            if stamps[index].age >= life {
                count = i
                break
            }
        }
        guard let point, dt <= 0.15 else {
            remaining = 0
            return
        }
        let delta = point - previous
        let distance = delta.length
        if remaining == 0 || distance > 0.9 {
            remaining = 0.20
        } else if distance > 0 {
            if remaining <= distance {
                tailFraction = 1
                // Interpolate the short turn even across the ±π seam.
                let turn = atan2(sin(angle - heading), cos(angle - heading))
                while remaining <= distance {
                    let t = remaining / distance
                    let a = heading + t * turn
                    stamps[next] = Stamp(center: previous + delta * t,
                                        forward: TMVector(x: cos(a), y: sin(a)), age: (1 - t) * dt)
                    next = (next + 1) % stamps.count
                    count = min(count + 1, stamps.count)
                    remaining += 0.20
                }
            }
            remaining -= distance
            tailFraction = min(tailFraction, remaining / 0.20)
        }
        previous = point
        heading = angle
    }
}

/// One tile per mould in use. A mixed duel splits the same 64 × 32 budget
/// per opacity level, leaving the index and vertex counts unchanged.
struct TirePrintAtlas {
    enum Pattern: String {
        case road, buggy, bricks

        init(id: String) {
            switch id {
            case "gigi", "gigi-p2": self = .buggy
            case "malia", "malia-p2": self = .bricks
            default: self = .road
            }
        }
    }

    static let width = 64 * 16, height = 32
    let patterns: [Pattern]

    init(racers: ArraySlice<String>) {
        var tiles = [Pattern]()
        for id in racers {
            let pattern = Pattern(id: id)
            if tiles.last != pattern { tiles.append(pattern) }
        }
        patterns = tiles
    }

    func bounds(wheel: Int, level: Float) -> (Float, Float) {
        let tile: Float = patterns.count == 2 && wheel >= 2 ? 16 : 0
        let count = Float(patterns.count * 16)
        return ((tile + level) / count, (tile + level + 1) / count)
    }

    func pixels(deep: UInt32, rim: UInt32) -> [UInt8] {
        var pixels = [UInt8](repeating: 0, count: Self.width * Self.height * 4)
        func clamp(_ value: Double) -> Double { min(1, max(0, value)) }
        let span = 64 / patterns.count
        for j in 0..<Self.height {
            // CGImage row zero is at the top. Positive y is the right row.
            let y = 1 - (Double(j) + 0.5) / 16, d = abs(y)
            let color = d > 0.74 ? rim : deep
            let across = clamp((d - 0.08) / 0.66)
            for i in 0..<64 {
                let x = (Double(i % span) + 0.5) * 2 / Double(span) - 1
                let edge = clamp((1 - abs(x) - 0.14 * d * d) * 9) * clamp((1 - d) * 8)
                // At ground contact the centre of the chevron trails its
                // shoulders. Sweep in fractions of a pitch, as on the Web.
                let pattern = patterns[i / span]
                let offset = pattern == .bricks ? (y > 0 ? 0.25 : -0.25)
                    : (1 - across) * (pattern == .buggy ? 0.286 : 0.152)
                let half = pattern == .bricks ? 0.19 : pattern == .buggy ? 0.21 + 0.05 * across : 0.11 + 0.02 * across
                let groove = abs((x + 2 + offset).truncatingRemainder(dividingBy: 1) - 0.5)
                let block = clamp((half - groove) * 14 + 0.5) * clamp((d - 0.06) * 10)
                let alpha = d > 0.74 ? 0.54 : 0.44 + 0.44 * block
                for k in 1..<16 {
                    let column = (i / span * 16 + k) * span + i % span
                    let index = 4 * (j * Self.width + column)
                    let a = UInt32((255 * edge * alpha * Double(k) / 15).rounded())
                    pixels[index] = UInt8((color >> 16) * a / 255)
                    pixels[index + 1] = UInt8(((color >> 8) & 255) * a / 255)
                    pixels[index + 2] = UInt8((color & 255) * a / 255)
                    pixels[index + 3] = UInt8(a)
                }
            }
        }
        return pixels
    }
}

/// All drivers share one shadowless draw. The index buffer and the 16
/// opacity levels are made only when loading a course.
@MainActor
private final class TirePrints {
    private static let capacity = 48
    private struct Vertex {
        var position = SIMD3<Float>.zero
        var uv = SIMD2<Float>.zero
    }

    private let surface: SurfaceKind
    private let atlas: TirePrintAtlas
    private var wheels: [TireTrail]
    private let mesh: LowLevelMesh
    private let entity: ModelEntity

    init?(track: BreakfastTrack, racers: ArraySlice<String>, parent: Entity) {
        let life: Double, deep: UInt32, rim: UInt32
        switch track.id {
        case "christmas-garden": (surface, life, deep, rim) = (.snow, 1.65, 0x415884, 0xF2FBFF)
        case "sandbox-square": (surface, life, deep, rim) = (.sand, 1.25, 0x85401C, 0xFFE2A1)
        case "forest-picnic": (surface, life, deep, rim) = (.earth, 1.05, 0x402318, 0xE5BD81)
        default: return nil
        }
        let atlas = TirePrintAtlas(racers: racers)
        guard let material = Self.material(id: track.id, deep: deep, rim: rim, atlas: atlas) else { return nil }
        self.atlas = atlas
        let wheelCount = racers.count * 2
        wheels = (0..<wheelCount).map { _ in TireTrail(capacity: Self.capacity / wheelCount, life: life) }
        var desc = LowLevelMesh.Descriptor()
        desc.vertexCapacity = Self.capacity * 4
        desc.vertexAttributes = [
            .init(semantic: .position, format: .float3, offset: 0),
            .init(semantic: .uv0, format: .float2, offset: MemoryLayout<Vertex>.offset(of: \.uv)!)
        ]
        desc.vertexLayouts = [.init(bufferIndex: 0, bufferStride: MemoryLayout<Vertex>.stride)]
        desc.indexCapacity = Self.capacity * 6
        desc.indexType = .uint32
        guard let buffer = try? LowLevelMesh(descriptor: desc) else { return nil }
        buffer.withUnsafeMutableBytes(bufferIndex: 0) { bytes in
            _ = bytes.initializeMemory(as: UInt8.self, repeating: 0)
        }
        buffer.withUnsafeMutableIndices { bytes in
            let indices = bytes.bindMemory(to: UInt32.self)
            for i in 0..<Self.capacity {
                let v = UInt32(i * 4), j = i * 6
                indices[j] = v
                indices[j + 1] = v + 3
                indices[j + 2] = v + 1
                indices[j + 3] = v + 1
                indices[j + 4] = v + 3
                indices[j + 5] = v + 2
            }
        }
        let bounds = BoundingBox(min: [-0.1, 0, -Float(track.size.y) * 0.01 - 0.1],
                                 max: [Float(track.size.x) * 0.01 + 0.1, 0.01, 0.1])
        buffer.parts.replaceAll([LowLevelMesh.Part(indexCount: desc.indexCapacity, topology: .triangle, bounds: bounds)])
        guard let resource = try? MeshResource(from: buffer) else { return nil }
        mesh = buffer
        entity = ModelEntity(mesh: resource, materials: [material])
        entity.name = "Outdoor tire prints"
        entity.isEnabled = false
        StudioLighting.disableShadows(in: entity)
        parent.addChild(entity)
    }

    func reset() {
        if entity.isEnabled { entity.isEnabled = false }
        for i in wheels.indices { wheels[i].reset() }
    }

    // Keep both the sampled distances and the existing vertex buffer.
    // A thermal reset while hidden may have emptied all wheels.
    func setFrozenHidden(_ hidden: Bool) {
        entity.isEnabled = !hidden && wheels.contains { $0.count > 0 }
    }

    func step(_ racer: RacerState, dt: Double, forward: TMVector = .zero,
              rear: (left: SurfaceKind?, right: SurfaceKind?) = (nil, nil)) {
        guard let player = racer.playerIndex, wheels.indices.contains(2 * player + 1) else { return }
        let axle = racer.position * 0.01 - forward * 0.155
        let left = TMVector(x: -forward.y, y: forward.x) * 0.148
        wheels[2 * player].step(to: rear.left == surface ? axle + left : nil, heading: racer.heading, dt: dt)
        wheels[2 * player + 1].step(to: rear.right == surface ? axle - left : nil, heading: racer.heading, dt: dt)
    }

    func draw() {
        let visible = wheels.contains { $0.count > 0 }
        if entity.isEnabled != visible { entity.isEnabled = visible }
        guard visible else { return }
        mesh.replaceUnsafeMutableBytes(bufferIndex: 0) { bytes in
            let vertices = bytes.bindMemory(to: Vertex.self)
            var offset = 0
            for (index, wheel) in wheels.enumerated() {
                for i in 0..<wheel.count {
                    let stamp = wheel.stamp(i)
                    let level = Float((wheel.opacity(i) * 15).rounded())
                    let (u, v) = atlas.bounds(wheel: index, level: level)
                    let center = SIMD3<Float>(Float(stamp.center.x), 0.004, -Float(stamp.center.y))
                    let direction = SIMD3<Float>(Float(stamp.forward.x), 0, -Float(stamp.forward.y))
                    let f = direction * 0.085
                    let r = SIMD3<Float>(-direction.z, 0, direction.x) * 0.045
                    vertices[offset] = Vertex(position: center - f - r, uv: [u, 0])
                    vertices[offset + 1] = Vertex(position: center + f - r, uv: [v, 0])
                    vertices[offset + 2] = Vertex(position: center + f + r, uv: [v, 1])
                    vertices[offset + 3] = Vertex(position: center - f + r, uv: [u, 1])
                    offset += 4
                }
            }
            // Collapse unused slots without replacing the mesh's part table.
            for i in offset..<vertices.count { vertices[i] = Vertex() }
        }
    }

    private static func material(id: String, deep: UInt32, rim: UInt32, atlas: TirePrintAtlas) -> UnlitMaterial? {
        let width = TirePrintAtlas.width, height = TirePrintAtlas.height
        let pixels = atlas.pixels(deep: deep, rim: rim)
        let name = "Tire prints " + id + " " + atlas.patterns.map(\.rawValue).joined(separator: "-")
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let provider = CGDataProvider(data: Data(pixels) as CFData),
              let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32,
                  bytesPerRow: width * 4, space: space,
                  bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                  provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent),
              let texture = try? artTexture(image: image, withName: name, options: .init(semantic: .color))
        else { return nil }
        var material = UnlitMaterial()
        material.color = .init(tint: .white, texture: .init(texture))
        material.blending = .transparent(opacity: .init(floatLiteral: 1))
        return material
    }
}
