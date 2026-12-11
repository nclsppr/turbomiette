import Foundation
import Network
import SwiftUI
import TurboMietteCore

struct OnlineBoard: Codable {
    struct Entry: Codable { let alias, driver: String; let timeMs: Int }
    let track, difficulty: String
    let updatedAt: Int64
    let rules: Int
    let entries: [Entry]
}

@MainActor
final class OnlineRecords: ObservableObject {
    static let shared = OnlineRecords()
    private let defaults: UserDefaults
    private let base: URL
    private let network: URLSession
    // Installation and pending submissions survive changes to individual tracks.
    private let prefix = "turbo.online.v2."
    private let monitor = NWPathMonitor()
    private var sending = Set<String>()
    @Published private(set) var messages: [String: String] = [:]
    struct Run: Encodable {
        let track, difficulty, driver: String
        let mode = "timeTrial"
        let rules: Int
    }
    private struct Ticket: Decodable { let ticket: String }
    private struct Submission: Codable { let ticket, identity: String; let splitsMs: [Int]; let rules: Int }
    private struct Receipt: Decodable {
        let alias: String
        // Earlier V2 Workers only returned the alias.
        let outcome: String?
        let bestTimeMs: Int?
        let rank: Int?
        let inTop10: Bool?

        private var placement: String {
            if let rank, (1...10).contains(rank) { return " Top 10 · place \(rank)." }
            return inTop10 == false ? " Hors Top 10." : ""
        }

        var message: String {
            let fallback = "Chrono reçu pour " + alias + "."
            guard let ms = bestTimeMs, ms > 0 else { return fallback }
            let time = String(format: "%d:%02d,%03d", ms / 60000, (ms / 1000) % 60, ms % 1000)
            switch outcome {
            case "updated": return "Publié sous le nom \(alias) · \(time)." + placement
            case "equal": return "Record en ligne égalé. \(alias) conserve son chrono de \(time)." + placement
            case "slower": return "Chrono plus lent. \(alias) conserve son record en ligne de \(time)." + placement
            case "confirmed": return "Record en ligne confirmé pour \(alias) · \(time)." + placement
            default: return fallback
            }
        }
    }
    private struct ServiceError: Error { let status: Int }

    init(base: URL = URL(string: "https://turbomiette.com/api/")!, defaults: UserDefaults = .standard, network: URLSession = .shared, observeConnectivity: Bool = true) {
        self.base = base
        self.defaults = defaults
        self.network = network
        guard observeConnectivity else { return }
        monitor.pathUpdateHandler = { [weak self] path in
            if path.status == .satisfied { Task { @MainActor in await self?.retryPending() } }
        }
        monitor.start(queue: DispatchQueue(label: "turbomiette.records.network"))
    }

    private func request<T: Decodable>(_ path: String, query: [URLQueryItem] = [], body: Data? = nil) async throws -> T {
        var components = URLComponents(url: base.appending(path: path), resolvingAgainstBaseURL: false)!
        components.queryItems = query.isEmpty ? nil : query
        var request = URLRequest(url: components.url!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 4.5)
        request.httpShouldHandleCookies = false
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }
        let (data, response) = try await network.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw ServiceError(status: (response as? HTTPURLResponse)?.statusCode ?? 0)
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    func begin(track: String, difficulty: RaceDifficulty, driver: String) async -> String? {
        let run = Run(track: track, difficulty: difficulty.rawValue, driver: driver, rules: TimeTrialAttempt.rulesVersion(for: track))
        let result: Ticket? = try? await request("runs", body: JSONEncoder().encode(run))
        return result?.ticket
    }

    func board(track: String, difficulty: RaceDifficulty) async -> (OnlineBoard?, cached: Bool) {
        let rules = TimeTrialAttempt.rulesVersion(for: track)
        let key = prefix + "board." + track + "." + difficulty.rawValue + (rules == 2 ? "" : ".v\(rules)")
        func matches(_ board: OnlineBoard) -> Bool {
            board.track == track && board.difficulty == difficulty.rawValue && board.rules == rules
        }
        do {
            let query = ["track":track, "difficulty":difficulty.rawValue, "rules":String(rules)]
            let board: OnlineBoard = try await request("leaderboard", query: query.map { URLQueryItem(name: $0.key, value: $0.value) })
            guard matches(board) else { throw ServiceError(status: 0) }
            defaults.set(try JSONEncoder().encode(board), forKey: key)
            return (board, false)
        } catch {
            guard let data = defaults.data(forKey: key),
                  let board = try? JSONDecoder().decode(OnlineBoard.self, from: data),
                  matches(board) else { return (nil, true) }
            return (board, true)
        }
    }

    func publish(ticket: String, track: String, splitsMs: [Int]) async {
        let identityKey = prefix + "installation"
        let identity = defaults.string(forKey: identityKey) ?? UUID().uuidString.lowercased()
        defaults.set(identity, forKey: identityKey)
        let submission = Submission(ticket: ticket, identity: identity, splitsMs: splitsMs, rules: TimeTrialAttempt.rulesVersion(for: track))
        guard let body = try? JSONEncoder().encode(submission) else { return }
        let key = prefix + "pending." + ticket
        defaults.set(body, forKey: key)
        messages[ticket] = "Publication en cours…"
        await send(key)
    }

    func retryPending() async {
        for key in defaults.dictionaryRepresentation().keys where key.hasPrefix(prefix + "pending.") {
            await send(key)
        }
    }

    private func send(_ key: String) async {
        guard let body = defaults.data(forKey: key), sending.insert(key).inserted else { return }
        defer { sending.remove(key) }
        let ticket = String(key.dropFirst((prefix + "pending.").count))
        do {
            let receipt: Receipt = try await request("results", body: body)
            defaults.removeObject(forKey: key)
            messages[ticket] = receipt.message
        } catch let error as ServiceError where [400,403,409,410,422].contains(error.status) {
            defaults.removeObject(forKey: key)
            messages[ticket] = "Cette tentative reste dans tes résultats locaux."
        } catch {
            messages[ticket] = "Publication en attente de connexion."
        }
    }
}
