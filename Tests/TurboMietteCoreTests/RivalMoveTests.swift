import XCTest
@testable import TurboMietteCore

final class RivalMoveTests: XCTestCase {
    private let lola = Driver.roster.first { $0.id == "lola" }!

    // Sample the real rival in traffic alongside the game's demo driver.
    private func opening(_ track: BreakfastTrack, through gate: Int,
                         player: Driver? = nil, difficulty: RaceDifficulty = .picnic) -> [RacerState] {
        let race = RaceEngine(player: player ?? lola, difficulty: difficulty, track: track,
                              mode: .freeLaps, grandPrix: true)
        var samples = [RacerState]()
        for _ in 0..<1800 {
            race.updateDemo(dt: 1.0 / 60)
            let car = race.racers[1]
            if race.phase == .racing { samples.append(car) }
            if car.passedCheckpoints == gate { break }
        }
        XCTAssertEqual(samples.last?.passedCheckpoints, gate, track.id)
        XCTAssertEqual(race.recoveryCount(for: race.racers[1].id), 0, track.id)
        return samples
    }

    func testHouseRivalsDemonstrateTheBridgeRampAndDryLine() {
        let kitchen = opening(.standard, through: 1)
        let farEdge = KitchenLayout.leafGap.center.x + HouseholdScale.core(meters: KitchenLayout.rulerLength / 2)
        XCTAssertTrue(kitchen.contains { $0.isBoosting && $0.position.x > farEdge && $0.velocity.normalized.x > 0.95 })

        let ramp = UnicornBedroomLayout.downhill
        let room = opening(.unicornBedroom, through: 1)
        let descent = room.filter { ramp.contains($0.position) }
        XCTAssertFalse(descent.isEmpty)
        XCTAssertTrue(room.contains { $0.isBoosting && $0.position.x < ramp.center.x - ramp.size.x / 2 })
        XCTAssertFalse(descent.contains { $0.isBoosting && $0.position.x > ramp.center.x })
        let central = descent.filter { abs($0.position.y - ramp.center.y) < ramp.size.y / 6 }
        XCTAssertGreaterThan(central.count, descent.count * 9 / 10)

        let garage = opening(.garageWorkshop, through: 1)
        XCTAssertTrue(garage.contains { GarageLayout.bridgeDeck.contains($0.position) })
        XCTAssertFalse(garage.contains { $0.surface == .oil })
    }

    func testFastGarageSubstituteRejoinsAfterPassingTheOil() throws {
        let gigi = try XCTUnwrap(Driver.roster.first { $0.id == "gigi" })
        let garage = opening(.garageWorkshop, through: 2, player: gigi, difficulty: .spicy)
        XCTAssertFalse(garage.contains { $0.surface == .oil })
        XCTAssertTrue(garage.contains { GarageLayout.isUnderBench($0.position) })
    }

    func testMaliaBrakesBrieflyAndBaronSavesHisTurboForTheExit() {
        let sand = opening(.sandboxSquare, through: 3)
        let braking = sand.filter { $0.surface == .sand && $0.passedCheckpoints == 1 && $0.boostBraking }
        XCTAssertTrue((6...36).contains(braking.count))
        XCTAssertTrue(sand.contains { $0.surface == .wood && BreakfastTrack.sandboxSquare.elevation(at: $0.position) >= 32 })

        let snow = opening(.christmasGarden, through: 3)
        XCTAssertTrue(snow.contains { $0.surface == .ice })
        XCTAssertFalse(snow.contains { $0.passedCheckpoints == 1 && $0.isBoosting })
        let exit = snow.filter { $0.passedCheckpoints == 2 }.prefix(180)
        XCTAssertTrue(exit.contains { $0.surface == .snow && $0.isBoosting })
    }

    func testForestRivalShowsALegalShortcutThenTakesTheLoop() throws {
        let track = BreakfastTrack.forestPicnic
        let cone = try XCTUnwrap(track.obstacles.first { $0.id == "pinecone-west" })
        let prune = try XCTUnwrap(Driver.roster.first { $0.id == "prune" })
        for player in [lola, prune] {
            let race = RaceEngine(player: player, track: track, mode: .freeLaps, grandPrix: true)
            var cuts = [Bool]()
            for _ in 0..<5400 {
                let previous = race.racers[1]
                race.updateDemo(dt: 1.0 / 60)
                let car = race.racers[1]
                if car.passedCheckpoints == 2 && previous.position.x > cone.center.x && car.position.x <= cone.center.x {
                    cuts.append(car.position.y > cone.center.y)
                }
                if car.isFinished { break }
            }
            XCTAssertEqual(cuts, [true, false, false])
            XCTAssertEqual(race.racers[1].completedLaps, 3)
            XCTAssertTrue(race.racers[1].isFinished)
        }
    }
}
