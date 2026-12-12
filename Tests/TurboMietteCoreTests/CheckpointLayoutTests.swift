import XCTest
@testable import TurboMietteCore

final class CheckpointLayoutTests: XCTestCase {
    private let tracks: [BreakfastTrack] = [.standard, .unicornBedroom, .garageWorkshop]

    func testGuidanceFollowsEachRouteButStopsAtTheNextRequiredGate() {
        let driver = Driver.roster[0]
        let races = BreakfastTrack.allCircuits.map { RaceEngine(player: driver, track: $0) }
            + SeasonChampionship.current.stages.map { RaceEngine(player: driver, mode: .freeLaps, specialStageID: $0.id) }
            + [RaceEngine(player: driver, mode: .freeLaps, grandPrix: true)]
        for race in races {
            let track = race.track
            var car = race.racers[0]
            let start = race.guidanceTarget(for: car)
            XCTAssertGreaterThan((start - track.route[0]).dot(track.route[1] - track.route[0]), 0, track.name)
            XCTAssertNotEqual(start, track.checkpoints[0].center, track.name)
            for gate in track.checkpoints + [track.finishLine] {
                car.position = gate.center - gate.forward
                XCTAssertEqual(race.guidanceTarget(for: car), gate.center, track.name)
                car.lapProgress.advance(from: car.position, to: gate.center + gate.forward, on: track)
            }
            car.position = track.route[0]
            XCTAssertEqual(car.completedLaps, 1)
            XCTAssertLessThan(race.guidanceTarget(for: car).distance(to: start), 0.001, track.name)
        }
    }

    func testFreeLapsAimDirectlyButMissedFinishLeadsBackAlongTheDeck() {
        let free = RaceEngine(player: Driver.roster[0], mode: .freeLaps)
        XCTAssertEqual(free.guidanceTarget(for: free.racers[0]), free.track.checkpoints[0].center)
        let race = RaceEngine(player: Driver.roster[0])
        let line = race.track.finishLine
        var car = race.racers[0]
        car.lapProgress.advance(from: line.center, to: line.center + line.forward * 210, on: race.track)
        car.lapProgress.advance(from: line.center - line.forward, to: line.center + line.forward, on: race.track)
        XCTAssertTrue(car.missedCheckpoint)
        // From the kitchen grid a straight bearing to gate 1 would cut across
        // the gap between the tables. Follow the approach to the ruler first.
        XCTAssertTrue(race.gateGuidance(for: car).returning)
        XCTAssertEqual(race.guidanceTarget(for: car), race.guidanceTarget(for: race.racers[0]))
        XCTAssertNotEqual(race.guidanceTarget(for: car), race.track.checkpoints[0].center)
    }

    func testEveryCircuitHasThreeOrderedMandatoryGatesAndThreeLaps() {
        for track in tracks {
            XCTAssertEqual(track.lapsToFinish, 3, track.id)
            XCTAssertEqual(track.checkpoints.count, 3, track.id)
            XCTAssertLessThan(track.checkpoints.count, track.route.count, "The guide must not become mandatory again")
            XCTAssertEqual(track.finishLine.center.distance(to: track.route[0]), 0, accuracy: 0.000001, track.id)
            XCTAssertEqual(track.finishLine.forward.dot((track.route[1] - track.route[0]).normalized), 1,
                           accuracy: 0.000001, track.id)
            var previous = 0.0
            for distance in track.checkpointRouteDistances {
                XCTAssertGreaterThan(distance, previous, track.id)
                XCTAssertLessThan(distance, track.routeLength, track.id)
                previous = distance
            }
        }
    }

    func testEntireGateWidthsAreSupportedAndClearForARealCar() {
        for track in tracks {
            for (index, gate) in (track.checkpoints + [track.finishLine]).enumerated() {
                let sideways = TMVector(x: -gate.forward.y, y: gate.forward.x)
                // Every lateral entry is usable, including the two extreme edges.
                for sample in 0...100 {
                    let point = gate.center + sideways * ((Double(sample) / 100 - 0.5) * gate.width)
                    let context = "\(track.id), gate \(index), sample \(sample)"
                    XCTAssertTrue(track.isSupported(point), context)
                    XCTAssertNil(collidingObstacle(at: point, on: track), context)
                    XCTAssertEqual(track.elevation(at: point), track.elevation(at: gate.center),
                                   accuracy: 0.001, context)
                    // No gate asks the player to cross an invisible height discontinuity.
                    XCTAssertEqual(track.elevation(at: point - gate.forward * 19), track.elevation(at: point + gate.forward * 19),
                                   accuracy: 0.001, context)
                }
            }
        }
    }

    func testMandatoryGatesRemainVisibleAndRampsRemainOptionalGuideGeometry() {
        let bedroom = BreakfastTrack.unicornBedroom
        XCTAssertEqual(bedroom.elevation(at: bedroom.finishLine.center), HouseholdScale.core(meters: 0.50))
        for gate in bedroom.checkpoints {
            XCTAssertEqual(bedroom.elevation(at: gate.center), 0)
            let sideways = TMVector(x: -gate.forward.y, y: gate.forward.x)
            for sample in 0...20 {
                let point = gate.center + sideways * ((Double(sample) / 20 - 0.5) * gate.width)
                XCTAssertFalse(UnicornBedroomLayout.isUnderProjectedRoof(point))
                XCTAssertFalse(UnicornBedroomLayout.downhill.contains(point))
                XCTAssertFalse(UnicornBedroomLayout.uphill.contains(point))
            }
        }
        let garage = BreakfastTrack.garageWorkshop
        for gate in garage.checkpoints + [garage.finishLine] {
            let sideways = TMVector(x: -gate.forward.y, y: gate.forward.x)
            for sample in 0...20 {
                let point = gate.center + sideways * ((Double(sample) / 20 - 0.5) * gate.width)
                XCTAssertFalse(GarageLayout.isUnderBench(point))
                XCTAssertFalse(GarageLayout.bridgeAscent.contains(point))
                XCTAssertFalse(GarageLayout.bridgeDeck.contains(point))
                XCTAssertFalse(GarageLayout.bridgeDescent.contains(point))
            }
        }
    }

    func testHumanControlsCompleteALapWithoutReadingEngineNavigation() throws {
        let driver = try XCTUnwrap(Driver.roster.first { $0.id == "malia" })
        for track in tracks {
            for seed: UInt64 in [3, 19] {
                let engine = RaceEngine(player: driver, difficulty: .spicy, seed: seed, track: track)
                var controls = PhysicalLineFollower(points: physicalDrivingLine(for: track.id))
                var observedGates: [Int] = []
                var closestToOldMandatoryGuidePoint = Double.infinity
                for _ in 0..<(150 * 60) {
                    let player = try XCTUnwrap(engine.player)
                    // The external controller receives physical telemetry only. It cannot
                    // read lap state, dense navigation, standings or the demo driver.
                    let input = controls.input(position: player.position, heading: player.heading)
                    engine.update(dt: 1.0 / 60, input: input)
                    let after = try XCTUnwrap(engine.player)
                    closestToOldMandatoryGuidePoint = min(closestToOldMandatoryGuidePoint,
                        after.position.distance(to: HouseholdScale.point(x: 0.82, y: 0.21)))
                    if after.passedCheckpoints > 0 && observedGates.last != after.passedCheckpoints {
                        observedGates.append(after.passedCheckpoints)
                    }
                    if after.completedLaps > 0 { break }
                }
                let player = try XCTUnwrap(engine.player)
                let context = "\(track.id), seed \(seed), position \(player.position), external target \(controls.targetIndex)"
                XCTAssertEqual(observedGates, [1, 2, 3], context)
                XCTAssertEqual(player.completedLaps, 1, context)
                XCTAssertEqual(player.passedCheckpoints, 0, context)
                XCTAssertFalse(player.missedCheckpoint, context)
                if track.id == "breakfast" {
                    // The former validator required entering an 82-Core circle here.
                    // This complete physical lap deliberately never enters that circle.
                    XCTAssertGreaterThan(closestToOldMandatoryGuidePoint, 82, context)
                }
            }
        }
    }

    private func collidingObstacle(at point: TMVector, on track: BreakfastTrack) -> String? {
        for obstacle in track.obstacles {
            let relative = (point - obstacle.center).rotated(by: -obstacle.rotation)
            let half = obstacle.size * 0.5
            let carRadius = 19.0
            if [.plate, .cup, .cereal].contains(obstacle.kind) {
                let expanded = half + TMVector(x: carRadius, y: carRadius)
                if TMVector(x: relative.x / expanded.x, y: relative.y / expanded.y).length < 1 { return obstacle.id }
            } else {
                let outside = TMVector(x: max(0, abs(relative.x) - half.x), y: max(0, abs(relative.y) - half.y))
                if outside.length < carRadius { return obstacle.id }
            }
        }
        return nil
    }

    /// These independently authored steering lines are physical test fixtures.
    /// Long straights and rounded corners deliberately omit many guide vertices.
    private func physicalDrivingLine(for trackID: String) -> [TMVector] {
        let meters: [(Double, Double)]
        switch trackID {
        case "breakfast":
            meters = [(0.42, 0.21), (0.80, 0.07), (1.10, 0.08), (1.25, 0.21), (1.64, 0.21),
                      (1.94, 0.22), (2.18, 0.39), (2.25, 0.62),
                      (2.08, 0.91), (1.20, 0.89), (0.65, 0.87), (0.35, 0.81), (0.18, 0.48), (0.25, 0.34)]
        case "unicorn-bedroom":
            meters = [(0.60, 1.96), (0.85, 1.98), (1.10, 1.90), (2.40, 1.90), (2.50, 2.12),
                      (2.50, 2.43), (2.50, 3.06), (2.93, 3.19), (3.15, 2.83), (3.15, 2.12),
                      (3.03, 1.39), (2.65, 0.94), (2.05, 0.59), (1.45, 0.31), (0.92, 0.16),
                      (0.64, 0.10), (0.43, 0.17), (0.40, 0.35), (0.40, 1.65), (0.43, 1.84)]
        case "garage-workshop":
            let authored = [(1.00, 3.78), (1.75, 3.78), (2.38, 3.56), (2.82, 3.11), (3.19, 2.56),
                            (3.18, 1.65), (3.12, 1.14), (2.79, 0.76), (2.40, 0.63), (0.67, 0.63),
                            (0.32, 0.63), (0.24, 0.83), (0.27, 1.14), (0.31, 1.83), (0.73, 2.21),
                            (1.31, 2.31), (1.71, 2.63), (1.50, 3.02), (0.87, 3.27), (0.72, 3.48)]
            return authored.map { GarageLayout.scenePoint(x: $0.0, y: $0.1) }
        default:
            preconditionFailure("Add a real driving fixture for the new circuit")
        }
        return meters.map { HouseholdScale.point(x: $0.0, y: $0.1) }
    }
}

private struct PhysicalLineFollower {
    let points: [TMVector]
    private(set) var targetIndex = 1

    mutating func input(position: TMVector, heading: Double) -> RaceInput {
        for _ in 0..<points.count {
            let previous = points[(targetIndex - 1 + points.count) % points.count]
            let target = points[targetIndex]
            let segment = target - previous
            let beyond = (position - target).dot(segment.normalized) > 0
            if position.distance(to: target) < 40 || beyond {
                targetIndex = (targetIndex + 1) % points.count
            } else { break }
        }
        let previous = points[(targetIndex - 1 + points.count) % points.count]
        let segment = points[targetIndex] - previous
        let fraction = min(1, max(0, (position - previous).dot(segment) / segment.lengthSquared))
        var target = previous + segment * fraction
        var remaining = 55.0
        var next = targetIndex
        for _ in 0..<points.count {
            let delta = points[next] - target
            if delta.length >= remaining {
                target += delta.normalized * remaining
                break
            }
            remaining -= delta.length
            target = points[next]
            next = (next + 1) % points.count
        }
        let direction = target - position
        let error = atan2(sin(atan2(direction.y, direction.x) - heading), cos(atan2(direction.y, direction.x) - heading))
        let steering = min(1, max(-1, error * 2.6))
        return RaceInput(steering: steering, throttle: max(0.22, 0.52 - abs(error) * 0.15), brake: abs(error) > 1.1)
    }
}
