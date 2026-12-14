import SwiftUI
import TurboMietteCore

struct SpecialRaceResult: View {
    @ObservedObject var session: GameSession
    let compact: Bool
    let restart: () -> Void
    let onExit: () -> Void
    private var engine: RaceEngine { session.engine }

    var body: some View {
        VStack(spacing: 12) {
            ScrollView {
                VStack(spacing: 10) {
                    AchievementRibbon(session: session)
                    if let lesson = session.lesson {
                        Text(L(lesson.complete ? "Leçon terminée !" : "À toi de rejouer !"))
                            .font(.title.bold()).foregroundStyle(Palette.yellow)
                        LessonPrompt(lesson: lesson, preferences: session.preferences)
                    } else if engine.grandPrixStatus != nil {
                        GrandPrixPodium(session: session)
                        podium
                    } else if engine.mode == .timeTrial {
                        Text(session.challenge == nil ? L(engine.improvedRecord && !session.guest ? "Record personnel !" : "Contre-la-montre") : L("Défi hors classement"))
                            .font(.system(.title, design: .rounded).bold())
                        Text(L(RaceTimeText.format(engine.player?.finishTime)))
                            .font(.system(.largeTitle, design: .rounded).bold().monospacedDigit())
                            .foregroundStyle(Palette.yellow)
                        if let best = engine.referenceTime {
                            Text(L(session.challenge == nil ? "Record précédent" : "Fantôme partagé") + " · " + RaceTimeText.format(best))
                        }
                        TrialBreakdown(session: session)
                        if session.saveFailed {
                            Text(L("Ce chrono reste disponible pendant la partie. L’enregistrement sur l’appareil a échoué."))
                                .font(.caption)
                        }
                    } else if session.awardsCup {
                        Text(L(session.trophyName) + (engine.phase == .finished ? "" : " · \(engine.roundNumber)/3"))
                            .font(.system(.title2, design: .rounded).bold())
                        if engine.phase == .finished, let champion = engine.standings.first {
                            Label(L(champion.podiumName(in: engine.racers) + " remporte la coupe !"), systemImage: "trophy.fill")
                                .foregroundStyle(Palette.yellow)
                        }
                        ViewThatFits(in: .horizontal) {
                            HStack(alignment: .top, spacing: 16) {
                                podium
                                cupStandings
                            }.frame(minWidth: 570)
                            VStack(spacing: 16) { podium; cupStandings }
                        }
                    } else {
                        Text(L(engine.seasonStatus == nil ? "Tours libres" : "Épreuve spéciale")).font(.system(.title2, design: .rounded).bold())
                        podium
                    }
                    if let warning = LocalCareer.shared.warning { Text(L(warning)).font(.caption) }
                    RaceReplay(session: session)
                }
            }.scrollBounceBehavior(.basedOnSize)
            HStack(spacing: 18) {
                if let advance = session.career.advance {
                    Button(L("Chapitre suivant"), action: advance)
                        .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("nextChapterButton")
                    Button(L("Rejouer"), action: session.nextRound).accessibilityIdentifier("nextRoundButton")
                } else if session.practice || (session.awardsCup && engine.phase == .finished) {
                    Button(L("Rejouer"), action: restart)
                        .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("playAgainButton")
                } else if session.seasonCup {
                    Button(L("Spéciale suivante"), action: session.nextRound)
                        .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("nextRoundButton")
                } else if let nextAction {
                    Button(L(nextAction), action: session.nextRound)
                        .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("nextRoundButton")
                }
            }
            Button(L("Retour au garage"), action: onExit).frame(minHeight: 40)
        }
        .padding(16).frame(maxWidth: session.awardsCup ? 710 : 500, maxHeight: engine.mode == .timeTrial ? 390 : 560).foregroundStyle(Palette.paper)
        .collectorPanel(accent: Palette.yellow)
        .padding(12)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("specialRaceResult")
    }

    private var nextAction: String? {
        switch engine.mode {
        case .timeTrial: "REJOUER LE CHRONO"
        case .freeLaps: "REJOUER"
        case .houseCup where engine.phase == .roundOver, .promenadeCup where engine.phase == .roundOver: "CIRCUIT SUIVANT"
        default: nil
        }
    }

    private var podium: some View {
        RacePodium(results: engine.results, track: engine.track, mode: engine.mode,
                   racers: engine.racers, compact: compact)
    }

    private var cupStandings: some View {
        VStack(alignment: .leading, spacing: compact ? 3 : 6) {
            Text(L("Classement général"))
                .font(.system(compact ? .subheadline : .headline, design: .rounded).bold())
                .foregroundStyle(Palette.cyan)
                .accessibilityAddTraits(.isHeader)
            let duel = engine.racers.contains { $0.playerIndex == 1 }
            ForEach(Array(engine.standings.enumerated()), id: \.element.id) { index, racer in
                let playerTag = duel ? racer.playerIndex.map { " · J\($0 + 1)" } : nil
                HStack(spacing: 6) {
                    Text("\(index + 1)").bold()
                    Text(L(racer.driver.name + (playerTag ?? "")))
                        .accessibilityLabel(L(racer.podiumName(in: engine.racers)))
                    Spacer(minLength: 3)
                    if session.seasonCup {
                        Text(L(engine.seasonResults.map { String($0.points[racer.id, default: 0]) }.joined(separator: " + ")))
                            .font(.caption.monospacedDigit())
                    }
                    Text(L("\(engine.scores[racer.id, default: 0]) pts"))
                        .bold().monospacedDigit().foregroundStyle(Palette.yellow)
                }
                .font(compact ? .caption : .subheadline)
                .padding(6).background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

}
