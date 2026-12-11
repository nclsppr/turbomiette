import Foundation
import RealityKit
import TurboMietteCore

/// Secondary animation only. Wheel contacts and the simulation transform stay on the car root.
@MainActor
final class VehicleMotion {
    private let sprungBody = Entity()
    private let passengers: [(entity: Entity, rest: simd_quatf)]
    private let wheels: [(entity: Entity, rest: simd_quatf)]
    private var speed: Double?
    private var wheelAngle: Float = 0
    private var tilt: Float = 0
    private var compression: Float = 0
    private var wasAirborne = false

    init(car: Entity) {
        let parts = Array(car.children)
        wheels = parts.filter { $0.name.hasPrefix("wheel-") }.map { ($0, $0.orientation) }
        passengers = ["Lola star helmet", "Driver head", "Malia blonde with translucent glasses",
                      "Pampy golden retriever passenger"].compactMap { name in
            car.findEntity(named: name).map { ($0, $0.orientation) }
        }
        sprungBody.name = "Suspension"
        car.addChild(sprungBody)
        for part in parts where !part.name.hasPrefix("wheel-") {
            sprungBody.addChild(part)
        }
    }

    func reset() {
        speed = nil
        wheelAngle = 0
        tilt = 0
        compression = 0
        wasAirborne = false
        sprungBody.transform = .identity
        for wheel in wheels { wheel.entity.orientation = wheel.rest }
        for passenger in passengers { passenger.entity.orientation = passenger.rest }
    }

    func update(racer: RacerState, dt: Double, reduceMotion: Bool) {
        guard dt > 0 else { return }
        let elapsed = min(dt, 0.1)
        let acceleration = (racer.speed - (speed ?? racer.speed)) / elapsed
        speed = racer.speed
        wheelAngle = (wheelAngle + Float(elapsed * racer.speed * 0.14)).truncatingRemainder(dividingBy: 2 * .pi)
        for wheel in wheels {
            wheel.entity.orientation = simd_quatf(angle: -wheelAngle, axis: [0, 0, 1]) * wheel.rest
        }
        let airborne = racer.jumpHeight > 0.02
        if reduceMotion || racer.isFalling {
            tilt = 0
            compression = 0
        } else {
            if wasAirborne && !airborne { compression = -0.022 }
            compression *= exp(-Float(elapsed) * 11)
            let target = Float(max(-0.10, min(0.08, acceleration * 0.00022))) + Float(racer.jumpHeight) * 0.07
            tilt += (target - tilt) * (1 - exp(-Float(elapsed) * 12))
        }
        wasAirborne = airborne
        sprungBody.position.y = compression
        sprungBody.orientation = simd_quatf(angle: tilt, axis: [0, 0, 1])
        let reaction = simd_quatf(angle: -tilt * 0.70, axis: [0, 0, 1])
        for passenger in passengers { passenger.entity.orientation = reaction * passenger.rest }
    }
}
