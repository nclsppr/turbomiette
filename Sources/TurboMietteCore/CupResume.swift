/// A completed podium, never a partial physics frame. The seed stays lossless in JavaScript.
public struct CupResume: Codable, Equatable, Sendable {
    static let currentRules = 1
    public let rules: Int
    public let mode: String
    public let difficulty: String
    public let trackID: String
    public let nextTrackID: String
    public let driverIDs: [String]
    public let humanCount: Int
    public let roundNumber: Int
    public let scores: [String: Int]
    let seed: String
    let itinerary: [String]
    // Race IDs in finish order. Absent entrants were DNF.
    let podiums: [[String]]

    /// Validate every completed stage before applying any score. Derive points and
    /// the reversed rank tie-break from the same history the live races produced.
    func validatedRanks(for engine: RaceEngine) -> [String: [Int]]? {
        let grid = engine.racers.map(\.id)
        let humans = Set(engine.racers.filter(\.isHuman).map(\.id))
        guard grid.count == 4, driverIDs == engine.racers.map({ $0.driver.id }),
              roundNumber > 0, roundNumber <= (engine.pointsToWin - 1) * grid.count,
              itinerary.isEmpty || roundNumber < itinerary.count,
              humans.count == humanCount, podiums.count == roundNumber,
              itinerary == engine.mode.itinerary.map({ $0.id }),
              trackID == (itinerary.isEmpty ? engine.track.id : itinerary[roundNumber - 1]),
              nextTrackID == (itinerary.isEmpty ? engine.track.id : itinerary[roundNumber]) else { return nil }

        var points = Dictionary(uniqueKeysWithValues: grid.map { ($0, 0) })
        var ranks = [String: [Int]]()
        for order in podiums {
            guard order.count <= grid.count, Set(order).count == order.count,
                  humans.isSubset(of: order), Set(order).isSubset(of: grid) else { return nil }
            if engine.mode.isCircuitCup {
                for id in grid {
                    let rank = (order.firstIndex(of: id) ?? grid.count) + 1
                    points[id, default: 0] += 5 - rank
                    ranks[id, default: []].append(rank)
                }
            } else {
                guard let winner = order.first else { return nil }
                points[winner, default: 0] += 1
                guard points[winner, default: 0] < engine.pointsToWin else { return nil }
            }
        }
        return points == scores ? ranks : nil
    }
}
