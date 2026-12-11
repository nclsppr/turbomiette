import XCTest
@testable import TurboMietteCore

final class ManualSteeringTests: XCTestCase {
    private func track(surface: HazardKind? = nil) -> BreakfastTrack {
        BreakfastTrack(id: "manual-steering", name: "Essai de braquage", subtitle: "",
            size: TMVector(x: 20_000, y: 20_000),
            route: [TMVector(x: 10_000, y: 10_000), TMVector(x: 14_000, y: 10_000),
                    TMVector(x: 14_000, y: 14_000), TMVector(x: 10_000, y: 14_000)],
            roadWidth: 1_000, obstacles: [],
            hazards: surface.map { [TrackHazard(id: "surface", kind: $0,
                center: TMVector(x: 10_000, y: 10_000), size: TMVector(x: 20_000, y: 20_000))] } ?? [], gaps: [])
    }

    private func drive(_ engine: RaceEngine, seconds: Double, steering: Double = 0) {
        for _ in 0..<Int((seconds * 120).rounded()) {
            engine.update(dt: 1.0 / 120, input: RaceInput(steering: steering), secondInput: RaceInput(throttle: 0))
        }
    }

    private func ready(driver: Driver, surface: HazardKind? = nil) -> RaceEngine {
        // Fixed grids keep the measurement free of rival contacts, which would
        // otherwise measure a collision response instead of manual steering.
        let seeds: [String: UInt64] = ["rita": 1, "bob": 2, "papi": 13, "gigi": 2,
                                       "prune": 1, "baron": 3, "lola": 3, "malia": 4]
        let engine = RaceEngine(player: driver, secondPlayer: driver, difficulty: .spicy,
                               seed: seeds[driver.id]!, track: track(surface: surface))
        engine.viewportSize = TMVector(x: 40_000, y: 40_000)
        drive(engine, seconds: 5) // Countdown, then accelerate through the real simulation.
        _ = engine.drainEvents()
        return engine
    }

    func testShortPressVisiblyChangesThePathOnDryGround() throws {
        for driver in Driver.roster {
            for sign in [-1.0, 1.0] {
                let engine = ready(driver: driver)
                let before = try XCTUnwrap(engine.player)
                drive(engine, seconds: 0.15, steering: sign)
                let after = try XCTUnwrap(engine.player)
                let delta = after.position - before.position
                let pathTurn = angleDifference(atan2(delta.y, delta.x), before.heading) * sign
                XCTAssertGreaterThan(pathTurn, 6 * .pi / 180,
                    "A short directional press must change the path, not only the body angle: \(driver.id)")
                XCTAssertFalse(engine.drainEvents().contains { $0.racerID == after.id && $0.kind == .collision })
                XCTAssertEqual(engine.recoveryCount(for: after.id), 0)
            }
        }
    }

    func testHeldDirectionProducesADecisiveTurnWithoutAnInstantSpin() throws {
        for driver in Driver.roster {
            for sign in [-1.0, 1.0] {
                let engine = ready(driver: driver)
                let before = try XCTUnwrap(engine.player)
                drive(engine, seconds: 0.4, steering: sign)
                let after = try XCTUnwrap(engine.player)
                let headingTurn = angleDifference(after.heading, before.heading) * sign
                let velocityTurn = angleDifference(atan2(after.velocity.y, after.velocity.x), before.heading) * sign
                XCTAssertGreaterThan(velocityTurn, 55 * .pi / 180, driver.id)
                XCTAssertLessThan(headingTurn, 115 * .pi / 180, driver.id)
                let releasedHeading = after.heading
                drive(engine, seconds: 0.25)
                XCTAssertEqual(engine.player!.heading, releasedHeading, accuracy: 0.00001,
                    "Releasing the direction must stop steering immediately.")
            }
        }
    }

    func testCoffeeAndOilKeepTheirSlipComparedWithDryGround() throws {
        let driver = try XCTUnwrap(Driver.roster.first { $0.id == "lola" })
        let dry = ready(driver: driver)
        drive(dry, seconds: 0.4, steering: 1)
        let dryCar = try XCTUnwrap(dry.player)
        let dryLag = abs(angleDifference(dryCar.heading, atan2(dryCar.velocity.y, dryCar.velocity.x)))
        for surface in [HazardKind.coffee, .oil] {
            let wet = ready(driver: driver, surface: surface)
            drive(wet, seconds: 0.4, steering: 1)
            let wetCar = try XCTUnwrap(wet.player)
            let wetLag = abs(angleDifference(wetCar.heading, atan2(wetCar.velocity.y, wetCar.velocity.x)))
            XCTAssertGreaterThan(wetLag, dryLag + 15 * .pi / 180)
        }
    }
}
