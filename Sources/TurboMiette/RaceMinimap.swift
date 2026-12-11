import SwiftUI
import TurboMietteCore

/// The full course remains readable when perspective hides the next bend.
/// Draws the authoritative route and gates, without another 3D scene.
struct RaceMinimap: View {
    let engine: RaceEngine

    var body: some View {
        Canvas { context, size in
            let track = engine.track
            let hideRoute = engine.mode == .freeLaps && engine.grandPrixStatus == nil && engine.seasonStatus == nil
            let points = hideRoute ? [.zero, track.size] : track.route + track.checkpoints.map(\.center)
            guard let first = points.first else { return }
            let minX = points.reduce(first.x) { min($0, $1.x) }
            let maxX = points.reduce(first.x) { max($0, $1.x) }
            let minY = points.reduce(first.y) { min($0, $1.y) }
            let maxY = points.reduce(first.y) { max($0, $1.y) }
            let scale = min((size.width - 14) / max(1, maxX - minX), (size.height - 14) / max(1, maxY - minY))
            let offset = CGPoint(x: (size.width - (maxX - minX) * scale) / 2,
                                 y: (size.height - (maxY - minY) * scale) / 2)
            func project(_ position: TMVector) -> CGPoint {
                CGPoint(x: offset.x + (position.x - minX) * scale,
                        y: size.height - offset.y - (position.y - minY) * scale)
            }
            if !hideRoute {
                var route = Path()
                route.move(to: project(track.route[0]))
                for point in track.route.dropFirst() { route.addLine(to: project(point)) }
                route.closeSubpath()
                context.stroke(route, with: .color(Palette.paper.opacity(0.3)), style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
            }
            let player = engine.racers.first(where: \.isPlayer)
            for (index, gate) in track.checkpoints.enumerated() {
                let point = project(gate.center)
                let passed = index < (player?.passedCheckpoints ?? 0)
                let active = index == (player?.passedCheckpoints ?? 0)
                let circle = CGRect(x: point.x - 6, y: point.y - 6, width: 12, height: 12)
                context.fill(Path(ellipseIn: circle), with: .color(passed ? Palette.mint : active ? Palette.yellow : Palette.paper))
                context.draw(Text(passed ? "✓" : "\(index + 1)").font(.system(size: 8, weight: .black)).foregroundStyle(Palette.ink), at: point)
            }
            let finish = project(track.finishLine.center)
            context.fill(Path(CGRect(x: finish.x - 2, y: finish.y - 4, width: 4, height: 8)), with: .color(Palette.paper))
            for racer in engine.racers where !racer.isEliminated {
                let point = project(racer.position)
                if racer.isPlayer {
                    let forward = CGPoint(x: cos(racer.heading), y: -sin(racer.heading))
                    let side = CGPoint(x: -forward.y, y: forward.x)
                    var arrow = Path()
                    arrow.move(to: CGPoint(x: point.x + forward.x * 7, y: point.y + forward.y * 7))
                    arrow.addLine(to: CGPoint(x: point.x - forward.x * 4 + side.x * 4, y: point.y - forward.y * 4 + side.y * 4))
                    arrow.addLine(to: CGPoint(x: point.x - forward.x * 4 - side.x * 4, y: point.y - forward.y * 4 - side.y * 4))
                    arrow.closeSubpath()
                    context.fill(arrow, with: .color(Palette.cyan))
                    context.stroke(arrow, with: .color(Palette.ink), lineWidth: 1)
                } else {
                    context.fill(Path(ellipseIn: CGRect(x: point.x - 2, y: point.y - 2, width: 4, height: 4)), with: .color(Color(hex: racer.driver.colorHex)))
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(L("Mini-carte du circuit, ta voiture en cyan et les trois portes numérotées"))
        .accessibilityIdentifier("raceMinimap")
        .allowsHitTesting(false)
    }
}
