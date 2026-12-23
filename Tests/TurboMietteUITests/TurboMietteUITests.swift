import XCTest
import CoreGraphics
import ImageIO
#if targetEnvironment(simulator)
import Metal
#endif
#if os(iOS)
import UIKit
#if DEBUG && targetEnvironment(simulator)
import CoreFoundation
#endif
#endif

/// Ordinary selection and controls journeys; the championship alone uses a real driving bot.
@MainActor
final class TurboMietteUITests: XCTestCase {
    override func setUp() {
        super.setUp()
        #if targetEnvironment(simulator)
        // Ask the simulated device itself, before the game launches.
        print("TM_SIMULATOR_METAL=" + (MTLCreateSystemDefaultDevice()?.name ?? "unavailable"))
        #endif
    }

    func testSelectFreeLapsAndChooseTheGarageCourse() {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("chooseTrackButton", in: app)
        tap("raceModePicker", in: app)
        tap("Tours libres", in: app)
        tap("track-2", in: app)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.staticTexts["TOURS LIBRES"].waitForExistence(timeout: 45))
        XCTAssertTrue(app.staticTexts["BOUCAN AU GARAGE"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["racerHUD-player0"].exists)
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 20))
        app.buttons["Gauche"].press(forDuration: 0.25)
        assertRaceCanvasIsVisible(in: capture("Tours-libres-garage", app: app))
        assertPauseAndResume(in: app)
        app.terminate()
    }

    func testSelectTimeTrialAndDriveFromTheCircuitMenu() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        let ready = firstSceneUpdate(in: app)
        #endif
        launchGame(app)
        print("TM_TRIAL step=menu")
        tapReady(app.buttons["playButton"], in: app)
        tap("chooseTrackButton", in: app)
        tap("raceModePicker", in: app)
        tap("Contre-la-montre", in: app)
        tap("startRaceButton", in: app)
        var remaining: TimeInterval = 45
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        // A tap can return before the scene has updated. Wait without
        // repeatedly snapshotting the HUD, inside the existing title budget.
        let start = ProcessInfo.processInfo.systemUptime
        print("TM_TRIAL step=tapped")
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: remaining), .completed, "Missing scene update")
        let elapsed = ProcessInfo.processInfo.systemUptime - start
        remaining -= elapsed
        XCTAssertGreaterThan(remaining, 0)
        print("TM_TRIAL step=frame ms=\(Int(elapsed * 1000))")
        #endif
        XCTAssertTrue(app.staticTexts["CHRONO"].waitForExistence(timeout: remaining))
        print("TM_TRIAL step=title")
        let steering = app.buttons["Gauche"]
        XCTAssertTrue(steering.waitForExistence(timeout: 10))
        let racers = app.descendants(matching: .any)
        XCTAssertTrue(racers["racerHUD-player0"].exists)
        XCTAssertFalse(racers["racerHUD-player1"].exists)
        print("TM_TRIAL step=hud")
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 20))
        steering.press(forDuration: 0.25)
        print("TM_TRIAL step=steer")
        assertPauseAndResume(in: app)
        app.terminate()
    }

    func testEnglishCollectionOffersAnInteractiveSoloLesson() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        app.launchArguments = ["-ui.language", "en", "-soundEnabled", "NO"]
        app.launch()
        XCTAssertTrue(app.buttons["seasonMenu"].waitForExistence(timeout: 20))
        XCTAssertEqual(app.buttons["seasonMenu"].label, "3 specials")
        tap("seasonMenu", in: app)
        XCTAssertTrue(app.buttons["stage-seau-express"].wait(for: \.isHittable, toEqual: true, timeout: 10))
        XCTAssertTrue(app.buttons["startSeason"].waitForExistence(timeout: 10))

        // One accessibility snapshot for all eight titles. Resolving each live
        // button separately can stall the simulator before the lesson begins.
        var pending = [try app.snapshot()]
        var titles = [String: [String]]()
        while let item = pending.popLast() {
            pending.append(contentsOf: item.children)
            guard item.elementType == .button else { continue }
            let id = item.identifier
            let title = id.hasPrefix("enlarge-track-") ? (item.value as? String ?? "") : item.label
            titles[id, default: []].append(title)
        }
        // A repeated identifier must fail even when both buttons agree.
        for (id, title) in [("seau-express", "Bucket Express"), ("grand-detour", "The Long Way Round"),
                            ("etoile-polaire", "North Star")] {
            XCTAssertEqual(titles["stage-" + id], [title], "stage-" + id)
            XCTAssertEqual(titles["enlarge-track-" + id], [title], "enlarge-track-" + id)
        }
        XCTAssertEqual(titles["startSeason"], ["Start season"])
        XCTAssertEqual(titles["tutorialButton"], ["Learn to drive"])
        tap("tutorialButton", in: app)
        let step = app.descendants(matching: .any)["lessonStep"].firstMatch
        XCTAssertTrue(step.waitForExistence(timeout: 45))
        XCTAssertEqual(step.value as? String, "1")
        XCTAssertTrue(app.staticTexts["LESSON"].exists)
        app.buttons["Left"].press(forDuration: 0.18)
        let predicate = NSPredicate(format: "value == %@", "2")
        let advanced = XCTNSPredicateExpectation(predicate: predicate, object: step)
        XCTAssertEqual(XCTWaiter.wait(for: [advanced], timeout: 5), .completed)
        tap("pauseButton", in: app)
        tap("Back to garage", in: app)
        XCTAssertTrue(app.buttons["chooseTrackButton"].waitForExistence(timeout: 10))
        app.terminate()
    }

    func testSeasonFinishesOnThreeSpecialLayouts() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        app.launchArguments = ["-ui.language", "fr", "-soundEnabled", "NO", "--race", "--demo", "--season"]
        app.launch()
        for (index, title) in ["SEAU EXPRESS", "LE GRAND DÉTOUR", "ÉTOILE POLAIRE"].enumerated() {
            XCTAssertTrue(app.staticTexts[title].waitForExistence(timeout: 45))
            XCTAssertTrue(app.staticTexts["SAISON \(index + 1)/3"].exists)
            let hud = app.descendants(matching: .any)["racerHUD-player0"].firstMatch.label
            XCTAssertNotNil(hud.range(of: "tour [12] sur 2", options: .regularExpression), hud)
            // Poll the actual action, as in the Promenade cup. Resolving the
            // entire result hierarchy on a moving scene can stall XCTest.
            let action = app.buttons[index < 2 ? "nextRoundButton" : "playAgainButton"]
            #if os(iOS) && targetEnvironment(simulator)
            let deadline = ProcessInfo.processInfo.systemUptime + 240
            #endif
            XCTAssertTrue(action.firstMatch.waitForExistence(timeout: 240), title)
            XCTAssertTrue(app.descendants(matching: .any)["specialRaceResult"].firstMatch.exists, title)
            XCTAssertFalse(app.descendants(matching: .any)["newAchievements"].exists)
            let name = "Saison-podium-\(index + 1)"
            #if os(iOS) && targetEnvironment(simulator)
            try captureSeasonPodium(name, deadline: deadline)
            if index == 0 {
                XCTAssertTrue(app.buttons["showRaceReplay"].firstMatch.isHittable, "Replay clipped on the podium")
            }
            #else
            capture(name, app: app)
            #endif
            if index < 2 { tapReady(action, in: app) }
            else {
                XCTAssertTrue(app.staticTexts["La coupe des flocons"].exists, "Missing final season title")
                XCTAssertFalse(app.buttons["nextRoundButton"].exists)
                tapReady(action, in: app)
                XCTAssertTrue(app.staticTexts["SAISON 1/3"].waitForExistence(timeout: 45))
            }
        }
        app.terminate()
    }

    #if DEBUG && os(iOS) && targetEnvironment(simulator)
    // Subscribe before launch. A fresh UUID and room number prevent another
    // cup or an earlier round from satisfying any expectation.
    @MainActor
    private struct CupProbe {
        private let startTopics: [String]
        let frames: [XCTDarwinNotificationExpectation]
        let finishes: [XCTDarwinNotificationExpectation]
        let panels: [XCTDarwinNotificationExpectation]

        init(_ app: XCUIApplication, rooms: Int, podiums: Int) {
            let id = UUID().uuidString
            app.launchEnvironment["TM_CUP_PROBE"] = id
            let topics = (1...rooms).map { "fr.pieper.turbomiette.cup.\(id).\($0)" }
            // Promenade inspects all three podiums. The house test ends
            // while driving in the bedroom, so never hold that second grid.
            app.launchEnvironment["TM_CUP_HOLD"] = String(podiums)
            startTopics = topics.prefix(podiums).map { $0 + ".frame.drive" }
            frames = topics.map { XCTDarwinNotificationExpectation(notificationName: $0 + ".frame") }
            finishes = topics.prefix(podiums).map { XCTDarwinNotificationExpectation(notificationName: $0) }
            panels = topics.prefix(podiums).map { XCTDarwinNotificationExpectation(notificationName: $0 + ".panel") }
        }

        // The title can appear before RealityView starts advancing the room.
        func waitForRoom(_ index: Int, budget: inout TimeInterval) {
            print("TM_CUP round=\(index + 1) step=opening")
            wait(frames[index], budget: &budget, message: "Missing scene update")
            print("TM_CUP round=\(index + 1) step=frame")
        }

        // Avoid repeated accessibility snapshots of an active race. The
        // actual podium and its controls must still fit the original deadline.
        func waitForPodium(_ index: Int, budget: inout TimeInterval) {
            print("TM_CUP round=\(index + 1) step=hud")
            let name = CFNotificationName(rawValue: startTopics[index] as CFString)
            CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), name, nil, nil, true)
            print("TM_CUP round=\(index + 1) step=release")
            wait(finishes[index], budget: &budget, message: "Missing end-of-round signal")
            print("TM_CUP round=\(index + 1) step=finish")
            wait(panels[index], budget: &budget, message: "Missing podium presentation")
            print("TM_CUP round=\(index + 1) step=panel")
        }

        private func wait(_ signal: XCTestExpectation, budget: inout TimeInterval, message: String) {
            let start = ProcessInfo.processInfo.systemUptime
            XCTAssertEqual(XCTWaiter.wait(for: [signal], timeout: budget), .completed, message)
            budget -= ProcessInfo.processInfo.systemUptime - start
            XCTAssertGreaterThan(budget, 0, message)
        }
    }
    #endif

    func testPromenadeCupFinishesInTheChristmasGarden() {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO",
                               "--race", "--demo", "--promenade-cup", "--duel"]
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        let probe = CupProbe(app, rooms: 3, podiums: 3)
        #endif
        app.launch()
        for (index, title) in ["PELLE POSITION", "MIETTES EN SOUS-BOIS", "MON BEAU DÉRAPAGE"].enumerated() {
            var opening: TimeInterval = 45
            #if DEBUG && os(iOS) && targetEnvironment(simulator)
            probe.waitForRoom(index, budget: &opening)
            #endif
            XCTAssertTrue(app.staticTexts[title].firstMatch.waitForExistence(timeout: opening), title)
            XCTAssertTrue(app.staticTexts["COUPE \(index + 1)/3"].firstMatch.exists)
            XCTAssertTrue(app.descendants(matching: .any)["racerHUD-player1"].firstMatch.exists)
            var remaining: TimeInterval = 240
            #if DEBUG && os(iOS) && targetEnvironment(simulator)
            probe.waitForPodium(index, budget: &remaining)
            #endif
            let action = app.buttons[index < 2 ? "nextRoundButton" : "playAgainButton"]
            XCTAssertTrue(action.firstMatch.waitForExistence(timeout: remaining), "\(title): missing podium action")
            let raceCards = app.descendants(matching: .any).matching(
                NSPredicate(format: "identifier BEGINSWITH %@", "racerHUD-"))
            XCTAssertFalse(raceCards.firstMatch.exists, title)
            XCTAssertTrue(app.descendants(matching: .any)["specialRaceResult"].firstMatch.exists, title)
            _ = capture("Promenade-podium-\(index + 1)", app: app)
            if index < 2 { tapReady(action, in: app) }
            else {
                XCTAssertTrue(app.staticTexts["Coupe en promenade"].exists)
                XCTAssertFalse(app.buttons["nextRoundButton"].exists)
            }
        }
        app.terminate()
    }

    private func podiumLabels(in app: XCUIApplication) throws -> [String] {
        let prefix = "result-row-"
        let first = app.descendants(matching: .any).matching(
            NSPredicate(format: "identifier BEGINSWITH %@", prefix)).firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: 10), app.debugDescription)

        // Resolve the accessibility tree once. Re-reading a live XCUIElement
        // for every medal and time repeatedly snapshots the animated podium.
        var pending = [try app.snapshot()]
        var identifiers = Set<String>()
        var labels = [String]()
        var duelSummary = ""
        while let item = pending.popLast() {
            XCTAssertFalse(item.identifier.hasPrefix("racerHUD-"), "Race controls behind the podium")
            if item.identifier == "duelGap" { duelSummary = item.label }
            if item.identifier.hasPrefix(prefix) {
                identifiers.insert(item.identifier)
                labels.append(item.label)
            }
            pending.append(contentsOf: item.children)
        }
        XCTAssertTrue(duelSummary.contains("Joueur 1 devant Joueur 2") || duelSummary.contains("Joueur 2 devant Joueur 1"), duelSummary)
        XCTAssertTrue(duelSummary.contains("Écart de") || duelSummary.contains("Même centième"), duelSummary)
        XCTAssertEqual(labels.count, 4, "Every character must appear in the result.")
        XCTAssertEqual(identifiers.count, 4, "Each racer must have its own result row.")
        return labels
    }

    func testHouseCupRebuildsTheCourseForTheSecondRoom() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO",
                               "--race", "--demo", "--house-cup", "--duel"]
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        let probe = CupProbe(app, rooms: 2, podiums: 1)
        #endif
        app.launch()
        var kitchen: TimeInterval = 45
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        probe.waitForRoom(0, budget: &kitchen)
        #endif
        XCTAssertTrue(app.staticTexts["COUPE 1/3"].firstMatch.waitForExistence(timeout: kitchen))
        var podium: TimeInterval = 210
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        probe.waitForPodium(0, budget: &podium)
        #endif
        let nextRound = app.buttons["nextRoundButton"]
        XCTAssertTrue(nextRound.firstMatch.waitForExistence(timeout: podium))
        for label in try podiumLabels(in: app) {
            if label.contains("position 1") { XCTAssertTrue(label.contains("Médaille d’or"), label) }
            else if label.contains("position 2") { XCTAssertTrue(label.contains("Médaille d’argent"), label) }
            else if label.contains("position 3") { XCTAssertTrue(label.contains("Médaille de bronze"), label) }
            else {
                XCTAssertTrue(label.contains("position 4") || label.contains("non classé"), label)
                XCTAssertFalse(label.contains("Médaille"), label)
            }
        }
        capture("Coupe-classement-premiere-manche", app: app)
        tapReady(nextRound, in: app)
        var bedroom: TimeInterval = 45
        #if DEBUG && os(iOS) && targetEnvironment(simulator)
        probe.waitForRoom(1, budget: &bedroom)
        #endif
        XCTAssertTrue(app.staticTexts["COUPE 2/3"].firstMatch.waitForExistence(timeout: bedroom))
        XCTAssertTrue(app.staticTexts["DODO RODÉO"].exists)
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 15))
        // A single accessibility snapshot avoids querying the live scene once per button.
        var pending = [try app.snapshot()]
        var labels = Set<String>()
        while let item = pending.popLast() {
            if item.elementType == .button { labels.insert(item.label) }
            pending.append(contentsOf: item.children)
        }
        for command in ["Gauche", "Droite", "Frein", "Turbo"] {
            XCTAssertTrue(labels.contains(command), command)
            XCTAssertTrue(labels.contains(command + " J2"), command + " J2")
        }
        assertRaceCanvasIsVisible(in: capture("Coupe-deuxieme-circuit-duel", app: app))
        app.terminate()
    }

    func testCameraCanBeSelectedBeforeStartingFromCircuitMenu() throws {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("chooseTrackButton", in: app)
        tap("Vue aérienne", in: app)
        tap("Vue pilote", in: app)
        capture("Selection-vue-pilote", app: app)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.buttons["cameraModeButton"].waitForExistence(timeout: 40))
        XCTAssertEqual(app.buttons["cameraModeButton"].value as? String, "Vue pilote")
        app.terminate()
    }

    #if TM_CAMERA_GROUPS
    func testCockpitSwitchPauseAndNavigationAtHome() throws {
        try checkCameras(on: 0..<3)
    }

    func testCockpitSwitchPauseAndNavigationOutdoors() throws {
        try checkCameras(on: 3..<6)
    }
    #else
    func testCockpitSwitchPauseAndNavigationOnAllSixTracks() throws {
        try checkCameras(on: 0..<6)
    }
    #endif

    private func checkCameras(on indices: Range<Int>) throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let circuits = ["", "--bedroom", "--workshop", "--sandbox-square", "--forest-picnic", "--christmas-garden"]
        // Keep the original track button indices in both groups.
        for index in indices {
            let trackArgument = circuits[index]
            let app = XCUIApplication()
            // Register the menu's accessibility tree before building the
            // RealityKit room, as in a normal start from track selection.
            app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO", "--track", "--cockpit"]
            if !trackArgument.isEmpty { app.launchArguments.append(trackArgument) }
            let track = trackArgument.isEmpty ? "cuisine" : trackArgument
            print("TM_COCKPIT track=\(track) step=launch")
            #if DEBUG && os(iOS) && targetEnvironment(simulator)
            let ready = firstSceneUpdate(in: app)
            #endif
            app.launch()
            XCTAssertTrue(app.buttons["track-\(index)"].wait(for: \.isSelected, toEqual: true, timeout: 5), track)
            print("TM_COCKPIT track=\(track) step=start")
            tap("startRaceButton", in: app)
            var remaining: TimeInterval = 40
            #if DEBUG && os(iOS) && targetEnvironment(simulator)
            // The tap can return while the new scene is still loading.
            // Share the original 40 s budget with the first control query.
            let start = ProcessInfo.processInfo.systemUptime
            XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: remaining), .completed, "\(track): missing scene update")
            remaining -= ProcessInfo.processInfo.systemUptime - start
            XCTAssertGreaterThan(remaining, 0, track)
            #endif
            print("TM_COCKPIT track=\(track) step=controls")
            let camera = app.buttons["cameraModeButton"].firstMatch
            let map = app.otherElements["raceMinimap"].firstMatch
            XCTAssertTrue(camera.waitForExistence(timeout: remaining), track)
            XCTAssertEqual(camera.value as? String, "Vue pilote", track)
            XCTAssertTrue(map.exists, track)
            XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 8))
            let first = capture("Cockpit-\(track)", app: app)
            assertRaceCanvasIsVisible(in: first)
            #if os(iOS) && targetEnvironment(simulator)
            try assertCockpitInstruments(in: first, track: track)
            #endif
            print("TM_COCKPIT track=\(track) step=switch")
            app.buttons["Droite"].press(forDuration: 0.25)
            tap("pauseButton", in: app)
            let guide = app.descendants(matching: .any)["pauseGuide-0"].firstMatch
            XCTAssertTrue(guide.waitForExistence(timeout: 5), track)
            print("TM_COCKPIT track=\(track) step=paused")
            let direction = guide.label
            XCTAssertNotNil(direction.range(of: "portes validées, [0-3] sur 3", options: .regularExpression), track)
            tap("pauseCameraButton", in: app)
            XCTAssertEqual(guide.label, direction, "The driver’s direction changed with the camera on " + track)
            XCTAssertEqual(app.buttons["pauseCameraButton"].label, "Caméra : vue aérienne · changer", track)
            print("TM_COCKPIT track=\(track) step=switched")
            tap("resumeButton", in: app)
            XCTAssertTrue(camera.waitForExistence(timeout: 5), "Camera missing after resume")
            XCTAssertEqual(camera.value as? String, "Vue aérienne", track)
            XCTAssertFalse(map.exists, track)
            print("TM_COCKPIT track=\(track) step=overview")
            // The live HUD can replace its accessibility nodes while XCTest
            // handles interruptions. Bind this single tap to the app using
            // the current centre of the unique, hittable control.
            let target = app.buttons["cameraModeButton"]
            XCTAssertTrue(target.isHittable, track)
            let bounds = app.frame, button = target.frame
            XCTAssertTrue(bounds.contains(button) && button.width >= 44 && button.height >= 44, track)
            app.coordinate(withNormalizedOffset: .zero)
                .withOffset(CGVector(dx: button.midX - bounds.minX, dy: button.midY - bounds.minY)).tap()
            print("TM_COCKPIT track=\(track) step=tapped")
            XCTAssertEqual(camera.value as? String, "Vue pilote", track)
            XCTAssertTrue(map.exists, track)
            print("TM_COCKPIT track=\(track) step=verified")
            app.terminate()
            print("TM_COCKPIT track=\(track) step=complete")
        }
    }

    func testCockpitPreferencePersistsAndDuelKeepsSharedView() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        let common = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO", "--race"]
        app.launchArguments = common + ["--overview"]
        app.launch()
        XCTAssertTrue(app.buttons["cameraModeButton"].waitForExistence(timeout: 40))
        XCTAssertEqual(app.buttons["cameraModeButton"].value as? String, "Vue aérienne")
        tap("cameraModeButton", in: app)
        app.terminate()
        app.launchArguments = common
        app.launch()
        XCTAssertTrue(app.buttons["cameraModeButton"].waitForExistence(timeout: 40))
        XCTAssertEqual(app.buttons["cameraModeButton"].value as? String, "Vue pilote")
        app.terminate()
        app.launchArguments = common + ["--duel", "--cockpit"]
        app.launch()
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 40))
        XCTAssertTrue(app.staticTexts["JOUEUR 2"].exists)
        XCTAssertFalse(app.buttons["cameraModeButton"].exists)
        XCTAssertFalse(app.staticTexts["cockpitModeIndicator"].exists)
        tap("pauseButton", in: app)
        XCTAssertTrue(app.staticTexts["Vue partagée pour les deux pilotes."].exists)
        app.terminate()
    }

    func testChooseDriverStartRacePauseResumeAndReturn() throws {
        continueAfterFailure = false
        let app = launchGame()
        capture("01-Accueil", app: app)
        tap("playButton", in: app)

        let gigi = app.buttons["driver-3"]
        XCTAssertTrue(gigi.waitForExistence(timeout: 10))
        gigi.tap()
        XCTAssertTrue(gigi.isSelected, "The chosen driver must expose its selected state.")
        capture("02-Gigi-au-garage", app: app)

        tap("chooseTrackButton", in: app)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        let chosenDriverHUD = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", "Gigi Boulon, ")).firstMatch
        XCTAssertTrue(chosenDriverHUD.waitForExistence(timeout: 5), "The chosen driver must be present in the race HUD.")
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 8))
        let raceScreenshot = capture("03-Course", app: app)
        assertRaceCanvasIsVisible(in: raceScreenshot)

        tap("pauseButton", in: app)
        XCTAssertTrue(app.staticTexts["Pause café."].waitForExistence(timeout: 5))
        capture("04-Pause", app: app)
        tap("resumeButton", in: app)
        XCTAssertTrue(app.buttons["resumeButton"].waitForNonExistence(timeout: 5))
        XCTAssertTrue(app.buttons["pauseButton"].isHittable)

        tap("pauseButton", in: app)
        let back = app.buttons["Retour au garage"]
        XCTAssertTrue(back.waitForExistence(timeout: 5))
        back.tap()
        XCTAssertTrue(gigi.waitForExistence(timeout: 10))
        XCTAssertTrue(gigi.isSelected, "Returning to the garage must preserve the selected driver.")
        XCTAssertTrue(app.buttons["chooseTrackButton"].exists)
        app.terminate()
    }

    func testEveryDriverCanBeChosen() throws {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        let portraits = [
            "Piment GT, le bolide de Rita Piment", "Bulle Express, le bolide de Bob Myrtille",
            "Biscotte Bus, le bolide de Papi Biscotte", "Boulon Buggy, le bolide de Gigi Boulon",
            "Panique RS, le bolide de Prune Panique", "Motte GT, le bolide de Baron Beurre",
            "La Popcornette, le bolide de Lola Pop", "La Bricabrac, le bolide de Malia Doux"
        ]
        XCTAssertTrue(app.images[portraits[6]].waitForExistence(timeout: 10), "Lola must be visible on entry.")
        for (index, label) in portraits.enumerated() {
            let driver = app.buttons["driver-\(index)"]
            XCTAssertTrue(driver.waitForExistence(timeout: 10), "Driver \(index) must be available.")
            driver.tap()
            XCTAssertTrue(driver.isSelected)
            let portrait = app.images[label]
            XCTAssertTrue(portrait.waitForExistence(timeout: 5), label)
            let frame = portrait.frame
            XCTAssertTrue(app.scrollViews.firstMatch.frame.contains(frame), "The complete illustration must be visible without scrolling.")
            XCTAssertEqual(frame.width, frame.height * 4 / 3, accuracy: 2)
            for other in portraits.indices where other != index {
                XCTAssertFalse(app.buttons["driver-\(other)"].isSelected, "Only one first-player driver can be selected.")
            }
        }
        capture("05-Huit-pilotes-disponibles", app: app)
        app.terminate()
    }

    func testQuickDuelUsesTheKitchenAndOneGate() {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("Duel local", in: app)
        tap("chooseTrackButton", in: app)
        tap("track-2", in: app)
        tap("raceModePicker", in: app)
        tap("Duel express", in: app)
        XCTAssertFalse(app.buttons["track-2"].exists)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.staticTexts["DUEL 1/2"].waitForExistence(timeout: 45))
        XCTAssertTrue(app.staticTexts["TARTINES EN CAVALE"].exists)
        for seat in 0...1 {
            let hud = app.descendants(matching: .any)["racerHUD-player\(seat)"].label
            XCTAssertTrue(hud.contains("porte 1"), hud)
            XCTAssertFalse(hud.contains("tour "), hud)
            XCTAssertFalse(hud.contains("points"), hud)
        }
        app.terminate()
    }

    func testQuickDuelTotalsBothHeatsAndOffersARematch() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-ui.language", "en", "-soundEnabled", "NO", "--race", "--demo", "--sprint"]
        app.launch()
        XCTAssertTrue(app.buttons["nextRoundButton"].waitForExistence(timeout: 100))
        XCTAssertEqual(app.buttons["nextRoundButton"].label, "Swap sides")
        tap("nextRoundButton", in: app)
        XCTAssertTrue(app.buttons["playAgainButton"].waitForExistence(timeout: 100))
        XCTAssertEqual(app.buttons["playAgainButton"].label, "Rematch")
        XCTAssertTrue(app.staticTexts["Total"].exists)
        tap("playAgainButton", in: app)
        XCTAssertTrue(app.staticTexts["DUEL 1/2"].waitForExistence(timeout: 30))
        app.terminate()
    }

    func testLocalDuelShowsTwoChosenDriversAndControls() throws {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("driver-3", in: app)
        let duel = app.buttons["Duel local"]
        XCTAssertTrue(duel.waitForExistence(timeout: 10))
        duel.tap()
        let secondPlayer = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "J2 · ")).firstMatch
        XCTAssertTrue(secondPlayer.waitForExistence(timeout: 5))
        secondPlayer.tap()
        tap("driver-7", in: app)
        XCTAssertTrue(app.buttons["driver-7"].isSelected)
        XCTAssertTrue(app.buttons["J1 · Gigi Boulon"].exists)
        XCTAssertTrue(app.buttons["J2 · Malia Doux"].exists)
        XCTAssertTrue(app.images["La Bricabrac, le bolide de Malia Doux"].waitForExistence(timeout: 5))
        tap("J1 · Gigi Boulon", in: app)
        XCTAssertTrue(app.images["Boulon Buggy, le bolide de Gigi Boulon"].waitForExistence(timeout: 5))
        tap("J2 · Malia Doux", in: app)
        XCTAssertTrue(app.images["La Bricabrac, le bolide de Malia Doux"].waitForExistence(timeout: 5))
        tap("chooseTrackButton", in: app)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 8))
        for name in ["Gigi Boulon", "Malia Doux"] {
            let hud = app.descendants(matching: .any)
                .matching(NSPredicate(format: "label BEGINSWITH %@", name + ", ")).firstMatch
            XCTAssertTrue(hud.waitForExistence(timeout: 5))
        }
        for playerIndex in 0...1 {
            let objective = app.descendants(matching: .any)["racerHUD-player\(playerIndex)"]
            XCTAssertTrue(objective.exists, "Both local players need their own checkpoint objective.")
            XCTAssertTrue(objective.label.contains("portes validées sur 3"), "The three mandatory gates must be announced for each player.")
            XCTAssertNotNil(objective.label.range(of: "tour [1-3] sur 3", options: .regularExpression), "Every circuit now lasts three laps: \(objective.label)")
            XCTAssertTrue(objective.label.contains("prochaine porte :") || objective.label.contains("oubliée"), "Players must be guided towards their own next gate.")
        }
        XCTAssertTrue(app.staticTexts["JOUEUR 2"].exists)
        assertTouchControlsLayout(in: app, duel: true)
        let screenshot = capture("06-Duel-local", app: app)
        assertRaceCanvasIsVisible(in: screenshot)
        assertRaceCanvasFillsDisplay(in: screenshot)
        app.buttons["Droite J2"].press(forDuration: 0.15)
        for index in 0...1 {
            let gauge = app.descendants(matching: .any)["turboGauge-\(index)"]
            XCTAssertTrue((gauge.value as? String)?.contains("pour cent") == true)
        }
        app.buttons["Turbo J2"].press(forDuration: 0.15)
        tap("pauseButton", in: app)
        XCTAssertTrue(app.buttons["resumeButton"].waitForExistence(timeout: 5))
        app.terminate()
    }

    func testSquareDuelTurboTracksBothDrivers() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        // The square's flat starting straight keeps both karts clear of falls while their steering is unattended.
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO",
                               "--race", "--duel", "--sandbox-square"]
        app.launch()
        XCTAssertTrue(app.staticTexts["PELLE POSITION"].waitForExistence(timeout: 30))
        try assertTurboDrainsAndRecharges(in: app, player: 1)
        app.terminate()
    }

    func testMaliaCanDriveBedroomAndReturnToHerGarage() throws {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("driver-7", in: app)
        XCTAssertTrue(app.buttons["driver-7"].isSelected)
        XCTAssertTrue(app.images["La Bricabrac, le bolide de Malia Doux"].exists)
        XCTAssertTrue(app.staticTexts["Malia Doux et Pampy"].exists)
        capture("14-Malia-Pampy-au-garage", app: app)
        tap("enlarge-driver-malia", in: app)
        XCTAssertTrue(app.images["enlarged-driver-malia"].waitForExistence(timeout: 5))
        tap("Fermer", in: app)
        tap("vehiclePreview", in: app)
        XCTAssertEqual(app.buttons["vehiclePreview"].label, "Voir l’illustration d’origine")
        tap("rotateCarRight", in: app)
        let right = app.buttons["rotateCarRight"]
        XCTAssertEqual(right.label, "Tourner le bolide à droite")
        #if targetEnvironment(simulator)
        // The simulator starts at rest. A real device can be mid-turn.
        XCTAssertEqual(right.value as? String, "Profil droit · 45°")
        #endif
        capture("14b-Malia-Pampy-en-3D", app: app)
        tap("rotateCarLeft", in: app)
        XCTAssertEqual(app.buttons["rotateCarLeft"].label, "Tourner le bolide à gauche")
        #if targetEnvironment(simulator)
        XCTAssertEqual(app.buttons["rotateCarLeft"].value as? String, "Trois quarts avant droit · 0°")
        #endif
        tap("rotateCarRight", in: app)
        let pose = app.buttons["rotateCarRight"].value as? String
        XCTAssertFalse((pose ?? "").isEmpty)
        let zoom = app.buttons["zoomCarView"]
        XCTAssertEqual(zoom.label, "Gros plan")
        tap("zoomCarView", in: app)
        XCTAssertEqual(zoom.label, "Vue d’ensemble")
        let detail = zoom.value as? String
        XCTAssertTrue(detail?.hasPrefix("Gros plan · ") == true)
        #if targetEnvironment(simulator)
        XCTAssertEqual(detail, "Gros plan · Trois quarts avant droit · 45°")
        #endif
        capture("14c-Malia-Pampy-gros-plan", app: app)
        tap("driver-3", in: app)
        XCTAssertTrue(app.buttons["driver-3"].isSelected)
        XCTAssertEqual(app.buttons["vehiclePreview"].label, "Voir l’illustration d’origine")
        let reset = app.buttons["resetCarView"]
        XCTAssertTrue(reset.waitForExistence(timeout: 5))
        XCTAssertEqual(reset.label, "Revenir à l’angle initial")
        XCTAssertEqual(zoom.label, "Vue d’ensemble")
        XCTAssertEqual(reset.value as? String, detail)
        tap("zoomCarView", in: app)
        XCTAssertEqual(reset.value as? String, pose)
        tap("resetCarView", in: app)
        XCTAssertEqual(app.buttons["rotateCarRight"].value as? String, "Trois quarts avant droit · 0°")
        tap("driver-7", in: app)
        XCTAssertTrue(app.buttons["driver-7"].isSelected)
        tap("zoomCarView", in: app)
        XCTAssertEqual(zoom.value as? String, "Gros plan · Vue de face · 0°")
        tap("vehiclePreview", in: app)
        XCTAssertTrue(app.buttons["rotateCarLeft"].waitForNonExistence(timeout: 3))
        XCTAssertTrue(app.images["La Bricabrac, le bolide de Malia Doux"].waitForExistence(timeout: 5))
        tap("vehiclePreview", in: app)
        XCTAssertTrue(zoom.waitForExistence(timeout: 5))
        XCTAssertEqual(zoom.label, "Gros plan")
        tap("vehiclePreview", in: app)
        tap("chooseTrackButton", in: app)
        tap("track-1", in: app)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        try assertTurboDrainsAndRecharges(in: app, player: 0)
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 8))
        let hud = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", "Malia Doux, ")).firstMatch
        XCTAssertTrue(hud.waitForExistence(timeout: 5))
        app.buttons["Droite"].press(forDuration: 0.15)
        assertRaceCanvasIsVisible(in: capture("15-Malia-Pampy-course-chambre", app: app))
        tap("pauseButton", in: app)
        tap("Retour au garage", in: app)
        XCTAssertTrue(app.buttons["driver-7"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["driver-7"].isSelected)
        app.terminate()
    }

    func testGaragePreviewsOnlyTheThreeSpecialStages() {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        XCTAssertTrue(app.buttons["chooseTrackButton"].waitForExistence(timeout: 10))
        XCTAssertEqual(app.buttons["seasonMenu"].label, "3 spéciales")
        tap("seasonMenu", in: app)
        tap("enlarge-track-seau-express", in: app)
        XCTAssertTrue(app.images["enlarged-track-seau-express"].waitForExistence(timeout: 5))
        for id in ["grand-detour", "etoile-polaire", "seau-express"] {
            tap("nextMap", in: app)
            XCTAssertTrue(app.images["enlarged-track-" + id].waitForExistence(timeout: 5))
        }
        app.terminate()
    }

    func testMapPreviewPreservesTheStartingCircuit() {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("chooseTrackButton", in: app)
        tap("track-1", in: app)
        tap("enlarge-track-unicorn-bedroom", in: app)
        XCTAssertTrue(app.images["enlarged-track-unicorn-bedroom"].waitForExistence(timeout: 5))
        tap("previousMap", in: app)
        XCTAssertTrue(app.images["enlarged-track-breakfast"].waitForExistence(timeout: 5))
        tap("previousMap", in: app)
        XCTAssertTrue(app.images["enlarged-track-christmas-garden"].waitForExistence(timeout: 5))
        tap("nextMap", in: app)
        XCTAssertTrue(app.images["enlarged-track-breakfast"].waitForExistence(timeout: 5))
        tap("Fermer", in: app)
        XCTAssertTrue(app.images["track-artwork-unicorn-bedroom"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["track-1"].isSelected)
        app.terminate()
    }

    func testIllustratedCircuitsKeepTheirNamesAndSelection() throws {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("chooseTrackButton", in: app)
        XCTAssertEqual(app.buttons["track-0"].label, "Tartines en cavale")
        XCTAssertEqual(app.buttons["track-1"].label, "Dodo Rodéo")
        let kitchenArt = app.images["track-artwork-breakfast"]
        let bedroomArt = app.images["track-artwork-unicorn-bedroom"]
        XCTAssertTrue(kitchenArt.waitForExistence(timeout: 5))
        capture("16-Tartines-en-cavale-selection", app: app)
        XCTAssertTrue(app.scrollViews.firstMatch.frame.contains(kitchenArt.frame), "The complete illustration must fit the visible scroll area: \(kitchenArt.frame).")
        tap("track-1", in: app)
        XCTAssertTrue(app.buttons["track-1"].isSelected)
        XCTAssertTrue(bedroomArt.waitForExistence(timeout: 5))
        XCTAssertFalse(kitchenArt.exists)
        capture("17-Dodo-rodeo-selection", app: app)
        XCTAssertTrue(app.scrollViews.firstMatch.frame.contains(bedroomArt.frame), "The complete illustration must fit the visible scroll area: \(bedroomArt.frame).")
        XCTAssertEqual(app.buttons["track-2"].label, "Boucan au garage")
        tap("track-2", in: app)
        XCTAssertTrue(app.buttons["track-2"].isSelected)
        let garageArt = app.images["track-artwork-garage-workshop"]
        XCTAssertTrue(garageArt.waitForExistence(timeout: 5))
        XCTAssertFalse(bedroomArt.exists)
        capture("18-Boucan-au-garage-selection", app: app)
        XCTAssertTrue(app.scrollViews.firstMatch.frame.contains(garageArt.frame))
        tap("track-0", in: app)
        XCTAssertTrue(app.buttons["track-0"].isSelected)
        XCTAssertTrue(kitchenArt.waitForExistence(timeout: 5))
        XCTAssertFalse(bedroomArt.exists)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts["TARTINES EN CAVALE"].waitForExistence(timeout: 5))
        tap("pauseButton", in: app)
        tap("Retour au garage", in: app)
        tap("chooseTrackButton", in: app)
        XCTAssertTrue(app.buttons["track-0"].isSelected)
        XCTAssertTrue(kitchenArt.waitForExistence(timeout: 5))
        app.terminate()
    }

    func testBedroomCanBeSelectedAndDriven() throws {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("chooseTrackButton", in: app)
        tap("track-1", in: app)
        XCTAssertTrue(app.buttons["track-1"].isSelected)
        capture("10-Chambre-selectionnee", app: app)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts["DODO RODÉO"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 8))
        assertTouchControlsLayout(in: app, duel: false)
        assertRaceCanvasIsVisible(in: capture("11-Chambre-depart-sur-le-lit", app: app))
        tap("pauseButton", in: app)
        tap("Retour au garage", in: app)
        tap("chooseTrackButton", in: app)
        XCTAssertTrue(app.buttons["track-1"].isSelected, "The chosen circuit must survive returning to the garage.")
        app.terminate()
    }

    func testGarageWorkshopCanBeSelectedAndDriven() throws {
        continueAfterFailure = false
        let app = launchGame()
        tap("playButton", in: app)
        tap("chooseTrackButton", in: app)
        tap("track-2", in: app)
        XCTAssertTrue(app.buttons["track-2"].isSelected)
        tap("startRaceButton", in: app)
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts["BOUCAN AU GARAGE"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Enfin… presque."].waitForNonExistence(timeout: 8))
        assertRaceCanvasIsVisible(in: capture("19-Garage-course-native", app: app))
        tap("pauseButton", in: app)
        tap("Retour au garage", in: app)
        tap("chooseTrackButton", in: app)
        XCTAssertTrue(app.buttons["track-2"].isSelected)
        XCTAssertTrue(app.images["track-artwork-garage-workshop"].exists)
        app.terminate()
    }

    func testArtPassFinishCelebrationKeepsActionsAvailableOnEveryTrack() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        for track in ["", "--bedroom", "--workshop"] {
            app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR",
                                   "-soundEnabled", "NO", "--race", "--demo", "--cockpit"]
            if !track.isEmpty { app.launchArguments.append(track) }
            app.launch()
            XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
            let action = app.buttons.matching(NSPredicate(
                format: "identifier IN %@", ["nextRoundButton", "playAgainButton"])).firstMatch
            XCTAssertTrue(action.waitForExistence(timeout: 210), "The real driving replay must reach the result on \(track).")
            XCTAssertTrue(action.isHittable, "The celebration must not capture action hit testing.")
            let ranking = app.descendants(matching: .any)["raceResults"]
            XCTAssertTrue(ranking.exists)
            capture("Art-pass-arrivee-\(track.isEmpty ? "cuisine" : track)", app: app)
            if app.buttons["nextRoundButton"].exists {
                app.buttons["nextRoundButton"].tap()
                XCTAssertTrue(app.buttons["nextRoundButton"].waitForNonExistence(timeout: 8))
                XCTAssertTrue(app.buttons["pauseButton"].isHittable)
                XCTAssertTrue(app.buttons["cameraModeButton"].exists)
            }
            app.terminate()
        }
    }

    func testBedroomDuelPreservesBothFinishTimesInRanking() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO",
                               "--race", "--demo", "--bedroom", "--duel"]
        app.launch()
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        let firstArrival = app.descendants(matching: .any).matching(NSPredicate(
            format: "label BEGINSWITH %@ AND label CONTAINS %@", "Lola Pop, ", ", arrivé en ")).firstMatch
        XCTAssertTrue(firstArrival.waitForExistence(timeout: 180))
        let lolaTime = firstArrival.label.components(separatedBy: "arrivé en ").last!
        // If XCTest resumes after deceleration, the result row has replaced
        // the racing card. An unfinished driver must still have a live card.
        let bob = app.descendants(matching: .any).matching(NSPredicate(
            format: "label BEGINSWITH %@ AND (label CONTAINS %@ OR (identifier BEGINSWITH %@ AND label CONTAINS %@))",
            "Bob Myrtille, ", " points", "result-row-", ", arrivé en ")).firstMatch
        XCTAssertTrue(bob.exists)
        if !bob.label.contains("arrivé en ") {
            XCTAssertFalse(app.buttons["nextRoundButton"].exists, "A local driver is still racing.")
            assertRaceCanvasIsVisible(in: capture("12-Chambre-attente-de-J2", app: app))
        }
        let secondArrival = app.descendants(matching: .any).matching(NSPredicate(
            format: "label BEGINSWITH %@ AND label CONTAINS %@", "Bob Myrtille, ", ", arrivé en ")).firstMatch
        XCTAssertTrue(secondArrival.waitForExistence(timeout: 180))
        let bobTime = secondArrival.label.components(separatedBy: "arrivé en ").last!
        XCTAssertTrue(app.buttons["nextRoundButton"].waitForExistence(timeout: 20))
        let labels = try podiumLabels(in: app)
        for (name, time) in [("Lola Pop", lolaTime), ("Bob Myrtille", bobTime)] {
            let label = try XCTUnwrap(labels.first { $0.hasPrefix(name + ", ") }, name)
            XCTAssertTrue(label.contains("position "), label)
            XCTAssertTrue(label.hasSuffix(time), "The podium must retain the finish-line time for \(name).")
        }
        for label in labels where label.contains("non classé") {
            XCTAssertTrue(label.hasSuffix("—"), "A DNF must not invent a time.")
        }
        capture("13-Chambre-duel-classement-chronometre", app: app)
        tap("nextRoundButton", in: app)
        XCTAssertTrue(app.buttons["nextRoundButton"].waitForNonExistence(timeout: 5))
        XCTAssertTrue(app.buttons["pauseButton"].isHittable)
        app.terminate()
    }

    func testChampionshipCanFinishAndReplay() throws {
        continueAfterFailure = false
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO", "--race", "--demo"]
        app.launch()
        XCTAssertTrue(app.buttons["pauseButton"].waitForExistence(timeout: 30))
        let nextRound = app.buttons["nextRoundButton"]
        let playAgain = app.buttons["playAgainButton"]
        let roundAction = app.buttons.matching(NSPredicate(format: "identifier IN %@", ["nextRoundButton", "playAgainButton"])).firstMatch
        var finished = false
        for round in 1...9 {
            XCTAssertTrue(roundAction.waitForExistence(timeout: 180), "The driving bot must complete the required laps in round \(round).")
            if playAgain.exists {
                finished = true
                break
            }
            XCTAssertLessThan(round, 9, "With four drivers and three points to win, the championship must finish by round nine.")
            if round == 1 { capture("07-Premiere-manche-terminee", app: app) }
            XCTAssertTrue(nextRound.isHittable)
            nextRound.tap()
            XCTAssertTrue(nextRound.waitForNonExistence(timeout: 5))
        }
        XCTAssertTrue(finished, "The live championship must produce a champion.")
        capture("08-Championnat-termine", app: app)
        tap("playAgainButton", in: app)
        XCTAssertTrue(app.buttons["driver-0"].waitForExistence(timeout: 10), "Replay must return to the garage.")
        XCTAssertTrue(app.buttons["chooseTrackButton"].exists)
        capture("09-Revanche-au-garage", app: app)
        app.terminate()
    }

    #if DEBUG && os(iOS) && targetEnvironment(simulator)
    // Subscribe before launch, even if the first HUD update precedes the tap returning.
    private func firstSceneUpdate(in app: XCUIApplication) -> XCTDarwinNotificationExpectation {
        let probe = UUID().uuidString
        app.launchEnvironment["TM_CAMERA_PROBE"] = probe
        return XCTDarwinNotificationExpectation(notificationName: "fr.pieper.turbomiette.camera.\(probe)")
    }
    #endif

    @discardableResult
    private func launchGame(_ app: XCUIApplication = XCUIApplication()) -> XCUIApplication {
        #if os(iOS)
        XCUIDevice.shared.orientation = .landscapeLeft
        #endif
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR", "-soundEnabled", "NO"]
        app.launch()
        XCTAssertTrue(app.buttons["playButton"].waitForExistence(timeout: 20))
        return app
    }

    private func assertTurboDrainsAndRecharges(in app: XCUIApplication, player: Int,
                                               file: StaticString = #filePath, line: UInt = #line) throws {
        let elements = app.descendants(matching: .any)
        let gauge = elements["turboGauge-\(player)"]
        let otherGauge = player == 1 ? elements["turboGauge-0"] : nil
        let full = NSPredicate(format: "value == %@", "100 pour cent, Prêt")
        func waitForGauge(_ condition: NSPredicate) {
            let ready = XCTNSPredicateExpectation(predicate: condition, object: gauge)
            XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 15), .completed, file: file, line: line)
        }
        func percentage(_ element: XCUIElement) throws -> Int {
            let value = try XCTUnwrap(element.value as? String, file: file, line: line)
            let prefix = value.components(separatedBy: " pour cent, ")
            XCTAssertEqual(prefix.count, 2, value, file: file, line: line)
            return try XCTUnwrap(Int(prefix[0]), value, file: file, line: line)
        }

        waitForGauge(full)
        let before = try percentage(gauge)
        let fullWidth = try renderedTurboWidth(gauge, phase: "full")
        XCTAssertGreaterThan(fullWidth, 65, "A full gauge must visibly fill its track.", file: file, line: line)
        let otherBefore = try otherGauge.map(percentage)
        let otherWidthBefore = try otherGauge.map { try renderedTurboWidth($0, phase: "before-peer-boost") }
        if let otherBefore { XCTAssertEqual(otherBefore, 100, file: file, line: line) }
        app.buttons[player == 1 ? "Turbo J2" : "Turbo"].press(forDuration: 1.15)
        let spent = try percentage(gauge)
        XCTAssertGreaterThanOrEqual(spent, 0, file: file, line: line)
        XCTAssertLessThan(spent, before - 10, "The HUD must show the turbo used during the press.", file: file, line: line)
        let usedWidth = try renderedTurboWidth(gauge, phase: "released")
        XCTAssertLessThan(usedWidth, fullWidth - 8, "The colored bar must shrink when fuel is spent.", file: file, line: line)
        let otherAfter = try otherGauge.map(percentage)
        if let otherGauge, let otherWidthBefore {
            XCTAssertEqual(otherAfter, otherBefore, "J2 must spend only their own turbo.", file: file, line: line)
            let otherWidthAfter = try renderedTurboWidth(otherGauge, phase: "after-peer-boost")
            XCTAssertEqual(otherWidthAfter, otherWidthBefore, accuracy: 2, "J1's colored bar must stay full.", file: file, line: line)
        }
        // An unattended kart can eventually fall. Observe actual recharge on the same straight.
        let refilling = NSPredicate { object, _ in
            guard let text = (object as? XCUIElement)?.value as? String,
                  let charge = Int(text.prefix(while: \.isNumber)) else { return false }
            return charge >= spent + 15 && text.hasSuffix(", Prêt")
        }
        waitForGauge(refilling)
        let recovered = try percentage(gauge)
        XCTAssertGreaterThanOrEqual(recovered, spent + 15, "The HUD must recharge after release.", file: file, line: line)
        let restoredWidth = try renderedTurboWidth(gauge, phase: "recharged")
        XCTAssertGreaterThan(restoredWidth, usedWidth + 7, "The colored bar must grow again.", file: file, line: line)
        print("TM_TURBO_FILL player=\(player + 1) full=\(fullWidth) released=\(usedWidth) recharged=\(restoredWidth) sampleWidth=100")
        app.buttons[player == 1 ? "Turbo J2" : "Turbo"].press(forDuration: 0.75)
        let spentAgain = try percentage(gauge)
        XCTAssertLessThan(spentAgain, recovered - 5, "A fresh press must use the recharged reserve.", file: file, line: line)
        print("TM_TURBO_HUD player=\(player + 1) before=\(before) afterPress=\(spent) recharged=\(recovered) afterSecondPress=\(spentAgain)")
        if let otherBefore, let otherAfter { print("TM_TURBO_PEER player=1 before=\(otherBefore) afterPress=\(otherAfter)") }
    }

    // A landscape iPhone screenshot can store its pixels rotated, with an EXIF orientation.
    private func uprightThumbnail(_ screenshot: XCUIScreenshot, maxSize: Int) throws -> CGImage {
        let source = try XCTUnwrap(CGImageSourceCreateWithData(screenshot.pngRepresentation as CFData, nil))
        let options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                        kCGImageSourceCreateThumbnailWithTransform: true,
                                        kCGImageSourceThumbnailMaxPixelSize: maxSize]
        return try XCTUnwrap(CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary))
    }

    #if os(iOS) && targetEnvironment(simulator)
    private func readThumbnail<T>(_ screenshot: XCUIScreenshot, maxSize: Int,
                                  read: (UnsafeRawBufferPointer, Int, Int) throws -> T) throws -> T {
        let image = try uprightThumbnail(screenshot, maxSize: maxSize)
        let width = image.width, height = image.height
        var rgba = [UInt8](repeating: 0, count: width * height * 4)
        return try rgba.withUnsafeMutableBytes { pixels in
            let context = try XCTUnwrap(CGContext(data: pixels.baseAddress, width: width, height: height,
                bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue))
            context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
            return try read(UnsafeRawBufferPointer(pixels), width, height)
        }
    }

    // The result fade lasts up to 0.55 s. Only resample a missing panel
    // and never restart the deadline while waiting for the compositor.
    private func captureSeasonPodium(_ name: String, deadline: TimeInterval) throws {
        for sample in 1...3 {
            let frame = XCUIScreen.main.screenshot()
            if try readThumbnail(frame, maxSize: 328, read: CupPodium.visible) {
                attach(frame, named: name)
                return
            }
            guard sample < 3 && ProcessInfo.processInfo.systemUptime + 0.35 < deadline else {
                attach(frame, named: "Incomplete-" + name)
                XCTFail("Missing visible cup panel or primary action in " + name)
                return
            }
            Thread.sleep(forTimeInterval: 0.35)
        }
    }

    private func assertCockpitInstruments(in first: XCUIScreenshot, track: String) throws {
        // This journey starts with Lola. Other display layouts have different projections.
        let raw = try XCTUnwrap(first.image.cgImage)
        guard UIDevice.current.userInterfaceIdiom == .phone,
              max(raw.width, raw.height) == 2622, min(raw.width, raw.height) == 1206 else {
            print("TM_INSTRUMENTS track=\(track) unsupported=\(raw.width)x\(raw.height)")
            return
        }
        // Also retain any follow-up so a transient omission is visible in
        // the archive even when the next frame passes. Keep the first image.
        for sample in 1...3 {
            if sample > 1 { Thread.sleep(forTimeInterval: 0.25) }
            let screenshot = sample == 1 ? first : XCUIScreen.main.screenshot()
            if sample > 1 {
                let attachment = XCTAttachment(screenshot: screenshot)
                attachment.name = "Cockpit-\(track)-sample-\(sample)"
                attachment.lifetime = .keepAlways
                add(attachment)
            }
            let reading = try readThumbnail(screenshot, maxSize: 656) { pixels, width, height in
                try XCTUnwrap(CockpitReadability(rgba: pixels, width: width, height: height))
            }
            print("TM_INSTRUMENTS track=\(track) sample=\(sample) dial=\(reading.dial) rim=\(reading.rim) bonnet=\(reading.bonnet)")
            if reading.complete {
                if sample > 1 { print("TM_INSTRUMENTS track=\(track) recovered=\(sample)") }
                return
            }
        }
        XCTFail("\(track): cockpit dial or steering rim missing across three consecutive samples")
    }
    #endif

    /// Sample the gauge itself at a fixed width, independent of the screen's scale factor.
    private func renderedTurboWidth(_ gauge: XCUIElement, phase: String) throws -> Int {
        let screenshot = gauge.screenshot()
        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = "\(gauge.identifier)-\(phase)"
        attachment.lifetime = .keepAlways
        add(attachment)
        let image = try uprightThumbnail(screenshot, maxSize: 200)
        // The colored fill is saturated. The empty track, percentage and 20% marker are neutral.
        // The bar is 4–11 points from the bottom. At 80% of the
        // thumbnail height we sample inside it with one or two text rows.
        let row = try XCTUnwrap(image.cropping(to: CGRect(x: 0, y: image.height * 4 / 5, width: image.width, height: 1)))
        let width = 100
        var rgba = [UInt8](repeating: 0, count: width * 4)
        return try rgba.withUnsafeMutableBytes { pixels in
            let context = try XCTUnwrap(CGContext(data: pixels.baseAddress, width: width, height: 1, bitsPerComponent: 8,
                                                  bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
                                                  bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue))
            context.draw(row, in: CGRect(x: 0, y: 0, width: width, height: 1))
            return (0..<width).filter { x in
                let red = Int(pixels[4 * x]), green = Int(pixels[4 * x + 1]), blue = Int(pixels[4 * x + 2])
                let brightest = max(red, green, blue)
                return brightest > 150 && brightest - min(red, green, blue) > 85
            }.count
        }
    }

    private func assertPauseAndResume(in app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        // Fixed race buttons never need a scroll search. Wait for the actual
        // hit target once, then check that the menu hands control back.
        let pause = app.buttons["pauseButton"].firstMatch
        let resume = app.buttons["resumeButton"].firstMatch
        let steering = app.buttons["Gauche"].firstMatch
        XCTAssertTrue(pause.wait(for: \.isHittable, toEqual: true, timeout: 10), "Pause unavailable", file: file, line: line)
        pause.tap()
        XCTAssertTrue(resume.wait(for: \.isHittable, toEqual: true, timeout: 10), "Resume unavailable", file: file, line: line)
        XCTAssertFalse(steering.exists, "Steering exposed behind pause", file: file, line: line)
        resume.tap()
        XCTAssertTrue(resume.waitForNonExistence(timeout: 5), file: file, line: line)
        XCTAssertTrue(steering.wait(for: \.isHittable, toEqual: true, timeout: 5), "Steering unavailable", file: file, line: line)
    }

    private func tap(_ identifier: String, in app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        let button = app.buttons[identifier]
        XCTAssertTrue(button.waitForExistence(timeout: 10), "Missing button: \(identifier)", file: file, line: line)
        tapReady(button, in: app, file: file, line: line)
    }

    // The caller has already waited for firstMatch. Resolve the unique button
    // for the tap, without polling the accessibility tree a second time.
    private func tapReady(_ button: XCUIElement, in app: XCUIApplication,
                          file: StaticString = #filePath, line: UInt = #line) {
        if !button.isHittable {
            if app.scrollViews.firstMatch.exists { app.scrollViews.firstMatch.swipeUp() }
            XCTAssertTrue(button.isHittable, "Button is not reachable: \(button.identifier)", file: file, line: line)
        }
        button.tap()
    }

    private func assertTouchControlsLayout(in app: XCUIApplication, duel: Bool,
                                          file: StaticString = #filePath, line: UInt = #line) {
        let labels = ["Gauche", "Droite", "Frein", "Turbo"] + (duel ? ["Gauche J2", "Droite J2", "Frein J2", "Turbo J2"] : [])
        #if os(iOS)
        let isPad = UIDevice.current.userInterfaceIdiom == .pad
        // The UITest runner can report a legacy UIKit screen size. SpringBoard
        // exposes the actual display in the same XCTest coordinates as the app.
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard").frame
        // SpringBoard may keep portrait axes while the game is landscape.
        let display = CGRect(x: 0, y: 0, width: max(springboard.width, springboard.height),
                             height: min(springboard.width, springboard.height))
        let window = app.windows.firstMatch.frame
        var targets: [(label: String, frame: CGRect, hittable: Bool, minimum: CGFloat)] = []
        for label in labels {
            let button = app.buttons[label]
            let minimum: CGFloat = isPad ? (duel ? 112 : (label == "Turbo" ? 148 : 128)) : 44
            targets.append((label, button.frame, button.isHittable, minimum))
        }
        let pause = app.buttons["pauseButton"]
        targets.append(("Pause", pause.frame, pause.isHittable, 44))
        func rectangle(_ frame: CGRect) -> [String: Double] {
            ["x": Double(frame.minX), "y": Double(frame.minY), "width": Double(frame.width), "height": Double(frame.height)]
        }
        let report: [String: Any] = ["device": isPad ? "iPad" : "iPhone", "mode": duel ? "duel" : "solo",
            "units": "points", "display": rectangle(display), "springboard": rectangle(springboard), "window": rectangle(window),
            "targets": targets.map { ["label": $0.label, "frame": rectangle($0.frame), "hittable": $0.hittable, "minimumSize": Double($0.minimum)] }]
        if let data = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]),
           let text = String(data: data, encoding: .utf8) {
            let attachment = XCTAttachment(string: text)
            attachment.name = "Touch-controls-\(isPad ? "iPad" : "iPhone")-\(duel ? "duel" : "solo")-points"
            attachment.lifetime = .keepAlways
            add(attachment)
        } else { XCTFail("Could not export touch target measurements.", file: file, line: line) }
        XCTAssertFalse(display.isEmpty, "The physical display bounds must be available.", file: file, line: line)
        XCTAssertEqual(window.width, display.width, accuracy: 1, "The race must use the full landscape display.", file: file, line: line)
        XCTAssertEqual(window.height, display.height, accuracy: 1, "The race must use the full landscape display.", file: file, line: line)
        for target in targets {
            XCTAssertTrue(target.hittable, "The touch control must remain reachable: \(target.label)", file: file, line: line)
            // Product minimums at full iPad size; phone controls retain at least
            // the standard 44 pt touch target without forcing a tablet layout.
            XCTAssertGreaterThanOrEqual(target.frame.width, target.minimum - 1, "\(target.label) is too narrow: \(target.frame)", file: file, line: line)
            XCTAssertGreaterThanOrEqual(target.frame.height, target.minimum - 1, "\(target.label) is too short: \(target.frame)", file: file, line: line)
            XCTAssertTrue(display.insetBy(dx: -1, dy: -1).contains(target.frame), "\(target.label) extends beyond the display: \(target.frame), display \(display)", file: file, line: line)
        }
        for first in targets.indices {
            for second in targets.indices where second > first {
                let overlap = targets[first].frame.intersection(targets[second].frame)
                XCTAssertTrue(overlap.isNull || overlap.width < 0.5 || overlap.height < 0.5,
                    "Touch targets overlap: \(targets[first].label) and \(targets[second].label), intersection \(overlap)", file: file, line: line)
            }
        }
        #else
        for label in labels {
            XCTAssertTrue(app.buttons[label].isHittable, "Both players must have reachable controls: \(label)", file: file, line: line)
        }
        #endif
    }

    @discardableResult
    private func capture(_ name: String, app: XCUIApplication) -> XCUIScreenshot {
        #if os(iOS)
        // App-only screenshots can apply a portrait crop to a landscape game on Simulator.
        let screenshot = XCUIScreen.main.screenshot()
        #else
        let screenshot = app.screenshot()
        #endif
        attach(screenshot, named: name)
        return screenshot
    }

    private func attach(_ screenshot: XCUIScreenshot, named name: String) {
        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func assertRaceCanvasFillsDisplay(in screenshot: XCUIScreenshot, file: StaticString = #filePath, line: UInt = #line) {
        #if os(iOS)
        guard let image = screenshot.image.cgImage else { XCTFail("Missing display image.", file: file, line: line); return }
        // These exposed kitchen strips avoid controls, the home indicator and
        // rounded corners. A safe-area-sized renderer leaves them pure black.
        let edges = [CGRect(x: 0.955, y: 0.38, width: 0.02, height: 0.16),
                     CGRect(x: 0.40, y: 0.95, width: 0.20, height: 0.02)]
        for (index, edge) in edges.enumerated() {
            let rect = CGRect(x: edge.minX * CGFloat(image.width), y: edge.minY * CGFloat(image.height),
                              width: edge.width * CGFloat(image.width), height: edge.height * CGFloat(image.height))
            guard let crop = image.cropping(to: rect) else { XCTFail("Missing display edge.", file: file, line: line); return }
            var pixels = [UInt8](repeating: 0, count: 32 * 32 * 4)
            let drawn = pixels.withUnsafeMutableBytes { bytes -> Bool in
                guard let context = CGContext(data: bytes.baseAddress, width: 32, height: 32, bitsPerComponent: 8,
                    bytesPerRow: 32 * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
                context.draw(crop, in: CGRect(x: 0, y: 0, width: 32, height: 32))
                return true
            }
            XCTAssertTrue(drawn, file: file, line: line)
            let black = (0..<(32 * 32)).filter { pixel in
                let offset = pixel * 4
                return pixels[offset] < 4 && pixels[offset + 1] < 4 && pixels[offset + 2] < 4
            }.count
            XCTAssertLessThan(Double(black) / Double(32 * 32), 0.8,
                "The \(index == 0 ? "right" : "bottom") edge is black: the race canvas must extend beyond the safe area.", file: file, line: line)
        }
        #endif
    }

    private func assertRaceCanvasIsVisible(in screenshot: XCUIScreenshot, file: StaticString = #filePath, line: UInt = #line) {
        #if os(iOS)
        let image = screenshot.image.cgImage
        #else
        let image = screenshot.image.cgImage(forProposedRect: nil, context: nil, hints: nil)
        #endif
        guard let image,
              let center = image.cropping(to: CGRect(x: Double(image.width) * 0.25,
                                                     y: Double(image.height) * 0.25,
                                                     width: Double(image.width) * 0.5,
                                                     height: Double(image.height) * 0.5)) else {
            XCTFail("Could not inspect the race screenshot.", file: file, line: line)
            return
        }
        let side = 48
        let pixels = UnsafeMutablePointer<UInt8>.allocate(capacity: side * side * 4)
        defer { pixels.deallocate() }
        guard let context = CGContext(data: pixels, width: side, height: side,
                                      bitsPerComponent: 8, bytesPerRow: side * 4,
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
            XCTFail("Could not read the race screenshot.", file: file, line: line)
            return
        }
        context.setFillColor(CGColor(gray: 1, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: side, height: side))
        context.draw(center, in: CGRect(x: 0, y: 0, width: side, height: side))
        let drawnPixels = (0..<(side * side)).filter { pixel in
            let offset = pixel * 4
            return pixels[offset] < 245 || pixels[offset + 1] < 245 || pixels[offset + 2] < 245
        }.count
        // The center excludes HUD and controls. A blank RealityKit surface must fail this smoke gate.
        XCTAssertGreaterThan(Double(drawnPixels) / Double(side * side), 0.05,
                             "The race canvas stayed white: the 3D circuit did not render.", file: file, line: line)
    }
}
