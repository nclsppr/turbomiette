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
    private struct Spark {
        let head: ModelEntity
        let tail: ModelEntity
        var origin: SIMD3<Float> = .zero
        var velocity: SIMD3<Float> = .zero
        var age: Double = 0
        var life: Double = 0
        var debris = false
        var tint: UInt32 = 0
        var bucket = -1
    }
    private var sparks: [Spark] = []
    private var jets: [String: [ModelEntity]] = [:]
    private var cached: [UInt32: [PhysicallyBasedMaterial]] = [:]
    private var elapsed: Double = 0
    private var emission: Double = 0
    private var cursor = 0
    private var available = RacingVFX.capacity
    private var jetsShowing = false
    private var rightTrack = false
    private(set) var activeParticleCount = 0

    init(parent: Entity, racerIDs: [String]) {
        root.name = "Pooled candy racing sparks and turbo jets"
        parent.addChild(root)
        for tint: UInt32 in [0x36E8FF, 0xFF3BA6, 0xFFE339, 0xFFF6D7, 0xFFCE82, 0xC28657, 0xD5F6FF] { _ = palette(tint) }
        for _ in 0..<Self.capacity {
            let head = ModelEntity(mesh: Self.sphere, materials: [palette(0xFFE339)[7]])
            let tail = ModelEntity(mesh: Self.streak, materials: [palette(0xFFE339)[4]])
            head.isEnabled = false; tail.isEnabled = false
            root.addChild(head); root.addChild(tail)
            sparks.append(Spark(head: head, tail: tail))
        }
        for id in racerIDs {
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
            if activeParticleCount > 0 || jetsShowing { reset() }
            return
        }
        guard !engine.paused, dt.isFinite, dt > 0 else { return }
        let step = min(dt, 0.1)
        elapsed += step; emission += step
        let limit = budget(conserveEffects)
        let emitNow = emission >= (conserveEffects ? 0.16 : 0.065)
        if emitNow { emission = 0; rightTrack.toggle() }
        jetsShowing = false
        for racer in engine.racers {
            guard let car = cars[racer.id], let exhaust = jets[racer.id] else { continue }
            let active = !racer.isFinished && !racer.isFalling && !racer.isEliminated
            let boost = racer.isBoosting && active
            if boost { jetsShowing = true }
            for (index, jet) in exhaust.enumerated() {
                let visible = boost && (!conserveEffects || index.isMultiple(of: 2))
                if jet.isEnabled != visible { jet.isEnabled = visible }
                guard visible else { continue }
                let side: Float = index < 2 ? -1 : 1
                let inner = !index.isMultiple(of: 2)
                jet.position = car.position + car.orientation.act([-0.32 - (inner ? 0.035 : 0), 0.095, side * 0.105])
                jet.orientation = car.orientation
                let pulse = Float(0.88 + sin(elapsed * 29 + Double(index)) * 0.12)
                jet.scale = [pulse * (inner ? 0.20 : 0.28), inner ? 0.027 : 0.056, inner ? 0.027 : 0.056]
            }
            guard emitNow, engine.phase == .racing, active else { continue }
            if boost || racer.drift > 0.42 {
                let position = car.position + car.orientation.act([-0.25, 0.05, 0])
                emit(at: position, velocity: car.orientation.act([-0.7, 0.22, 0]),
                     tint: boost ? 0x36E8FF : 0xFF3BA6, count: boost ? 2 : 1, limit: limit)
            } else if racer.isHuman, !conserveEffects, racer.jumpHeight <= 0, racer.speed > 120 {
                // Short, non-luminous flecks from alternating contact patches
                // share the existing pool and drop out under thermal pressure.
                let tint: UInt32
                switch racer.surface {
                case .sand, .toast: tint = 0xFFCE82
                case .earth: tint = 0xC28657
                case .snow: tint = 0xD5F6FF
                default: continue
                }
                let side: Float = rightTrack ? 1 : -1
                let wheel = car.position + car.orientation.act([-0.181, 0.026, side * 0.147])
                let spray = car.orientation.act([-0.58, 0.72, side * 0.21])
                emit(at: wheel, velocity: spray, tint: tint, count: 2, limit: limit, debris: true)
            }
        }
        guard activeParticleCount > 0 else { return }
        activeParticleCount = 0
        for index in 0..<limit {
            guard sparks[index].life > 0 else { continue }
            sparks[index].age += step
            if sparks[index].age >= sparks[index].life {
                sparks[index].life = 0
                sparks[index].head.isEnabled = false; sparks[index].tail.isEnabled = false
                continue
            }
            activeParticleCount += 1
            let bucket = max(0, min(7, Int((1 - sparks[index].age / sparks[index].life) * 7)))
            placeSpark(index, bucket: bucket)
        }
    }

    func burst(at position: SIMD3<Float>, tint: UInt32, count: Int, conserveEffects: Bool) {
        let limit = budget(conserveEffects)
        emit(at: position, velocity: [0, 0.8, 0], tint: tint, count: count, limit: limit)
    }

    /// Pack emission and expiry into the same active range. Upon entering
    /// thermal economy mode, a burst must not revive the first 20 slots while
    /// sparks from the old range are still visible.
    private func budget(_ conserve: Bool) -> Int {
        let limit = conserve ? 20 : Self.capacity
        if limit < available {
            for index in limit..<available where sparks[index].life > 0 {
                sparks[index].life = 0
                sparks[index].head.isEnabled = false
                sparks[index].tail.isEnabled = false
                activeParticleCount -= 1
            }
            cursor %= limit
        }
        available = limit
        return limit
    }

    func reset() {
        for index in sparks.indices {
            sparks[index].life = 0
            sparks[index].head.isEnabled = false; sparks[index].tail.isEnabled = false
        }
        for exhaust in jets.values { for jet in exhaust { jet.isEnabled = false } }
        activeParticleCount = 0; emission = 0; jetsShowing = false; rightTrack = false
    }

    private func emit(at position: SIMD3<Float>, velocity: SIMD3<Float>, tint: UInt32, count: Int, limit: Int, debris: Bool = false) {
        for n in 0..<min(count, limit) {
            let index = cursor
            cursor = (cursor + 1) % limit
            let angle = Float(cursor) * 2.399963
            let wasActive = sparks[index].life > 0
            sparks[index].origin = position
            let spread: Float = debris ? 0.25 : 0.65
            sparks[index].debris = debris
            sparks[index].velocity = velocity + [cos(angle) * spread, Float(n % 3) * 0.12, sin(angle) * spread]
            sparks[index].age = 0
            sparks[index].life = debris ? 0.34 + Double(n) * 0.04 : 0.5 + Double(n % 3) * 0.08
            sparks[index].tint = tint; sparks[index].bucket = -1
            // Events are drained after the frame's world update. Install the
            // complete small transform before enabling a newly pooled mesh,
            // including when the next sync has dt=0 or the race is paused.
            placeSpark(index, bucket: 7)
            sparks[index].head.isEnabled = true; sparks[index].tail.isEnabled = !debris
            if !wasActive { activeParticleCount += 1 }
        }
    }

    private func placeSpark(_ index: Int, bucket: Int) {
        let age = Float(sparks[index].age)
        if sparks[index].debris {
            if sparks[index].bucket == -1 {
                sparks[index].head.model?.materials = [palette(sparks[index].tint)[0]]
                sparks[index].bucket = 0
            }
            sparks[index].head.position = sparks[index].origin + sparks[index].velocity * age + [0, -2.25 * age * age, 0]
            let size = 0.012 + Float(bucket) * 0.004
            sparks[index].head.scale = [size, size * 0.70, size * 0.82]
            return
        }
        let position = sparks[index].origin + sparks[index].velocity * age + [0, -0.35 * age * age, 0]
        if bucket != sparks[index].bucket {
            sparks[index].bucket = bucket
            sparks[index].head.model?.materials = [palette(sparks[index].tint)[bucket]]
            sparks[index].tail.model?.materials = [palette(sparks[index].tint)[max(0, bucket - 2)]]
        }
        sparks[index].head.position = position
        sparks[index].head.scale = SIMD3(repeating: 0.024 + Float(bucket) * 0.002)
        let delta = sparks[index].velocity * 0.08
        sparks[index].tail.position = position - delta / 2
        sparks[index].tail.orientation = simd_quatf(from: [0, 1, 0], to: simd_normalize(delta))
        sparks[index].tail.scale = [0.009, simd_length(delta), 0.009]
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
