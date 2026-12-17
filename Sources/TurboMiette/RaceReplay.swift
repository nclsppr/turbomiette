import SwiftUI
import TurboMietteCore

/// Store a bounded slice of poses only. A replay never steps the live engine.
struct RaceHighlight {
    struct Pose {
        let position: TMVector
        let heading: Double
        let lift: Double
        let boosting: Bool
    }
    struct Frame {
        let time: Double
        let poses: [Pose?]
    }
    private var history: [Frame] = []
    private var previousPlace: [String: Int] = [:]
    private var pendingUntil = 0.0
    private var priority = 0
    private(set) var frames: [Frame] = []
    private(set) var title = "Sur la ligne"

    mutating func record(_ engine: RaceEngine, events: [RaceEvent]) {
        guard engine.phase == .racing || engine.phase == .finishing else { return }
        let now = engine.roundTime
        let jumped = events.contains { event in
            event.kind == .jump && engine.racers.contains { $0.id == event.racerID && $0.isHuman }
        }
        let finish = events.contains { $0.kind == .finishedRacer }
        guard jumped || finish || now - (history.last?.time ?? -1) >= 1.0 / 15 else { return }
        let poses: [Pose?] = engine.racers.map {
            guard !$0.isFalling && !$0.isEliminated else { return nil }
            return Pose(position: $0.position, heading: $0.heading, lift: $0.jumpHeight, boosting: $0.isBoosting)
        }
        history.append(Frame(time: now, poses: poses))
        if history.count > 76 { history.removeFirst(history.count - 76) }
        var overtake = false
        for racer in engine.racers where racer.isHuman {
            let place = racer.place(in: engine)
            if let old = previousPlace.updateValue(place, forKey: racer.id), place < old,
               now > 3, !racer.isFinished, !racer.isFalling { overtake = true }
        }
        let closeFinish = finish && engine.results.count == 2 && engine.results[1].finishTime != nil &&
            abs((engine.results[1].finishTime ?? 0) - (engine.results[0].finishTime ?? 0)) < 0.5
        let score = closeFinish ? 4 : overtake ? 3 : jumped ? 2 : finish ? 1 : 0
        if score > 0 && score >= priority {
            priority = score
            title = closeFinish ? "Au coude-à-coude" : overtake ? "Le dépassement" : jumped ? "Le grand saut" : "Sur la ligne"
            pendingUntil = now + (finish ? 0 : 1)
            frames = history.filter { $0.time >= now - 3.5 }
        } else if now <= pendingUntil, let latest = history.last, frames.count < 76 {
            frames.append(latest)
        }
    }

    /// Interpolate between recorded simulation samples, respecting the angle
    /// seam and never connecting a fall to its respawn across the map.
    func pose(frame: Int, racer: Int, time: Double) -> Pose? {
        guard frames.indices.contains(frame), frames[frame].poses.indices.contains(racer),
              let first = frames[frame].poses[racer] else { return nil }
        guard frames.indices.contains(frame + 1), let next = frames[frame + 1].poses[racer] else { return first }
        let duration = frames[frame + 1].time - frames[frame].time
        guard duration > 0 else { return first }
        let t = min(1, max(0, (time - frames[frame].time) / duration))
        let delta = next.heading - first.heading
        return Pose(position: first.position + (next.position - first.position) * t,
                    heading: first.heading + atan2(sin(delta), cos(delta)) * t,
                    lift: first.lift + (next.lift - first.lift) * t, boosting: first.boosting)
    }
}

extension RacerState {
    func place(in engine: RaceEngine) -> Int {
        if let position = engine.results.first(where: { $0.racerID == id })?.rank { return position }
        return 1 + engine.racers.filter {
            $0.isFinished || $0.progress > progress || ($0.progress == progress && $0.id < id)
        }.count
    }
}

struct RaceReplay: View {
    let session: GameSession
    @State private var visible = false

    var body: some View {
        if session.replay.frames.count > 1 {
            Button(L(session.comfortable ? "Voir les trajectoires" : "Revoir le temps fort")) { visible = true }
                .accessibilityIdentifier("showRaceReplay")
                .sheet(isPresented: $visible) {
                    ReplayMap(clip: session.replay, track: session.engine.track, racers: session.engine.racers,
                              paints: session.engine.racers.map { session.world.paint(for: $0) },
                              still: session.comfortable, sprint: session.engine.mode == .sprint)
                }
        }
    }
}

private struct ReplayMap: View {
    let clip: RaceHighlight
    let track: BreakfastTrack
    let racers: [RacerState]
    let paints: [ToyPaint]
    let still: Bool
    let sprint: Bool
    @Environment(\.dismiss) private var dismiss
    @State private var start = Date.now
    @State private var settled = false

    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Text(L(clip.title)).font(.title2.bold())
                Spacer()
                Button(L("Fermer")) { dismiss() }
            }
            TimelineView(.animation(minimumInterval: 1.0 / 30, paused: still || settled)) { timeline in
                let time = (clip.frames.first?.time ?? 0) + max(0, timeline.date.timeIntervalSince(start))
                let end = still || settled ? clip.frames.count : clip.frames.prefix { $0.time <= time }.count
                Canvas { context, size in
                    draw(in: &context, size: size, time: time, end: end)
                }
            }
            .background(Color(hex: 0x182451), in: RoundedRectangle(cornerRadius: 22))
            .task(id: start) {
                guard !still else { return }
                settled = false
                let duration = (clip.frames.last?.time ?? 0) - (clip.frames.first?.time ?? 0)
                do { try await Task.sleep(for: .seconds(max(0, duration))) }
                catch { return }
                settled = true
            }
            .accessibilityLabel(L("Trajectoires des voitures sur " + track.name))
            if !still { Button(L("Revoir")) { start = .now } }
        }
        .padding(22)
        .foregroundStyle(Palette.paper)
        .background(Palette.ink)
        #if os(macOS)
        .frame(minWidth: 650, minHeight: 470)
        #endif
    }

    private func draw(in context: inout GraphicsContext, size: CGSize, time: Double, end: Int) {
        guard end > 0, size.width > 48, size.height > 68 else { return }
        let scale = min((size.width - 44) / max(1, track.size.x), (size.height - 66) / max(1, track.size.y))
        func project(_ point: TMVector) -> CGPoint {
            CGPoint(x: size.width / 2 + (point.x - track.size.x / 2) * scale,
                    y: size.height / 2 - (point.y - track.size.y / 2) * scale)
        }
        var route = Path()
        route.addLines((sprint ? track.minimapLegs[0] : track.route).map(project))
        if !sprint { route.closeSubpath() }
        let width: CGFloat = max(11, min(34, track.roadWidth * scale))
        context.stroke(route, with: .color(Palette.ink), style: StrokeStyle(lineWidth: width + 5, lineJoin: .round))
        context.stroke(route, with: .color(Color(hex: 0x435292)), style: StrokeStyle(lineWidth: width, lineJoin: .round))
        context.stroke(route, with: .color(.white.opacity(0.4)), style: StrokeStyle(lineWidth: 1.2, dash: [4, 8]))
        let gates = sprint ? [track.checkpoints[0]] : track.checkpoints + [track.finishLine]
        for (index, gate) in gates.enumerated() {
            let offset = TMVector(x: -gate.forward.y, y: gate.forward.x) * (gate.width / 2)
            let a = project(gate.center + offset), b = project(gate.center - offset)
            var line = Path()
            line.move(to: a); line.addLine(to: b)
            let finish = sprint || index == track.checkpoints.count
            let tint = finish ? Palette.paper : Palette.yellow
            context.stroke(line, with: .color(Palette.ink), lineWidth: 4)
            context.stroke(line, with: .color(tint), style: StrokeStyle(lineWidth: 3, dash: finish ? [4, 4] : []))
            for point in [a, b] {
                let cap = CGRect(x: point.x - 3, y: point.y - 3, width: 6, height: 6)
                context.fill(Path(ellipseIn: cap), with: .color(tint))
            }
        }
        // Draw humans last so a close pass never hides their car or label.
        for i in racers.indices.reversed() {
            let racer = racers[i]
            let color = racer.isPlayer ? Palette.cyan : racer.isHuman ? Palette.mint : Color(hex: racer.driver.colorHex)
            var path = Path()
            var connected = false
            for frame in clip.frames.prefix(end) {
                guard let pose = frame.poses[i] else { connected = false; continue }
                let point = project(pose.position)
                if connected { path.addLine(to: point) } else { path.move(to: point) }
                connected = true
            }
            let pose = clip.pose(frame: end - 1, racer: i, time: time)
            if let pose { path.addLine(to: project(pose.position)) }
            let trail: CGFloat = racer.isHuman ? 4 : 2
            context.stroke(path, with: .color(Palette.ink.opacity(0.65)), lineWidth: trail + 2)
            context.stroke(path, with: .color(color), lineWidth: trail)
            guard let pose else { continue }
            let point = project(pose.position)
            let lift = CGFloat(min(1, max(0, pose.lift))) * 11
            drawCar(in: context, at: point, heading: pose.heading, lift: lift,
                    color: paints[i].tint.map { Color(hex: $0) } ?? color, boosting: pose.boosting, human: racer.isHuman)
            if let player = racer.playerIndex {
                let label = Text(L("J\(player + 1)")).font(.headline).foregroundStyle(.white)
                let y = player == 0 ? point.y - lift - 22 : point.y + 22
                context.draw(label, at: CGPoint(x: point.x, y: max(14, min(size.height - 14, y))))
            }
        }
    }

    private func drawCar(in source: GraphicsContext, at point: CGPoint, heading: Double, lift: CGFloat,
                         color: Color, boosting: Bool, human: Bool) {
        var car = source
        car.translateBy(x: point.x, y: point.y)
        car.fill(Path(ellipseIn: CGRect(x: -10, y: -4, width: 20, height: 12)), with: .color(.black.opacity(0.42)))
        car.translateBy(x: 0, y: -lift)
        car.rotate(by: .radians(-heading))
        if !human { car.scaleBy(x: 0.78, y: 0.78) }
        if boosting {
            var jet = Path()
            jet.addLines([CGPoint(x: -8, y: -4), CGPoint(x: -22, y: 0), CGPoint(x: -8, y: 4)])
            jet.closeSubpath()
            car.fill(jet, with: .color(Palette.yellow))
        }
        for x: CGFloat in [-8, 3] {
            car.fill(Path(roundedRect: CGRect(x: x, y: -8, width: 5, height: 16), cornerRadius: 2), with: .color(Palette.ink))
        }
        let shell = Path(roundedRect: CGRect(x: -10, y: -5.5, width: 20, height: 11), cornerRadius: 4)
        car.fill(shell, with: .color(color))
        car.stroke(shell, with: .color(.white), lineWidth: 1.5)
        car.fill(Path(roundedRect: CGRect(x: -5, y: -4, width: 8, height: 8), cornerRadius: 3), with: .color(Palette.ink))
        car.fill(Path(CGRect(x: 6, y: -3, width: 2, height: 6)), with: .color(Palette.paper))
    }
}
