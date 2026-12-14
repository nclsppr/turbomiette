import SwiftUI
import TurboMietteCore

/// The result owns its short animation clock. It never delays or animates the actions.
struct ResultCelebration: View {
    let session: GameSession
    let winner: RacerState?
    private var driver: Driver? { winner?.driver }
    private var winnerName: String { L(winner?.podiumName(in: engine.racers) ?? "Toute la tablée") }
    let isChampion: Bool
    let points: Int
    let round: Int
    let compact: Bool
    let engine: RaceEngine
    let availableHeight: CGFloat
    let onNextRound: () -> Void
    let onExit: () -> Void
    private var reduceMotion: Bool { session.comfortable }
    @State private var startedAt = Date.now
    @State private var settled = false

    var body: some View {
        VStack(spacing: compact ? 8 : 14) {
            ScrollView {
                VStack(spacing: compact ? 8 : 14) {
                    Text(L(isChampion ? "LE GRAND COQUETIER D’OR !" : "UNE MIETTE D’AVANCE."))
                        .font(.system(size: compact ? 11 : 12, weight: .black, design: .rounded))
                        .tracking(1.5).foregroundStyle(Palette.yellow)
                    if compact {
                        HStack(alignment: .top, spacing: 18) {
                            VStack(spacing: 3) {
                                artwork.frame(height: 98)
                                Text(winnerName)
                                    .font(.system(size: 20, weight: .black, design: .rounded))
                                    .minimumScaleFactor(0.8)
                                Text(L(isChampion ? "3 POINTS. ZÉRO MODESTIE." : "MANCHE \(round) · +1 POINT"))
                                    .font(.system(size: 9, weight: .black, design: .rounded)).foregroundStyle(Palette.yellow)
                            }.frame(width: 170)
                            ranking
                        }
                        if availableHeight >= 350 {
                            Text("« \(L(victoryLine)) »")
                                .font(.system(size: 12, weight: .semibold, design: .rounded))
                                .multilineTextAlignment(.center)
                        }
                    } else {
                        artwork.frame(height: 226)
                        winnerCopy
                        ranking
                    }
                    AchievementRibbon(session: session)
                    RaceReplay(session: session)
                }
                .frame(maxWidth: .infinity)
                .padding(.bottom, 2)
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollIndicators(.visible)
            actions
        }
        .padding(compact ? 12 : 24)
        .frame(maxWidth: 640)
        .frame(height: min(max(240, availableHeight - (compact ? 24 : 36)), compact ? 420 : 740))
        .foregroundStyle(Palette.paper)
        .background {
            ZStack {
                LinearGradient(colors: [Palette.cobalt, Color(hex: 0x091650), Palette.cobalt],
                               startPoint: .topLeading, endPoint: .bottomTrailing)
                fireworksBackdrop
            }
            .clipShape(RoundedRectangle(cornerRadius: 28))
        }
        .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(Palette.yellow, lineWidth: 3))
        .compositingGroup()
        .shadow(color: Palette.ink.opacity(0.5), radius: 24, y: 12)
        .padding(compact ? 12 : 18)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("resultCelebration")
        .task(id: reduceMotion) {
            startedAt = .now
            settled = reduceMotion
            guard !reduceMotion else { return }
            do { try await Task.sleep(for: .seconds(CelebrationMotion.duration(champion: isChampion))) }
            catch { return }
            settled = true
        }
    }

    private var ranking: some View {
        RacePodium(results: engine.results, track: engine.track, mode: engine.mode,
                   racers: engine.racers, compact: compact)
    }

    private var winnerMedal: RaceMedal? {
        engine.results.first { $0.rank == 1 }?.medal(on: engine.track.id, mode: engine.mode)
    }

    private var artwork: some View {
        Group {
            if reduceMotion {
                CelebrationArtwork(driver: driver, isChampion: isChampion, medal: winnerMedal, elapsed: 0, reduceMotion: true)
            } else {
                TimelineView(.animation(minimumInterval: 1.0 / 30, paused: settled)) { timeline in
                    CelebrationArtwork(driver: driver, isChampion: isChampion, medal: winnerMedal,
                                       elapsed: settled ? CelebrationMotion.duration(champion: isChampion) : timeline.date.timeIntervalSince(startedAt),
                                       reduceMotion: false)
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private var fireworksBackdrop: some View {
        Group {
            if reduceMotion {
                CelebrationFireworks(elapsed: 0, champion: isChampion, reduceMotion: true)
            } else {
                TimelineView(.animation(minimumInterval: 1.0 / 30, paused: settled)) { timeline in
                    CelebrationFireworks(
                        elapsed: settled ? CelebrationMotion.duration(champion: isChampion) : timeline.date.timeIntervalSince(startedAt),
                        champion: isChampion, reduceMotion: false)
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private var winnerCopy: some View {
        VStack(alignment: compact ? .leading : .center, spacing: 6) {
            Text(winnerName)
                .font(.system(size: compact ? 25 : 34, weight: .black, design: .rounded))
                .minimumScaleFactor(0.8)
            Text(L(isChampion ? "3 POINTS. ZÉRO MODESTIE." : "MANCHE \(round) · +1 POINT"))
                .font(.system(size: compact ? 11 : 12, weight: .black, design: .rounded))
                .foregroundStyle(Palette.yellow)
            HStack(spacing: 5) {
                ForEach(0..<3) { index in
                    Image(systemName: index < points ? "star.fill" : "star")
                        .font(.system(size: compact ? 12 : 15, weight: .bold))
                        .foregroundStyle(index < points ? Palette.yellow : Palette.paper.opacity(0.4))
                }
            }.accessibilityElement(children: .ignore).accessibilityLabel(L("\(points) points sur 3"))
            Text("« \(L(victoryLine)) »")
                .font(.system(size: compact ? 13 : 15, weight: .semibold, design: .rounded))
                .multilineTextAlignment(compact ? .leading : .center)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var victoryLine: String {
        guard let driver else { return "La confiture demande une revanche." }
        switch driver.id {
        case "rita": return "J’ai mis le feu. Au classement seulement."
        case "bob": return "Réveillez-moi pour la remise du pyjama."
        case "papi": return "J’avais gagné avant que vous naissiez."
        case "gigi": return "Le trophée ? Je peux le démonter ?"
        case "prune": return "C’est exactement là que je voulais tomber."
        case "baron": return "Enfin un coquetier à ma hauteur."
        case "lola": return "Plus fort ! Le grille-pain n’a rien entendu !"
        case "malia": return "Pampy, lâche la coupe. Ce n’est pas ta gamelle."
        default: return driver.quote
        }
    }

    private var actions: some View {
        VStack(spacing: 12) {
            if isChampion {
                Button(L("ON REMET LE COUVERT"), action: onExit)
                    .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("playAgainButton")
            } else {
                Button(L("MANCHE SUIVANTE"), action: onNextRound)
                    .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("nextRoundButton")
                Button(L("Retour au garage"), action: onExit).font(.caption)
                    .foregroundStyle(Palette.paper)
            }
        }
    }
}

enum RaceTimeText {
    static func format(_ seconds: Double?) -> String {
        guard let seconds, seconds.isFinite, seconds >= 0 else { return "—" }
        let hundredths = Int((seconds * 100).rounded(.down))
        return String(format: "%02d:%02d,%02d", hundredths / 6000, (hundredths / 100) % 60, hundredths % 100)
    }
}

/// Pure time sampling makes native frame export possible without a running race or simulator.
enum CelebrationMotion {
    static func duration(champion: Bool) -> Double { champion ? 4.4 : 3.2 }
    static func bounce(_ time: Double, delay: Double = 0) -> Double {
        let t = max(0, time - delay)
        return 1 - exp(-7.5 * t) * cos(12 * t)
    }
}

struct CelebrationArtwork: View {
    let driver: Driver?
    let isChampion: Bool
    let medal: RaceMedal?
    let elapsed: Double
    let reduceMotion: Bool

    var body: some View {
        GeometryReader { geometry in
            // Leave room for the tilted banner and cup handles inside the clipping bounds.
            let side = min(geometry.size.width * 0.88, geometry.size.height * 1.02)
            let time = max(0, elapsed)
            let entrance = reduceMotion ? 1 : CelebrationMotion.bounce(time)
            let prize = reduceMotion ? 1 : CelebrationMotion.bounce(time, delay: 0.18)
            ZStack {
                rosette(side: side, time: time)
                    .scaleEffect(0.92 + entrance * 0.08)
                if !reduceMotion { CerealConfetti(elapsed: time, champion: isChampion) }
                podium(side: side)
                    .offset(y: side * 0.29 + (1 - entrance) * 12)
                if let driver {
                    DriverAvatar(index: driver.portraitIndex)
                        .frame(width: side * 0.60, height: side * 0.60)
                        .clipShape(Circle())
                        .overlay(Circle().strokeBorder(Palette.paper, lineWidth: side * 0.018))
                        .compositingGroup()
                        .shadow(color: Palette.ink.opacity(0.5), radius: 0, y: 5)
                        .scaleEffect(0.72 + entrance * 0.28)
                        .rotationEffect(.degrees(reduceMotion ? 0 : -8 * exp(-4 * time) * sin(time * 10)))
                        .offset(x: -side * 0.07, y: -side * 0.07 + (1 - entrance) * 24)
                }
                Group {
                    if isChampion {
                        BreakfastTrophy()
                    } else if let medal {
                        Image(medal.imageName).resizable().scaledToFit()
                    }
                }
                    .frame(width: side * 0.37, height: side * 0.45)
                    .shadow(color: Color(hex: 0x271859).opacity(0.48), radius: 2, y: 4)
                    .overlay(alignment: .topTrailing) {
                        if isChampion || medal != nil {
                            gleam(side: side, time: time).offset(x: -side * 0.05, y: side * 0.04)
                        }
                    }
                    .rotationEffect(.degrees(reduceMotion ? -8 : -8 + 24 * (1 - prize)))
                    .scaleEffect(0.65 + prize * 0.35)
                    .offset(x: side * 0.32, y: side * 0.12 + (1 - prize) * 28)
                if isChampion {
                    Text(L("LA STAR DU PETIT-DÉJ’"))
                        .font(.system(size: side * 0.037, weight: .black, design: .rounded))
                        .tracking(1).padding(.horizontal, 10).padding(.vertical, 5)
                        .foregroundStyle(Palette.ink).background(Palette.yellow, in: Capsule())
                        .rotationEffect(.degrees(-5)).offset(y: -side * 0.41)
                }
            }
            .frame(width: geometry.size.width, height: geometry.size.height)
        }
        .clipped()
    }

    /// The foil catches a single sweep of light after the cup has landed.
    /// Both effects sample the finite podium clock, including static exports.
    private func rosette(side: CGFloat, time: Double) -> some View {
        let sweep = reduceMotion ? 1 : min(1, max(0, time - 0.58))
        let accents = isChampion
            ? [Color(hex: 0xF59341), Palette.yellow, Color.white, Color(hex: 0xFDB53D), Color(hex: 0xF59341)]
            : [Palette.electric, Palette.cyan, Color.white, Palette.cyan, Palette.electric]
        let foil = AngularGradient(colors: accents, center: .center, angle: .degrees(-128 + 65 * sweep))
        return Circle()
            .fill(RadialGradient(colors: [Color(hex: 0x7289FF), Palette.electric, Color(hex: 0x241668)],
                                 center: .topLeading, startRadius: 0, endRadius: side * 0.75))
            .overlay(Circle().strokeBorder(foil, lineWidth: side * 0.026))
            .overlay(Circle().strokeBorder(Palette.paper.opacity(0.6),
                        style: StrokeStyle(lineWidth: side * 0.014, dash: [side * 0.009, side * 0.036]))
                        .padding(side * 0.046))
            .frame(width: side * 0.81, height: side * 0.81)
            .shadow(color: Color(hex: 0x161340), radius: 0, y: side * 0.033)
    }

    private func gleam(side: CGFloat, time: Double) -> some View {
        let pulse = reduceMotion ? 0 : sin(.pi * min(1, max(0, (time - 0.78) / 0.66)))
        return Image(systemName: "sparkle")
            .font(.system(size: side * 0.083, weight: .semibold))
            .foregroundStyle(Palette.paper)
            .shadow(color: Palette.yellow, radius: 3)
            .scaleEffect(0.72 + pulse)
            .rotationEffect(.degrees(pulse * 28))
    }

    private func podium(side: CGFloat) -> some View {
        ZStack {
            RoundedRectangle(cornerRadius: side * 0.045).fill(Color(hex: 0xAC591B))
                .offset(y: side * 0.035)
            RoundedRectangle(cornerRadius: side * 0.045)
                .fill(LinearGradient(colors: [Color(hex: 0xFFC962), Color(hex: 0xE69736)], startPoint: .top, endPoint: .bottom))
                .overlay(RoundedRectangle(cornerRadius: side * 0.035).strokeBorder(Color(hex: 0xFFE7A5), lineWidth: 3).padding(5))
            Text(L(isChampion ? "1" : "+1"))
                .font(.system(size: side * 0.15, weight: .black, design: .rounded).italic())
                .foregroundStyle(Palette.ink)
        }.frame(width: side * 0.67, height: side * 0.21)
    }
}

/// The show lives behind the result content. Its deterministic time sampling
/// also makes a still export possible; reduced motion draws only a star field.
private struct CelebrationFireworks: View {
    let elapsed: Double
    let champion: Bool
    let reduceMotion: Bool
    private let colors = [Palette.yellow, Palette.cyan, Palette.pink, Palette.mint, Color(hex: 0xFFAB62), Color(hex: 0xC6ABFF)]

    var body: some View {
        Canvas { context, size in
            // Small, permanent glints keep the final frame celebratory without
            // a repeating timer, strobe, or white overlay over the ranking.
            for index in 0..<22 {
                let side = index.isMultiple(of: 2) ? 0.035 : 0.965
                let point = CGPoint(x: size.width * (side + sin(Double(index) * 2.3) * 0.026),
                                    y: size.height * (0.06 + Double(index) / 25))
                glint(in: context, at: point, radius: index.isMultiple(of: 5) ? 4.5 : 2.1,
                      color: colors[index % colors.count], opacity: 0.30)
            }
            guard !reduceMotion else { return }
            let centers: [(Double, Double)] = champion
                ? [(0.14, 0.20), (0.86, 0.16), (0.50, 0.075), (0.07, 0.51), (0.93, 0.48)]
                : [(0.13, 0.22), (0.87, 0.17), (0.50, 0.075)]
            let radius = min(size.width * 0.22, size.height * 0.24)
            for (burst, center) in centers.enumerated() {
                let time = elapsed - Double(burst) * (champion ? 0.30 : 0.35)
                guard time >= 0 else { continue }
                let origin = CGPoint(x: size.width * center.0, y: size.height * center.1)
                let liftDuration = 0.56
                if time < liftDuration {
                    let progress = time / liftDuration
                    let start = CGPoint(x: size.width * (center.0 < 0.5 ? 0.04 : 0.96), y: size.height * 0.84)
                    let point = CGPoint(x: start.x + (origin.x - start.x) * progress,
                                        y: start.y + (origin.y - start.y) * progress)
                    let tailProgress = max(0, progress - 0.12)
                    var tail = Path()
                    tail.move(to: CGPoint(x: start.x + (origin.x - start.x) * tailProgress,
                                          y: start.y + (origin.y - start.y) * tailProgress))
                    tail.addLine(to: point)
                    var rocket = context; rocket.opacity = 0.65
                    rocket.stroke(tail, with: .color(colors[burst % colors.count]),
                                  style: StrokeStyle(lineWidth: 2.4, lineCap: .round))
                    glint(in: context, at: point, radius: 3.2, color: Palette.paper, opacity: 0.8)
                    continue
                }
                let age = time - liftDuration
                let lifetime = champion ? 2.25 : 1.95
                guard age < lifetime else { continue }
                let opacity = min(0.65, max(0, (lifetime - age) * 0.8))
                let count = champion ? 46 : 34
                for index in 0..<count {
                    let angle = Double(index) * 2.399963 + Double(burst) * 0.83
                    let speed = radius * (0.64 + Double(index % 7) * 0.065)
                    let tint = colors[(index / 3 + burst) % colors.count]
                    let point = position(origin: origin, angle: angle, speed: speed, age: age)
                    let tail = position(origin: origin, angle: angle, speed: speed, age: max(0, age - 0.13))
                    let middle = position(origin: origin, angle: angle, speed: speed, age: max(0, age - 0.06))
                    var path = Path(); path.move(to: tail)
                    path.addQuadCurve(to: point, control: middle)
                    var star = context
                    // The middle of the panel keeps a dark, quiet field for names.
                    let behindCopy = point.x > size.width * 0.24 && point.x < size.width * 0.76 && point.y > size.height * 0.28
                    star.opacity = opacity * (behindCopy ? 0.22 : 1)
                    star.stroke(path, with: .color(tint.opacity(0.14)),
                                style: StrokeStyle(lineWidth: 7, lineCap: .round))
                    star.stroke(path, with: .color(tint),
                                style: StrokeStyle(lineWidth: index.isMultiple(of: 5) ? 2.4 : 1.4, lineCap: .round))
                    let dot = CGRect(x: point.x - 1.5, y: point.y - 1.5, width: 3, height: 3)
                    star.fill(Path(ellipseIn: dot), with: .color(index.isMultiple(of: 5) ? Palette.paper : tint))
                    if index.isMultiple(of: 11) {
                        glint(in: star, at: point, radius: 4, color: tint, opacity: 0.75)
                    }
                }
            }
        }
    }

    private func position(origin: CGPoint, angle: Double, speed: Double, age: Double) -> CGPoint {
        let travel = (1 - exp(-age * 1.45)) / 1.45
        return CGPoint(x: origin.x + cos(angle) * speed * travel,
                       y: origin.y + sin(angle) * speed * travel + speed * 0.15 * age * age)
    }

    private func glint(in context: GraphicsContext, at point: CGPoint, radius: Double, color: Color, opacity: Double) {
        var star = context; star.opacity *= opacity
        var path = Path()
        path.move(to: CGPoint(x: point.x - radius, y: point.y))
        path.addLine(to: CGPoint(x: point.x + radius, y: point.y))
        path.move(to: CGPoint(x: point.x, y: point.y - radius))
        path.addLine(to: CGPoint(x: point.x, y: point.y + radius))
        star.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 1.3, lineCap: .round))
    }
}

/// A gold egg cup, with a sunny-side-up prize: drawn natively, not an emoji or bitmap.
private struct BreakfastTrophy: View {
    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 100, y: size.height / 120)
            var handles = Path()
            handles.addEllipse(in: CGRect(x: 5, y: 34, width: 30, height: 35))
            handles.addEllipse(in: CGRect(x: 65, y: 34, width: 30, height: 35))
            context.stroke(handles, with: .color(Color(hex: 0xD48B12)), lineWidth: 9)
            context.stroke(handles, with: .color(Palette.yellow), lineWidth: 4)
            context.fill(Path(ellipseIn: CGRect(x: 27, y: 3, width: 47, height: 60)), with: .color(Palette.paper))
            context.fill(Path(ellipseIn: CGRect(x: 38, y: 21, width: 26, height: 27)), with: .color(Color(hex: 0xFFAE14)))
            var cup = Path()
            cup.move(to: CGPoint(x: 20, y: 43)); cup.addLine(to: CGPoint(x: 80, y: 43))
            cup.addCurve(to: CGPoint(x: 56, y: 84), control1: CGPoint(x: 81, y: 67), control2: CGPoint(x: 67, y: 81))
            cup.addLine(to: CGPoint(x: 57, y: 102)); cup.addLine(to: CGPoint(x: 77, y: 106))
            cup.addLine(to: CGPoint(x: 78, y: 115)); cup.addLine(to: CGPoint(x: 22, y: 115))
            cup.addLine(to: CGPoint(x: 23, y: 106)); cup.addLine(to: CGPoint(x: 43, y: 102))
            cup.addLine(to: CGPoint(x: 44, y: 84))
            cup.addCurve(to: CGPoint(x: 20, y: 43), control1: CGPoint(x: 30, y: 81), control2: CGPoint(x: 19, y: 65))
            cup.closeSubpath()
            context.fill(cup, with: .linearGradient(Gradient(colors: [Color(hex: 0xFFF59B), Palette.yellow, Color(hex: 0xE99416)]), startPoint: CGPoint(x: 20, y: 45), endPoint: CGPoint(x: 80, y: 100)))
            context.stroke(cup, with: .color(Color(hex: 0xC57913)), style: StrokeStyle(lineWidth: 2.5, lineJoin: .round))
            context.fill(Path(roundedRect: CGRect(x: 29, y: 49, width: 6, height: 18), cornerRadius: 3), with: .color(.white.opacity(0.65)))
            context.draw(Text("★").font(.system(size: 20, weight: .black)).foregroundStyle(Color(hex: 0xAE6810)), at: CGPoint(x: 52, y: 63))
        }
    }
}

private struct CerealConfetti: View {
    let elapsed: Double
    let champion: Bool
    private let colors = [Palette.yellow, Palette.cyan, Palette.mint, Palette.pink, Palette.paper]

    var body: some View {
        Canvas { context, size in
            for index in 0..<(champion ? 72 : 40) {
                let seed = Double((index * 73 + 19) % 101) / 100
                let wave = champion ? Double(index / 24) * 0.48 : Double(index / 20) * 0.22
                let t = elapsed - wave - seed * 0.16
                guard t >= 0 && t < 2.5 else { continue }
                let sign = index.isMultiple(of: 2) ? -1.0 : 1.0
                let vx = sign * (0.12 + seed * 0.37)
                let x = size.width * (0.5 + vx * t)
                let y = size.height * (0.73 - (0.8 + seed * 0.75) * t + 0.73 * t * t)
                guard y < size.height + 12 else { continue }
                var particle = context
                particle.opacity = min(1, max(0, (2.5 - t) * 2))
                particle.translateBy(x: x, y: y)
                particle.rotate(by: .degrees(Double(index * 37) + t * sign * 220))
                let width = 4 + seed * 5
                if index.isMultiple(of: 3) {
                    particle.stroke(Path(ellipseIn: CGRect(x: -width / 2, y: -width / 2, width: width, height: width)), with: .color(Color(hex: 0xFFD17B)), lineWidth: 2.4)
                } else {
                    let rect = CGRect(x: -width / 2, y: -3, width: width, height: index.isMultiple(of: 4) ? 9 : 4)
                    particle.fill(Path(roundedRect: rect, cornerRadius: 1), with: .color(colors[index % colors.count]))
                }
            }
        }
    }
}
