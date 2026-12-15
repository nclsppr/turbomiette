import XCTest
@testable import TurboMietteCore

final class RacingParticlePoolTests: XCTestCase {
    func testEveryCursorKeepsNewestLiveSlotsInOrderWithoutLosingAnyModels() {
        for (limit, budget) in [(72, 20), (20, 72)] {
            for cursor in 0..<limit {
                let chronological = Array(cursor..<limit) + Array(0..<cursor)
                for divisor in [1, 2, 7, 100] {
                    var slots = Array(0..<72)
                    // Short droplets can expire between longer-lived flakes.
                    let live = Set(chronological.filter { !$0.isMultiple(of: divisor) })
                    let expected = chronological.filter { live.contains($0) }.suffix(budget)
                    let kept = RacingParticlePool.packNewest(&slots, limit: limit, cursor: cursor, budget: budget) {
                        live.contains($0)
                    }
                    XCTAssertEqual(Array(slots.prefix(kept)), Array(expected))
                    XCTAssertEqual(slots.sorted(), Array(0..<72))
                    XCTAssertEqual(Array(slots.dropFirst(limit)), Array(limit..<72))
                }
            }
        }
    }

    func testLandingSurvivesAnImmediateBurstAndRecoveryUsesAFreeSlot() {
        var slots = Array(repeating: 0, count: 72)
        for i in 0..<20 { slots[i] = 1 }
        for i in 20..<24 { slots[i] = 2 }
        let kept = RacingParticlePool.packNewest(&slots, limit: 72, cursor: 24, budget: 20) { $0 != 0 }
        XCTAssertEqual(kept, 20)
        slots[kept % 20] = 3
        let recovered = RacingParticlePool.packNewest(&slots, limit: 20, cursor: 1, budget: 72) { $0 != 0 }
        XCTAssertEqual(recovered, 20)
        slots[recovered] = 4
        XCTAssertEqual(Array(slots.prefix(21)), Array(repeating: 1, count: 15) + [2, 2, 2, 2, 3, 4])
    }
}
