/// Only real, forward crossings can change this state. Route projection and recovery
/// never enter this module, so neither shortcuts nor teleports can silently earn a lap.
struct LapProgress: Sendable {
    private(set) var completedLaps = 0
    private(set) var passedCheckpoints = 0
    private(set) var missedCheckpoint = false
    private var hasDepartedGrid = false

    mutating func prepareForGridDeparture() {
        // With no gates earned, recovery restarts this attempt at the grid.
        // Crossing its line on the way out is not an attempt to finish a lap.
        guard passedCheckpoints == 0 else { return }
        hasDepartedGrid = false
        missedCheckpoint = false
    }

    /// Kitchen sprint. Missing the width of the arch should give a return
    /// cue immediately, without driving a lap back to the starting line.
    mutating func sprint(from start: TMVector, to end: TMVector, through gate: CheckpointGate) -> Double? {
        guard let fraction = gate.crossingFraction(from: start, to: end) else {
            if (end - gate.center).dot(gate.forward) > 0 { missedCheckpoint = true }
            return nil
        }
        passedCheckpoints = 1
        completedLaps = 1
        missedCheckpoint = false
        return fraction
    }

    /// Returns the fraction of this movement that completed a valid lap, if any.
    @discardableResult
    mutating func advance(from start: TMVector, to end: TMVector, on track: BreakfastTrack) -> Double? {
        let gates = track.checkpoints + [track.finishLine]
        let crossings = gates.enumerated().compactMap { index, gate -> (Int, Double)? in
            guard let fraction = gate.crossingFraction(from: start, to: end) else { return nil }
            let position = start + (end - start) * fraction
            guard abs(track.elevation(at: position) - track.elevation(at: gate.center)) < 45 else { return nil }
            return (index, fraction)
        }.sorted { $0.1 < $1.1 }
        var lapFraction: Double?
        for (index, fraction) in crossings {
            if index == track.checkpoints.count {
                if passedCheckpoints == track.checkpoints.count {
                    lapFraction = fraction
                    completedLaps += 1
                    passedCheckpoints = 0
                    missedCheckpoint = false
                } else if hasDepartedGrid {
                    missedCheckpoint = true
                }
            } else if index == passedCheckpoints {
                passedCheckpoints += 1
                missedCheckpoint = false
                hasDepartedGrid = true
            }
        }
        if (end - track.finishLine.center).dot(track.finishLine.forward) > min(200, track.roadWidth) {
            hasDepartedGrid = true
        }
        return lapFraction
    }

    func lastValidatedDistance(on track: BreakfastTrack) -> Double {
        Double(completedLaps) * track.routeLength + (passedCheckpoints == 0 ? 0 : track.checkpointRouteDistances[passedCheckpoints - 1])
    }

    func distance(at position: TMVector, on track: BreakfastTrack, freeLaps: Bool = false) -> Double {
        let lower = passedCheckpoints == 0 ? 0 : track.checkpointRouteDistances[passedCheckpoints - 1]
        let upper = passedCheckpoints == track.checkpoints.count ? track.routeLength : track.checkpointRouteDistances[passedCheckpoints]
        if freeLaps {
            // Rank by the gates earned and proximity to the next one anywhere
            // in the room. Only advance() can validate an actual crossing.
            let previous = passedCheckpoints == 0 ? track.finishLine : track.checkpoints[passedCheckpoints - 1]
            let next = passedCheckpoints == track.checkpoints.count ? track.finishLine : track.checkpoints[passedCheckpoints]
            let span = max(1, previous.center.distance(to: next.center))
            let fraction = clamped(1 - position.distance(to: next.center) / span, 0, 1)
            return Double(completedLaps) * track.routeLength + lower + (upper - lower) * fraction
        }
        return Double(completedLaps) * track.routeLength + track.projectedDistance(at: position, from: lower, through: upper)
    }
}
