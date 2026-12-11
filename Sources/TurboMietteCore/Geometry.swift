#if os(WASI)
import WASILibc
#else
import Foundation
#endif

public struct TMVector: Equatable, Hashable, Codable, Sendable {
    public var x: Double
    public var y: Double
    public init(x: Double, y: Double) { self.x = x; self.y = y }
    public static let zero = TMVector(x: 0, y: 0)
    public var lengthSquared: Double { x * x + y * y }
    public var length: Double { sqrt(lengthSquared) }
    public var normalized: TMVector { length > 0.0001 ? self / length : .zero }
    public func distance(to other: TMVector) -> Double { (self - other).length }
    public func dot(_ other: TMVector) -> Double { x * other.x + y * other.y }
    public func rotated(by angle: Double) -> TMVector {
        TMVector(x: x * cos(angle) - y * sin(angle), y: x * sin(angle) + y * cos(angle))
    }
    public static func + (a: TMVector, b: TMVector) -> TMVector { TMVector(x: a.x + b.x, y: a.y + b.y) }
    public static func - (a: TMVector, b: TMVector) -> TMVector { TMVector(x: a.x - b.x, y: a.y - b.y) }
    public static prefix func - (a: TMVector) -> TMVector { TMVector(x: -a.x, y: -a.y) }
    public static func * (a: TMVector, b: Double) -> TMVector { TMVector(x: a.x * b, y: a.y * b) }
    public static func / (a: TMVector, b: Double) -> TMVector { TMVector(x: a.x / b, y: a.y / b) }
    public static func += (a: inout TMVector, b: TMVector) { a = a + b }
}

func clamped(_ value: Double, _ lower: Double, _ upper: Double) -> Double {
    min(upper, max(lower, value))
}

func angleDifference(_ target: Double, _ current: Double) -> Double {
    atan2(sin(target - current), cos(target - current))
}

public struct TrackGap: Identifiable, Sendable {
    public let id: String
    public let center: TMVector
    public let size: TMVector
    public init(id: String, center: TMVector, size: TMVector) {
        self.id = id; self.center = center; self.size = size
    }
    public func contains(_ point: TMVector) -> Bool {
        abs(point.x - center.x) < size.x / 2 && abs(point.y - center.y) < size.y / 2
    }
}

public enum ObstacleKind: String, Sendable, CaseIterable {
    case plate, cup, cereal, spoon, butter, sugar, napkin
    case toyBlock, pillow, plush, bookStack, dollHouseWall, toyChest, bedRail
    case toolbox, tire, paintCan, screwdriver, workbenchLeg, shoe, cableReel
    case outdoorRound, outdoorBox

    var hasRoundFootprint: Bool {
        self == .plate || self == .cup || self == .cereal || self == .outdoorRound
    }
}

public struct TrackObstacle: Identifiable, Sendable {
    public let id: String
    public let kind: ObstacleKind
    public let center: TMVector
    public let size: TMVector
    public let rotation: Double
    public enum Footprint: Sendable { case rectangle, ellipse }
    public let footprint: Footprint

    public init(id: String, kind: ObstacleKind, center: TMVector, size: TMVector, rotation: Double = 0,
                footprint: Footprint? = nil) {
        self.id = id; self.kind = kind; self.center = center; self.size = size; self.rotation = rotation
        self.footprint = footprint ?? (kind.hasRoundFootprint ? .ellipse : .rectangle)
    }
}

public enum SurfaceKind: String, Sendable, CaseIterable {
    case table, jam, coffee, toast, ruler, oil, sand, earth, snow, wood, cloth, ice

    var slippery: Bool { self == .oil || self == .coffee || self == .ice }
    var rollingSpeedFactor: Double {
        switch self {
        case .sand: 0.92
        case .snow: 0.95
        default: 1
        }
    }
}
public enum HazardKind: String, Sendable, CaseIterable { case jam, coffee, toast, ruler, oil, wood, cloth, ice }

public struct TrackHazard: Identifiable, Sendable {
    public let id: String
    public let kind: HazardKind
    public let center: TMVector
    public let size: TMVector
    public let rotation: Double
    public init(id: String, kind: HazardKind, center: TMVector, size: TMVector, rotation: Double = 0) {
        self.id = id; self.kind = kind; self.center = center; self.size = size; self.rotation = rotation
    }
    public func contains(_ point: TMVector, inset: Double = 0) -> Bool {
        let local = (point - center).rotated(by: -rotation)
        return abs(local.x) < size.x / 2 - inset && abs(local.y) < size.y / 2 - inset
    }
}

/// A flat or sloping surface. Height is in Core units (100 units = one rendered world unit).
public struct TrackElevationZone: Identifiable, Sendable {
    public let id: String
    public let center: TMVector
    public let size: TMVector
    public let rotation: Double
    public let startHeight: Double
    public let endHeight: Double
    public init(id: String, center: TMVector, size: TMVector, rotation: Double = 0, startHeight: Double, endHeight: Double) {
        self.id = id; self.center = center; self.size = size; self.rotation = rotation
        self.startHeight = startHeight; self.endHeight = endHeight
    }
    public func contains(_ position: TMVector) -> Bool {
        let local = (position - center).rotated(by: -rotation)
        return abs(local.x) <= size.x / 2 && abs(local.y) <= size.y / 2
    }
    public func elevation(at position: TMVector) -> Double {
        let local = (position - center).rotated(by: -rotation)
        let fraction = clamped(local.x / size.x + 0.5, 0, 1)
        return startHeight + (endHeight - startHeight) * fraction
    }
}

/// A finite, directional line. Crossing the whole movement segment also catches boosts
/// that step across a gate without ever landing inside a small checkpoint circle.
public struct CheckpointGate: Equatable, Sendable {
    public let center: TMVector
    public let forward: TMVector
    public let width: Double
    public init(center: TMVector, forward: TMVector, width: Double) {
        precondition(forward.length > 0 && width > 0)
        self.center = center; self.forward = forward.normalized; self.width = width
    }
    public func crossingFraction(from start: TMVector, to end: TMVector) -> Double? {
        let before = (start - center).dot(forward)
        let after = (end - center).dot(forward)
        guard before <= 0, after > 0 else { return nil }
        let fraction = -before / (after - before)
        let crossing = start + (end - start) * fraction
        let side = TMVector(x: -forward.y, y: forward.x)
        return abs((crossing - center).dot(side)) <= width / 2 ? fraction : nil
    }
}

public enum TrackBoundary: Sendable { case drop, lowBarrier }

public struct BreakfastTrack: Sendable {
    /// Only season sessions can opt in to a course variant. The base ID always selects artwork.
    public internal(set) var specialStageID: String?
    public let id: String
    public let name: String
    public let subtitle: String
    public let size: TMVector
    public let route: [TMVector]
    public let boundary: TrackBoundary
    public let ground: SurfaceKind
    public let roadWidth: Double
    public let obstacles: [TrackObstacle]
    public let hazards: [TrackHazard]
    public let gaps: [TrackGap]
    public let lapsToFinish: Int
    public let elevationZones: [TrackElevationZone]
    /// Mandatory lap validation, deliberately independent of the dense AI itinerary.
    public let checkpoints: [CheckpointGate]
    public let finishLine: CheckpointGate
    let checkpointRouteDistances: [Double]
    public init(id: String, name: String, subtitle: String, size: TMVector, route: [TMVector], roadWidth: Double,
                obstacles: [TrackObstacle], hazards: [TrackHazard], gaps: [TrackGap], lapsToFinish: Int = 3,
                elevationZones: [TrackElevationZone] = [], checkpoints: [CheckpointGate]? = nil,
                finishLine: CheckpointGate? = nil, ground: SurfaceKind = .table,
                boundary: TrackBoundary = .drop) {
        precondition(route.count >= 3 && route.indices.allSatisfy { route[$0].distance(to: route[($0 + 1) % route.count]) > 0 })
        self.id = id; self.name = name; self.subtitle = subtitle; self.size = size
        self.boundary = boundary
        self.ground = ground
        self.route = route; self.roadWidth = roadWidth; self.obstacles = obstacles
        self.hazards = hazards; self.gaps = gaps; self.lapsToFinish = max(1, lapsToFinish)
        self.elevationZones = elevationZones
        let length = route.indices.reduce(0.0) { $0 + route[$1].distance(to: route[($1 + 1) % route.count]) }
        // Test/custom circuits get three well-spaced gates, never one per guide vertex.
        let gates = checkpoints ?? (1...3).map { quarter -> CheckpointGate in
            var remaining = length * Double(quarter) / 4
            for index in route.indices {
                let segment = route[(index + 1) % route.count] - route[index]
                if remaining <= segment.length {
                    return CheckpointGate(center: route[index] + segment.normalized * remaining,
                                          forward: segment, width: roadWidth)
                }
                remaining -= segment.length
            }
            preconditionFailure("Invalid route")
        }
        self.checkpoints = gates
        self.finishLine = finishLine ?? CheckpointGate(center: route[0], forward: route[0] - route[route.count - 1], width: roadWidth)
        self.checkpointRouteDistances = gates.map { gate in
            var nearest = Double.infinity
            var distance = 0.0
            var walked = 0.0
            for index in route.indices {
                let start = route[index], segment = route[(index + 1) % route.count] - start
                let fraction = clamped((gate.center - start).dot(segment) / segment.lengthSquared, 0, 1)
                let error = (start + segment * fraction).distance(to: gate.center)
                if error < nearest { nearest = error; distance = walked + segment.length * fraction }
                walked += segment.length
            }
            return distance
        }
        precondition(!gates.isEmpty && zip(checkpointRouteDistances, checkpointRouteDistances.dropFirst()).allSatisfy { $0 < $1 })
    }
    public func elevation(at position: TMVector) -> Double {
        elevationZones.reversed().first { $0.contains(position) }?.elevation(at: position) ?? 0
    }
    public var routeLength: Double {
        route.indices.reduce(0) { $0 + route[$1].distance(to: route[($1 + 1) % route.count]) }
    }
    /// Nearest guide position within the currently earned gate sector. This is for
    /// standings only: being near a waypoint can never award a gate or a lap.
    func projectedDistance(at position: TMVector, from lower: Double, through upper: Double) -> Double {
        var walked = 0.0, nearest = Double.infinity, result = lower
        for index in route.indices {
            let start = route[index], segment = route[(index + 1) % route.count] - start
            let length = segment.length
            defer { walked += length }
            guard walked <= upper, walked + length >= lower else { continue }
            let minimum = max(0, (lower - walked) / length)
            let maximum = min(1, (upper - walked) / length)
            let fraction = clamped((position - start).dot(segment) / segment.lengthSquared, minimum, maximum)
            let projection = start + segment * fraction
            let error = projection.distance(to: position)
            if error < nearest { nearest = error; result = walked + fraction * length }
        }
        return result
    }
    public func surface(at point: TMVector) -> SurfaceKind {
        for hazard in hazards.reversed() where hazard.contains(point) {
            return SurfaceKind(rawValue: hazard.kind.rawValue) ?? .table
        }
        return ground
    }
    public func isSupported(_ point: TMVector) -> Bool {
        guard point.x > 18, point.y > 18, point.x < size.x - 18, point.y < size.y - 18 else { return false }
        return !gaps.contains { $0.contains(point) } || hazards.contains { $0.kind == .ruler && $0.contains(point, inset: 9) }
    }
}
