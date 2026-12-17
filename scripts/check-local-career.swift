import Foundation
import TurboMietteCore

/// Compile this probe with LocalCareer.swift against the same TurboMietteCore
/// module as the app. No UI, production preferences or online scores are touched.
/// From the repo root, on macOS or Linux:
///   mkdir -p .build/career
///   swiftc -emit-library -static -emit-module -module-name TurboMietteCore -parse-as-library Sources/TurboMietteCore/*.swift -o .build/career/libTurboMietteCore.a
///   swiftc -I .build/career Sources/TurboMiette/LocalCareer.swift scripts/check-local-career.swift .build/career/libTurboMietteCore.a -o .build/career/check
///   .build/career/check
@main
struct CheckLocalCareer {
    @MainActor static func main() {
        let suite = "TurboMiette.career-test." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        defaults.set(8, forKey: "championshipWins")
        var career = LocalCareer(defaults: defaults)
        precondition(career.familyCups == 8)

        let lola = Driver.roster.first { $0.id == "lola" }!
        let bob = Driver.roster.first { $0.id == "bob" }!
        let sprint = RaceEngine(player: lola, secondPlayer: bob, mode: .sprint)
        let duel = CareerRun(store: career)
        finish(sprint)
        duel.record(sprint)
        sprint.startNextRound()
        finish(sprint)
        duel.record(sprint)
        precondition(duel.rewards.isEmpty && defaults.data(forKey: "turbo-miette.career.v1") == nil)

        let prune = Driver.roster.first { $0.id == "prune" }!
        let guestRace = RaceEngine(player: prune, track: .unicornBedroom, mode: .freeLaps, grandPrix: true)
        finish(guestRace)
        precondition(guestRace.rivalFinish?.won == true)
        let earned = Set(guestRace.grandPrixStatus!.earned)
        precondition(!earned.isEmpty)
        CareerRun(players: [.guest], store: career).record(guestRace)
        career.repaint(lola, with: .vanilla, for: .guest)
        precondition(defaults.data(forKey: "turbo-miette.career.v1") == nil)
        career.repaint(lola, with: .raspberry, for: .one)
        career.repaint(lola, with: .mint, for: .two)
        career = LocalCareer(defaults: defaults)
        precondition(career.history(.one).paint(for: lola) == .raspberry)
        precondition(career.history(.two).paint(for: lola) == .mint)
        precondition(career.history(.two).paint(for: bob) == .stock)
        career.repaint(lola, with: .stock, for: .two)
        precondition(career.history(.two).paints == nil)
        let gp = CareerRun(players: [.two], store: career)
        gp.record(guestRace)
        precondition(gp.rewards.contains { $0.1 == "Nouvel autocollant" })
        gp.record(guestRace)
        precondition(career.history(.two).rivals == ["papi"])
        precondition(career.history(.one).rivals == nil)
        precondition(career.history(.one).objectives.isEmpty)
        precondition(career.history(.two).objectives == earned)
        precondition(career.history(.two).gold + career.history(.two).silver + career.history(.two).bronze <= 1)

        for mode in [RaceMode.houseCup, .promenadeCup, .championship] {
            var engine = RaceEngine(player: lola, secondPlayer: bob, seed: 3, mode: mode)
            var run = CareerRun(players: [.two, .one], store: career)
            while true {
                let previous = career.familyCups
                finish(engine)
                let winner = engine.racers.first { $0.id == engine.winnerID }
                run.record(engine)
                run.record(engine)
                // Reopen the store as if a session had been terminated on the podium.
                career = LocalCareer(defaults: defaults)
                let saves = career.resumes(for: .two)
                precondition(career.history(.two).objectives == earned)
                precondition(career.resumes(for: .one).isEmpty)
                if engine.phase == .finished {
                    precondition(saves.isEmpty)
                    precondition(career.familyCups == previous + (winner?.isHuman == true ? 1 : 0))
                    break
                }
                precondition(saves.count == 1)
                let save = saves[0]
                precondition(save.players == [.two, .one])
                precondition(save.state.scores == engine.scores)
                precondition(save.state.roundNumber == engine.roundNumber)
                let next = RaceEngine(resuming: save.state)!
                precondition(next.roundNumber == engine.roundNumber + 1)
                precondition(next.track.id == save.state.nextTrackID)
                precondition(next.scores == engine.scores)
                engine = next
                run = CareerRun(resume: save, store: career)
            }
        }
        var history = DriverHistory()
        let objectives = GrandPrixChapter.all.flatMap { $0.objectives.map(\.id) }
        for (limit, title) in [(0, "Pilote du dimanche"), (3, "As de la tartine"),
                               (9, "Roi de la glisse"), (18, "Légende des Miettes")] {
            history.objectives = Set(objectives.prefix(limit))
            precondition(history.badge == title)
            precondition(history.unlocked(.raid) == (limit >= 3))
            precondition(history.unlocked(.sprint) == (limit >= 9))
        }
        let total = career.familyCups
        defaults.set(Data([0]), forKey: "turbo-miette.career.v1")
        let recovered = LocalCareer(defaults: defaults)
        precondition(recovered.warning != nil && recovered.history(.two).objectives == earned)
        precondition(recovered.history(.two).rivals == ["papi"])
        precondition(recovered.familyCups == total && recovered.resumes(for: .two).isEmpty)
        let before = try! recovered.archive()
        precondition(recovered.preview(before) == total)
        precondition(!recovered.restore(Data([1, 2, 3])) && !recovered.hasPrevious)
        precondition(!recovered.restore(Data(repeating: 0, count: 256 * 1024 + 1)))
        recovered.equip(.sprint, for: .one)
        precondition(recovered.history(.one).equipped == .standard)
        let current = SeasonChampionship.current
        let single = RaceEngine(player: lola, mode: .freeLaps, specialStageID: current.stages[0].id)
        finish(single)
        let standalone = CareerRun(players: [.one], store: recovered)
        standalone.record(single)
        precondition(standalone.rewards.contains { $0.1 == "Raid" })
        precondition(recovered.history(.one).unlocked(.raid) && !recovered.history(.one).unlocked(.sprint))
        let season = RaceEngine(player: lola, mode: .freeLaps, season: true)
        let run = CareerRun(players: [.one], store: recovered)
        for stage in current.stages {
            finish(season)
            run.record(season)
            run.record(season)
            precondition(recovered.history(.one).stageIDs!.contains(stage.id))
            if season.phase == .roundOver { season.startNextRound() }
        }
        let after = recovered.history(.one)
        precondition(after.achievements.contains(.season))
        precondition(after.achievements.contains(.champion) == (season.winnerID == season.player?.id))
        precondition(after.unlocked(.sprint) && !recovered.history(.guest).unlocked(.raid))
        recovered.equip(.sprint, for: .one)
        precondition(LocalCareer(defaults: defaults).history(.one).equipped == .sprint)
        precondition(recovered.restore(before))
        let reloaded = LocalCareer(defaults: defaults)
        precondition(reloaded.history(.two).rivals == ["papi"])
        precondition(reloaded.hasPrevious && reloaded.history(.one).equipped == .standard)
        precondition(reloaded.undoRestore() && !reloaded.hasPrevious)
        precondition(reloaded.history(.one).equipped == .sprint)

        let trial = RaceEngine(player: lola, mode: .timeTrial)
        // Touch-down and release fit between two frames. The coach sees the
        // gesture but the next frame still receives a neutral steering input.
        var taps = DrivingLesson()
        precondition(!taps.observeControl(RaceInput(steering: -1), player: trial.player!))
        precondition(taps.observeControl(RaceInput(steering: 1), player: trial.player!))
        taps.observe(RaceInput(), player: trial.player!)
        precondition(taps.step == .right)
        precondition(!taps.observeControl(RaceInput(steering: 1), player: trial.player!))
        precondition(taps.observeControl(RaceInput(steering: -1), player: trial.player!))
        taps.observe(RaceInput(steering: -1), player: trial.player!)
        precondition(taps.step == .brake)
        precondition(taps.observeControl(RaceInput(brake: true), player: trial.player!))
        precondition(!taps.observeControl(RaceInput(boost: true), player: trial.player!))
        taps.observe(RaceInput(boost: true), player: trial.player!)
        precondition(taps.step == .boost) // Only an actual turbo can advance it.

        // Drive straight off the table while a steering prompt is visible.
        // A tap and a held direction both count. Braking must wait for landing.
        let edge = RaceEngine(player: lola, mode: .timeTrial)
        for _ in 0..<60 {
            edge.update(dt: 0.25, input: RaceInput())
            if edge.player!.isFalling { break }
        }
        let falling = edge.player!
        precondition(falling.isFalling)
        var recovery = DrivingLesson()
        precondition(recovery.observeControl(RaceInput(steering: 1), player: falling))
        recovery.observe(RaceInput(steering: -1), player: falling)
        precondition(!recovery.observeControl(RaceInput(brake: true), player: falling))
        recovery.observe(RaceInput(brake: true), player: falling)
        precondition(recovery.step == .brake)
        precondition(recovery.observeControl(RaceInput(brake: true), player: trial.player!))

        var lesson = DrivingLesson()
        lesson.observe(RaceInput(steering: 1), player: trial.player!)
        lesson.observe(RaceInput(steering: -1), player: trial.player!)
        lesson.observe(RaceInput(brake: true), player: trial.player!)
        precondition(lesson.step == .boost)
        for _ in 0..<13 { trial.update(dt: 0.25, input: RaceInput(boost: true)) }
        lesson.observe(RaceInput(boost: true), player: trial.player!)
        precondition(lesson.step == .gate)
        finish(trial)
        lesson.observe(RaceInput(), player: trial.player!)
        lesson.observe(RaceInput(), player: trial.player!)
        precondition(lesson.complete)
        let file = try! JSONEncoder().encode(trial.lastTrialGhost!)
        let challenge = GhostChallenge(file)!
        precondition(challenge.driver.id == lola.id && challenge.track.id == trial.track.id)
        precondition(challenge.ghost.finishTime == trial.player!.finishTime)
        precondition(GhostChallenge(before) == nil)
        precondition(GhostChallenge(Data(repeating: 1, count: 2 * 1024 * 1024 + 1)) == nil)
        var invalid = try! JSONSerialization.jsonObject(with: file) as! [String: Any]
        invalid["key"] = "turbo-miette.ghost.v0.unknown.driver.picnic"
        precondition(GhostChallenge(try! JSONSerialization.data(withJSONObject: invalid)) == nil)
        print("Career · guest isolation, legacy cups, GP, duplicate podiums, both seats, three resumes, recovery, season, achievements, kits, import rollback, lesson and ghost checks passed.")
    }

    private static func finish(_ engine: RaceEngine) {
        for _ in 0..<1200 {
            engine.updateDemo(dt: 0.25)
            if engine.phase == .roundOver || engine.phase == .finished { return }
        }
        preconditionFailure("Autopilot did not reach the podium")
    }
}
