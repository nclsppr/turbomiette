import XCTest
@testable import TurboMietteCore

final class RouteTapeTests: XCTestCase {
    private let stages = SeasonChampionship.current.stages.map(\.track)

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
