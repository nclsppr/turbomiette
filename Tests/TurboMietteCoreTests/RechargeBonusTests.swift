import XCTest
@testable import TurboMietteCore

final class RechargeBonusTests: XCTestCase {
    private let tick = 1.0 / 120

    private func car(x: Double, y: Double = 200, seat: Int? = nil) -> RacerState {
        var car = RacerState(id: seat.map { "p\($0)" } ?? "rival", driver: Driver.roster[0],
                             playerIndex: seat, position: TMVector(x: x, y: y), heading: 0)
        car.velocity = TMVector(x: 280, y: 0)
        car.speed = 280
        car.progress = x
        car.boostCharge = 0
        return car
    }

    func testFollowingDoublesRechargeForEitherSeatWithoutStackingOrAutoLaunch() {
        for seat in 0...1 {
            var following = car(x: 200, seat: seat), alone = following
            let rivals = [car(x: 300, seat: 1 - seat), car(x: 370)]
            for _ in 0..<120 {
                following.updateBoost(RaceInput(), dt: tick)
                following.updateRechargeBonus(among: rivals, on: .standard, dt: tick)
                alone.updateBoost(RaceInput(), dt: tick)
                alone.updateRechargeBonus(among: [], on: .standard, dt: tick)
            }
            XCTAssertEqual(alone.boostCharge, 0.105, accuracy: 1e-8)
            XCTAssertEqual(following.boostCharge, 0.21, accuracy: 1e-8)
            XCTAssertEqual(following.turboState(during: .racing), .ready)
            XCTAssertEqual(following.rechargeBonus, .drafting)
            following.updateBoost(RaceInput(boost: true), dt: tick)
            following.updateRechargeBonus(among: rivals, on: .standard, dt: tick)
            XCTAssertEqual(following.rechargeBonus, .none)
            XCTAssertEqual(following.boostCharge, 0.21 - 0.48 * tick, accuracy: 1e-8)
            following.updateBoost(RaceInput(brake: true), dt: tick)
            following.updateRechargeBonus(among: rivals, on: .standard, dt: tick)
            XCTAssertEqual(following.rechargeBonus, .none)
        }
    }

    func testStraightCrossingsAndJumpsUseTheSameNonStackingBonus() {
        for track in BreakfastTrack.allCircuits {
            var vehicle = car(x: 0, seat: 0)
            if let bridge = track.hazards.first(where: { $0.kind == .ruler }) {
                vehicle.position = bridge.center
                vehicle.surface = .ruler
            } else if let slope = track.elevationZones.first(where: { $0.startHeight != $0.endHeight }) {
                vehicle.position = slope.center
                vehicle.velocity = vehicle.velocity.rotated(by: slope.rotation)
            } else { continue }
            vehicle.updateRechargeBonus(among: [], on: track, dt: 1)
            XCTAssertEqual(vehicle.rechargeBonus, .bridge, track.name)
            XCTAssertEqual(vehicle.boostCharge, 0.105, accuracy: 1e-8)
            vehicle.velocity = vehicle.velocity.rotated(by: .pi / 2)
            vehicle.updateRechargeBonus(among: [], on: track, dt: 1)
            XCTAssertEqual(vehicle.rechargeBonus, .none, track.name)
        }
        var jumper = car(x: 200, seat: 0)
        jumper.jumpTime = 0.4
        jumper.jumpHeight = 1
        let leader = car(x: 300)
        jumper.updateRechargeBonus(among: [leader], on: .standard, dt: tick)
        XCTAssertEqual(jumper.rechargeBonus, .jump)
        XCTAssertEqual(jumper.boostCharge, 0.105 * tick, accuracy: 1e-8)
        jumper.drift = 0.5
        jumper.updateRechargeBonus(among: [leader], on: .standard, dt: tick)
        XCTAssertEqual(jumper.rechargeBonus, .none)
    }

    func testDuelRewardsOnlyTheSeatThatTucksInBehind() {
        let driver = Driver.roster[0]
        for seat in 0...1 {
            let race = RaceEngine(player: driver, secondPlayer: driver, track: .sandboxSquare)
            for _ in 0..<12 { race.update(dt: 0.25) }
            // Both accelerate. One releases early, then changes lanes behind the other.
            let turn = seat == 0 ? 0.9 : -0.9
            for quarter in 0..<12 {
                let steering = quarter == 8 ? turn : quarter == 9 ? -turn : 0
                let rear = RaceInput(steering: steering, boost: quarter < 4)
                let front = RaceInput(boost: quarter < 7)
                race.update(dt: 0.25, input: seat == 0 ? rear : front, secondInput: seat == 1 ? rear : front)
            }
            XCTAssertEqual(race.racers[seat].rechargeBonus, .drafting)
            XCTAssertEqual(race.racers[1 - seat].rechargeBonus, .none)
            let start = race.racers[seat].boostCharge
            race.update(dt: 0.25, secondInput: RaceInput())
            XCTAssertEqual(race.racers[seat].boostCharge - start, 0.21 * 0.25, accuracy: 1e-8)
            for _ in 0..<5 { race.update(dt: 0.25, secondInput: RaceInput()) }
            XCTAssertEqual(race.racers[seat].boostCharge, 1)
            XCTAssertEqual(race.racers[seat].rechargeBonus, .none)
        }
    }

    func testOnlyCloseAlignedCarsRacingOnTheSameLevelGenerateATow() {
        let follower = car(x: 200, seat: 0), leader = car(x: 300)
        func check(_ car: RacerState, behind rival: RacerState, on track: BreakfastTrack = .standard,
                   line: UInt = #line) {
            var test = car
            test.updateRechargeBonus(among: [rival], on: track, dt: tick)
            XCTAssertEqual(test.rechargeBonus, .none, line: line)
            XCTAssertEqual(test.boostCharge, car.boostCharge, line: line)
        }
        check(follower, behind: car(x: 510))
        check(follower, behind: car(x: 200, y: 245))
        check(follower, behind: car(x: 300, y: 250))
        check(follower, behind: car(x: 120))
        var reversed = leader
        reversed.velocity = -leader.velocity
        check(follower, behind: reversed)
        var wrongWay = follower
        wrongWay.velocity = -follower.velocity
        check(reversed, behind: wrongWay)
        let changes: [(inout RacerState) -> Void] = [
            { $0.velocity = .zero }, { $0.isFinished = true }, { $0.isFalling = true },
            { $0.isEliminated = true }, { $0.collisionCooldown = 0.2 }, { $0.jumpHeight = 1 }
        ]
        for change in changes {
            var a = follower, b = leader
            change(&a)
            change(&b)
            check(a, behind: leader)
            check(follower, behind: b)
        }
        let bed = UnicornBedroomLayout.bed
        let edge = bed.center.x + bed.size.x / 2
        check(car(x: edge - 50, y: bed.center.y, seat: 0),
              behind: car(x: edge + 50, y: bed.center.y), on: .unicornBedroom)
    }
}
