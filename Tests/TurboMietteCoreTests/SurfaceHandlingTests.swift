import XCTest
@testable import TurboMietteCore

final class SurfaceHandlingTests: XCTestCase {
    func testTakingTheOutsideLineMissesTheRugAndIce() {
        let bedroom = BreakfastTrack.unicornBedroom
        let garden = BreakfastTrack.christmasGarden
        let point = HouseholdScale.point(x:y:)
        XCTAssertEqual(bedroom.surface(at: point(2.05, 0.59)), .cloth)
        XCTAssertEqual(bedroom.surface(at: point(2.05, 0.54)), .table)
        XCTAssertEqual(garden.surface(at: point(3.02, 1.80)), .ice)
        XCTAssertEqual(garden.surface(at: point(3.08, 1.80)), .snow)
    }

    func testDryCornersOfPuddlesAreSafe() {
        for track in [BreakfastTrack.standard, .garageWorkshop] {
            for patch in track.hazards where [.jam, .coffee, .oil].contains(patch.kind) {
                let corner = (patch.size * 0.43).rotated(by: patch.rotation)
                XCTAssertEqual(track.surface(at: patch.center).rawValue, patch.kind.rawValue)
                XCTAssertEqual(track.surface(at: patch.center + corner), track.ground, patch.id)
            }
        }
    }

    // Same steering and throttle, changing only the floor under a real solo car.
    private func drive(_ surface: SurfaceKind, turn: Bool) -> RacerState {
        let course = BreakfastTrack(id: "floor", name: "", subtitle: "",
            size: TMVector(x: 5000, y: 4000),
            route: [.init(x: 900, y: 900), .init(x: 4000, y: 900), .init(x: 4000, y: 3000)],
            roadWidth: 200, obstacles: [], hazards: [], gaps: [], ground: surface)
        let race = RaceEngine(player: Driver.roster[0], difficulty: .spicy, track: course, mode: .timeTrial)
        for _ in 0..<20 { race.update(dt: 0.25) }
        for _ in 0..<24 { race.update(dt: 1.0 / 60, input: RaceInput(steering: turn ? 0.6 : 0)) }
        return race.racers[0]
    }

    func testIceIsFastInAStraightLineButLosesGripInATurn() {
        let ice = drive(.ice, turn: true), snow = drive(.snow, turn: true)
        XCTAssertGreaterThan(drive(.ice, turn: false).speed, drive(.snow, turn: false).speed * 1.10)
        XCTAssertLessThan(ice.speed, snow.speed)
        XCTAssertGreaterThan(ice.drift, snow.drift + 0.20)
    }

    func testKeepingWheelsInLineSavesSpeedOnLooseAndSlipperyGround() {
        for surface in [SurfaceKind.sand, .cloth, .ice, .coffee, .oil] {
            let straight = drive(surface, turn: false), crossed = drive(surface, turn: true)
            XCTAssertGreaterThan(straight.speed, crossed.speed + 3, surface.rawValue)
        }
        XCTAssertEqual(drive(.wood, turn: true).speed, drive(.wood, turn: false).speed, accuracy: 0.01)
        XCTAssertLessThan(drive(.cloth, turn: false).speed, drive(.table, turn: false).speed)
    }
}
