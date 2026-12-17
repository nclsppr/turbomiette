#if os(tvOS)
import SwiftUI
import TurboMietteCore

/// Keep the action row visible even when the score breakdown changes asynchronously.
struct TVRaceResults: View {
    @ObservedObject var session: GameSession
    let restart: () -> Void
    let leave: () -> Void
    @FocusState private var primaryFocused: Bool
    private var engine: RaceEngine { session.engine }
    private var next: Bool { engine.phase == .roundOver }
    private var action: String {
        if engine.mode == .sprint { return next ? "Changer de côté" : "Revanche" }
        return next ? "Manche suivante" : "Rejouer"
    }

    private var resultReading: String {
        if engine.mode == .sprint { return SprintPodium.title(engine) }
        return DuelGap(results: engine.results, racers: engine.racers)?.spoken ?? ""
    }

    var body: some View {
        VStack(spacing: 22) {
            ScrollView {
                recap.padding(.horizontal, 20).padding(.vertical, 16)
            }.scrollBounceBehavior(.basedOnSize)
            HStack(spacing: 42) {
                if let advance = session.career.advance {
                    Button(L("Chapitre suivant"), action: advance)
                        .buttonStyle(ArcadeButtonStyle()).focused($primaryFocused)
                        .accessibilityIdentifier("nextChapterButton")
                    Button(L("Rejouer"), action: session.nextRound).accessibilityIdentifier("playAgainButton")
                } else {
                    Button(L(action)) {
                        if next || (!session.awardsCup && !session.practice) { session.nextRound() }
                        else { restart() }
                    }
                    .buttonStyle(ArcadeButtonStyle()).focused($primaryFocused)
                    // The action owns focus when the recap opens on TV.
                    .accessibilityValue(resultReading)
                    .accessibilityIdentifier(next ? "nextRoundButton" : "playAgainButton")
                }
                Button(L("Retour au garage"), action: leave)
            }
        }
        .padding(36).frame(maxWidth: 1580, maxHeight: 860)
        .foregroundStyle(Palette.paper)
        .collectorPanel(accent: Palette.yellow)
        .onAppear { primaryFocused = true }
    }

    private var recap: some View {
        VStack(spacing: 18) {
            AchievementRibbon(session: session)
            if let lesson = session.lesson {
                LessonPrompt(lesson: lesson, preferences: session.preferences)
            } else if engine.mode == .sprint {
                SprintPodium(engine: engine).focusable()
            } else if engine.mode == .timeTrial {
                Text(L(engine.improvedRecord && !session.guest ? "Record personnel !" : "Contre-la-montre"))
                    .font(.title.bold()).foregroundStyle(Palette.yellow)
                Text(L(RaceTimeText.format(engine.player?.finishTime))).font(.largeTitle.monospacedDigit())
                TrialBreakdown(session: session)
                if !session.guest {
                    Text(L(session.saveFailed ? "Sauvegarde impossible sur cette Apple TV."
                         : "Le fantôme local peut être effacé si l’Apple TV manque de place."))
                        .font(.caption)
                }
            } else {
                if let winner = engine.racers.first(where: { $0.id == ((next || !session.awardsCup) ? engine.roundWinnerID : engine.winnerID) }) {
                    Label(L(winner.podiumName(in: engine.racers) + (next || !session.awardsCup ? " gagne la manche !" : " remporte la coupe !")),
                          systemImage: "trophy.fill")
                        .font(.title.bold()).foregroundStyle(Palette.yellow)
                }
                HStack(alignment: .top, spacing: 48) {
                    RacePodium(results: engine.results, track: engine.track, mode: engine.mode,
                               racers: engine.racers, compact: false)
                    if engine.grandPrixStatus != nil {
                        GrandPrixPodium(session: session)
                    } else if session.awardsCup { standings }
                }.focusable()
            }
            if let warning = LocalCareer.shared.warning { Text(L(warning)).font(.caption) }
            RaceReplay(session: session)
        }
    }

    private var standings: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(L(session.trophyName))
                .font(.headline).foregroundStyle(Palette.cyan)
            ForEach(engine.standings) { racer in
                HStack {
                    Text(L(racer.driver.name))
                    if let index = racer.playerIndex {
                        Text(L("J\(index + 1)")).foregroundStyle(Palette.mint)
                            .accessibilityLabel(L("Joueur \(index + 1)"))
                    }
                    Spacer()
                    if session.seasonCup {
                        Text(L(engine.seasonResults.map { String($0.points[racer.id, default: 0]) }.joined(separator: " + ")))
                            .font(.caption.monospacedDigit())
                    }
                    Text(L("\(engine.scores[racer.id, default: 0]) pts")).bold().monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity)
    }
}
#endif
