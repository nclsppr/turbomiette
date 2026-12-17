import XCTest
import TurboMietteCore

final class RouteBorderProfileTests: XCTestCase {
    func testSweepFitsTheClearedWidthAndHasNoDegenerateRows() {
        for track in BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track) {
            let profile = track.borderStyle.profile
            XCTAssertTrue((0...1).contains(profile.roughness))
            XCTAssertEqual(profile.rows.map(\.x).min(), -1)
            XCTAssertEqual(profile.rows.map(\.x).max(), 1)
            for (a, b) in zip(profile.rows, profile.rows.dropFirst()) {
                XCTAssertTrue(a.x != b.x || a.y != b.y, track.artworkID)
                // Straws and yarn wrap under themselves. Ground strokes
                // must always advance across the verge and face upwards.
                if track.borderStyle != .straw && track.borderStyle != .yarn {
                    XCTAssertGreaterThan(b.x, a.x, track.artworkID)
                }
            }
        }
    }

    func testHollowStrawAndCordCloseUnderneathAndRestOnTheDeck() throws {
        for track in [BreakfastTrack.standard, .unicornBedroom] {
            let rows = track.borderStyle.profile.rows
            let first = try XCTUnwrap(rows.first), last = try XCTUnwrap(rows.last)
            XCTAssertEqual(first.x, last.x)
            XCTAssertEqual(first.y, last.y)
            XCTAssertEqual(first.y, rows.map(\.y).min())
            // Oak is 0.004 below the race plane. The quilt and floor use
            // a different decoration lift from the table.
            let deck: Float = track.borderStyle == .straw ? -0.004 : 0
            XCTAssertEqual(first.y + track.decorationVertex(.zero).y, deck, accuracy: 1e-6)
            XCTAssertTrue(rows.contains { $0.color != $0.alternateColor })
        }
    }

    func testFingerGroovesHaveTwoBanksAndNeverSinkThroughTheGround() throws {
        for track in BreakfastTrack.outdoorCircuits {
            let rows = track.borderStyle.profile.rows
            let bed = try XCTUnwrap(rows.filter { abs($0.x) < 0.4 }.map(\.y).min())
            for side: Float in [-1, 1] {
                let bank = try XCTUnwrap(rows.filter { $0.x * side > 0.4 }.map(\.y).max())
                XCTAssertGreaterThan(bank, bed)
            }
            for row in rows {
                XCTAssertGreaterThan(track.decorationVertex(.zero).y + row.y, 0)
                XCTAssertEqual(row.color, row.alternateColor, "No alternating paint in a finger groove")
            }
        }
    }
}
