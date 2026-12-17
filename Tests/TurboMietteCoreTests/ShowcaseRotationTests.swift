import XCTest
@testable import TurboMietteCore

final class ShowcaseRotationTests: XCTestCase {
    func testCloseUpPausesTourWithoutRoundingThePoseAndSurvivesAngleReset() {
        var pose = ShowcaseRotation(automatic: true)
        for _ in 0..<24 { pose.advance(dt: 1.0 / 24) }
        let start = pose.turns
        XCTAssertGreaterThan(start, 0)
        XCTAssertFalse(pose.isCloseUp)
        XCTAssertEqual(pose.halfHeight(aspect: 4 / 3), 0.4)
        pose.toggleCloseUp()
        XCTAssertTrue(pose.isCloseUp)
        XCTAssertFalse(pose.isPlaying)
        pose.advance(dt: 1)
        XCTAssertEqual(pose.turns, start)
        pose.drag(delta: 96, width: 768)
        pose.step(right: true)
        XCTAssertEqual(pose.turns, start + 0.25, accuracy: 1e-12)
        pose.toggleCloseUp()
        XCTAssertFalse(pose.isCloseUp)
        XCTAssertEqual(pose.turns, start + 0.25, accuracy: 1e-12)
        pose.toggleCloseUp()
        pose.resetAngle()
        XCTAssertTrue(pose.isCloseUp)
        XCTAssertEqual(pose.restingDegrees, 0)
        XCTAssertFalse(ShowcaseRotation(automatic: false).isCloseUp)
    }

    func testCloseUpKeepsTheCrewInFrameAndSpeaksTheActualSide() {
        var pose = ShowcaseRotation(automatic: false)
        pose.toggleCloseUp()
        let views = ["Vue de face", "Trois quarts avant droit", "Profil droit", "Trois quarts arrière droit",
                     "Vue de dos", "Trois quarts arrière gauche", "Profil gauche", "Trois quarts avant gauche"]
        for view in views {
            XCTAssertEqual(ShowcaseRotation.viewName(at: pose.degrees, closeUp: true), view)
            pose.step(right: true)
        }
        XCTAssertEqual(ShowcaseRotation.viewName(at: 7, closeUp: true), views[0])
        XCTAssertEqual(ShowcaseRotation.viewName(at: 8, closeUp: true), views[1])
        for aspect: Float in [0.75, 1, 4 / 3, 1.6, 2] {
            let height = 2 * pose.halfHeight(aspect: aspect)
            XCTAssertEqual(height, max(0.34, 0.34 * 4 / 3 / aspect), accuracy: 0.0001)
        }
        for aspect: Float in [0, -1, .nan, .infinity] {
            XCTAssertEqual(pose.halfHeight(aspect: aspect), 0.17)
        }
        XCTAssertEqual(ShowcaseRotation.crewCenter(driverID: "papi"), [0.148, 0.240, 0])
        XCTAssertEqual(ShowcaseRotation.crewCenter(driverID: "malia"), [-0.025, 0.245, 0])
    }

    func testAnnouncedSidesFollowTheCameraAcrossStepsAndTheFrontSeam() {
        let views = [
            "Trois quarts avant droit", "Profil droit",
            "Trois quarts arrière droit", "Vue de dos",
            "Trois quarts arrière gauche", "Profil gauche",
            "Trois quarts avant gauche", "Vue de face"
        ]
        var rotation = ShowcaseRotation(automatic: false)
        for view in views {
            XCTAssertEqual(ShowcaseRotation.viewName(at: rotation.degrees), view)
            rotation.step(right: true)
        }
        XCTAssertEqual(ShowcaseRotation.viewName(at: -45), "Vue de face")
        XCTAssertEqual(ShowcaseRotation.viewName(at: 359), views[0])
        XCTAssertEqual(ShowcaseRotation.viewName(at: 19), views[0])
        XCTAssertEqual(ShowcaseRotation.viewName(at: 20), views[1])
    }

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
        XCTAssertEqual(rotation.restingDegrees, 0)
        for _ in 0..<100 { rotation.advance(dt: 0.1) }
        XCTAssertEqual(rotation.turns, 0)
        for sign in [-1, 1] {
            for step in 1...8 {
                rotation.step(right: sign > 0)
                rotation.advance(dt: 0.1)
                XCTAssertEqual(rotation.degrees, (360 + sign * step * 45) % 360)
                XCTAssertEqual(rotation.restingDegrees, rotation.degrees)
                XCTAssertFalse(rotation.isPlaying)
            }
        }
    }

    func testOnlySettledAnglesAreAnnounced() {
        for hz in [30, 60, 120] {
            var rotation = ShowcaseRotation(automatic: true)
            XCTAssertNil(rotation.restingDegrees)
            for _ in 0..<(hz * 7) {
                rotation.advance(dt: 1 / Double(hz))
                if rotation.isPlaying { XCTAssertNil(rotation.restingDegrees) }
            }
            XCTAssertEqual(rotation.restingDegrees, 0)
            rotation.step(right: false)
            XCTAssertEqual(rotation.restingDegrees, 315)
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
