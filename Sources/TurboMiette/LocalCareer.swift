import Foundation
import Observation
import TurboMietteCore

enum LocalPlayer: String, CaseIterable, Codable {
    case one = "J1", two = "J2", guest = "Invité"
}

struct DriverHistory: Codable {
    var cups = 0
    var gold = 0
    var silver = 0
    var bronze = 0
    var objectives: Set<String> = []

    var badge: String {
        switch objectives.count {
        case 18...: "Légende des Miettes"
        case 9...: "Roi de la glisse"
        case 3...: "As de la tartine"
        default: "Pilote du dimanche"
        }
    }

    var emblem: String {
        switch objectives.count {
        case 18...: "crown.fill"
        case 9...: "flame.fill"
        case 3...: "star.fill"
        default: "steeringwheel"
        }
    }

    var nextBadge: String {
        switch objectives.count {
        case 18...: "Les trois titres sont débloqués !"
        case 9...: "18 objectifs · Légende des Miettes"
        case 3...: "9 objectifs · Roi de la glisse"
        default: "3 objectifs · As de la tartine"
        }
    }
}

struct SavedCup: Codable, Identifiable {
    let id: UUID
    let players: [LocalPlayer]
    let state: CupResume

    var title: String {
        guard let mode = RaceMode(rawValue: state.mode) else { return "Épreuve" }
        return mode.isCircuitCup ? mode.cupTitle : "Championnat"
    }
    var nextTrack: String {
        BreakfastTrack.allCircuits.first(where: { $0.id == state.nextTrackID })?.name ?? ""
    }

    var subtitle: String {
        let names = players.map(\.rawValue).joined(separator: " + ")
        return "\(names) · Manche \(state.roundNumber + 1) · " + nextTrack
    }

    var valid: Bool {
        players.count == state.humanCount && !players.contains(.guest)
            && Set(players).count == players.count && RaceEngine(resuming: state) != nil
    }
}

/// One snapshot contains both awards and the *next* starting grid. UserDefaults
/// is also available on tvOS, where Application Support files aren't durable.
@MainActor @Observable
final class LocalCareer {
    static let shared = LocalCareer()
    private static let key = "turbo-miette.career.v1"
    private struct Book: Codable {
        var familyCups: Int
        var history: [String: DriverHistory] = [:]
        var saves: [SavedCup] = []

        var valid: Bool {
            let knownGoals = Set(GrandPrixChapter.all.flatMap { $0.objectives.map(\.id) })
            let counters = [familyCups] + history.values.flatMap { [$0.gold, $0.silver, $0.bronze, $0.cups] }
            return counters.allSatisfy { (0...Int.max / 2).contains($0) }
                && history.values.allSatisfy { $0.objectives.isSubset(of: knownGoals) }
                && saves.count <= 6 && saves.allSatisfy(\.valid)
        }
    }
    private var book: Book
    private let defaults: UserDefaults
    private(set) var warning: String?
    var familyCups: Int { book.familyCups }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        for key in [Self.key, Self.key + ".backup"] {
            if let data = defaults.data(forKey: key),
               let saved = try? JSONDecoder().decode(Book.self, from: data), saved.valid {
                book = saved
                if key != Self.key {
                    defaults.set(data, forKey: Self.key)
                    warning = "La dernière sauvegarde lisible a été restaurée."
                }
                return
            }
        }
        // Earlier builds counted household trophies without knowing the owner.
        let legacy = defaults.integer(forKey: "championshipWins")
        book = Book(familyCups: (0...Int.max / 2).contains(legacy) ? legacy : 0)
        if defaults.object(forKey: Self.key) != nil {
            warning = "La sauvegarde locale est illisible. Tu peux toujours courir."
        }
    }

    func history(_ player: LocalPlayer) -> DriverHistory {
        book.history[player.rawValue] ?? DriverHistory()
    }

    func resumes(for player: LocalPlayer) -> [SavedCup] {
        book.saves.filter { $0.players.first == player }
    }

    fileprivate func apply(_ engine: RaceEngine, id: UUID, players: [LocalPlayer]) {
        guard let primary = players.first else { return }
        var updated = book
        let persistentCup = engine.mode.awardsCup && !players.contains(.guest)
        if persistentCup {
            // Another window may already have resumed and completed this grid.
            if engine.roundNumber > 1 {
                guard updated.saves.contains(where: {
                    $0.id == id && $0.state.roundNumber == engine.roundNumber - 1
                }) else { return }
            }
            updated.saves.removeAll { $0.players.first == primary && $0.state.mode == engine.mode.rawValue }
            if let state = engine.cupResume {
                updated.saves.append(SavedCup(id: id, players: players, state: state))
            }
        }

        guard players.contains(where: { $0 != .guest }) else { return }
        for racer in engine.racers {
            guard let index = racer.playerIndex, players.indices.contains(index), players[index] != .guest else { continue }
            let key = players[index].rawValue
            var stats = updated.history[key] ?? DriverHistory()
            if engine.phase == .finished, engine.mode.awardsCup, racer.id == engine.winnerID {
                stats.cups += 1
                updated.familyCups += 1
            }
            if engine.mode != .timeTrial {
                switch engine.results.first(where: { $0.id == racer.id })?.rank {
                case 1: stats.gold += 1
                case 2: stats.silver += 1
                case 3: stats.bronze += 1
                default: break
                }
            }
            if index == 0, engine.phase == .finished, let status = engine.grandPrixStatus {
                stats.objectives.formUnion(status.earned)
            }
            updated.history[key] = stats
        }
        guard let data = try? JSONEncoder().encode(updated) else {
            warning = "Sauvegarde impossible sur cet appareil."
            return
        }
        defaults.set(data, forKey: Self.key)
        book = updated
        if defaults.data(forKey: Self.key) == data {
            defaults.set(data, forKey: Self.key + ".backup")
            warning = nil
        } else {
            warning = "Progression conservée pour cette session seulement."
        }
    }
}

@MainActor
final class CareerRun {
    let players: [LocalPlayer]
    let advance: (() -> Void)?
    private let id: UUID
    private var lastRound: Int
    private let store: LocalCareer

    init(players: [LocalPlayer] = [.one, .two], resume: SavedCup? = nil,
         store: LocalCareer? = nil, advance: (() -> Void)? = nil) {
        self.players = resume?.players ?? players
        self.id = resume?.id ?? UUID()
        self.lastRound = resume?.state.roundNumber ?? 0
        self.advance = advance
        self.store = store ?? .shared
    }

    func record(_ engine: RaceEngine) {
        guard engine.phase == .roundOver || engine.phase == .finished,
              engine.roundNumber > lastRound else { return }
        lastRound = engine.roundNumber
        let participants = players.prefix(engine.racers.filter(\.isHuman).count)
        store.apply(engine, id: id, players: Array(participants))
    }
}
