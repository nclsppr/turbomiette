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
    private static let rules = TimeTrialAttempt.rulesVersion
    private let defaults: UserDefaults
    private let base: URL
    private let network: URLSession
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
    private struct Receipt: Decodable { let alias: String }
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
        let run = Run(track: track, difficulty: difficulty.rawValue, driver: driver, rules: Self.rules)
        let result: Ticket? = try? await request("runs", body: JSONEncoder().encode(run))
        return result?.ticket
    }

    func board(track: String, difficulty: RaceDifficulty) async -> (OnlineBoard?, cached: Bool) {
        let key = prefix + "board." + track + "." + difficulty.rawValue
        do {
            let query = ["track":track, "difficulty":difficulty.rawValue, "rules":String(Self.rules)]
            let board: OnlineBoard = try await request("leaderboard", query: query.map { URLQueryItem(name: $0.key, value: $0.value) })
            guard board.track == track, board.difficulty == difficulty.rawValue, board.rules == Self.rules else { throw ServiceError(status: 0) }
            defaults.set(try JSONEncoder().encode(board), forKey: key)
            return (board, false)
        } catch {
            return (defaults.data(forKey: key).flatMap { try? JSONDecoder().decode(OnlineBoard.self, from: $0) }, true)
        }
    }

    func publish(ticket: String, splitsMs: [Int]) async {
        let identityKey = prefix + "installation"
        let identity = defaults.string(forKey: identityKey) ?? UUID().uuidString.lowercased()
        defaults.set(identity, forKey: identityKey)
        let submission = Submission(ticket: ticket, identity: identity, splitsMs: splitsMs, rules: Self.rules)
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
            messages[ticket] = "Publié sous le nom " + receipt.alias + "."
        } catch let error as ServiceError where [400,403,409,410,422].contains(error.status) {
            defaults.removeObject(forKey: key)
            messages[ticket] = "Cette tentative reste dans tes résultats locaux."
        } catch {
            messages[ticket] = "Publication en attente de connexion."
        }
    }
}
