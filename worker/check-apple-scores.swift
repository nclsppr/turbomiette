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
        guard let ticket = await online.begin(track: "breakfast", difficulty: .spicy, driver: "malia"),
              let equal = await online.begin(track: "breakfast", difficulty: .spicy, driver: "papi"),
              let slower = await online.begin(track: "breakfast", difficulty: .spicy, driver: "papi"),
              let outside = await online.begin(track: "sandbox-square", difficulty: .spicy, driver: "malia"),
              let garage = await online.begin(track: "garage-workshop", difficulty: .spicy, driver: "papi")
        else { fatalError("Missing real start ticket") }
        let splitTimes = (1...12).map { $0 * 1000 }
        await offline.publish(ticket: ticket, track: "breakfast", splitsMs: splitTimes)
        await offline.publish(ticket: garage, track: "garage-workshop", splitsMs: (1...12).map { $0 * 1500 })
        precondition(offline.messages[ticket]?.contains("attente") == true)
        precondition(offline.messages[garage]?.contains("attente") == true)
        try await Task.sleep(for: .seconds(18))
        let relaunched = OnlineRecords(base: base, defaults: store, observeConnectivity: false)
        await relaunched.retryPending()
        precondition(relaunched.messages[ticket]?.contains("Publié") == true)
        precondition(relaunched.messages[ticket]?.hasSuffix("Top 10 · place 1.") == true)
        precondition(relaunched.messages[garage]?.contains("Publié") == true)
        await relaunched.publish(ticket: outside, track: "sandbox-square", splitsMs: (1...12).map { $0 * 1500 })
        precondition(relaunched.messages[outside]?.hasSuffix("Hors Top 10.") == true)
        await relaunched.publish(ticket: ticket, track: "breakfast", splitsMs: splitTimes)
        precondition(relaunched.messages[ticket]?.contains("confirmé") == true)
        await relaunched.publish(ticket: equal, track: "breakfast", splitsMs: splitTimes)
        precondition(relaunched.messages[equal]?.contains("égalé") == true)
        await relaunched.publish(ticket: slower, track: "breakfast", splitsMs: splitTimes.map { $0 + 1000 })
        precondition(relaunched.messages[slower]?.hasPrefix("Chrono plus lent.") == true)
        precondition(relaunched.messages[slower]?.contains("0:12,000") == true)
        precondition(relaunched.messages[slower]?.hasSuffix("Top 10 · place 1.") == true)
        let (live, cached) = await relaunched.board(track: "breakfast", difficulty: .spicy)
        precondition(!cached && live?.entries.first?.timeMs == 12000 && live?.entries.first?.driver == "malia")
        let (garageBoard, fromCache) = await relaunched.board(track: "garage-workshop", difficulty: .spicy)
        precondition(!fromCache && garageBoard?.rules == 3 && garageBoard?.entries.first?.alias == live?.entries.first?.alias)
        let (garageCache, offlineCache) = await offline.board(track: "garage-workshop", difficulty: .spicy)
        precondition(offlineCache && garageCache?.rules == 3 && garageCache?.entries.first?.timeMs == 18000)
        let (last, stale) = await offline.board(track: "breakfast", difficulty: .spicy)
        precondition(stale && live?.updatedAt == last?.updatedAt && last?.entries.first?.alias == live?.entries.first?.alias)
        print("Apple URLSession · real ticket, offline run, durable relaunch, D1, cached board passed.")
    }
}
