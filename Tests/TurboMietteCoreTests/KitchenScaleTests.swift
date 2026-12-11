import XCTest
@testable import TurboMietteCore

final class KitchenScaleTests: XCTestCase {
    func testKitchenFurnitureHasHumanDimensionsAndUsableAisle() {
        XCTAssertEqual(HouseholdScale.meters(core: BreakfastTrack.standard.size.x), 2.40, accuracy: 0.001)
        XCTAssertEqual(HouseholdScale.meters(core: BreakfastTrack.standard.size.y), 1.10, accuracy: 0.001)
        XCTAssertEqual(KitchenLayout.floorHeight, -600)
        XCTAssertEqual(KitchenLayout.chairCenters.count, 6)
        XCTAssertEqual(KitchenLayout.chairSeatHeight, 0.46)
        XCTAssertEqual(KitchenLayout.chairBackHeight, 0.85)
        XCTAssertEqual(KitchenLayout.fridgeHeight, 1.86)
        XCTAssertGreaterThan(KitchenLayout.rearAisleWidth, 0.80)
        XCTAssertEqual(HouseholdScale.meters(core: KitchenLayout.fridgeCenter.y) + KitchenLayout.fridgeDepth / 2,
                       KitchenLayout.backWallY, accuracy: 0.001)
        XCTAssertEqual(HouseholdScale.meters(core: KitchenLayout.cabinetCenter.y) + KitchenLayout.cabinetDepth / 2,
                       KitchenLayout.backWallY, accuracy: 0.001)
        // Adult furniture is far larger than a 7.5 cm die-cast car.
        XCTAssertGreaterThan(KitchenLayout.tableLength / 0.075, 30)
        XCTAssertGreaterThan(KitchenLayout.chairSeatWidth / 0.075, 5)
        XCTAssertGreaterThan(KitchenLayout.fridgeHeight / 0.075, 24)
    }

    func testSchoolRulersBridgeActualLeafGapAtBothCrossings() {
        let track = BreakfastTrack.standard
        let rulers = track.hazards.filter { $0.kind == .ruler }
        XCTAssertEqual(rulers.count, 2)
        for ruler in rulers {
            XCTAssertEqual(HouseholdScale.meters(core: ruler.size.x), 0.30, accuracy: 0.001)
            XCTAssertEqual(HouseholdScale.meters(core: ruler.size.y), 0.08, accuracy: 0.001)
            XCTAssertTrue(KitchenLayout.leafGap.contains(ruler.center))
            for dx in stride(from: -115.0, through: 115.0, by: 5) {
                XCTAssertTrue(track.isSupported(ruler.center + TMVector(x: dx, y: 0)))
            }
            XCTAssertFalse(track.isSupported(ruler.center + TMVector(x: 0, y: 45)))
        }
        XCTAssertFalse(track.isSupported(KitchenLayout.leafGap.center))
        XCTAssertTrue(track.route.allSatisfy(track.isSupported))
        for index in track.route.indices {
            let start = track.route[index], end = track.route[(index + 1) % track.route.count]
            for step in 0...100 {
                XCTAssertTrue(track.isSupported(start + (end - start) * (Double(step) / 100)), "Unsupported route segment \(index)")
            }
        }
    }

    func testBreakfastPropsMatchEverydaySizes() throws {
        let track = BreakfastTrack.standard
        let plate = try XCTUnwrap(track.obstacles.first { $0.id == "big-plate" })
        let spoon = try XCTUnwrap(track.obstacles.first { $0.id == "spoon" })
        let sugar = try XCTUnwrap(track.obstacles.first { $0.id == "sugar" })
        let toast = try XCTUnwrap(track.hazards.first { $0.kind == .toast })
        XCTAssertEqual(HouseholdScale.meters(core: plate.size.x), 0.26, accuracy: 0.001)
        XCTAssertEqual(HouseholdScale.meters(core: spoon.size.x), 0.17, accuracy: 0.001)
        XCTAssertEqual(HouseholdScale.meters(core: sugar.size.x), 0.022, accuracy: 0.001)
        XCTAssertEqual(HouseholdScale.meters(core: toast.size.x), 0.12, accuracy: 0.001)
    }

    func testFourRacersCanCompleteThreeLapsOnHumanScaleTable() {
        for seed: UInt64 in [3, 19, 71] {
            let engine = RaceEngine(player: Driver.roster[7], difficulty: .picnic, seed: seed, track: .standard)
            for _ in 0..<(240 * 60) {
                engine.update(dt: 1.0 / 60, input: engine.demoInput(for: "malia"))
                if engine.phase == .roundOver { break }
            }
            XCTAssertEqual(engine.phase, .roundOver, "seed \(seed)")
            XCTAssertEqual(engine.player?.completedLaps, 3, "seed \(seed)")
            XCTAssertEqual(engine.results.count, 4)
            XCTAssertFalse(engine.results.first(where: { $0.racerID == "malia" })?.isDNF ?? true)
            XCTAssertTrue(engine.racers.allSatisfy { $0.completedLaps == 3 }, "All racers must complete the route, seed \(seed): \(engine.racers.map { ($0.driver.id, $0.completedLaps, $0.progress) })")
        }
    }
}
