import XCTest
@testable import TurboMietteCore

final class RouteTapeTests: XCTestCase {
    private let stages = SeasonChampionship.current.stages.map(\.track)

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
