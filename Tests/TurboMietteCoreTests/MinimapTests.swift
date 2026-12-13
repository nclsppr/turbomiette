import XCTest
@testable import TurboMietteCore

final class MinimapTests: XCTestCase {
    private var courses: [BreakfastTrack] {
        BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track)
    }

    func testHighlightedLegsVisitEveryBendAndEndAtTheGateProjections() {
        XCTAssertEqual(courses.count, 9)
        for track in courses {
            let legs = MinimapFrame(track: track, guided: true).legs
            XCTAssertEqual(legs.count, track.checkpoints.count + 1)
            XCTAssertEqual(legs.first?.first, track.route.first)
            XCTAssertEqual(legs.last?.last, track.route.first)
            let targets = track.checkpointRouteDistances + [track.routeLength]
            var length = 0.0
            for (index, leg) in legs.enumerated() {
                if index > 0 { XCTAssertEqual(leg.first, legs[index - 1].last) }
                for (a, b) in zip(leg, leg.dropFirst()) {
                    XCTAssertGreaterThan(a.distance(to: b), 1e-8, track.artworkID)
                    length += a.distance(to: b)
                }
                XCTAssertEqual(length, targets[index], accuracy: 1e-7, track.artworkID)
            }
            let points = legs.flatMap { $0 }
            XCTAssertTrue(track.route.allSatisfy(points.contains), track.artworkID)
            XCTAssertTrue(MinimapFrame(track: track, guided: false).legs.isEmpty)
        }
    }

    func testOnlyVehicleMarkersCanPinToTheRimOnPhonesAndTV() {
        for track in courses {
            for guided in [true, false] {
                let map = MinimapFrame(track: track, guided: guided)
                for (width, height) in [(100.0, 58.0), (136, 78), (210, 110), (256, 176)] {
                    let view = map.projection(width: width, height: height)
                    XCTAssertGreaterThanOrEqual(view.unit * 21, 8)
                    let gates = track.checkpoints + [track.finishLine]
                    for p in track.route + gates.map(\.center) {
                        XCTAssertEqual(view.point(p), view.marker(p, player: true), track.artworkID)
                    }
                    for x in [-100, 0, track.size.x, track.size.x + 100] {
                        for y in [-100, 0, track.size.y, track.size.y + 100] {
                            for player in [true, false] {
                                let p = view.marker(TMVector(x: x, y: y), player: player)
                                let radius = (player ? 16.5 : 6.5) * view.unit
                                XCTAssertTrue((radius...width - radius).contains(p.x))
                                XCTAssertTrue((radius...height - radius).contains(p.y))
                            }
                        }
                    }
                }
            }
        }
    }
}
