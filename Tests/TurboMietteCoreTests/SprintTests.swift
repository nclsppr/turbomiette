import XCTest
@testable import TurboMietteCore

final class SprintTests: XCTestCase {
    private let prune = Driver.roster.first { $0.id == "prune" }!
    private let papi = Driver.roster.first { $0.id == "papi" }!

    func testKitchenSprintUsesBothSeatsAndIgnoresDriverStats() {
        let engine = RaceEngine(player: prune, secondPlayer: papi, track: .forestPicnic, mode: .sprint)
        XCTAssertEqual(engine.track.id, "breakfast")
        XCTAssertEqual(engine.lapsToFinish, 1)
        XCTAssertEqual(engine.gateCount, 1)
        XCTAssertEqual(engine.racers.map(\.playerIndex), [0, 1])
        XCTAssertEqual(engine.racers.map(\.driver), [prune, papi])
        let straight = RaceInput(boost: true)
        for _ in 0..<16 { engine.update(dt: 0.25, input: straight, secondInput: straight) }
        XCTAssertEqual(engine.racers[0].speed, engine.racers[1].speed)
        XCTAssertEqual(engine.racers[0].position.x, engine.racers[1].position.x)
        let turn = RaceInput(steering: 0.65)
        engine.update(dt: 0.05, input: turn, secondInput: turn)
        XCTAssertEqual(engine.racers[0].heading, engine.racers[1].heading)
        XCTAssertEqual(engine.racers[0].velocity, engine.racers[1].velocity)
        engine.startNextRound()
        XCTAssertEqual(engine.phase, .racing)
    }

    func testSprintOnlyCountsTheFirstForwardGateAndRecoversAfterAMiss() {
        let track = BreakfastTrack.standard
        let gate = track.checkpoints[0]
        var run = LapProgress()
        let outside = gate.center + TMVector(x: gate.width, y: 0)
        XCTAssertNil(run.sprint(from: outside - gate.forward, to: outside + gate.forward, through: gate))
        XCTAssertTrue(run.missedCheckpoint)
        XCTAssertNil(run.sprint(from: gate.center + gate.forward, to: gate.center - gate.forward, through: gate))
        XCTAssertEqual(run.completedLaps, 0)
        XCTAssertEqual(run.sprint(from: gate.center - gate.forward, to: gate.center + gate.forward * 3, through: gate), 0.25)
        XCTAssertEqual(run.completedLaps, 1)
        XCTAssertEqual(run.passedCheckpoints, 1)
        XCTAssertFalse(run.missedCheckpoint)
    }

    func testSwapAddBothTimesAndRematchWithoutChangingIdentities() throws {
        for opponent in [prune, papi] {
            let engine = RaceEngine(player: prune, secondPlayer: opponent, mode: .sprint)
            let ids = engine.racers.map(\.id)
            XCTAssertEqual(Set(ids).count, 2)
            let grid = engine.racers.map(\.position)
            var totals = [String: Double]()
            for heat in 1...2 {
                XCTAssertEqual(engine.roundNumber, heat)
                XCTAssertEqual(engine.racers.map(\.id), ids)
                XCTAssertEqual(engine.racers.map(\.position), heat == 1 ? grid : Array(grid.reversed()))
                XCTAssertEqual(engine.sprintTotals, totals)
                for _ in 0..<160 {
                    engine.updateDemo(dt: 0.125)
                    if engine.phase == .finishing { break }
                }
                XCTAssertEqual(engine.phase, .finishing)
                XCTAssertEqual(engine.results.count, 2)
                for result in engine.results {
                    XCTAssertNil(result.medal(on: engine.track.id, mode: .sprint))
                    let time = try XCTUnwrap(result.finishTime)
                    XCTAssertLessThan(time, 10)
                    XCTAssertNotEqual(time * 120, (time * 120).rounded(), accuracy: 1e-8)
                    totals[result.racerID, default: 0] += time
                }
                XCTAssertEqual(engine.sprintTotals, totals)
                for _ in 0..<16 { engine.updateDemo(dt: 0.25) }
                XCTAssertEqual(engine.phase, heat == 1 ? .roundOver : .finished)
                XCTAssertNil(engine.cupResume)
                XCTAssertNil(engine.completedTrial)
                XCTAssertTrue(engine.scores.values.allSatisfy { $0 == 0 })
                XCTAssertEqual(engine.sprintTotals, totals)
                let best = totals.min { $0.value < $1.value }!
                let tied = totals[ids[0]] == totals[ids[1]]
                XCTAssertEqual(engine.winnerID, heat == 1 || tied ? nil : best.key)
                engine.startNextRound()
            }
            XCTAssertEqual(engine.roundNumber, 1)
            XCTAssertEqual(engine.phase, .countdown)
            XCTAssertEqual(engine.racers.map(\.position), grid)
            XCTAssertTrue(engine.sprintTotals.isEmpty)
            XCTAssertTrue(engine.results.isEmpty)
            XCTAssertNil(engine.winnerID)
        }
    }

    func testSprintWaitsForSecondPlayerWithoutATimeout() {
        let engine = RaceEngine(player: prune, secondPlayer: papi, mode: .sprint)
        for _ in 0..<18*60 {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: prune.id), secondInput: RaceInput(throttle: 0))
        }
        XCTAssertEqual(engine.phase, .racing)
        XCTAssertEqual(engine.results.map(\.racerID), [prune.id])
        XCTAssertFalse(engine.racers[1].isFinished)
        XCTAssertTrue(engine.sprintTotals.isEmpty)
        for _ in 0..<100 { engine.updateDemo(dt: 0.125) }
        XCTAssertEqual(engine.phase, .roundOver)
        XCTAssertEqual(engine.sprintTotals.count, 2)
    }

    func testSimultaneousRecoveriesSwapTheLandingSpotsToo() {
        let engine = RaceEngine(player: prune, secondPlayer: papi, mode: .sprint)
        var spots = [[TMVector]]()
        for heat in 1...2 {
            // Hold the brakes to drive off the far edge together at low speed.
            let slow = RaceInput(brake: true)
            for _ in 0..<120 where !engine.racers.allSatisfy(\.isFalling) {
                engine.update(dt: 0.25, input: slow, secondInput: slow)
            }
            XCTAssertTrue(engine.racers.allSatisfy(\.isFalling))
            for _ in 0..<6 where engine.racers.contains(where: \.isFalling) {
                engine.update(dt: 0.25, input: slow, secondInput: slow)
            }
            XCTAssertFalse(engine.racers.contains(where: \.isFalling))
            spots.append(engine.racers.map(\.position))
            if heat == 1 {
                for _ in 0..<80 where engine.phase != .roundOver { engine.updateDemo(dt: 0.25) }
                engine.startNextRound()
            }
        }
        XCTAssertNotEqual(spots[0][0], spots[0][1])
        XCTAssertEqual(spots[0], Array(spots[1].reversed()))
    }

    func testOneWinEachCanMeanADrawOrAReversalOnTime() throws {
        // With no delay the cars touch as they follow the same arrow.
        // Mirrored starts should give both seats the same two journeys.
        for (outward, back) in [(0.0, 0.0), (1.5, 1.5), (1.5, 0.9)] {
            let engine = RaceEngine(player: prune, secondPlayer: papi, mode: .sprint)
            let ids = engine.racers.map(\.id)
            for heat in 1...2 {
                for _ in 0..<1200 {
                    let inputs = engine.racers.map { car -> RaceInput in
                        let wait = heat == 1 ? outward : back
                        if car.playerIndex == heat % 2, engine.roundTime < wait { return RaceInput(throttle: 0) }
                        let delta = engine.guidanceTarget(for: car) - car.position
                        let angle = angleDifference(atan2(delta.y, delta.x), car.heading)
                        return RaceInput(steering: 2.3 * angle)
                    }
                    engine.update(dt: 1.0 / 60, input: inputs[0], secondInput: inputs[1])
                    if engine.phase == .roundOver || engine.phase == .finished { break }
                }
                XCTAssertEqual(engine.roundWinnerID, ids[heat - 1])
                if heat == 1 { engine.startNextRound() }
            }
            let a = try XCTUnwrap(engine.sprintTotals[ids[0]])
            let b = try XCTUnwrap(engine.sprintTotals[ids[1]])
            if outward == back {
                XCTAssertEqual(a, b)
                XCTAssertNil(engine.winnerID)
            } else {
                XCTAssertLessThan(a, b)
                XCTAssertEqual(engine.winnerID, ids[0])
            }
        }
    }
}
