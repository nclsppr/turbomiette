import XCTest
@testable import TurboMietteCore

final class TireSurfacesTests: XCTestCase {
    func testTireShadowSpreadsOnlyWithJumpAndReturnsToItsFootprint() {
        let ground = TireContactAppearance()
        XCTAssertEqual(ground.scale, SIMD3<Float>(0.72, 1, 0.52))
        XCTAssertEqual(ground.opacity, 1)
        // A paused apex and the descent must never compound the scale.
        for height in [0.5, 1, 1, 0.5, 0] {
            let contact = TireContactAppearance(jumpHeight: height)
            let spread: Float = height == 1 ? 1.38 : height == 0 ? 1 : 1.19
            XCTAssertEqual(contact.scale.x, ground.scale.x * spread, accuracy: 1e-6)
            XCTAssertEqual(contact.scale.y, 1)
            XCTAssertEqual(contact.scale.z, ground.scale.z * spread, accuracy: 1e-6)
            XCTAssertEqual(contact.opacity, 1 - Float(height) * 0.83, accuracy: 1e-6)
        }
        let rescue = TireContactAppearance(rescueLift: 0.18)
        XCTAssertEqual(rescue.scale, ground.scale)
        XCTAssertEqual(rescue.opacity, 0.8506, accuracy: 1e-6)
    }

    func testRearAxleCrossesEachSurfaceIndependently() {
        let tracks = BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track)
        for track in tracks {
            for patch in track.hazards {
                let forward = TMVector(x: 1, y: 0).rotated(by: patch.rotation)
                // Contact ends at the painted rim, inside the rectangular texture.
                let rim: Double
                switch patch.kind {
                case .ice: rim = 0.46
                case .jam, .coffee, .oil: rim = TrackHazard.spillRadius(angle: .pi / 2, oil: patch.kind == .oil)
                default: rim = 0.5
                }
                let edge = patch.center + TMVector(x: 0, y: -patch.size.y * rim).rotated(by: patch.rotation)
                // Straddle the long edge, then turn around the same rear axle.
                let a = track.rearTireSurfaces(at: edge + forward * 15.5, forward: forward)
                let b = track.rearTireSurfaces(at: edge - forward * 15.5, forward: -forward)
                let expected = SurfaceKind(rawValue: patch.kind.rawValue)
                XCTAssertEqual(a.left, expected, patch.id)
                let floor: SurfaceKind = track.id == "unicorn-bedroom" ? .wood : track.ground
                XCTAssertEqual(a.right, patch.kind == .ruler ? nil : floor, patch.id)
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
        let start = ice.center - TMVector(x: ice.size.x * 0.46, y: 0)
        let forward = TMVector(x: 1, y: 0)
        let entering = start + forward * 15.4
        XCTAssertEqual(track.surface(at: entering), .ice)
        XCTAssertEqual(track.rearTireSurfaces(at: entering, forward: forward).left, .snow)
        XCTAssertEqual(track.rearTireSurfaces(at: start + forward * 15.6, forward: forward).right, .ice)

        let lowerEdge = ice.center - TMVector(x: 0, y: ice.size.y * 0.46)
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

    func testSeauExpressDoesNotReadTheSidewallAsALongitudinalSlope() throws {
        let stage = try XCTUnwrap(SeasonChampionship.current.stages.first { $0.id == "seau-express" })
        let track = stage.track
        // Demo seed 42, frame 1133 at 60 Hz, rounded to Core units.
        let point = TMVector(x: 1432, y: 1446)
        let forward = TMVector(x: -0.6, y: 0.8)
        XCTAssertEqual(track.surface(at: point), .sand)
        XCTAssertGreaterThan(track.elevation(at: point + forward * 12), 16)
        XCTAssertEqual(track.chassisPitch(at: point, forward: forward), 0)
        XCTAssertEqual(track.chassisPitch(at: point, forward: -forward), 0)
    }

    func testCrossingEitherSideOfARampUsesTheSupportingPlane() {
        for track in BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track) {
            for zone in track.elevationZones {
                let along = TMVector(x: 1, y: 0).rotated(by: zone.rotation)
                let across = TMVector(x: -along.y, y: along.x)
                let grade = (zone.endHeight - zone.startHeight) / zone.size.x
                for side in [-1.0, 1.0] {
                    let edge = zone.center + across * (side * zone.size.y / 2)
                    let inside = edge - across * (side * 2)
                    let outside = edge + across * (side * 2)
                    let diagonal = along * 0.6 + across * 0.8
                    for forward in [across, diagonal, -diagonal] {
                        XCTAssertEqual(track.chassisPitch(at: outside, forward: forward), 0, accuracy: 1e-9, zone.id)
                        XCTAssertEqual(track.chassisPitch(at: inside, forward: forward),
                                       atan(grade * forward.dot(along)), accuracy: 1e-9, zone.id)
                    }
                }
            }
        }
    }

    func testChassisRidesOverEitherPlankSideWithoutMovingTheFloor() throws {
        let track = BreakfastTrack.sandboxSquare
        let zone = try XCTUnwrap(track.elevationZones.last)
        for side in [-1.0, 1.0] {
            let heading = TMVector(x: -0.6, y: -0.8 * side)
            var previous = 0.0
            for inset in -41...17 {
                let point = zone.center + TMVector(x: 0, y: side * (zone.size.y / 2 - Double(inset)))
                let contact = track.tirePlane(at: point, forward: heading)
                let pose = track.chassisPose(at: point, forward: heading, plane: contact)
                let floor = track.renderedFloorHeight(at: point)
                let body = floor + pose.lift
                XCTAssertEqual(floor, inset < 0 ? 0 : 0.18, accuracy: 1e-9)
                XCTAssertGreaterThanOrEqual(body, previous - 1e-9)
                XCTAssertLessThan(body - previous, 0.005)
                XCTAssertLessThan(abs(pose.pitch), 0.31)
                XCTAssertLessThan(abs(pose.bank), 0.31)
                if inset == -2 {
                    XCTAssertGreaterThan(body, 0.13)
                    XCTAssertGreaterThan(pose.pitch, 0.10)
                    XCTAssertLessThan(pose.bank * heading.y, 0)
                } else if inset <= -40 || inset >= 16 {
                    XCTAssertEqual(pose.lift, 0)
                    XCTAssertEqual(pose.bank, contact.bank)
                    XCTAssertEqual(pose.pitch, contact.pitch, accuracy: 1e-9)
                }
                previous = body
            }
        }
    }

    func testChassisStillSmoothsRampEntryAndCrest() throws {
        let track = BreakfastTrack.sandboxSquare
        let ascent = try XCTUnwrap(track.elevationZones.first)
        let forward = TMVector(x: 1, y: 0)
        let start = ascent.center - forward * (ascent.size.x / 2)
        let crest = ascent.center + forward * (ascent.size.x / 2)
        let halfGrade = (ascent.endHeight - ascent.startHeight) / ascent.size.x / 2
        XCTAssertEqual(track.chassisPitch(at: start, forward: forward), atan(halfGrade), accuracy: 1e-9)
        XCTAssertEqual(track.chassisPitch(at: crest - forward * 6, forward: forward), atan(halfGrade), accuracy: 1e-9)
        XCTAssertEqual(track.chassisPitch(at: crest, forward: forward), 0, accuracy: 1e-9)
        XCTAssertEqual(track.chassisPitch(at: crest + forward * 6, forward: forward), -atan(halfGrade), accuracy: 1e-9)
    }

    func testToastSupportsTheWheelsAtEntryAndReleasesThemBeforeTheApex() throws {
        let track = BreakfastTrack.standard
        let toast = try XCTUnwrap(track.hazards.first { $0.kind == .toast })
        let deck = HouseholdScale.world(meters: KitchenLayout.toastContactHeight)
        var camera = RaceCockpitCamera()
        for heading in [toast.rotation, toast.rotation + .pi, toast.rotation + .pi / 2, toast.rotation - .pi / 2] {
            let forward = TMVector(x: cos(heading), y: sin(heading))
            let side = abs(forward.rotated(by: -toast.rotation).y) > 0.5
            let edge = toast.center + forward * ((side ? toast.size.y : toast.size.x) / 2)
            for jump in [0.0, 0.28, 0.55, 0.85, 1.0] {
                var last: Double?
                for distance in -4...34 {
                    let point = edge + forward * Double(distance)
                    let pose = track.chassisPose(at: point, forward: forward, plane: (0, 0), jumpHeight: jump)
                    let support = track.renderedFloorHeight(at: point) + pose.lift
                    if let last { XCTAssertLessThan(abs(last - support), 0.006) }
                    if jump >= 0.55 || distance >= 31 { XCTAssertEqual(support, 0, accuracy: 1e-10) }
                    if jump == 0 && distance <= 0 { XCTAssertEqual(support, deck, accuracy: 1e-10) }
                    last = support
                    var driver = RacerState(id: "toast", driver: Driver.roster[0], playerIndex: 0,
                                            position: point, heading: heading)
                    driver.surface = track.surface(at: point - forward * 6)
                    driver.jumpHeight = jump
                    let eye = camera.update(racer: driver, track: track, dt: 1.0 / 60, reduceMotion: true)
                    XCTAssertEqual(eye.worldPosition.y, RaceCockpitCamera.eyeHeight + jump * 0.65 + support, accuracy: 1e-10)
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
