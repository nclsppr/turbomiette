import XCTest
@testable import TurboMietteCore

final class RivalFinishTests: XCTestCase {
    func testFinishUsesActualOpponentEvenWhenPlayerPicksChapterRival() throws {
        for track in BreakfastTrack.allCircuits {
            let chapter = try XCTUnwrap(GrandPrixChapter.all.first { $0.trackID == track.id })
            for player in Driver.roster where player.id == chapter.rivalID || player.id == "lola" {
                let race = RaceEngine(player: player, track: track, mode: .freeLaps, grandPrix: true)
                XCTAssertNil(race.rivalFinish)
                for _ in 0..<720 where race.phase != .finished { race.updateDemo(dt: 0.25) }
                let rival = try XCTUnwrap(race.rivalFinish)
                XCTAssertEqual(rival.driverID, race.racers[1].driver.id)
                XCTAssertNotEqual(rival.driverID, player.id)
                let order = race.results.map(\.racerID)
                XCTAssertEqual(rival.won, try XCTUnwrap(order.firstIndex(of: player.id)) < XCTUnwrap(order.firstIndex(of: rival.driverID)))
                race.startNextRound()
                XCTAssertNil(race.rivalFinish)
            }
        }
        let ordinary = RaceEngine(player: Driver.roster[0])
        for _ in 0..<720 where ordinary.phase != .roundOver { ordinary.updateDemo(dt: 0.25) }
        XCTAssertNil(ordinary.rivalFinish)
    }

    func testEveryRivalRespondsToTheOutcomeAndRetirementsHaveNoInventedGap() throws {
        func result(_ driver: Driver, _ rank: Int?, _ time: Double?) -> RaceResult {
            RaceResult(racerID: driver.id, driver: driver, rank: rank, finishTime: time, isDNF: time == nil)
        }
        for opponent in Driver.roster {
            let driver = try XCTUnwrap(Driver.roster.first { $0.id != opponent.id })
            let player = result(driver, 2, 45.25)
            let win = RivalFinish(player: player, rival: result(opponent, 3, 45.5))
            let loss = RivalFinish(player: player, rival: result(opponent, 1, 45.0))
            XCTAssertTrue(win.won)
            XCTAssertFalse(loss.won)
            XCTAssertEqual(win.margin, 0.25)
            XCTAssertEqual(loss.margin, 0.25)
            XCTAssertNotEqual(win.quote, loss.quote)
            let comeback = RivalFinish(player: player, rival: result(opponent, 3, 45.5), playerLed: false)
            let overtaken = RivalFinish(player: player, rival: result(opponent, 1, 45), playerLed: true)
            XCTAssertTrue(comeback.quote.contains("J’étais devant"))
            XCTAssertTrue(overtaken.quote.contains("Tu menais"))
            let dnf = RivalFinish(player: player, rival: result(opponent, nil, nil))
            XCTAssertTrue(dnf.won)
            XCTAssertNil(dnf.margin)
        }
    }
}
