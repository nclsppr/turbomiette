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

    func testDirectionFollowsOneRealSegmentAndLeavesRoomForGateBadges() {
        for (width, height) in [(100.0, 58.0), (136, 78), (210, 110), (256, 176)] {
            var hidden = Set<String>()
            for track in courses {
                let map = MinimapFrame(track: track, guided: true)
                let view = map.projection(width: width, height: height)
                let gates = (track.checkpoints + [track.finishLine]).map { view.point($0.center) }
                let free = MinimapFrame(track: track, guided: false)
                XCTAssertNil(free.chevron(for: 0, in: free.projection(width: width, height: height)))
                XCTAssertNil(map.chevron(for: -1, in: view))
                XCTAssertNil(map.chevron(for: map.legs.count, in: view))
                for (index, leg) in map.legs.enumerated() {
                    let key = "\(track.artworkID):\(index)"
                    let path = leg.map(view.point)
                    let segments = zip(path, path.dropFirst()).filter { $0.distance(to: $1) >= 12 * view.unit }
                    let midpoints = segments.map { ($0 + $1) * 0.5 }.filter { point in
                        gates.allSatisfy { point.distance(to: $0) >= 35 * view.unit }
                    }
                    guard let mark = map.chevron(for: index, in: view) else {
                        XCTAssertTrue(midpoints.isEmpty, key)
                        hidden.insert(key)
                        continue
                    }
                    let back = (mark.left + mark.right) * 0.5
                    let center = (back + mark.tip) * 0.5
                    let axis = mark.tip - back
                    XCTAssertEqual(axis.length, 8 * view.unit, accuracy: 1e-7)
                    XCTAssertEqual(mark.left.distance(to: mark.right), 16 * view.unit, accuracy: 1e-7)
                    if !midpoints.isEmpty {
                        XCTAssertTrue(midpoints.contains { $0.distance(to: center) < 1e-7 }, key)
                    }
                    XCTAssertTrue(segments.contains { a, b in
                        let distance = (center - a).dot(axis.normalized)
                        return distance >= 5 * view.unit - 1e-7 &&
                            a.distance(to: b) - distance >= 5 * view.unit - 1e-7 &&
                            (a + (b - a).normalized * distance).distance(to: center) < 1e-7 &&
                            (b - a).normalized.dot(axis.normalized) > 0.999999
                    }, key)
                    // Measure the actual distance to each of the two strokes,
                    // independently of the projected extents used to place them.
                    for (i, gate) in gates.enumerated() {
                        let radius = (i == gates.count - 1 ? 12.5 : 11) + (i == index ? 7.5 : 2)
                        for end in [mark.left, mark.right] {
                            let line = end - mark.tip
                            let t = min(1, max(0, (gate - mark.tip).dot(line) / line.lengthSquared))
                            let nearest = mark.tip + line * t
                            XCTAssertGreaterThanOrEqual(nearest.distance(to: gate), (radius + 6) * view.unit - 1e-7, key)
                        }
                    }
                }
            }
            var expected: Set<String> = ["breakfast:3", "unicorn-bedroom:1", "garage-workshop:3"]
            if width == 100 { expected.insert("garage-workshop:2") }
            if width == 210 { expected.remove("breakfast:3") }
            XCTAssertEqual(hidden, expected, "\(width) × \(height)")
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
