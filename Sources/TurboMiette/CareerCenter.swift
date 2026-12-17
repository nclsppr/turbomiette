import SwiftUI
import TurboMietteCore

enum CareerPage: String, Identifiable {
    case chapters = "Grand Prix des Miettes", profiles = "Profils et palmarès"
    case collection = "Saison et collection"
    var id: String { rawValue }
}

enum CareerStart {
    case chapter(String)
    case resume(SavedCup)
    case season, stage(String), tutorial
    case challenge(GhostChallenge)
}

/// All chapters stay playable. The first unfinished one is suggested on entry.
struct CareerCenter: View {
    let page: CareerPage
    @Binding var first: LocalPlayer
    @Binding var second: LocalPlayer
    let driver: Driver
    let secondDriver: Driver?
    let onStart: (CareerStart) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var chapterIndex = 0
    @FocusState private var focusedChapter: Int?
    private var career: LocalCareer { .shared }
    private var history: DriverHistory { career.history(first) }
    private var chapters: [GrandPrixChapter] { GrandPrixChapter.all }
    private var chapter: GrandPrixChapter { chapters[chapterIndex] }

    var body: some View {
        VStack(spacing: 14) {
            HStack {
                Text(L(page.rawValue))
                    .font(.system(.title2, design: .rounded).weight(.black).italic())
                Spacer()
                Button(L("Fermer")) { dismiss() }
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if page == .chapters { campaign }
                    else if page == .collection {
                        SeasonCollection(profile: first, driver: driver, second: second, secondDriver: secondDriver, onStart: onStart)
                    } else { profiles }
                    if let warning = career.warning {
                        Text(L(warning)).font(.caption).foregroundStyle(Palette.yellow)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
            }
            if page == .chapters {
                Button(L("Courir avec") + " " + driver.name) { onStart(.chapter(chapter.trackID)) }
                    .buttonStyle(ArcadeButtonStyle())
                    .accessibilityIdentifier("startGrandPrix")
            }
        }
        .padding(24)
        #if os(macOS)
        .frame(width: 720, height: 560)
        #elseif os(tvOS)
        .frame(maxWidth: 1480)
        .onExitCommand { dismiss() }
        #endif
        .background(Palette.ink.ignoresSafeArea()).foregroundStyle(Palette.paper)
        .onAppear {
            let earned = history.objectives
            chapterIndex = chapters.firstIndex { chapter in
                chapter.objectives.contains { !earned.contains($0.id) }
            } ?? 0
            focusedChapter = chapterIndex
        }
    }

    private var campaign: some View {
        Group {
            Label(L("Solo · \(first.rawValue) · \(history.badge) · \(history.objectives.count)/18"), systemImage: history.emblem)
                .font(.headline).foregroundStyle(Palette.yellow)
            if first == .guest { Text(L("En invité, les objectifs restent sur le podium de la course.")).font(.caption) }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16), count: 3), spacing: 18) {
                ForEach(Array(chapters.enumerated()), id: \.element.trackID) { index, item in
                    if let track = BreakfastTrack.allCircuits.first(where: { $0.id == item.trackID }) {
                        chapterButton(item, index: index, track: track)
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                Text(L(chapter.title)).font(.title2.bold())
                Text(L(chapter.brief))
                if first != .guest, history.rivals?.contains(chapter.rivalID) != true {
                    Text(L(driver.id == chapter.rivalID ? "Choisis un autre pilote pour gagner cet autocollant." :
                        "Bats chaque pilote dans son chapitre pour gagner son autocollant."))
                        .font(.callout).foregroundStyle(Palette.yellow)
                }
                ObjectiveList(chapter: chapter, earned: history.objectives)
                Text(L(history.nextBadge)).font(.caption).foregroundStyle(Palette.cyan)
            }
            #if os(tvOS)
            // Give the remote a destination below the grid so the objectives
            // scroll into view before the driver reaches the pinned start button.
            .focusable()
            #endif
        }
    }

    private func sticker(_ rival: Driver) -> some View {
        DriverAvatar(index: rival.portraitIndex)
            .frame(width: 30, height: 30)
            .background(Palette.cobalt)
            .clipShape(Circle())
            .overlay(Circle().strokeBorder(Palette.yellow, lineWidth: 2))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(L("Autocollant") + " · " + rival.name)
    }

    private func chapterButton(_ item: GrandPrixChapter, index: Int, track: BreakfastTrack) -> some View {
        let count = item.objectives.filter { history.objectives.contains($0.id) }.count
        let chosen = index == chapterIndex
        let rival = Driver.roster.first { $0.id == item.rivalID && history.rivals?.contains($0.id) == true }
        return Button { chapterIndex = index } label: {
            VStack(spacing: 6) {
                TrackSelectionArtwork(track: track).frame(maxHeight: 140).accessibilityHidden(true)
                    .overlay(alignment: .topTrailing) { if let rival { sticker(rival) } }
                Text("\(index + 1) · \(count)/3")
                    .font(.headline.bold()).monospacedDigit()
            }
            .padding(6).frame(maxWidth: .infinity)
            .foregroundStyle(chosen ? Palette.ink : Palette.paper)
            .background(chosen ? Palette.yellow : Palette.cobalt, in: RoundedRectangle(cornerRadius: 16))
        }
        #if os(tvOS)
        .buttonStyle(.card)
        #else
        .buttonStyle(.plain)
        #endif
        .focused($focusedChapter, equals: index)
        .accessibilityAddTraits(chosen ? .isSelected : [])
        .accessibilityLabel(L("Chapitre \(index + 1) · \(item.title) · \(count) objectifs sur 3"))
        .accessibilityValue(L(track.artworkDescription) + (rival.map { " · " + L("Autocollant") + " · " + $0.name } ?? ""))
        .accessibilityIdentifier("chapter-" + item.trackID)
    }

    private var profiles: some View {
        Group {
            assignment("Solo et premier pilote", isFirst: true)
            assignment("Deuxième pilote en duel", isFirst: false)
            Text(L("L’invité joue sans palmarès. La reprise des coupes est réservée aux profils locaux, y compris en duel."))
                .font(.caption)
            ForEach([LocalPlayer.one, .two], id: \.self) { player in
                let stats = career.history(player)
                VStack(alignment: .leading, spacing: 8) {
                    VStack(alignment: .leading, spacing: 8) {
                        Label(L("\(player.rawValue) · \(stats.badge)"), systemImage: stats.emblem)
                            .font(.headline.bold()).foregroundStyle(Palette.yellow)
                        Text(L("Coupes \(stats.cups) · Or \(stats.gold) · Argent \(stats.silver) · Bronze \(stats.bronze)"))
                            .monospacedDigit()
                        Label(L("Succès") + " · \(stats.achievements.count)/8 · " + L(stats.equipped.name),
                              systemImage: "star.circle.fill").font(.callout)
                        Text(L("Grand Prix · \(stats.objectives.count)/18 · \(stats.nextBadge)")).font(.callout)
                        if let rivals = stats.rivals, !rivals.isEmpty {
                            HStack(spacing: 4) {
                                ForEach(Driver.roster.filter { rivals.contains($0.id) }) { rival in sticker(rival) }
                            }
                        }
                    }
                    #if os(tvOS)
                    .focusable()
                    #endif
                    ForEach(career.resumes(for: player)) { save in
                        Button {
                            onStart(.resume(save))
                        } label: {
                            VStack(alignment: .leading) {
                                Text(L("Reprendre") + " · " + L(save.title))
                                Text(L(save.subtitle)).font(.caption)
                            }
                        }
                        .buttonStyle(.bordered)
                        .accessibilityIdentifier("resume-" + player.rawValue + "-" + save.state.mode)
                    }
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.cobalt, in: RoundedRectangle(cornerRadius: 18))
            }
            #if !os(tvOS)
            CareerFiles(onStart: onStart)
            #endif
            Text(L("Une sauvegarde par profil de départ et par épreuve. Un nouveau premier podium remplace la précédente."))
                .font(.caption)
        }
    }

    private func assignment(_ name: String, isFirst: Bool) -> some View {
        VStack(alignment: .leading) {
            Text(L(name)).font(.headline)
            HStack {
                ForEach(LocalPlayer.allCases, id: \.self) { player in
                    let selected = player == (isFirst ? first : second)
                    Button {
                        if isFirst {
                            if player == second { second = first }
                            first = player
                        } else {
                            if player == first { first = second }
                            second = player
                        }
                    } label: {
                        Label(L(player.rawValue), systemImage: selected ? "checkmark.circle.fill" : "circle")
                    }
                    .buttonStyle(.bordered)
                    .accessibilityAddTraits(selected ? .isSelected : [])
                    .accessibilityIdentifier((isFirst ? "primary-" : "secondary-") + player.rawValue)
                }
            }
        }
    }
}

private struct ObjectiveList: View {
    let chapter: GrandPrixChapter
    let earned: Set<String>

    var body: some View {
        ForEach(chapter.objectives, id: \.id) { goal in
            let achieved = earned.contains(goal.id)
            Label(L(goal.title), systemImage: achieved ? "checkmark.seal.fill" : "circle")
                .foregroundStyle(achieved ? Palette.mint : Palette.paper)
                .accessibilityLabel(L(goal.title + (achieved ? ", réussi" : ", à relever")))
        }
    }
}

struct GrandPrixPodium: View {
    let session: GameSession
    @Environment(\.locale) private var locale

    private func rivalResult(_ result: RivalFinish, driver: Driver) -> some View {
        let position = L(result.won ? "Devant" : "Derrière") + " " + driver.name
        let gap = result.margin.map { seconds in
            if seconds > 0 && seconds < 0.001 { return "< 1 ms" }
            return seconds.formatted(.number.locale(locale).precision(.fractionLength(3))) + " s"
        } ?? L("Abandon")
        return HStack(spacing: 10) {
            DriverAvatar(index: driver.portraitIndex).frame(width: 48, height: 48)
            VStack(alignment: .leading, spacing: 4) {
                Text(position + " · " + gap)
                    .font(.subheadline.bold().monospacedDigit())
                    .foregroundStyle(result.won ? Palette.mint : Palette.cyan)
                Text("« \(L(result.quote)) »")
                    .font(.callout.italic()).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.ink, in: RoundedRectangle(cornerRadius: 12))
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("rivalResult")
    }

    var body: some View {
        if let status = session.engine.grandPrixStatus,
           let chapter = GrandPrixChapter.all.first(where: { $0.trackID == status.trackID }) {
            VStack(alignment: .leading, spacing: 6) {
                Text(L(chapter.title)).font(.headline).foregroundStyle(Palette.yellow)
                if let result = session.engine.rivalFinish,
                   let driver = Driver.roster.first(where: { $0.id == result.driverID }) {
                    rivalResult(result, driver: driver)
                }
                ObjectiveList(chapter: chapter, earned: Set(status.earned))
                if session.guest {
                    Text(L("Invité · Objectifs non enregistrés.")).font(.caption)
                } else if !session.demo, let player = session.career.players.first {
                    let stats = LocalCareer.shared.history(player)
                    Label(L("\(player.rawValue) · \(stats.badge) · \(stats.objectives.count)/18"), systemImage: stats.emblem)
                        .font(.callout.bold()).foregroundStyle(Palette.cyan)
                }
            }
            .accessibilityIdentifier("grandPrixPodium")
        }
    }
}
