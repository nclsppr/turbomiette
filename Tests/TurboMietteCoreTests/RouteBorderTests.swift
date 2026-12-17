import XCTest
@testable import TurboMietteCore

final class RouteBorderTests: XCTestCase {
    private let layouts = BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track)

    func testBorderFollowsTheLiveLayoutAndSharesEveryCut() {
        XCTAssertEqual(BreakfastTrack.allCircuits.map(\.borderStyle), [.straw, .yarn, .chalk, .sand, .earth, .snow])
        for track in layouts {
            var doodles = Set<Int>()
            track.forEachDoodle { a, _ in doodles.insert(a.piece) }
            var count = 0, length = 0.0, widths = [Double]()
            var first: RouteBorderPoint?, previous: RouteBorderPoint?
            func checkPiece() {
                guard let first, let previous else { return }
                // A complete loop needs neither a taper nor an end cap.
                XCTAssertTrue(first == previous || (first.startsPiece && previous.endsPiece), track.artworkID)
            }
            track.forEachRouteBorder { a, b in
                count += 1
                XCTAssertEqual(a.piece, b.piece)
                if let previous, a.piece == previous.piece {
                    XCTAssertEqual(a, previous, track.artworkID)
                } else {
                    checkPiece()
                    XCTAssertGreaterThan(a.piece, previous?.piece ?? -1)
                    first = a
                }
                previous = b
                guard !doodles.contains(a.piece) else { return }
                length += a.center.distance(to: b.center)
                if !a.startsPiece { widths.append(a.halfWidth) }
                let distance = track.route.indices.map { i in
                    let delta = a.center - track.route[i]
                    let leg = track.route[(i + 1) % track.route.count] - track.route[i]
                    return (delta - leg * clamped(delta.dot(leg) / leg.lengthSquared, 0, 1)).length
                }.min()!
                XCTAssertTrue((0.2...0.5).contains(distance / track.roadWidth), track.artworkID)
                if track.borderStyle == .straw {
                    XCTAssertTrue(a.startsPiece && b.endsPiece)
                    XCTAssertEqual(a.across, b.across)
                    XCTAssertEqual(a.across.dot(b.center - a.center), 0, accuracy: 1e-8)
                    XCTAssertEqual(a.halfWidth, HouseholdScale.core(meters: 0.0035))
                } else {
                    // Dense, smoothly turning cuts even in the Square's hairpin.
                    XCTAssertGreaterThan(a.across.dot(b.across), cos(20 * Double.pi / 180), track.artworkID)
                }
            }
            checkPiece()
            if track.borderStyle != .straw {
                XCTAssertGreaterThan(widths.max()! / widths.min()!, track.borderStyle == .yarn ? 1.05 : 1.4)
            }
            XCTAssertGreaterThan(length, 1.3 * track.routeLength, track.artworkID)
            XCTAssertLessThan(count, 1000)
        }
    }

    func testBothBanksStayOnTheDeckAndClearOfHazards() {
        for track in layouts {
            track.forEachRouteBorder { a, b in
                let right = a.position(-1), left = a.position(1)
                // WASM sends each centre and its 3D vector to the left bank.
                let reflected = 2 * track.elevation(at: a.center) - track.elevation(at: left)
                XCTAssertEqual(track.elevation(at: right), reflected, accuracy: 0.5, track.artworkID)
                for step in 0...8 {
                    let t = Double(step) / 8
                    let p = right + (b.position(-1) - right) * t
                    let q = left + (b.position(1) - left) * t
                    XCTAssertTrue(track.decorationFits([p, (p + q) / 2, q]), track.artworkID)
                }
            }
        }
    }

    func testStrokesNeverFoldOrCrossOtherStrokesAndCards() {
        // A separating edge of either convex polygon suffices. Shared edges
        // are expected within a stroke, whereas cards need a 6 mm margin.
        func separates(_ p: [TMVector], _ q: [TMVector], _ gap: Double) -> Bool {
            p.indices.contains { i in
                let edge = (p[(i + 1) % p.count] - p[i]).normalized
                let normal = TMVector(x: -edge.y, y: edge.x)
                return q.allSatisfy { ($0 - p[i]).dot(normal) <= 1e-7 - gap }
            }
        }
        for track in layouts {
            var patches = [(points: [TMVector], radius: Double, gap: Double)]()
            track.forEachRaceCard { card in
                card.forEachPatch { points, layer in
                    guard layer != .chevron else { return }
                    let radius = points.map { $0.distance(to: points[0]) }.max()!
                    patches.append((points, radius, HouseholdScale.core(meters: 0.006)))
                }
            }
            track.forEachRouteBorder { a, b in
                let p = [a.position(-1), b.position(-1), b.position(1), a.position(1)]
                for i in p.indices {
                    let u = p[(i + 1) % 4] - p[i], v = p[(i + 2) % 4] - p[i]
                    XCTAssertGreaterThan(u.x * v.y - u.y * v.x, 0, track.artworkID)
                }
                let radius = p.map { $0.distance(to: p[0]) }.max()!
                for (q, size, gap) in patches {
                    let reach = radius + size + gap
                    guard (q[0] - p[0]).lengthSquared <= reach * reach else { continue }
                    XCTAssertTrue(separates(p, q, gap) || separates(q, p, gap), track.artworkID)
                }
                patches.append((p, radius, 0))
            }
        }
    }
}
