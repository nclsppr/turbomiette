import XCTest
@testable import TurboMietteCore

final class RacingEmissionClockTests: XCTestCase {
    func testTrailRateAtDifferentFrameRates() {
        for conserve in [false, true] {
            let periodMS = conserve ? 160 : 65
            for hz in [4, 25, 30, 50, 60, 90, 120, 144] {
                var clock = RacingEmissionClock()
                var ticks = 0
                for frame in 1...(4 * hz) {
                    if clock.advance(dt: 1 / Double(hz), conserveEffects: conserve) { ticks += 1 }
                    let expected = min(frame, frame * 1000 / (hz * periodMS))
                    XCTAssertEqual(ticks, expected, "\(hz) Hz, \(periodMS) ms, frame \(frame)")
                }
            }
        }
    }

    func testThermalSwitchKeepsPhaseAndStallCannotQueueBursts() {
        var clock = RacingEmissionClock()
        XCTAssertFalse(clock.advance(dt: 0.0325, conserveEffects: false))
        for dt in [0, -1, Double.nan, .infinity] {
            XCTAssertFalse(clock.advance(dt: dt, conserveEffects: true))
        }
        XCTAssertFalse(clock.advance(dt: 0.079, conserveEffects: true))
        XCTAssertTrue(clock.advance(dt: 0.001, conserveEffects: true))
        XCTAssertTrue(clock.advance(dt: 0.25, conserveEffects: false))
        XCTAssertFalse(clock.advance(dt: 0.064, conserveEffects: false))
        XCTAssertTrue(clock.advance(dt: 0.001, conserveEffects: false))
    }
}
