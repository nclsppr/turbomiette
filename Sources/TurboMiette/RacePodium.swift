import SwiftUI
import TurboMietteCore

extension RaceMedal {
    var imageName: String {
        switch self {
        case .breakfastGold: "MedalBreakfastGold"
        case .bedroomGold: "MedalBedroomGold"
        case .garageGold: "MedalGarageGold"
        case .squareGold: "MedalSquareGold"
        case .forestGold: "MedalForestGold"
        case .christmasGold: "MedalChristmasGold"
        case .silver: "MedalSilver"
        case .bronze: "MedalBronze"
        }
    }
}

extension RacerState {
    /// A character portrait alone cannot distinguish two copies of the same pilot.
    func podiumName(in racers: [RacerState]) -> String {
        guard let playerIndex, racers.contains(where: { $0.playerIndex == 1 }) else { return driver.name }
        return "Joueur \(playerIndex + 1) · " + driver.name
    }
}

/// The order here is the finish-line order. Cup points are shown separately.
struct RacePodium: View {
    let results: [RaceResult]
    let track: BreakfastTrack
    let mode: RaceMode
    let racers: [RacerState]
    let compact: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: compact ? 3 : 6) {
            Text(L(track.name))
                .font(.system(compact ? .subheadline : .headline, design: .rounded).bold())
                .foregroundStyle(Palette.cyan)
                .accessibilityAddTraits(.isHeader)
            let duel = racers.contains { $0.playerIndex == 1 }
            if let gap = DuelGap(results: results, racers: racers) {
                HStack(spacing: compact ? 5 : 9) {
                    Text(L("Duel").uppercased()).foregroundStyle(Palette.ink)
                        .padding(.horizontal, 5).padding(.vertical, 2)
                        .background(Palette.yellow, in: RoundedRectangle(cornerRadius: 5))
                    Text(gap.order).foregroundStyle(Palette.paper)
                    Spacer(minLength: 0)
                    Text(gap.amount).monospacedDigit().foregroundStyle(Palette.yellow)
                }
                .font(.system(compact ? .caption : .subheadline, design: .rounded).bold())
                .minimumScaleFactor(0.85)
                .padding(compact ? 5 : 8)
                .background(Palette.ink, in: RoundedRectangle(cornerRadius: 10))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(gap.spoken)
                .accessibilityIdentifier("duelGap")
            }
            ForEach(results) { result in
                let medal = result.medal(on: track.id, mode: mode)
                let player = duel ? racers.first { $0.id == result.racerID }?.playerIndex : nil
                let name = result.driver.name + (player.map { " · J\($0 + 1)" } ?? "")
                let place = result.rank.map { "position \($0)" } ?? "non classé"
                let time = RaceTimeText.format(result.finishTime)
                let finish = RaceFinish(isDNF: result.isDNF, time: result.finishTime)
                let gold = result.rank == 1 && medal != nil
                HStack(spacing: compact ? 5 : 8) {
                    Text(L(result.rank.map(String.init) ?? "—"))
                        .font(.system(.caption, design: .rounded).bold().monospacedDigit())
                        .frame(minWidth: 12)
                    ZStack {
                        Color.clear
                        if let medal {
                            Image(medal.imageName).resizable().scaledToFit()
                        }
                    }
                    .frame(width: gold ? (compact ? 36 : 54) : (compact ? 24 : 34),
                           height: gold ? (compact ? 36 : 54) : (compact ? 24 : 34))
                    .frame(width: compact ? 36 : 54)
                    DriverAvatar(index: result.driver.portraitIndex)
                        .frame(width: compact ? 24 : 36, height: compact ? 24 : 36)
                        .clipShape(Circle()).overlay(Circle().strokeBorder(Color(hex: result.driver.colorHex), lineWidth: 2))
                        .accessibilityHidden(true)
                    Text(L(name)).lineLimit(1).minimumScaleFactor(0.7)
                        .font(.system(compact ? .caption : .body, design: .rounded).bold())
                    Spacer(minLength: 3)
                    Text(verbatim: result.isDNF ? finish.title : time)
                        .font(.system(compact ? .caption : .subheadline, design: .rounded).monospacedDigit())
                }
                .foregroundStyle(gold ? Palette.yellow : Palette.paper)
                .padding(.horizontal, compact ? 6 : 10).padding(.vertical, compact ? 2 : 4)
                .background(gold ? Palette.electric : Palette.ink.opacity(0.7), in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(gold ? Palette.yellow : Palette.paper.opacity(0.14)))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(L([result.driver.name, player.map { "joueur \($0 + 1)" }, place, medal?.name,
                                      finish.spoken, result.isDNF ? "—" : nil]
                    .compactMap { $0 }.joined(separator: ", ")))
                .accessibilityIdentifier("result-row-\(result.racerID)")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("raceResults")
    }
}
