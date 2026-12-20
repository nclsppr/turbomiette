import XCTest
@testable import TurboMietteCore

final class RaceCockpitCameraTests: XCTestCase {
    private func racer(at position: TMVector = TMVector(x: 1000, y: 1000), heading: Double = 0) -> RacerState {
        RacerState(id: "camera-driver", driver: Driver.roster[0], playerIndex: 0, position: position, heading: heading)
    }

    private func rampTrack() -> BreakfastTrack {
        BreakfastTrack(id: "camera-ramp", name: "Ramp", subtitle: "Ramp", size: TMVector(x: 3000, y: 3000),
            route: [TMVector(x: 400, y: 400), TMVector(x: 2400, y: 400), TMVector(x: 2400, y: 2400), TMVector(x: 400, y: 2400)],
            roadWidth: 240, obstacles: [], hazards: [], gaps: [], elevationZones: [
                TrackElevationZone(id: "ramp", center: TMVector(x: 1000, y: 1000), size: TMVector(x: 200, y: 200), startHeight: 100, endHeight: 150)
            ])
    }

    private func assertFinite(_ pose: RaceCameraPose, file: StaticString = #filePath, line: UInt = #line) {
        for value in [pose.worldPosition.x, pose.worldPosition.y, pose.worldPosition.z,
                      pose.worldForward.x, pose.worldForward.y, pose.worldForward.z,
                      pose.pitch, pose.heading, pose.fieldOfViewInDegrees,
                      pose.steeringWheelAngle, pose.speedNeedleAngle] {
            XCTAssertTrue(value.isFinite, file: file, line: line)
        }
        let length = sqrt(pose.worldForward.x * pose.worldForward.x + pose.worldForward.y * pose.worldForward.y + pose.worldForward.z * pose.worldForward.z)
        XCTAssertEqual(length, 1, accuracy: 1e-12, file: file, line: line)
        XCTAssertLessThanOrEqual(abs(pose.pitch), RaceCockpitCamera.maximumPitch, file: file, line: line)
        XCTAssertGreaterThanOrEqual(pose.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView, file: file, line: line)
        XCTAssertLessThanOrEqual(pose.fieldOfViewInDegrees, RaceCockpitCamera.boostedFieldOfView, file: file, line: line)
        XCTAssertEqual(pose.worldUp, SIMD3(0, 1, 0), file: file, line: line)
    }

    func testSpeedGaugeReadsActualSpeedEvenWithReducedMotion() {
        var camera = RaceCockpitCamera()
        var driver = racer()
        for (speed, fraction) in [(-10.0, 0.75), (0, 0.75), (300, 0), (600, -0.75), (950, -0.75), (.nan, 0.75)] {
            driver.speed = speed
            let pose = camera.update(racer: driver, track: rampTrack(), dt: 0, reduceMotion: true)
            XCTAssertEqual(pose.speedNeedleAngle, fraction * .pi, accuracy: 1e-12)
            XCTAssertEqual(pose.steeringWheelAngle, 0)
        }
    }

    func testCockpitFollowsTheSameTicksOnFastDisplays() throws {
        let driver = try XCTUnwrap(Driver.roster.first { $0.id == "malia" })
        func sample(hz: Int, demo: Bool) throws -> [Int: RaceCameraPose] {
            let engine = RaceEngine(player: driver, track: .unicornBedroom)
            var camera = RaceCockpitCamera()
            var poses = [Int: RaceCameraPose]()
            let dt = 1 / Double(hz)
            for _ in 0..<(9 * hz) {
                if demo { engine.updateDemo(dt: dt) }
                else { engine.update(dt: dt, input: RaceInput(steering: 0.7)) }
                let player = try XCTUnwrap(engine.player)
                let pose = camera.update(racer: player, engine: engine, dt: dt,
                    reduceMotion: false, recoveryCount: engine.recoveryCount(for: player.id))
                guard engine.phase == .racing else { continue }
                let tick = Int((engine.roundTime * 120).rounded())
                if let previous = poses[tick] {
                    XCTAssertEqual(pose, previous, "Repeated tick \(tick) at \(hz) Hz")
                }
                poses[tick] = pose
            }
            return poses
        }
        for demo in [false, true] {
            let reference = try sample(hz: demo ? 60 : 120, demo: demo)
            XCTAssertEqual(reference.count, demo ? 361 : 721)
            XCTAssertTrue(reference.values.contains { abs($0.steeringWheelAngle) > 0.25 })
            for hz in demo ? [120, 144, 240] : [144, 240] {
                let poses = try sample(hz: hz, demo: demo)
                XCTAssertEqual(poses.count, reference.count)
                for (tick, pose) in reference {
                    XCTAssertEqual(poses[tick], pose, "Tick \(tick) at \(hz) Hz")
                }
            }
        }
    }

    func testCockpitKeepsCoastingAfterTheRaceClockStops() throws {
        let driver = try XCTUnwrap(Driver.roster.first { $0.id == "baron" })
        let engine = RaceEngine(player: driver, seed: 2, track: .christmasGarden)
        var camera = RaceCockpitCamera()
        func sample(_ dt: Double) throws -> RaceCameraPose {
            engine.updateDemo(dt: dt)
            let player = try XCTUnwrap(engine.player)
            return camera.update(racer: player, engine: engine, dt: dt,
                reduceMotion: false, recoveryCount: engine.recoveryCount(for: player.id))
        }
        for _ in 0..<(120 * 60) {
            if engine.phase == .finishing { break }
            _ = try sample(1.0 / 60)
        }
        XCTAssertEqual(engine.phase, .finishing)
        let time = engine.roundTime
        let original = try sample(0)
        for _ in 0..<3 { XCTAssertEqual(try sample(1.0 / 240), original) }
        let next = try sample(1.0 / 240)
        XCTAssertLessThan(abs(next.steeringWheelAngle), abs(original.steeringWheelAngle))
        XCTAssertEqual(engine.roundTime, time)
    }

    func testWheelFollowsHeadingRateAcrossWrapAtDifferentFrameRates() {
        func wheel(_ rate: Int, direction: Double) -> Double {
            var camera = RaceCockpitCamera()
            let track = rampTrack()
            var driver = racer(heading: direction * (.pi - 0.2))
            driver.drift = 0.8
            var pose = camera.update(racer: driver, track: track, dt: 0, reduceMotion: false)
            for _ in 0..<rate {
                driver.heading += direction * 2 / Double(rate)
                pose = camera.update(racer: driver, track: track, dt: 1 / Double(rate), reduceMotion: false)
                XCTAssertEqual(camera.update(racer: driver, track: track, dt: 0, reduceMotion: false), pose)
            }
            return pose.steeringWheelAngle
        }
        for rate in [30, 60, 120] {
            for side in [-1.0, 1.0] {
                XCTAssertEqual(wheel(rate, direction: side), side * 0.36 * (1 - exp(-14.0)), accuracy: 1e-12)
            }
        }
    }

    func testWheelDiscardsSpinAfterRecoveryAndMotionPreferenceChanges() {
        var camera = RaceCockpitCamera()
        let track = rampTrack()
        var driver = racer()
        func steer(_ heading: Double, reduced: Bool = false, rescues: Int = 0) -> Double {
            driver.heading = heading
            return camera.update(racer: driver, track: track, dt: 0.1, reduceMotion: reduced,
                                 recoveryCount: rescues).steeringWheelAngle
        }
        XCTAssertEqual(steer(0), 0)
        XCTAssertEqual(steer(1), 0.65 * (1 - exp(-1.4)), accuracy: 1e-12)
        XCTAssertEqual(steer(2, reduced: true), 0)
        XCTAssertEqual(steer(-2), 0)
        XCTAssertLessThan(steer(-2.1), 0)
        driver.isFalling = true
        XCTAssertEqual(steer(3), 0)
        driver.isFalling = false
        XCTAssertEqual(steer(2), 0)
        XCTAssertGreaterThan(steer(2.3), 0)
        XCTAssertEqual(steer(-1, rescues: 1), 0)
    }

    func testCockpitIsSoloAndDuelKeepsSharedOverview() throws {
        XCTAssertEqual(RaceCameraMode.cockpit.effectiveMode(localPlayerCount: 1), .cockpit)
        for count in [0, 2, 3] {
            XCTAssertEqual(RaceCameraMode.cockpit.effectiveMode(localPlayerCount: count), .overview)
        }
        XCTAssertEqual(RaceCameraMode.overview.effectiveMode(localPlayerCount: 1), .overview)
        let stored = try JSONEncoder().encode(RaceCameraMode.cockpit)
        XCTAssertEqual(try JSONDecoder().decode(RaceCameraMode.self, from: stored), .cockpit)
    }

    func testPositionAndHeadingFollowImmediatelyWithoutDriftBank() {
        var camera = RaceCockpitCamera()
        var driver = racer(at: TMVector(x: 100, y: 200))
        _ = camera.update(racer: driver, track: .standard, dt: 1.0 / 60, reduceMotion: false)
        driver.position = TMVector(x: 120, y: 245)
        driver.heading = .pi / 2
        driver.drift = 1
        let pose = camera.update(racer: driver, track: .standard, dt: 1.0 / 120, reduceMotion: false)
        XCTAssertEqual(pose.worldPosition.x, 1.2, accuracy: 1e-12)
        XCTAssertEqual(pose.worldPosition.z, -2.45, accuracy: 1e-12)
        XCTAssertEqual(pose.heading, .pi / 2, accuracy: 1e-12)
        XCTAssertEqual(pose.worldForward.x, 0, accuracy: 1e-12)
        XCTAssertEqual(pose.worldForward.y, 0, accuracy: 1e-12)
        XCTAssertEqual(pose.worldForward.z, -1, accuracy: 1e-12)
        assertFinite(pose)
    }

    func testEyeHeightMatchesAllExistingSurfaceAndJumpLevels() {
        for (surface, contact) in [(SurfaceKind.table, 0.0), (.ruler, KitchenLayout.rulerContactHeight), (.toast, KitchenLayout.toastContactHeight)] {
            var camera = RaceCockpitCamera()
            var driver = racer()
            driver.surface = surface
            driver.jumpHeight = 0.7
            let pose = camera.update(racer: driver, track: rampTrack(), dt: 0, reduceMotion: false)
            XCTAssertEqual(pose.worldPosition.y, 1.25 + RaceCockpitCamera.eyeHeight + HouseholdScale.world(meters: contact) + 0.7 * 0.65, accuracy: 1e-12)
        }
    }

    func testRampEdgeCannotTurnTheCameraTowardTheGround() {
        var camera = RaceCockpitCamera()
        var driver = racer(at: TMVector(x: 1099, y: 1000))
        let onRamp = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
        XCTAssertGreaterThan(onRamp.pitch, 0)
        driver.position.x = 1110
        let beyondEdge = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
        XCTAssertGreaterThan(beyondEdge.pitch, 0)
        XCTAssertLessThan(beyondEdge.pitch, onRamp.pitch)
        for _ in 0..<120 {
            let pose = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
            XCTAssertGreaterThanOrEqual(pose.pitch, 0)
        }
    }

    func testTerrainPitchFollowsDirectionAndIsFilteredAcrossATurn() {
        var camera = RaceCockpitCamera()
        var driver = racer()
        let climbing = camera.update(racer: driver, track: rampTrack(), dt: 0, reduceMotion: false)
        driver.heading = .pi
        let turn = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
        XCTAssertEqual(abs(turn.heading), .pi, accuracy: 1e-12)
        XCTAssertGreaterThan(turn.pitch, 0)
        XCTAssertLessThan(turn.pitch, climbing.pitch)
        for _ in 0..<120 { _ = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false) }
        let descending = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
        XCTAssertLessThan(descending.pitch, 0)
        driver.heading = .pi / 2
        for _ in 0..<120 { _ = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false) }
        let across = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
        XCTAssertEqual(across.pitch, 0, accuracy: 0.000001)
    }

    func testBoostFOVIsGentleBoundedAndReturnsToNormal() {
        var camera = RaceCockpitCamera()
        var driver = racer()
        _ = camera.update(racer: driver, track: .standard, dt: 0, reduceMotion: false)
        driver.isBoosting = true
        let start = camera.update(racer: driver, track: .standard, dt: 1.0 / 60, reduceMotion: false)
        XCTAssertGreaterThan(start.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView)
        XCTAssertLessThan(start.fieldOfViewInDegrees - RaceCockpitCamera.baseFieldOfView, 0.5)
        let sustained = camera.update(racer: driver, track: .standard, dt: 100, reduceMotion: false)
        XCTAssertLessThan(sustained.fieldOfViewInDegrees, RaceCockpitCamera.boostedFieldOfView)
        assertFinite(sustained)
        driver.isBoosting = false
        let end = camera.update(racer: driver, track: .standard, dt: 1.0 / 60, reduceMotion: false)
        XCTAssertLessThan(end.fieldOfViewInDegrees, sustained.fieldOfViewInDegrees)
        XCTAssertGreaterThan(end.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView)
    }

    func testFiltersAreFrameRateIndependent() {
        func pose(frameRate: Int) -> RaceCameraPose {
            var camera = RaceCockpitCamera()
            var driver = racer(at: TMVector(x: 880, y: 1000))
            _ = camera.update(racer: driver, track: rampTrack(), dt: 0, reduceMotion: false)
            driver.position.x = 1000
            driver.isBoosting = true
            var pose = camera.update(racer: driver, track: rampTrack(), dt: 0, reduceMotion: false)
            for _ in 0..<frameRate {
                pose = camera.update(racer: driver, track: rampTrack(), dt: 1 / Double(frameRate), reduceMotion: false)
            }
            return pose
        }
        let slow = pose(frameRate: 30), fast = pose(frameRate: 120)
        XCTAssertEqual(slow.pitch, fast.pitch, accuracy: 1e-12)
        XCTAssertEqual(slow.fieldOfViewInDegrees, fast.fieldOfViewInDegrees, accuracy: 1e-12)
        XCTAssertEqual(slow.worldForward.x, fast.worldForward.x, accuracy: 1e-12)
    }

    func testReduceMotionImmediatelyRemovesPitchAndTurboLensMotion() {
        var camera = RaceCockpitCamera()
        var driver = racer()
        driver.isBoosting = true
        driver.drift = 1
        _ = camera.update(racer: driver, track: rampTrack(), dt: 0.25, reduceMotion: false)
        let reduced = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: true)
        XCTAssertEqual(reduced.pitch, 0)
        XCTAssertEqual(reduced.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView)
        XCTAssertEqual(reduced.worldPosition.y, 1.25 + RaceCockpitCamera.eyeHeight, accuracy: 1e-12)
        driver.position.x += 10
        driver.heading = 0.7
        let moved = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: true)
        XCTAssertEqual(moved.worldPosition.x, driver.position.x / 100, accuracy: 1e-12)
        XCTAssertEqual(moved.heading, driver.heading, accuracy: 1e-12)
        XCTAssertEqual(moved.pitch, 0)
        assertFinite(moved)
    }

    func testFallingKeepsSupportedAltitudeAndRejoinResetsThePose() {
        var camera = RaceCockpitCamera()
        var driver = racer()
        driver.isBoosting = true
        _ = camera.update(racer: driver, track: rampTrack(), dt: 0.25, reduceMotion: false)
        driver.isFalling = true
        driver.fallOriginElevation = 150
        driver.fallTime = 0.8
        let falling = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false, recoveryCount: 1)
        driver.fallTime = 99
        let later = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false, recoveryCount: 1)
        XCTAssertEqual(falling.worldPosition.y, 1.5 + RaceCockpitCamera.eyeHeight, accuracy: 1e-12)
        XCTAssertEqual(later.worldPosition, falling.worldPosition)
        XCTAssertEqual(falling.pitch, 0)
        XCTAssertEqual(later.pitch, 0)
        XCTAssertEqual(later.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView)
        driver.isFalling = false
        driver.isBoosting = false
        driver.position = TMVector(x: 2000, y: 1000)
        let recovered = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false, recoveryCount: 1)
        XCTAssertEqual(recovered.worldPosition, SIMD3(20, RaceCockpitCamera.eyeHeight, -10))
        XCTAssertEqual(recovered.pitch, 0)
        XCTAssertEqual(recovered.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView)
    }

    func testTeleportAndExplicitResetDiscardPreviousBoostAndSlope() {
        var camera = RaceCockpitCamera()
        var driver = racer()
        driver.isBoosting = true
        _ = camera.update(racer: driver, track: rampTrack(), dt: 0.25, reduceMotion: false)
        driver.position = TMVector(x: 2200, y: 1500)
        driver.isBoosting = false
        let teleport = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
        XCTAssertEqual(teleport.pitch, 0)
        XCTAssertEqual(teleport.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView)
        driver.position = TMVector(x: 1000, y: 1000)
        camera.reset()
        let reset = camera.update(racer: driver, track: rampTrack(), dt: 0, reduceMotion: false)
        XCTAssertEqual(reset.pitch, atan(0.25) * 0.75, accuracy: 1e-12)
        XCTAssertEqual(reset.fieldOfViewInDegrees, RaceCockpitCamera.baseFieldOfView)
    }

    func testInvalidTimesAndCorruptSamplesCannotPoisonTheCamera() {
        var camera = RaceCockpitCamera()
        var driver = racer()
        let baseline = camera.update(racer: driver, track: rampTrack(), dt: 0, reduceMotion: false)
        driver.isBoosting = true
        for dt in [0, -1, Double.nan, .infinity] {
            let pose = camera.update(racer: driver, track: rampTrack(), dt: dt, reduceMotion: false)
            XCTAssertEqual(pose, baseline)
        }
        driver.position = TMVector(x: .nan, y: .infinity)
        driver.heading = .nan
        driver.speed = .infinity
        driver.jumpHeight = .nan
        let corrupt = camera.update(racer: driver, track: rampTrack(), dt: 1.0 / 60, reduceMotion: false)
        assertFinite(corrupt)
        XCTAssertEqual(corrupt.worldPosition, baseline.worldPosition)
        XCTAssertEqual(corrupt.heading, baseline.heading)
    }

    func testCockpitArrowIsRelativeToHeadingAndHandlesAngleWrap() {
        let origin = TMVector.zero
        XCTAssertEqual(RaceCockpitCamera.bearing(to: TMVector(x: 0, y: 100), from: origin, heading: .pi / 2), 0, accuracy: 1e-12)
        XCTAssertEqual(RaceCockpitCamera.bearing(to: TMVector(x: 100, y: 0), from: origin, heading: .pi / 2), -.pi / 2, accuracy: 1e-12)
        let targetAngle = -.pi + 0.02
        let target = TMVector(x: cos(targetAngle), y: sin(targetAngle))
        XCTAssertEqual(RaceCockpitCamera.bearing(to: target, from: origin, heading: .pi - 0.02), 0.04, accuracy: 1e-12)
        XCTAssertEqual(RaceCockpitCamera.bearing(to: origin, from: origin, heading: 0.7), 0)
        XCTAssertEqual(RaceCockpitCamera.bearing(to: TMVector(x: .nan, y: 0), from: origin, heading: 0), 0)
    }

    func testEveryExistingMapHasFiniteDriverEyePosesOnRoutesAndRamps() {
        for track in [BreakfastTrack.standard, .unicornBedroom, .garageWorkshop] {
            var camera = RaceCockpitCamera()
            for index in track.route.indices {
                let position = track.route[index]
                let next = track.route[(index + 1) % track.route.count]
                let heading = atan2(next.y - position.y, next.x - position.x)
                var driver = racer(at: position, heading: heading)
                driver.surface = track.surface(at: position)
                let pose = camera.update(racer: driver, track: track, dt: 1.0 / 60, reduceMotion: false)
                assertFinite(pose)
                XCTAssertEqual(pose.worldPosition.y, track.renderedFloorHeight(at: position) + RaceCockpitCamera.eyeHeight, accuracy: 1e-12, track.name)
            }
            for zone in track.elevationZones {
                let pose = camera.update(racer: racer(at: zone.center, heading: zone.rotation), track: track, dt: 1.0 / 60, reduceMotion: false)
                assertFinite(pose)
                XCTAssertEqual(pose.worldPosition.y, track.elevation(at: zone.center) / 100 + RaceCockpitCamera.eyeHeight, accuracy: 1e-12, zone.id)
            }
        }
    }

    func testCockpitSamplingLeavesGameplayRecoveryAndStandingsIdentical() throws {
        for track in [BreakfastTrack.standard, .unicornBedroom, .garageWorkshop] {
            let baseline = RaceEngine(player: Driver.roster[0], difficulty: .spicy, seed: 73, track: track)
            let cockpit = RaceEngine(player: Driver.roster[0], difficulty: .spicy, seed: 73, track: track)
            var camera = RaceCockpitCamera()
            for _ in 0..<Int(30 * 60) {
                baseline.update(dt: 1.0 / 60, input: baseline.demoInput(for: Driver.roster[0].id))
                cockpit.update(dt: 1.0 / 60, input: cockpit.demoInput(for: Driver.roster[0].id))
                let player = try XCTUnwrap(cockpit.player)
                let pose = camera.update(racer: player, track: track, dt: 1.0 / 60, reduceMotion: false,
                                         recoveryCount: cockpit.recoveryCount(for: player.id))
                assertFinite(pose)
            }
            XCTAssertEqual(cockpit.viewportSize, baseline.viewportSize, track.name)
            XCTAssertEqual(cockpit.phase, baseline.phase, track.name)
            for (expected, actual) in zip(baseline.racers, cockpit.racers) {
                XCTAssertEqual(actual.position, expected.position, track.name)
                XCTAssertEqual(actual.progress, expected.progress, track.name)
                XCTAssertEqual(actual.completedLaps, expected.completedLaps, track.name)
                XCTAssertEqual(cockpit.recoveryCount(for: actual.id), baseline.recoveryCount(for: expected.id), track.name)
            }
        }
    }
}
