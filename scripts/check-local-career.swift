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
        let guestRace = RaceEngine(player: lola, mode: .freeLaps, grandPrix: true)
        finish(guestRace)
        let earned = Set(guestRace.grandPrixStatus!.earned)
        precondition(!earned.isEmpty)
        CareerRun(players: [.guest], store: career).record(guestRace)
        precondition(defaults.data(forKey: "turbo-miette.career.v1") == nil)
        let gp = CareerRun(players: [.two], store: career)
        gp.record(guestRace)
        gp.record(guestRace)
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
        }
        let total = career.familyCups
        defaults.set(Data([0]), forKey: "turbo-miette.career.v1")
        let recovered = LocalCareer(defaults: defaults)
        precondition(recovered.warning != nil && recovered.history(.two).objectives == earned)
        precondition(recovered.familyCups == total && recovered.resumes(for: .two).isEmpty)
        print("Career · guest isolation, legacy cups, GP, duplicate podiums, both seats, three resumes and recovery passed.")
    }

    private static func finish(_ engine: RaceEngine) {
        for _ in 0..<1200 {
            engine.updateDemo(dt: 0.25)
            if engine.phase == .roundOver || engine.phase == .finished { return }
        }
        preconditionFailure("Autopilot did not reach the podium")
    }
}
