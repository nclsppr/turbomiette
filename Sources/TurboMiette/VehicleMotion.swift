import Foundation
import RealityKit
import TurboMietteCore

/// Secondary animation only. Wheel contacts and the simulation transform stay on the car root.
@MainActor
final class VehicleMotion {
    private let sprungBody = Entity()
    private let passengers: [(entity: Entity, rest: simd_quatf, dog: Bool)]
    private let wheels: [(entity: Entity, rest: simd_quatf, front: Bool)]
    private var heading: Double?
    private var steering: Float = 0
    private var salute: Float = 0
    private var speed: Double?
    private var wheelAngle: Float = 0
    private var tilt: Float = 0
    private var bank: Float = 0
    private var compression: Float = 0
    private var wasAirborne = false

    init(car: Entity) {
        let parts = Array(car.children)
        wheels = parts.filter { $0.name.hasPrefix("wheel-") }.map { ($0, $0.orientation, $0.position.x > 0) }
        passengers = ["Lola star helmet", "Driver head", "Malia blonde with translucent glasses",
                      "Pampy golden retriever passenger"].compactMap { name in
            car.findEntity(named: name).map { ($0, $0.orientation, name.hasPrefix("Pampy")) }
        }
        sprungBody.name = "Suspension"
        car.addChild(sprungBody)
        for part in parts where !part.name.hasPrefix("wheel-") {
            sprungBody.addChild(part)
        }
    }

    func reset() {
        speed = nil
        heading = nil
        steering = 0
        salute = 0
        wheelAngle = 0
        tilt = 0
        bank = 0
        compression = 0
        wasAirborne = false
        sprungBody.transform = .identity
        for wheel in wheels { wheel.entity.orientation = wheel.rest }
        for passenger in passengers { passenger.entity.orientation = passenger.rest }
    }

    func update(racer: RacerState, dt: Double, reduceMotion: Bool) {
        // A comfort change also redraws the frozen scene while paused.
        guard dt > 0 || reduceMotion else { return }
        let elapsed = max(0, min(dt, 0.1))
        let previousSpeed = speed ?? racer.speed
        // Recovery assigns a new speed. Start a fresh acceleration sample
        // on re-entry instead of pitching the body and crew as if braking.
        speed = racer.isFalling ? nil : racer.speed
        let radius: Double = racer.driver.portraitIndex == 3 ? 0.078 : 0.074
        let travel = elapsed * racer.speed * 0.01
        wheelAngle = (wheelAngle + Float(travel / radius)).truncatingRemainder(dividingBy: 2 * .pi)
        let airborne = racer.jumpHeight > 0.02
        let neutral = reduceMotion || racer.isFalling
        let delta = racer.heading - (heading ?? racer.heading)
        heading = neutral ? nil : racer.heading
        if neutral {
            tilt = 0
            bank = 0
            compression = 0
            steering = 0
        } else {
            // Use the short arc across the ±π seam. The axle follows actual
            // yaw, so remote, stick, keyboard and AI animate identically.
            let turn = atan2(sin(delta), cos(delta)) / elapsed
            let steer = airborne ? 0 : Float(max(-0.31, min(0.31, turn * 0.094)))
            steering += (steer - steering) * (1 - exp(-Float(elapsed) * 15))
            // Drift is unsigned. Match the Web suspension's signed lateral
            // load (yaw rate × speed in cm/s), only while the tires touch.
            let lean = Float(max(-0.095, min(0.095, -turn * racer.speed * 0.00014)))
            bank = airborne ? 0 : bank + (lean - bank) * (1 - exp(-Float(elapsed) * 10))
            if wasAirborne && !airborne { compression = -0.022 }
            compression *= exp(-Float(elapsed) * 11)
            let acceleration = (racer.speed - previousSpeed) / elapsed
            let target = Float(max(-0.10, min(0.08, acceleration * 0.00022))) + Float(racer.jumpHeight) * 0.07
            tilt += (target - tilt) * (1 - exp(-Float(elapsed) * 12))
        }
        let roll = simd_quatf(angle: -wheelAngle, axis: [0, 0, 1])
        let front = simd_quatf(angle: steering, axis: [0, 1, 0]) * roll
        for wheel in wheels {
            wheel.entity.orientation = (wheel.front ? front : roll) * wheel.rest
        }
        wasAirborne = airborne && !neutral
        sprungBody.position.y = compression
        // Body roll is secondary motion. The wheels stay on the road plane.
        sprungBody.orientation = simd_quatf(angle: bank, axis: [1, 0, 0]) * simd_quatf(angle: tilt, axis: [0, 0, 1])
        if racer.isFinished { salute = reduceMotion ? 1 : min(1, salute + Float(elapsed)) }
        // One damped double nod on crossing the line. A passenger looks out
        // of the turn while the driver looks ahead to the apex.
        let nod: Float = neutral ? 0 : 0.16 * sin(salute * 4 * .pi) * (1 - salute)
        for passenger in passengers {
            let look = steering * (passenger.dog ? -0.43 : 0.72)
            let reaction = -tilt * 0.70 + compression * 4.1 + nod * (passenger.dog ? 1.4 : 1)
            let yaw = simd_quatf(angle: look, axis: [0, 1, 0])
            let pitch = simd_quatf(angle: reaction, axis: [0, 0, 1])
            passenger.entity.orientation = yaw * pitch * passenger.rest
        }
    }
}
