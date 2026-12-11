import XCTest
@testable import TurboMietteCore

final class RaceCameraFramingTests: XCTestCase {
    func testSoloDoesNotZoomOutForAnAheadOrBehindRival() {
        XCTAssertEqual(RaceCameraFraming.requiredHeight(subjects: [TMVector(x: 2300, y: 1500)], center: TMVector(x: 2300, y: 1500), aspectRatio: 1.6), 840)
    }

    func testSeparatedLocalPlayersFitInsideClearAreaAcrossLandscapeSizes() {
        let players = [TMVector(x: 80, y: 80), TMVector(x: 2320, y: 1520)]
        let center = TMVector(x: 1200, y: 800)
        for aspect in [1.25, 1.5, 1.78, 2.17] {
            let height = RaceCameraFraming.requiredHeight(subjects: players, center: center, aspectRatio: aspect)
            XCTAssertGreaterThan(height, 840)
            let viewport = RaceCameraFraming.viewport(height: height, aspectRatio: aspect)
            for player in players {
                XCTAssertLessThan(abs(player.x - center.x), viewport.x * RaceCameraFraming.horizontalSafeFraction / 2)
                XCTAssertLessThan(abs(player.y - center.y), viewport.y * RaceCameraFraming.verticalSafeFraction / 2)
            }
        }
    }

    func testZoomExpandsBeforeEitherCarCanLeaveFrameAndReturnsGradually() {
        let wide = RaceCameraFraming.advance(current: 840, target: 2000, dt: 1.0 / 60, reduceMotion: false)
        XCTAssertEqual(wide, 2000)
        let reunion = RaceCameraFraming.advance(current: wide, target: 840, dt: 1.0 / 60, reduceMotion: false)
        XCTAssertGreaterThan(reunion, 1900)
        XCTAssertLessThan(reunion, wide)
        XCTAssertEqual(RaceCameraFraming.advance(current: wide, target: 840, dt: 1.0 / 60, reduceMotion: true), 840)
    }

    func testTogetherPlayersKeepReadableCloseZoom() {
        let players = [TMVector(x: 700, y: 700), TMVector(x: 830, y: 770)]
        XCTAssertEqual(RaceCameraFraming.requiredHeight(subjects: players, center: TMVector(x: 765, y: 735), aspectRatio: 1.5), 840)
    }

    func testDuelIncludesBedAndFloorHeightInItsVisibleBounds() {
        let center = TMVector(x: 1200, y: 900)
        let bed = RaceCameraFraming.projectedPosition(TMVector(x: 850, y: 1260), elevation: 300, cameraElevation: 150)
        let floor = RaceCameraFraming.projectedPosition(TMVector(x: 1550, y: 540), elevation: 0, cameraElevation: 150)
        let height = RaceCameraFraming.requiredHeight(subjects: [bed, floor], center: center, aspectRatio: 1.5)
        let viewport = RaceCameraFraming.viewport(height: height, aspectRatio: 1.5)
        XCTAssertGreaterThan(bed.y, 1260)
        XCTAssertLessThan(floor.y, 540)
        for player in [bed, floor] {
            XCTAssertLessThan(abs(player.y - center.y), viewport.y * RaceCameraFraming.verticalSafeFraction / 2)
        }
    }
}
