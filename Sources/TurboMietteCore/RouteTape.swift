/// Flat route artwork only. Wheels, collisions, gates and replay signatures
/// remain in the original Core coordinate system.
public enum TapeMark: Sendable {
    case first, second, arrow

    public var lift: Double { self == .arrow ? 0.1 : 0 }
}

/// Match the numbered arches, dashboard and mini-map on every course.
public enum GatePaint {
    private static let colours: [UInt32] = [0xFFF035, 0x00DCEC, 0xFF329B]

    public static func colour(index: Int, finish: Bool = false) -> UInt32 {
        finish || !colours.indices.contains(index) ? colours[0] : colours[index]
    }
}

/// The indoor finish beam and its dark lower trim share one indexed mesh.
/// Local Z runs from post to post. The two end bands are half-width so the
/// yellow plastic meets both posts, like the striped arches on the Web.
public struct FinishBeam {
    public private(set) var positions: [SIMD3<Float>] = []
    public private(set) var normals: [SIMD3<Float>] = []
    public private(set) var indices: [UInt32] = []
    public private(set) var finishes: [UInt32] = []

    public init() {
        extrude(halfWidth: 0.0475, halfHeight: 0.0375, y: 0, striped: true)
        extrude(halfWidth: 0.0495, halfHeight: 0.0075, y: -0.025, striped: false)
    }

    private mutating func extrude(halfWidth: Float, halfHeight: Float, y: Float, striped: Bool) {
        let diagonal: Float = 0.70710677
        let radius = halfHeight * 0.25
        var rim: [SIMD3<Float>] = [], directions: [SIMD3<Float>] = []
        // Three normals per rounded corner, counterclockwise from the right.
        for quadrant in 0..<4 {
            let xSign: Float = quadrant == 0 || quadrant == 3 ? 1 : -1
            let ySign: Float = quadrant < 2 ? 1 : -1
            let center = SIMD3(xSign * (halfWidth - radius), y + ySign * (halfHeight - radius), 0)
            let horizontal = SIMD3<Float>(xSign, 0, 0), vertical = SIMD3<Float>(0, ySign, 0)
            let first = quadrant.isMultiple(of: 2) ? horizontal : vertical
            let last = quadrant.isMultiple(of: 2) ? vertical : horizontal
            for normal in [first, (first + last) * diagonal, last] {
                directions.append(normal)
                rim.append(center + radius * normal)
            }
        }
        let steps = striped ? 13 : 1
        let count = UInt32(rim.count)
        for row in 0...steps {
            let z: Float = row == 0 ? -0.5 : (row == steps ? 0.5 : Float(2 * row - 1) / 24 - 0.5)
            let base = UInt32(positions.count)
            for i in 0..<count {
                positions.append(rim[Int(i)] + SIMD3(0, 0, z))
                normals.append(directions[Int(i)])
                if row < steps {
                    let a = base + i, b = base + (i + 1) % count
                    indices += [a, b, a + count, b, b + count, a + count]
                    let finish: UInt32 = striped && row.isMultiple(of: 2) ? 0 : 1
                    finishes += [finish, finish]
                }
            }
        }
        for sign: Float in [-1, 1] {
            let center = UInt32(positions.count)
            let offset = SIMD3<Float>(0, 0, sign * 0.5)
            positions.append(SIMD3(0, y, 0) + offset)
            normals.append(SIMD3(0, 0, sign))
            for i in 0..<count {
                positions.append(rim[Int(i)] + offset)
                normals.append(SIMD3(0, 0, sign))
                let a = center + 1 + i, b = center + 1 + (i + 1) % count
                indices += sign > 0 ? [center, a, b] : [center, b, a]
                finishes.append(striped ? 0 : 1)
            }
        }
    }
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
            if hazards.contains(where: { $0.boundsContain(point, inset: -5) }) { return false }
            if obstacles.contains(where: { obstacle in
                let local = (point - obstacle.center).rotated(by: -obstacle.rotation)
                return abs(local.x) < obstacle.size.x / 2 + 3 && abs(local.y) < obstacle.size.y / 2 + 3
            }) { return false }
            return true
        }
    }

    /// One shared cut at each guide point, including the lap seam. The
    /// bisector projected onto either normal gives the same tape offset.
    func tapeJoins(outerOffset: Double) -> [TMVector] {
        let n = route.count
        let edges = route.indices.map { route[($0 + 1) % n] - route[$0] }
        let joins = route.indices.map { i -> TMVector in
            let incoming = edges[(i + n - 1) % n].normalized
            let outgoing = edges[i].normalized
            let axis = (incoming + outgoing).normalized
            let projection = axis.dot(outgoing)
            guard projection > 0.0001 else { return .zero } // no join on a U-turn
            return TMVector(x: -axis.y, y: axis.x) / projection
        }
        // Two consecutive turns can consume an entire inside edge (Square).
        // Limit BOTH ends by their combined trim so the strip never folds
        // back on itself, even when the other end also needs a shorter cut.
        let limits = route.indices.map { i -> Double in
            let trim = abs((joins[i] - joins[(i + 1) % n]).dot(edges[i].normalized)) * outerOffset
            let available = edges[i].length * 0.9
            return trim > available ? available / trim : 1
        }
        return route.indices.map { i in
            let cap = 1.5 / max(1, joins[i].length)
            return joins[i] * min(cap, limits[i], limits[(i + n - 1) % n])
        }
    }

    /// Deliver convex patches in driving order, including both halves of
    /// each arrow. Apple and the Web renderer share these exact cut lines.
    func forEachTapeMark(_ emit: ([TMVector], TapeMark) -> Void) {
        let garage = id == "garage-workshop"

        // Narrow 7 mm tape strips leave the domestic material exposed. Short
        // pieces follow ramps and turns; large altitude steps are omitted.
        let tapeWidth = HouseholdScale.core(meters: 0.007)
        let pieceLength = HouseholdScale.core(meters: 0.035)
        let offset = roadWidth * 0.39
        let joins = tapeJoins(outerOffset: offset + tapeWidth / 2)
        var piece = 0
        for index in route.indices {
            let next = (index + 1) % route.count
            let a = route[index], b = route[next], delta = b - a
            let count = max(1, Int((delta.length / pieceLength).rounded(.up)))
            guard joins[index] != .zero, joins[next] != .zero else { piece += count; continue }
            var start = a, across = joins[index]
            for segment in 0..<count {
                let t = Double(segment + 1) / Double(count)
                let end = t == 1 ? b : a + delta * t
                let endAcross = t == 1 ? joins[next] : joins[index] + (joins[next] - joins[index]) * t
                for side in [-1.0, 1.0] {
                    let low = side * offset - tapeWidth / 2, high = side * offset + tapeWidth / 2
                    let points = [start + across * low, end + endAcross * low,
                                  end + endAcross * high, start + across * high]
                    // An oblique cut can clip the corner of a cereal's
                    // clearance margin even if all four vertices fit.
                    let entry = (points[0] + points[3]) / 2, exit = (points[1] + points[2]) / 2
                    guard decorationFits(points + [entry, (entry + exit) / 2, exit]) else { continue }
                    let heights = points.map { elevation(at: $0) }
                    guard (heights.max()! - heights.min()!) < start.distance(to: end) * 0.85 + 2 else { continue }
                    // The smaller alternating sections read as cut tape,
                    // with one distinct colour rhythm for each room.
                    emit(points, (piece / (garage ? 5 : 4)).isMultiple(of: 2) ? .first : .second)
                }
                start = end
                across = endAcross
                piece += 1
            }
        }

        forEachRouteArrow { emit($0, .arrow) }
    }

    func forEachRouteArrow(_ emit: ([TMVector]) -> Void) {
        let seasonal = specialStageID != nil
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
            emit([points[0], points[1], points[2], points[5]])
            emit([points[5], points[2], points[3], points[4]])
        }
    }

    /// Trim the placement at tight bends where the incoming strip cuts
    /// across the outgoing verge. Millimetres along / left of the new leg,
    /// measured on the paper including its tabs. Keep originalOrigin for
    /// the packed indoor drawings and older Web clients.
    private func cardInset(at index: Int) -> (along: Double, left: Double) {
        switch (artworkID, index) {
        case ("unicorn-bedroom", 18): (20, -25)
        case ("garage-workshop", 12): (90, -90) // between the workbench feet
        case ("garage-workshop", 18): (130, 150) // inside the turn before gate 3
        case ("sandbox-square", 3): (30, 60) // between the rake and gate 1
        case ("sandbox-square", 15): (25, 35)
        case ("sandbox-square", 18): (75, 55)
        case ("forest-picnic", 6), ("seau-express", 3): (45, 55)
        case ("forest-picnic", 12): (140, 60)
        case ("christmas-garden", 21): (30, 10)
        case ("seau-express", 12): (35, 45)
        case ("grand-detour", 21): (85, 10)
        default: (0, 0)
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
            // The garden GLB differs from the ice layout. At route
            // index 9 it still has the paper on the first verge.
            let onIce = artworkID == "christmas-garden" && index == 9
            var originalOrigin: TMVector? = onIce ? center + side * sideDistance : nil
            let inset = cardInset(at: index)
            placement: for direction in [1.0, -1.0] {
                let origin = center + side * sideDistance * direction
                var card = RaceCard(originalOrigin: originalOrigin ?? origin, origin: origin,
                                    forward: forward, side: side, seasonal: specialStageID != nil)
                guard fits(card) else { continue }
                // Preserve the first valid position baked into the classic GLB,
                // even when a short turn forces a change of verge.
                originalOrigin = card.originalOrigin
                card.origin = card.local(inset.along / 1000, inset.left / 1000)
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

    /// Four pieces of a paper stencil in millimetres. Leave the vein and
    /// scallop grooves unprinted so they read without a second ink or texture.
    /// Counterclockwise corners in Core give upward faces in the Y-up scene.
    public func forEachOutdoorPrint(on track: BreakfastTrack, _ emit: ([SIMD3<Float>]) -> Void) {
        guard !seasonal else { return }
        func cut(_ a: SIMD2<Double>, _ b: SIMD2<Double>, _ c: SIMD2<Double>, _ d: SIMD2<Double>) {
            emit([a, b, c, d].map {
                track.decorationVertex(local($0.x / 1000, $0.y / 1000), lift: 0.45)
            })
        }
        switch track.id {
        case "sandbox-square":
            // A fluted shell, fanning out from its hinge.
            cut([-15,-29], [-9,-29], [-24,22], [-42,10])
            cut([-7,-29], [-1,-29], [-3,36], [-20,32])
            cut([1,-29], [7,-29], [20,32], [3,36])
            cut([9,-29], [15,-29], [42,10], [24,22])
        case "forest-picnic":
            // An asymmetric leaf with a tapering vein from stem to tip.
            cut([-36,-22], [0,5], [-13,28], [-31,16])
            cut([0,5], [38,28], [11,35], [-13,28])
            cut([-36,-22], [-10,-33], [13,-26], [3,-2])
            cut([3,-2], [13,-26], [31,-8], [38,28])
        case "christmas-garden":
            // Three stepped boughs and a short trunk on the snow.
            cut([-25,9], [25,9], [2,38], [-2,38])
            cut([-32,-7], [32,-7], [15,9], [-15,9])
            cut([-40,-24], [40,-24], [21,-7], [-21,-7])
            cut([-7,-37], [7,-37], [7,-24], [-7,-24])
        default: break
        }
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
