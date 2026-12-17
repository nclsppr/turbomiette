import SwiftUI
import RealityKit
import TurboMietteCore

#if !RACE_RENDER_CAPTURE
@main
struct TurboMietteApp: App {
    var body: some SwiftUI.Scene {
        WindowGroup {
            MainMenu().appLanguage()
                .preferredColorScheme(.dark)
        }
        #if os(macOS)
        .defaultSize(width: 1180, height: 780)
        .windowResizability(.contentMinSize)
        #endif
    }
}
#endif

enum Palette {
    static let paper = Color(hex: 0xF5F8FF)
    static let ink = Color(hex: 0x091443)
    static let red = Color(hex: 0xFF4438)
    static let yellow = Color(hex: 0xFFE43B)
    static let mint = Color(hex: 0xB8ED27)
    static let cobalt = Color(hex: 0x1028A8)
    static let electric = Color(hex: 0x2655F5)
    static let cyan = Color(hex: 0x00BFEA)
    static let pink = Color(hex: 0xD64AF4)
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 255) / 255,
                  green: Double((hex >> 8) & 255) / 255,
                  blue: Double(hex & 255) / 255)
    }
}

struct ArcadeButtonStyle: ButtonStyle {
    var color: Color = Palette.yellow
    #if os(tvOS)
    @Environment(\.isFocused) private var isFocused
    #endif

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.headline, design: .rounded).weight(.black).italic())
            .padding(.horizontal, 27).padding(.vertical, 17)
            .foregroundStyle(Palette.ink)
            .background(color, in: RoundedRectangle(cornerRadius: 19))
            .overlay(RoundedRectangle(cornerRadius: 19).strokeBorder(Color.white.opacity(0.7), lineWidth: 2))
            .compositingGroup()
            .shadow(color: Palette.ink, radius: 0, x: 0, y: configuration.isPressed ? 1 : 6)
            .offset(y: configuration.isPressed ? 5 : 0)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .contentShape(RoundedRectangle(cornerRadius: 19))
            #if os(tvOS)
            .overlay {
                if isFocused {
                    RoundedRectangle(cornerRadius: 26).stroke(Palette.paper, lineWidth: 6).padding(-8)
                }
            }
            #endif
    }
}

extension RaceMode {
    static func choices(duo: Bool) -> [RaceMode] {
        allCases.filter { $0 != (duo ? .timeTrial : .sprint) }
    }

    var menuTitle: String {
        switch self {
        case .championship: "Championnat"
        case .houseCup, .promenadeCup: cupTitle
        case .freeLaps: "Tours libres"
        case .timeTrial: "Contre-la-montre"
        case .sprint: "Duel express"
        }
    }

    var rules: String {
        switch self {
        case .championship: "Trois manches gagnées pour la coupe."
        case .houseCup: "Cuisine → Chambre → Garage · 4, 3, 2, 1 points"
        case .promenadeCup: "Square → Forêt → Jardin de Noël · 4, 3, 2, 1 points"
        case .freeLaps: "Choisis ton chemin. Porte 1, 2, 3 puis arrivée, sur trois tours."
        case .timeTrial: "Trois tours pour battre ton record."
        case .sprint: "Passez la porte 1, puis changez de côté. Le meilleur temps cumulé gagne."
        }
    }

    func steeringHelp(spicy: Bool) -> String {
        if self == .sprint { return "Même vitesse, même adhérence." }
        if self == .freeLaps { return "Tours libres · Aucune correction de trajectoire. À toi de trouver le chemin des portes." }
        return spicy ? "Pilotage libre. Rivaux mordants. Assume tes virages."
                     : "Tu choisis les virages. L’aide corrige seulement les petites dérives."
    }
}

struct MainMenu: View {
    @State private var page = 0
    @State private var selected = 6
    @State private var spicy = false
    @State private var duo = false
    @State private var selectingSecond = false
    @State private var secondSelected = 1
    @State private var selectedTrack = 0
    @State private var raceMode = RaceMode.championship
    @State private var showBoard = false
    @State private var showHelp = false
    @State private var session: GameSession?
    #if os(tvOS)
    @State private var appliedLaunchArguments = false
    #endif
    @AppStorage("soundEnabled") private var soundEnabled = true
    @State private var primary = LocalPlayer.one
    @State private var secondary = LocalPlayer.two
    @State private var careerPage: CareerPage?
    @State private var afterDismiss: CareerStart?
    @State private var showSettings = false
    @State private var showModel = false
    @State private var currentEvent: CareerStart?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("hud.comfort") private var comfort = false
    private var transitionAnimation: Animation? { comfort || reduceMotion ? nil : .easeOut(duration: 0.22) }
    private var wins: Int { LocalCareer.shared.familyCups }
    @AppStorage("raceCameraMode") private var cameraPreference = RaceCameraMode.overview.rawValue
    @Environment(\.scenePhase) private var scenePhase

    private var currentIndex: Int { selectingSecond ? secondSelected : selected }
    private var currentDriver: Driver { Driver.roster[currentIndex] }
    private let tracks = BreakfastTrack.allCircuits
    private var chosenTrack: BreakfastTrack { tracks[selectedTrack] }

    init() {
        #if !os(tvOS)
        // A direct circuit launch should build the requested menu on the
        // first frame, without laying out the home screen and animating away.
        let args = ProcessInfo.processInfo.arguments
        if args.contains("--track") && !args.contains("--race") {
            _selectedTrack = State(initialValue: launchTrack(args) ?? 0)
            _page = State(initialValue: 2)
        }
        #endif
    }

    var body: some View {
        Group {
            if let session {
                RaceScreen(session: session, onExit: { page = 1; currentEvent = nil; self.session = nil },
                           restart: { session.stop(); startRace(demo: session.demo, event: currentEvent) })
                    .id(session.id)
            } else {
                #if os(tvOS)
                TVGarage(selected: $selected, secondSelected: $secondSelected, duo: $duo,
                         raceMode: $raceMode, selectedTrack: $selectedTrack, spicy: $spicy,
                         cameraPreference: $cameraPreference, soundEnabled: $soundEnabled,
                         showBoard: $showBoard, showSettings: $showSettings, careerPage: $careerPage,
                         primary: primary, secondary: secondary, wins: wins, start: { startRace() })
                #else
                GeometryReader { geometry in
                    let compact = geometry.size.height < 560
                    ZStack {
                        ArcadeBackdrop()
                        VStack(spacing: 0) {
                            header(compact: compact)
                            if page == 0 {
                                home(compact: compact, width: geometry.size.width)
                            } else {
                                GeometryReader { viewport in
                                    ScrollView {
                                        Group {
                                            if page == 1 { garage(compact: compact, viewport: viewport.size) }
                                            else { circuit(compact: compact, width: geometry.size.width) }
                                        }
                                        .padding(.horizontal, compact ? 20 : 38)
                                        .padding(.vertical, compact ? (page == 2 ? 8 : 12) : 22)
                                        .frame(maxWidth: 1380)
                                        .frame(maxWidth: .infinity)
                                    }
                                    .id(page).transition(.opacity.combined(with: .move(edge: .trailing)))
                                }
                            }
                            footer(compact: compact)
                        }.animation(transitionAnimation, value: page)
                    }
                    .foregroundStyle(Palette.paper)
                }
                #if os(macOS)
                .frame(minWidth: 820, minHeight: 580)
                #endif
                #endif
            }
        }
        .sheet(isPresented: $showBoard) { OnlineBoardSheet(track: chosenTrack, difficulty: spicy ? .spicy : .picnic) }
        .sheet(isPresented: $showSettings) { ArcadeSettings() }
        .sheet(item: $careerPage, onDismiss: launchSelection) { page in
            CareerCenter(page: page, first: $primary, second: $secondary, driver: Driver.roster[selected],
                         secondDriver: duo ? Driver.roster[secondSelected] : nil) {
                afterDismiss = $0
                careerPage = nil
            }
        }
        .task { await OnlineRecords.shared.retryPending() }
        #if !os(tvOS)
        .sheet(isPresented: $showHelp) { help }
        #endif
        .onChange(of: scenePhase) { _, newPhase in
            session?.setSceneActive(newPhase == .active)
        }
        #if os(tvOS)
        .task(id: scenePhase) {
            // A direct simulator launch used to construct the entire RealityKit
            // scene synchronously inside the garage's first appearance.
            guard scenePhase == .active, !appliedLaunchArguments else { return }
            await Task.yield()
            guard !Task.isCancelled, scenePhase == .active, !appliedLaunchArguments else { return }
            appliedLaunchArguments = true
            applyLaunchArguments()
        }
        #else
        .onAppear { applyLaunchArguments() }
        #endif
    }

    private func launchTrack(_ args: [String]) -> Int? {
        if args.contains("--promenade-cup") { return tracks.firstIndex { $0.id == BreakfastTrack.sandboxSquare.id } }
        if let index = tracks.firstIndex(where: { args.contains("--" + $0.id) }) { return index }
        if args.contains("--house-cup") { return 0 }
        if args.contains("--workshop") { return 2 }
        if args.contains("--bedroom") { return 1 }
        return nil
    }

    private func applyLaunchArguments() {
        let args = ProcessInfo.processInfo.arguments
        if let index = launchTrack(args) { selectedTrack = index }
        if args.contains("--house-cup") { raceMode = .houseCup }
        if args.contains("--promenade-cup") { raceMode = .promenadeCup }
        if args.contains("--free-laps") { raceMode = .freeLaps }
        if args.contains("--time-trial") { raceMode = .timeTrial }
        if args.contains("--duel") { duo = true; if raceMode == .timeTrial { raceMode = .championship } }
        if args.contains("--sprint") { duo = true; raceMode = .sprint; selectedTrack = 0 }
        if args.contains("--race") && session == nil {
            var event: CareerStart?
            if args.contains("--grand-prix") { event = .chapter(chosenTrack.id) }
            if args.contains("--season") { event = .season }
            if args.contains("--tutorial") { event = .tutorial }
            if let stage = SeasonChampionship.current.stages.first(where: { args.contains("--" + $0.id) }) {
                event = .stage(stage.id)
            }
            startRace(demo: args.contains("--demo"), event: event)
        }
        if args.contains("--garage") { page = 1 }
        if args.contains("--track") { page = 2 }
    }

    #if !os(tvOS)
    private func header(compact: Bool) -> some View {
        HStack(spacing: compact ? 6 : 10) {
            Button { page = 0 } label: {
                if page == 0 {
                    Image(systemName: "flag.checkered.2.crossed").font(.title2.bold()).frame(width: 48, height: 44)
                } else {
                    Image("TitleEmblem").resizable().scaledToFit()
                        .frame(width: compact ? 64 : 154,
                               height: compact ? 48 : 116)
                        .accessibilityIdentifier("approvedBrandLogo")
                }
            }.buttonStyle(.plain).accessibilityLabel(L("Accueil Turbo Miette"))
            // Keep the actions first, then the full tagline when it fits.
            Spacer(minLength: 0).layoutPriority(-2)
            if !compact {
                ViewThatFits(in: .horizontal) {
                    Text(L(page == 0 ? "LE PETIT-DÉJ’ N’AVAIT RIEN DEMANDÉ." : "PETITES VOITURES. GRAND BAZAR."))
                        .font(.system(.caption, design: .rounded).weight(.black)).tracking(1)
                        .foregroundStyle(Palette.paper.opacity(0.7)).lineLimit(1)
                    Color.clear.frame(width: 0, height: 0)
                }.layoutPriority(-1)
            }
            careerButton(.chapters, "Grand Prix", "flag.checkered", Palette.yellow, compact: compact)
                .accessibilityIdentifier("grandPrix")
            careerButton(.collection, "3 spéciales", "snowflake", Palette.cyan, compact: compact)
                .accessibilityLabel(L("3 spéciales"))
                .accessibilityHint(L("Voir les trois épreuves spéciales"))
                .accessibilityValue(L("Saison et collection"))
                .accessibilityIdentifier("seasonMenu")
            roundButton("trophy.fill", label: "Profils et palmarès") { careerPage = .profiles }
                .accessibilityIdentifier("localProfiles")
            roundButton("slider.horizontal.3", label: "Réglages") { showSettings = true }
            roundButton(soundEnabled ? "speaker.wave.2.fill" : "speaker.slash.fill", label: soundEnabled ? "Couper le son" : "Activer le son") { soundEnabled.toggle() }
            roundButton("questionmark", label: "Comment jouer") { showHelp = true }
        }
        .padding(.horizontal, compact ? 12 : 30).padding(.vertical, compact ? 2 : 7)
    }

    private func careerButton(_ destination: CareerPage, _ title: String, _ icon: String,
                              _ color: Color, compact: Bool) -> some View {
        Button { careerPage = destination } label: {
            ViewThatFits(in: .horizontal) {
                Label(L(title), systemImage: icon)
                Text(L(title)).minimumScaleFactor(0.75)
            }
            .font(.system(.subheadline, design: .rounded).weight(.black))
            .lineLimit(1).padding(.horizontal, compact ? 8 : 12).frame(minHeight: 44)
            .foregroundStyle(Palette.ink).background(color, in: Capsule())
        }.buttonStyle(.plain)
    }

    private func home(compact: Bool, width: CGFloat) -> some View {
        Group {
            if compact {
                HStack(spacing: 18) {
                    titleEmblem.frame(maxWidth: .infinity, maxHeight: .infinity)
                    VStack(alignment: .leading, spacing: 14) {
                        Text(L("Petites voitures.\nGrand bazar."))
                            .font(.system(size: 26, weight: .black, design: .rounded).italic())
                        Text(L("Huit pilotes.\nZéro remise en question."))
                            .font(.system(.subheadline, design: .rounded)).foregroundStyle(Palette.paper.opacity(0.8))
                        playButton
                    }.frame(width: min(width * 0.33, 300), alignment: .leading)
                }.padding(.horizontal, 22).padding(.vertical, 8)
            } else {
                VStack(spacing: 12) {
                    titleEmblem.frame(maxWidth: 820, maxHeight: .infinity)
                    Text(L("Petites voitures. Grand bazar."))
                        .font(.system(.title3, design: .rounded).weight(.black).italic())
                    playButton
                    Text(L("HUIT PILOTES. ZÉRO REMISE EN QUESTION."))
                        .font(.system(.caption2, design: .rounded).weight(.black)).tracking(1.3)
                        .foregroundStyle(Palette.paper.opacity(0.7)).padding(.top, 2)
                }.padding(.horizontal, 26).padding(.bottom, 18)
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var titleEmblem: some View {
        Image("TitleEmblem").resizable().scaledToFit()
            .accessibilityIdentifier("approvedBrandLogo")
            .accessibilityLabel(L("Turbo Miette : Lola Pop bondit dans son bolide cyan, rose et jaune au milieu du café et des miettes."))
    }

    private var playButton: some View {
        Button { page = 1 } label: { Label(L("À TABLE !"), systemImage: "play.fill") }
            .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("playButton")
    }

    private func garage(compact: Bool, viewport: CGSize) -> some View {
        // Reserve room for the selector and keep the full 4:3 print above the fold.
        let width = min(viewport.width, 1380) - (compact ? 40 : 76)
        let height = max(124, min(width * 0.33, viewport.height - (compact ? 80 : 132)))
        let gap: CGFloat = compact ? 12 : 22
        let kit = selectingSecond ? BodyKit.standard : LocalCareer.shared.history(primary).equipped
        return VStack(alignment: .leading, spacing: compact ? 12 : 20) {
            HStack(spacing: compact ? 8 : 18) {
                if duo {
                    playerSelector("J1 · \(Driver.roster[selected].name)", active: !selectingSecond) { selectingSecond = false }
                    playerSelector("J2 · \(Driver.roster[secondSelected].name)", active: selectingSecond) { selectingSecond = true }
                } else {
                    VStack(alignment: .leading, spacing: 3) {
                        if !compact { eyebrow(primary.rawValue + " · " + L(LocalCareer.shared.history(primary).badge).uppercased()) }
                        Text(L("Choisis ton phénomène."))
                            .font(.system(size: compact ? 23 : 36, weight: .black, design: .rounded).italic())
                            .lineLimit(1).minimumScaleFactor(0.75)
                    }
                }
                Spacer(minLength: 0)
                Picker(L("Mode de jeu"), selection: $duo) {
                    Text(L("Solo")).tag(false)
                    Text(L("Duel local")).tag(true)
                }.pickerStyle(.segmented).labelsHidden().frame(width: compact ? 166 : 205)
                    .onChange(of: duo) { _, value in
                        showModel = false
                        if !value { selectingSecond = false }
                        if !RaceMode.choices(duo: value).contains(raceMode) { raceMode = .championship }
                    }
            }
            HStack(alignment: .top, spacing: gap) {
                Group {
                    if showModel {
                        CarShowcase(index: currentIndex, bodyKit: kit.rawValue,
                                    paint: LocalCareer.shared.history(selectingSecond ? secondary : primary)
                                        .paint(for: Driver.roster[currentIndex]))
                    } else {
                        VehiclePortrait(index: currentIndex).id(currentIndex)
                    }
                }
                .frame(width: height * 4 / 3, height: height)
                .transition(.opacity)
                .animation(transitionAnimation, value: showModel)
                driverRoster(compact: compact, width: width - height * 4 / 3 - gap, height: height, kit: kit)
            }
            .animation(transitionAnimation, value: currentIndex)
            HStack(spacing: compact ? 12 : 22) {
                Button { careerPage = .collection } label: {
                    Label(L("Saison et collection"), systemImage: "snowflake")
                }.accessibilityIdentifier("openCollection")
                Button { startRace(event: .tutorial) } label: {
                    Label(L("Apprendre à piloter"), systemImage: "steeringwheel")
                }.accessibilityIdentifier("tutorialButton")
                if !LocalCareer.shared.resumes(for: primary).isEmpty {
                    Button(L("Reprendre une épreuve")) { careerPage = .profiles }
                        .accessibilityIdentifier("resumeMenuButton")
                }
            }
            .font(.system(compact ? .caption : .subheadline, design: .rounded).bold()).buttonStyle(.bordered)
            .lineLimit(1).minimumScaleFactor(0.8)
            .tint(Palette.paper)
            driverStory(compact: compact)
                .padding(compact ? 14 : 22).collectorPanel()
        }
        .onAppear { showModel = false }
        .onChange(of: selectingSecond) { _, _ in showModel = false }
    }

    private func driverRoster(compact: Bool, width: CGFloat, height: CGFloat, kit: BodyKit) -> some View {
        let spacing: CGFloat = compact ? 6 : 10
        let heading: CGFloat = compact ? 44 : 66
        let cardHeight = max(44, (height - heading) / 2 - spacing)
        let cardWidth = max(1, (width - 3 * spacing) / 4)
        let action = L(showModel ? "Voir l’illustration d’origine" : "Voir en 3D")
        return VStack(alignment: .leading, spacing: spacing) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(L(currentDriver.crewName))
                        .font(.system(size: compact ? 21 : 32, weight: .black, design: .rounded).italic())
                    Text(L(currentDriver.vehicleName) + (showModel ? " · " + L(kit.name) : ""))
                        .font(.system(compact ? .caption : .headline, design: .rounded).weight(.bold))
                        .foregroundStyle(Palette.yellow)
                }
                .lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 0)
                Button { showModel.toggle() } label: {
                    HStack(spacing: 6) {
                        Image(systemName: showModel ? "photo" : "cube")
                        if !compact || (!showModel && width > 370) { Text(action) }
                    }
                    .font(.system(compact ? .caption : .callout, design: .rounded).bold())
                    .lineLimit(1).minimumScaleFactor(0.75)
                    .padding(.horizontal, 12).frame(minWidth: 44, minHeight: 44)
                    .background(Palette.ink, in: Capsule())
                    .overlay(Capsule().strokeBorder(Palette.cyan, lineWidth: 2))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(action)
                .accessibilityIdentifier("vehiclePreview")
                if !showModel { VehicleArtworkZoomButton(index: currentIndex) }
            }
            .frame(minHeight: heading)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: spacing), count: 4), spacing: spacing) {
                ForEach(Array(Driver.roster.enumerated()), id: \.offset) { index, driver in
                    driverCard(index: index, driver: driver, width: cardWidth, height: cardHeight)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func driverCard(index: Int, driver: Driver, width: CGFloat, height: CGFloat) -> some View {
        let chosen = currentIndex == index
        let seats = GarageSeats(driver: index, first: selected, second: duo ? secondSelected : nil)
        let horizontal = height < 76
        let portraitOnly = horizontal && width < 82
        let portrait = horizontal ? min(height, portraitOnly ? width : width * 0.46) : min(width, height - 23)
        let shape = RoundedRectangle(cornerRadius: horizontal ? 11 : 16)
        let layout = horizontal ? AnyLayout(HStackLayout(spacing: 3)) : AnyLayout(VStackLayout(spacing: 2))
        return Button {
            if selectingSecond { secondSelected = index } else { selected = index }
        } label: {
            layout {
                DriverAvatar(index: index).frame(width: portrait, height: portrait)
                    .overlay(alignment: .bottom) {
                        GarageSeatBadges(seats: seats, size: horizontal ? 11 : 14)
                    }
                if !portraitOnly {
                    Text(L(driver.name))
                        .font(.system(size: horizontal ? 11 : 13, weight: .black, design: .rounded))
                        .lineLimit(horizontal ? 2 : 1).minimumScaleFactor(0.72)
                        .padding(.horizontal, 3)
                        .frame(maxWidth: .infinity)
                }
            }
            .frame(maxWidth: .infinity, minHeight: height, maxHeight: height)
            .background(chosen ? Palette.yellow : Palette.ink)
            .foregroundStyle(chosen ? Palette.ink : Palette.paper)
            .clipShape(shape)
            .overlay(shape.strokeBorder(chosen ? Palette.yellow : Color(hex: driver.colorHex), lineWidth: chosen ? 3 : 1))
            .overlay(alignment: .topLeading) {
                if chosen {
                    Image(systemName: "checkmark.circle.fill")
                        .symbolRenderingMode(.palette).foregroundStyle(Palette.ink, Palette.yellow)
                        .font(.system(size: horizontal ? 14 : 20, weight: .black)).padding(3)
                }
            }
            .contentShape(shape)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(driver.name), \(L(driver.title))")
        .accessibilityValue(seats.announcing(driver.garageAnnouncement(in: raceMode), translate: L))
        .accessibilityAddTraits(chosen ? .isSelected : [])
        .accessibilityIdentifier("driver-\(index)")
    }

    private func driverStory(compact: Bool) -> some View {
        VStack(alignment: .leading, spacing: compact ? 6 : 10) {
            Text(L(currentDriver.personalityTag.uppercased()))
                .font(.system(size: compact ? 10 : 12, weight: .black, design: .rounded))
                .tracking(1).foregroundStyle(currentDriver.id == "malia" ? Color(hex: 0xA7E4BC) : Color(hex: currentDriver.colorHex))
            Text("« \(L(currentDriver.quote)) »")
                .font(.system(size: compact ? 16 : 24, weight: .black, design: .rounded).italic())
                .fixedSize(horizontal: false, vertical: true)
            Text(L(currentDriver.bio))
                .font(.system(size: compact ? 12 : 14, weight: .medium, design: .rounded))
                .foregroundStyle(Palette.paper.opacity(0.85))
                .fixedSize(horizontal: false, vertical: true)
            GarageRatings(driver: currentDriver, mode: raceMode)
                .frame(maxWidth: 350).padding(.top, compact ? 1 : 6)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    private func circuit(compact: Bool, width: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: compact ? 8 : 20) {
            HStack {
                Picker(L("Épreuve"), selection: $raceMode) {
                    ForEach(RaceMode.choices(duo: duo), id: \.self) { mode in
                        Text(L(mode.menuTitle)).tag(mode)
                    }
                }.pickerStyle(.menu).tint(Palette.yellow).accessibilityIdentifier("raceModePicker")
                Text(L(raceMode.rules))
                    .font(.system(.caption, design: .rounded)).foregroundStyle(Palette.paper)
            }.onChange(of: raceMode) { _, value in
                if value == .sprint { selectedTrack = 0 }
                else if let first = value.itinerary.first, let index = tracks.firstIndex(where: { $0.id == first.id }) {
                    selectedTrack = index
                }
            }
            if raceMode != .sprint {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: compact && width < 600 ? 2 : 3), spacing: 8) {
                    ForEach(Array(tracks.enumerated()), id: \.offset) { index, track in
                        Button { selectedTrack = index } label: {
                            HStack(spacing: 9) {
                                TrackSelectionArtwork(track: track)
                                    .frame(width: compact ? 36 : 72)
                                    .clipShape(RoundedRectangle(cornerRadius: 8))
                                    .accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(L("0\(index + 1) · \(track.roomLabel)"))
                                        .font(.system(size: compact ? 10 : 12, weight: .black, design: .rounded))
                                    Text(L(track.name))
                                        .font(.system(size: compact ? 12 : 17, weight: .black, design: .rounded))
                                        .lineLimit(2).minimumScaleFactor(0.85)
                                }
                                Spacer(minLength: 0)
                                Image(systemName: selectedTrack == index ? "checkmark.circle.fill" : "circle")
                            }
                            .padding(compact ? 8 : 15).frame(maxWidth: .infinity, alignment: .leading)
                            .foregroundStyle(selectedTrack == index ? Palette.ink : Palette.paper)
                            .background(selectedTrack == index ? Palette.yellow : Palette.ink, in: RoundedRectangle(cornerRadius: 16))
                            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(selectedTrack == index ? Palette.yellow : Palette.cyan, lineWidth: 2))
                        }.buttonStyle(.plain)
                            .accessibilityLabel(L(track.name))
                            .accessibilityValue(L(track.artworkDescription))
                            .accessibilityAddTraits(selectedTrack == index ? .isSelected : [])
                            .accessibilityIdentifier("track-\(index)")
                            .disabled(raceMode.isCircuitCup)
                    }
                }
            }
            HStack(alignment: .center, spacing: compact ? 20 : 32) {
                VStack(alignment: .leading, spacing: compact ? 6 : 10) {
                    TrackSelectionArtwork(track: chosenTrack).id(chosenTrack.artworkID)
                        .accessibilityIdentifier("track-artwork-\(chosenTrack.artworkID)")
                        .clipShape(RoundedRectangle(cornerRadius: 24))
                        .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(Palette.cyan.opacity(0.8), lineWidth: 3))
                        .overlay(alignment: .topTrailing) {
                            TrackArtworkZoomButton(track: chosenTrack, route: raceMode == .sprint ? [chosenTrack] : raceMode.isCircuitCup ? raceMode.itinerary : tracks)
                                .padding(6)
                        }
                    HStack {
                        if !compact {
                            Text(L("0\(selectedTrack + 1) / \(chosenTrack.roomLabel)")).foregroundStyle(Palette.yellow)
                            Spacer()
                        }
                        Text(L(chosenTrack.selectionTagline.uppercased()))
                    }.font(.system(size: compact ? 9 : 11, weight: .black, design: .rounded))
                    if !compact {
                        HStack(spacing: 14) {
                            ForEach(Array(chosenTrack.selectionTraits.enumerated()), id: \.offset) { index, trait in
                                hazardLabel(trait.symbol, trait.label, [Palette.pink, Palette.yellow, Palette.cyan][index])
                            }
                        }.padding(.top, 5)
                    }
                }.frame(width: compact ? min(width * 0.4, 260) : width * 0.46)
                VStack(alignment: .leading, spacing: compact ? 8 : 21) {
                    eyebrow(chosenTrack.selectionEyebrow)
                    Text(L(chosenTrack.name))
                        .font(.system(size: compact ? 30 : 51, weight: .black, design: .rounded).italic())
                        .tracking(-1).fixedSize(horizontal: false, vertical: true)
                    Text(L(raceMode == .sprint ? "Traversez les règles, puis tournez à gauche jusqu’à la porte 1." : chosenTrack.selectionSummary))
                        .font(.system(compact ? .subheadline : .title3, design: .rounded).weight(.bold))
                    if !compact && raceMode != .sprint {
                        Text(L(chosenTrack.selectionDetails))
                            .font(.system(.body, design: .rounded)).lineSpacing(3).foregroundStyle(Palette.paper.opacity(0.8))
                    }
                    if raceMode != .sprint {
                        Button(L("Classement du circuit")) { showBoard = true }.accessibilityIdentifier("onlineLeaderboard")
                    }
                    Picker(L("Difficulté"), selection: $spicy) {
                        Text(L(RaceDifficulty.picnic.title)).tag(false)
                        Text(L(RaceDifficulty.spicy.title)).tag(true)
                    }.pickerStyle(.segmented).labelsHidden()
                    Text(L(raceMode.steeringHelp(spicy: spicy)))
                        .font(.system(.caption, design: .rounded)).foregroundStyle(Palette.paper.opacity(0.8))
                    if duo {
                        Label(L("Vue partagée pour les deux pilotes"), systemImage: "person.2.fill")
                            .font(.system(.caption, design: .rounded)).foregroundStyle(Palette.cyan)
                    } else {
                        Picker(L("Caméra"), selection: $cameraPreference) {
                            Text(L("Vue aérienne")).tag(RaceCameraMode.overview.rawValue)
                            Text(L("Vue pilote")).tag(RaceCameraMode.cockpit.rawValue)
                        }.pickerStyle(.segmented).accessibilityIdentifier("cameraModePicker")
                        Text(L("Au ras des roues : cockpit 3D et mini-carte. Change de vue pendant la course."))
                            .font(.system(.caption, design: .rounded)).foregroundStyle(Palette.paper.opacity(0.8))
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    private func footer(compact: Bool) -> some View {
        HStack(spacing: 16) {
            if page > 0 {
                Button { page -= 1 } label: { Label(L("Retour"), systemImage: "arrow.left") }
                    .buttonStyle(.plain).font(.system(.subheadline, design: .rounded).weight(.bold))
                    .frame(minHeight: 44)
            } else {
                Text(L("NE DÉBARRASSE PAS.")).font(.system(.caption2, design: .rounded).weight(.black)).tracking(1)
            }
            Spacer()
            if page == 1 {
                Button { page = 2 } label: { Label(L("AU DÉPART"), systemImage: "arrow.right") }
                    .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("chooseTrackButton")
            } else if page == 2 {
                Button { startRace() } label: { Label(L("ON ENVOIE LES MIETTES"), systemImage: "flag.checkered") }
                    .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("startRaceButton")
                    #if DEBUG && os(iOS) && targetEnvironment(simulator)
                    .onChange(of: scenePhase, initial: true) { _, phase in
                        guard phase == .active, ProcessInfo.processInfo.environment["TM_CAMERA_PROBE"] != nil else { return }
                        FileHandle.standardOutput.write(Data("TM_CAMERA_MENU_ACTIVE=\(selectedTrack)\n".utf8))
                    }
                    #endif
            } else {
                Text(L(wins > 0 ? "\(wins) COUPE\(wins > 1 ? "S" : "") À LA MAISON" : "ON REFAIT UNE COURSE."))
                    .font(.system(.caption2, design: .rounded).weight(.black)).foregroundStyle(Palette.yellow)
            }
        }
        .padding(.horizontal, compact ? 22 : 38).padding(.vertical, compact ? 6 : 12)
        .background(page == 0 ? Color.clear : Palette.ink.opacity(0.7))
    }

    private var help: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Image("TitleEmblem").resizable().scaledToFit().frame(width: 180, height: 135)
                    .accessibilityLabel(L("Turbo Miette")).accessibilityIdentifier("approvedBrandLogo")
                eyebrow("LE CODE DE LA TABLE")
                Text(L("Trois portes. Trois tours.\nPuis réclame le trophée."))
                    .font(.system(.largeTitle, design: .rounded).weight(.black).italic())
                Text(L("Ta voiture accélère toute seule. Tourne à gauche ou à droite, freine pour resserrer un virage, puis déclenche ton turbo dans une ligne droite."))
                Text(L(TurboGaugeText.help))
                Text(L("Franchis les portes 1, 2 et 3 puis la ligne. La flèche suit le tracé, mais tu peux prendre des raccourcis. En tours libres, elle vise la prochaine porte. Si tu manques une porte et arrives à contresens, reviens aux chevrons puis traverse la porte dans leur sens."))
                Text(L("En solo, la caméra reste sur ta voiture. En duel, elle dézoome pour suivre les deux joueurs. Une sortie te coûte du temps, puis tu reviens en piste. Termine trois tours : le chrono enregistre ton passage sur la ligne. La course attend les deux joueurs locaux avant le classement. En championnat, trois manches gagnées donnent la coupe. En Coupe de la maison, les points des trois pièces s’additionnent. En contre-la-montre, tu cours contre ton meilleur chrono."))
                Text(L("En dehors des Tours libres, Tartine tranquille stabilise les petites dérives sans tourner à ta place."))
                Text(L("Commandes par défaut · Tu peux les modifier dans Réglages.")).font(.headline)
                Label(L("Tactile : flèches, FREIN et TURBO."), systemImage: "hand.tap")
                Label(L("Clavier : ← → ou Q/D (A/D), Maj pour freiner, Espace pour le turbo, Échap ou P pour la pause."), systemImage: "keyboard")
                Text(L("Duel local : partage les commandes tactiles, utilise J/L + N (turbo) + M (frein) pour J2 au clavier, ou branche deux manettes."))
                Label(L("Manette · Stick gauche ou croix directionnelle, A pour le turbo, B ou gâchette gauche pour le frein, Menu pour la pause."), systemImage: "gamecontroller")
                Label(L("PlayStation · Croix pour le turbo, Rond ou L2 pour freiner, Triangle pour la vue, Options pour la pause."), systemImage: "gamecontroller.fill")
                Label(L("Vue pilote en solo : choisis-la au départ ou avec le bouton volant en course. C au clavier, Y à la manette. La mini-carte montre les portes ; la flèche suit ton regard. Le réglage Réduire les animations stabilise le champ de vision."), systemImage: "steeringwheel")
                Text(L("La confiture ralentit, le café dérape, la tartine fait sauter. Les tasses et les céréales font de très mauvais pare-chocs."))
                Button(L("C’EST PARTI")) { showHelp = false }.buttonStyle(ArcadeButtonStyle())
            }.padding(30)
        }.frame(minWidth: 340, idealWidth: 580).background(Palette.cobalt).foregroundStyle(Palette.paper)
    }

    #endif

    private func launchSelection() {
        guard let action = afterDismiss else { return }
        afterDismiss = nil
        startRace(event: action)
    }

    private func startRace(demo: Bool = false, event: CareerStart? = nil) {
        var chapter: String?
        var save: SavedCup?
        var season = false
        var stage: String?
        var tutorial = false
        var challenge: GhostChallenge?
        switch event {
        case .chapter(let id): chapter = id
        case .resume(let snapshot): save = snapshot
        case .season: season = true
        case .stage(let id): stage = id
        case .tutorial: tutorial = true
        case .challenge(let entry): challenge = entry
        case nil: break
        }
        let args = ProcessInfo.processInfo.arguments
        let preferredMode = args.contains("--cockpit") ? RaceCameraMode.cockpit
            : args.contains("--overview") ? .overview : RaceCameraMode(rawValue: cameraPreference) ?? .overview
        let restored = save.flatMap { RaceEngine(resuming: $0.state) }
        if let save {
            guard let restored, let lead = save.players.first,
                  let driverIndex = Driver.roster.firstIndex(where: { $0.id == save.state.driverIDs.first }) else { return }
            primary = lead
            secondary = save.players.count == 2 ? save.players[1] : (lead == .one ? .two : .one)
            selected = driverIndex
            duo = save.players.count == 2
            if duo, let second = Driver.roster.firstIndex(where: { $0.id == save.state.driverIDs[1] }) {
                secondSelected = second
            }
            raceMode = restored.mode
            spicy = restored.difficulty == .spicy
            let firstTrack = restored.mode.itinerary.first ?? restored.track
            selectedTrack = tracks.firstIndex(where: { $0.id == firstTrack.id }) ?? 0
            selectingSecond = false
        }
        let eventTrack = tracks.first(where: { $0.id == chapter })
        let track = challenge?.track ?? restored?.track ?? eventTrack ?? (tutorial ? .standard : chosenTrack)
        let solo = chapter != nil || season || stage != nil || tutorial || challenge != nil
        let duel = duo && !solo
        let mode: RaceMode = tutorial || challenge != nil ? .timeTrial : (solo ? .freeLaps : raceMode)
        let difficulty: RaceDifficulty = challenge?.difficulty ?? (spicy && !tutorial ? .spicy : .picnic)
        let first = challenge?.driver ?? Driver.roster[selected]
        var paints = [LocalCareer.shared.history(primary).paint(for: first)]
        if duel { paints.append(LocalCareer.shared.history(secondary).paint(for: Driver.roster[secondSelected])) }
        let next = GameSession(driver: first, difficulty: difficulty,
                               sound: soundEnabled, demo: demo, secondDriver: duel ? Driver.roster[secondSelected] : nil,
                               track: track, cameraMode: tutorial ? .overview : preferredMode, mode: mode,
                               grandPrix: chapter != nil, resume: restored, guest: primary == .guest,
                               bodyKit: LocalCareer.shared.history(primary).equipped, paints: paints,
                               season: season, stage: stage, tutorial: tutorial, challenge: challenge?.ghost)
        currentEvent = save == nil ? event : nil
        var advance: (() -> Void)?
        if let chapter, let index = GrandPrixChapter.all.firstIndex(where: { $0.trackID == chapter }),
           GrandPrixChapter.all.indices.contains(index + 1) {
            let nextID = GrandPrixChapter.all[index + 1].trackID
            advance = {
                session?.stop()
                startRace(demo: demo, event: .chapter(nextID))
            }
        }
        next.career = CareerRun(players: duel ? [primary, secondary] : [primary], resume: save, advance: advance)
        session = next
    }

    #if !os(tvOS)
    private func eyebrow(_ text: String) -> some View {
        Text(L(text)).font(.system(size: 10, weight: .black, design: .rounded)).tracking(1.4).foregroundStyle(Palette.cyan)
    }
    private func playerSelector(_ label: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(L(label), action: action).font(.system(.caption, design: .rounded).weight(.black))
            .lineLimit(1).minimumScaleFactor(0.75)
            .padding(.horizontal, 13).padding(.vertical, 9)
            .foregroundStyle(active ? Palette.ink : Palette.paper)
            .background(active ? Palette.yellow : Palette.ink, in: Capsule())
            .buttonStyle(.plain)
    }
    private func roundButton(_ symbol: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(.body, design: .rounded).weight(.black))
                .frame(width: 44, height: 44)
                .background(Palette.ink.opacity(0.65), in: Circle())
                .overlay(Circle().strokeBorder(Palette.paper.opacity(0.22), lineWidth: 1))
        }.buttonStyle(.plain).accessibilityLabel(L(label))
    }
    private func hazardLabel(_ symbol: String, _ title: String, _ color: Color) -> some View {
        Label(L(title), systemImage: symbol).font(.system(size: 10, weight: .black, design: .rounded))
            .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity)
            .foregroundStyle(Palette.ink).background(color, in: Capsule())
    }
    #endif
}

struct ArcadeBackdrop: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [Palette.electric, Palette.cobalt, Palette.ink], startPoint: .topLeading, endPoint: .bottomTrailing)
            GeometryReader { geometry in
                Path { path in
                    let w = geometry.size.width, h = geometry.size.height
                    path.move(to: CGPoint(x: w * 0.68, y: -h * 0.1))
                    path.addLine(to: CGPoint(x: w * 0.96, y: -h * 0.1))
                    path.addLine(to: CGPoint(x: w * 0.42, y: h * 1.1))
                    path.addLine(to: CGPoint(x: w * 0.14, y: h * 1.1))
                    path.closeSubpath()
                }.fill(Color.white.opacity(0.025))
            }
        }.ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true)
    }
}

extension Driver {
    var crewName: String { id == "malia" ? "Malia Doux et Pampy" : name }

    @MainActor func garageAnnouncement(in mode: RaceMode) -> String {
        let detail = mode == .sprint ? "Même vitesse, même adhérence."
            : "Vitesse \(speedRating) sur 100 · Tenue \(gripRating) sur 100"
        return L(vehicleName) + " · " + L(detail)
    }
}

struct GarageSeatBadges: View {
    let seats: GarageSeats
    let size: CGFloat

    var body: some View {
        if !seats.numbers.isEmpty {
            HStack(spacing: 0) {
                ForEach(seats.numbers, id: \.self) { number in
                    Text(L("J\(number)"))
                        .font(.system(size: size, weight: .black, design: .rounded))
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .padding(.horizontal, size * 0.23)
                        .padding(.vertical, 1)
                        .background(number == 1 ? Palette.cyan : Palette.mint)
                }
            }
            .foregroundStyle(Palette.ink)
            .clipShape(RoundedRectangle(cornerRadius: size * 0.38))
            .overlay(RoundedRectangle(cornerRadius: size * 0.38).stroke(Palette.ink, lineWidth: 1.5))
            .padding(2)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }
}

struct GarageRatings: View {
    let driver: Driver
    let mode: RaceMode

    var body: some View {
        if mode == .sprint {
            Label(L("Même vitesse, même adhérence."), systemImage: "equal.circle.fill")
                .font(.callout.bold()).foregroundStyle(Palette.yellow)
        } else {
            HStack(spacing: 20) {
                stat("Vitesse", driver.speedRating)
                stat("Tenue", driver.gripRating)
            }
            .font(.system(.caption, design: .rounded).weight(.bold))
            .lineLimit(1).minimumScaleFactor(0.75)
        }
    }

    private func stat(_ title: String, _ score: Int) -> some View {
        VStack(spacing: 5) {
            HStack(spacing: 4) {
                Text(L(title).uppercased())
                Spacer(minLength: 0)
                Text("\(score)/100").monospacedDigit().foregroundStyle(Palette.yellow)
            }
            ProgressView(value: Double(score), total: 100).tint(Palette.yellow)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(L(title))
        .accessibilityValue(L("\(score) sur 100"))
    }
}

struct VehiclePortrait: View {
    let index: Int
    var body: some View {
        let driver = Driver.roster[index]
        Image("Vehicle" + driver.id.capitalized)
            .resizable().scaledToFit()
            .aspectRatio(4.0 / 3.0, contentMode: .fit)
            .background(Palette.cobalt)
            .background {
                RoundedRectangle(cornerRadius: 8)
                    .fill(Color(hex: driver.colorHex))
                    .padding(-3)
                    .shadow(color: Palette.ink, radius: 0, y: 5)
            }
            .accessibilityLabel(L("\(driver.vehicleName), le bolide de \(driver.name)"))
    }
}
