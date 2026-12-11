import XCTest
@testable import TurboMietteCore

final class GrandPrixTests: XCTestCase {
    private let lola = Driver.roster[6]

    func testSixChaptersHaveUniqueMedalsAndThreeRivalStylesForEveryPlayer() throws {
        let chapters = GrandPrixChapter.all
        XCTAssertEqual(chapters.map(\.trackID), BreakfastTrack.allCircuits.map(\.id))
        XCTAssertEqual(Set(chapters.flatMap { $0.objectives.map(\.id) }).count, 18)
        XCTAssertEqual(try JSONDecoder().decode([GrandPrixChapter].self, from: JSONEncoder().encode(chapters)), chapters)
        for (track, chapter) in zip(BreakfastTrack.allCircuits, chapters) {
            XCTAssertEqual(chapter.objectives.count, 3)
            for player in Driver.roster {
                let engine = RaceEngine(player: player, track: track, mode: .freeLaps, grandPrix: true)
                XCTAssertEqual(engine.grandPrixStatus?.trackID, track.id)
                XCTAssertEqual(engine.grandPrixStatus?.earned, [])
                XCTAssertEqual(Set(engine.racers.map { $0.driver.id }).count, 4)
                XCTAssertTrue(engine.racers.contains { $0.driver.id == chapter.rivalID })
                XCTAssertEqual(Set(engine.racers.dropFirst().map { GrandPrixStyle(driverID: $0.driver.id) }).count, 3)
            }
        }
        XCTAssertNil(RaceEngine(player: lola, mode: .freeLaps).grandPrixStatus)
        XCTAssertNil(RaceEngine(player: lola, secondPlayer: lola, mode: .freeLaps, grandPrix: true).grandPrixStatus)
        XCTAssertNil(RaceEngine(player: lola, mode: .timeTrial, grandPrix: true).grandPrixStatus)
    }

    func testRitaStartsBoostingEarlyWithoutChangingOriginalFreeLaps() {
        let chapter = RaceEngine(player: lola, mode: .freeLaps, grandPrix: true)
        let classic = RaceEngine(player: lola, mode: .freeLaps)
        XCTAssertTrue(chapter.grandPrixStatus?.hint.hasPrefix("Lola") == true)
        XCTAssertEqual(chapter.racers.map(\.id), ["lola", "rita", "papi", "prune"])
        for engine in [chapter, classic] {
            for _ in 0..<18 { engine.update(dt: 0.25, input: RaceInput(throttle: 0)) }
        }
        XCTAssertTrue(chapter.events.contains { $0.kind == .boost && $0.racerID == "rita" })
        XCTAssertFalse(classic.events.contains { $0.kind == .boost })
    }

    func testSixChaptersFinishAndReplayWithEmptyMedalState() throws {
        for track in BreakfastTrack.allCircuits {
            let engine = RaceEngine(player: lola, seed: 42, track: track, mode: .freeLaps, grandPrix: true)
            for _ in 0..<1000 {
                engine.updateDemo(dt: 0.25)
                if engine.phase == .finished { break }
            }
            XCTAssertEqual(engine.phase, .finished, track.id)
            let status = try XCTUnwrap(engine.grandPrixStatus)
            XCTAssertFalse(status.earned.isEmpty, track.id)
            XCTAssertEqual(try JSONDecoder().decode(GrandPrixStatus.self, from: JSONEncoder().encode(status)), status)
            XCTAssertNil(engine.cupResume)
            engine.startNextRound()
            XCTAssertEqual(engine.grandPrixStatus?.earned, [])
            XCTAssertEqual(engine.phase, .countdown)
        }
    }

    func testKitchenRequiresTheWholeBridgeAndAnAlignedNewBoost() {
        var run = GrandPrixRun(chapter: GrandPrixChapter.all[0])
        var car = RaceEngine(player: lola).racers[0]
        car.surface = .ruler
        car.position = KitchenLayout.leafGap.center
        car.position.y = HouseholdScale.core(meters: 0.21)
        car.position.x += 50
        run.observe(car, input: RaceInput(), time: 1, dt: 1/120, recoveries: 0)
        XCTAssertTrue(run.status.earned.isEmpty)
        car.position.x -= 100
        run.observe(car, input: RaceInput(), time: 2, dt: 1/120, recoveries: 0)
        car.position.x += 100
        run.observe(car, input: RaceInput(), time: 3, dt: 1/120, recoveries: 0)
        XCTAssertEqual(run.status.earned, ["breakfast.bridge"])
        XCTAssertTrue(run.status.hint.contains("turbo"))
        car.isBoosting = true
        car.velocity = TMVector(x: 200, y: 0)
        run.observe(car, input: RaceInput(steering: 1), time: 3.1, dt: 1/120, recoveries: 0)
        XCTAssertEqual(run.status.earned, ["breakfast.bridge"])
        car.isBoosting = false
        run.observe(car, input: RaceInput(), time: 3.2, dt: 1/120, recoveries: 0)
        car.isBoosting = true
        run.observe(car, input: RaceInput(), time: 3.3, dt: 1/120, recoveries: 0)
        XCTAssertEqual(run.status.earned, ["breakfast.bridge", "breakfast.launch"])
    }

    func testTimedAndSurfaceGoalsRejectMissedWindowsAndRecoveries() {
        func cross(_ count: Int, _ car: inout RacerState, _ track: BreakfastTrack) {
            for gate in track.checkpoints.prefix(count) {
                car.lapProgress.advance(from: gate.center - gate.forward, to: gate.center + gate.forward, on: track)
            }
        }
        for timely in [true, false] {
            var car = RaceEngine(player: lola).racers[0]
            var sand = GrandPrixRun(chapter: GrandPrixChapter.all[3])
            car.surface = .sand
            car.speed = 100
            cross(1, &car, .sandboxSquare)
            for i in 0..<(timely ? 12 : 75) {
                sand.observe(car, input: RaceInput(steering: 1, brake: true), time: Double(i)/120, dt: 1/120, recoveries: 0)
            }
            sand.observe(car, input: RaceInput(steering: -1), time: 1, dt: 1/120, recoveries: 0)
            XCTAssertEqual(sand.status.earned.contains("sandbox-square.brake"), timely)
            XCTAssertTrue(sand.status.earned.contains("sandbox-square.slalom"))

            var forest = GrandPrixRun(chapter: GrandPrixChapter.all[4])
            car = RaceEngine(player: lola).racers[0]
            cross(1, &car, .forestPicnic)
            forest.observe(car, input: RaceInput(), time: 1, dt: 1/120, recoveries: 0)
            cross(2, &car, .forestPicnic)
            forest.observe(car, input: RaceInput(), time: timely ? 7.9 : 8, dt: 1/120, recoveries: 0)
            XCTAssertEqual(forest.status.earned.contains("forest-picnic.sector"), timely)

            var ice = GrandPrixRun(chapter: GrandPrixChapter.all[5])
            car = RaceEngine(player: lola).racers[0]
            car.surface = .ice
            car.boostCharge = timely ? 0.25 : 0.24
            ice.observe(car, input: RaceInput(), time: 0.5, dt: 1/120, recoveries: 0)
            car.surface = .snow
            car.driftChargeTime = 0.20
            cross(2, &car, .christmasGarden)
            ice.observe(car, input: RaceInput(), time: 1, dt: 1/120, recoveries: 0)
            car.isBoosting = true
            ice.observe(car, input: RaceInput(), time: timely ? 4 : 4.1, dt: 1/120, recoveries: 0)
            XCTAssertEqual(ice.status.earned.contains("christmas-garden.reserve"), timely)
            XCTAssertEqual(ice.status.earned.contains("christmas-garden.launch"), timely)
            XCTAssertTrue(ice.status.earned.contains("christmas-garden.drift"))

            var garage = GrandPrixRun(chapter: GrandPrixChapter.all[2])
            car = RaceEngine(player: lola).racers[0]
            cross(1, &car, .garageWorkshop)
            garage.observe(car, input: RaceInput(), time: 1, dt: 1/120, recoveries: timely ? 0 : 1)
            XCTAssertEqual(garage.status.earned.contains("garage-workshop.dry"), timely)
        }
    }
}

extension GrandPrixTests {
    func testPhysicalLandmarksAndCleanLapUseActualTrackGeometry() {
        var car = RaceEngine(player: lola).racers[0]
        var room = GrandPrixRun(chapter: GrandPrixChapter.all[1])
        let ramp = UnicornBedroomLayout.downhill
        car.position = ramp.center + TMVector(x: ramp.size.x * 0.49, y: 0)
        room.observe(car, input: RaceInput(), time: 0, dt: 1/120, recoveries: 0)
        XCTAssertTrue(room.status.earned.isEmpty, "Arriving from the floor is not a descent.")
        for i in -49...49 {
            car.position = ramp.center + TMVector(x: ramp.size.x * Double(i) / 100, y: 0)
            room.observe(car, input: RaceInput(), time: Double(i + 50) / 120, dt: 1/120, recoveries: 0)
        }
        car.position = UnicornBedroomLayout.houseCenter
        room.observe(car, input: RaceInput(), time: 1, dt: 1/120, recoveries: 0)
        XCTAssertEqual(room.status.earned, ["unicorn-bedroom.descent", "unicorn-bedroom.house"])
        let track = BreakfastTrack.unicornBedroom
        for lap in 1...2 {
            for gate in track.checkpoints + [track.finishLine] {
                car.lapProgress.advance(from: gate.center - gate.forward, to: gate.center + gate.forward, on: track)
                room.observe(car, input: RaceInput(), time: Double(lap) * 5, dt: 1/120, recoveries: 1)
            }
            XCTAssertEqual(room.status.earned.contains("unicorn-bedroom.clean"), lap == 2)
        }

        car = RaceEngine(player: lola).racers[0]
        var garage = GrandPrixRun(chapter: GrandPrixChapter.all[2])
        for point in [GarageLayout.bridgeDeck.center, GarageLayout.benchCenter] {
            car.position = point
            garage.observe(car, input: RaceInput(), time: 2, dt: 1/120, recoveries: 0)
        }
        XCTAssertEqual(garage.status.earned, ["garage-workshop.bridge", "garage-workshop.bench"])

        var square = GrandPrixRun(chapter: GrandPrixChapter.all[3])
        car.surface = .wood
        car.position = HouseholdScale.point(x: 1.55, y: 1.99)
        square.observe(car, input: RaceInput(), time: 2, dt: 1/120, recoveries: 0)
        XCTAssertEqual(square.status.earned, ["sandbox-square.plank"])

        var forest = GrandPrixRun(chapter: GrandPrixChapter.all[4])
        car.position = HouseholdScale.point(x: 2.05, y: 2.18)
        forest.observe(car, input: RaceInput(), time: 2, dt: 1/120, recoveries: 0)
        car.position = HouseholdScale.point(x: 1.08, y: 0.60)
        car.surface = .cloth
        car.velocity = TMVector(x: 200, y: 0)
        forest.observe(car, input: RaceInput(), time: 3, dt: 1/120, recoveries: 0)
        XCTAssertEqual(forest.status.earned, ["forest-picnic.root"])
        car.velocity.x += 1
        forest.observe(car, input: RaceInput(), time: 4, dt: 1/120, recoveries: 0)
        XCTAssertEqual(forest.status.earned, ["forest-picnic.blanket", "forest-picnic.root"])
    }
}
