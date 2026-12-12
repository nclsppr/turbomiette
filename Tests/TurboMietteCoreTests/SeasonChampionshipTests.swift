import Foundation
import XCTest
@testable import TurboMietteCore

final class SeasonChampionshipTests: XCTestCase {
    private let season = SeasonChampionship.current
    private let lola = Driver.roster[6]

    func testArtworkFollowsTheLayoutRatherThanTheSharedScene() {
        let circuits = BreakfastTrack.allCircuits
        let stages = season.stages.map(\.track)
        XCTAssertEqual(circuits.map(\.artworkID), circuits.map(\.id))
        XCTAssertEqual(stages.map(\.artworkID), season.stages.map(\.id))
        let layouts = circuits + stages
        XCTAssertEqual(Set(layouts.map(\.artworkID)).count, layouts.count)
        XCTAssertEqual(Set(layouts.map(\.artworkDescription)).count, layouts.count)
    }

    func testCourseFingerprintsAndRenderDataStayStable() throws {
        XCTAssertEqual(season.id, "flocons-01")
        XCTAssertEqual(season.stages.map(\.id), ["seau-express", "grand-detour", "etoile-polaire"])
        XCTAssertEqual(season.stages.map(\.signature), ["823d73207fa5ba62", "6485e5f341d4a653", "17edd64aeb3ca5d2"])
        let data = try JSONEncoder().encode(season)
        XCTAssertEqual(try JSONDecoder().decode(SeasonChampionship.self, from: data), season)
        let bad = String(decoding: data, as: UTF8.self).replacingOccurrences(of: season.stages[0].signature, with: "obsolete")
        XCTAssertThrowsError(try JSONDecoder().decode(SeasonChampionship.self, from: Data(bad.utf8)))
        for (stage, base) in zip(season.stages, BreakfastTrack.outdoorCircuits) {
            let course = stage.track
            XCTAssertEqual(course.id, base.id)
            XCTAssertEqual(course.specialStageID, stage.id)
            XCTAssertEqual(course.lapsToFinish, 2)
            XCTAssertEqual(course.obstacles.map(\.id), base.obstacles.map(\.id))
            XCTAssertEqual(course.hazards.map(\.id), base.hazards.map(\.id))
            XCTAssertEqual(course.elevationZones.map(\.id), base.elevationZones.map(\.id))
            XCTAssertEqual(course.route, stage.route)
            XCTAssertNotEqual(course.route, base.route)
            XCTAssertNotEqual(course.finishLine.center, base.finishLine.center)
            XCTAssertEqual(course.checkpoints.count, 3)
            XCTAssertTrue(Set(course.checkpoints.map(\.center)).isDisjoint(with: base.checkpoints.map(\.center)))
            XCTAssertEqual(stage.gateGeometry, (course.checkpoints + [course.finishLine]).map { SeasonGate($0, track: course) })
        }
    }

    func testPlayableLaneAndFullGateWidthsClearTheScenery() {
        for stage in season.stages {
            let course = stage.track
            func check(_ position: TMVector) {
                XCTAssertTrue(course.isSupported(position), stage.id)
                for prop in course.obstacles {
                    let local = (position - prop.center).rotated(by: -prop.rotation)
                    let outside = TMVector(x: max(0, abs(local.x) - prop.size.x / 2),
                                           y: max(0, abs(local.y) - prop.size.y / 2))
                    XCTAssertGreaterThan(outside.length, 20, "\(stage.id) · \(prop.id) at \(position)")
                }
            }
            for gate in course.checkpoints + [course.finishLine] {
                let lateral = TMVector(x: -gate.forward.y, y: gate.forward.x)
                for step in -50...50 {
                    let point = gate.center + lateral * (gate.width * Double(step) / 100)
                    check(point)
                    XCTAssertEqual(course.elevation(at: point), course.elevation(at: gate.center), accuracy: 0.001)
                }
            }
            for index in course.route.indices {
                let a = course.route[index], b = course.route[(index + 1) % course.route.count]
                for step in 0...100 { check(a + (b - a) * (Double(step) / 100)) }
            }
        }
    }

    private func finish(_ engine: RaceEngine) {
        for _ in 0..<480 {
            engine.updateDemo(dt: 0.25)
            if engine.phase == .roundOver || engine.phase == .finished { return }
        }
        XCTFail("Unfinished on \(engine.track.name)")
    }

    func testFullSeasonKeepsGridCountsPointsOnceAndUsesLatestFinishAsTieBreak() throws {
        let engine = RaceEngine(player: lola, mode: .freeLaps, season: true)
        let roster = engine.racers.map(\.id)
        var points = Dictionary(uniqueKeysWithValues: roster.map { ($0, 0) })
        var finishes = [String: [Int]]()
        for (index, stage) in season.stages.enumerated() {
            XCTAssertEqual(engine.racers.map(\.id), roster)
            XCTAssertEqual(engine.seasonStatus?.index, index)
            XCTAssertEqual(engine.seasonStatus?.stageID, stage.id)
            XCTAssertEqual(engine.seasonStatus?.signature, stage.signature)
            XCTAssertEqual(engine.track.route, stage.route)
            XCTAssertEqual(engine.roundNumber, index + 1)
            XCTAssertTrue(engine.results.isEmpty)
            finish(engine)
            XCTAssertEqual(engine.phase, index == 2 ? .finished : .roundOver)
            XCTAssertEqual(engine.seasonResults.count, index + 1)
            XCTAssertEqual(engine.seasonResults.last?.order, engine.results.filter { !$0.isDNF }.map(\.id))
            for result in engine.results {
                let earned = result.rank.map { [5, 3, 2, 1][$0 - 1] } ?? 0
                XCTAssertEqual(engine.seasonResults.last?.points[result.id], earned)
                points[result.id, default: 0] += earned
                finishes[result.id, default: []].insert(result.rank ?? 5, at: 0)
            }
            XCTAssertEqual(engine.scores, points)
            XCTAssertNil(engine.cupResume)
            XCTAssertNil(engine.personalGhost)
            XCTAssertNil(engine.completedTrial)
            XCTAssertNil(engine.grandPrixStatus)
            engine.updateDemo(dt: 0.25)
            engine.startNextRound()
            engine.startNextRound()
            XCTAssertEqual(engine.scores, points)
            XCTAssertEqual(engine.seasonResults.count, index + 1)
        }
        let expected = roster.sorted {
            if points[$0] != points[$1] { return points[$0]! > points[$1]! }
            if finishes[$0] != finishes[$1] { return finishes[$0]!.lexicographicallyPrecedes(finishes[$1]!) }
            return $0 < $1
        }
        XCTAssertEqual(engine.phase, .finished)
        XCTAssertEqual(engine.winnerID, expected.first)
        XCTAssertEqual(engine.standings.map(\.id), expected)
    }

    func testIndependentStagesReplayWithoutLeakingIntoStandardModes() {
        for stage in season.stages {
            let engine = RaceEngine(player: lola, difficulty: .spicy, mode: .freeLaps, specialStageID: stage.id)
            XCTAssertEqual(engine.seasonStatus?.standalone, true)
            XCTAssertEqual(engine.track.specialStageID, stage.id)
            finish(engine)
            XCTAssertEqual(engine.phase, .finished)
            XCTAssertEqual(engine.player?.completedLaps, 2)
            engine.startNextRound()
            XCTAssertEqual(engine.phase, .countdown)
            XCTAssertEqual(engine.track.specialStageID, stage.id)
            XCTAssertTrue(engine.seasonResults.isEmpty)
            XCTAssertTrue(engine.scores.values.allSatisfy { $0 == 0 })
            XCTAssertNil(engine.winnerID)
            for mode in RaceMode.allCases {
                let standard = RaceEngine(player: lola, track: stage.track, mode: mode)
                XCTAssertNil(standard.track.specialStageID)
                XCTAssertEqual(standard.lapsToFinish, 3)
                XCTAssertNil(standard.seasonStatus)
                XCTAssertNotEqual(standard.track.route, stage.route)
                if mode != .freeLaps {
                    let conflict = RaceEngine(player: lola, track: stage.track, mode: mode, season: true)
                    XCTAssertNil(conflict.seasonStatus)
                    XCTAssertEqual(conflict.track.route, standard.track.route)
                }
            }
        }
        XCTAssertNil(RaceEngine(player: lola, secondPlayer: lola, mode: .freeLaps, season: true).seasonStatus)
        XCTAssertNil(RaceEngine(player: lola, mode: .freeLaps, specialStageID: "invalid").seasonStatus)
    }

    func testTacticalRolesRespondToNearbyRacersAndConserveBoostInTraffic() throws {
        let track = season.stages[0].track
        let engine = RaceEngine(player: lola, mode: .freeLaps, season: true)
        let roles = Set(engine.racers.dropFirst().map { GrandPrixStyle(driverID: $0.driver.id) })
        XCTAssertEqual(roles, Set(GrandPrixStyle.allCases))
        for racer in engine.racers.dropFirst() {
            var actor = racer
            let gate = track.checkpoints[0]
            actor.lapProgress.advance(from: gate.center - gate.forward, to: gate.center + gate.forward, on: track)
            var opponent = try XCTUnwrap(engine.player)
            opponent.position = actor.position + TMVector(x: 150, y: 0)
            let style = GrandPrixStyle(driverID: actor.driver.id)
            func boost(gap: Double, clear: Bool = true, straight: Bool = true) -> Bool {
                opponent.progress = actor.progress + gap
                let ai = SeasonTactics(racer: actor, rivals: [opponent], track: track)
                return ai.input(for: actor, time: 5, steering: 0, clear: clear, straightAhead: straight, difficulty: .spicy).boost
            }
            XCTAssertEqual(boost(gap: 800), style == .sprint)
            XCTAssertEqual(boost(gap: -120), style != .cut)
            XCTAssertEqual(boost(gap: 120), style != .defend)
            XCTAssertFalse(boost(gap: 120, clear: false))
            XCTAssertFalse(boost(gap: -120, straight: false))
        }
        for driver in Driver.roster {
            XCTAssertTrue((0.99...1.02).contains(SeasonHandling.speed(driver)))
            XCTAssertTrue((0.94...1.065).contains(SeasonHandling.grip(driver)))
            let entrants = RaceEngine(player: driver, mode: .freeLaps, season: true).racers
            XCTAssertEqual(Set(entrants.map(\.id)).count, 4)
        }
    }
}
