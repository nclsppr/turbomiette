import SwiftUI
import TurboMietteCore

/// The full course remains readable when perspective hides the next bend.
/// Draws the authoritative route and gates, without another 3D scene.
struct RaceMinimap: View {
    let engine: RaceEngine
    let layout: MinimapFrame

    // Match web/src/minimap.js at compact phone size and across the room on TV.
    // The round numbered gates and rectangular finish also differ without colour.
    private static func badge(_ context: inout GraphicsContext, at point: CGPoint, unit: CGFloat,
                              number: Int?, active: Bool, passed: Bool) {
        func rect(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat) -> CGRect {
            CGRect(x: point.x + x * unit, y: point.y + y * unit, width: width * unit, height: height * unit)
        }
        let shape = number == nil ? Path(rect(-10, -7.5, 20, 15)) : Path(ellipseIn: rect(-11, -11, 22, 22))
        if active {
            context.stroke(shape, with: .color(Palette.ink), style: StrokeStyle(lineWidth: 15 * unit, lineJoin: .round))
            context.stroke(shape, with: .color(Palette.yellow), style: StrokeStyle(lineWidth: 10 * unit, lineJoin: .round))
        }
        context.stroke(shape, with: .color(Palette.ink), style: StrokeStyle(lineWidth: 4 * unit, lineJoin: .round))
        let paint = GatePaint.colour(index: (number ?? 1) - 1, finish: number == nil)
        let base = passed ? Palette.mint : active ? Color(hex: paint) : Palette.paper
        context.fill(shape, with: .color(base))
        if let number {
            if passed {
                var tick = Path()
                tick.move(to: CGPoint(x: point.x - 6 * unit, y: point.y))
                tick.addLine(to: CGPoint(x: point.x - 2 * unit, y: point.y + 4 * unit))
                tick.addLine(to: CGPoint(x: point.x + 6 * unit, y: point.y - 5 * unit))
                context.stroke(tick, with: .color(Palette.ink), style: StrokeStyle(lineWidth: 4 * unit, lineCap: .round, lineJoin: .round))
            } else {
                context.draw(Text("\(number)").font(.system(size: 21 * unit, weight: .black)).foregroundStyle(Palette.ink), at: point)
            }
        } else {
            var checks = Path()
            for row in 0..<3 {
                for col in 0..<4 where (row + col).isMultiple(of: 2) {
                    checks.addRect(rect(CGFloat(col * 5 - 10), CGFloat(row * 5) - 7.5, 5, 5))
                }
            }
            context.fill(checks, with: .color(Palette.ink))
        }
    }

    private static func playerMarker(_ context: inout GraphicsContext, at point: CGPoint, unit: CGFloat,
                                     heading: Double, phase: RaceGateStep) {
        let cyan = Color(hex: 0x00DCEC)
        if phase == .fall || phase == .land {
            func rect(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat) -> CGRect {
                CGRect(x: point.x + x * unit, y: point.y + y * unit, width: width * unit, height: height * unit)
            }
            let disc = Path(ellipseIn: rect(-13, -13, 26, 26))
            context.stroke(disc, with: .color(Palette.paper), lineWidth: 6 * unit)
            context.fill(disc, with: .color(phase == .fall ? cyan : Palette.ink))
            if phase == .fall {
                context.stroke(disc, with: .color(Palette.ink), lineWidth: 3 * unit)
                var warning = Path(rect(-2.5, -8, 5, 10))
                warning.addRect(rect(-2.5, 4, 5, 5))
                context.fill(warning, with: .color(Palette.ink))
                return
            }
        }
        let forward = CGPoint(x: cos(heading) * unit, y: -sin(heading) * unit)
        func vertex(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: point.x + x * forward.x - y * forward.y, y: point.y + x * forward.y + y * forward.x)
        }
        let landing = phase == .land
        let tail: CGFloat = landing ? 7 : 9
        var arrow = Path()
        arrow.move(to: vertex(landing ? 10 : 13, 0))
        arrow.addLine(to: vertex(-tail, -tail))
        arrow.addLine(to: vertex(landing ? -5 : -6, 0))
        arrow.addLine(to: vertex(-tail, tail))
        arrow.closeSubpath()
        if landing {
            context.fill(arrow, with: .color(cyan))
            return
        }
        context.stroke(arrow, with: .color(Palette.paper), style: StrokeStyle(lineWidth: 7 * unit, lineJoin: .round))
        context.fill(arrow, with: .color(cyan))
        context.stroke(arrow, with: .color(Palette.ink), style: StrokeStyle(lineWidth: 3 * unit, lineJoin: .round))
    }

    private func objective(for player: RacerState?, phase: RaceGateStep) -> String {
        guard let player else { return "" }
        switch phase {
        case .done: return L(player.isFinished ? "Arrivé" : "Abandon")
        case .fall: return L("Chute !")
        case .land: return L("Retour en piste")
        case .missed:
            let action = engine.gateGuidance(for: player).returning ? "Reviens" : "Traverse"
            return L("Porte \(player.passedCheckpoints + 1) · \(action)")
        case .route:
            if player.passedCheckpoints == engine.track.checkpoints.count { return L("Arrivée") }
            return L("Porte") + " " + String(player.passedCheckpoints + 1)
        }
    }

    var body: some View {
        let player = engine.player
        let phase = player.map { RaceGateStep(for: $0, in: engine) } ?? .done
        return Canvas { context, size in
            let track = engine.track
            let projection = layout.projection(width: size.width, height: size.height)
            let unit = CGFloat(projection.unit)
            func screenPoint(_ v: TMVector) -> CGPoint { CGPoint(x: v.x, y: v.y) }
            func project(_ position: TMVector) -> CGPoint { screenPoint(projection.point(position)) }
            let count = track.checkpoints.count
            let next = player.map { $0.isFinished ? count + 1 : $0.isEliminated ? -1 : $0.passedCheckpoints } ?? -1
            if !layout.legs.isEmpty, let start = track.route.first {
                var route = Path()
                route.move(to: project(start))
                for position in track.route.dropFirst() { route.addLine(to: project(position)) }
                route.closeSubpath()
                context.stroke(route, with: .color(Palette.paper), style: StrokeStyle(lineWidth: 4 * unit, lineJoin: .round))
                if layout.legs.indices.contains(next) {
                    var active = Path()
                    active.addLines(layout.legs[next].map(project))
                    context.stroke(active, with: .color(Palette.ink),
                                   style: StrokeStyle(lineWidth: 12 * unit, lineCap: .round, lineJoin: .round))
                    context.stroke(active, with: .color(Palette.yellow),
                                   style: StrokeStyle(lineWidth: 8 * unit, lineCap: .round, lineJoin: .round))
                    if phase == .route, let mark = layout.chevron(for: next, in: projection) {
                        var notch = Path()
                        notch.move(to: screenPoint(mark.left))
                        notch.addLine(to: screenPoint(mark.tip))
                        notch.addLine(to: screenPoint(mark.right))
                        context.stroke(notch, with: .color(Palette.ink),
                                       style: StrokeStyle(lineWidth: 10 * unit, lineCap: .round, lineJoin: .round))
                        context.stroke(notch, with: .color(Palette.yellow),
                                       style: StrokeStyle(lineWidth: 5 * unit, lineCap: .round, lineJoin: .round))
                    }
                }
            }
            for racer in engine.racers where !racer.isPlayer && !racer.isEliminated {
                let point = screenPoint(projection.marker(racer.position, player: false))
                let dot = Path(ellipseIn: CGRect(x: point.x - 5 * unit, y: point.y - 5 * unit, width: 10 * unit, height: 10 * unit))
                context.fill(dot, with: .color(Color(hex: racer.driver.colorHex)))
                context.stroke(dot, with: .color(Palette.ink), lineWidth: 3 * unit)
            }
            // Keep the numbers and flag readable as rivals cross the line.
            // The player's arrow, fall and reentry marks always stay in front.
            for (i, gate) in track.checkpoints.enumerated() {
                Self.badge(&context, at: project(gate.center), unit: unit, number: i + 1, active: next == i, passed: i < next)
            }
            Self.badge(&context, at: project(track.finishLine.center), unit: unit, number: nil, active: next == count, passed: false)
            if let player, !player.isEliminated {
                let point = screenPoint(projection.marker(player.position, player: true))
                Self.playerMarker(&context, at: point, unit: unit, heading: player.heading, phase: phase)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(L("Mini-carte du circuit, ta voiture en cyan et les trois portes numérotées"))
        .accessibilityValue(Text(objective(for: player, phase: phase)))
        .accessibilityIdentifier("raceMinimap")
        .allowsHitTesting(false)
    }
}
