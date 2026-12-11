import XCTest
@testable import TurboMietteCore

final class TrialArchiveTests: XCTestCase {
    func testExportUsesTheCompletedTrialEvenWhenItIsSlowerThanTheRecord() throws {
        func finish(_ race: RaceEngine) {
            for _ in 0..<480 {
                race.updateDemo(dt: 0.25)
                if race.phase == .finished { return }
            }
            XCTFail("Unfinished time trial")
        }
        let driver = Driver.roster[6]
        let race = RaceEngine(player: driver, mode: .timeTrial)
        finish(race)
        let record = try XCTUnwrap(race.personalGhost)
        let slow = RaceEngine(player: driver, mode: .timeTrial, ghost: record)
        for _ in 0..<20 { slow.update(dt: 0.25, input: RaceInput(throttle: 0)) }
        finish(slow)
        let trace = try XCTUnwrap(slow.lastTrialGhost)
        XCTAssertFalse(slow.improvedRecord)
        XCTAssertEqual(slow.personalGhost?.finishTime, record.finishTime)
        XCTAssertEqual(trace.finishTime, slow.results.first?.finishTime)
        XCTAssertEqual(trace.finishTime, record.finishTime + 2, accuracy: 1e-6)
        XCTAssertTrue(trace.valid(for: record.key, splitCount: 12))
        slow.startNextRound()
        XCTAssertNil(slow.lastTrialGhost)
        XCTAssertEqual(slow.referenceTime, record.finishTime)
    }

    func testImportRejectsOutOfRangeSamplesBeforeConversionToMillisecondsAndGraphics() {
        func valid(time: Double = 90, x: Double = 100, y: Double = 200, heading: Double = 1,
                   recovery: Int = 0, previous: Int = 0, hasFinish: Bool = true) -> Bool {
            let pose = GhostPose(position: TMVector(x: x, y: y), heading: heading, jumpHeight: 0)
            let ghost = RaceGhost(key: "trace", finishTime: time, splits: [time], frames: [
                .init(time: 0, pose: pose, recovery: 0),
                .init(time: 1, pose: nil, recovery: previous),
                .init(time: time, pose: hasFinish ? pose : nil, recovery: recovery)
            ])
            return ghost.valid(for: "trace", splitCount: 1)
        }
        XCTAssertTrue(valid(time: 86400, heading: -.pi, recovery: 1, previous: 1))
        XCTAssertFalse(valid(time: 86401))
        XCTAssertFalse(valid(x: 1e300))
        XCTAssertFalse(valid(y: -1e300))
        XCTAssertFalse(valid(heading: 1e300))
        XCTAssertFalse(valid(recovery: Int.max))
        XCTAssertFalse(valid(recovery: -1))
        XCTAssertFalse(valid(recovery: 1, previous: 2))
        XCTAssertFalse(valid(hasFinish: false))
    }
}
