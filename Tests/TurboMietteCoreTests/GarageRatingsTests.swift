import XCTest
@testable import TurboMietteCore

final class GarageRatingsTests: XCTestCase {
    func testRosterMatchesWebGarage() {
        let scores = Dictionary(uniqueKeysWithValues: Driver.roster.map {
            ($0.id, [$0.speedRating, $0.gripRating])
        })
        XCTAssertEqual(scores, [
            "rita": [90, 43], "bob": [59, 80], "papi": [45, 100], "gigi": [69, 69],
            "prune": [100, 31], "baron": [55, 88], "lola": [76, 65], "malia": [52, 96]
        ])
    }
}
