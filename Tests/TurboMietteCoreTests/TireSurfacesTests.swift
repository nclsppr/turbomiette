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

    func testEachWheelSitsOnTheRampEvenWhenCrossingItSideways() {
        for track in BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track) {
            for zone in track.elevationZones {
                for angle in [0, 0.48, .pi / 2, .pi, -2.1] {
                    let forward = TMVector(x: 1, y: 0).rotated(by: zone.rotation + angle)
                    let right = TMVector(x: forward.y, y: -forward.x)
                    let plane = track.tirePlane(at: zone.center, forward: forward)
                    XCTAssertEqual(track.chassisPitch(at: zone.center, forward: forward),
                                   plane.pitch, accuracy: 1e-9, zone.id)
                    // Rotate the actual four pivots from the car frame into
                    // the track frame and compare with the authored heights.
                    for x in [-15.5, 15.5] {
                        for z in [-14.8, 14.8] {
                            let y = -z * sin(plane.bank)
                            let reach = x * cos(plane.pitch) - y * sin(plane.pitch)
                            let rise = x * sin(plane.pitch) + y * cos(plane.pitch)
                            let p = zone.center + forward * reach + right * (z * cos(plane.bank))
                            XCTAssertEqual(zone.elevation(at: p) - zone.elevation(at: zone.center),
                                           rise, accuracy: 1e-9, zone.id)
                        }
                    }
                }
            }
        }
    }

    func testKitchenHeightFollowsCurrentPositionAtBothEdges() {
        let kitchen = BreakfastTrack.standard
        for patch in kitchen.hazards where patch.kind == .toast || patch.kind == .ruler {
            let axis = TMVector(x: 1, y: 0).rotated(by: patch.rotation)
            let height = patch.kind == .toast ? KitchenLayout.toastContactHeight : KitchenLayout.rulerContactHeight
            for direction in [axis, -axis] {
                let edge = patch.center + direction * (patch.size.x / 2)
                XCTAssertEqual(kitchen.renderedFloorHeight(at: edge - direction * 0.1), HouseholdScale.world(meters: height))
                XCTAssertEqual(kitchen.renderedFloorHeight(at: edge + direction * 0.1), 0)
            }
        }
    }
}
