/// The guided map keeps the bends large, even when a driver takes a shortcut.
/// Split the existing line at the same distances used for guidance. The map
/// never connects gates by straight chords or changes a physical checkpoint.
public extension BreakfastTrack {
    var minimapLegs: [[TMVector]] {
        var legs = [[route[0]]]
        var walked = 0.0, gate = 0
        for index in route.indices {
            let start = route[index], end = route[(index + 1) % route.count]
            let length = start.distance(to: end)
            while gate < checkpointRouteDistances.count && checkpointRouteDistances[gate] <= walked + length {
                let t = clamped((checkpointRouteDistances[gate] - walked) / length, 0, 1)
                let split = start + (end - start) * t
                if legs[gate].last != split { legs[gate].append(split) }
                legs.append([split])
                gate += 1
            }
            if legs[gate].last != end { legs[gate].append(end) }
            walked += length
        }
        return legs
    }
}

/// The map and the HUD must agree even if the next gate stays the same.
/// Match the 3D marker's simulation window, including with Reduce Motion.
public enum RaceGateStep: Sendable {
    case route, missed, fall, land, done

    public init(for racer: RacerState, in engine: RaceEngine) {
        if racer.isFinished || racer.isEliminated { self = .done }
        else if racer.isFalling || engine.recoveryTimeRemaining(for: racer.id) > 0 { self = .fall }
        else if racer.recoveryVisual(at: engine.roundTime, reduceMotion: true).markerCenter != nil { self = .land }
        else { self = racer.missedCheckpoint ? .missed : .route }
    }
}

/// Fixed framing through a lap. Only vehicle icons can pin to the rim. Their
/// heading remains independent of the direction toward the next gate.
public struct MinimapFrame: Sendable {
    private let center, extent: TMVector
    public let legs: [[TMVector]]
    private let directions: [[Direction]]

    // A single notch in the highlighted line marks the legal direction. Place
    // it on a real segment, away from the badges, once when the map is built.
    private struct Direction: Sendable {
        let center, forward: TMVector
        let minimumScale: Double

        static func choices(leg: [TMVector], gates: [TMVector], active: Int, referenceScale: Double) -> [Direction] {
            var middles: [(gap: Double, mark: Direction)] = []
            var fallback: Direction?, tight: Direction?
            for (a, b) in zip(leg, leg.dropFirst()) {
                let segment = b - a, length = segment.length
                guard length > 0 else { continue }
                let forward = TMVector(x: segment.x, y: -segment.y) / length
                func clearance(_ point: TMVector) -> Double {
                    gates.reduce(Double.infinity) { min($0, point.distance(to: $1)) }
                }
                // Prefer the clearest midpoint that fits. Reserve 20 units for
                // the finish halo, 14 for the outlined notch and one clear.
                let middle = (a + b) * 0.5, gap = clearance(middle)
                let mark = Direction(center: middle, forward: forward, minimumScale: max(35 / gap, 12 / length))
                middles.append((gap, mark))

                // Sample at the same one-unit interval as the 256 × 176 Web
                // map. Include points closer to bends for wider TV layouts.
                // Require five units at both ends at the actual drawing scale.
                let span = length * referenceScale
                for d in stride(from: 1.0, through: span - 1, by: 1) {
                    let point = a + segment * (d / span)
                    let fit = max(12 / length, referenceScale * (5 / min(d, span - d)))
                    let required = max(35 / clearance(point), fit)
                    if required < (fallback?.minimumScale ?? .infinity) {
                        fallback = Direction(center: point, forward: forward, minimumScale: required)
                    }

                    // Last resort for short legs. Project the tip and both
                    // wings onto the line towards each badge. Allow for the
                    // round stroke (5), one clear unit and only the active halo.
                    var needed = fit
                    for (index, gate) in gates.enumerated() {
                        let delta = gate - point, distance = delta.length
                        guard distance > 0 else { needed = .infinity; break }
                        let axis = TMVector(x: delta.x, y: -delta.y) / distance
                        let tip = 4 * axis.dot(forward)
                        let wing = 8 * abs(axis.x * forward.y - axis.y * forward.x) - tip
                        let radius = (index == gates.count - 1 ? 12.5 : 11) + (index == active ? 7.5 : 2)
                        needed = max(needed, (radius + 6 + max(tip, wing)) / distance)
                    }
                    if needed < (tight?.minimumScale ?? .infinity) {
                        tight = Direction(center: point, forward: forward, minimumScale: needed)
                    }
                }
            }
            var result = middles.sorted { $0.gap > $1.gap }.map(\.mark)
            if let fallback { result.append(fallback) }
            if let tight { result.append(tight) }
            return result
        }
    }

    public init(track: BreakfastTrack, guided: Bool) {
        legs = guided ? track.minimapLegs : []
        let gates = track.checkpoints.map(\.center) + [track.finishLine.center]
        let points = guided ? track.route + gates : [.zero, track.size]
        var lower = points[0], upper = lower
        for point in points {
            lower.x = min(lower.x, point.x)
            lower.y = min(lower.y, point.y)
            upper.x = max(upper.x, point.x)
            upper.y = max(upper.y, point.y)
        }
        center = (lower + upper) * 0.5
        extent = upper - lower
        let referenceScale = Self.scale(for: extent, width: 256, height: 176, unit: 1)
        directions = legs.enumerated().map { index, leg in
            Direction.choices(leg: leg, gates: gates, active: index, referenceScale: referenceScale)
        }
    }

    public struct Projection: Sendable {
        let center, size: TMVector
        let scale: Double
        public let unit: Double

        public func point(_ position: TMVector) -> TMVector {
            let delta = (position - center) * scale
            return TMVector(x: size.x * 0.5 + delta.x, y: size.y * 0.5 - delta.y)
        }

        public func marker(_ position: TMVector, player: Bool) -> TMVector {
            let value = point(position)
            let inset = (player ? 18.0 : 7.0) * unit
            return TMVector(x: clamped(value.x, inset, size.x - inset),
                            y: clamped(value.y, inset, size.y - inset))
        }
    }

    public func chevron(for leg: Int, in projection: Projection) -> (left: TMVector, tip: TMVector, right: TMVector)? {
        guard directions.indices.contains(leg),
              let marker = directions[leg].first(where: { projection.scale >= $0.minimumScale * projection.unit })
        else { return nil }
        let center = projection.point(marker.center)
        let forward = marker.forward * (4 * projection.unit)
        let side = TMVector(x: forward.y, y: -forward.x) * 2
        return (center - forward + side, center + forward, center - forward - side)
    }

    private static func scale(for extent: TMVector, width: Double, height: Double, unit: Double) -> Double {
        min((width - 44 * unit) / max(1, extent.x), (height - 44 * unit) / max(1, extent.y))
    }

    public func projection(width: Double, height: Double) -> Projection {
        // Retain 8 pt gate numbers at the compact phone size.
        let unit = max(8.0 / 21.0, min(width / 256, height / 176))
        let scale = Self.scale(for: extent, width: width, height: height, unit: unit)
        return Projection(center: center, size: TMVector(x: width, y: height), scale: scale, unit: unit)
    }
}
