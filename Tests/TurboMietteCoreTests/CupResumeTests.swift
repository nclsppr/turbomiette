import XCTest
@testable import TurboMietteCore

final class CupResumeTests: XCTestCase {
    private let lola = Driver.roster[6]

    private func driveToPodium(_ engine: RaceEngine) {
        for _ in 0..<1200 {
            engine.updateDemo(dt: 0.25)
            if engine.phase == .roundOver || engine.phase == .finished { return }
        }
        XCTFail("Unfinished podium on \(engine.track.id)")
    }

    private func roundTrip(_ save: CupResume) throws -> RaceEngine {
        let data = try JSONEncoder().encode(save)
        let decoded = try JSONDecoder().decode(CupResume.self, from: data)
        XCTAssertEqual(save, decoded)
        return try XCTUnwrap(RaceEngine(resuming: decoded))
    }

    func testDuelStartsSideBySideAfterEveryRotationAndRelaunch() throws {
        for mode in [RaceMode.houseCup, .promenadeCup] {
            var engine = RaceEngine(player: lola, secondPlayer: lola, seed: 42, mode: mode)
            for round in 1...3 {
                let route = engine.track.route
                let axis = route[1] - route[0]
                let first = engine.racers[0].position
                let second = engine.racers[1].position
                let delta = second - first
                XCTAssertEqual(delta.x * axis.x + delta.y * axis.y, 0, accuracy: 1e-6)
                // In the kitchen each car starts in line with the centre of its own ruler.
                let spacing = engine.track.id == "breakfast" ? 48.0 : 70.0
                XCTAssertEqual(first.distance(to: second), spacing, accuracy: 1e-6, engine.track.id)
                XCTAssertEqual(engine.roundNumber, round)
                guard round < 3 else { continue }
                driveToPodium(engine)
                engine = try roundTrip(XCTUnwrap(engine.cupResume))
            }
        }
    }

    func testEveryCupPodiumRebuildsTheSameGridResultsAndTieBreak() throws {
        for mode in [RaceMode.houseCup, .promenadeCup] {
            let engine = RaceEngine(player: lola, secondPlayer: mode == .promenadeCup ? Driver.roster[7] : nil,
                                    seed: mode == .promenadeCup ? 42 : 3, mode: mode)
            XCTAssertNil(engine.cupResume)
            driveToPodium(engine)
            for stage in 1...2 {
                let save = try XCTUnwrap(engine.cupResume)
                XCTAssertEqual(save.roundNumber, stage)
                XCTAssertEqual(save.trackID, mode.itinerary[stage - 1].id)
                XCTAssertEqual(save.nextTrackID, mode.itinerary[stage].id)
                let resumed = try roundTrip(save)
                let duplicate = try roundTrip(save)
                XCTAssertEqual(resumed.phase, .countdown)
                XCTAssertEqual(resumed.roundNumber, stage + 1)
                XCTAssertEqual(resumed.scores, save.scores)
                XCTAssertEqual(resumed.scores, duplicate.scores)
                XCTAssertTrue(resumed.results.isEmpty && resumed.events.isEmpty)
                XCTAssertNil(resumed.cupResume)
                resumed.startNextRound()
                engine.startNextRound()
                XCTAssertEqual(resumed.track.id, engine.track.id)
                XCTAssertEqual(resumed.standings.map(\.id), engine.standings.map(\.id))
                XCTAssertEqual(resumed.racers.map(\.aiOffset), engine.racers.map(\.aiOffset))
                XCTAssertEqual(resumed.racers.map(\.playerIndex), engine.racers.map(\.playerIndex))
                XCTAssertEqual(resumed.racers.map(\.position), engine.racers.map(\.position))
                driveToPodium(engine)
                driveToPodium(resumed)
                XCTAssertEqual(resumed.results, engine.results)
                XCTAssertEqual(resumed.scores, engine.scores)
                XCTAssertEqual(resumed.cupResume, engine.cupResume)
                XCTAssertEqual(resumed.standings.map(\.id), engine.standings.map(\.id))
                XCTAssertEqual(resumed.winnerID, engine.winnerID)
            }
            XCTAssertEqual(engine.phase, .finished)
            XCTAssertNil(engine.cupResume)
        }
    }

    func testSingleCircuitChampionshipPreservesSameDriverDuelAndLargeSeed() throws {
        let engine = RaceEngine(player: lola, secondPlayer: lola, difficulty: .spicy, seed: UInt64.max,
                                track: .sandboxSquare, mode: .championship)
        driveToPodium(engine)
        let save = try XCTUnwrap(engine.cupResume)
        XCTAssertEqual(save.seed, String(UInt64.max))
        XCTAssertEqual(save.scores.values.reduce(0, +), 1)
        let restored = try roundTrip(save)
        XCTAssertEqual(restored.racers.filter(\.isHuman).map(\.id), ["lola", "lola-p2"])
        XCTAssertEqual(restored.track.id, engine.track.id)
        XCTAssertEqual(restored.difficulty, engine.difficulty)
        engine.startNextRound()
        XCTAssertEqual(restored.racers.map(\.aiOffset), engine.racers.map(\.aiOffset))
        XCTAssertEqual(restored.scores, engine.scores)
    }

    func testDamagedOrFinishedCupCannotBeResumed() throws {
        let engine = RaceEngine(player: lola, seed: 3, mode: .houseCup)
        driveToPodium(engine)
        let save = try XCTUnwrap(engine.cupResume)
        let data = try JSONEncoder().encode(save)
        let original = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        for (field, invalid) in [
            ("rules", 99), ("mode", "freeLaps"), ("difficulty", "broken"), ("seed", "0"),
            ("trackID", "forest-picnic"), ("nextTrackID", "breakfast"),
            ("driverIDs", ["lola", "lola", "lola", "lola"]), ("humanCount", 0),
            ("roundNumber", 0), ("roundNumber", 3), ("roundNumber", Int.max),
            ("scores", ["lola": Int.max]), ("itinerary", ["breakfast"]),
            ("podiums", [["lola", "lola"]]), ("podiums", [[]]), ("podiums", [["nobody"]])
        ] as [(String, Any)] {
            var broken = original
            broken[field] = invalid
            let bytes = try JSONSerialization.data(withJSONObject: broken)
            let decoded = try JSONDecoder().decode(CupResume.self, from: bytes)
            XCTAssertNil(RaceEngine(resuming: decoded), field)
        }
        XCTAssertThrowsError(try JSONDecoder().decode(CupResume.self, from: data.dropLast()))
    }
}
