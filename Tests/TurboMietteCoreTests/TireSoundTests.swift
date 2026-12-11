import XCTest
@testable import TurboMietteCore

final class TireSoundTests: XCTestCase {
    func testContactPatchControlsTheRoll() throws {
        let engine = RaceEngine(player: Driver.roster[0], track: .unicornBedroom)
        var racer = try XCTUnwrap(engine.player)
        racer.speed = 300
        racer.position = .zero
        let floor = TireSound(racer: racer, track: engine.track, phase: .racing)
        racer.position = UnicornBedroomLayout.bed.center
        let quilt = TireSound(racer: racer, track: engine.track, phase: .racing)
        XCTAssertLessThan(quilt.cutoff, floor.cutoff)
        racer.surface = .sand
        let sand = TireSound(racer: racer, track: engine.track, phase: .racing)
        racer.surface = .snow
        let snow = TireSound(racer: racer, track: engine.track, phase: .racing)
        XCTAssertGreaterThan(sand.cutoff, snow.cutoff)
        XCTAssertGreaterThan(snow.volume, 0)
        XCTAssertEqual(TireSound(racer: racer, track: engine.track, phase: .countdown).volume, 0)
        racer.jumpHeight = 1
        XCTAssertEqual(TireSound(racer: racer, track: engine.track, phase: .racing).volume, 0)
        racer.jumpHeight = 0
        racer.isFalling = true
        XCTAssertEqual(TireSound(racer: racer, track: engine.track, phase: .racing).volume, 0)
    }
}
