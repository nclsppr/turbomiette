#if os(WASI)
import WASILibc
#else
import Foundation
#endif

/// Materials for the scenery only. Both renderers sweep the same profile
/// along the same cuts. Nothing here changes the route used for driving.
public enum RouteBorderStyle: String, Sendable {
    case straw, yarn, chalk, sand, earth, snow

    fileprivate var halfWidth: Double {
        let millimeters: Double = switch self {
        case .straw: 7
        case .yarn: 10
        case .chalk: 13
        case .earth: 15
        case .sand, .snow: 18
        }
        return HouseholdScale.core(meters: millimeters / 2000)
    }
}

/// One cut across a stroke, in Core coordinates. The left edge is +1.
public struct RouteBorderPoint: Equatable, Sendable {
    public let center, across: TMVector
    public internal(set) var halfWidth: Double
    public internal(set) var piece = 0
    public internal(set) var startsPiece = false
    public internal(set) var endsPiece = false

    public func position(_ fraction: Double) -> TMVector {
        center + across * (fraction * halfWidth)
    }
}

public extension BreakfastTrack {
    var borderStyle: RouteBorderStyle {
        switch id {
        case "breakfast": .straw
        case "unicorn-bedroom": .yarn
        case "sandbox-square": .sand
        case "forest-picnic": .earth
        case "christmas-garden": .snow
        default: .chalk
        }
    }

    /// Each piece forms one unbroken stroke. Consecutive segments share
    /// exactly the same cut, even through the lap seam and around hairpins.
    func forEachRouteBorder(_ emit: (RouteBorderPoint, RouteBorderPoint) -> Void) {
        let style = borderStyle
        if style == .straw {
            forEachStraw(emit)
            return
        }

        // Keep even the broadest bank inside the paper cards' margins.
        let outer = roadWidth * 0.39 + RouteBorderStyle.straw.halfWidth
        let offset = outer - 1.3 * style.halfWidth
        // Leave turning room for the full bend, not just the line width.
        // A tight pair of corners can otherwise pinch the inner bank shut.
        let joins = tapeJoins(outerOffset: roadWidth * 0.48)
        var piece = 0
        for side in [-1.0, 1.0] {
            let corners = route.indices.map { route[$0] + joins[$0] * (side * offset) }
            let cuts = borderCuts(around: corners, side: side, style: style)
            let count = cuts.count
            let fits = cuts.indices.map { borderFits(cuts[$0], cuts[($0 + 1) % count]) }
            // Start immediately after a break so the finish line never
            // creates a spurious colour change or a pair of open ends.
            let start = (fits.firstIndex(of: false) ?? -1) + 1
            var previous: RouteBorderPoint?
            for step in 0..<count {
                let i = (start + step) % count, j = (i + 1) % count
                guard fits[i] else { previous = nil; continue }
                var a = previous ?? cuts[i]
                if previous == nil {
                    piece += 1
                    a.startsPiece = !fits[(i + count - 1) % count]
                    if a.startsPiece && style != .yarn { a.halfWidth *= 0.45 }
                    a.piece = piece
                }
                var b = cuts[j]
                b.piece = piece
                b.endsPiece = !fits[j]
                if b.endsPiece && style != .yarn { b.halfWidth *= 0.45 }
                emit(a, b)
                previous = b
            }
        }
        forEachDoodle(emit)
    }

    /// The table keeps the straight, measured cuts of the original guide.
    /// Join collinear fragments up to the next colour, gap or change of
    /// heading. A small gap at each joint leaves the hollow ends visible.
    private func forEachStraw(_ emit: (RouteBorderPoint, RouteBorderPoint) -> Void) {
        var straws = [(start: TMVector, end: TMVector, ink: TapeMark)]()
        var tips = [TMVector: Int]()
        forEachTapeMark { points, mark in
            guard mark != .arrow else { return }
            let start = (points[0] + points[3]) / 2, end = (points[1] + points[2]) / 2
            if let i = tips.removeValue(forKey: start), straws[i].ink == mark,
               (start - straws[i].start).normalized.dot((end - start).normalized) > 0.99999 {
                straws[i].end = end
                tips[end] = i
            } else {
                tips[end] = straws.count
                straws.append((start, end, mark))
            }
        }
        let radius = RouteBorderStyle.straw.halfWidth
        for (i, straw) in straws.enumerated() {
            let forward = (straw.end - straw.start).normalized
            let across = TMVector(x: -forward.y, y: forward.x)
            let trim = forward * radius
            guard straw.start.distance(to: straw.end) > 3 * radius else { continue }
            let a = RouteBorderPoint(center: straw.start + trim, across: across,
                                     halfWidth: radius, piece: i, startsPiece: true)
            let b = RouteBorderPoint(center: straw.end - trim, across: across,
                                     halfWidth: radius, piece: i, endsPiece: true)
            emit(a, b)
        }
    }

    private func borderCuts(around corners: [TMVector], side: Double, style: RouteBorderStyle) -> [RouteBorderPoint] {
        // Bound how far each midpoint can be from the corner. Otherwise a
        // long straight would pull the stroke away from the adjacent turn.
        var guides = [TMVector]()
        for i in corners.indices {
            let delta = corners[(i + 1) % corners.count] - corners[i]
            let steps = max(1, Int((delta.length / roadWidth).rounded(.up)))
            for j in 0..<steps { guides.append(corners[i] + delta * (Double(j) / Double(steps))) }
        }

        // A chain of quadratic Bezier curves meets with matching tangents
        // at the midpoints. Round the two verges independently so the
        // inside edge never reverses direction on the Square's short turn.
        var samples = [TMVector]()
        let spacing = HouseholdScale.core(meters: 0.032)
        for i in guides.indices {
            let control = guides[i]
            let start = (control + guides[(i + guides.count - 1) % guides.count]) / 2
            let end = (control + guides[(i + 1) % guides.count]) / 2
            let length = start.distance(to: control) + control.distance(to: end)
            let sharp = (control - start).normalized.dot((end - control).normalized) < 0.65
            let steps = max(sharp ? 12 : 3, Int((length / spacing).rounded(.up)))
            for j in 0..<steps {
                let t = Double(j) / Double(steps), s = 1 - t
                samples.append(start * (s * s) + control * (2 * s * t) + end * (t * t))
            }
        }

        // A child's hand wanders on the long straights and presses harder
        // in places. Integer cycles close at the seam, with separate phases
        // for the two hands. Recompute the normals after the lateral drift.
        func left(_ points: [TMVector], _ i: Int) -> TMVector {
            let before = points[(i + points.count - 1) % points.count]
            let after = points[(i + 1) % points.count]
            let tangent = ((points[i] - before).normalized + (after - points[i]).normalized).normalized
            return TMVector(x: -tangent.y, y: tangent.x)
        }
        var walked = 0.0
        let distance = samples.indices.map { i in
            defer { walked += samples[i].distance(to: samples[(i + 1) % samples.count]) }
            return walked
        }
        let rate = 2 * Double.pi / walked
        let centers = samples.indices.map { i in
            let t = rate * distance[i]
            let drift = 0.025 * sin(11 * t + side) + 0.012 * sin(23 * t + 5 * side)
            return samples[i] + left(samples, i) * (roadWidth * drift)
        }
        return centers.indices.map { i in
            let t = rate * distance[i]
            let pressure = sin(17 * t + side) * 0.16 + sin(41 * t - side) * 0.09
                + sin(97 * t + side) * 0.05
            let width = style.halfWidth * (1 + pressure * (style == .yarn ? 0.2 : 1))
            return RouteBorderPoint(center: centers[i], across: left(centers, i),
                                    halfWidth: width)
        }
    }

    private func borderFits(_ a: RouteBorderPoint, _ b: RouteBorderPoint) -> Bool {
        let first = [a.position(-1), a.center, a.position(1)]
        let last = [b.position(-1), b.center, b.position(1)]
        let middle = zip(first, last).map { ($0 + $1) / 2 }
        guard decorationFits(first + last + middle) else { return false }
        let heights = (first + last).map { elevation(at: $0) }
        return heights.max()! - heights.min()! < a.center.distance(to: b.center) * 0.85 + 2
    }
}
