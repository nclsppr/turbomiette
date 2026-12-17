import SwiftUI
import TurboMietteCore

extension View {
    /// Lacquered card with a two-tone rim shared by the garage and the podium.
    func collectorPanel(accent: Color = Palette.cyan) -> some View {
        let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
        return background {
            shape.fill(LinearGradient(colors: [Palette.cobalt, Palette.ink, Palette.cobalt],
                                      startPoint: .topLeading, endPoint: .bottomTrailing))
            shape.strokeBorder(LinearGradient(colors: [.white, accent, Palette.ink, accent],
                                               startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: 3)
        }.shadow(color: Palette.ink.opacity(0.35), radius: 8, y: 6)
    }
}

struct SeasonCollection: View {
    let profile: LocalPlayer
    let driver: Driver
    let second: LocalPlayer
    let secondDriver: Driver?
    let onStart: (CareerStart) -> Void
    private var stats: DriverHistory { LocalCareer.shared.history(profile) }
    private let season = SeasonChampionship.current
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("hud.comfort") private var comfort = false
    @State private var preview: BodyKit?
    @State private var paintingSecond = false
    #if os(tvOS)
    // The TV focus engine can land on the controls before scrolling ends.
    private let showCar = true
    #else
    @State private var showCar = false
    #endif

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            HStack {
                Label(L(profile.rawValue) + " · " + driver.name, systemImage: "person.fill")
                    .font(.headline)
                Spacer()
                Button(L("Apprendre à piloter")) { onStart(.tutorial) }
                    .buttonStyle(.bordered).accessibilityIdentifier("tutorialButton")
            }
            if profile == .guest {
                Text(L("Invité · Les succès et les voitures ne sont pas enregistrés."))
            }
            Label(L("Épreuves spéciales"), systemImage: "snowflake")
                .font(.system(.title2, design: .rounded).weight(.black))
                .foregroundStyle(Palette.cyan).accessibilityAddTraits(.isHeader)
            ForEach(season.stages) { stage in
                let completed = stats.stageIDs?.contains(stage.id) == true
                let progress = completed ? L("Terminé") + " · " : ""
                HStack(spacing: 12) {
                    Button { onStart(.stage(stage.id)) } label: {
                        HStack(spacing: 14) {
                            TrackSelectionArtwork(track: stage.track)
                                .frame(maxWidth: 120, maxHeight: 88)
                                .clipShape(RoundedRectangle(cornerRadius: 12)).accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 5) {
                                Text(L(stage.title)).font(.headline)
                                Text(L(stage.brief)).font(.caption).multilineTextAlignment(.leading)
                            }
                            Spacer()
                            Image(systemName: completed ? "checkmark.seal.fill" : "flag.checkered")
                                .foregroundStyle(Palette.yellow)
                        }
                        .padding(8)
                    }
                    .buttonStyle(.bordered)
                    .accessibilityLabel(L(stage.title))
                    .accessibilityValue(progress + L(stage.brief) + " · " + L(stage.track.artworkDescription))
                    .accessibilityIdentifier("stage-" + stage.id)
                    TrackArtworkZoomButton(track: stage.track, route: season.stages.map(\.track))
                }
            }
            seasonCard
            showroom
            achievementShelf
        }
        .foregroundStyle(Palette.paper)
    }

    private var seasonCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(L(season.title), systemImage: "snowflake")
                .font(.system(.title, design: .rounded).weight(.black).italic()).foregroundStyle(Palette.yellow)
                .accessibilityAddTraits(.isHeader)
            Text(L(season.brief))
            Text(L("Solo · Les trois épreuves se courent d’une traite.")).font(.caption)
            Button(L("Lancer la saison")) { onStart(.season) }
                .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("startSeason")
        }
        .padding(22).frame(maxWidth: .infinity, alignment: .leading).collectorPanel()
    }

    private var showroom: some View {
        let owner = paintingSecond ? second : profile
        let toy = paintingSecond ? (secondDriver ?? driver) : driver
        let paint = LocalCareer.shared.history(owner).paint(for: toy)
        let kit = paintingSecond ? BodyKit.standard : preview ?? stats.equipped
        return VStack(alignment: .leading, spacing: 12) {
            Text(L("Carrosseries de collection")).font(.title2.bold())
            if secondDriver != nil {
                Picker(L("Peinture"), selection: $paintingSecond) {
                    Text(L("Pilote J1")).tag(false)
                    Text(L("Pilote J2")).tag(true)
                }
                .pickerStyle(.segmented)
            }
            Text(L("Les performances restent identiques.")).font(.caption)
            CarShowcase(index: toy.portraitIndex, bodyKit: kit.rawValue, paint: paint, loadScene: showCar)
                #if os(tvOS)
                // Separate the two 80 pt control rows with room for focus
                // expansion. Limit the render surface to the central card.
                .frame(width: 560, height: 420)
                .frame(maxWidth: .infinity)
                #else
                .frame(height: 200)
                // Load once per visit, even if the player scrolls away and back.
                .onScrollVisibilityChange(threshold: 0.01) { visible in
                    if visible { Task { @MainActor in showCar = true } }
                }
                #endif
                .transition(.opacity)
                .animation(reduceMotion || comfort ? nil : .easeInOut(duration: 0.22), value: kit)
            if owner != .guest {
                paintTray(toy, paint: paint, owner: owner)
            }
            if !paintingSecond { bodyKitChoices(kit) }
        }
        .padding(18).frame(maxWidth: .infinity).collectorPanel(accent: Palette.yellow)
    }

    private func paintTray(_ driver: Driver, paint: ToyPaint, owner: LocalPlayer) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(L("Peinture") + " · " + L(paint.name)).font(.headline)
            HStack(spacing: 6) {
                ForEach(ToyPaint.allCases, id: \.self) { option in
                    Button {
                        LocalCareer.shared.repaint(driver, with: option, for: owner)
                    } label: {
                        Circle()
                            .fill(Color(hex: option.tint ?? driver.factoryPaint))
                            .overlay { Circle().strokeBorder(.white.opacity(0.7), lineWidth: 2) }
                            .frame(width: 36, height: 36)
                            .overlay {
                                if paint == option {
                                    Image(systemName: "checkmark.circle.fill")
                                        .font(.system(size: 21, weight: .bold))
                                        .symbolRenderingMode(.palette)
                                        .foregroundStyle(.white, Palette.ink)
                                }
                            }
                            .frame(minWidth: 44, minHeight: 44)
                            .contentShape(Rectangle())
                    }
                    #if os(tvOS)
                    .buttonStyle(.bordered)
                    #else
                    .buttonStyle(.plain)
                    #endif
                    .accessibilityLabel(L(option.name))
                    .accessibilityAddTraits(paint == option ? .isSelected : [])
                    .accessibilityIdentifier("paint-" + String(option.rawValue))
                }
            }
        }
    }

    private func bodyKitChoices(_ kit: BodyKit) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 16) {
                ForEach(BodyKit.allCases, id: \.self) { item in
                    Button {
                        preview = item
                        if stats.unlocked(item) { LocalCareer.shared.equip(item, for: profile) }
                    } label: {
                        Label(L(item.name), systemImage: icon(item))
                            .lineLimit(1).minimumScaleFactor(0.75)
                    }
                    .buttonStyle(.bordered)
                    .tint(item == stats.equipped ? Palette.mint : Palette.paper)
                    .accessibilityAddTraits(item == stats.equipped ? .isSelected : [])
                    .accessibilityHint(L(item.requirement))
                    .accessibilityIdentifier("kit-" + item.rawValue)
                }
            }
            Text(stats.unlocked(kit) ? L("Carrosserie équipée") + " · " + L(kit.name) : L(kit.requirement))
                .font(.callout.bold()).foregroundStyle(Palette.yellow)
        }
    }

    private func icon(_ kit: BodyKit) -> String {
        if kit == stats.equipped { return "checkmark.circle.fill" }
        return stats.unlocked(kit) ? "car.fill" : "lock.fill"
    }

    private var achievementShelf: some View {
        let earned = stats.achievements
        return VStack(alignment: .leading, spacing: 12) {
            Text(L("Succès") + " · \(earned.count)/\(Achievement.allCases.count)").font(.headline)
            ForEach(Achievement.allCases, id: \.self) { item in
                let unlocked = earned.contains(item)
                Label(L(item.rawValue), systemImage: unlocked ? "star.circle.fill" : "circle")
                    .foregroundStyle(unlocked ? Palette.yellow : Palette.paper)
                    .accessibilityValue(L(unlocked ? "Obtenu" : "À débloquer"))
            }
        }
        #if os(tvOS)
        .focusable()
        #endif
    }
}

struct AchievementRibbon: View {
    let session: GameSession

    var body: some View {
        if !session.career.rewards.isEmpty {
            let rewards = session.career.rewards.map { L($0.0.rawValue) + " · " + L($0.1) }
            Label(rewards.joined(separator: "   /   "), systemImage: "star.circle.fill")
                .font(.system(.caption, design: .rounded).bold())
                .multilineTextAlignment(.center)
                .foregroundStyle(Palette.ink).padding(10)
                .background(Palette.mint, in: RoundedRectangle(cornerRadius: 12))
                .accessibilityIdentifier("newAchievements")
        }
    }
}

struct LessonPrompt: View {
    let lesson: DrivingLesson
    let preferences: ArcadePreferences

    private var prompt: String {
        switch lesson.step {
        case .left: return L("Donne un petit coup à gauche.")
        case .right: return L("Redresse en tournant à droite.")
        case .brake: return L("Freine pour resserrer un virage.") + " · " + action(brake: true)
        case .boost: return L("Relâche le frein puis déclenche le turbo.") + " · " + action(brake: false)
        case .gate: return L("Suis la flèche et franchis la première porte.")
        case .lap: return L("Passe les portes dans l’ordre puis coupe la ligne.")
        case .complete: return L("Bravo ! Continue ou retourne au garage depuis la pause.")
        }
    }

    private func action(brake: Bool) -> String {
        let pad = brake == preferences.invertPad ? "✕" : "○"
        #if os(tvOS)
        let remote = brake == preferences.invertRemote ? L("Lecture/Pause") : L("Clic central")
        return remote + " / " + pad
        #elseif os(macOS)
        let key = brake == preferences.invertKeys ? L("Espace") : L("Maj")
        return key + " / " + pad
        #else
        return L(brake ? "Frein" : "Turbo") + " / " + pad
        #endif
    }

    var body: some View {
        HStack {
            if lesson.complete {
                Image(systemName: "checkmark.seal.fill").foregroundStyle(Palette.mint)
            } else {
                Text("\(lesson.step.rawValue + 1)/6").foregroundStyle(Palette.yellow)
            }
            Text(prompt).foregroundStyle(Palette.paper)
        }
        .font(.system(.callout, design: .rounded).bold()).padding(10)
        .background(Palette.ink, in: RoundedRectangle(cornerRadius: 12))
        .accessibilityElement(children: .combine)
        .accessibilityValue(String(lesson.step.rawValue + 1))
        .accessibilityIdentifier("lessonStep")
    }
}
