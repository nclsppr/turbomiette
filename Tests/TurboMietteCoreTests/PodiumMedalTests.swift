import XCTest
@testable import TurboMietteCore

final class PodiumMedalTests: XCTestCase {
    func testMedalsBelongToAnActualFinishOnTheCurrentCircuit() {
        let driver = Driver.roster[0]
        func finish(_ rank: Int?, time: Double? = 40, dnf: Bool = false) -> RaceResult {
            RaceResult(racerID: driver.id, driver: driver, rank: rank, finishTime: time, isDNF: dnf)
        }

        let tracks: [(BreakfastTrack, RaceMedal)] = [
            (.standard, .breakfastGold), (.unicornBedroom, .bedroomGold), (.garageWorkshop, .garageGold)
        ]
        for (track, gold) in tracks {
            for mode in [RaceMode.championship, .houseCup, .freeLaps] {
                XCTAssertEqual(finish(1).medal(on: track.id, mode: mode), gold)
                XCTAssertEqual(finish(2).medal(on: track.id, mode: mode), .silver)
                XCTAssertEqual(finish(3).medal(on: track.id, mode: mode), .bronze)
                XCTAssertNil(finish(4).medal(on: track.id, mode: mode))
                XCTAssertNil(finish(nil, time: nil, dnf: true).medal(on: track.id, mode: mode))
                XCTAssertNil(finish(2, time: nil).medal(on: track.id, mode: mode))
            }
            XCTAssertNil(finish(1).medal(on: track.id, mode: .timeTrial))
        }
    }
}
