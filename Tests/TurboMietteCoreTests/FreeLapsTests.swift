import XCTest
@testable import TurboMietteCore

final class FreeLapsTests: XCTestCase {
    let lola = Driver.roster[6]

    func testReleaseKeepsThePlayersChosenHeadingEvenOnPicnic() {
        let free = RaceEngine(player: lola, seed: 3, mode: .freeLaps)
        let guided = RaceEngine(player: lola, seed: 3)
        for engine in [free, guided] {
            for _ in 0..<390 { engine.update(dt: 1.0 / 120) }
            engine.update(dt: 1.0 / 60, input: RaceInput(steering: 0.6))
        }
        let freeHeading = free.racers[0].heading
        let guidedHeading = guided.racers[0].heading
        free.update(dt: 1.0 / 60)
        guided.update(dt: 1.0 / 60)
        XCTAssertEqual(free.racers[0].heading, freeHeading, accuracy: 1e-12)
        XCTAssertGreaterThan(abs(guided.racers[0].heading - guidedHeading), 1e-7)
    }

    func testSoloAndDuelFinishOneRaceOnTheSelectedRoomWithoutAwardingACupOrSavingAGhost() {
        for (index, track) in [BreakfastTrack.standard, .unicornBedroom, .garageWorkshop].enumerated() {
            let second = index == 1 ? Driver.roster[1] : nil
            let engine = RaceEngine(player: lola, secondPlayer: second, seed: 3, track: track, mode: .freeLaps)
            let ids = engine.racers.map(\.id)
            XCTAssertEqual(ids.count, 4)
            XCTAssertEqual(engine.racers.filter(\.isHuman).count, second == nil ? 1 : 2)
            for _ in 0..<1000 {
                engine.updateDemo(dt: 0.25)
                if engine.phase == .finished { break }
            }
            XCTAssertEqual(engine.track.id, track.id)
            XCTAssertEqual(engine.phase, .finished)
            XCTAssertTrue(engine.racers.filter(\.isHuman).allSatisfy { $0.completedLaps == 3 && $0.finishTime != nil })
            XCTAssertEqual(engine.roundWinnerID, engine.results.first?.racerID)
            XCTAssertEqual(engine.results.count, 4)
            XCTAssertNil(engine.winnerID)
            XCTAssertTrue(engine.scores.values.allSatisfy { $0 == 0 })
            XCTAssertNil(engine.personalGhost)
            XCTAssertFalse(engine.improvedRecord)
            engine.startNextRound()
            XCTAssertEqual(engine.phase, .countdown)
            XCTAssertEqual(engine.racers.map(\.id), ids)
            XCTAssertEqual(engine.track.id, track.id)
            XCTAssertTrue(engine.results.isEmpty)
            XCTAssertTrue(engine.racers.allSatisfy { $0.completedLaps == 0 && $0.finishTime == nil })
        }
    }

    func testProximityFromEitherSideGivesTheSameRankButDoesNotValidateAGate() {
        let track = BreakfastTrack.standard
        var lap = LapProgress()
        let first = track.checkpoints[0], second = track.checkpoints[1]
        lap.advance(from: second.center - second.forward * 20, to: second.center + second.forward * 20, on: track)
        XCTAssertEqual(lap.passedCheckpoints, 0)
        lap.advance(from: first.center + first.forward * 20, to: first.center - first.forward * 20, on: track)
        XCTAssertEqual(lap.passedCheckpoints, 0)
        let offset = TMVector(x: 24, y: 30)
        XCTAssertEqual(lap.distance(at: first.center - offset, on: track, freeLaps: true),
                       lap.distance(at: first.center + offset, on: track, freeLaps: true), accuracy: 1e-8)
        lap.advance(from: first.center - first.forward * 20, to: first.center + first.forward * 20, on: track)
        lap.advance(from: track.finishLine.center - track.finishLine.forward * 20,
                    to: track.finishLine.center + track.finishLine.forward * 20, on: track)
        XCTAssertTrue(lap.missedCheckpoint)
        XCTAssertEqual(lap.passedCheckpoints, 1)
        XCTAssertEqual(lap.completedLaps, 0)
    }

    func testHumanCanFinishViaAShortcutWithoutReachingAnyNavigationWaypoint() {
        func p(_ x: Double, _ y: Double) -> TMVector { TMVector(x: x, y: y) }
        let track = BreakfastTrack(id: "shortcuts", name: "Raccourcis", subtitle: "", size: p(3000, 2400),
            route: [p(500,500),p(2550,500),p(2550,825),p(1200,850),p(1200,2000),p(600,1800),p(650,1200),p(150,1200),p(150,500)],
            roadWidth: 250, obstacles: [], hazards: [], gaps: [],
            checkpoints: [
                CheckpointGate(center: p(920,500), forward: p(1,0), width: 280),
                CheckpointGate(center: p(1200,875), forward: p(0,1), width: 280),
                CheckpointGate(center: p(700,1200), forward: p(-1,0), width: 280)
            ], finishLine: CheckpointGate(center: p(500,500), forward: p(1,0), width: 280))
        let engine = RaceEngine(player: lola, seed: 3, track: track, mode: .freeLaps)
        let shortcuts = [p(1200,500),p(1200,1200),p(220,1200),p(220,500)]
        var next = 0, passages: [Int] = []
        for _ in 0..<12000 {
            let player = engine.racers[0]
            if player.position.distance(to: shortcuts[next]) < 72 { next = (next + 1) % shortcuts.count }
            let direction = shortcuts[next] - player.position
            let error = angleDifference(atan2(direction.y, direction.x), player.heading)
            engine.update(dt: 1.0 / 60, input: RaceInput(steering: clamped(error * 2.4, -1, 1), brake: abs(error) > 0.6))
            let after = engine.racers[0]
            if after.passedCheckpoints != player.passedCheckpoints { passages.append(after.passedCheckpoints) }
            if after.isFinished { break }
        }
        XCTAssertEqual(passages, [1,2,3,0,1,2,3,0,1,2,3,0])
        XCTAssertEqual(engine.racers[0].checkpoint, 1, "The car skipped the entire dense AI itinerary.")
        XCTAssertEqual(engine.racers[0].completedLaps, 3)
        XCTAssertNotNil(engine.racers[0].finishTime)
    }
}
