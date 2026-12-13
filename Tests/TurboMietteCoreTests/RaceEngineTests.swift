import XCTest
@testable import TurboMietteCore

final class RaceEngineTests: XCTestCase {
    private func drive(_ engine: RaceEngine, seconds: Double, input: RaceInput = RaceInput(), frame: Double = 1.0 / 60.0, secondInput: RaceInput? = nil) {
        for _ in 0..<Int((seconds / frame).rounded()) { engine.update(dt: frame, input: input, secondInput: secondInput) }
    }

    private func emptyTrack(hazards: [TrackHazard] = [], obstacles: [TrackObstacle] = [], gaps: [TrackGap] = []) -> BreakfastTrack {
        BreakfastTrack(id: "test", name: "Test", subtitle: "Test", size: TMVector(x: 4000, y: 3000),
            route: [TMVector(x: 500, y: 500), TMVector(x: 2000, y: 500), TMVector(x: 2000, y: 2200), TMVector(x: 500, y: 2200)],
            roadWidth: 240, obstacles: obstacles, hazards: hazards, gaps: gaps)
    }

    /// A scripted human supplies every turn; this never mutates simulation state or teleports a car.
    /// The novice variant reacts at 4 Hz with the same digital directions as touch buttons.
    private func routeInput(_ engine: RaceEngine, novice: Bool = false, playerIndex: Int = 0) -> RaceInput {
        let racer = engine.racers.first { $0.playerIndex == playerIndex }!
        var remaining = (racer.progress + 135).truncatingRemainder(dividingBy: engine.track.routeLength)
        var target = engine.track.route[0]
        for index in engine.track.route.indices {
            let start = engine.track.route[index]
            let end = engine.track.route[(index + 1) % engine.track.route.count]
            let length = start.distance(to: end)
            if remaining <= length { target = start + (end - start) * (remaining / length); break }
            remaining -= length
        }
        let delta = target - racer.position
        let angle = angleDifference(atan2(delta.y, delta.x), racer.heading)
        let steering = clamped(angle * 2.3, -1, 1)
        return RaceInput(steering: novice ? (abs(steering) < 0.2 ? 0 : (steering > 0 ? 1 : -1)) : steering,
                         brake: abs(angle) > 0.8,
                         boost: !novice && abs(angle) < 0.12 && engine.roundTime.truncatingRemainder(dividingBy: 9) < 0.8)
    }

    private func finish(_ engine: RaceEngine, steering: Bool = true) {
        for _ in 0..<Int(240 * 60) {
            engine.update(dt: 1.0 / 60, input: steering ? routeInput(engine) : RaceInput())
            if engine.phase == .roundOver || engine.phase == .finished { return }
        }
        XCTFail("Scripted driving did not complete the round within 240 seconds.")
    }

    func testRosterHasEightDistinctCharactersAndPortraits() {
        XCTAssertEqual(Driver.roster.count, 8)
        XCTAssertEqual(Driver.roster.map(\.id), ["rita", "bob", "papi", "gigi", "prune", "baron", "lola", "malia"])
        XCTAssertEqual(Set(Driver.roster.map(\.portraitIndex)), Set(0...7))
        XCTAssertTrue(Driver.roster.allSatisfy { !$0.name.isEmpty && !$0.quote.isEmpty && !$0.bio.isEmpty })
    }

    func testMaliaCompletesAllThreeCircuitsWithFourRacers() throws {
        let malia = try XCTUnwrap(Driver.roster.first { $0.id == "malia" })
        for track in [BreakfastTrack.standard, .unicornBedroom, .garageWorkshop] {
            let engine = RaceEngine(player: malia, seed: 3, track: track)
            XCTAssertEqual(engine.racers.count, 4)
            XCTAssertEqual(engine.racers.filter(\.isHuman).map(\.driver.id), ["malia"])
            for _ in 0..<Int(180 * 60) {
                engine.update(dt: 1.0 / 60, input: engine.demoInput(for: "malia"))
                if engine.phase == .roundOver { break }
            }
            XCTAssertEqual(engine.phase, .roundOver, track.name)
            XCTAssertEqual(engine.player?.completedLaps, track.lapsToFinish, track.name)
            let result = try XCTUnwrap(engine.results.first { $0.racerID == "malia" })
            XCTAssertFalse(result.isDNF, track.name)
            // A lap around a real kitchen table is shorter than a room-sized
            // floor loop. Every finish still requires three driven laps.
            XCTAssertGreaterThan(try XCTUnwrap(result.finishTime), 30, track.name)
            XCTAssertLessThan(try XCTUnwrap(result.finishTime), 180, track.name)
            XCTAssertEqual(engine.results.count, 4)
        }
    }

    func testCountdownAndPauseFreezeTheSimulation() {
        let engine = RaceEngine(player: Driver.roster[0])
        let grid = engine.racers.map(\.position)
        drive(engine, seconds: 2)
        XCTAssertEqual(engine.phase, .countdown)
        XCTAssertEqual(engine.racers.map(\.position), grid)
        engine.paused = true
        let remaining = engine.phaseTime
        drive(engine, seconds: 4)
        XCTAssertEqual(engine.phaseTime, remaining)
        engine.paused = false
        drive(engine, seconds: 2)
        XCTAssertEqual(engine.phase, .racing)
        XCTAssertGreaterThan(engine.player!.position.distance(to: grid[0]), 10)
        engine.paused = true
        let position = engine.player!.position
        let time = engine.roundTime
        drive(engine, seconds: 2)
        XCTAssertEqual(engine.player!.position, position)
        XCTAssertEqual(engine.roundTime, time)
    }

    func testFixedStepMatchesAt30And120FramesPerSecond() {
        let slow = RaceEngine(player: Driver.roster[1], seed: 71)
        let fast = RaceEngine(player: Driver.roster[1], seed: 71)
        drive(slow, seconds: 15, frame: 1.0 / 30)
        drive(fast, seconds: 15, frame: 1.0 / 120)
        for index in slow.racers.indices {
            XCTAssertEqual(slow.racers[index].position.x, fast.racers[index].position.x, accuracy: 0.000001)
            XCTAssertEqual(slow.racers[index].position.y, fast.racers[index].position.y, accuracy: 0.000001)
            XCTAssertEqual(slow.racers[index].progress, fast.racers[index].progress, accuracy: 0.000001)
        }
        XCTAssertEqual(slow.phase, fast.phase)
    }

    func testInvalidAndLongFrameTimesStayFinite() {
        let engine = RaceEngine(player: Driver.roster[0])
        engine.update(dt: .infinity)
        engine.update(dt: .nan)
        engine.update(dt: -1)
        XCTAssertEqual(engine.phaseTime, 3)
        engine.update(dt: 20)
        XCTAssertEqual(engine.phaseTime, 2.75, accuracy: 0.00001)
        XCTAssertTrue(engine.racers.allSatisfy { $0.position.x.isFinite && $0.position.y.isFinite })
    }

    func testBoostSpendsChargeAndIncreasesSpeed() {
        let ordinary = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        let boosted = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        drive(ordinary, seconds: 4.2)
        drive(boosted, seconds: 4.2, input: RaceInput(boost: true))
        XCTAssertGreaterThan(boosted.player!.speed, ordinary.player!.speed * 1.3)
        XCTAssertLessThan(boosted.player!.boostCharge, 0.5)
        XCTAssertTrue(boosted.drainEvents().contains { $0.kind == .boost })
        XCTAssertTrue(boosted.events.isEmpty)
    }

    func testSpentTurboRequiresReleaseEvenWhenFullyRecharged() throws {
        let engine = RaceEngine(player: Driver.roster[0], secondPlayer: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        var racer = try XCTUnwrap(engine.player)
        let dt = 1.0 / 120
        let held = RaceInput(boost: true)
        XCTAssertEqual(racer.turboState(during: .countdown), .unavailable)
        XCTAssertEqual(racer.turboState(during: .racing), .ready)
        for _ in 0..<248 { racer.updateBoost(held, dt: dt) }
        XCTAssertEqual(racer.turboState(during: .racing), .active)
        racer.updateBoost(held, dt: dt)
        XCTAssertEqual(racer.boostCharge, 0)
        for _ in 0..<1260 {
            racer.updateBoost(held, dt: dt)
            XCTAssertEqual(racer.turboState(during: .racing), .release)
        }
        XCTAssertEqual(racer.boostCharge, 1)
        racer.updateBoost(RaceInput(), dt: dt)
        XCTAssertEqual(racer.turboState(during: .racing), .ready)
        racer.updateBoost(held, dt: dt)
        XCTAssertEqual(racer.turboState(during: .racing), .active)
        racer.updateBoost(RaceInput(brake: true, boost: true), dt: dt)
        XCTAssertEqual(racer.turboState(during: .racing), .unavailable)
        XCTAssertEqual(engine.racers[1].boostCharge, 1)
    }

    func testThresholdUsesPreStepChargeAndReleasedControl() throws {
        var racer = try XCTUnwrap(RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack()).player)
        racer.boostCharge = RacerState.boostStartCharge
        XCTAssertEqual(racer.turboState(during: .racing), .charging)
        racer.updateBoost(RaceInput(boost: true), dt: 1.0/120)
        XCTAssertEqual(racer.turboState(during: .racing), .release)
        racer.updateBoost(RaceInput(), dt: 1.0/120)
        racer.updateBoost(RaceInput(boost: true), dt: 1.0/120)
        XCTAssertEqual(racer.turboState(during: .racing), .active)
        XCTAssertLessThan(racer.boostCharge, RacerState.boostStartCharge)
    }

    func testJamSlowsTheCar() {
        let jam = TrackHazard(id: "jam", kind: .jam, center: TMVector(x: 1000, y: 500), size: TMVector(x: 1500, y: 600))
        let sticky = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack(hazards: [jam]))
        let dry = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        drive(sticky, seconds: 4.5)
        drive(dry, seconds: 4.5)
        XCTAssertEqual(sticky.player!.surface, .jam)
        XCTAssertLessThan(sticky.player!.speed, dry.player!.speed * 0.6)
    }

    func testCoffeeReducesLateralGrip() {
        let coffee = TrackHazard(id: "coffee", kind: .coffee, center: TMVector(x: 1000, y: 800), size: TMVector(x: 2000, y: 1600))
        let wet = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack(hazards: [coffee]))
        let dry = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        drive(wet, seconds: 4.2)
        drive(dry, seconds: 4.2)
        drive(wet, seconds: 0.4, input: RaceInput(steering: 0.8))
        drive(dry, seconds: 0.4, input: RaceInput(steering: 0.8))
        XCTAssertEqual(wet.player!.surface, .coffee)
        XCTAssertGreaterThan(wet.player!.drift, dry.player!.drift + 0.15)
    }

    func testToastTriggersAnAirborneJump() {
        let toast = TrackHazard(id: "toast", kind: .toast, center: TMVector(x: 750, y: 500), size: TMVector(x: 450, y: 200))
        let engine = RaceEngine(player: Driver.roster[0], difficulty: .spicy, track: emptyTrack(hazards: [toast]))
        var highestJump = 0.0
        for _ in 0..<360 {
            engine.update(dt: 1.0 / 60)
            highestJump = max(highestJump, engine.player!.jumpHeight)
        }
        XCTAssertGreaterThan(highestJump, 0.95)
        XCTAssertTrue(engine.events.contains { $0.kind == .jump && $0.racerID == engine.player?.id })
    }

    func testRulerSupportsCarsAcrossTheTableGap() throws {
        let track = BreakfastTrack.standard
        let ruler = try XCTUnwrap(track.hazards.first { $0.kind == .ruler })
        let gap = try XCTUnwrap(track.gaps.first)
        XCTAssertTrue(track.isSupported(ruler.center))
        XCTAssertFalse(track.isSupported(gap.center))
        XCTAssertFalse(track.isSupported(TMVector(x: -10, y: 500)))
        XCTAssertEqual(track.surface(at: ruler.center), .ruler)
    }

    func testRacerCrossesGapOnRulerWhileUnbridgedRacerFalls() {
        let gap = TrackGap(id: "seam", center: TMVector(x: 920, y: 500), size: TMVector(x: 150, y: 1000))
        let ruler = TrackHazard(id: "bridge", kind: .ruler, center: TMVector(x: 920, y: 500), size: TMVector(x: 360, y: 190))
        let bridged = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack(hazards: [ruler], gaps: [gap]))
        let open = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack(gaps: [gap]))
        drive(bridged, seconds: 5.2)
        drive(open, seconds: 5.2)
        XCTAssertGreaterThan(bridged.player!.position.x, 1000)
        XCTAssertFalse(bridged.player!.isEliminated)
        XCTAssertTrue(open.player!.isFalling)
    }

    func testAirborneCarCanJumpAcrossUnsupportedGap() {
        let toast = TrackHazard(id: "ramp", kind: .toast, center: TMVector(x: 770, y: 500), size: TMVector(x: 160, y: 210))
        let gap = TrackGap(id: "small-gap", center: TMVector(x: 860, y: 500), size: TMVector(x: 90, y: 1000))
        let jumping = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack(hazards: [toast], gaps: [gap]))
        let grounded = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack(gaps: [gap]))
        drive(jumping, seconds: 5.3)
        drive(grounded, seconds: 5.3)
        XCTAssertGreaterThan(jumping.player!.position.x, 1000)
        XCTAssertFalse(jumping.player!.isEliminated)
        XCTAssertTrue(grounded.player!.isFalling)
    }

    func testOnlyARealFallAnimatesTheCarAndMarksItsActualReturnPoint() throws {
        let gap = TrackGap(id: "seam", center: TMVector(x: 720, y: 500), size: TMVector(x: 100, y: 1000))
        let race = RaceEngine(player: Driver.roster[0], difficulty: .spicy, track: emptyTrack(gaps: [gap]))
        func visual(_ reduced: Bool = false) throws -> RaceRecoveryVisual {
            try XCTUnwrap(race.player).recoveryVisual(at: race.roundTime, reduceMotion: reduced)
        }
        func cue() throws -> RaceGateStep {
            RaceGateStep(for: try XCTUnwrap(race.player), in: race)
        }
        XCTAssertNil(try visual().markerCenter)
        XCTAssertEqual(try cue(), .route)
        for _ in 0..<900 {
            race.update(dt: 1.0 / 120)
            if race.player!.isFalling && race.player!.fallTime > 0.20 { break }
        }
        XCTAssertTrue(race.player!.isFalling)
        XCTAssertEqual(try cue(), .fall)
        XCTAssertLessThan(try visual().modelScale, 1)
        XCTAssertEqual(try visual().markerCenter, race.player!.position)
        XCTAssertEqual(try visual(true).roll, 0)
        for _ in 0..<240 {
            race.update(dt: 1.0 / 120)
            if !race.player!.isFalling { break }
        }
        XCTAssertEqual(try cue(), .land)
        let landing = try XCTUnwrap(try visual().markerCenter)
        XCTAssertEqual(landing, race.player!.position)
        XCTAssertTrue(race.track.isSupported(landing))
        XCTAssertGreaterThan(try visual().lift, 0)
        XCTAssertEqual(try visual(true).modelScale, 1)
        XCTAssertEqual(try visual(true).markerCenter, landing)
        race.paused = true
        let scale = try visual().modelScale
        race.update(dt: 0.25)
        XCTAssertEqual(try visual().modelScale, scale)
        XCTAssertEqual(try cue(), .land)
        race.paused = false
        drive(race, seconds: 0.4)
        XCTAssertEqual(try visual().modelScale, 1)
        XCTAssertEqual(try visual().markerCenter, landing)
        XCTAssertEqual(try cue(), .land)
        drive(race, seconds: 0.3)
        XCTAssertNil(try visual().markerCenter)
        XCTAssertEqual(try cue(), .route)
    }

    func testEarlyFallReturnsToSupportedValidatedRouteAndPauseFreezesRecovery() {
        let gap = TrackGap(id: "open-seam", center: TMVector(x: 720, y: 500), size: TMVector(x: 100, y: 1000))
        let engine = RaceEngine(player: Driver.roster[0], difficulty: .spicy, track: emptyTrack(gaps: [gap]))
        let id = engine.player!.id
        for _ in 0..<300 {
            engine.update(dt: 1.0 / 60)
            if engine.recoveryTimeRemaining(for: id) > 0 { break }
        }
        XCTAssertGreaterThan(engine.recoveryTimeRemaining(for: id), 0)
        XCTAssertEqual(engine.recoveryCount(for: id), 1)
        XCTAssertFalse(engine.player!.isEliminated)
        XCTAssertTrue(engine.player!.isFalling)
        XCTAssertTrue(engine.events.contains { $0.kind == .fall && $0.racerID == id })
        let validatedDistance = engine.player!.checkpointDistance
        let remaining = engine.recoveryTimeRemaining(for: id)
        let raceTime = engine.roundTime
        engine.paused = true
        drive(engine, seconds: 2)
        XCTAssertEqual(engine.recoveryTimeRemaining(for: id), remaining)
        XCTAssertEqual(engine.roundTime, raceTime)
        engine.paused = false
        for _ in 0..<120 {
            engine.update(dt: 1.0 / 120)
            if engine.recoveryTimeRemaining(for: id) == 0 { break }
        }
        // The spicy return takes 1.2 seconds, so allow the final fraction after the one-second loop.
        for _ in 0..<60 where engine.recoveryTimeRemaining(for: id) > 0 { engine.update(dt: 1.0 / 120) }
        XCTAssertEqual(engine.recoveryTimeRemaining(for: id), 0)
        XCTAssertFalse(engine.player!.isFalling)
        XCTAssertFalse(engine.player!.isEliminated)
        XCTAssertTrue(engine.track.isSupported(engine.player!.position))
        XCTAssertLessThanOrEqual(engine.player!.progress, validatedDistance)
        XCTAssertEqual(engine.player!.completedLaps, 0)
        XCTAssertLessThanOrEqual(engine.player!.boostCharge, 0.6)
        let position = engine.player!.position
        drive(engine, seconds: 2, input: RaceInput(steering: -0.8, brake: true))
        XCTAssertGreaterThan(engine.player!.position.distance(to: position), 30)
        XCTAssertEqual(engine.recoveryCount(for: id), 1, "The returned car must accept a real escape manoeuvre.")
    }

    func testHumanKeepsRecoveringAfterNinetySecondsUntilTheyFinish() {
        let engine = RaceEngine(player: Driver.roster[6], difficulty: .spicy)
        drive(engine, seconds: 125)
        XCTAssertEqual(engine.phase, .racing)
        XCTAssertGreaterThan(engine.roundTime, 120)
        XCTAssertFalse(engine.player!.isEliminated)
        XCTAssertFalse(engine.player!.isFinished)
        XCTAssertNil(engine.player!.finishTime)
        XCTAssertGreaterThan(engine.recoveryCount(for: engine.player!.id), 3)
        XCTAssertEqual(engine.cameraSubjects.map(\.id), [engine.player!.id])
        XCTAssertTrue(engine.results.allSatisfy { !$0.isDNF })
        XCTAssertEqual(engine.scores.values.reduce(0, +), 0)
    }

    func testHouseholdObstacleIsSolidAndProducesCollisionFeedback() {
        let obstacle = TrackObstacle(id: "block", kind: .sugar, center: TMVector(x: 800, y: 465), size: TMVector(x: 120, y: 120))
        let engine = RaceEngine(player: Driver.roster[0], difficulty: .spicy, track: emptyTrack(obstacles: [obstacle]))
        drive(engine, seconds: 5)
        XCTAssertLessThan(engine.player!.position.x, 725)
        XCTAssertTrue(engine.events.contains { $0.kind == .collision && $0.racerID == engine.player?.id })
    }

    func testBackwardsDrivingCannotEarnCheckpointOrLapProgress() {
        let engine = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        // Rotate in a small braking circle. Physical proximity to the start cannot count as a lap.
        drive(engine, seconds: 8, input: RaceInput(steering: 1, brake: true))
        XCTAssertEqual(engine.player!.completedLaps, 0)
        XCTAssertLessThan(engine.player!.progress, 200)
        XCTAssertEqual(engine.player!.checkpoint, 1)
    }

    func testBedroomCupRivalsKeepRacingAcrossLapLinesAndWindowResizes() {
        let lola = Driver.roster.first { $0.id == "lola" }!
        let standard = RaceEngine(player: lola, seed: 3, mode: .houseCup)
        let resized = RaceEngine(player: lola, seed: 3, mode: .houseCup)
        XCTAssertTrue(standard.racers.contains { $0.id == "papi" })
        for engine in [standard, resized] {
            for _ in 0..<1200 where engine.phase != .roundOver { engine.updateDemo(dt: 0.1) }
            XCTAssertEqual(engine.phase, .roundOver)
            engine.startNextRound()
            XCTAssertEqual(engine.track.id, "unicorn-bedroom")
            _ = engine.drainEvents()
        }

        var laps = Set<Int>()
        var falls: [String: Int] = [:]
        var maximumDivergence = 0.0
        for frame in 0..<1800 {
            // Alternating narrow and wide framings must never move a rival on the track.
            resized.viewportSize = frame % 60 < 30 ? TMVector(x: 340, y: 300) : TMVector(x: 1800, y: 900)
            standard.updateDemo(dt: 0.1)
            resized.updateDemo(dt: 0.1)
            for (reference, observed) in zip(standard.racers, resized.racers) {
                maximumDivergence = max(maximumDivergence, reference.position.distance(to: observed.position))
            }
            for event in resized.drainEvents() where event.kind == .fall {
                if let id = event.racerID { falls[id, default: 0] += 1 }
            }
            laps.insert(resized.player!.completedLaps)
            if resized.phase == .roundOver { break }
        }
        XCTAssertEqual(laps, Set([0, 1, 2, 3]))
        XCTAssertEqual(resized.phase, .roundOver)
        XCTAssertEqual(maximumDivergence, 0, accuracy: 1e-8)
        for racer in resized.racers {
            XCTAssertEqual(resized.recoveryCount(for: racer.id), falls[racer.id, default: 0],
                           "A racing car can only be repositioned after a real fall: \(racer.id)")
        }
    }

    func testHumanStaysInsideActualNarrowViewportAfterResize() {
        let engine = RaceEngine(player: Driver.roster[1])
        drive(engine, seconds: 5)
        engine.viewportSize = TMVector(x: 360, y: 1050)
        for _ in 0..<600 {
            engine.update(dt: 1.0 / 60)
            let player = engine.player!
            XCTAssertFalse(player.isEliminated)
            XCTAssertLessThan(abs(player.position.x - engine.cameraCenter.x), engine.viewportSize.x / 2)
            XCTAssertLessThan(abs(player.position.y - engine.cameraCenter.y), engine.viewportSize.y / 2)
        }
    }

    func testSoloCameraKeepsLivingDriverVisibleWhenAnAILeads() {
        // Deliberately trail the pack, independently of manual steering agility.
        // The old leader camera lost Rita when an AI pulled too far ahead.
        let engine = RaceEngine(player: Driver.roster[0], difficulty: .spicy, seed: 2)
        engine.viewportSize = TMVector(x: 1000, y: 650)
        var aiLed = false
        var furthestRatio = 0.0
        for _ in 0..<Int(32 * 60) {
            var controls = routeInput(engine)
            controls.throttle = 0.65
            engine.update(dt: 1.0 / 60, input: controls)
            aiLed = aiLed || (engine.leader.map { !$0.isHuman } ?? false)
            let delta = engine.player!.position - engine.cameraCenter
            furthestRatio = max(furthestRatio, abs(delta.x) / 500, abs(delta.y) / 325)
            XCTAssertEqual(engine.cameraSubjects.map(\.id), [engine.player!.id])
        }
        XCTAssertTrue(aiLed, "This regression must actually include an AI leading the human.")
        XCTAssertLessThan(furthestRatio, 1)
        XCTAssertFalse(engine.player!.isEliminated)
    }

    func testDuelCameraFollowsBothHumansAndResizeCannotEliminateEither() {
        let engine = RaceEngine(player: Driver.roster[1], secondPlayer: Driver.roster[2], track: emptyTrack())
        engine.viewportSize = TMVector(x: 400, y: 300)
        drive(engine, seconds: 8, secondInput: RaceInput(throttle: 0))
        let humans = engine.racers.filter(\.isHuman)
        XCTAssertEqual(engine.cameraSubjects.map(\.id), humans.map(\.id))
        let midpoint = (humans[0].position + humans[1].position) / 2
        XCTAssertLessThan(engine.cameraCenter.distance(to: midpoint), 50)
        XCTAssertGreaterThan(humans[0].position.distance(to: humans[1].position), 800)
        XCTAssertFalse(humans.contains(where: \.isEliminated))
        XCTAssertTrue(humans.allSatisfy { engine.recoveryCount(for: $0.id) == 0 })
    }

    func testLeadingAICannotBeEliminatedByStationaryHumansCamera() {
        let engine = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        engine.viewportSize = TMVector(x: 400, y: 300)
        var leaderWasOutside = false
        for _ in 0..<Int(100 * 60) {
            let previousLeader = engine.leader
            engine.update(dt: 1.0 / 60, input: RaceInput(throttle: 0))
            if let leader = previousLeader, !leader.isHuman,
               abs(leader.position.x - engine.cameraCenter.x) > 250 {
                leaderWasOutside = true
                let now = engine.racers.first { $0.id == leader.id }!
                XCTAssertFalse(now.isEliminated)
            }
        }
        XCTAssertTrue(leaderWasOutside)
        XCTAssertEqual(engine.phase, .racing)
        XCTAssertFalse(engine.player!.isFinished)
        XCTAssertNil(engine.roundWinnerID)
    }

    func testRivalsAreSeededAndIncludeAllPersonalitiesOverMultipleMatches() {
        let first = RaceEngine(player: Driver.roster[1], seed: 57)
        let replay = RaceEngine(player: Driver.roster[1], seed: 57)
        XCTAssertEqual(first.racers.map(\.id), replay.racers.map(\.id))
        var rivals = Set<String>()
        for seed in 1...12 {
            let match = RaceEngine(player: Driver.roster[1], seed: UInt64(seed))
            rivals.formUnion(match.racers.filter { !$0.isHuman }.map(\.driver.id))
        }
        XCTAssertEqual(rivals, Set(Driver.roster.filter { $0.id != "bob" }.map(\.id)))
    }

    func testAChampionshipFinishesAtThreePointsOnlyAfterRealHumanFinishes() {
        let engine = RaceEngine(player: Driver.roster[6], seed: 42)
        var rounds = 0
        while engine.phase != .finished && rounds < 9 {
            finish(engine)
            rounds += 1
            XCTAssertTrue(engine.player!.isFinished)
            XCTAssertGreaterThan((engine.player!.finishTime ?? 0) / Double(engine.lapsToFinish), 11.25)
            XCTAssertEqual(engine.scores.values.reduce(0, +), rounds)
            XCTAssertEqual(engine.results.count, 4)
            XCTAssertEqual(engine.results.first?.racerID, engine.roundWinnerID)
            if engine.phase == .roundOver { engine.startNextRound() }
        }
        XCTAssertEqual(engine.phase, .finished)
        XCTAssertNotNil(engine.winnerID)
        XCTAssertEqual(engine.scores[engine.winnerID!], 3)
        XCTAssertLessThanOrEqual(rounds, 9)
    }

    func testLightAssistanceCannotCompleteALapWithoutSteering() {
        for index in Driver.roster.indices {
            let engine = RaceEngine(player: Driver.roster[index], seed: UInt64(index + 1))
            for _ in 0..<Int(100 * 60) {
                engine.update(dt: 1.0 / 60)
            }
            XCTAssertEqual(engine.player!.completedLaps, 0, engine.player!.driver.name)
            XCTAssertEqual(engine.phase, .racing)
            XCTAssertNil(engine.player!.finishTime)
            XCTAssertGreaterThan(engine.recoveryCount(for: engine.player!.id), 0)
        }
    }

    func testManualSteeringAndBrakeOverrideAssistance() {
        for input in [RaceInput(steering: 0.015), RaceInput(steering: -0.015), RaceInput(brake: true)] {
            let easy = RaceEngine(player: Driver.roster[1], difficulty: .picnic, track: emptyTrack())
            let free = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
            drive(easy, seconds: 4, input: RaceInput(steering: -0.03))
            drive(free, seconds: 4, input: RaceInput(steering: -0.03))
            drive(easy, seconds: 0.5, input: input)
            drive(free, seconds: 0.5, input: input)
            XCTAssertEqual(easy.player!.heading, free.player!.heading, accuracy: 0.000001)
            XCTAssertEqual(easy.player!.speed, free.player!.speed, accuracy: 0.000001)
        }
    }

    func testReleasedDirectionOnlyDampsASmallStraightLineWobble() {
        let easy = RaceEngine(player: Driver.roster[1], difficulty: .picnic, track: emptyTrack())
        let free = RaceEngine(player: Driver.roster[1], difficulty: .spicy, track: emptyTrack())
        drive(easy, seconds: 4, input: RaceInput(steering: -0.03))
        drive(free, seconds: 4, input: RaceInput(steering: -0.03))
        let wobble = abs(easy.player!.heading)
        XCTAssertGreaterThan(wobble, 0.03)
        drive(easy, seconds: 0.6)
        drive(free, seconds: 0.6)
        XCTAssertLessThan(abs(easy.player!.heading), wobble * 0.65)
        XCTAssertEqual(abs(free.player!.heading), wobble, accuracy: 0.000001)
    }

    func testNoviceSteeringGetsAFullTimedRaceWithLeadChangesAndAnEarnedPodium() {
        var leadChanges = 0
        var humanWins = 0
        var totalDrivingTime = 0.0
        for seed in 1...4 {
            let engine = RaceEngine(player: Driver.roster[6], seed: UInt64(seed))
            var controls = RaceInput()
            var leaderID: String?
            for frame in 0..<Int(150 * 60) {
                if frame % 15 == 0 { controls = routeInput(engine, novice: true) }
                // A 100 ms directional press, then release until the next 4 Hz
                // decision. The previous continuous 80% value was not a touch input.
                if frame % 15 == 6 { controls.steering = 0 }
                engine.update(dt: 1.0 / 60, input: controls)
                if engine.phase == .racing && !engine.player!.isFinished && engine.recoveryTimeRemaining(for: engine.player!.id) == 0 { totalDrivingTime += 1.0 / 60 }
                if let id = engine.leader?.id, id != leaderID {
                    if leaderID != nil { leadChanges += 1 }
                    leaderID = id
                }
                if engine.phase == .roundOver { break }
            }
            XCTAssertEqual(engine.phase, .roundOver)
            XCTAssertGreaterThan((engine.player!.finishTime ?? 0) / Double(engine.lapsToFinish), 11.25)
            XCTAssertLessThan(engine.player!.finishTime ?? .infinity, 90)
            XCTAssertEqual(engine.player!.completedLaps, engine.lapsToFinish)
            XCTAssertEqual(engine.scores.values.reduce(0, +), 1)
            if engine.roundWinnerID == engine.player!.id { humanWins += 1 }
        }
        // The human-sized kitchen loop is shorter than the old oversized
        // table. Its three laps must still contain sustained actual driving.
        XCTAssertGreaterThan(totalDrivingTime / 4 / 3, 11.25, "Each of the three laps must contain actual driving time.")
        XCTAssertGreaterThan(leadChanges, 10)
        XCTAssertGreaterThan(humanWins, 0)
        XCTAssertLessThan(humanWins, 4, "The help must not guarantee a podium.")
    }

    func testDuelWaitsForSecondHumanBeyondNinetySecondsAndKeepsTheirCamera() {
        let engine = RaceEngine(player: Driver.roster[6], secondPlayer: Driver.roster[1], seed: 2)
        let firstID = engine.racers.first { $0.playerIndex == 0 }!.id
        let secondID = engine.racers.first { $0.playerIndex == 1 }!.id
        for _ in 0..<Int(110 * 60) {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: firstID), secondInput: RaceInput(throttle: 0))
        }
        XCTAssertEqual(engine.phase, .racing)
        XCTAssertTrue(engine.isFinished(for: firstID))
        XCTAssertFalse(engine.isFinished(for: secondID))
        XCTAssertEqual(engine.cameraSubjects.map(\.id), [secondID])
        let firstTime = engine.racers.first { $0.id == firstID }!.finishTime
        for _ in 0..<Int(150 * 60) {
            engine.update(dt: 1.0 / 60, input: RaceInput(throttle: 0), secondInput: engine.demoInput(for: secondID))
            if engine.phase == .roundOver { break }
        }
        XCTAssertEqual(engine.phase, .roundOver)
        XCTAssertTrue(engine.isFinished(for: secondID))
        XCTAssertEqual(engine.racers.first { $0.id == firstID }!.finishTime, firstTime)
        XCTAssertGreaterThan(engine.racers.first { $0.id == secondID }!.finishTime ?? 0, 110)
        XCTAssertTrue(engine.results.filter { $0.racerID == firstID || $0.racerID == secondID }.allSatisfy { !$0.isDNF && $0.finishTime != nil })
    }

    func testFinishLineRecordsActualTimesAndFinishingCoastsBeforePublishingResults() {
        let engine = RaceEngine(player: Driver.roster[6], seed: 1)
        var crossings: [String: Double] = [:]
        var lastTime = 0.0
        for _ in 0..<Int(150 * 60) {
            engine.update(dt: 1.0 / 60, input: routeInput(engine))
            for event in engine.drainEvents() where event.kind == .finishedRacer {
                let id = event.racerID!
                XCTAssertNil(crossings[id], "Each arrival must emit once.")
                let racer = engine.racers.first { $0.id == id }!
                XCTAssertTrue(racer.isFinished)
                XCTAssertEqual(racer.completedLaps, engine.lapsToFinish)
                XCTAssertGreaterThan(racer.finishTime!, lastTime)
                XCTAssertLessThanOrEqual(racer.finishTime!, engine.roundTime)
                crossings[id] = racer.finishTime
            }
            lastTime = engine.roundTime
            if engine.phase == .finishing { break }
        }
        XCTAssertEqual(engine.phase, .finishing)
        XCTAssertEqual(engine.results.count, 4)
        XCTAssertEqual(engine.scores.values.reduce(0, +), 0, "No podium is published before the finishing transition.")
        XCTAssertNotNil(engine.roundWinnerID)
        let first = engine.results.first!
        XCTAssertEqual(first.rank, 1)
        XCTAssertEqual(first.finishTime, crossings[first.racerID])
        for result in engine.results {
            if result.isDNF { XCTAssertNil(result.rank); XCTAssertNil(result.finishTime) }
            else { XCTAssertEqual(result.finishTime, crossings[result.racerID]) }
        }
        let publishedTimes = engine.results
        let position = engine.player!.position
        let speed = engine.player!.speed
        let time = engine.roundTime
        drive(engine, seconds: 1)
        XCTAssertEqual(engine.phase, .finishing)
        XCTAssertEqual(engine.roundTime, time)
        XCTAssertLessThan(engine.player!.speed, speed)
        XCTAssertGreaterThan(engine.player!.position.distance(to: position), 0)
        engine.paused = true
        let remainingPhase = engine.phaseTime
        drive(engine, seconds: 3)
        XCTAssertEqual(engine.phaseTime, remainingPhase)
        engine.paused = false
        drive(engine, seconds: 2)
        XCTAssertEqual(engine.phase, .roundOver)
        XCTAssertEqual(engine.results, publishedTimes)
        XCTAssertEqual(engine.scores.values.reduce(0, +), 1)
        XCTAssertTrue(engine.events.contains { $0.kind == .roundWon })
    }

    func testAIGraceProducesDNFWithoutAnInventedTime() {
        // Prune's longer garage race leaves two drivers beyond the grace period.
        let engine = RaceEngine(player: Driver.roster[4], seed: 1, track: .garageWorkshop)
        finish(engine)
        let unfinished = engine.results.filter(\.isDNF)
        XCTAssertFalse(unfinished.isEmpty, "This seed must exercise the grace-period DNF path.")
        XCTAssertTrue(unfinished.allSatisfy { $0.finishTime == nil && $0.rank == nil })
        XCTAssertTrue(engine.results.filter { !$0.isDNF }.allSatisfy { $0.finishTime != nil && $0.rank != nil })
        XCTAssertEqual(engine.roundTime - engine.player!.finishTime!, engine.aiFinishGraceDuration, accuracy: 0.02)
        XCTAssertEqual(engine.results.count, 4)
    }

    func testLapFinishesAtTheLinePlaneRatherThanTheNearbyCheckpointRadius() throws {
        let base = emptyTrack()
        let track = BreakfastTrack(id: "finish-line", name: "Finish", subtitle: "", size: base.size, route: base.route,
                                   roadWidth: 240, obstacles: [], hazards: [], gaps: [], lapsToFinish: 1)
        let engine = RaceEngine(player: Driver.roster[6], track: track)
        var sawBeforeLine = false
        var lastPosition = engine.player!.position
        for _ in 0..<Int(60 * 120) {
            engine.update(dt: 1.0 / 120, input: routeInput(engine))
            let player = engine.player!
            if player.checkpoint == 0 && player.position.distance(to: track.route[0]) < 75 && player.position.y > 500 {
                sawBeforeLine = true
                XCTAssertEqual(player.completedLaps, 0)
                XCTAssertFalse(player.isFinished)
                XCTAssertNil(player.finishTime)
            }
            if player.isFinished {
                XCTAssertGreaterThan(lastPosition.y, 500)
                XCTAssertLessThanOrEqual(player.position.y, 500)
                XCTAssertEqual(player.completedLaps, 1)
                let fraction = try XCTUnwrap(track.finishLine.crossingFraction(from: lastPosition, to: player.position))
                XCTAssertEqual(player.finishTime!, engine.roundTime - (1 - fraction) / 120, accuracy: 0.000001)
                break
            }
            lastPosition = player.position
        }
        XCTAssertTrue(sawBeforeLine)
        XCTAssertTrue(engine.player!.isFinished)
    }

    func testElevationZonesInterpolateAndLastZoneWinsWithoutChangingKitchenHeight() {
        let bed = TrackElevationZone(id: "bed", center: TMVector(x: 500, y: 500), size: TMVector(x: 500, y: 400), startHeight: 300, endHeight: 300)
        let ramp = TrackElevationZone(id: "ramp", center: TMVector(x: 800, y: 500), size: TMVector(x: 400, y: 180), startHeight: 300, endHeight: 0)
        let base = emptyTrack()
        let track = BreakfastTrack(id: "levels", name: "Levels", subtitle: "", size: base.size, route: base.route,
                                   roadWidth: base.roadWidth, obstacles: [], hazards: [], gaps: [], elevationZones: [bed, ramp])
        XCTAssertEqual(track.elevation(at: TMVector(x: 500, y: 500)), 300)
        XCTAssertEqual(track.elevation(at: TMVector(x: 600, y: 500)), 300)
        XCTAssertEqual(track.elevation(at: TMVector(x: 800, y: 500)), 150)
        XCTAssertEqual(track.elevation(at: TMVector(x: 1000, y: 500)), 0)
        XCTAssertEqual(track.elevation(at: TMVector(x: 800, y: 900)), 0)
        XCTAssertEqual(BreakfastTrack.standard.elevation(at: TMVector(x: 800, y: 500)), 0)
    }

    func testBedroomRouteHasContinuousRampsAndThreeRealLaps() {
        let track = BreakfastTrack.unicornBedroom
        XCTAssertEqual(track.lapsToFinish, 3)
        var largestHeightStep = 0.0
        var previousHeight = track.elevation(at: track.route[0])
        for index in track.route.indices {
            let start = track.route[index], end = track.route[(index + 1) % track.route.count]
            let samples = Int(ceil(start.distance(to: end) / 5))
            for n in 0...samples {
                let position = start + (end - start) * (Double(n) / Double(samples))
                XCTAssertTrue(track.isSupported(position))
                let height = track.elevation(at: position)
                largestHeightStep = max(largestHeightStep, abs(height - previousHeight))
                previousHeight = height
            }
        }
        XCTAssertLessThan(largestHeightStep, 4)
        let engine = RaceEngine(player: Driver.roster[6], seed: 3, track: track)
        var visitedBed = false, visitedFloor = false, visitedDescent = false, visitedHouse = false
        for _ in 0..<Int(180 * 60) {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: engine.player!.id))
            let position = engine.player!.position
            let height = track.elevation(at: position)
            visitedBed = visitedBed || height > 295
            visitedFloor = visitedFloor || height < 5
            visitedDescent = visitedDescent || (UnicornBedroomLayout.downhill.contains(position) && height > 30 && height < 270)
            visitedHouse = visitedHouse || UnicornBedroomLayout.isInsideHouse(position)
            if engine.phase == .roundOver { break }
        }
        XCTAssertEqual(engine.phase, .roundOver)
        XCTAssertTrue(visitedBed && visitedFloor && visitedDescent && visitedHouse)
        XCTAssertEqual(engine.player!.completedLaps, 3)
        XCTAssertGreaterThan((engine.player!.finishTime ?? 0) / Double(engine.lapsToFinish), 11.25)
        XCTAssertLessThan(engine.player!.finishTime ?? .infinity, 120)
        XCTAssertEqual(engine.results.count, 4)
    }

    func testBedroomDuelWaitsForBothDriversToFinish() {
        let engine = RaceEngine(player: Driver.roster[6], secondPlayer: Driver.roster[1], seed: 3, track: .unicornBedroom)
        let first = engine.racers[0].id, second = engine.racers[1].id
        for _ in 0..<Int(115 * 60) {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: first), secondInput: RaceInput(throttle: 0))
        }
        XCTAssertTrue(engine.isFinished(for: first))
        XCTAssertFalse(engine.isFinished(for: second))
        XCTAssertEqual(engine.phase, .racing)
        XCTAssertEqual(engine.cameraSubjects.map(\.id), [second])
        for _ in 0..<Int(180 * 60) {
            engine.update(dt: 1.0 / 60, input: RaceInput(throttle: 0), secondInput: engine.demoInput(for: second))
            if engine.phase == .roundOver { break }
        }
        XCTAssertEqual(engine.phase, .roundOver)
        XCTAssertTrue(engine.isFinished(for: second))
        XCTAssertGreaterThan(engine.racers[1].finishTime ?? 0, 115)
        XCTAssertFalse(engine.results.first { $0.racerID == second }!.isDNF)
    }

    func testResultsWaitForExplicitNextRound() {
        let engine = RaceEngine(player: Driver.roster[0])
        finish(engine)
        XCTAssertEqual(engine.phase, .roundOver)
        let finalPositions = engine.racers.map(\.position)
        let score = engine.scores
        drive(engine, seconds: 30)
        XCTAssertEqual(engine.scores, score)
        XCTAssertEqual(engine.racers.map(\.position), finalPositions)
        engine.startNextRound()
        XCTAssertEqual(engine.phase, .countdown)
        XCTAssertEqual(engine.roundNumber, 2)
        XCTAssertEqual(engine.scores, score)
        XCTAssertTrue(engine.racers.allSatisfy { !$0.isEliminated })
    }
}
