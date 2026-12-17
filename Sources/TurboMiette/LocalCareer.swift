import Foundation
import Observation
import TurboMietteCore

enum LocalPlayer: String, CaseIterable, Codable {
    case one = "J1", two = "J2", guest = "Invité"
}

enum BodyKit: String, CaseIterable, Codable {
    case standard, raid, sprint

    var name: String {
        switch self {
        case .standard: "Original"
        case .raid: "Raid"
        case .sprint: "Sprint"
        }
    }

    var requirement: String {
        switch self {
        case .standard: "Carrosserie d’origine"
        case .raid: "Termine une spéciale ou gagne 3 étoiles."
        case .sprint: "Termine une saison ou gagne 9 étoiles."
        }
    }
}

enum Achievement: String, CaseIterable {
    case podium = "Premier podium"
    case three = "Trois étoiles"
    case nine = "Neuf étoiles"
    case eighteen = "Dix-huit étoiles"
    case cup = "Première coupe gagnée"
    case stage = "Première spéciale terminée"
    case season = "Saison terminée"
    case champion = "Saison gagnée"
}

struct DriverHistory: Codable {
    var cups = 0
    var gold = 0
    var silver = 0
    var bronze = 0
    var objectives: Set<String> = []

    // Older v1 books predate stickers and seasons.
    var rivals: Set<String>?
    var stageIDs: Set<String>?
    var seasonIDs: Set<String>?
    var championIDs: Set<String>?
    var selectedKit: BodyKit?
    var paints: [String: ToyPaint]?

    func paint(for driver: Driver) -> ToyPaint { paints?[driver.id] ?? .stock }

    var achievements: Set<Achievement> {
        var result = Set<Achievement>()
        if gold > 0 || silver > 0 || bronze > 0 { result.insert(.podium) }
        if objectives.count >= 3 { result.insert(.three) }
        if objectives.count >= 9 { result.insert(.nine) }
        if objectives.count == 18 { result.insert(.eighteen) }
        if cups > 0 { result.insert(.cup) }
        if stageIDs?.isEmpty == false { result.insert(.stage) }
        if seasonIDs?.isEmpty == false { result.insert(.season) }
        if championIDs?.isEmpty == false { result.insert(.champion) }
        return result
    }

    func unlocked(_ kit: BodyKit) -> Bool {
        switch kit {
        case .standard: true
        case .raid: achievements.contains(.stage) || objectives.count >= 3
        case .sprint: achievements.contains(.season) || objectives.count >= 9
        }
    }

    var equipped: BodyKit {
        guard let selectedKit, unlocked(selectedKit) else { return .standard }
        return selectedKit
    }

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
            let rivals = Set(GrandPrixChapter.all.map(\.rivalID))
            let counters = [familyCups] + history.values.flatMap { [$0.gold, $0.silver, $0.bronze, $0.cups] }
            // Keep historical layouts valid when a new season becomes current.
            let stages = Set(SeasonChampionship.current.stages.map(\.id))
                .union(["seau-express", "grand-detour", "etoile-polaire"])
            let seasons: Set<String> = ["flocons-01", SeasonChampionship.current.id]
            guard Set(history.keys).isSubset(of: [LocalPlayer.one.rawValue, LocalPlayer.two.rawValue]),
                  Set(saves.map(\.id)).count == saves.count,
                  Set(saves.map({ ($0.players.first?.rawValue ?? "") + $0.state.mode })).count == saves.count else { return false }
            for stats in history.values {
                guard (stats.rivals ?? []).isSubset(of: rivals),
                      (stats.stageIDs ?? []).isSubset(of: stages),
                      (stats.seasonIDs ?? []).isSubset(of: seasons),
                      (stats.championIDs ?? []).isSubset(of: stats.seasonIDs ?? []),
                      (stats.championIDs?.count ?? 0) <= stats.cups,
                      stats.paints?.keys.allSatisfy({ id in Driver.roster.contains { $0.id == id } }) != false,
                      stats.unlocked(stats.selectedKit ?? .standard) else { return false }
            }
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
        hasPrevious = defaults.data(forKey: Self.key + ".priorImport") != nil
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

    func repaint(_ driver: Driver, with paint: ToyPaint, for player: LocalPlayer) {
        guard player != .guest, history(player).paint(for: driver) != paint else { return }
        var updated = book
        var paints = history(player).paints ?? [:]
        paints[driver.id] = paint == .stock ? nil : paint
        updated.history[player.rawValue, default: DriverHistory()].paints = paints.isEmpty ? nil : paints
        persist(updated)
    }

    func equip(_ kit: BodyKit, for player: LocalPlayer) {
        guard player != .guest, history(player).unlocked(kit) else { return }
        var updated = book
        updated.history[player.rawValue, default: DriverHistory()].selectedKit = kit
        persist(updated)
    }

    private struct Archive: Codable {
        let version: Int
        let book: Book
    }

    func archive() throws -> Data {
        try JSONEncoder().encode(Archive(version: 1, book: book))
    }

    private func decodeArchive(_ data: Data) -> Book? {
        guard data.count <= 256 * 1024,
              let archive = try? JSONDecoder().decode(Archive.self, from: data),
              archive.version == 1, archive.book.valid else { return nil }
        return archive.book
    }

    func preview(_ data: Data) -> Int? { decodeArchive(data)?.familyCups }
    private(set) var hasPrevious = false
    func restore(_ data: Data) -> Bool {
        guard let replacement = decodeArchive(data), let current = try? archive() else { return false }
        let key = Self.key + ".priorImport"
        defaults.set(current, forKey: key)
        guard defaults.data(forKey: key) == current else { return false }
        hasPrevious = true
        persist(replacement, requireStorage: true)
        return warning == nil
    }

    func undoRestore() -> Bool {
        let key = Self.key + ".priorImport"
        guard let data = defaults.data(forKey: key), let current = decodeArchive(data) else { return false }
        persist(current, requireStorage: true)
        guard warning == nil else { return false }
        defaults.removeObject(forKey: key)
        hasPrevious = false
        return true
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
            let seasonal = engine.seasonStatus?.standalone == false
            if let status = engine.seasonStatus, racer.isFinished {
                stats.stageIDs = (stats.stageIDs ?? []).union([status.stageID])
                if seasonal && engine.phase == .finished {
                    stats.seasonIDs = (stats.seasonIDs ?? []).union([status.seasonID])
                    if racer.id == engine.winnerID {
                        stats.championIDs = (stats.championIDs ?? []).union([status.seasonID])
                    }
                }
            }
            if engine.phase == .finished, engine.mode.awardsCup || seasonal, racer.id == engine.winnerID {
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
                if let rival = engine.rivalFinish, rival.won,
                   GrandPrixChapter.all.contains(where: { $0.trackID == status.trackID && $0.rivalID == rival.driverID }) {
                    stats.rivals = (stats.rivals ?? []).union([rival.driverID])
                }
            }
            updated.history[key] = stats
        }
        persist(updated)
    }

    private func persist(_ updated: Book, requireStorage: Bool = false) {
        guard let data = try? JSONEncoder().encode(updated) else {
            warning = "Sauvegarde impossible sur cet appareil."
            return
        }
        defaults.set(data, forKey: Self.key)
        if defaults.data(forKey: Self.key) == data {
            book = updated
            defaults.set(data, forKey: Self.key + ".backup")
            warning = nil
        } else if requireStorage {
            warning = "Sauvegarde impossible sur cet appareil."
        } else {
            book = updated
            warning = "Progression conservée pour cette session seulement."
        }
    }
}

@MainActor
final class CareerRun {
    let players: [LocalPlayer]
    let advance: (() -> Void)?
    private(set) var rewards: [(LocalPlayer, String)] = []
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
        guard engine.mode != .sprint, engine.phase == .roundOver || engine.phase == .finished,
              engine.roundNumber > lastRound else { return }
        lastRound = engine.roundNumber
        let participants = players.prefix(engine.racers.filter(\.isHuman).count)
        let prior = participants.map { store.history($0) }
        store.apply(engine, id: id, players: Array(participants))
        rewards.removeAll()
        for (player, before) in zip(participants, prior) where player != .guest {
            let after = store.history(player)
            if after.rivals != before.rivals {
                rewards.append((player, "Nouvel autocollant"))
            }
            for kit in BodyKit.allCases where !before.unlocked(kit) && after.unlocked(kit) {
                rewards.append((player, kit.name))
            }
            for item in Achievement.allCases where !before.achievements.contains(item) && after.achievements.contains(item) {
                rewards.append((player, item.rawValue))
            }
        }
    }
}

/// The challenge chooses its own compatible circuit, driver and rules. It never
/// becomes a personal record, a ranked run or a source of medals.
struct GhostChallenge {
    let driver: Driver
    let track: BreakfastTrack
    let difficulty: RaceDifficulty
    let ghost: RaceGhost

    init?(_ data: Data) {
        guard data.count <= 2 * 1024 * 1024,
              let ghost = try? JSONDecoder().decode(RaceGhost.self, from: data) else { return nil }
        for track in BreakfastTrack.allCircuits {
            for driver in Driver.roster {
                for difficulty in RaceDifficulty.allCases {
                    let key = RaceGhost.storageKey(trackID: track.id, driverID: driver.id, difficulty: difficulty)
                    guard ghost.key == key else { continue }
                    guard ghost.valid(for: key, splitCount: track.lapsToFinish * (track.checkpoints.count + 1)) else { return nil }
                    self.ghost = ghost
                    self.driver = driver
                    self.track = track
                    self.difficulty = difficulty
                    return
                }
            }
        }
        return nil
    }
}

struct DrivingLesson {
    enum Step: Int, CaseIterable {
        case left, right, brake, boost, gate, lap, complete
    }
    private(set) var step = Step.left
    var complete: Bool { step == .complete }

    // The first three prompts ask for a gesture. A release can arrive before
    // the next render tick, so the touch handler can also report that gesture.
    // Steering prompts remain visible during a fall, as on the Web.
    mutating func observeControl(_ input: RaceInput, player: RacerState) -> Bool {
        switch step {
        case .left where input.steering > 0.15: step = .right
        case .right where input.steering < -0.15: step = .brake
        case .brake where input.brake && !player.isFalling: step = .boost
        default: return false
        }
        return true
    }

    mutating func observe(_ input: RaceInput, player: RacerState) {
        if observeControl(input, player: player) || player.isFalling { return }
        switch step {
        case .boost where player.isBoosting: step = .gate
        case .gate where player.passedCheckpoints > 0 || player.completedLaps > 0: step = .lap
        case .lap where player.completedLaps > 0: step = .complete
        default: break
        }
    }
}
