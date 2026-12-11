import SwiftUI
import TurboMietteCore

/// Store a bounded slice of poses only. A replay never steps the live engine.
struct RaceHighlight {
    struct Frame {
        let time: Double
        let positions: [TMVector?]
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
        history.append(Frame(time: now, positions: engine.racers.map { $0.isFalling || $0.isEliminated ? nil : $0.position }))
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
            Button(session.comfortable ? "Voir les trajectoires" : "Revoir le temps fort") { visible = true }
                .accessibilityIdentifier("showRaceReplay")
                .sheet(isPresented: $visible) {
                    ReplayMap(clip: session.replay, track: session.engine.track, racers: session.engine.racers,
                              still: session.comfortable)
                }
        }
    }
}

private struct ReplayMap: View {
    let clip: RaceHighlight
    let track: BreakfastTrack
    let racers: [RacerState]
    let still: Bool
    @Environment(\.dismiss) private var dismiss
    @State private var start = Date.now

    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Text(clip.title).font(.title2.bold())
                Spacer()
                Button("Fermer") { dismiss() }
            }
            TimelineView(.animation(minimumInterval: 1.0 / 24, paused: still)) { timeline in
                let time = (clip.frames.first?.time ?? 0) + timeline.date.timeIntervalSince(start)
                let end = still ? clip.frames.count : clip.frames.prefix { $0.time <= time }.count
                Canvas { context, size in
                    let scale = min((size.width - 40) / max(1, track.size.x), (size.height - 40) / max(1, track.size.y))
                    func project(_ point: TMVector) -> CGPoint {
                        CGPoint(x: size.width / 2 + (point.x - track.size.x / 2) * scale,
                                y: size.height / 2 - (point.y - track.size.y / 2) * scale)
                    }
                    var route = Path()
                    route.addLines(track.route.map(project))
                    route.closeSubpath()
                    context.stroke(route, with: .color(.white.opacity(0.20)), lineWidth: 7)
                    for (i, racer) in racers.enumerated() {
                        let color = racer.isPlayer ? Palette.cyan : racer.isHuman ? Palette.mint : Color(hex: racer.driver.colorHex)
                        var path = Path()
                        var last: CGPoint?
                        for frame in clip.frames.prefix(end) {
                            guard let pose = frame.positions[i] else { last = nil; continue }
                            let point = project(pose)
                            if last == nil { path.move(to: point) } else { path.addLine(to: point) }
                            last = point
                        }
                        context.stroke(path, with: .color(color), lineWidth: racer.isHuman ? 5 : 2)
                        if let point = last {
                            let dot = CGRect(x: point.x - 7, y: point.y - 7, width: 14, height: 14)
                            context.fill(Path(ellipseIn: dot), with: .color(color))
                            if let player = racer.playerIndex {
                                let label = Text("J\(player + 1)").font(.headline).foregroundStyle(.white)
                                context.draw(label, at: CGPoint(x: point.x, y: point.y - 22))
                            }
                        }
                    }
                }
            }
            .accessibilityLabel("Trajectoires des voitures sur " + track.name)
            if !still { Button("Revoir") { start = .now } }
        }
        .padding(22)
        .foregroundStyle(Palette.paper)
        .background(Palette.ink)
        #if os(macOS)
        .frame(minWidth: 650, minHeight: 470)
        #endif
    }
}
