import XCTest
@testable import TurboMietteCore

final class CarContactTests: XCTestCase {
    private func car(_ id: String, _ position: TMVector = .zero, heading: Double = 0) -> RacerState {
        RacerState(id: id, driver: Driver.roster.first { $0.id == id }!, playerIndex: nil,
                   position: position, heading: heading)
    }

    func testPapisRearBumperRemainsOutsideLolasNoseAtEveryHeading() throws {
        for heading in [0.0, 0.4, .pi / 2, .pi, -1.7] {
            let forward = TMVector(x: cos(heading), y: sin(heading))
            let side = TMVector(x: -forward.y, y: forward.x)
            let lola = car("lola", heading: heading)
            var papi = car("papi", forward * 38, heading: heading)
            let contact = try XCTUnwrap(CarContact.between(lola, papi, on: .standard))
            XCTAssertEqual(contact.depth, 21.4, accuracy: 1e-6)
            XCTAssertEqual(contact.normal.dot(forward), 1, accuracy: 1e-6)
            papi.position += contact.normal * contact.depth
            XCTAssertNil(CarContact.between(lola, papi, on: .standard))
            papi.position = side * 36.1
            XCTAssertNil(CarContact.between(lola, papi, on: .standard))
            papi.heading += .pi / 2
            XCTAssertNotNil(CarContact.between(lola, papi, on: .standard))
        }
    }

    func testBumpersShareAPlaneOnRampsAndInFlightButPassOnSeparateLevels() {
        let ramp = UnicornBedroomLayout.downhill
        var lola = car("lola", ramp.center)
        var papi = car("papi", ramp.center + TMVector(x: 38, y: 0))
        XCTAssertNotNil(CarContact.between(lola, papi, on: .unicornBedroom))
        lola.jumpHeight = 1
        XCTAssertNil(CarContact.between(lola, papi, on: .unicornBedroom))
        papi.jumpHeight = 1
        XCTAssertNotNil(CarContact.between(lola, papi, on: .unicornBedroom))
        let edge = UnicornBedroomLayout.bed.center + TMVector(x: UnicornBedroomLayout.bed.size.x / 2, y: 0)
        lola = car("lola", edge - TMVector(x: 5, y: 0))
        papi = car("papi", edge + TMVector(x: 5, y: 0))
        XCTAssertNil(CarContact.between(lola, papi, on: .unicornBedroom))
    }

    func testSeedThreeCupGridRacingAndCoastingStaySeparatedOnEveryLap() {
        let engine = RaceEngine(player: car("lola").driver, seed: 3, mode: .houseCup)
        engine.viewportSize = RaceCameraFraming.viewport(height: 840, aspectRatio: 1.65)
        XCTAssertEqual(engine.racers.map(\.id), ["lola", "papi", "malia", "prune"])
        for round in 1...3 {
            var maximumPenetration = 0.0, finishApproachLaps = Set<Int>()
            var contactPhases = Set<String>()
            for _ in 0..<12_000 {
                let player = engine.racers[0]
                if player.passedCheckpoints == engine.track.checkpoints.count &&
                    player.position.distance(to: engine.track.finishLine.center) < 400 {
                    finishApproachLaps.insert(player.completedLaps + 1)
                }
                contactPhases.insert(engine.phase.rawValue)
                for left in 0..<(engine.racers.count - 1) {
                    let a = engine.racers[left]
                    guard !a.isEliminated, engine.recoveryTimeRemaining(for: a.id) == 0 else { continue }
                    for right in (left + 1)..<engine.racers.count {
                        let b = engine.racers[right]
                        guard !b.isEliminated, engine.recoveryTimeRemaining(for: b.id) == 0 else { continue }
                        let depth = CarContact.between(a, b, on: engine.track)?.depth ?? 0
                        maximumPenetration = max(maximumPenetration, depth)
                    }
                }
                if engine.phase == .roundOver || engine.phase == .finished { break }
                engine.updateDemo(dt: 1.0 / 60)
            }
            XCTAssertEqual(engine.roundNumber, round)
            XCTAssertEqual(engine.player?.completedLaps, 3)
            XCTAssertEqual(finishApproachLaps, [1, 2, 3], engine.track.name)
            XCTAssertTrue(contactPhases.isSuperset(of: ["countdown", "racing", "finishing"]))
            XCTAssertLessThan(maximumPenetration, 0.05, engine.track.name)
            if round < 3 { engine.startNextRound() }
        }
    }
}
