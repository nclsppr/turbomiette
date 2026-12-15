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

    private func driver(_ slot: Int?, heading: Double = 0) -> RacerState {
        RacerState(id: "test", driver: Driver.roster[0], playerIndex: slot, position: .zero, heading: heading)
    }

    func testLastDriverStaysInFrameUntilTheDuelCameraCatchesUp() {
        // Garage at the first finish. J2 is still more than half a solo screen away.
        let center = TMVector(x: 2179.64, y: 1289.25)
        let remaining = TMVector(x: 2032.76, y: 1817)
        for aspect in [0.75, 4.0 / 3, 16.0 / 9, 2.17] {
            let base = aspect < 1.1 ? 1150.0 : 840.0
            for offset in [remaining - center, TMVector(x: -1250, y: 0), TMVector(x: 300, y: -650)] {
                let point = center + offset
                let required = RaceCameraFraming.requiredHeight(subjects: [point], center: center,
                    aspectRatio: aspect, baseHeight: base, fitLastDriver: true)
                for reduced in [true, false] {
                    let height = RaceCameraFraming.advance(current: 1856, target: required, dt: 0.25, reduceMotion: reduced)
                    let size = RaceCameraFraming.viewport(height: height, aspectRatio: aspect)
                    XCTAssertLessThan(abs(offset.x), size.x * RaceCameraFraming.horizontalSafeFraction / 2)
                    XCTAssertLessThan(abs(offset.y), size.y * RaceCameraFraming.verticalSafeFraction / 2)
                }
                XCTAssertEqual(RaceCameraFraming.requiredHeight(subjects: [point], center: point,
                    aspectRatio: aspect, baseHeight: base, fitLastDriver: true), base)
                XCTAssertEqual(RaceCameraFraming.requiredHeight(subjects: [point], center: center,
                    aspectRatio: aspect, baseHeight: base), base, "solo")
            }
        }
    }

    func testLastDriverExcludesSpectatorsAndKeepsEitherHumanSeat() {
        XCTAssertFalse(RaceCameraFraming.followingLastDriver([]))
        XCTAssertFalse(RaceCameraFraming.followingLastDriver([driver(nil)]))
        XCTAssertFalse(RaceCameraFraming.followingLastDriver([driver(0), driver(1)]))
        for slot in [0, 1] {
            var last = driver(slot)
            XCTAssertTrue(RaceCameraFraming.followingLastDriver([last]))
            last.isFinished = true
            XCTAssertFalse(RaceCameraFraming.followingLastDriver([last]))
            last.isFinished = false
            last.isEliminated = true
            XCTAssertFalse(RaceCameraFraming.followingLastDriver([last]))
        }
    }

    func testSoloPointerSizeHeadingAndRecoveryFromPhoneToTV() throws {
        typealias Badge = RaceCameraFraming.SoloBadge
        for height in [220.0, 320, 390, 834, 1080] {
            let scale = height / 840
            for heading in [0, .pi / 4, -.pi / 2, .pi] as [Double] {
                let car = driver(0, heading: heading)
                for step in [RaceGateStep.route, .missed] {
                    let badge = try XCTUnwrap(Badge(racer: car, phase: step, pointsPerUnit: scale))
                    XCTAssertEqual(badge.angle, -heading, accuracy: 1e-9)
                    XCTAssertEqual(badge.scale, min(scale * 1.4, max(0.43, scale)), accuracy: 1e-9)
                    XCTAssertGreaterThan(badge.scale * 30.2, scale * 30, "pilot remains in the opening")
                }
            }
        }
        for step in [RaceGateStep.fall, .land, .done] {
            XCTAssertNil(Badge(racer: driver(0), phase: step, pointsPerUnit: 0.5))
        }
        XCTAssertNil(Badge(racer: driver(nil), phase: .route, pointsPerUnit: 0.5))
        XCTAssertNil(Badge(racer: driver(0), phase: .route, pointsPerUnit: .infinity))
    }

    func testDuelPointerShowsActualHeadingAndFadesWithProjectedSize() {
        func badge(_ diameter: Double, _ heading: Double) -> RaceCameraFraming.DuelBadge {
            .init(racer: driver(0, heading: heading), pointsPerUnit: diameter / 63.4, fontSize: 11, toOpponent: nil, toSafeCenterY: 0)
        }
        XCTAssertEqual(badge(15, 0).ringOpacity, 1)
        XCTAssertEqual(badge(20, 0).ringOpacity, 1, accuracy: 1e-8)
        XCTAssertEqual(badge(25, 0).ringOpacity, 0.5, accuracy: 1e-8)
        XCTAssertEqual(badge(30, 0).ringOpacity, 0, accuracy: 1e-8)
        XCTAssertEqual(badge(70, 0).ringOpacity, 0)
        XCTAssertEqual(badge(15, 0).screenAngle, 0)
        XCTAssertEqual(badge(15, .pi / 2).screenAngle, -.pi / 2, accuracy: 1e-8)
        XCTAssertEqual(badge(15, -.pi / 2).screenAngle, .pi / 2, accuracy: 1e-8)
        XCTAssertEqual(badge(15, .pi / 4).screenAngle, -atan(RaceCameraFraming.groundProjection), accuracy: 1e-8)
    }

    func testDuelLabelsLeaveSpaceForBothPointersFromPhoneToTV() {
        for (width, height) in [(568.0, 320.0), (844, 390), (1194, 834), (1920, 1080)] {
            let fontSize = max(11, min(30, height * 0.027)) * 1.2
            let viewport = RaceCameraFraming.viewport(height: 3880, aspectRatio: width / height)
            let scale = width / viewport.x
            for dy in [-120.0, -60, -25, 0, 25, 60, 120] {
                let delta = TMVector(x: 3, y: dy)
                let a = RaceCameraFraming.DuelBadge(racer: driver(0), pointsPerUnit: scale,
                                                    fontSize: fontSize, toOpponent: delta, toSafeCenterY: dy / 2)
                let b = RaceCameraFraming.DuelBadge(racer: driver(1), pointsPerUnit: scale,
                                                    fontSize: fontSize, toOpponent: -delta, toSafeCenterY: -dy / 2)
                let halfLabel = fontSize * 0.7 + 2
                XCTAssertEqual(a.ringOpacity, abs(dy) < 46 ? 0 : 1)
                XCTAssertEqual(a.ringOpacity, b.ringOpacity)
                XCTAssertGreaterThan(abs(a.labelOffset) - halfLabel, 23)
                XCTAssertGreaterThan(abs(a.labelOffset - (dy + b.labelOffset)), 2 * halfLabel)
                XCTAssertLessThan(abs(a.labelOffset) + halfLabel, (1 - RaceCameraFraming.verticalSafeFraction) * height / 2)
                XCTAssertEqual(a.labelOffset, -b.labelOffset)
            }
        }
    }

    func testDuelLabelsPreferTheInsideOfTheSafeAreaWhenPlayersSeparate() {
        for (height, top, bottom) in [(320.0, 0.0, 0.0), (390, 0, 21), (1080, 60, 60)] {
            let safeCenter = (height + top - bottom) / 2
            let font = max(11, min(30, height * 0.027)) * 1.2
            let halfLabel = font * 0.7 + 2
            let topCar = (1 - RaceCameraFraming.verticalSafeFraction) * height / 2
            let bottomCar = height - topCar
            func offset(_ slot: Int, _ y: Double, _ other: Double) -> Double {
                RaceCameraFraming.DuelBadge(racer: driver(slot), pointsPerUnit: height / 3880, fontSize: font,
                    toOpponent: TMVector(x: 0, y: other - y), toSafeCenterY: safeCenter - y).labelOffset
            }
            let first = topCar + offset(0, topCar, bottomCar)
            let second = bottomCar + offset(1, bottomCar, topCar)
            XCTAssertGreaterThan(first - halfLabel, topCar + 23)
            XCTAssertLessThan(second + halfLabel, bottomCar - 23)
            XCTAssertGreaterThan(second - first, 2 * halfLabel)
            // Two labels cannot turn inward into the same space on a close pass.
            XCTAssertLessThan(offset(0, topCar, topCar + 60), 0)
            XCTAssertGreaterThan(offset(1, topCar + 60, topCar), 0)
        }
    }

    func testDuelBadgesYieldToFallsAndReentry() {
        var player = driver(1)
        let badge = RaceCameraFraming.DuelBadge.self
        XCTAssertFalse(badge.isVisible(driver(nil), at: 0))
        XCTAssertTrue(badge.isVisible(player, at: 0))
        player.isFalling = true
        XCTAssertFalse(badge.isVisible(player, at: 0))
        player.isFalling = false
        player.reentryMark = RaceReentryMark(position: .zero, time: 1)
        XCTAssertFalse(badge.isVisible(player, at: 1.64))
        XCTAssertTrue(badge.isVisible(player, at: 1.66))
        player.isFinished = true
        XCTAssertFalse(badge.isVisible(player, at: 2))
        player.isFinished = false
        player.isEliminated = true
        XCTAssertFalse(badge.isVisible(player, at: 2))
    }
}
