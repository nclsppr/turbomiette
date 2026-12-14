#if os(tvOS)
import SwiftUI
import TurboMietteCore

/// The garage edits the same race configuration as the phone and Mac menus.
/// Moving the focus never changes a setting. A click commits a choice.
struct TVGarage: View {
    @Binding var selected: Int
    @Binding var secondSelected: Int
    @Binding var duo: Bool
    @Binding var raceMode: RaceMode
    @Binding var selectedTrack: Int
    @Binding var spicy: Bool
    @Binding var cameraPreference: String
    @Binding var soundEnabled: Bool
    @Binding var showBoard: Bool
    @Binding var showSettings: Bool
    @Binding var careerPage: CareerPage?
    let primary: LocalPlayer
    let wins: Int
    let start: () -> Void

    private enum Editor: String {
        case driver = "Pilote J1"
        case second = "Pilote J2"
        case mode = "Épreuve"
        case track = "Circuit"
    }
    private enum Focus: Hashable {
        case start, artwork, players, difficulty, camera, sound, board, chapters, profiles, settings, collection
        case edit(Editor), choice(Int)
    }
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("hud.comfort") private var comfort = false
    @State private var editor: Editor?
    @State private var returnTo = Focus.start
    @State private var previewDriver = 0
    @State private var showModel = false
    @FocusState private var focus: Focus?
    private let tracks = BreakfastTrack.allCircuits
    private var track: BreakfastTrack { tracks[selectedTrack] }
    private var cockpit: Bool { cameraPreference == RaceCameraMode.cockpit.rawValue }
    private var modes: [RaceMode] {
        RaceMode.allCases.filter { !duo || $0 != .timeTrial }
    }

    var body: some View {
        ZStack {
            ArcadeBackdrop()
            VStack(spacing: 24) {
                HStack(spacing: 24) {
                    Image("TitleEmblem").resizable().scaledToFit().frame(width: 160, height: 120)
                        .accessibilityLabel(L("Turbo Miette"))
                    Text(L(editor?.rawValue ?? "Au départ !"))
                        .font(.system(size: 58, weight: .black, design: .rounded).italic())
                    Spacer()
                    if wins > 0 {
                        Label(L("\(wins) coupe\(wins == 1 ? "" : "s") à la maison"), systemImage: "trophy.fill")
                            .foregroundStyle(Palette.yellow)
                    }
                }
                if let editor {
                    choices(editor)
                        .onExitCommand { self.editor = nil }
                } else {
                    garage
                }
            }
            .padding(.horizontal, 32)
            .foregroundStyle(Palette.paper)
            .font(.system(size: 30, weight: .bold, design: .rounded))
        }
        .onChange(of: showBoard) { _, visible in
            if !visible { focus = .board }
        }
        .onChange(of: showSettings) { _, visible in
            if !visible { focus = .settings }
        }
        .onChange(of: careerPage) { prior, page in
            if page == nil { focus = prior == .profiles ? .profiles : (prior == .collection ? .collection : .chapters) }
        }
    }

    private var garage: some View {
        HStack(spacing: 74) {
            VStack(alignment: .leading, spacing: 16) {
                ZStack {
                    if focus == .edit(.driver) || focus == .edit(.second) {
                        VehiclePortrait(index: focus == .edit(.second) ? secondSelected : selected)
                            .padding(8)
                    } else {
                        TrackSelectionArtwork(track: track)
                    }
                }
                .frame(height: 320)
                .clipShape(RoundedRectangle(cornerRadius: 24)).collectorPanel()
                .animation(reduceMotion || comfort ? nil : .easeOut(duration: 0.22), value: focus)
                HStack(spacing: 24) {
                    Text(L(track.name))
                        .font(.system(size: 48, weight: .black, design: .rounded).italic())
                        .lineLimit(1).minimumScaleFactor(0.8)
                    TrackArtworkZoomButton(track: track, route: raceMode.isCircuitCup ? raceMode.itinerary : tracks)
                        .buttonStyle(.card).focused($focus, equals: .artwork)
                }
                Text(L(raceMode.tvRules)).foregroundStyle(Palette.yellow)
                Text(L(raceMode.steeringHelp(spicy: spicy)))
                    .font(.system(size: 27, weight: .semibold, design: .rounded))
                let record = LocalCareer.shared.history(primary)
                HStack(spacing: 24) {
                    option(.chapters, "Grand Prix", "\(record.objectives.count)/18") { careerPage = .chapters }
                        .accessibilityIdentifier("grandPrix")
                    option(.collection, "3 spéciales", "Saison") { careerPage = .collection }
                        .accessibilityHint(L("Voir les trois épreuves spéciales"))
                        .accessibilityIdentifier("seasonMenu")
                }
                HStack(spacing: 24) {
                    let resumable = !LocalCareer.shared.resumes(for: primary).isEmpty
                    option(.profiles, resumable ? "Profils et reprises" : "Palmarès", primary.rawValue) { careerPage = .profiles }
                        .accessibilityIdentifier("localProfiles")
                    option(.settings, "Réglages", "›") { showSettings = true }
                }
                Label(L(record.badge) + " · " + L(record.equipped.name), systemImage: record.emblem)
                    .font(.system(size: 25, weight: .bold, design: .rounded)).foregroundStyle(Palette.yellow)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            VStack(spacing: 22) {
                option(.players, "Joueurs", duo ? "Duel local" : "Solo") {
                    duo.toggle()
                    if duo && raceMode == .timeTrial { raceMode = .championship }
                }
                driver(.driver, index: selected)
                if duo { driver(.second, index: secondSelected) }
                option(.edit(.mode), "Épreuve", raceMode.tvName) { edit(.mode) }
                if !raceMode.isCircuitCup {
                    option(.edit(.track), "Circuit", track.name) { edit(.track) }
                }
                option(.difficulty, "Difficulté", spicy ? RaceDifficulty.spicy.title : RaceDifficulty.picnic.title) {
                    spicy.toggle()
                }
                if !duo {
                    option(.camera, "Caméra", cockpit ? "Vue pilote" : "Vue aérienne") {
                        cameraPreference = (cockpit ? RaceCameraMode.overview : .cockpit).rawValue
                    }
                }
                HStack(spacing: 24) {
                    option(.sound, "Son", soundEnabled ? "Activé" : "Coupé") { soundEnabled.toggle() }
                    option(.board, "Classement", "Top 10") { showBoard = true }
                        .accessibilityIdentifier("onlineLeaderboard")
                }
                Button(action: start) {
                    Label(L("Prendre le départ"), systemImage: "flag.checkered")
                        .font(.system(size: 36, weight: .black, design: .rounded).italic())
                        .frame(maxWidth: .infinity, minHeight: 84)
                        .foregroundStyle(Palette.ink).background(Palette.yellow)
                }
                .buttonStyle(.card).focused($focus, equals: .start)
                .accessibilityIdentifier("startRaceButton")
                Text(L(duo ? "Vue partagée · Chaque pilote choisit sa commande sur la grille."
                         : "Choisis ta manette ou la Siri Remote sur la grille."))
                    .font(.system(size: 25, weight: .semibold, design: .rounded))
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
        }
        .defaultFocus($focus, returnTo)
        .onAppear { focus = returnTo }
    }

    private func option(_ target: Focus, _ title: String, _ value: String,
                        avatar: Int? = nil, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 18) {
                Text(L(title)).foregroundStyle(Palette.cyan)
                Spacer(minLength: 0)
                if let avatar { DriverAvatar(index: avatar).frame(width: 60, height: 60) }
                Text(L(value)).foregroundStyle(Palette.paper)
            }
            .lineLimit(1).minimumScaleFactor(0.78)
            .padding(.horizontal, 24).frame(maxWidth: .infinity, minHeight: 68)
            .background(Palette.ink)
        }
        .buttonStyle(.card).focused($focus, equals: target)
        .accessibilityLabel(L(title))
        .accessibilityValue(avatar.map { L(value) + " · " + Driver.roster[$0].garageAnnouncement } ?? L(value))
    }

    private func driver(_ field: Editor, index: Int) -> some View {
        option(.edit(field), field.rawValue, Driver.roster[index].name, avatar: index) { edit(field) }
    }

    private func edit(_ field: Editor) {
        returnTo = .edit(field)
        if field == .driver || field == .second {
            previewDriver = field == .driver ? selected : secondSelected
            showModel = false
        }
        editor = field
    }

    private func driverPreview(second: Bool) -> some View {
        let driver = Driver.roster[previewDriver]
        let kit = second ? BodyKit.standard : LocalCareer.shared.history(primary).equipped
        return VStack(spacing: 10) {
            Group {
                if showModel {
                    CarShowcase(index: previewDriver, bodyKit: kit.rawValue)
                } else {
                    VehiclePortrait(index: previewDriver)
                }
            }
            .frame(width: 672, height: 504)
            Text(L(driver.crewName))
                .font(.system(size: 42, weight: .black, design: .rounded).italic())
            Text(L(driver.vehicleName) + (showModel ? " · " + L(kit.name) : ""))
                .foregroundStyle(Palette.yellow)
            GarageRatings(driver: driver)
        }
        .frame(width: 672)
        .lineLimit(1).minimumScaleFactor(0.8)
    }

    private func choices(_ field: Editor) -> some View {
        let current: Int
        let columns: Int
        let count: Int
        switch field {
        case .driver, .second:
            current = field == .driver ? selected : secondSelected
            columns = 4
            count = Driver.roster.count
        case .track:
            current = selectedTrack
            columns = 3
            count = tracks.count
        case .mode:
            current = modes.firstIndex(of: raceMode) ?? 0
            columns = 1
            count = modes.count
        }
        let isDriver = field == .driver || field == .second
        let grid = LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 34), count: columns), spacing: 32) {
            ForEach(0..<count, id: \.self) { index in
                let seats = GarageSeats(driver: index, first: selected, second: isDriver && duo ? secondSelected : nil)
                Button { choose(field, index: index) } label: {
                    choiceLabel(field, index: index, chosen: current == index, seats: seats)
                }
                .buttonStyle(.card)
                .focused($focus, equals: .choice(index))
                .accessibilityValue(isDriver ? seats.announcing(Driver.roster[index].garageAnnouncement, translate: L)
                                    : field == .track ? L(tracks[index].artworkDescription) : "")
                .accessibilityAddTraits(current == index ? .isSelected : [])
            }
        }
        return VStack(spacing: 32) {
            if isDriver {
                HStack(spacing: 60) {
                    driverPreview(second: field == .second)
                    grid
                }
            } else {
                grid
            }
            HStack(spacing: 42) {
                if isDriver {
                    if !showModel { VehicleArtworkZoomButton(index: previewDriver) }
                    Button { showModel.toggle() } label: {
                        Label(L(showModel ? "Voir l’illustration d’origine" : "Voir en 3D"),
                              systemImage: showModel ? "photo" : "cube")
                    }
                    .accessibilityIdentifier("vehiclePreview")
                }
                Button(L("Retour au garage")) { editor = nil }
            }
        }
        .defaultFocus($focus, .choice(current))
        .onAppear { focus = .choice(current) }
        .onChange(of: focus) { _, target in
            // Preview the focused driver without changing either player's choice.
            guard isDriver, case let .choice(index) = target else { return }
            previewDriver = index
        }
    }

    private func choiceLabel(_ field: Editor, index: Int, chosen: Bool, seats: GarageSeats) -> some View {
        VStack(spacing: 8) {
            if field == .mode {
                HStack {
                    Text(L(modes[index].tvName))
                    Spacer()
                    Text(L(modes[index].tvRules)).font(.system(size: 26, weight: .medium, design: .rounded))
                }
                .padding(.horizontal, 30).frame(height: 88)
            } else {
                if field == .track {
                    TrackSelectionArtwork(track: tracks[index]).frame(height: 220).accessibilityHidden(true)
                } else {
                    DriverAvatar(index: index).frame(maxHeight: 156)
                        .overlay(alignment: .bottom) { GarageSeatBadges(seats: seats, size: 24) }
                }
                HStack {
                    if chosen { Image(systemName: "checkmark.circle.fill").accessibilityHidden(true) }
                    Text(L(field == .track ? tracks[index].name : Driver.roster[index].name))
                }
                .font(.system(size: field == .track ? 30 : 25, weight: .bold, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.72).padding(.bottom, 14)
            }
        }
        .frame(maxWidth: .infinity)
        .foregroundStyle(chosen ? Palette.ink : Palette.paper)
        .background(chosen ? Palette.yellow : Palette.ink)
    }

    private func choose(_ field: Editor, index: Int) {
        switch field {
        case .driver: selected = index
        case .second: secondSelected = index
        case .track: selectedTrack = index
        case .mode:
            let mode = modes[index]
            raceMode = mode
            if let first = mode.itinerary.first, let start = tracks.firstIndex(where: { $0.id == first.id }) {
                selectedTrack = start
            }
        }
        editor = nil
    }
}

private extension RaceMode {
    var tvName: String {
        switch self {
        case .championship: "Championnat"
        case .houseCup, .promenadeCup: cupTitle
        case .freeLaps: "Tours libres"
        case .timeTrial: "Contre-la-montre"
        }
    }
    var tvRules: String {
        switch self {
        case .championship: "Trois manches gagnées et la coupe est à toi."
        case .houseCup: "Cuisine → Chambre → Garage · 4, 3, 2, 1 points"
        case .promenadeCup: "Square → Forêt → Jardin de Noël · 4, 3, 2, 1 points"
        case .freeLaps: "Passe les trois portes dans l’ordre puis l’arrivée, sur trois tours."
        case .timeTrial: "Trois tours en solo pour battre ton record."
        }
    }
}
#endif
