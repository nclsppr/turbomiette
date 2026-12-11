import XCTest
@testable import TurboMietteCore

final class CheckpointCollisionTests: XCTestCase {
    func testContactAcrossGarageGateStillValidatesPapisLapAtSixtyFramesPerSecond() throws {
        // This seed puts Papi in contact with another car at gate 3. Its displacement
        // crosses the line after his own movement, before the next 120 Hz substep.
        let track = BreakfastTrack.garageWorkshop
        let engine = RaceEngine(player: Driver.roster[7], difficulty: .picnic, seed: 71, track: track)
        let gate = track.checkpoints[2]
        var observedFirstLapCrossing = false

        for _ in 0..<(120 * 60) {
            let before = try XCTUnwrap(engine.racers.first { $0.id == "papi" })
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: "malia"))
            let after = try XCTUnwrap(engine.racers.first { $0.id == "papi" })
            if !observedFirstLapCrossing, before.completedLaps == 0, before.passedCheckpoints == 2,
               gate.crossingFraction(from: before.position, to: after.position) != nil {
                observedFirstLapCrossing = true
                XCTAssertEqual(after.passedCheckpoints, 3,
                    "A physical gate crossing caused by contact must count in the same frame.")
                XCTAssertFalse(after.missedCheckpoint)
            }
            if engine.phase == .roundOver { break }
        }

        XCTAssertTrue(observedFirstLapCrossing, "The regression must exercise the first gate-3 crossing.")
        let papi = try XCTUnwrap(engine.racers.first { $0.id == "papi" })
        XCTAssertEqual(papi.completedLaps, 3)
        XCTAssertTrue(papi.isFinished, "Losing the contact crossing previously left Papi one lap behind.")
    }
}
