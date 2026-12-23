import SwiftUI
import Accessibility
import RealityKit
import GameController
import AVFoundation
import TurboMietteCore
#if DEBUG && os(iOS) && targetEnvironment(simulator)
import CoreFoundation
#endif

@MainActor
final class GameSession: ObservableObject {
    let id = UUID()
    let engine: RaceEngine
    private(set) var minimapFrame: MinimapFrame
    private(set) var audio: ArcadeAudio
    private(set) var world = RaceWorld()
    @Published var saveFailed = false
    @Published var ghostVisible = true {
        didSet { world.showGhost = ghostVisible }
    }
    @Published private(set) var rankedTicket: String?
    private var attemptID = UUID()
    let legacyTime: Double?
    let demo: Bool
    let guest: Bool
    let bodyKit: BodyKit
    private let paints: [ToyPaint]
    let challenge: RaceGhost?
    private(set) var lesson: DrivingLesson?
    var practice: Bool { challenge != nil || lesson != nil }
    var seasonCup: Bool { engine.seasonStatus?.standalone == false }
    var awardsCup: Bool { engine.mode.awardsCup || seasonCup }
    var trophyName: String {
        if seasonCup { return SeasonChampionship.current.title }
        return engine.mode.isCircuitCup ? engine.mode.cupTitle : "Championnat"
    }
    var career = CareerRun()
    var replay = RaceHighlight()
    private var lastSignals: [Int: DriverSignals] = [:]
    private var recordedRound = 0
    private(set) var preferences = ArcadePreferences()
    private var systemReduceMotion = false
    var comfortable: Bool { preferences.comfort || systemReduceMotion }
    var resultFadeDuration: Double { comfortable ? 0 : 0.55 }
    private var brakeInputs: [Bool] = [false, false]

    private func drivingNow(_ racer: RacerState) -> Bool {
        !demo && racer.isHuman && engine.phase == .racing && !racer.isFinished
            && !racer.isEliminated && !racer.isFalling && engine.recoveryTimeRemaining(for: racer.id) <= 0
    }

    func brakingNow(_ racer: RacerState) -> Bool {
        guard let player = racer.playerIndex else { return false }
        return brakeInputs[player] && drivingNow(racer)
    }

    func driftReady(_ racer: RacerState) -> Bool {
        racer.driftChargeReady && drivingNow(racer)
    }

    @Published var showingSettings = false

    func applyPreferences(reduceMotion: Bool) {
        preferences = ArcadePreferences()
        systemReduceMotion = reduceMotion
        if world.reduceMotion != comfortable {
            world.reduceMotion = comfortable
            // Neither the pause menu nor the results screen advances the race.
            world.sync(engine: engine, dt: 0)
        }
        audio.apply(preferences)
        controllers.preferences = preferences
        revision += 1
    }
    @Published var revision = 0
    @Published var paused = false
    @Published private(set) var interruption: String?
    @Published var soundEnabled: Bool
    @Published private(set) var cameraMode: RaceCameraMode
    var supportsCockpit: Bool { engine.racers.filter(\.isHuman).count == 1 }
    @Published var message = ""
    var steerLeft = false {
        didSet { if steerLeft && !oldValue && !steerRight { lessonPress(RaceInput(steering: 1)) } }
    }
    var steerRight = false {
        didSet { if steerRight && !oldValue && !steerLeft { lessonPress(RaceInput(steering: -1)) } }
    }
    var braking = false {
        didSet { if braking && !oldValue { lessonPress(RaceInput(brake: true)) } }
    }
    var boosting = false
    var secondLeft = false
    var secondRight = false
    var secondBrake = false
    var secondBoost = false
    var keys: Set<UInt16> = []
    var subscription: EventSubscription?
    private var elapsed = 0.0
    private var hudElapsed = 0.0
    private var messageUntil = 0.0
    private var boostPulseUntil: [Int: Double] = [:]
    func showsBoostPulse(for player: Int) -> Bool { elapsed < boostPulseUntil[player, default: 0] }
    private var lastCountdown = 4
    private var controllerPauseDown = false
    private var cameraSwitchDown = false
    private let controllers: ControllerInput
    private var sceneActive = true
    @Published private(set) var waitingForPlayer: Int?
    #if os(tvOS)
    @Published private(set) var exitFromGrid = false
    #endif
    var controllerLabels: [String?] { controllers.labels }
    var showingResults: Bool { engine.phase == .roundOver || engine.phase == .finished }
    private var isStopped = false

    init(driver: Driver, difficulty: RaceDifficulty, sound: Bool, demo: Bool = false, secondDriver: Driver? = nil, track: BreakfastTrack = .standard, cameraMode: RaceCameraMode = .overview, mode: RaceMode = .championship, grandPrix: Bool = false, resume: RaceEngine? = nil, guest: Bool = false,
         bodyKit: BodyKit = .standard, paints: [ToyPaint] = [], season: Bool = false, stage: String? = nil,
         tutorial: Bool = false, challenge: RaceGhost? = nil) {
        self.bodyKit = bodyKit
        self.paints = paints
        self.challenge = challenge
        lesson = tutorial ? DrivingLesson() : nil
        let localTrial = mode == .timeTrial && !demo && !guest && !tutorial && challenge == nil
        let key = RaceGhost.storageKey(trackID: track.id, driverID: driver.id, difficulty: difficulty)
        let ghost = localTrial ? TimeTrialRecords.read(key: key) : challenge
        let oldKey = RaceGhost.previousStorageKey(trackID: track.id, driverID: driver.id, difficulty: difficulty)
        legacyTime = localTrial ? TimeTrialRecords.read(key: oldKey)?.finishTime : nil
        self.guest = guest
        engine = resume ?? RaceEngine(player: driver, secondPlayer: secondDriver, difficulty: difficulty, seed: demo ? 3 : UInt64.random(in: 1...UInt64.max), track: track, mode: mode, ghost: ghost, grandPrix: grandPrix, season: season, specialStageID: stage)
        minimapFrame = MinimapFrame(track: engine.track, guided: engine.hasRouteGuidance)
        audio = ArcadeAudio(trackID: engine.track.id, duel: engine.racers.contains { $0.playerIndex == 1 })
        controllers = ControllerInput(players: engine.racers.filter(\.isHuman).count, demo: demo)
        self.demo = demo
        self.soundEnabled = sound
        self.cameraMode = cameraMode.effectiveMode(localPlayerCount: engine.racers.filter(\.isHuman).count)
        world.cameraMode = self.cameraMode
        world.setBodyKits([bodyKit.rawValue], paints: paints)
        world.build(engine: engine)
        audio.setEnabled(sound)
        controllers.preferences = preferences
        if let waiting = controllers.waitingFor {
            waitingForPlayer = waiting
            paused = true
            engine.paused = true
        }
    }

    private func beginRankedAttempt() {
        let attempt = UUID()
        attemptID = attempt
        rankedTicket = nil
        guard !practice, engine.mode == .timeTrial, !demo, !guest, let driver = engine.player?.driver else { return }
        Task { [weak self, track = engine.track.id, difficulty = engine.difficulty] in
            let ticket = await OnlineRecords.shared.begin(track: track, difficulty: difficulty, driver: driver.id)
            guard let self, self.attemptID == attempt, !self.isStopped else { return }
            self.rankedTicket = ticket
        }
    }

    func start() {
        isStopped = false
        if !showingResults && engine.roundTime == 0 && rankedTicket == nil { beginRankedAttempt() }
        if !paused && sceneActive { audio.start() }
        GCController.startWirelessControllerDiscovery(completionHandler: nil)
    }

    func stop() {
        isStopped = true
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        releaseCupStart()
        #endif
        subscription?.cancel()
        subscription = nil
        controllers.stopFeedback()
        audio.stop()
        GCController.stopWirelessControllerDiscovery()
        clearInput()
    }

    func setPaused(_ value: Bool) {
        guard !isStopped, !showingResults, paused != value else { return }
        if !value {
            guard !showingSettings, sceneActive, controllers.waitingFor == nil else { return }
            controllers.releaseBeforeDriving()
            interruption = nil
        }
        paused = value
        engine.paused = value
        clearInput()
        if value {
            controllers.stopFeedback()
            audio.stop()
        } else { audio.start() }
    }

    func interruptAudio() {
        guard !isStopped else { return }
        if !paused && !showingResults { interruption = "Son interrompu · course suspendue" }
        if showingResults {
            audio.stop()
            controllers.stopFeedback()
        } else { setPaused(true) }
    }

    func setSceneActive(_ active: Bool) {
        guard !isStopped, sceneActive != active else { return }
        sceneActive = active
        clearInput()
        if showingResults {
            // Keep the podium and any pending score submission on screen.
            if active { audio.start() } else { interruptAudio() }
        } else if !active {
            if !paused { interruption = "Jeu interrompu · reprends quand tu es prêt." }
            setPaused(true)
        }
    }

    func controllerDisconnected(_ controller: GCController) {
        guard !isStopped, controllers.disconnect(controller) else { return }
        updateControllerStatus()
    }

    func useLocalControls() {
        controllers.useLocalControls()
        updateControllerStatus()
    }

    private func updateControllerStatus() {
        guard !showingResults else { return }
        if waitingForPlayer != controllers.waitingFor { waitingForPlayer = controllers.waitingFor }
        if waitingForPlayer != nil { setPaused(true) }
    }

    func toggleSound() {
        soundEnabled.toggle()
        UserDefaults.standard.set(soundEnabled, forKey: "soundEnabled")
        audio.setEnabled(soundEnabled)
    }

    func toggleCamera() {
        guard supportsCockpit, !isStopped else { return }
        cameraMode = cameraMode == .cockpit ? .overview : .cockpit
        UserDefaults.standard.set(cameraMode.rawValue, forKey: "raceCameraMode")
        world.cameraMode = cameraMode
        world.sync(engine: engine, dt: 0)
    }

    func nextRound() {
        clearInput()
        let previousTrack = engine.track.specialStageID ?? engine.track.id
        controllers.releaseBeforeDriving()
        replay = RaceHighlight()
        lastSignals.removeAll(keepingCapacity: true)
        engine.startNextRound()
        minimapFrame = MinimapFrame(track: engine.track, guided: engine.hasRouteGuidance)
        beginRankedAttempt()
        if previousTrack != (engine.track.specialStageID ?? engine.track.id) {
            subscription?.cancel()
            subscription = nil
            let reduced = world.reduceMotion
            world = RaceWorld()
            world.cameraMode = cameraMode
            world.reduceMotion = reduced
            world.setBodyKits([bodyKit.rawValue], paints: paints)
            world.build(engine: engine)
            audio.stop()
            audio = ArcadeAudio(trackID: engine.track.id, duel: engine.racers.contains { $0.playerIndex == 1 })
            audio.setEnabled(soundEnabled)
        }
        updateControllerStatus()
        if sceneActive && !paused { audio.start() }
        world.prepareGhost(engine: engine)
        saveFailed = false
        boostPulseUntil.removeAll(keepingCapacity: true)
        lastCountdown = 4
        message = ""
        world.resetCameraMotion()
        world.sync(engine: engine, dt: 0)
        revision += 1
    }

    // Report a short tap to the coach without latching a steering or braking
    // command into the next physics update. Held keys and pads use tick(dt:).
    private func lessonPress(_ input: RaceInput) {
        guard lesson != nil, !isStopped, sceneActive, !paused,
              engine.phase == .racing, let player = engine.player else { return }
        if lesson?.observeControl(input, player: player) == true { revision += 1 }
    }

    func clearInput() {
        keys.removeAll()
        brakeInputs[0] = false
        brakeInputs[1] = false
        steerLeft = false; steerRight = false; braking = false; boosting = false
        secondLeft = false; secondRight = false; secondBrake = false; secondBoost = false
    }

    #if DEBUG && os(iOS) && targetEnvironment(simulator)
    // Opt in per process. No process identifiers or payloads cross the simulator.
    private static var cameraProbe = ProcessInfo.processInfo.environment["TM_CAMERA_PROBE"].flatMap { UUID(uuidString: $0) }
    private var firstFrameRound = 0
    private static let cupProbe = ProcessInfo.processInfo.environment["TM_CUP_PROBE"].flatMap { UUID(uuidString: $0) }
    private var displayedRound = 0
    private static weak var openingCup: GameSession?
    private static let cupObserver = NSObject()
    private var cupStartTopic: String?

    // launch() and the tap that loads the next room can both outlive a
    // short demo. Hold only rounds whose podium XCTest will wait for.
    // Subscribe before signalling the frame to avoid a lost reply.
    private func holdCupStart(_ topic: String) {
        Self.openingCup = self
        cupStartTopic = topic
        let observer = Unmanaged.passUnretained(Self.cupObserver).toOpaque()
        CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(), observer, {
            _, _, name, _, _ in
            guard let name else { return }
            let topic = name.rawValue as String
            DispatchQueue.main.async {
                guard let session = GameSession.openingCup, session.cupStartTopic == topic else { return }
                session.releaseCupStart()
            }
        }, topic as CFString, nil, .deliverImmediately)
    }

    private func releaseCupStart() {
        guard let topic = cupStartTopic else { return }
        cupStartTopic = nil
        Self.openingCup = nil
        let observer = Unmanaged.passUnretained(Self.cupObserver).toOpaque()
        CFNotificationCenterRemoveObserver(CFNotificationCenterGetDarwinNotifyCenter(), observer,
                                           CFNotificationName(rawValue: topic as CFString), nil)
    }

    // The engine finishes before the scene and SwiftUI have updated. Observe
    // the actual panel's lifetime, including its optional fade, before XCUI
    // takes a snapshot. Leaving the panel cancels this task.
    func observeCupPanel(round: Int) async {
        guard let probe = Self.cupProbe, demo, engine.mode.isCircuitCup else { return }
        try? await Task.sleep(for: .seconds(resultFadeDuration))
        guard !Task.isCancelled, !isStopped, !paused, showingResults,
              recordedRound == round, engine.roundNumber == round, displayedRound != round else { return }
        displayedRound = round
        let topic = "fr.pieper.turbomiette.cup.\(probe.uuidString).\(round).panel"
        let name = CFNotificationName(rawValue: topic as CFString)
        CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), name, nil, nil, true)
    }
    #endif

    func tick(dt rawDT: Double) {
        guard !isStopped else { return }
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        guard cupStartTopic == nil else { return }
        #endif
        let dt = rawDT.isFinite ? min(0.25, max(0, rawDT)) : 0
        guard sceneActive else { return }
        controllers.poll(racing: !paused && !showingResults, allowJoin: !showingSettings && !showingResults)
        updateControllerStatus()
        let keyboard = GCKeyboard.coalesced?.keyboardInput
        func key(_ code: GCKeyCode) -> Bool { keyboard?.button(forKeyCode: code)?.isPressed ?? false }
        #if os(macOS)
        let pauseDown = controllers.pause
        let cameraDown = controllers.camera
        #else
        let pauseDown = controllers.pause || key(.escape) || key(.keyP)
        let cameraDown = controllers.camera || key(.keyC)
        #endif
        if pauseDown && !controllerPauseDown && !showingSettings {
            #if os(tvOS)
            // UIKit may also deliver Back via onExitCommand. Never toggle twice.
            if waitingForPlayer != nil { exitFromGrid = true }
            else { setPaused(true) }
            #else
            setPaused(!paused)
            #endif
        }
        controllerPauseDown = pauseDown
        if cameraDown && !cameraSwitchDown && !paused && !showingResults { toggleCamera() }
        cameraSwitchDown = cameraDown
        guard !paused else { return }
        elapsed += dt
        let steering = (steerLeft || keys.contains(123) || keys.contains(0) || keys.contains(12) || key(.leftArrow) || key(.keyA) || key(.keyQ) ? 1.0 : 0)
            - (steerRight || keys.contains(124) || keys.contains(2) || key(.rightArrow) || key(.keyD) ? 1.0 : 0)
        var input = RaceInput(steering: steering, brake: braking || keys.contains(56) || key(.leftShift),
                              boost: boosting || keys.contains(49) || key(.spacebar))
        var second = RaceInput(steering: (secondLeft || keys.contains(38) || key(.keyJ) ? 1 : 0) - (secondRight || keys.contains(40) || key(.keyL) ? 1 : 0), brake: secondBrake || keys.contains(46) || key(.keyM), boost: secondBoost || keys.contains(45) || key(.keyN))
        if preferences.invertKeys {
            input.brake = braking || keys.contains(49) || key(.spacebar)
            input.boost = boosting || keys.contains(56) || key(.leftShift)
            second.brake = secondBrake || keys.contains(45) || key(.keyN)
            second.boost = secondBoost || keys.contains(46) || key(.keyM)
        }
        controllers.merge(into: &input, player: 0)
        controllers.merge(into: &second, player: 1)
        brakeInputs[0] = input.brake
        brakeInputs[1] = second.brake
        if EnduranceProfile.enabled { EnduranceProfile.shared.frame(dt: rawDT, engine: engine) }
        if demo { engine.updateDemo(dt: dt) }
        else { engine.update(dt: dt, input: input, secondInput: second) }
        if lesson?.complete == false, engine.phase == .racing, let player = engine.player {
            lesson?.observe(input, player: player)
        }
        if showingResults && recordedRound != engine.roundNumber {
            recordedRound = engine.roundNumber
            controllers.stopFeedback()
            if !demo && !practice { career.record(engine) }
            #if DEBUG && os(iOS) && targetEnvironment(simulator)
            // Wake the simulator test once per completed round. It must
            // still find the visible podium and operate the real controls.
            if let probe = Self.cupProbe, demo, engine.mode.isCircuitCup {
                let topic = "fr.pieper.turbomiette.cup.\(probe.uuidString).\(recordedRound)"
                let name = CFNotificationName(rawValue: topic as CFString)
                CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), name, nil, nil, true)
            }
            #endif
        }
        world.braking = brakeInputs
        world.sync(engine: engine, dt: dt)
        let count = Int(ceil(engine.phaseTime))
        if engine.phase == .countdown && count != lastCountdown { lastCountdown = count; audio.play(effect: .countdown) }
        let events = engine.drainEvents()
        replay.record(engine, events: events)
        for event in events {
            let player = engine.racers.first(where: { $0.id == event.racerID })?.playerIndex
            if let player {
                switch event.kind {
                case .collision, .fall, .boost, .driftReward, .finishedRacer:
                    controllers.vibrate(player: player, intensity: event.kind == .fall ? 0.8 : 0.44, time: elapsed)
                default: break
                }
            }
            switch event.kind {
            case .collision: audio.play(effect: .collision, player: player)
            case .boost: audio.play(effect: .boost, player: player)
            case .driftReward:
                if let racer = engine.racers.first(where: { $0.id == event.racerID && $0.isHuman }) {
                    boostPulseUntil[racer.playerIndex ?? 0] = elapsed + 0.55
                    let prefix = racer.playerIndex == 1 ? "J2 · " : ""
                    let percent = Int((event.intensity * 100).rounded())
                    let gain = percent == 0 ? "moins de 1 %" : "+\(percent) %"
                    message = prefix + "DÉRAPAGE · TURBO " + gain
                    messageUntil = elapsed + 1.1
                }
            case .raceStarted: audio.play(effect: .go)
            case .eliminated, .fall:
                audio.play(effect: .elimination, player: player)
                if let racerID = event.racerID, let racer = engine.racers.first(where: { $0.id == racerID && $0.isHuman }) {
                    let recovering = engine.recoveryTimeRemaining(for: racerID) > 0
                    let player = racer.playerIndex == 1 ? "J2 · " : ""
                    message = player + (recovering ? "CHUTE ! RETOUR EN PISTE…" : "SOUS LA TABLE ! LA REVANCHE ARRIVE.")
                    messageUntil = elapsed + (recovering ? 1.8 : 2.5)
                }
            case .roundWon:
                clearInput()
                if engine.mode != .timeTrial || engine.improvedRecord {
                    audio.play(effect: engine.phase == .finished && awardsCup ? .champion : .win)
                }
            case .finishedRacer:
                if !demo, !guest, !practice, engine.mode == .timeTrial, engine.improvedRecord, let ghost = engine.personalGhost {
                    Task {
                        do { try await TimeTrialRecords.shared.save(ghost) }
                        catch { saveFailed = true }
                    }
                }
                audio.play(effect: .finish, player: player)
                if let racer = engine.racers.first(where: { $0.id == event.racerID && $0.isHuman }) {
                    let othersRacing = engine.racers.contains { $0.isHuman && !$0.isFinished }
                    message = "\(racer.isPlayer ? "J1" : "J2") À TABLE !" + (othersRacing ? " L’AUTRE PILOTE TERMINE SA COURSE." : " ON RAMASSE LES CHRONOS.")
                    messageUntil = elapsed + 3
                }
            case .jump:
                if event.racerID == engine.racers.first(where: \.isPlayer)?.id { message = "TARTINE AIRLINES !"; messageUntil = elapsed + 1.5 }
            }
            if world.effect(event: event, engine: engine) { audio.play(effect: .firework) }
        }
        if !message.isEmpty && elapsed > messageUntil { message = "" }
        updateSignals()
        audio.update(race: engine)
        hudElapsed += dt
        if hudElapsed > 0.08 {
            revision += 1
            hudElapsed = 0
            #if DEBUG && os(iOS) && targetEnvironment(simulator)
            // Real SceneEvents.Update, after the world and HUD have both advanced.
            if let probe = Self.cupProbe, demo, engine.mode.isCircuitCup,
               firstFrameRound != engine.roundNumber {
                firstFrameRound = engine.roundNumber
                let topic = "fr.pieper.turbomiette.cup.\(probe.uuidString).\(firstFrameRound).frame"
                let heldRounds = Int(ProcessInfo.processInfo.environment["TM_CUP_HOLD"] ?? "") ?? 0
                if firstFrameRound <= heldRounds {
                    holdCupStart(topic + ".drive")
                }
                let name = CFNotificationName(rawValue: topic as CFString)
                CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), name, nil, nil, true)
            }
            if let probe = Self.cameraProbe {
                Self.cameraProbe = nil
                let name = CFNotificationName(rawValue: "fr.pieper.turbomiette.camera.\(probe.uuidString)" as CFString)
                CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), name, nil, nil, true)
            }
            #endif
        }
    }

    private struct DriverSignals {
        let missed: Bool
        let needsCharge: Bool
        let finalStraight: Bool
    }

    private func updateSignals() {
        guard engine.phase == .racing else { return }
        for racer in engine.racers where racer.isHuman && !racer.isFinished {
            guard let index = racer.playerIndex else { continue }
            let now = DriverSignals(missed: racer.missedCheckpoint,
                                    needsCharge: racer.boostCharge <= RacerState.boostStartCharge,
                                    finalStraight: racer.completedLaps == engine.lapsToFinish - 1
                                        && racer.passedCheckpoints == engine.track.checkpoints.count)
            let previous = lastSignals.updateValue(now, forKey: index)
            guard let previous else { continue }
            let tag = supportsCockpit ? "" : "J\(index + 1) · "
            if now.missed && !previous.missed {
                audio.play(effect: .missedGate, player: index)
                controllers.vibrate(player: index, intensity: 0.58, time: elapsed)
                message = tag + "PORTE OUBLIÉE · SUIS LA FLÈCHE"
                messageUntil = elapsed + 1.5
            } else if now.finalStraight && !previous.finalStraight {
                audio.play(effect: .finalStraight, player: index)
                message = tag + "DERNIÈRE LIGNE DROITE !"
                messageUntil = elapsed + 1.4
            } else if previous.needsCharge && !now.needsCharge {
                audio.play(effect: .turboReady, player: index)
                boostPulseUntil[index] = elapsed + 0.55
            }
        }
    }
}

struct RaceScreen: View {
    @ObservedObject var session: GameSession
    let onExit: () -> Void
    let restart: () -> Void
    #if os(tvOS)
    @FocusState private var resumeFocused: Bool
    #endif
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver

    private var startSignal: RaceStartSignal? {
        let engine = session.engine
        return RaceStartSignal(countdown: engine.phase == .countdown ? engine.phaseTime : nil,
                               racingTime: engine.phase == .racing ? engine.roundTime : nil, translate: L)
    }

    var body: some View {
        GeometryReader { geometry in
            let start = startSignal
            let compact = geometry.size.height < 550
            let covered = session.paused || session.showingSettings
            let raceObscured = covered || session.showingResults
            ZStack {
                // Measure after expanding the canvas. Measuring the outer safe
                // area first left black strips below and beside the 3D surface.
                GeometryReader { canvas in
                    RaceRealityView(session: session)
                        .id(session.engine.track.specialStageID ?? session.engine.track.id)
                        #if targetEnvironment(simulator)
                        // Reduce the virtual GPU's render targets, keeping the native
                        // canvas aspect, the HUD and every touch target at full size.
                        .frame(width: canvas.size.width / 4, height: canvas.size.height / 4)
                        .scaleEffect(4)
                        #endif
                        .frame(width: canvas.size.width, height: canvas.size.height)
                        .onAppear { session.world.resize(size: canvas.size, engine: session.engine) }
                        .onChange(of: session.engine.track.specialStageID ?? session.engine.track.id) { _, _ in session.world.resize(size: canvas.size, engine: session.engine) }
                        .onChange(of: canvas.size) { _, size in session.world.resize(size: size, engine: session.engine) }
                }
                .overlay {
                    if session.cameraMode == .overview && !covered && !session.showingResults {
                        RaceDriverBadges(session: session, solo: session.supportsCockpit)
                    }
                }
                .ignoresSafeArea()
                .allowsHitTesting(false)
                .accessibilityLabel(L("Circuit \(session.engine.track.name) en trois dimensions"))
                .accessibilityHidden(raceObscured)
                VStack(spacing: 0) {
                    // Keep the finish times through deceleration. Once results take
                    // over, remove the individual racer elements from the hierarchy.
                    if !session.showingResults {
                        #if os(tvOS)
                        if !session.paused { tvHUD }
                        #else
                        hud(compact: compact)
                        #endif
                    }
                    Spacer()
                    if !session.showingResults && !session.message.isEmpty && (session.lesson == nil || !compact) {
                        Text(L(session.message)).font(.system(.headline, design: .rounded).weight(.black))
                            .padding(12).background(Palette.yellow, in: Capsule()).padding(.bottom, 12)
                    }
                    if let lesson = session.lesson, !session.paused && session.engine.phase == .racing {
                        LessonPrompt(lesson: lesson, preferences: session.preferences)
                    }
                    if session.message.isEmpty && !session.paused && session.engine.phase == .racing,
                       let status = session.engine.grandPrixStatus {
                        Text(L(status.hint))
                            .font(.system(compact ? .caption : .headline, design: .rounded).bold())
                            .multilineTextAlignment(.center).foregroundStyle(Palette.paper)
                            .padding(10).background(Palette.ink.opacity(0.95), in: RoundedRectangle(cornerRadius: 16))
                            .accessibilityIdentifier("grandPrixHint")
                    }
                    #if !os(tvOS)
                    if !covered && (session.engine.phase == .racing || session.engine.phase == .countdown) {
                        controls(metrics: RaceControlMetrics(availableSize: CGSize(
                            width: geometry.size.width - (compact ? 32 : 52),
                            height: geometry.size.height), compact: compact))
                    }
                    #endif
                }.padding(.horizontal, compact ? 16 : 26).padding(.top, compact ? 9 : 18).padding(.bottom, compact ? 12 : 24)
                // Preserve the view under the dimmer without exposing its controls
                // to touch or VoiceOver while the pause menu has focus.
                .allowsHitTesting(!raceObscured)
                .accessibilityHidden(raceObscured)
                if let start, !covered {
                    if start.lights > 0 {
                        countdownCard(start, compact: compact)
                    } else {
                        Text(start.spoken.uppercased())
                            .font(.system(size: compact ? 22 : 44, weight: .black, design: .rounded))
                            .foregroundStyle(Palette.ink)
                            .padding(.horizontal, 16).padding(.vertical, 5)
                            .background(Palette.mint, in: Capsule())
                            .overlay(Capsule().stroke(Palette.ink, lineWidth: 3))
                            .accessibilityLabel(start.spoken)
                            .position(x: geometry.size.width / 2, y: max(compact ? 150 : 196, geometry.size.height * 0.32))
                            .allowsHitTesting(false)
                    }
                }
                if session.engine.phase == .finishing && !session.paused {
                    Text(L("À TABLE ! ON RAMASSE LES CHRONOS."))
                        .font(.system(compact ? .caption : .headline, design: .rounded).weight(.black))
                        .padding(14).foregroundStyle(Palette.paper)
                        .background(Palette.ink.opacity(0.85), in: Capsule())
                        .allowsHitTesting(false)
                }
                if session.showingSettings {
                    ArcadeSettings(onClose: {
                        session.showingSettings = false
                        session.applyPreferences(reduceMotion: reduceMotion)
                    })
                } else if session.paused {
                    if let waiting = session.waitingForPlayer { controllerPanel(player: waiting) }
                    else {
                        #if os(tvOS)
                        pausePanel
                        #else
                        if compact { compactPause } else { pausePanel }
                        #endif
                    }
                }
                ZStack {
                    if !session.paused && (session.engine.phase == .roundOver || session.engine.phase == .finished) {
                        resultPanel(compact: geometry.size.height < 650, availableHeight: geometry.size.height)
                            .transition(.opacity)
                            #if DEBUG && os(iOS) && targetEnvironment(simulator)
                            .task(id: session.engine.roundNumber) { [round = session.engine.roundNumber] in
                                await session.observeCupPanel(round: round)
                            }
                            #endif
                    }
                }
                .animation(.easeOut(duration: session.resultFadeDuration), value: session.engine.phase)
                #if os(tvOS)
                if !session.showingSettings && !session.showingResults && (!session.paused || session.waitingForPlayer != nil) {
                    ControllerCapture { session.setPaused(true) }
                }
                #elseif os(macOS)
                KeyboardCapture(session: session).frame(width: 0, height: 0)
                #endif
            }.foregroundStyle(Palette.ink)
                // Observe only the four changes, never the frame clock or a pause.
                .onChange(of: start?.spoken, initial: true) { _, text in
                    if voiceOver, !covered, let text { AccessibilityNotification.Announcement(text).post() }
                }
                .onChange(of: session.engine.results.count) { previous, count in
                    guard voiceOver, !covered, !session.showingResults, count > previous else { return }
                    announceArrivals(after: previous)
                }
                .onAppear { session.applyPreferences(reduceMotion: reduceMotion) }
                .onChange(of: reduceMotion) { _, value in
                    session.applyPreferences(reduceMotion: value)
                }
        }
        #if os(tvOS)
        .onChange(of: session.exitFromGrid) { _, leave in
            if leave { session.stop(); onExit() }
        }
        .onExitCommand {
            if session.showingSettings {
                session.showingSettings = false
                session.applyPreferences(reduceMotion: reduceMotion)
            } else if session.showingResults || session.waitingForPlayer != nil { session.stop(); onExit() }
            else { session.setPaused(true) }
        }
        #endif
        #if os(iOS) || os(tvOS)
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification).receive(on: RunLoop.main)) { note in
            if let code = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
               code == AVAudioSession.InterruptionType.began.rawValue { session.interruptAudio() }
        }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.routeChangeNotification).receive(on: RunLoop.main)) { note in
            if let code = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
               code == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue { session.interruptAudio() }
        }
        #endif
        .onReceive(NotificationCenter.default.publisher(for: .GCControllerDidDisconnect)) { notification in
            if let controller = notification.object as? GCController { session.controllerDisconnected(controller) }
        }
        .onAppear { session.start() }
        .onDisappear { session.stop() }
        .onChange(of: session.engine.phase) { _, phase in
            if EnduranceProfile.enabled {
                if phase == .roundOver { session.nextRound() }
                if phase == .finished { restart() }
                return
            }
        }
    }

    private func announceArrivals(after previous: Int) {
        // Both cars can cross in the same frame. One post avoids the
        // second announcement cutting off the first driver's time.
        let engine = session.engine
        let duel = engine.racers.contains { $0.playerIndex == 1 }
        let arrivals = engine.results.dropFirst(previous).compactMap { result -> String? in
            guard let seat = engine.racers.first(where: { $0.id == result.racerID })?.playerIndex else { return nil }
            let who = duel ? L("Joueur \(seat + 1)") + ", " : ""
            return who + RaceFinish(isDNF: result.isDNF, time: result.finishTime).spoken
        }
        if !arrivals.isEmpty { AccessibilityNotification.Announcement(arrivals.joined(separator: ". ")).post() }
    }

    private func countdownCard(_ start: RaceStartSignal, compact: Bool) -> some View {
        let lesson = session.lesson != nil
        let sprint = session.engine.mode == .sprint
        let size: CGFloat = compact ? 56 : 96
        return VStack(spacing: compact ? 4 : 8) {
            Text(L(sprint ? "DUEL EXPRESS" : lesson ? "CONDUITE GUIDÉE" : "ON NE JOUE PAS AVEC LA NOURRITURE."))
                .font(.system(compact ? .caption : .subheadline, design: .monospaced).bold())
            HStack(spacing: size * 0.19) {
                Text(String(start.lights))
                    .font(.system(size: size, weight: .black, design: .rounded)).monospacedDigit()
                    .foregroundStyle(Palette.yellow)
                ForEach(0..<3) { index in
                    Circle().fill(index < start.lights ? Palette.yellow : Color(hex: 0x48577B))
                        .frame(width: size / 2, height: size / 2)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(start.spoken)
            if sprint {
                Label(L("Arrivée à la porte 1"), systemImage: "flag.checkered")
                    .font(.system(.title3, design: .rounded).bold())
                Text(L(session.engine.roundNumber == 1 ? "Même vitesse, même adhérence." : "Côtés inversés. Les deux temps s’additionnent."))
                    .font(.system(.caption, design: .rounded)).foregroundStyle(Palette.cyan)
            } else {
                Text(L(lesson ? "Ta voiture accélère toute seule." : "Enfin… presque."))
                    .font(.system(.title3, design: .rounded).bold())
                Text(L("Portes 1 → 2 → 3, puis arrivée."))
                    .font(.system(compact ? .caption : .subheadline, design: .rounded).bold())
                Text(L(lesson ? "Suis les consignes en bas de l’écran." : "Raccourcis libres entre les portes."))
                    .font(.system(.caption, design: .rounded)).foregroundStyle(Palette.cyan)
            }
        }
        .multilineTextAlignment(.center)
        .padding(compact ? 12 : 24).foregroundStyle(Palette.paper)
        .background(Palette.ink.opacity(0.96), in: RoundedRectangle(cornerRadius: 26))
        .allowsHitTesting(false)
    }

    // The compact HUD and the TV use the same per-driver prompt. A nil angle
    // means that a fall is still in progress and steering is unavailable.
    private struct GatePrompt {
        let title: String
        let announcement: String
        let angle: Double?
        let accent: Color?
        var warning: GripWarning? = nil
        var arrow: Color = Palette.yellow

        @MainActor var spoken: String {
            L(announcement) + (warning.map { ", " + $0.detail } ?? "")
        }
    }

    private func gatePrompt(for racer: RacerState, camera: RaceCameraMode) -> GatePrompt? {
        guard racer.isHuman else { return nil }
        let engine = session.engine
        let phase = RaceGateStep(for: racer, in: engine)
        guard phase != .done else { return nil }
        let index = racer.passedCheckpoints
        let progress = engine.mode == .sprint ? "" : "\(index) portes validées sur \(engine.gateCount), "
        if phase == .fall {
            return GatePrompt(title: "Chute !", announcement: progress + "Chute !", angle: nil, accent: Color(hex: 0xB61947))
        }
        let guide = engine.gateGuidance(for: racer)
        let angle = guidanceAngle(to: guide.target, for: racer, camera: camera)
        if phase == .land {
            return GatePrompt(title: "Retour en piste", announcement: progress + "retour en piste",
                              angle: angle, accent: Color(hex: 0x66F5E9))
        }
        if phase == .missed {
            let step = guide.returning ? "Reviens" : "Traverse"
            return GatePrompt(title: "Porte \(index + 1) · \(step)",
                              announcement: progress + "porte \(index + 1) oubliée. \(step).",
                              angle: angle, accent: guide.returning ? Palette.yellow : Color(hex: 0x66F5E9))
        }
        let finish = index == engine.gateCount
        let next = finish ? "prochaine étape : arrivée" : "prochaine porte : \(index + 1)"
        return GatePrompt(title: finish ? "Arrivée" : "Porte \(index + 1)",
                          announcement: engine.mode == .sprint ? "Arrivée à la porte 1" : progress + next,
                          angle: angle, accent: nil,
                          warning: GripWarning(surface: racer.surface.rawValue, jumpHeight: racer.jumpHeight, translate: L),
                          arrow: Color(hex: GatePaint.colour(index: index, finish: finish)))
    }

    private func guidanceAngle(to target: TMVector, for racer: RacerState, camera: RaceCameraMode) -> Double {
        let engine = session.engine
        if camera == .cockpit {
            return -RaceCockpitCamera.bearing(to: target, from: racer.position, heading: racer.heading)
        }
        let delta = target - racer.position
        let elevation = engine.track.elevation(at: target) - engine.track.elevation(at: racer.position)
        return atan2(delta.x, delta.y + elevation * tan(.pi / 12))
    }

    private func gripBadge(_ warning: GripWarning, size: CGFloat) -> some View {
        Text(warning.badge)
            .font(.system(size: size, weight: .black, design: .rounded))
            .lineLimit(1).minimumScaleFactor(0.8).foregroundStyle(Palette.ink)
            .padding(.horizontal, size * 0.4)
            .background(Color(hex: 0xFFBF68), in: RoundedRectangle(cornerRadius: size * 0.3))
    }

    private func gateLabel(_ prompt: GatePrompt, compact: Bool) -> some View {
        #if os(tvOS)
        let gap: CGFloat = 10
        let size: CGFloat = session.preferences.largeText ? 34 : 28
        #else
        let gap: CGFloat = 4
        let size: CGFloat = session.preferences.largeText ? 14 : (compact ? 9 : 10)
        #endif
        let highlighted = prompt.accent != nil
        return HStack(spacing: gap) {
            Image(systemName: prompt.angle == nil ? "arrow.down.to.line" : "location.north.fill")
                .foregroundStyle(prompt.angle == nil ? Palette.paper : (highlighted ? Palette.ink : prompt.arrow))
                .rotationEffect(.radians(prompt.angle ?? 0))
                .frame(width: size + 3, height: size + 3)
            Text(L(prompt.title))
                .lineLimit(1).minimumScaleFactor(0.8)
            #if os(tvOS)
            if let warning = prompt.warning { gripBadge(warning, size: size) }
            #endif
        }
        .font(.system(size: size, weight: .black, design: .rounded))
        .foregroundStyle(prompt.angle == nil ? Palette.paper : (highlighted ? Palette.ink : Palette.yellow))
        .padding(.horizontal, highlighted ? gap : 0)
        .padding(.vertical, gap / 2)
        .background(prompt.accent ?? Color.clear, in: RoundedRectangle(cornerRadius: gap * 1.5))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(prompt.spoken)
    }

    private func gapBadge(_ gap: TrialGap) -> some View {
        let accent = gap.step == .ahead ? Palette.mint : (gap.step == .behind ? Palette.yellow : Palette.paper)
        return Text(gap.badge)
            .monospacedDigit().lineLimit(1).minimumScaleFactor(0.75)
            .foregroundStyle(Palette.ink)
            .padding(.vertical, 2).padding(.horizontal, 8)
            .background(accent, in: Capsule())
            .accessibilityLabel(gap.spoken)
    }

    private func racePlace(for racer: RacerState) -> RacePlace {
        let engine = session.engine
        let trial = engine.mode == .timeTrial
        return RacePlace(name: racer.driver.name, playerIndex: racer.playerIndex,
                         rank: trial || racer.isEliminated ? nil : racer.place(in: engine),
                         count: engine.racers.count, trial: trial, eliminated: racer.isEliminated, translate: L)
    }

    private func raceLap(for racer: RacerState) -> RaceLap {
        let engine = session.engine
        // Specials and the Snowflake Cup also use .freeLaps internally.
        let free = !engine.hasRouteGuidance && !engine.racers.contains { $0.playerIndex == 1 }
        return RaceLap(number: racer.completedLaps + 1, total: engine.lapsToFinish, free: free,
                       done: engine.mode == .sprint || racer.isFinished || racer.isEliminated, translate: L)
    }

    private func lapBadge(_ lap: RaceLap, compact: Bool) -> some View {
        HStack(spacing: compact ? 3 : 8) {
            if lap.isFinal { Image(systemName: "flag.checkered") }
            Text(compact ? lap.badge.uppercased() : lap.badge)
        }
        .lineLimit(1).minimumScaleFactor(0.8)
        .foregroundStyle(lap.isFinal ? Palette.ink : Palette.paper)
        .padding(.horizontal, compact ? 4 : 8).padding(.vertical, compact ? 1 : 3)
        .background(lap.isFinal ? Palette.yellow : Color.clear, in: RoundedRectangle(cornerRadius: compact ? 4 : 8))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lap.spoken)
    }

    private func finishText(for racer: RacerState) -> RaceFinish? {
        guard racer.isFinished || racer.isEliminated else { return nil }
        return RaceFinish(isDNF: racer.isEliminated, time: racer.finishTime)
    }

    private func finishBadge(_ finish: RaceFinish, for racer: RacerState, compact: Bool) -> some View {
        VStack(spacing: compact ? 2 : 6) {
            Label(finish.title, systemImage: racer.isEliminated ? "xmark" : "checkmark")
                .lineLimit(1).minimumScaleFactor(0.8)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, compact ? 5 : 12).padding(.vertical, compact ? 2 : 4)
                .background(racer.isEliminated ? Color(hex: 0xFFB981) : Palette.mint,
                            in: RoundedRectangle(cornerRadius: compact ? 4 : 8))
            if !racer.isEliminated {
                Text(verbatim: RaceTimeText.format(racer.finishTime)).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.8)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(finish.spoken)
    }

    private func gaugeText(for racer: RacerState?, player: Int, percent: Int, state: TurboState) -> TurboGaugeText {
        let drift = racer.map { session.driftReady($0) } ?? false
        let showBonus = !session.demo && !drift && (state == .charging || state == .ready)
        let bonus: String? = switch racer?.rechargeBonus ?? RechargeBonus.none {
        case .none: nil
        case .drafting: "Aspiration ×2"
        case .bridge: "Pont ×2"
        case .jump: "Saut ×2"
        }
        return TurboGaugeText(player: player, duel: session.engine.racers.contains { $0.playerIndex == 1 },
                              percent: percent, state: state.label, braking: racer.map { session.brakingNow($0) } ?? false,
                              driftReady: drift, bonus: showBonus ? bonus : nil, translate: L)
    }

    private func placeBadge(_ place: RacePlace, size: CGFloat) -> some View {
        let plate: Color = switch place.rank {
        case 1: Palette.yellow
        case 2: Palette.paper
        case 3: Color(hex: 0xFFB981)
        default: Color(hex: 0xD7E3F3)
        }
        return Text(place.badge)
            .font(.system(size: size, weight: .black, design: .rounded))
            .monospacedDigit().lineLimit(1).minimumScaleFactor(0.8)
            .foregroundStyle(Palette.ink)
            .frame(width: size * 1.85, height: size * 1.35)
            .background(plate, in: RoundedRectangle(cornerRadius: size * 0.3))
    }

    #if os(tvOS)
    private var tvHUD: some View {
        HStack(alignment: .top, spacing: 24) {
            VStack(alignment: .leading, spacing: 6) {
                Text(L(session.engine.track.name))
                Text(L(raceModeLabel)).foregroundStyle(Palette.yellow)
                raceTiming.monospacedDigit()
                if session.engine.mode == .timeTrial {
                    if let gap = TrialGap(session.engine.checkpointDelta, friend: session.challenge != nil) {
                        gapBadge(gap)
                    } else if let record = session.engine.referenceTime {
                        Text(L(session.challenge == nil ? "Record" : "Fantôme partagé") + " " + RaceTimeText.format(record))
                    }
                }
                if session.cameraMode == .cockpit {
                    RaceMinimap(engine: session.engine, layout: session.minimapFrame).frame(width: 210, height: 110)
                }
            }
            .padding(18).background(Palette.ink.opacity(0.94), in: RoundedRectangle(cornerRadius: 16))
            Spacer()
            ForEach(session.engine.racers.filter(\.isHuman)) { racer in
                tvDriver(racer)
            }
        }
        .font(.system(size: session.preferences.largeText ? 34 : 28, weight: .bold, design: .rounded))
        .foregroundStyle(Palette.paper)
    }

    private func tvDriver(_ racer: RacerState) -> some View {
        let engine = session.engine
        let color = racer.isPlayer ? Palette.cyan : Palette.mint
        let place = racePlace(for: racer)
        let state = racer.turboState(during: engine.phase)
        let percent = Int((100 * racer.boostCharge).rounded())
        let player = racer.playerIndex ?? 0
        let gauge = gaugeText(for: racer, player: player, percent: percent, state: state)
        return VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 8) {
                Text(L((racer.isPlayer ? "J1 · " : "J2 · ") + racer.driver.name)).foregroundStyle(color)
                    .lineLimit(1).minimumScaleFactor(0.7)
                if engine.mode != .timeTrial {
                    HStack(spacing: 8) {
                        placeBadge(place, size: session.preferences.largeText ? 34 : 28)
                        if place.rank != nil { Text(L("sur \(engine.racers.count)")) }
                    }
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(place.spoken)
            if session.seasonCup {
                Text(L("\(engine.scores[racer.id, default: 0]) pts")).font(.headline.monospacedDigit())
            }
            if session.brakingNow(racer) {
                Label(L("Frein"), systemImage: "brakesignal").foregroundStyle(Palette.yellow).accessibilityHidden(true)
            }
            if let finish = finishText(for: racer) {
                finishBadge(finish, for: racer, compact: false)
            } else {
                if engine.mode != .sprint { lapBadge(raceLap(for: racer), compact: false) }
                if let prompt = gatePrompt(for: racer, camera: session.cameraMode) {
                    gateLabel(prompt, compact: false)
                }
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(L("Turbo ·") + " " + gauge.status).lineLimit(1).minimumScaleFactor(0.75)
                        Text(verbatim: "\(percent) %").monospacedDigit()
                    }
                    ProgressView(value: racer.boostCharge).tint(color)
                    if session.driftReady(racer) {
                        Text(L(TurboGaugeText.driftCue(braking: session.brakingNow(racer)))).foregroundStyle(Palette.mint)
                    }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(gauge.label)
                .accessibilityValue(gauge.value)
                .accessibilityIdentifier("turboGauge-\(player)")
            }
        }
        .frame(width: session.preferences.largeText ? 430 : 370, alignment: .leading)
        .padding(18).background(Palette.ink.opacity(0.94), in: RoundedRectangle(cornerRadius: 16))
    }
    #else
    private func hud(compact: Bool) -> some View {
        HStack(alignment: .top, spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text(L(session.engine.track.name.uppercased()))
                    .font(.system(size: compact ? 10 : 12, weight: .black, design: .monospaced))
                    .lineLimit(1).minimumScaleFactor(0.75)
                Text(L(raceModeLabel))
                    .font(.system(compact ? .title3 : .title2, design: .rounded).weight(.black))
                    .lineLimit(1).minimumScaleFactor(0.65)
                raceTiming
                    .font(.system(size: compact ? 9 : 11, weight: .black, design: .rounded))
                    .foregroundStyle(Palette.cyan)
                    .monospacedDigit()
                if session.engine.mode == .timeTrial {
                    if let gap = TrialGap(session.engine.checkpointDelta, friend: session.challenge != nil) {
                        gapBadge(gap).font(.caption.bold())
                    } else if let record = session.engine.referenceTime {
                        Text(L(session.challenge == nil ? "Record" : "Fantôme partagé") + " " + RaceTimeText.format(record)).font(.caption.monospacedDigit())
                    }
                }
                if session.cameraMode == .cockpit {
                    Text(L("VUE PILOTE")).font(.system(size: 8, weight: .black, design: .rounded))
                        .foregroundStyle(Palette.yellow).accessibilityIdentifier("cockpitModeIndicator")
                    RaceMinimap(engine: session.engine, layout: session.minimapFrame).frame(width: compact ? 100 : 136, height: compact ? 58 : 78)
                }
            }.padding(compact ? 10 : 14).background(Palette.ink.opacity(0.94), in: RoundedRectangle(cornerRadius: 15))
            Spacer(minLength: 0)
            ForEach(session.engine.racers.filter { !session.preferences.largeText || $0.isHuman }) { racer in
                let recovery = session.engine.recoveryTimeRemaining(for: racer.id)
                let prompt = gatePrompt(for: racer, camera: session.cameraMode)
                let place = racePlace(for: racer)
                let lap = raceLap(for: racer)
                let finish = finishText(for: racer)
                VStack(spacing: 4) {
                    HStack(spacing: 5) {
                        Circle().fill(Color(hex: session.world.paint(for: racer).tint ?? racer.driver.colorHex))
                            .frame(width: 12, height: 12)
                        Text(L(racer.driver.name.components(separatedBy: " ").first ?? ""))
                            .font(.system(size: compact ? 11 : 13, weight: .black, design: .rounded))
                    }
                    if session.engine.mode.isCircuitCup || session.seasonCup {
                        Text(L("\(session.engine.scores[racer.id, default: 0]) pts")).font(.caption.bold())
                    } else if session.engine.mode == .championship {
                        HStack(spacing: 4) {
                            ForEach(0..<3) { n in Circle().fill(n < session.engine.scores[racer.id, default: 0] ? Palette.yellow : Palette.paper.opacity(0.2)).frame(width: 8, height: 8) }
                        }
                    }
                    if session.driftReady(racer) {
                        Text(L(TurboGaugeText.driftCue(braking: session.brakingNow(racer))).uppercased())
                            .font(.caption2.bold()).foregroundStyle(Palette.mint)
                    }
                    if racer.isHuman {
                        HStack(spacing: 4) {
                            Text(L(racer.isPlayer ? "J1" : "J2"))
                            if session.engine.mode != .timeTrial {
                                placeBadge(place, size: session.preferences.largeText ? 16 : 12)
                            }
                            if session.brakingNow(racer) { Text(L("FREIN")).foregroundStyle(Palette.yellow) }
                        }.font(.system(size: session.preferences.largeText ? 16 : 11, weight: .black, design: .monospaced))
                    }
                    Group {
                        if let finish {
                            finishBadge(finish, for: racer, compact: true)
                        } else if session.engine.mode != .sprint {
                            if racer.isHuman { lapBadge(lap, compact: true) }
                            else { Text(lap.badge.uppercased()) }
                        }
                    }
                    .font(.system(size: session.preferences.largeText ? 13 : (racer.isHuman ? 9 : 8),
                                  weight: .black, design: .rounded))
                    if recovery > 0 && !racer.isHuman {
                        Text(L("RETOUR \(max(1, Int(ceil(recovery))))"))
                            .font(.system(size: 8, weight: .black, design: .rounded)).foregroundStyle(Palette.cyan)
                    }
                    if let prompt {
                        checkpointStatus(for: racer, prompt: prompt, compact: compact)
                    }
                }.padding(compact ? 8 : 11).background(Palette.ink.opacity(0.94), in: RoundedRectangle(cornerRadius: 13))
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(driverAnnouncement(for: racer, place: place, progress: finish?.spoken ?? lap.spoken, prompt: prompt, recovery: recovery))
                    .accessibilityIdentifier(racer.isHuman ? "racerHUD-player\(racer.playerIndex ?? 0)" : "racerHUD-\(racer.id)")
            }
            VStack(spacing: 8) {
                Button { session.setPaused(true) } label: { Image(systemName: "pause.fill").frame(width: 44, height: 44).background(Palette.ink.opacity(0.94), in: Circle()) }
                    .buttonStyle(.plain).accessibilityLabel(L("Pause")).accessibilityIdentifier("pauseButton")
                if session.supportsCockpit {
                    Button { session.toggleCamera() } label: {
                        Image(systemName: session.cameraMode == .cockpit ? "viewfinder" : "steeringwheel")
                            .frame(width: 44, height: 44).background(Palette.ink.opacity(0.94), in: Circle())
                    }.buttonStyle(.plain)
                        .accessibilityLabel(L(session.cameraMode == .cockpit ? "Passer à la vue aérienne" : "Passer à la vue pilote"))
                        .accessibilityValue(L(session.cameraMode == .cockpit ? "Vue pilote" : "Vue aérienne"))
                        .accessibilityIdentifier("cameraModeButton")
                }
            }
        }.foregroundStyle(Palette.paper)
    }

    private func driverAnnouncement(for racer: RacerState, place: RacePlace, progress: String, prompt: GatePrompt?, recovery: Double) -> String {
        let engine = session.engine
        let score = engine.mode == .timeTrial || engine.mode == .sprint ? "" : ", \(engine.scores[racer.id, default: 0]) points"
        let brake = session.brakingNow(racer) ? ", frein" : ""
        let cue = prompt.map { ", " + $0.spoken } ?? (recovery > 0 ? ", " + L("retour en piste") : "")
        let lap = progress.isEmpty ? "" : ", " + progress
        return place.spoken + L(brake + score) + lap + cue
    }

    private func checkpointStatus(for racer: RacerState, prompt: GatePrompt, compact: Bool) -> some View {
        VStack(spacing: 4) {
            gateDots(passed: racer.passedCheckpoints, total: session.engine.gateCount, diameter: compact ? 16 : 18)
            // Reserve the exact footprint of the dots so neither the
            // driver column nor the steering arrow shifts on contact.
            .opacity(prompt.warning == nil ? 1 : 0)
            .overlay {
                if let warning = prompt.warning {
                    gripBadge(warning, size: session.preferences.largeText ? 13 : (compact ? 10 : 12))
                }
            }
            gateLabel(prompt, compact: compact)
        }
    }

    #endif

    private func gateDots(passed: Int, total: Int, diameter: CGFloat) -> some View {
        HStack(spacing: 4) {
            ForEach(0..<total, id: \.self) { index in
                ZStack {
                    let paint = Color(hex: GatePaint.colour(index: index))
                    Circle().fill(index < passed ? Palette.mint : index == passed ? paint : Palette.paper.opacity(0.18))
                    if index < passed {
                        Image(systemName: "checkmark").font(.system(size: max(8, diameter * 0.45), weight: .black))
                    } else {
                        Text("\(index + 1)").font(.system(size: max(9, diameter * 0.5), weight: .black, design: .rounded))
                    }
                }
                .foregroundStyle(index <= passed ? Palette.ink : Palette.paper)
                .frame(width: diameter, height: diameter)
            }
        }
    }

    private var raceModeLabel: String {
        if session.lesson != nil { return "LEÇON" }
        if session.challenge != nil { return "DÉFI HORS CLASSEMENT" }
        if let status = session.engine.seasonStatus {
            return status.standalone ? "SPÉCIALE" : "SAISON \(status.index + 1)/3"
        }
        return switch session.engine.mode {
        case .freeLaps: session.engine.grandPrixStatus == nil ? "TOURS LIBRES" : "GRAND PRIX"
        case .timeTrial: "CHRONO"
        case .sprint: "DUEL \(session.engine.roundNumber)/2"
        case .houseCup, .promenadeCup: "COUPE \(session.engine.roundNumber)/3"
        case .championship: "MANCHE \(session.engine.roundNumber)"
        }
    }

    // Keep the control and timer positions fixed. A clock that is still
    // ticking belongs to the other local player, never to a finished car.
    @ViewBuilder
    private var raceTiming: some View {
        if let watch = FinishWatch(engine: session.engine) {
            HStack(spacing: 4) {
                watchBadge(watch)
                if watch.keepClock, let clock = PauseClock(engine: session.engine) {
                    Text(verbatim: RaceTimeText.format(clock.seconds))
                        .accessibilityLabel(clock.spoken)
                }
            }
            .lineLimit(1).minimumScaleFactor(0.8)
        } else {
            #if os(tvOS)
            Text(verbatim: RaceTimeText.format(session.engine.roundTime))
            #else
            Text(L(raceTimingLabel))
            #endif
        }
    }

    private func watchBadge(_ watch: FinishWatch) -> some View {
        Label(watch.badge, systemImage: "flag.checkered")
            .lineLimit(2)
            .foregroundStyle(Palette.ink)
            .padding(.horizontal, 5).padding(.vertical, 1)
            .background(Palette.cyan, in: RoundedRectangle(cornerRadius: 4))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(watch.spoken)
    }

    private var raceTimingLabel: String {
        if session.engine.mode == .sprint {
            return session.engine.phase == .countdown ? "ARRIVÉE À LA PORTE 1" : RaceTimeText.format(session.engine.roundTime)
        }
        switch session.engine.phase {
        case .countdown: return "\(session.engine.lapsToFinish) TOURS · PORTES 1 → 2 → 3"
        case .racing: return "\(RaceTimeText.format(session.engine.roundTime)) · \(session.engine.lapsToFinish) TOURS"
        case .finishing: return "TOUT LE MONDE À TABLE"
        case .roundOver, .finished:
            if session.engine.mode == .championship { return "PREMIER À 3 POINTS" }
            if session.awardsCup { return session.trophyName.uppercased() }
            return raceModeLabel
        }
    }

    #if !os(tvOS)
    @ViewBuilder
    private func controls(metrics: RaceControlMetrics) -> some View {
        if session.engine.racers.contains(where: { $0.playerIndex == 1 }) {
            HStack(alignment: .bottom, spacing: 0) {
                playerControls(second: false, metrics: metrics)
                Spacer(minLength: 16)
                playerControls(second: true, metrics: metrics)
            }
        } else {
            HStack(alignment: .bottom, spacing: 12) {
                if session.preferences.leftHanded { soloActions(metrics) } else { soloSteering(metrics) }
                Spacer()
                #if os(macOS)
                Text(L(session.preferences.invertKeys
                       ? "← →  TOURNER   ESPACE  FREIN   MAJ  TURBO"
                       : "← →  TOURNER   MAJ  FREIN   ESPACE  TURBO"))
                    .font(.system(size: 10, weight: .bold, design: .monospaced)).padding(10)
                    .background(Palette.paper.opacity(0.85), in: Capsule())
                Spacer()
                #endif
                if session.preferences.leftHanded { soloSteering(metrics) } else { soloActions(metrics) }
            }
        }
    }

    private func soloSteering(_ metrics: RaceControlMetrics) -> some View {
        Group {
            HoldButton(label: "Gauche", symbol: "arrow.turn.up.left", color: Palette.paper, size: metrics.solo, held: $session.steerLeft)
            HoldButton(label: "Droite", symbol: "arrow.turn.up.right", color: Palette.paper, size: metrics.solo, held: $session.steerRight)
        }
    }

    private func soloActions(_ metrics: RaceControlMetrics) -> some View {
        Group {
            HoldButton(label: "Frein", symbol: "pause", color: Palette.paper, size: metrics.solo, held: $session.braking)
            VStack(spacing: 6) {
                turboGauge(player: 0, width: metrics.turbo)
                HoldButton(label: "Turbo", symbol: "bolt.fill", color: Palette.yellow, size: metrics.turbo, held: $session.boosting)
            }
        }
    }

    private func turboGauge(player: Int, width: CGFloat) -> some View {
        let racer = session.engine.racers.first { $0.playerIndex == player }
        let done = racer?.isFinished == true || racer?.isEliminated == true
        let charge = racer?.boostCharge ?? 0
        let state = racer?.turboState(during: session.engine.phase) ?? .unavailable
        let percent = Int((charge * 100).rounded())
        let gauge = gaugeText(for: racer, player: player, percent: percent, state: state)
        let tint = state == .active ? Palette.cyan : state == .ready ? Palette.mint : Palette.yellow
        return VStack(spacing: 3) {
            // Keep both labels at full size when the charge leaves too
            // little room for the status. The bar stays above the controls.
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 2) {
                    Text(gauge.status).fixedSize()
                    Spacer(minLength: 0)
                    Text(verbatim: "\(percent)%").monospacedDigit().fixedSize()
                }
                VStack(spacing: 0) {
                    Text(gauge.status).lineLimit(1).minimumScaleFactor(0.85)
                    Text(verbatim: "\(percent)%").monospacedDigit()
                }
            }
            .font(.system(size: 9, weight: .bold, design: .rounded))
            .foregroundStyle(.white)
            .fixedSize(horizontal: false, vertical: true)
            GeometryReader { geometry in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.white.opacity(0.21))
                    Capsule().fill(tint).frame(width: geometry.size.width * charge)
                    Rectangle().fill(.white).frame(width: 1.5)
                        .offset(x: geometry.size.width * RacerState.boostStartCharge)
                }
            }.frame(height: 7)
        }.padding(4).frame(width: max(width, 70))
            .background(Palette.ink.opacity(0.95), in: RoundedRectangle(cornerRadius: 5))
            .overlay(RoundedRectangle(cornerRadius: 5).stroke(!session.comfortable && session.showsBoostPulse(for: player) ? Palette.mint : .clear))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(gauge.label)
            .accessibilityValue(gauge.value)
            .accessibilityIdentifier("turboGauge-\(player)")
            .opacity(done ? 0 : 1)
            .accessibilityHidden(done)
    }

    private func playerControls(second: Bool, metrics: RaceControlMetrics) -> some View {
        let size = metrics.duel
        let color = second ? Palette.mint : Palette.paper
        return VStack(spacing: 8) {
            HStack(spacing: 12) {
                Text(L(second ? "JOUEUR 2" : "JOUEUR 1"))
                    .font(.system(size: max(9, size * 0.115), weight: .black, design: .rounded))
                    .padding(5).background(color, in: Capsule())
                turboGauge(player: second ? 1 : 0, width: size * 1.1)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.fixed(size), spacing: 8), count: metrics.duelColumns), spacing: 8) {
                HoldButton(label: "Gauche", spokenLabel: second ? "Gauche J2" : nil, symbol: "arrow.turn.up.left", color: color, size: size, held: second ? $session.secondLeft : $session.steerLeft)
                HoldButton(label: "Droite", spokenLabel: second ? "Droite J2" : nil, symbol: "arrow.turn.up.right", color: color, size: size, held: second ? $session.secondRight : $session.steerRight)
                HoldButton(label: "Frein", spokenLabel: second ? "Frein J2" : nil, symbol: "pause", color: color, size: size, held: second ? $session.secondBrake : $session.braking)
                HoldButton(label: "Turbo", spokenLabel: second ? "Turbo J2" : nil, symbol: "bolt.fill", color: Palette.yellow, size: size, held: second ? $session.secondBoost : $session.boosting)
            }.frame(width: CGFloat(metrics.duelColumns) * size + CGFloat(metrics.duelColumns - 1) * 8)
        }
    }

    #endif

    private func controllerPanel(player: Int) -> some View {
        ZStack {
            Palette.ink.opacity(0.82).ignoresSafeArea()
            VStack(spacing: 18) {
                Text(L("J\(player + 1) · Choisis tes commandes"))
                    .font(.system(.title, design: .rounded).weight(.black))
                    .accessibilityIdentifier("controllerJoin-\(player)")
                #if os(tvOS)
                Text(L("Appuie sur ✕ (A) ou sur le centre de la télécommande."))
                    .foregroundStyle(Palette.yellow)
                Text(L(session.preferences.invertRemote
                     ? "Siri Remote · Gauche/droite pour tourner, Lecture/Pause pour freiner, clic central pour le turbo. Retour pour la pause."
                     : "Siri Remote · Gauche/droite pour tourner, clic central pour freiner, Lecture/Pause pour le turbo. Retour pour la pause."))
                Text(L(session.preferences.invertPad
                    ? "PlayStation · Stick ou croix directionnelle, ✕ ou L2 pour freiner, ○ pour le turbo, Options pour la pause."
                    : "PlayStation · Stick ou croix directionnelle, ○ ou L2 pour freiner, ✕ pour le turbo, Options pour la pause."))
                if session.supportsCockpit { Text(L("Change de vue avec △ ou dans la pause.")) }
                if !session.supportsCockpit {
                    Text(L("Chaque pilote utilise sa propre commande.")).foregroundStyle(Palette.cyan)
                }
                ForEach(Array(session.controllerLabels.enumerated()), id: \.offset) { index, label in
                    if let label { Text(L("J\(index + 1) · " + label)).foregroundStyle(Palette.mint) }
                }
                Text(L("Retour · Garage")).font(.caption)
                #else
                Text(L("Manette déconnectée. Appuie sur ✕ (A) pour en associer une."))
                #if os(macOS)
                Button(L("Continuer au clavier")) { session.useLocalControls() }
                #else
                Button(L("Continuer avec les commandes tactiles")) { session.useLocalControls() }
                #endif
                Button(L("Retour au garage")) { session.stop(); onExit() }
                #endif
            }
            .padding(28).foregroundStyle(Palette.paper).multilineTextAlignment(.center)
            .background(Palette.cobalt, in: RoundedRectangle(cornerRadius: 28))
            #if os(tvOS)
            .frame(maxWidth: 1300)
            #endif
        }
    }

    private var pauseGuides: [PauseGuide] {
        let drivers = session.engine.racers.filter(\.isHuman)
        return drivers.map { driver in
            // Ask for the driver's bearing even in the shared overhead view.
            let prompt = gatePrompt(for: driver, camera: .cockpit)
            let title = prompt?.title ?? (driver.isEliminated ? "Abandon" : "Arrivé")
            return PauseGuide(playerIndex: drivers.count > 1 ? driver.playerIndex : nil,
                              title: title, angle: prompt?.angle, warning: prompt?.warning,
                              place: racePlace(for: driver), lap: raceLap(for: driver),
                              passed: driver.passedCheckpoints, gateCount: session.engine.gateCount,
                              finish: finishText(for: driver), translate: L)
        }
    }

    private func pauseGuidance(_ guides: [PauseGuide], clock: PauseClock?, compact: Bool) -> some View {
        #if os(tvOS)
        let size: CGFloat = session.preferences.largeText ? 34 : 28
        #else
        let size: CGFloat = session.preferences.largeText ? (compact ? 15 : 20) : (compact ? 13 : 17)
        #endif
        return VStack(spacing: compact ? 4 : 8) {
            HStack(spacing: compact ? 6 : 12) {
                Text(L("Guidage au volant"))
                    .foregroundStyle(Palette.paper.opacity(0.85))
                    .accessibilityAddTraits(.isHeader)
                if let clock {
                    Label(RaceTimeText.format(clock.seconds), systemImage: "clock")
                        .monospacedDigit().foregroundStyle(Palette.cyan)
                        .accessibilityLabel(clock.spoken)
                        .accessibilityIdentifier("pauseClock")
                } else if let watch = FinishWatch(engine: session.engine) {
                    watchBadge(watch)
                }
            }
            .font(.system(size: size * 0.9, weight: .bold, design: .rounded))
            .lineLimit(1).minimumScaleFactor(0.8)
            ForEach(guides, id: \.playerIndex) { guide in
                VStack(spacing: 1) {
                    HStack(spacing: compact ? 5 : 9) {
                        if !guide.player.isEmpty {
                            Text(compact ? L(guide.playerIndex == 0 ? "J1" : "J2") : guide.player)
                                .foregroundStyle(guide.playerIndex == 0 ? Palette.cyan : Palette.mint)
                        }
                        if !guide.progress.isEmpty {
                            Text(guide.progress).monospacedDigit().foregroundStyle(Palette.paper)
                                .padding(.horizontal, size * 0.35).padding(.vertical, 1)
                                .background(Color(hex: 0x283E77), in: RoundedRectangle(cornerRadius: size * 0.3))
                        }
                        if let gates = guide.gates {
                            gateDots(passed: gates.passed, total: gates.total, diameter: max(16, size * 1.2))
                        }
                        if !guide.warning.isEmpty {
                            Text(guide.warning).foregroundStyle(Color(hex: 0xFFBF68)).lineLimit(2)
                        }
                    }
                    .font(.system(size: size * 0.9, weight: .bold, design: .rounded))
                    HStack(spacing: compact ? 5 : 9) {
                        Text(guide.goal)
                        if let time = guide.finish?.time {
                            Text(verbatim: RaceTimeText.format(time)).monospacedDigit().foregroundStyle(Palette.yellow)
                        }
                        if let sector = guide.sector {
                            Image(systemName: "arrow.up").rotationEffect(.degrees(Double(sector) * 45))
                                .foregroundStyle(Palette.yellow)
                            Text(guide.direction).foregroundStyle(Palette.yellow)
                        }
                    }
                }
                .lineLimit(1).minimumScaleFactor(0.8)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(guide.spoken)
                .accessibilityIdentifier("pauseGuide-\(guide.playerIndex ?? 0)")
            }
        }
        .font(.system(size: size, weight: .bold, design: .rounded))
        .padding(.vertical, compact ? 5 : 9).padding(.horizontal, compact ? 6 : 12)
        .background(Palette.ink, in: RoundedRectangle(cornerRadius: 12))
    }

    @ViewBuilder private var pauseCameraAndGhost: some View {
        if session.supportsCockpit {
            Button(L(session.cameraMode == .cockpit ? "Caméra : vue pilote · changer" : "Caméra : vue aérienne · changer")) { session.toggleCamera() }
                .frame(minHeight: 44).accessibilityIdentifier("pauseCameraButton")
        } else {
            Text(L("Vue partagée pour les deux pilotes.")).font(.caption)
        }
        if session.engine.mode == .timeTrial, session.engine.referenceTime != nil {
            Toggle(L("Afficher le fantôme"), isOn: $session.ghostVisible).fixedSize()
        }
    }

    #if !os(tvOS)
    /// Keep resume and exit reachable on a 320-point-tall landscape display.
    private var compactPause: some View {
        let guides = pauseGuides
        return ZStack {
            Palette.ink.opacity(0.65).ignoresSafeArea()
            HStack(spacing: 18) {
                VStack(spacing: 5) {
                    Text(L(session.lesson?.complete == true ? "Bravo, leçon terminée !" : "Pause café."))
                        .font(.system(.title2, design: .rounded).weight(.black))
                    if let reason = session.interruption { Text(L(reason)).font(.caption) }
                    pauseGuidance(guides, clock: PauseClock(engine: session.engine), compact: true)
                    Button(L("ON REPREND")) { session.setPaused(false) }
                        .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("resumeButton")
                    Button(L("Retour au garage")) { session.stop(); onExit() }.frame(minHeight: 44)
                }
                .frame(maxWidth: .infinity)
                VStack(spacing: 8) {
                    pauseCameraAndGhost
                    Button(L(session.soundEnabled ? "Couper le son" : "Activer le son")) { session.toggleSound() }
                        .frame(minHeight: 44)
                    Button(L("Réglages")) { session.showingSettings = true }.frame(minHeight: 44)
                }
                .frame(maxWidth: .infinity)
            }
            .font(.subheadline.bold()).multilineTextAlignment(.center).foregroundStyle(Palette.paper)
            .padding(16).frame(maxWidth: 620).collectorPanel().padding(.horizontal, 12)
        }
    }
    #endif

    private var pausePanel: some View {
        ZStack {
            Palette.ink.opacity(0.5).ignoresSafeArea()
            VStack(spacing: 20) {
                #if os(tvOS)
                let atStart = session.engine.phase == .countdown && session.engine.phaseTime == 3
                Text(L(session.lesson?.complete == true ? "Bravo, leçon terminée !" : (session.interruption ?? (atStart ? "Sur la grille !" : "Pause café."))))
                    .font(.system(.largeTitle, design: .rounded).weight(.black))
                ForEach(Array(session.controllerLabels.enumerated()), id: \.offset) { index, label in
                    if let label { Text(L("J\(index + 1) · " + label)).foregroundStyle(Palette.mint) }
                }
                // VoiceOver follows the focused action on TV. Give the two
                // directions once, without adding a remote navigation target.
                let guides = atStart ? [] : pauseGuides
                let clock = PauseClock(engine: session.engine)
                if atStart {
                    Text(L(TurboGaugeText.help)).font(.caption).frame(maxWidth: 850).multilineTextAlignment(.center)
                        .accessibilityHidden(true)
                } else {
                    pauseGuidance(guides, clock: clock, compact: false).accessibilityHidden(true)
                }
                Button(L(atStart ? "AU DÉPART" : "ON REPREND")) { session.setPaused(false) }
                    .buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("resumeButton")
                    .accessibilityValue(atStart ? L(TurboGaugeText.help) : ([L("Guidage au volant"), clock?.spoken].compactMap { $0 }
                        + guides.map(\.spoken)).joined(separator: ". "))
                    .focused($resumeFocused)
                    .onAppear { resumeFocused = true }
                #else
                Text(L(session.lesson?.complete == true ? "Bravo, leçon terminée !" : "Pause café.")).font(.system(.largeTitle, design: .rounded).weight(.black))
                if let reason = session.interruption { Text(L(reason)) }
                pauseGuidance(pauseGuides, clock: PauseClock(engine: session.engine), compact: false)
                #endif
                pauseCameraAndGhost
                #if !os(tvOS)
                Button(L("ON REPREND")) { session.setPaused(false) }.buttonStyle(ArcadeButtonStyle()).accessibilityIdentifier("resumeButton")
                #endif
                HStack(spacing: 28) {
                    Button(L(session.soundEnabled ? "Couper le son" : "Activer le son")) { session.toggleSound() }
                    Button(L("Réglages")) { session.showingSettings = true }
                }
                Button(L("Retour au garage")) { session.stop(); onExit() }
            }.padding(35).foregroundStyle(Palette.paper).background(Palette.cobalt, in: RoundedRectangle(cornerRadius: 25))
                .overlay(RoundedRectangle(cornerRadius: 25).strokeBorder(Palette.cyan, lineWidth: 2))
        }
    }

    private func resultPanel(compact: Bool, availableHeight: CGFloat) -> some View {
        let finished = session.engine.phase == .finished
        let winner = session.engine.racers.first { $0.id == (finished ? session.engine.winnerID : session.engine.roundWinnerID) }
        return ZStack {
            Palette.ink.opacity(0.42).ignoresSafeArea()
            #if os(tvOS)
            TVRaceResults(session: session, restart: restart, leave: { session.stop(); onExit() })
            #else
            if session.engine.mode != .championship {
                SpecialRaceResult(session: session, compact: compact, restart: restart, onExit: { session.stop(); onExit() })
            } else {
                ResultCelebration(session: session, winner: winner, isChampion: finished,
                              points: winner.map { session.engine.scores[$0.id, default: 0] } ?? 0,
                              round: session.engine.roundNumber, compact: compact,
                              engine: session.engine, availableHeight: availableHeight,
                              onNextRound: { session.nextRound() },
                              onExit: { session.stop(); onExit() })
                .id("\(session.id)-\(session.engine.roundNumber)-\(winner?.id ?? "none")")
            }
            #endif
        }
    }
}

#if !os(tvOS)
/// Large thumb targets on iPad, sized from the actual window rather than its display.
@MainActor
private struct RaceControlMetrics {
    let solo: CGFloat
    let turbo: CGFloat
    let duel: CGFloat
    let duelColumns: Int

    init(availableSize: CGSize, compact: Bool) {
        #if os(iOS)
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        #else
        let tablet = false
        #endif
        if tablet {
            solo = max(44, min(128, (availableSize.width - 72) / 4.15625, availableSize.height * 0.22))
            turbo = solo * 1.15625
            // A narrow, tall iPad window puts each player's controls in two rows.
            duelColumns = availableSize.width < 850 && availableSize.height >= 500 ? 2 : 4
            let gaps = CGFloat(duelColumns - 1) * 16 + 16
            duel = max(44, min(112, (availableSize.width - gaps) / CGFloat(duelColumns * 2),
                               availableSize.height * (duelColumns == 2 ? 0.18 : 0.22)))
        } else {
            solo = compact ? 58 : 74
            turbo = compact ? 68 : 88
            duel = compact ? 52 : 64
            duelColumns = 4
        }
    }
}

struct HoldButton: View {
    // The player badge above the controls identifies the seat visually.
    // VoiceOver needs the seat on each individual control as well.
    let label: String
    var spokenLabel: String? = nil
    let symbol: String
    let color: Color
    let size: CGFloat
    @Binding var held: Bool
    var body: some View {
        #if os(iOS)
        DrivingTouchButton(label: label, spokenLabel: spokenLabel ?? label, symbol: symbol, color: color, size: size, held: $held)
            .frame(width: size, height: size)
            .onDisappear { held = false }
        #else
        VStack(spacing: max(2, size * 0.045)) {
            Image(systemName: symbol).font(.system(size: size * 0.29, weight: .black))
            Text(L(label).uppercased()).font(.system(size: max(9, size * 0.115), weight: .black, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.82)
        }.frame(width: size, height: size)
            .background(color.opacity(held ? 1 : 0.9), in: RoundedRectangle(cornerRadius: 20))
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Palette.ink.opacity(0.8), lineWidth: 2))
            .compositingGroup()
            .shadow(color: Palette.ink.opacity(0.85), radius: 0, x: 0, y: held ? 1 : 4)
            .scaleEffect(held ? 0.94 : 1)
            .contentShape(RoundedRectangle(cornerRadius: 20))
            .gesture(DragGesture(minimumDistance: 0).onChanged { _ in held = true }.onEnded { _ in held = false })
            .onDisappear { held = false }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(L(spokenLabel ?? label)).accessibilityAddTraits(.isButton)
            .accessibilityAction { held = true; Task { try? await Task.sleep(for: .milliseconds(250)); held = false } }
        #endif
    }
}

#endif

#if os(macOS)
struct KeyboardCapture: NSViewRepresentable {
    let session: GameSession
    func makeNSView(context: Context) -> KeyView { let v = KeyView(); v.session = session; return v }
    func updateNSView(_ view: KeyView, context: Context) { view.session = session }
    final class KeyView: NSView {
        weak var session: GameSession?
        private var downMonitor: Any?
        private var upMonitor: Any?
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            if let monitor = downMonitor { NSEvent.removeMonitor(monitor); downMonitor = nil }
            if let monitor = upMonitor { NSEvent.removeMonitor(monitor); upMonitor = nil }
            guard window != nil else { return }
            downMonitor = NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .flagsChanged]) { [weak self] event in
                guard let self, self.window?.isKeyWindow == true, let session = self.session else { return event }
                // Keep system shortcuts such as Command-Q/W available during a race.
                if !event.modifierFlags.intersection([.command, .control, .option]).isEmpty {
                    session.keys.removeAll()
                    return event
                }
                // Leave navigation and activation keys to the frontmost menu.
                guard !session.showingSettings else { return event }
                if [53, 35].contains(event.keyCode) && !event.isARepeat { session.setPaused(!session.paused); return nil }
                guard !session.paused else { return event }
                if event.type == .flagsChanged {
                    if event.modifierFlags.contains(.shift) { session.keys.insert(56) } else { session.keys.remove(56) }
                    return event
                }
                if event.keyCode == 8 && !event.isARepeat { session.toggleCamera(); return nil }
                if [123,124,0,12,2,49,38,40,45,46].contains(event.keyCode) { session.keys.insert(event.keyCode); return nil }
                return event
            }
            upMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyUp) { [weak self] event in
                self?.session?.keys.remove(event.keyCode)
                return event
            }
        }
    }
}
#endif
