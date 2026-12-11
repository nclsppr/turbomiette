import XCTest
@testable import TurboMietteCore

final class PhotoFinishTests: XCTestCase {
    // Both players pass the last gate and the tilted finish line in the first
    // movement. Reversing the tilt reverses the order without changing the slots.
    private func track(tilt: Double) -> BreakfastTrack {
        func p(_ x: Double, _ y: Double) -> TMVector { TMVector(x: x, y: y) }
        return BreakfastTrack(id: "photo-finish", name: "Finish", subtitle: "", size: p(2000, 2000),
            route: [p(500, 500), p(1500, 500), p(1500, 1500), p(500, 1500)],
            roadWidth: 250, obstacles: [], hazards: [], gaps: [], lapsToFinish: 1,
            checkpoints: [CheckpointGate(center: p(500.0001, 500), forward: p(1, 0), width: 250)],
            finishLine: CheckpointGate(center: p(500.0025, 500), forward: p(1, tilt), width: 250))
    }

    private func start(_ engine: RaceEngine) {
        for _ in 0..<12 { engine.update(dt: 0.25) }
        XCTAssertEqual(engine.phase, .racing)
        engine.update(dt: 1.0 / 120, secondInput: RaceInput())
    }

    func testFinishOrderTimesAndEventsFollowPlaneCrossingWithinOneTick() throws {
        for sign in [1.0, -1.0] {
            let course = track(tilt: sign * 0.002 / 35)
            let engine = RaceEngine(player: Driver.roster[0], secondPlayer: Driver.roster[0], track: course)
            let starts = engine.racers.map(\.position)
            let order = sign > 0 ? [1, 0] : [0, 1]
            let ids = order.map { engine.racers[$0].id }
            start(engine)
            XCTAssertEqual(engine.results.map(\.racerID), ids)
            XCTAssertEqual(engine.results.map(\.rank), [1, 2])
            XCTAssertEqual(engine.drainEvents().filter { $0.kind == .finishedRacer }.compactMap(\.racerID), ids)
            for (place, index) in order.enumerated() {
                let racer = engine.racers[index]
                let fraction = try XCTUnwrap(course.finishLine.crossingFraction(from: starts[index], to: racer.position))
                XCTAssertEqual(try XCTUnwrap(racer.finishTime), fraction / 120, accuracy: 1e-10)
                XCTAssertEqual(engine.results[place].finishTime, racer.finishTime)
            }
            for _ in 0..<32 { engine.update(dt: 0.25) }
            XCTAssertEqual(engine.roundWinnerID, ids.first)
            XCTAssertEqual(engine.scores[ids[0]], 1)
        }
    }

    func testTimeTrialStillUsesWholeTicksForResultSplitsAndGhost() throws {
        let engine = RaceEngine(player: Driver.roster[0], track: track(tilt: 0), mode: .timeTrial)
        start(engine)
        let tick = 1.0 / 120
        XCTAssertEqual(engine.results.first?.finishTime, tick)
        XCTAssertEqual(engine.player?.finishTime, tick)
        let ghost = try XCTUnwrap(engine.personalGhost)
        XCTAssertEqual(ghost.finishTime, tick)
        XCTAssertEqual(ghost.splits, [tick, tick])
        XCTAssertEqual(ghost.frames.last?.time, tick)
        XCTAssertEqual(engine.completedTrial?.splitsMs, [8, 8])
    }
}
