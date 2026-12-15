import Foundation
import XCTest
@testable import TurboMietteCore

final class RaceModesTests: XCTestCase {
    let lola = Driver.roster[6]

    func testNewSurfacesKeepPreviousRecordsSeparateOnEveryCircuit() {
        for track in BreakfastTrack.allCircuits {
            let oldVersion = track.id == "garage-workshop" ? 3 : 2
            let key = RaceGhost.storageKey(trackID: track.id, driverID: "lola", difficulty: .picnic)
            let previous = RaceGhost.previousStorageKey(trackID: track.id, driverID: "lola", difficulty: .picnic)
            XCTAssertEqual(key, "turbo-miette.ghost.v\(oldVersion + 1).\(track.id).lola.picnic")
            XCTAssertEqual(previous, "turbo-miette.ghost.v\(oldVersion).\(track.id).lola.picnic")
        }
    }

    func testTimeTrialReplayMatchesAValidFinishAndKeepsGhostOutOfRace() throws {
        let engine = RaceEngine(player: lola, secondPlayer: Driver.roster[0], seed: 3, mode: .timeTrial)
        XCTAssertEqual(engine.racers.count, 1)
        XCTAssertNil(engine.ghostPose)
        finishRace(engine)
        XCTAssertEqual(engine.phase, .finished)
        XCTAssertEqual(engine.scores[lola.id], 0)
        XCTAssertNil(engine.winnerID)
        let record = try XCTUnwrap(engine.personalGhost)
        XCTAssertEqual(record.splits.count, 12)
        XCTAssertEqual(record.splits.last, engine.player?.finishTime)
        XCTAssertEqual(record.finishTime, try XCTUnwrap(engine.player?.finishTime))
        let restored = try JSONDecoder().decode(RaceGhost.self, from: JSONEncoder().encode(record))
        let replay = RaceEngine(player: lola, seed: 3, mode: .timeTrial, ghost: restored)
        XCTAssertEqual(replay.referenceTime, record.finishTime)
        for _ in 0..<4 * 60 { tick(replay) }
        let pose = try XCTUnwrap(replay.ghostPose)
        XCTAssertLessThan(pose.position.distance(to: try XCTUnwrap(replay.player).position), 0.6)
        replay.paused = true
        replay.update(dt: 0.25)
        XCTAssertEqual(replay.ghostPose, pose)
        replay.paused = false
        finishRace(replay)
        let completed = try XCTUnwrap(replay.completedTrial)
        XCTAssertEqual(completed.splitsMs.count, 12)
        XCTAssertEqual(completed.lapsMs.count, 3)
        XCTAssertEqual(completed.lapsMs.reduce(0, +), completed.splitsMs.last)
        XCTAssertNil(completed.sectorComparison)
        XCTAssertFalse(replay.improvedRecord)
        XCTAssertEqual(replay.checkpointDelta, 0)
        XCTAssertEqual(replay.results.count, 1)
        replay.startNextRound()
        XCTAssertEqual(replay.phase, .countdown)
        XCTAssertNil(replay.completedTrial)
        XCTAssertNil(replay.checkpointDelta)
        XCTAssertEqual(replay.referenceTime, record.finishTime)
        XCTAssertNil(RaceEngine(player: lola, difficulty: .spicy, mode: .timeTrial, ghost: restored).referenceTime)
        XCTAssertNil(RaceEngine(player: Driver.roster[0], mode: .timeTrial, ghost: restored).referenceTime)
        XCTAssertNil(RaceEngine(player: lola, track: .garageWorkshop, mode: .timeTrial, ghost: restored).referenceTime)
        let previous = RaceGhost.previousStorageKey(trackID: engine.track.id, driverID: lola.id, difficulty: .picnic)
        let oldGhost = RaceGhost(key: previous, finishTime: record.finishTime, splits: record.splits, frames: record.frames)
        XCTAssertNil(RaceEngine(player: lola, mode: .timeTrial, ghost: oldGhost).referenceTime)
    }

    func testSectorDeltaUsesIntervalsAndPicksTheLargestChange() throws {
        let run = try XCTUnwrap(TimeTrialAttempt(splits: [2, 4, 8, 10, 12, 14], gatesPerLap: 2,
                                                 reference: [2, 3, 5, 7, 9, 11]))
        XCTAssertEqual(run.lapsMs, [4000, 6000, 4000])
        XCTAssertEqual(run.bestLapIndex, 0)
        XCTAssertEqual(run.sectorComparison?.lap, 2)
        XCTAssertEqual(run.sectorComparison?.sector, 1)
        XCTAssertEqual(run.sectorComparison?.deltaMs, 2000)
    }

    func testGhostHidesDuringRecoveryAndDoesNotInterpolateTeleports() {
        let a = GhostPose(position: .zero, heading: 3.1, jumpHeight: 0)
        let b = GhostPose(position: TMVector(x: 250, y: 0), heading: -3.1, jumpHeight: 1)
        let ghost = RaceGhost(key: "key", finishTime: 3, splits: [3], frames: [
            .init(time: 0, pose: a, recovery: 0), .init(time: 1, pose: b, recovery: 0),
            .init(time: 2, pose: nil, recovery: 1), .init(time: 3, pose: a, recovery: 1)
        ])
        XCTAssertEqual(ghost.pose(at: 0.5)?.position.x, 125)
        XCTAssertGreaterThan(abs(ghost.pose(at: 0.5)?.heading ?? 0), 3)
        XCTAssertEqual(ghost.pose(at: 1.5), b)
        XCTAssertNil(ghost.pose(at: 2.5))
        XCTAssertEqual(ghost.pose(at: 3), a)
        XCTAssertNil(ghost.pose(at: 3.1))
        let broken = RaceGhost(key: "key", finishTime: 3, splits: [3], frames: ghost.frames.reversed())
        XCTAssertFalse(broken.isCompatible(with: ghost))
    }

    func testHouseCupDrivesThreeRoomsInDuelAndAccumulatesActualResults() throws {
        let engine = RaceEngine(player: lola, secondPlayer: Driver.roster[7], seed: 3, track: .garageWorkshop, mode: .houseCup)
        let ids = engine.racers.map(\.id)
        var points: [String: Int] = [:]
        var places: [String: [Int]] = [:]
        for (index, track) in [BreakfastTrack.standard, .unicornBedroom, .garageWorkshop].enumerated() {
            XCTAssertEqual(engine.track.id, track.id)
            XCTAssertEqual(engine.racers.map(\.id), ids)
            finishRace(engine)
            XCTAssertTrue(engine.racers.filter(\.isHuman).allSatisfy(\.isFinished))
            XCTAssertEqual(engine.phase, index == 2 ? .finished : .roundOver)
            for result in engine.results {
                points[result.id, default: 0] += result.rank.map { 5 - $0 } ?? 0
                places[result.id, default: []].insert(result.rank ?? 5, at: 0)
            }
            XCTAssertEqual(engine.scores, points)
            if index < 2 { engine.startNextRound() }
        }
        let expected = ids.sorted {
            if points[$0] != points[$1] { return points[$0, default: 0] > points[$1, default: 0] }
            if places[$0] != places[$1] { return places[$0, default: []].lexicographicallyPrecedes(places[$1, default: []]) }
            return $0 < $1
        }
        XCTAssertEqual(engine.winnerID, expected.first)
        XCTAssertEqual(engine.standings.map(\.id), expected)
        engine.startNextRound()
        XCTAssertEqual(engine.phase, .finished)
    }

    func testCleanDriftRewardsOnceAndOilOrContactCancelsIt() throws {
        var car = try XCTUnwrap(RaceEngine(player: lola).player)
        car.speed = 200
        car.boostCharge = 0.4
        let dt = 1.0 / 120
        func arm(_ car: inout RacerState) {
            car.drift = 0.44
            for _ in 0..<25 { _ = car.updateDriftReward(RaceInput(steering: 0.8, brake: true), dt: dt, recovering: false) }
        }
        arm(&car)
        XCTAssertTrue(car.driftChargeReady)
        car.drift = 0.15
        XCTAssertEqual(car.updateDriftReward(RaceInput(), dt: dt, recovering: false), 0.15, accuracy: 1e-8)
        XCTAssertEqual(car.boostCharge, 0.55, accuracy: 1e-8)
        XCTAssertEqual(car.updateDriftReward(RaceInput(), dt: dt, recovering: false), 0)
        car.driftLockout = 0
        arm(&car)
        car.surface = .oil
        XCTAssertEqual(car.updateDriftReward(RaceInput(), dt: dt, recovering: false), 0)
        XCTAssertFalse(car.driftChargeReady)
        car.surface = .table
        arm(&car)
        car.driftLockout = 0.45
        XCTAssertEqual(car.updateDriftReward(RaceInput(), dt: dt, recovering: false), 0)
        XCTAssertFalse(car.driftChargeReady)
    }

    func testRealSteeringAndBrakeEarnOneDriftRewardOnEveryCourseAtThreeCadences() throws {
        for track in [BreakfastTrack.standard, .unicornBedroom, .garageWorkshop] {
            let bedroom = track.id == BreakfastTrack.unicornBedroom.id
            for hz in [30, 60, 120] {
                let engine = RaceEngine(player: lola, seed: 3, track: track, mode: .timeTrial)
                let scale = hz / 30
                let turnStart = (bedroom ? 105 : 126) * scale
                var rewards: [RaceEvent] = []
                var chargeAtReward: Double?
                for frame in 0..<(turnStart + 32 * scale) {
                    let braking = (turnStart..<(turnStart + 12 * scale)).contains(frame)
                    let boost = (90 * scale..<(turnStart - 3 * scale)).contains(frame)
                    engine.update(dt: 1.0 / Double(hz), input: RaceInput(
                        steering: braking ? (bedroom ? -1 : 1) : 0, brake: braking, boost: boost))
                    let earned = engine.drainEvents().filter { $0.kind == .driftReward }
                    if !earned.isEmpty { chargeAtReward = engine.player?.boostCharge }
                    rewards += earned
                }
                XCTAssertEqual(rewards.count, 1, "\(track.id) at \(hz) Hz")
                let gained = try XCTUnwrap(rewards.first).intensity
                XCTAssertGreaterThan(gained, 0)
                XCTAssertLessThanOrEqual(gained, 0.15 + 1e-8)
                if gained < 0.15 - 1e-8 {
                    XCTAssertEqual(try XCTUnwrap(chargeAtReward), 1, accuracy: 1e-8,
                                   "A partial reward must fill the remaining gauge")
                }
            }
        }
    }

    private func tick(_ engine: RaceEngine) {
        let second = engine.racers.first { $0.playerIndex == 1 }.map { engine.demoInput(for: $0.id) }
        engine.update(dt: 1.0 / 60, input: engine.demoInput(for: lola.id), secondInput: second)
    }

    private func finishRace(_ engine: RaceEngine) {
        for _ in 0..<210 * 60 {
            tick(engine)
            if engine.phase == .roundOver || engine.phase == .finished { return }
        }
        XCTFail("Three driven laps did not finish in \(engine.track.name)")
    }
}
