/// Timing from the just-completed run, independent of whether the local record improved.
public struct TimeTrialAttempt: Codable, Equatable, Sendable {
    /// Only the garage changed its collision boundaries. Other V2 records remain comparable.
    public static func rulesVersion(for trackID: String) -> Int {
        trackID == BreakfastTrack.garageWorkshop.id ? 3 : 2
    }
    public let splitsMs: [Int]
    public let lapsMs: [Int]
    public let bestLapIndex: Int
    public let sectorComparison: SectorComparison?

    public struct SectorComparison: Codable, Equatable, Sendable {
        public let lap, sector, deltaMs: Int
    }

    init?(splits: [Double], gatesPerLap: Int, reference: [Double]?) {
        guard gatesPerLap > 0, !splits.isEmpty, splits.count.isMultiple(of: gatesPerLap) else { return nil }
        let times = splits.map { Int(($0 * 1000).rounded()) }
        splitsMs = times
        var laps: [Int] = []
        var previous = 0
        for end in stride(from: gatesPerLap - 1, to: times.count, by: gatesPerLap) {
            laps.append(times[end] - previous)
            previous = times[end]
        }
        lapsMs = laps
        bestLapIndex = laps.firstIndex(of: laps.min()!)!
        var comparison: SectorComparison?
        if let reference, reference.count == times.count {
            var previousReference = 0
            for i in times.indices {
                let currentReference = Int((reference[i] * 1000).rounded())
                let delta = times[i] - (i == 0 ? 0 : times[i-1]) - (currentReference - previousReference)
                previousReference = currentReference
                if delta != 0, abs(delta) > abs(comparison?.deltaMs ?? 0) {
                    comparison = SectorComparison(lap: i / gatesPerLap + 1, sector: i % gatesPerLap + 1, deltaMs: delta)
                }
            }
        }
        sectorComparison = comparison
    }
}
