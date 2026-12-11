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

    var body: some View {
        VStack(spacing: 22) {
            if engine.mode == .timeTrial {
                Text(engine.improvedRecord && !session.guest ? "Record personnel !" : "Contre-la-montre")
                    .font(.title.bold()).foregroundStyle(Palette.yellow)
                Text(RaceTimeText.format(engine.player?.finishTime)).font(.largeTitle.monospacedDigit())
                TrialBreakdown(session: session)
                if !session.guest {
                    Text(session.saveFailed ? "Sauvegarde impossible sur cette Apple TV."
                         : "Le fantôme local peut être effacé si l’Apple TV manque de place.")
                        .font(.caption)
                }
            } else {
                if let winner = engine.racers.first(where: { $0.id == ((next || !engine.mode.awardsCup) ? engine.roundWinnerID : engine.winnerID) }) {
                    Label(winner.driver.name + (next || !engine.mode.awardsCup ? " gagne la manche !" : " remporte la coupe !"),
                          systemImage: "trophy.fill")
                        .font(.title.bold()).foregroundStyle(Palette.yellow)
                }
                HStack(alignment: .top, spacing: 48) {
                    RacePodium(results: engine.results, track: engine.track, mode: engine.mode,
                               racers: engine.racers, compact: false)
                    if engine.grandPrixStatus != nil {
                        GrandPrixPodium(session: session)
                    } else if engine.mode.awardsCup { standings }
                }
            }
            if let warning = LocalCareer.shared.warning { Text(warning).font(.caption) }
            RaceReplay(session: session)
            HStack(spacing: 42) {
                if let advance = session.career.advance {
                    Button("Chapitre suivant", action: advance)
                        .buttonStyle(ArcadeButtonStyle()).focused($primaryFocused)
                        .accessibilityIdentifier("nextChapterButton")
                    Button("Rejouer", action: session.nextRound).accessibilityIdentifier("playAgainButton")
                } else {
                    Button(next ? "Manche suivante" : "Rejouer") {
                        if next || !engine.mode.awardsCup { session.nextRound() }
                        else { restart() }
                    }
                    .buttonStyle(ArcadeButtonStyle()).focused($primaryFocused)
                    .accessibilityIdentifier(next ? "nextRoundButton" : "playAgainButton")
                }
                Button("Retour au garage", action: leave)
            }
        }
        .padding(48).frame(maxWidth: 1580)
        .foregroundStyle(Palette.paper)
        .background(Palette.cobalt, in: RoundedRectangle(cornerRadius: 40))
        .overlay(RoundedRectangle(cornerRadius: 40).strokeBorder(Palette.yellow, lineWidth: 4))
        .onAppear { primaryFocused = true }
    }

    private var standings: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(engine.mode.isCircuitCup ? engine.mode.cupTitle : "Championnat")
                .font(.headline).foregroundStyle(Palette.cyan)
            ForEach(engine.standings) { racer in
                HStack {
                    Text(racer.driver.name)
                    if let index = racer.playerIndex { Text("J\(index + 1)").foregroundStyle(Palette.mint) }
                    Spacer()
                    Text("\(engine.scores[racer.id, default: 0]) pts").bold().monospacedDigit()
                }
            }
        }
        .frame(maxWidth: .infinity)
    }
}
#endif
