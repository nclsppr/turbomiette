import XCTest
@testable import TurboMietteCore

final class RaceControllerSeatsTests: XCTestCase {
    func testRemoteAndDualSenseJoinIndependentlyAndHeldGarageTapIsIgnored() {
        var seats = RaceControllerSeats<String>(players: 2, requiresControllers: true)
        let devices = ["pad", "remote"]
        seats.sample(connected: devices, confirm: ["remote"], active: ["pad"], racing: false)
        XCTAssertEqual(seats.waiting, [0, 1])
        seats.sample(connected: devices, confirm: [], active: [], racing: false)
        seats.sample(connected: devices, confirm: ["remote"], active: [], racing: false)
        XCTAssertEqual(seats.devices, ["remote", nil])
        seats.sample(connected: devices, confirm: ["remote", "pad"], active: [], racing: false)
        XCTAssertEqual(seats.devices, ["remote", "pad"])
        XCTAssertTrue(seats.waiting.isEmpty)
    }

    func testLostDriverCannotSwapSeatsOrBeReplacedByHeldOrSparePad() {
        var seats = RaceControllerSeats<Int>(players: 2, requiresControllers: false)
        seats.sample(connected: [1, 2, 3], confirm: [3], active: [1, 2], racing: true)
        seats.sample(connected: [3, 2], confirm: [3], active: [3], racing: true)
        XCTAssertEqual(seats.waiting, [0])
        XCTAssertEqual(seats.devices, [nil, 2])
        seats.sample(connected: [2, 3], confirm: [2], active: [], racing: false)
        XCTAssertEqual(seats.waiting, [0])
        seats.sample(connected: [2, 3], confirm: [3], active: [], racing: false)
        XCTAssertEqual(seats.devices, [3, 2])
        XCTAssertTrue(seats.waiting.isEmpty)
    }

    func testInactiveControllerIsNeverRequiredAndReturningControllerMustConfirm() {
        var seats = RaceControllerSeats<Int>(players: 1, requiresControllers: false)
        seats.sample(connected: [1, 2], confirm: [], active: [2], racing: true)
        XCTAssertEqual(seats.devices, [2])
        XCTAssertFalse(seats.disconnect(1))
        XCTAssertTrue(seats.disconnect(2))
        seats.sample(connected: [2], confirm: [2], active: [2], racing: false)
        XCTAssertEqual(seats.waiting, [0])
        seats.sample(connected: [2], confirm: [], active: [], racing: false)
        seats.sample(connected: [2], confirm: [2], active: [], racing: false)
        XCTAssertEqual(seats.devices, [2])
        XCTAssertTrue(seats.disconnect(2))
        seats.useLocalControls()
        XCTAssertTrue(seats.waiting.isEmpty)
        var tv = RaceControllerSeats<Int>(players: 1, requiresControllers: true)
        tv.useLocalControls()
        XCTAssertEqual(tv.waiting, [0])
    }

    func testPodiumActionDoesNotClaimDisconnectedDriversSeat() {
        var seats = RaceControllerSeats<String>(players: 1, requiresControllers: true)
        seats.sample(connected: ["pad", "remote"], confirm: [], active: [], racing: false)
        seats.sample(connected: ["pad", "remote"], confirm: ["pad"], active: [], racing: false)
        XCTAssertTrue(seats.disconnect("pad"))
        seats.sample(connected: ["remote"], confirm: ["remote"], active: [], racing: false, allowJoin: false)
        seats.sample(connected: ["remote"], confirm: ["remote"], active: [], racing: false)
        XCTAssertEqual(seats.waiting, [0])
        seats.sample(connected: ["remote"], confirm: [], active: [], racing: false)
        seats.sample(connected: ["remote"], confirm: ["remote"], active: [], racing: false)
        XCTAssertEqual(seats.devices, ["remote"])
    }

    func testSteeringRescalesDeadZoneAndPrioritizesDpad() {
        typealias Seats = RaceControllerSeats<Int>
        XCTAssertEqual(Seats.steering(horizontal: 0.12), 0)
        XCTAssertEqual(Seats.steering(horizontal: .nan), 0)
        XCTAssertEqual(Seats.steering(horizontal: 0.56), -0.5, accuracy: 1e-8)
        XCTAssertEqual(Seats.steering(horizontal: -1), 1)
        XCTAssertEqual(Seats.steering(horizontal: -1, digital: 1), -1)
    }

    func testConfiguredSteeringRetainsFullLockAndDigitalPriority() {
        typealias Seats = RaceControllerSeats<Int>
        XCTAssertEqual(Seats.steering(horizontal: 0.19, deadZone: 0.20), 0)
        XCTAssertLessThan(Seats.steering(horizontal: 0.56, sensitivity: 1.5), -0.5)
        XCTAssertGreaterThan(Seats.steering(horizontal: 0.56, sensitivity: 0.75), -0.5)
        XCTAssertEqual(Seats.steering(horizontal: -1, deadZone: 0.3, sensitivity: 0.75), 1)
        XCTAssertEqual(Seats.steering(horizontal: 1, digital: -1, deadZone: 0.2), 1)
        XCTAssertTrue(Seats.steering(horizontal: 0.56, deadZone: .nan, sensitivity: .infinity).isFinite)
    }
}
