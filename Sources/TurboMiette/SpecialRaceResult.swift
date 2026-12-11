import SwiftUI
import TurboMietteCore

struct SpecialRaceResult: View {
    @ObservedObject var session: GameSession
    let onExit: () -> Void
    private var engine: RaceEngine { session.engine }

    var body: some View {
        VStack(spacing: 12) {
            ScrollView {
                VStack(spacing: 10) {
                    if engine.mode == .timeTrial {
                        Text(engine.improvedRecord ? "Record personnel !" : "Contre-la-montre")
                            .font(.system(.title, design: .rounded).bold())
                        Text(RaceTimeText.format(engine.player?.finishTime))
                            .font(.system(.largeTitle, design: .rounded).bold().monospacedDigit())
                            .foregroundStyle(Palette.yellow)
                        if let best = engine.referenceTime {
                            Text("Record précédent · " + RaceTimeText.format(best))
                        }
                        if session.saveFailed {
                            Text("Ce chrono reste disponible pendant la partie. L’enregistrement sur l’appareil a échoué.")
                                .font(.caption)
                        }
                    } else {
                        Text(engine.phase == .finished ? "Coupe de la maison" : "Coupe de la maison · \(engine.roundNumber)/3")
                            .font(.system(.title2, design: .rounded).bold())
                        if engine.phase == .finished, let champion = engine.standings.first {
                            Text(champion.driver.name + " remporte la coupe !").foregroundStyle(Palette.yellow)
                        }
                        HStack {
                            Text("Classement général")
                            Spacer()
                            Text("Dernière manche")
                            Text("Cumul").frame(minWidth: 49, alignment: .trailing)
                        }.font(.caption2.bold()).foregroundStyle(Palette.cyan)
                        ForEach(Array(engine.standings.enumerated()), id: \.element.id) { index, racer in
                            let result = engine.results.first { $0.racerID == racer.id }
                            HStack {
                                Text("\(index + 1)").bold()
                                DriverAvatar(index: racer.driver.portraitIndex)
                                    .frame(width: 26, height: 26).clipShape(Circle())
                                Text(racer.driver.name).bold()
                                Spacer()
                                Text(result?.finishTime.map { RaceTimeText.format($0) } ?? "DNF")
                                    .font(.caption.monospacedDigit())
                                Text("\(engine.scores[racer.id, default: 0]) pts")
                                    .bold().foregroundStyle(Palette.yellow).frame(minWidth: 49, alignment: .trailing)
                            }
                            .accessibilityElement(children: .combine)
                            .padding(6).background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                        }
                    }
                }
            }.scrollBounceBehavior(.basedOnSize)
            if engine.mode == .timeTrial || engine.phase == .roundOver {
                Button(engine.mode == .timeTrial ? "REJOUER LE CHRONO" : "CIRCUIT SUIVANT", action: session.nextRound)
                    .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("nextRoundButton")
            }
            Button("Retour au garage", action: onExit).frame(minHeight: 40)
        }
        .padding(16).frame(maxWidth: 500, maxHeight: 390).foregroundStyle(Palette.paper)
        .background(Palette.cobalt, in: RoundedRectangle(cornerRadius: 24))
        .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(Palette.yellow, lineWidth: 2))
        .padding(12)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("specialRaceResult")
    }
}
