import XCTest
@testable import TurboMietteCore

final class RouteTapeTests: XCTestCase {
    private let stages = SeasonChampionship.current.stages.map(\.track)

    func testIndoorFinishKeepsTheOpeningAndSixDarkBands() {
        XCTAssertEqual((0..<3).map { GatePaint.colour(index: $0) }, [0xFFF035, 0x00DCEC, 0xFF329B])
        XCTAssertEqual(GatePaint.colour(index: 3, finish: true), 0xFFF035)
        let beam = FinishBeam()
        XCTAssertEqual(beam.positions.count, beam.normals.count)
        XCTAssertEqual(beam.indices.count, beam.finishes.count * 3)
        XCTAssertEqual(Set(beam.finishes), [0, 1])
        XCTAssertEqual(beam.finishes.count, 384) // two moulded boxes previously took 1,944
        let xs = beam.positions.map(\.x), ys = beam.positions.map(\.y), zs = beam.positions.map(\.z)
        XCTAssertEqual(xs.min(), -0.0495)
        XCTAssertEqual(xs.max(), 0.0495)
        XCTAssertEqual(ys.min(), -0.0375)
        XCTAssertEqual(ys.max(), 0.0375)
        XCTAssertEqual(zs.min(), -0.5)
        XCTAssertEqual(zs.max(), 0.5)
        var darkArea: Float = 0, topArea: Float = 0
        for (i, finish) in beam.finishes.enumerated() {
            let ids = beam.indices[(3*i)..<(3*i+3)].map { Int($0) }
            let a = beam.positions[ids[0]], b = beam.positions[ids[1]], c = beam.positions[ids[2]]
            let u = b - a, v = c - a
            let cross = SIMD3(u.y*v.z - u.z*v.y, u.z*v.x - u.x*v.z, u.x*v.y - u.y*v.x)
            for index in ids {
                let n = beam.normals[index]
                XCTAssertGreaterThan((cross * n).sum(), 0, "outward winding, no flat triangles")
                XCTAssertEqual((n * n).sum(), 1, accuracy: 1e-5)
            }
            guard min(a.y, b.y, c.y) > 0.037 else { continue }
            let center = (a.z + b.z + c.z) / 3
            let band = Int((center + 0.5) * 24) % 4
            XCTAssertEqual(finish, band == 1 || band == 2 ? 1 : 0)
            topArea += cross.y
            if finish == 1 { darkArea += cross.y }
        }
        XCTAssertEqual(darkArea / topArea, 0.5, accuracy: 1e-5)
    }

    func testBothVergesShareEveryCutAndCloseTheLapWithoutFolding() {
        for track in BreakfastTrack.allCircuits + stages {
            // Remove intentional breaks at obstacles, hazards and steps.
            let bare = BreakfastTrack(id: track.id, name: track.name, subtitle: "", size: track.size,
                                      route: track.route, roadWidth: track.roadWidth, obstacles: [], hazards: [],
                                      gaps: [], checkpoints: track.checkpoints, finishLine: track.finishLine)
            var strips = [[TMVector]]()
            let rhythm = track.id == "garage-workshop" ? 5 : 4
            bare.forEachTapeMark { points, mark in
                guard mark != .arrow else { return }
                XCTAssertEqual(mark, (strips.count / 2 / rhythm).isMultiple(of: 2) ? .first : .second)
                strips.append(points)
            }
            let length = HouseholdScale.core(meters: 0.035)
            let count = track.route.indices.reduce(0) { total, i in
                let distance = track.route[i].distance(to: track.route[(i + 1) % track.route.count])
                return total + 2 * Int((distance / length).rounded(.up))
            }
            XCTAssertEqual(strips.count, count, track.name)
            for (i, quad) in strips.enumerated() {
                let next = strips[(i + 2) % strips.count]
                XCTAssertEqual(quad[1], next[0], track.name)
                XCTAssertEqual(quad[2], next[3], track.name)
                let width = HouseholdScale.core(meters: 0.007)
                XCTAssertTrue((width * 0.85...width * 1.5).contains(quad[0].distance(to: quad[3])))
                // In the Square's short hairpin the unbounded inner cuts
                // would actually pass each other. Check both triangulations.
                for j in 0..<4 {
                    let a = quad[(j + 1) % 4] - quad[j], b = quad[(j + 2) % 4] - quad[j]
                    XCTAssertGreaterThan(a.x * b.y - a.y * b.x, 0, track.name)
                }
            }
        }
    }

    func testJoinedTapeLeavesClearanceAlongBothEdgesAndDoesNotOverlap() {
        // Separating axis test for convex, counterclockwise patches.
        // A shared cut is fine, any positive area in common is not.
        func separates(_ p: [TMVector], _ q: [TMVector]) -> Bool {
            p.indices.contains { i in
                let edge = p[(i + 1) % 4] - p[i]
                return q.allSatisfy { point in
                    let delta = point - p[i]
                    return edge.x * delta.y - edge.y * delta.x <= 0.000001
                }
            }
        }
        for track in BreakfastTrack.allCircuits + stages {
            var strips = [([TMVector], Double)]()
            track.forEachTapeMark { p, mark in
                guard mark != .arrow else { return }
                let radius = p.map { $0.distance(to: p[0]) }.max()!
                for (q, size) in strips where (p[0] - q[0]).lengthSquared <= (radius + size) * (radius + size) {
                    XCTAssertTrue(separates(p, q) || separates(q, p), track.name)
                }
                strips.append((p, radius))
                for step in 0...4 {
                    let t = Double(step) / 4
                    let a = p[0] * (1 - t) + p[1] * t, b = p[3] * (1 - t) + p[2] * t
                    XCTAssertTrue(track.decorationFits([a, (a + b) / 2, b]), track.name)
                }
            }
        }
    }

    func testEveryApproachFitsOnItsOwnSideOfTheGate() {
        var tested = 0
        for track in BreakfastTrack.allCircuits + stages {
            for gate in track.checkpoints + [track.finishLine] {
                let print = track.gateApproach(gate)
                XCTAssertEqual(SeasonGate(gate, track: track).approach, print)
                XCTAssertGreaterThan(print.distance - print.length / 2, 0.06) // outside the checker strip
                XCTAssertGreaterThan(print.length, 0)
                XCTAssertLessThan(print.width * 100, gate.width)
                let bed = track.id == "unicorn-bedroom" && gate == track.finishLine
                XCTAssertGreaterThan(print.lift, bed ? 0.04 : 0.018)
                let side = TMVector(x: -gate.forward.y, y: gate.forward.x)
                let origin = gate.center - gate.forward * (print.distance * 100)
                // Check the interior too. A ruler, oil patch or ramp could cross
                // an otherwise valid rectangle. Picnic cloth is a drivable deck.
                for x in -6...6 {
                    let center = origin + gate.forward * (Double(x) * print.length * 100 / 12)
                    for y in -4...4 {
                        let point = center + side * (Double(y) * print.width * 100 / 8)
                        XCTAssertTrue(track.isSupported(point), track.name)
                        XCTAssertEqual(track.elevation(at: point), track.elevation(at: gate.center), track.name)
                        XCTAssertTrue(track.decorationFits([point]) || track.surface(at: point) == .cloth, track.name)
                    }
                }
                tested += 1
            }
        }
        XCTAssertEqual(tested, 36)
    }

    func testGateGeometryFromBeforeTheApproachArtworkStillDecodes() throws {
        let old = Data(#"{"x":500,"y":300,"z":0,"dx":1,"dy":0,"width":120}"#.utf8)
        let gate = try JSONDecoder().decode(SeasonGate.self, from: old)
        XCTAssertNil(gate.approach)
        XCTAssertEqual(gate.width, 120)
    }

    func testSpecialTapeFollowsTheSurfaceAndLeavesHazardsExposed() {
        for track in stages {
            var first = 0, second = 0, arrows = 0
            track.forEachTapeMark { points, mark in
                XCTAssertEqual(points.count, 4)
                XCTAssertTrue(track.decorationFits(points))
                for point in points {
                    let vertex = track.decorationVertex(point, lift: mark.lift)
                    let deck = track.elevation(at: point)
                    XCTAssertEqual(Double(vertex.x), point.x / 100, accuracy: 0.00001)
                    XCTAssertEqual(Double(vertex.z), -point.y / 100, accuracy: 0.00001)
                    XCTAssertEqual(Double(vertex.y), (deck + 1.2 + mark.lift) / 100, accuracy: 0.00001)
                    XCTAssertFalse(track.hazards.contains { $0.contains(point) })
                }
                switch mark {
                case .first: first += 1
                case .second: second += 1
                case .arrow:
                    let center = points[arrows.isMultiple(of: 2) ? 3 : 0]
                    for gate in track.checkpoints + [track.finishLine] {
                        XCTAssertGreaterThanOrEqual(center.distance(to: gate.center), 155)
                    }
                    arrows += 1
                }
            }
            XCTAssertGreaterThan(first, 0)
            XCTAssertGreaterThan(second, 0)
            XCTAssertGreaterThan(arrows, 0)
            XCTAssertTrue(arrows.isMultiple(of: 2))
        }
    }

    func testRaisedWoodenSurfacesAreExcludedAtTheirActualHeight() {
        let raised = stages.filter { !$0.elevationZones.isEmpty }
        XCTAssertEqual(raised.count, 2)
        for track in raised {
            for zone in track.elevationZones {
                let height = track.elevation(at: zone.center)
                XCTAssertGreaterThan(height, 0)
                XCTAssertFalse(track.decorationFits([zone.center]))
                XCTAssertEqual(Double(track.decorationVertex(zone.center).y), (height + 1.2) / 100, accuracy: 0.00001)
            }
        }
    }

    func testCardEdgesAndTabsClearTheEntireRibbon() {
        // A corner-only test misses thin strips cutting right through a sheet.
        // Separate the actual convex patches on an edge normal of either one.
        let margin = HouseholdScale.core(meters: 0.006)
        func separated(_ a: [TMVector], _ b: [TMVector]) -> Bool {
            a.indices.contains { i in
                let edge = (a[(i + 1) % a.count] - a[i]).normalized
                let normal = TMVector(x: -edge.y, y: edge.x)
                let lhs = a.map { $0.dot(normal) }, rhs = b.map { $0.dot(normal) }
                return lhs.max()! + margin <= rhs.min()! || rhs.max()! + margin <= lhs.min()!
            }
        }
        for track in BreakfastTrack.allCircuits + stages {
            var tape = [[TMVector]]()
            track.forEachTapeMark { points, _ in tape.append(points) }
            var index = 0
            track.forEachRaceCard { card in
                let center = card.local(0, 0)
                card.forEachPatch { patch, layer in
                    guard layer != .chevron else { return }
                    XCTAssertFalse(tape.contains { !separated(patch, $0) && !separated($0, patch) },
                        "\(track.artworkID) #\(index) \(layer) at \(center)")
                }
                index += 1
            }
        }
    }

    func testCardsClearTheCrossingsIncludingBothFeet() {
        for track in BreakfastTrack.allCircuits + stages {
            track.forEachRaceCard { card in
                let center = card.local(0, 0)
                var radius = 0.0
                card.forEachPatch { points, _ in
                    XCTAssertTrue(track.decorationFits(points), track.name)
                    for point in points { radius = max(radius, point.distance(to: center)) }
                }
                // Check the whole card (including tape) against the closest
                // point on the actual span. Reserve 3 cm for the feet + 1 cm air.
                for gate in track.checkpoints + [track.finishLine] {
                    let side = TMVector(x: -gate.forward.y, y: gate.forward.x)
                    let lateral = (center - gate.center).dot(side)
                    let nearest = gate.center + side * min(gate.width / 2, max(-gate.width / 2, lateral))
                    XCTAssertGreaterThan(center.distance(to: nearest) - radius, HouseholdScale.core(meters: 0.04), track.name)
                    // In the forest a card missed the foot but covered part of
                    // the active arrow. Bound both prints by their half-diagonals.
                    let mark = track.gateApproach(gate)
                    let scale = HouseholdScale.coreUnitsPerWorldUnit
                    let arrow = gate.center - gate.forward * (mark.distance * scale)
                    let extent = TMVector(x: mark.length, y: mark.width).length * scale / 2
                    XCTAssertGreaterThan(center.distance(to: arrow), radius + extent, track.name)
                }
            }
        }
    }

    func testClassicCardsKeepTheirBakedAnchorsAndOnlyConflictsMove() {
        let expected: [String: [Int]] = [
            "breakfast": [], "unicorn-bedroom": [0, 18], "garage-workshop": [0, 12, 18],
            "sandbox-square": [0, 3, 9, 15, 18], "forest-picnic": [6, 12, 18], "christmas-garden": [0, 9, 21]
        ]
        var total = 0
        for track in BreakfastTrack.allCircuits {
            var changed = [Int]()
            track.forEachRaceCard { card in
                total += 1
                guard card.originalOrigin != card.local(0, 0) else { return }
                // Some drawings were baked on the second verge. Keep their
                // initial anchors even if a bend or a gate forces a shift.
                let index = track.route.indices.first { i in
                    let point = track.route[i]
                    let forward = (track.route[(i + 1) % track.route.count] - point).normalized
                    let side = TMVector(x: -forward.y, y: forward.x)
                    let offset = side * (track.roadWidth / 2 + HouseholdScale.core(meters: 0.071))
                    return card.originalOrigin == point + offset || card.originalOrigin == point - offset
                }
                if let index { changed.append(index) }
                else { XCTFail("Unknown baked card on \(track.name)") }
            }
            XCTAssertEqual(changed, expected[track.id], track.name)
        }
        XCTAssertEqual(total, 38)
    }

    func testOutdoorStencilsStayOnTheirOwnPaperAndOffTheTabs() {
        let counts = ["sandbox-square": 6, "forest-picnic": 5, "christmas-garden": 8]
        var silhouettes = Set<[Int]>()
        for track in BreakfastTrack.allCircuits + stages {
            var cards = 0
            let classic = track.specialStageID == nil
            let expected = classic ? counts[track.id, default: 0] : 0
            track.forEachRaceCard { card in
                let center = card.local(0, 0)
                let along = (card.local(0.001, 0) - center).normalized
                let across = (card.local(0, 0.001) - center).normalized
                var outline = [Int]()
                var area: Float = 0
                card.forEachOutdoorPrint(on: track) { quad in
                    XCTAssertEqual(quad.count, 4)
                    for (i, point) in quad.enumerated() {
                        let v = TMVector(x: Double(point.x) * 100, y: -Double(point.z) * 100) - center
                        let x = HouseholdScale.meters(core: v.dot(along)) * 1000
                        let y = HouseholdScale.meters(core: v.dot(across)) * 1000
                        XCTAssertLessThan(abs(x), 46) // tab starts at 50 mm
                        XCTAssertLessThan(abs(y), 42) // paper edge at 46 mm
                        XCTAssertEqual(point.y, track.decorationVertex(center, lift: 0.45).y, accuracy: 0.0001)
                        outline += [Int(x.rounded()), Int(y.rounded())]
                        let a = quad[(i+1) % 4] - point, b = quad[(i+2) % 4] - point
                        let up = a.z * b.x - a.x * b.z
                        XCTAssertGreaterThan(up, 0, "Keep all cuts convex and facing up")
                        if i.isMultiple(of: 2) { area += up / 2 }
                    }
                }
                XCTAssertEqual(outline.count, expected > 0 ? 32 : 0, track.name)
                guard !outline.isEmpty else { return }
                // Keep enough ink to read at a distance, including on shifted cards.
                XCTAssertGreaterThan(area, 0.11)
                silhouettes.insert(outline)
                cards += 1
            }
            XCTAssertEqual(cards, expected, track.name)
        }
        XCTAssertEqual(silhouettes.count, 3)
    }

    func testOnlySpecialCardsCarryTheDoubleChevron() {
        for track in BreakfastTrack.allCircuits + stages {
            var cards = 0
            track.forEachRaceCard { card in
                cards += 1
                var tabs = 0, arrows = 0, sheets = 0
                card.forEachPatch { points, layer in
                    XCTAssertEqual(points.count, 4)
                    switch layer {
                    case .paper:
                        sheets += 1
                        XCTAssertTrue(track.decorationFits(points))
                    case .tab: tabs += 1
                    case .chevron: arrows += 1
                    }
                }
                XCTAssertEqual(sheets, 1)
                XCTAssertEqual(tabs, 2)
                XCTAssertEqual(arrows, track.specialStageID == nil ? 0 : 4)
            }
            if track.specialStageID != nil { XCTAssertGreaterThan(cards, 0) }
        }
    }
}
