import Foundation
import TurboMietteCore

/// Exercises the shipping URLSession client through a real local Worker, then through a simulated disconnection.
final class Offline: URLProtocol, @unchecked Sendable {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() { client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet)) }
    override func stopLoading() {}
}

@main
struct CheckAppleScores {
    @MainActor static func main() async throws {
        let suite = "TurboMietteLeaderboardTest." + UUID().uuidString
        let store = UserDefaults(suiteName: suite)!
        defer { store.removePersistentDomain(forName: suite) }
        let base = URL(string: CommandLine.arguments[1])!.appending(path: "api")
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [Offline.self]
        let offline = OnlineRecords(base: base, defaults: store, network: URLSession(configuration: config), observeConnectivity: false)
        let online = OnlineRecords(base: base, defaults: store, observeConnectivity: false)
        let missing = await offline.begin(track: "breakfast", difficulty: .spicy, driver: "malia")
        precondition(missing == nil)
        guard let ticket = await online.begin(track: "breakfast", difficulty: .spicy, driver: "malia") else { fatalError("Missing real start ticket") }
        let splitTimes = (1...12).map { $0 * 1000 }
        await offline.publish(ticket: ticket, splitsMs: splitTimes)
        precondition(offline.messages[ticket]?.contains("attente") == true)
        try await Task.sleep(for: .seconds(12))
        let relaunched = OnlineRecords(base: base, defaults: store, observeConnectivity: false)
        await relaunched.retryPending()
        precondition(relaunched.messages[ticket]?.contains("Publié") == true)
        let (live, cached) = await relaunched.board(track: "breakfast", difficulty: .spicy)
        precondition(!cached && live?.entries.first?.timeMs == 12000 && live?.entries.first?.driver == "malia")
        let (last, stale) = await offline.board(track: "breakfast", difficulty: .spicy)
        precondition(stale && live?.updatedAt == last?.updatedAt && last?.entries.first?.alias == live?.entries.first?.alias)
        print("Apple URLSession · real ticket, offline run, durable relaunch, D1, cached board passed.")
    }
}
