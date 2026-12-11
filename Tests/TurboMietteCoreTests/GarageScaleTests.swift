import XCTest
@testable import TurboMietteCore

final class GarageScaleTests: XCTestCase {
    func testAdultFurnitureAndPocketCarShareOnePhysicalScale() throws {
        XCTAssertEqual(HouseholdScale.meters(world: 0.6), 0.075, accuracy: 0.000001)
        XCTAssertEqual(HouseholdScale.meters(core: BreakfastTrack.garageWorkshop.size.x), 3.8, accuracy: 0.000001)
        XCTAssertEqual(HouseholdScale.meters(core: BreakfastTrack.garageWorkshop.size.y), 4.6, accuracy: 0.000001)
        XCTAssertEqual(GarageLayout.benchHeight / 0.075, 12, accuracy: 0.01)
        XCTAssertGreaterThan(GarageLayout.bicycleWheelDiameter / 0.075, 8.5)
        XCTAssertEqual(GarageLayout.toolboxLength / 0.075, 6, accuracy: 0.01)
        let tire = try XCTUnwrap(BreakfastTrack.garageWorkshop.obstacles.first { $0.id == "spare-tire" })
        XCTAssertEqual(HouseholdScale.meters(core: tire.size.x), 0.62, accuracy: 0.000001)
        let shoe = try XCTUnwrap(BreakfastTrack.garageWorkshop.obstacles.first { $0.id == "dad-left-shoe" })
        XCTAssertEqual(HouseholdScale.meters(core: shoe.size.x), 0.28, accuracy: 0.000001)
    }

    func testGarageRouteIsSupportedClearOfSolidObjectsAndContinuousOverCable() {
        let track = BreakfastTrack.garageWorkshop
        var previousHeight = track.elevation(at: track.route[0])
        var highest = previousHeight
        var underBench = false
        for index in track.route.indices {
            let start = track.route[index], end = track.route[(index + 1) % track.route.count]
            let samples = max(1, Int(ceil(start.distance(to: end) / 4)))
            for sample in 0...samples {
                let point = start + (end - start) * (Double(sample) / Double(samples))
                XCTAssertTrue(track.isSupported(point), "Unsupported route segment \(index)")
                for obstacle in track.obstacles {
                    let local = (point - obstacle.center).rotated(by: -obstacle.rotation)
                    let half = obstacle.size / 2
                    let outside = TMVector(x: max(0, abs(local.x) - half.x), y: max(0, abs(local.y) - half.y))
                    XCTAssertGreaterThan(outside.length, 25, "Route clips \(obstacle.id) on segment \(index)")
                }
                let height = track.elevation(at: point)
                XCTAssertLessThan(abs(height - previousHeight), 2, "Cable bridge has an abrupt height change")
                previousHeight = height
                highest = max(highest, height)
                underBench = underBench || GarageLayout.isUnderBench(point)
            }
        }
        XCTAssertTrue(underBench)
        XCTAssertEqual(HouseholdScale.meters(core: highest), 0.04, accuracy: 0.0001)
        XCTAssertEqual(track.surface(at: GarageLayout.scenePoint(x: 3.18, y: 1.99)), .oil)
    }

    func testGarageHumanDrivesThreeLapsThroughAllSignatureSections() throws {
        let track = BreakfastTrack.garageWorkshop
        let engine = RaceEngine(player: Driver.roster[6], seed: 3, track: track)
        let id = try XCTUnwrap(engine.player?.id)
        var underBench = false, onBridge = false, onOil = false
        for _ in 0..<Int(240 * 60) {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: id))
            let position = try XCTUnwrap(engine.player?.position)
            underBench = underBench || GarageLayout.isUnderBench(position)
            onBridge = onBridge || track.elevation(at: position) > HouseholdScale.core(meters: 0.03)
            onOil = onOil || engine.player?.surface == .oil
            if engine.phase == .roundOver { break }
        }
        XCTAssertEqual(engine.phase, .roundOver)
        XCTAssertEqual(engine.player?.completedLaps, 3)
        XCTAssertTrue(underBench && onBridge && onOil)
        let result = try XCTUnwrap(engine.results.first { $0.racerID == id })
        XCTAssertFalse(result.isDNF)
        XCTAssertGreaterThan(try XCTUnwrap(result.finishTime), 30)
        XCTAssertLessThan(try XCTUnwrap(result.finishTime), 180)
    }

    func testGarageDuelWaitsForTheSecondLocalDriver() throws {
        let engine = RaceEngine(player: Driver.roster[6], secondPlayer: Driver.roster[7], seed: 3, track: .garageWorkshop)
        let first = engine.racers[0].id, second = engine.racers[1].id
        for _ in 0..<Int(190 * 60) {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: first), secondInput: RaceInput(throttle: 0))
            if engine.isFinished(for: first) { break }
        }
        XCTAssertTrue(engine.isFinished(for: first))
        XCTAssertFalse(engine.isFinished(for: second))
        XCTAssertEqual(engine.phase, .racing)
        for _ in 0..<Int(240 * 60) {
            engine.update(dt: 1.0 / 60, input: RaceInput(throttle: 0), secondInput: engine.demoInput(for: second))
            if engine.phase == .roundOver { break }
        }
        XCTAssertEqual(engine.phase, .roundOver)
        XCTAssertEqual(engine.racers[1].completedLaps, 3)
        XCTAssertFalse(try XCTUnwrap(engine.results.first { $0.racerID == second }).isDNF)
    }
}

extension GarageScaleTests {
    func testRoundGaragePropsClearTheirCornersButStillStopHeadOnImpacts() throws {
        let props = BreakfastTrack.garageWorkshop.obstacles
        for id in ["spare-tire", "paint-tin", "paint-tin-two"] {
            let obstacle = try XCTUnwrap(props.first { $0.id == id })
            let radius = obstacle.size.x / 2
            let corner = TMVector(x: -radius - 5, y: radius + 5)
            XCTAssertGreaterThan(corner.length, radius + 19)
            for mode in [RaceMode.championship, .freeLaps, .timeTrial] {
                XCTAssertFalse(hits(obstacle, offset: corner, mode: mode), "\(id) in \(mode)")
                XCTAssertTrue(hits(obstacle, offset: TMVector(x: -radius - 18, y: 0), mode: mode), "\(id) in \(mode)")
            }
        }
        let wheels = props.filter { $0.id.hasPrefix("bicycle-") }
        XCTAssertEqual(wheels.count, 2)
        XCTAssertTrue(wheels.allSatisfy { $0.footprint == .rectangle })
    }

    private func hits(_ obstacle: TrackObstacle, offset: TMVector, mode: RaceMode) -> Bool {
        func p(_ x: Double, _ y: Double) -> TMVector { TMVector(x: x, y: y) }
        // The first grid lane is 35 units below the route's starting point.
        let start = obstacle.center + offset + p(0, 35)
        let course = BreakfastTrack(id: "contact", name: "", subtitle: "", size: p(5000, 5000),
            route: [start, start + p(1000, 0), start + p(1000, 1000), start + p(0, 1000)],
            roadWidth: 250, obstacles: [obstacle], hazards: [], gaps: [])
        let engine = RaceEngine(player: Driver.roster[0], track: course, mode: mode)
        for _ in 0..<12 { engine.update(dt: 0.25) }
        engine.update(dt: 1.0 / 120)
        return engine.events.contains { $0.kind == .collision && $0.racerID == engine.player?.id }
    }
}
