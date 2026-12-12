/// Flat route artwork only. Wheels, collisions, gates and replay signatures
/// remain in the original Core coordinate system.
public enum TapeMark: Sendable {
    case first, second, arrow

    public var lift: Double { self == .arrow ? 0.1 : 0 }
}

/// Flat paint relative to the crossing plane, in scene units. The PNG points
/// along the gate's forward axis. Its centre is `distance` before that plane.
public struct GateApproach: Codable, Equatable, Sendable {
    public let distance, length, lift: Double
    public var width: Double { length * 58 / 86 }
}

public extension BreakfastTrack {
    func gateApproach(_ gate: CheckpointGate) -> GateApproach {
        switch (id, checkpoints.firstIndex(of: gate)) {
        case ("breakfast", 1):
            // Cover the small approach arrow but stop before the ruler.
            return GateApproach(distance: 0.31, length: 0.38, lift: 0.024)
        case ("breakfast", 2):
            return GateApproach(distance: 0.90, length: 0.56, lift: 0.024)
        case ("garage-workshop", 0):
            // The near edge of the oil patch is just 0.89 scene units from the gate.
            return GateApproach(distance: 0.53, length: 0.68, lift: 0.024)
        default:
            let quilt = id == "unicorn-bedroom" && gate == finishLine
            return GateApproach(distance: 0.90, length: 0.86, lift: quilt ? 0.046 : 0.024)
        }
    }

    func decorationVertex(_ point: TMVector, lift: Double = 0) -> SIMD3<Float> {
        // The quilt is a few millimetres above the Core bed plane. Four
        // Core units place the tape above its stitches without a road lip.
        let height = elevation(at: point) + (id == "unicorn-bedroom" ? 4 : 1.2) + lift
        return [Float(point.x) * 0.01, Float(height) * 0.01, -Float(point.y) * 0.01]
    }

    func decorationFits(_ points: [TMVector]) -> Bool {
        points.allSatisfy { point in
            guard point.x > 8, point.y > 8, point.x < size.x - 8, point.y < size.y - 8 else { return false }
            // A coloured ribbon must never appear to bridge a void or
            // conceal jam/oil, the rulers, or a physical obstacle.
            if gaps.contains(where: { gap in
                abs(point.x - gap.center.x) < gap.size.x / 2 + 5 && abs(point.y - gap.center.y) < gap.size.y / 2 + 5
            }) { return false }
            if hazards.contains(where: { $0.contains(point, inset: -5) }) { return false }
            if obstacles.contains(where: { obstacle in
                let local = (point - obstacle.center).rotated(by: -obstacle.rotation)
                return abs(local.x) < obstacle.size.x / 2 + 3 && abs(local.y) < obstacle.size.y / 2 + 3
            }) { return false }
            return true
        }
    }

    /// Deliver convex patches in driving order, including both halves of
    /// each arrow. Apple and the Web renderer share these exact cut lines.
    func forEachTapeMark(_ emit: ([TMVector], TapeMark) -> Void) {
        let garage = id == "garage-workshop"
        let seasonal = specialStageID != nil

        // Narrow 7 mm tape strips leave the domestic material exposed. Short
        // pieces follow ramps and turns; large altitude steps are omitted.
        let tapeWidth = HouseholdScale.core(meters: 0.007)
        let pieceLength = HouseholdScale.core(meters: 0.035)
        var piece = 0
        for index in route.indices {
            let a = route[index], b = route[(index + 1) % route.count]
            let delta = b - a, tangent = delta.normalized
            let across = TMVector(x: -tangent.y, y: tangent.x)
            let count = max(1, Int((delta.length / pieceLength).rounded(.up)))
            for segment in 0..<count {
                let start = a + delta * (Double(segment) / Double(count))
                let end = a + delta * (Double(segment + 1) / Double(count))
                for side in [-1.0, 1.0] {
                    let centerOffset = across * (roadWidth * 0.39 * side)
                    let half = across * (tapeWidth / 2)
                    let points = [start + centerOffset - half, end + centerOffset - half,
                                  end + centerOffset + half, start + centerOffset + half]
                    let middle = (start + end) / 2 + centerOffset
                    guard decorationFits(points + [middle]) else { continue }
                    let heights = points.map { elevation(at: $0) }
                    guard (heights.max()! - heights.min()!) < start.distance(to: end) * 0.85 + 2 else { continue }
                    // The smaller alternating sections read as cut tape,
                    // with one distinct colour rhythm for each room.
                    emit(points, (piece / (garage ? 5 : 4)).isMultiple(of: 2) ? .first : .second)
                }
                piece += 1
            }
        }

        // A chevron points along the itinerary at each third segment. It is
        // paper on the existing floor, not a raised pad or a new road surface.
        for index in route.indices where seasonal || index % 3 == 1 {
            let a = route[index], b = route[(index + 1) % route.count]
            let forward = (b - a).normalized, side = TMVector(x: -forward.y, y: forward.x)
            let center = a + (b - a) * 0.45
            // Keep the new centre arrows clear of the checkerboards and
            // the active gate's approach mark, even on reversed courses.
            if seasonal && (checkpoints + [finishLine]).contains(where: { $0.center.distance(to: center) < 155 }) { continue }
            let length = HouseholdScale.core(meters: 0.028), width = HouseholdScale.core(meters: 0.025)
            let points = [center - forward * length - side * width, center - side * width,
                          center + forward * length, center + side * width, center - forward * length + side * width, center]
            guard decorationFits(points + [center]) else { continue }
            // Two convex halves form a crisp chevron without fan overlap.
            emit([points[0], points[1], points[2], points[5]], .arrow)
            emit([points[5], points[2], points[3], points[4]], .arrow)
        }
    }

    func forEachRaceCard(_ emit: (RaceCard) -> Void) {
        let gates = checkpoints + [finishLine]
        // Allow 8 cm for the card's half-diagonal including its tabs, 3 cm
        // for either renderer's post base and 1 cm of visible ground.
        let clearance = HouseholdScale.core(meters: 0.12)
        func fits(_ card: RaceCard) -> Bool {
            let corners = card.corners
            return decorationFits(corners + [card.origin]) &&
                corners.allSatisfy { abs(elevation(at: $0) - elevation(at: card.origin)) < 1 }
        }
        // Race cards are 12 × 9 cm scraps, held down with colourful tape.
        // Placement is accepted only if the entire paper remains on one
        // unobstructed flat surface, outside the normal driving centre line.
        for index in route.indices where index.isMultiple(of: 3) {
            let center = route[index], next = route[(index + 1) % route.count]
            let forward = (next - center).normalized
            let side = TMVector(x: -forward.y, y: forward.x)
            let sideDistance = roadWidth / 2 + HouseholdScale.core(meters: 0.071)
            var originalOrigin: TMVector?
            placement: for direction in [1.0, -1.0] {
                let origin = center + side * sideDistance * direction
                var card = RaceCard(originalOrigin: originalOrigin ?? origin, origin: origin,
                                    forward: forward, side: side, seasonal: specialStageID != nil)
                guard fits(card) else { continue }
                // Preserve the first valid position baked into the classic GLB,
                // even when a short turn forces a change of verge.
                originalOrigin = card.originalOrigin
                for gate in gates {
                    let delta = card.origin - gate.center
                    let along = delta.dot(gate.forward)
                    let across = delta.dot(TMVector(x: -gate.forward.y, y: gate.forward.x))
                    guard abs(along) < clearance, abs(across) < gate.width / 2 + clearance else { continue }
                    // Slide along this verge until clear of the crossing, even
                    // where the route turns immediately after the gate.
                    let advance = (next - center).dot(gate.forward)
                    guard advance > clearance - along else { continue placement }
                    card.origin = card.origin + (next - center) * ((clearance - along) / advance)
                }
                if card.origin != origin && !fits(card) { continue }
                emit(card)
                break
            }
        }
    }
}

public enum CardLayer: Sendable {
    case paper, tab, chevron

    public var lift: Double {
        switch self {
        case .paper: 0.2
        case .tab: 0.35
        case .chevron: 0.45
        }
    }
}

public struct RaceCard: Sendable {
    public let originalOrigin: TMVector
    fileprivate var origin: TMVector
    fileprivate let forward, side: TMVector
    fileprivate let seasonal: Bool

    public func local(_ x: Double, _ y: Double) -> TMVector {
        origin + forward * HouseholdScale.core(meters: x) + side * HouseholdScale.core(meters: y)
    }

    fileprivate var corners: [TMVector] {
        [local(-0.061, -0.046), local(0.061, -0.046), local(0.061, 0.046), local(-0.061, 0.046)]
    }

    public func forEachPatch(_ emit: ([TMVector], CardLayer) -> Void) {
        emit(corners, .paper)
        for x in [-0.063, 0.050] {
            emit([local(x, -0.034), local(x + 0.013, -0.034), local(x + 0.013, 0.034), local(x, 0.034)], .tab)
        }
        guard seasonal else { return }
        // Two chevrons face the upcoming segment, including reversed bridges.
        for x in [-0.020, 0.011] {
            for sign in [-1.0, 1.0] {
                let y = sign * 0.026
                emit([local(x - 0.014, y), local(x, y), local(x + 0.019, 0), local(x + 0.005, 0)], .chevron)
            }
        }
    }
}
