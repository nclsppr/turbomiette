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

/// Fixed framing through a lap. Only vehicle icons can pin to the rim. Their
/// heading remains independent of the direction toward the next gate.
public struct MinimapFrame: Sendable {
    private let center, extent: TMVector
    public let legs: [[TMVector]]

    public init(track: BreakfastTrack, guided: Bool) {
        legs = guided ? track.minimapLegs : []
        let points = guided ? track.route + track.checkpoints.map(\.center) + [track.finishLine.center] : [.zero, track.size]
        var lower = points[0], upper = lower
        for point in points {
            lower.x = min(lower.x, point.x)
            lower.y = min(lower.y, point.y)
            upper.x = max(upper.x, point.x)
            upper.y = max(upper.y, point.y)
        }
        center = (lower + upper) * 0.5
        extent = upper - lower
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

    public func projection(width: Double, height: Double) -> Projection {
        // Retain 8 pt gate numbers at the compact phone size.
        let unit = max(8.0 / 21.0, min(width / 256, height / 176))
        let scale = min((width - 44 * unit) / max(1, extent.x), (height - 44 * unit) / max(1, extent.y))
        return Projection(center: center, size: TMVector(x: width, y: height), scale: scale, unit: unit)
    }
}
