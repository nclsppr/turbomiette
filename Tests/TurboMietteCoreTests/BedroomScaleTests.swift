import XCTest
@testable import TurboMietteCore

final class BedroomScaleTests: XCTestCase {
    private let layout = UnicornBedroomLayout.self
    private func metres(_ units: Double) -> Double { HouseholdScale.meters(core: units) }

    func testBedroomContainsACompleteSleepableChildBedAndAdultSizedRoom() {
        XCTAssertEqual(metres(layout.roomSize.x), 3.4, accuracy: 0.001)
        XCTAssertEqual(metres(layout.roomSize.y), 3.8, accuracy: 0.001)
        XCTAssertEqual(metres(layout.wallHeight), 2.4, accuracy: 0.001)
        XCTAssertEqual(metres(layout.bed.size.x), 0.90, accuracy: 0.001)
        XCTAssertEqual(metres(layout.bed.size.y), 2.00, accuracy: 0.001)
        XCTAssertEqual(metres(layout.bed.startHeight), 0.50, accuracy: 0.001)
        XCTAssertEqual(layout.bedFrameTop + layout.mattressThickness, layout.bed.startHeight, accuracy: 0.001)
        XCTAssertGreaterThan(layout.bedFrameBottom, HouseholdScale.core(meters: 0.25))
        XCTAssertLessThan(layout.bedFrameBottom, layout.bedFrameTop)
        for x in [-0.5, 0.5] {
            for y in [-0.5, 0.5] {
                let corner = layout.bed.center + TMVector(x: layout.bed.size.x * x, y: layout.bed.size.y * y)
                XCTAssertGreaterThan(corner.x, 0)
                XCTAssertLessThan(corner.x, layout.roomSize.x)
                XCTAssertGreaterThan(corner.y, 0)
                XCTAssertLessThan(corner.y, layout.roomSize.y)
            }
        }
        XCTAssertEqual(metres(layout.pillowSize.x), 0.60, accuracy: 0.001)
        XCTAssertEqual(metres(layout.pillowSize.y), 0.40, accuracy: 0.001)
        XCTAssertTrue(layout.bed.contains(layout.pillowCenter))
        let footY = layout.bed.center.y - layout.bed.size.y / 2
        for position in BreakfastTrack.unicornBedroom.route where layout.bed.contains(position) {
            // Cars use the lowest 40 cm of the 2 m mattress, leaving the
            // pillow, torso and leg space recognizable and unobstructed.
            XCTAssertLessThanOrEqual(metres(position.y - footY), 0.40)
            XCTAssertGreaterThan(metres(position.distance(to: layout.pillowCenter)), 1.0)
        }
    }

    func testBothToyRampsMeetTheMattressAndFloorWithoutAnUnsupportedStep() {
        let track = BreakfastTrack.unicornBedroom
        for ramp in [layout.downhill, layout.uphill] {
            XCTAssertEqual(metres(ramp.size.x), 1.30, accuracy: 0.001)
            XCTAssertEqual(metres(ramp.size.y), 0.18, accuracy: 0.001)
            XCTAssertLessThan(atan(abs(ramp.startHeight - ramp.endHeight) / ramp.size.x), 22.0 * .pi / 180)
            let start = ramp.center + TMVector(x: -ramp.size.x / 2, y: 0).rotated(by: ramp.rotation)
            let end = ramp.center + TMVector(x: ramp.size.x / 2, y: 0).rotated(by: ramp.rotation)
            XCTAssertEqual(track.elevation(at: start), layout.bed.startHeight, accuracy: 0.001)
            XCTAssertEqual(track.elevation(at: end), 0, accuracy: 0.001)
            for index in 0...100 {
                let t = Double(index) / 100
                let position = start + (end - start) * t
                XCTAssertTrue(track.isSupported(position))
                XCTAssertEqual(track.elevation(at: position), layout.bed.startHeight * (1 - t), accuracy: 0.001)
            }
            let intoBed = start - (end - start).normalized * 1
            let ontoFloor = end + (end - start).normalized * 1
            XCTAssertEqual(track.elevation(at: intoBed), layout.bed.startHeight, accuracy: 0.001)
            XCTAssertEqual(track.elevation(at: ontoFloor), 0, accuracy: 0.001)
        }
    }

    func testDollhouseHasToyProportionsAndARealClearDriveThroughOpening() {
        XCTAssertEqual(metres(layout.houseSize.x), 0.60, accuracy: 0.001)
        XCTAssertEqual(metres(layout.houseSize.y), 0.36, accuracy: 0.001)
        XCTAssertEqual(metres(layout.roofHeight), 0.60, accuracy: 0.001)
        XCTAssertEqual(metres(layout.passageWidth), 0.14, accuracy: 0.001)
        XCTAssertEqual(metres(layout.passageHeight), 0.18, accuracy: 0.001)
        // A 5 cm tall toy vehicle has 13 cm of overhead clearance.
        XCTAssertGreaterThanOrEqual(metres(layout.passageHeight) - 0.05, 0.12)
        let rooms = layout.obstacles.filter { $0.kind == .dollHouseWall }.sorted { $0.center.x < $1.center.x }
        XCTAssertEqual(rooms.count, 2)
        let leftEdge = rooms[0].center.x + rooms[0].size.x / 2
        let rightEdge = rooms[1].center.x - rooms[1].size.x / 2
        XCTAssertEqual(rightEdge - leftEdge, layout.passageWidth, accuracy: 0.001)
        let collisionRadius = 19.0
        for side in [-1.0, 1.0] {
            let wheelLine = layout.houseCenter + TMVector(x: side * collisionRadius, y: 0)
            XCTAssertGreaterThan(wheelLine.x - leftEdge, collisionRadius)
            XCTAssertGreaterThan(rightEdge - wheelLine.x, collisionRadius)
        }
        XCTAssertTrue(layout.isInsideHouse(layout.houseCenter))
        let exit = layout.houseCenter + TMVector(x: 0, y: layout.houseSize.y / 2 + 1)
        XCTAssertFalse(layout.isInsideHouse(exit))
        XCTAssertTrue(layout.isUnderProjectedRoof(exit), "The hidden car must retain its marker just beyond the opaque rear eave.")
        let clearExit = exit + TMVector(x: 0, y: HouseholdScale.core(meters: 0.30))
        XCTAssertFalse(layout.isUnderProjectedRoof(clearExit))
    }

    func testFastDuelRoundsTheBedAndEntersBothRampsWithoutRecovery() {
        // The fast first car used to orbit the first mattress checkpoint; an
        // earlier route also trapped a car against the return ramp's toe rail.
        let engine = RaceEngine(player: Driver.roster[0], secondPlayer: Driver.roster[1],
                                difficulty: .spicy, seed: 1, track: .unicornBedroom)
        let first = engine.racers[0].id, second = engine.racers[1].id
        for _ in 0..<Int(120 * 60) {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: first), secondInput: engine.demoInput(for: second))
            if engine.phase == .roundOver { break }
        }
        XCTAssertEqual(engine.phase, .roundOver)
        for racer in engine.racers where racer.isHuman {
            XCTAssertEqual(racer.completedLaps, 3)
            XCTAssertTrue(racer.isFinished)
            XCTAssertEqual(engine.recoveryCount(for: racer.id), 0)
            XCTAssertFalse(engine.results.first { $0.racerID == racer.id }?.isDNF ?? true)
        }
    }

    func testOrdinaryBooksBlocksAndPlushKeepTheirRealHouseholdSizes() {
        for obstacle in layout.obstacles {
            switch obstacle.kind {
            case .bookStack:
                XCTAssertEqual(metres(obstacle.size.x), 0.22, accuracy: 0.001)
                XCTAssertEqual(metres(obstacle.size.y), 0.18, accuracy: 0.001)
            case .toyBlock:
                XCTAssertTrue((0.03...0.05).contains(metres(obstacle.size.x)))
                XCTAssertTrue((0.03...0.05).contains(metres(obstacle.size.y)))
            case .plush:
                XCTAssertTrue((0.25...0.35).contains(metres(obstacle.size.x)))
            default: break
            }
        }
        XCTAssertEqual(metres(layout.wardrobeHeight), 1.80, accuracy: 0.001)
        XCTAssertEqual(metres(layout.wardrobeSize.x), 0.80, accuracy: 0.001)
    }
}
