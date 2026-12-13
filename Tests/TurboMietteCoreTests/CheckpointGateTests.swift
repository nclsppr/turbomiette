import XCTest
@testable import TurboMietteCore

final class CheckpointGateTests: XCTestCase {
    private func cross(_ gate: CheckpointGate, progress: inout LapProgress, track: BreakfastTrack, forward: Bool = true) {
        let offset = gate.forward * (forward ? 30 : -30)
        progress.advance(from: gate.center - offset, to: gate.center + offset, on: track)
    }

    func testOnlyOrderedGatesThenTheFinishAwardOneLap() {
        let track = BreakfastTrack.standard
        var progress = LapProgress()
        cross(track.finishLine, progress: &progress, track: track)
        XCTAssertEqual(progress.completedLaps, 0)
        XCTAssertFalse(progress.missedCheckpoint, "Starting-grid departure isn't a missed lap.")
        cross(track.checkpoints[1], progress: &progress, track: track)
        cross(track.checkpoints[2], progress: &progress, track: track)
        XCTAssertEqual(progress.passedCheckpoints, 0, "Out-of-order gates aren't banked for later.")
        cross(track.checkpoints[0], progress: &progress, track: track)
        cross(track.checkpoints[0], progress: &progress, track: track)
        XCTAssertEqual(progress.passedCheckpoints, 1)
        cross(track.finishLine, progress: &progress, track: track)
        XCTAssertEqual(progress.completedLaps, 0)
        XCTAssertTrue(progress.missedCheckpoint)
        cross(track.checkpoints[1], progress: &progress, track: track, forward: false)
        XCTAssertEqual(progress.passedCheckpoints, 1)
        cross(track.checkpoints[1], progress: &progress, track: track)
        XCTAssertFalse(progress.missedCheckpoint)
        cross(track.checkpoints[2], progress: &progress, track: track)
        cross(track.finishLine, progress: &progress, track: track, forward: false)
        XCTAssertEqual(progress.completedLaps, 0)
        cross(track.finishLine, progress: &progress, track: track)
        XCTAssertEqual(progress.completedLaps, 1)
        XCTAssertEqual(progress.passedCheckpoints, 0)
        cross(track.finishLine, progress: &progress, track: track)
        XCTAssertEqual(progress.completedLaps, 1, "Oscillating over the line can't earn another lap.")
    }

    func testMissedGatesLeadToThePaintedEntryBeforeAForwardCrossing() {
        let driver = Driver.roster[0]
        let races = BreakfastTrack.allCircuits.map { RaceEngine(player: driver, track: $0) }
            + SeasonChampionship.current.stages.map { RaceEngine(player: driver, mode: .freeLaps, specialStageID: $0.id) }
        var tested = 0
        for race in races {
            let track = race.track
            let line = track.finishLine
            var car = race.racers[0]
            car.lapProgress.advance(from: line.center, to: line.center + line.forward * 210, on: track)
            for (index, gate) in track.checkpoints.enumerated() {
                let context = "\(track.specialStageID ?? track.id) gate \(index + 1)"
                car.position = gate.center + gate.forward * 30
                car.heading = atan2(-gate.forward.y, -gate.forward.x)
                XCTAssertFalse(race.gateGuidance(for: car).returning, context)
                cross(line, progress: &car.lapProgress, track: track)

                let back = race.gateGuidance(for: car)
                XCTAssertTrue(back.returning, context)
                XCTAssertEqual(RaceGateStep(for: car, in: race), .missed, context)
                let print = track.gateApproach(gate)
                XCTAssertEqual(back.target, gate.center - gate.forward * (print.distance * HouseholdScale.coreUnitsPerWorldUnit), context)
                XCTAssertEqual(race.guidanceTarget(for: car), back.target, context)
                XCTAssertTrue(track.isSupported(back.target), context)
                XCTAssertEqual(track.elevation(at: back.target), track.elevation(at: gate.center), context)

                // Coming back through the same arch is not a valid crossing.
                cross(gate, progress: &car.lapProgress, track: track, forward: false)
                car.position = gate.center - gate.forward
                XCTAssertTrue(race.gateGuidance(for: car).returning, context)
                car.heading = atan2(gate.forward.y, gate.forward.x)
                XCTAssertFalse(race.gateGuidance(for: car).returning, context)
                XCTAssertEqual(race.guidanceTarget(for: car), gate.center, context)

                let side = TMVector(x: -gate.forward.y, y: gate.forward.x)
                car.position += side * (gate.width / 2 + 1)
                XCTAssertTrue(race.gateGuidance(for: car).returning, context)
                car.position = back.target
                car.heading += .pi
                XCTAssertFalse(race.gateGuidance(for: car).returning, context)
                XCTAssertEqual(race.guidanceTarget(for: car), gate.center, context)
                XCTAssertTrue(car.missedCheckpoint, context)
                XCTAssertEqual(RaceGateStep(for: car, in: race), .missed, context)
                XCTAssertEqual(car.passedCheckpoints, index, context)
                cross(gate, progress: &car.lapProgress, track: track)
                XCTAssertFalse(car.missedCheckpoint, context)
                XCTAssertEqual(RaceGateStep(for: car, in: race), .route, context)
                XCTAssertEqual(car.passedCheckpoints, index + 1, context)
                XCTAssertFalse(race.gateGuidance(for: car).returning, context)
                tested += 1
            }
            XCTAssertEqual(car.completedLaps, 0)
            cross(line, progress: &car.lapProgress, track: track)
            XCTAssertEqual(car.completedLaps, 1)
        }
        XCTAssertEqual(tested, 27)
    }

    func testSweptGateCrossingHandlesBoostAndTestsTheIntersectionNotTheEndPoint() {
        let gate = CheckpointGate(center: .zero, forward: TMVector(x: 1, y: 0), width: 200)
        XCTAssertEqual(gate.crossingFraction(from: TMVector(x: -1000, y: 0), to: TMVector(x: 1000, y: 0)), 0.5)
        XCTAssertNotNil(gate.crossingFraction(from: TMVector(x: -100, y: -180), to: TMVector(x: 100, y: 180)))
        XCTAssertNil(gate.crossingFraction(from: TMVector(x: -100, y: 300), to: TMVector(x: 100, y: 0)))
        XCTAssertNil(gate.crossingFraction(from: TMVector(x: -100, y: 101), to: TMVector(x: 100, y: 101)))
        XCTAssertNil(gate.crossingFraction(from: TMVector(x: 100, y: 0), to: TMVector(x: -100, y: 0)))
        XCTAssertNil(gate.crossingFraction(from: TMVector(x: 0, y: -50), to: TMVector(x: 0, y: 50)))
        XCTAssertNil(gate.crossingFraction(from: TMVector(x: 20, y: 0), to: TMVector(x: 40, y: 0)))
    }

    func testCloseGatesAreProcessedInPhysicalCrossingOrderEvenInOneStep() {
        let checkpoints = [300.0, 600, 900].map { CheckpointGate(center: TMVector(x: $0, y: 500), forward: TMVector(x: 1, y: 0), width: 200) }
        let track = BreakfastTrack(id: "swept", name: "", subtitle: "", size: TMVector(x: 2000, y: 2000),
            route: [(1000.0, 500.0), (1500, 500), (1500, 1500), (100, 1500), (100, 500)].map { TMVector(x: $0.0, y: $0.1) },
            roadWidth: 200, obstacles: [], hazards: [], gaps: [], checkpoints: checkpoints)
        var progress = LapProgress()
        progress.advance(from: TMVector(x: 200, y: 500), to: TMVector(x: 1100, y: 500), on: track)
        XCTAssertEqual(progress.completedLaps, 1)
        XCTAssertEqual(progress.passedCheckpoints, 0)
    }

    func testGateOnRaisedSurfaceCannotBeEarnedFromTheFloorBesideIt() {
        let gate = CheckpointGate(center: TMVector(x: 1000, y: 500), forward: TMVector(x: 1, y: 0), width: 600)
        let track = BreakfastTrack(id: "levels", name: "", subtitle: "", size: TMVector(x: 2200, y: 2200),
            route: [(500.0, 500.0), (1500, 500), (1500, 1500), (500, 1500)].map { TMVector(x: $0.0, y: $0.1) },
            roadWidth: 600, obstacles: [], hazards: [], gaps: [],
            elevationZones: [TrackElevationZone(id: "bed", center: gate.center, size: TMVector(x: 500, y: 200), startHeight: 400, endHeight: 400)],
            checkpoints: [gate])
        var progress = LapProgress()
        progress.advance(from: TMVector(x: 950, y: 720), to: TMVector(x: 1050, y: 720), on: track)
        XCTAssertEqual(progress.passedCheckpoints, 0)
        cross(gate, progress: &progress, track: track)
        XCTAssertEqual(progress.passedCheckpoints, 1)
    }

    func testPositionProjectionCannotAwardOrEraseEarnedGatesAndLaps() {
        let track = BreakfastTrack.standard
        var progress = LapProgress()
        for gate in track.checkpoints { cross(gate, progress: &progress, track: track) }
        cross(track.finishLine, progress: &progress, track: track)
        cross(track.checkpoints[0], progress: &progress, track: track)
        let earned = progress.lastValidatedDistance(on: track)
        for position in track.route + [track.finishLine.center, .zero] {
            XCTAssertGreaterThanOrEqual(progress.distance(at: position, on: track), earned)
            XCTAssertLessThanOrEqual(progress.distance(at: position, on: track), track.routeLength + track.checkpointRouteDistances[1])
            XCTAssertEqual(progress.completedLaps, 1)
            XCTAssertEqual(progress.passedCheckpoints, 1)
        }
    }

    func testRealFallAndRejoinPreserveTheHumansEarnedLapAndGates() {
        let engine = RaceEngine(player: Driver.roster[6], difficulty: .spicy, seed: 3)
        for _ in 0..<90 * 120 {
            engine.update(dt: 1.0 / 120, input: engine.demoInput(for: engine.player!.id))
            if engine.player!.completedLaps == 1 && engine.player!.passedCheckpoints == 1 { break }
        }
        XCTAssertEqual(engine.player!.completedLaps, 1)
        XCTAssertEqual(engine.player!.passedCheckpoints, 1)
        for _ in 0..<20 * 120 {
            engine.update(dt: 1.0 / 120, input: RaceInput())
            if engine.player!.isFalling { break }
        }
        XCTAssertTrue(engine.player!.isFalling, "Control: a real unsupported drive must trigger recovery.")
        let laps = engine.player!.completedLaps, gates = engine.player!.passedCheckpoints
        for _ in 0..<2 * 120 {
            engine.update(dt: 1.0 / 120, input: RaceInput(throttle: 0))
            if !engine.player!.isFalling { break }
        }
        XCTAssertFalse(engine.player!.isFalling)
        XCTAssertTrue(engine.track.isSupported(engine.player!.position))
        XCTAssertEqual(engine.player!.completedLaps, laps)
        XCTAssertEqual(engine.player!.passedCheckpoints, gates)
        XCTAssertFalse(engine.player!.isFinished)
    }

    func testReturningToTheGridAfterAnEarlyFallDoesNotReportAMissedLap() {
        let engine = RaceEngine(player: Driver.roster[3], secondPlayer: Driver.roster[7], seed: 42)
        var sawReturn = false
        for _ in 0..<12 * 120 {
            engine.update(dt: 1.0 / 120, input: RaceInput(), secondInput: RaceInput())
            if engine.recoveryCount(for: engine.player!.id) > 0 && !engine.player!.isFalling {
                sawReturn = true
                XCTAssertFalse(engine.player!.missedCheckpoint, "Leaving the recovery grid isn't a failed finish-line attempt.")
            }
        }
        XCTAssertTrue(sawReturn)
        XCTAssertEqual(engine.player!.completedLaps, 0)
        XCTAssertEqual(engine.player!.passedCheckpoints, 0)
    }

    /// An independent human itinerary: steering reads position and heading only,
    /// never the engine's route index, checkpoint, progress, or demo controller.
    func testHumanCanCutCornersAndStillCompleteLaps() {
        let track = BreakfastTrack(id: "shortcut", name: "Shortcut", subtitle: "", size: TMVector(x: 2600, y: 2700),
            route: [(1000.0, 500.0), (1500, 500), (2000, 500), (2000, 1200), (2000, 2200),
                    (1200, 2200), (500, 2200), (500, 1200), (500, 500)].map { TMVector(x: $0.0, y: $0.1) },
            roadWidth: 600, obstacles: [], hazards: [], gaps: [])
        let engine = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: track)
        let itinerary = [(1700.0, 500.0), (1850, 800), (1850, 1900), (1700, 2050),
                         (800, 2050), (650, 1900), (650, 800), (800, 500), (1200, 500)]
            .map { TMVector(x: $0.0, y: $0.1) }
        var targetIndex = 0
        var drivenLoops = 0
        for _ in 0..<70 * 120 {
            let car = engine.player!
            if car.position.distance(to: itinerary[targetIndex]) < 100 {
                targetIndex = (targetIndex + 1) % itinerary.count
                if targetIndex == 0 { drivenLoops += 1 }
            }
            let delta = itinerary[targetIndex] - car.position
            let angle = angleDifference(atan2(delta.y, delta.x), car.heading)
            engine.update(dt: 1.0 / 120, input: RaceInput(steering: clamped(angle * 2.5, -1, 1), brake: abs(angle) > 0.65))
            if car.isFinished { break }
        }
        XCTAssertGreaterThanOrEqual(drivenLoops, 2, "Control: the car really drove around the independent itinerary.")
        XCTAssertEqual(engine.recoveryCount(for: engine.player!.id), 0)
        XCTAssertGreaterThanOrEqual(engine.player!.completedLaps, 2, "A legitimate loop with corner shortcuts must count.")
    }
}
