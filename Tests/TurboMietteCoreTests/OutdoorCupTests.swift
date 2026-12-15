import XCTest
@testable import TurboMietteCore

final class OutdoorCupTests: XCTestCase {
    func testSurfacesAndPassesMatchTheirPhysicalHeight() {
        let p = HouseholdScale.point(x:y:)
        let square = BreakfastTrack.sandboxSquare
        XCTAssertEqual(square.surface(at: p(1.55, 1.99)), .wood)
        XCTAssertEqual(square.elevation(at: p(1.55, 1.99)), HouseholdScale.core(meters: 0.045), accuracy: 0.001)
        XCTAssertEqual(square.surface(at: square.finishLine.center), .sand)
        let forest = BreakfastTrack.forestPicnic
        XCTAssertEqual(forest.surface(at: forest.finishLine.center), .cloth)
        XCTAssertEqual(forest.elevation(at: p(2.05, 2.18)), HouseholdScale.core(meters: 0.035), accuracy: 0.001)
        let garden = BreakfastTrack.christmasGarden
        XCTAssertEqual(garden.surface(at: p(2.89, 1.79)), .ice)
        XCTAssertEqual(garden.surface(at: garden.finishLine.center), .snow)
        for track in BreakfastTrack.outdoorCircuits {
            for gate in track.checkpoints + [track.finishLine] {
                XCTAssertTrue(track.isSupported(gate.center))
                XCTAssertTrue(track.obstacles.allSatisfy { obstacle in
                    let center = (gate.center - obstacle.center).rotated(by: -obstacle.rotation)
                    return abs(center.x) > obstacle.size.x / 2 + 19 || abs(center.y) > obstacle.size.y / 2 + 19
                })
            }
        }
    }

    func testStraightDriveMeetsAnOutdoorBorderWithoutFallingIntoTheGround() {
        for track in BreakfastTrack.outdoorCircuits {
            let engine = RaceEngine(player: Driver.roster[6], track: track, mode: .timeTrial)
            var hitBorder = false
            for _ in 0..<900 {
                engine.update(dt: 1.0 / 60)
                let events = engine.drainEvents()
                hitBorder = hitBorder || events.contains { $0.kind == .collision }
                XCTAssertFalse(events.contains { $0.kind == .fall }, track.id)
            }
            XCTAssertTrue(hitBorder, track.id)
        }
    }

    func testPromenadeDemoReachesEveryPodiumOnAnUnevenClock() {
        // Same roster, seed and elapsed-time clamp as the iPhone UI journey.
        let schedule = [0.016, 0.024, 0.25, 0.63, 0.11, 0.021]
        let engine = RaceEngine(player: Driver.roster[6], secondPlayer: Driver.roster[1],
                                difficulty: .picnic, seed: 3, track: .sandboxSquare, mode: .promenadeCup)
        for (index, track) in BreakfastTrack.outdoorCircuits.enumerated() {
            XCTAssertEqual(engine.track.id, track.id)
            var elapsed = 0.0
            var tick = 0
            while elapsed < 240 && engine.phase != .roundOver && engine.phase != .finished {
                let interval = schedule[tick % schedule.count]
                engine.updateDemo(dt: min(interval, 0.25))
                elapsed += interval
                tick += 1
            }
            XCTAssertEqual(engine.phase, index < 2 ? .roundOver : .finished, track.id)
            XCTAssertEqual(engine.roundNumber, index + 1, track.id)
            XCTAssertEqual(engine.results.count, 4, track.id)
            XCTAssertEqual(engine.racers.filter(\.isHuman).map(\.completedLaps), [3, 3], track.id)
            // The room may keep rendering while the simulator resolves
            // the button. Only a tap is allowed to advance the round.
            let scores = engine.scores
            let results = engine.results
            for _ in 0..<20 { engine.updateDemo(dt: 0.25) }
            XCTAssertEqual(engine.results, results, track.id)
            XCTAssertEqual(engine.scores, scores, track.id)
            XCTAssertEqual(engine.roundNumber, index + 1, track.id)
            XCTAssertEqual(engine.phase, index < 2 ? .roundOver : .finished, track.id)
            if index < 2 { engine.startNextRound() }
        }
    }

    func testOutdoorCupKeepsBothHumansAndCountsEveryStage() {
        let engine = RaceEngine(player: Driver.roster[6], secondPlayer: Driver.roster[7],
                                seed: 42, mode: .promenadeCup)
        let entrants = engine.racers.map(\.id)
        for (index, track) in BreakfastTrack.outdoorCircuits.enumerated() {
            XCTAssertEqual(engine.track.id, track.id)
            XCTAssertEqual(engine.racers.map(\.id), entrants)
            for _ in 0..<2400 {
                engine.updateDemo(dt: 0.125)
                if engine.phase == .roundOver || engine.phase == .finished { break }
            }
            guard engine.results.count == 4 else {
                XCTFail("\(track.id) incomplete: \(engine.racers.map { ($0.id, $0.completedLaps, $0.passedCheckpoints, $0.position) })")
                return
            }
            XCTAssertTrue(engine.racers.filter(\.isHuman).allSatisfy { $0.completedLaps == 3 })
            XCTAssertEqual(engine.results.first?.medal(on: track.id, mode: .promenadeCup)?.rawValue, track.id + "-gold")
            XCTAssertEqual(engine.phase, index < 2 ? .roundOver : .finished)
            if index < 2 { engine.startNextRound() }
        }
        XCTAssertEqual(engine.winnerID, engine.standings.first?.id)
    }
}
