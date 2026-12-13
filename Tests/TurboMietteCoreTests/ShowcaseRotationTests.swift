import XCTest
@testable import TurboMietteCore

final class ShowcaseRotationTests: XCTestCase {
    func testAutomaticTourPausesAtStartAndStopsExactlyAtItsOriginalAngle() {
        var rotation = ShowcaseRotation(automatic: true)
        for dt in [0, -1, Double.nan, .infinity, 42, 0.1, 0.1, 0.1, 0.05] {
            rotation.advance(dt: dt)
        }
        XCTAssertEqual(rotation.turns, 0, accuracy: 1e-12)
        for _ in 0..<32 { rotation.advance(dt: 0.1) }
        XCTAssertEqual(rotation.turns, 0.5, accuracy: 1e-12)
        XCTAssertTrue(rotation.isPlaying)
        for _ in 0..<33 { rotation.advance(dt: 0.1) }
        XCTAssertFalse(rotation.isPlaying)
        XCTAssertEqual(rotation.turns, 0)
        rotation.advance(dt: 0.1)
        XCTAssertEqual(rotation.turns, 0)
    }

    func testReducedMotionStillAllowsEightViewsInEitherDirection() {
        var rotation = ShowcaseRotation(automatic: false)
        for _ in 0..<100 { rotation.advance(dt: 0.1) }
        XCTAssertEqual(rotation.turns, 0)
        for sign in [-1, 1] {
            for step in 1...8 {
                rotation.step(right: sign > 0)
                rotation.advance(dt: 0.1)
                XCTAssertEqual(rotation.degrees, (360 + sign * step * 45) % 360)
                XCTAssertFalse(rotation.isPlaying)
            }
        }
    }

    func testDragCancelsAnimationWithoutJumpingAndScalesWithWidth() {
        for width in [165.0, 320, 672, 980] {
            var rotation = ShowcaseRotation(automatic: true)
            for _ in 0..<16 { rotation.advance(dt: 0.1) }
            let initial = rotation.turns
            XCTAssertGreaterThan(initial, 0)
            rotation.drag(delta: width / 4, width: width)
            XCTAssertEqual(rotation.turns, initial + 0.25, accuracy: 1e-12)
            rotation.drag(delta: -2.5 * width, width: width)
            XCTAssertEqual(rotation.turns, initial + 0.75, accuracy: 1e-12)
            for _ in 0..<100 { rotation.advance(dt: 0.1) }
            XCTAssertEqual(rotation.turns, initial + 0.75, accuracy: 1e-12)
            rotation.step(right: true)
            rotation.step(right: true)
            XCTAssertEqual(rotation.turns, initial, accuracy: 1e-12)
        }
    }

    func testOnlyARealInputStopsTheTour() {
        var rotation = ShowcaseRotation(automatic: true)
        for width in [0, -1, Double.nan, .infinity] {
            rotation.drag(delta: 10, width: width)
        }
        for delta in [0, Double.nan, .infinity] {
            rotation.drag(delta: delta, width: 320)
        }
        XCTAssertTrue(rotation.isPlaying)
        rotation.step(right: false)
        XCTAssertFalse(rotation.isPlaying)
        for _ in 0..<60 { rotation.advance(dt: 0.1) }
        XCTAssertEqual(rotation.degrees, 315)
    }
}
