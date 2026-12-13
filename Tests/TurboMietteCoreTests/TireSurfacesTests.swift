import XCTest
@testable import TurboMietteCore

final class TireSurfacesTests: XCTestCase {
    func testRearAxleCrossesEachSurfaceIndependently() {
        let tracks = BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track)
        for track in tracks {
            for patch in track.hazards {
                let forward = TMVector(x: 1, y: 0).rotated(by: patch.rotation)
                let edge = patch.center + TMVector(x: 0, y: -patch.size.y / 2).rotated(by: patch.rotation)
                // Straddle the long edge, then turn around the same rear axle.
                let a = track.rearTireSurfaces(at: edge + forward * 15.5, forward: forward)
                let b = track.rearTireSurfaces(at: edge - forward * 15.5, forward: -forward)
                let expected = SurfaceKind(rawValue: patch.kind.rawValue)
                XCTAssertEqual(a.left, expected, patch.id)
                XCTAssertEqual(a.right, patch.kind == .ruler ? nil : track.ground, patch.id)
                XCTAssertEqual(b.left, a.right, patch.id)
                XCTAssertEqual(b.right, a.left, patch.id)
            }
        }
    }

    func testClothStartsAtTheBedAndWoodResumesOnTheFloor() {
        let track = BreakfastTrack.unicornBedroom
        let bed = UnicornBedroomLayout.bed
        let edge = bed.center + TMVector(x: bed.size.x / 2, y: 0)
        let rear = track.rearTireSurfaces(at: edge, forward: TMVector(x: 0, y: 1))
        XCTAssertEqual(rear.left, .cloth)
        XCTAssertEqual(rear.right, .wood)
        XCTAssertEqual(track.surface(at: edge), .table)
    }

    func testWheelPivotsDecideWhenTheIceStarts() throws {
        let track = BreakfastTrack.christmasGarden
        let ice = try XCTUnwrap(track.hazards.first { $0.kind == .ice })
        let start = ice.center - TMVector(x: ice.size.x / 2, y: 0)
        let forward = TMVector(x: 1, y: 0)
        let entering = start + forward * 15.4
        XCTAssertEqual(track.surface(at: entering), .ice)
        XCTAssertEqual(track.rearTireSurfaces(at: entering, forward: forward).left, .snow)
        XCTAssertEqual(track.rearTireSurfaces(at: start + forward * 15.6, forward: forward).right, .ice)

        let lowerEdge = ice.center - TMVector(x: 0, y: ice.size.y / 2)
        XCTAssertEqual(track.rearTireSurfaces(at: lowerEdge - TMVector(x: 0, y: 14.9), forward: forward).left, .snow)
        XCTAssertEqual(track.rearTireSurfaces(at: lowerEdge - TMVector(x: 0, y: 14.7), forward: forward).left, .ice)
    }
}
