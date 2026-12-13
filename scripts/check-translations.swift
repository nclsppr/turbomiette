import Foundation

/// Cross-check the Apple lookup path against the web fixtures without an SDK.
@main
struct CheckTranslations {
    private struct Fixtures: Decodable {
        struct Gap: Decodable {
            let delta: Double
            let friend: Bool
            let language, step, badge, summary, spoken: String
        }
        let pairs: [[String]]
        let gaps: [Gap]
    }

    static func main() throws {
        let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
        let translations = try GameTranslations(data: data)
        let fixtures = try JSONDecoder().decode(Fixtures.self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[2])))
        for pair in fixtures.pairs {
            let actual = translations.english(pair[0])
            precondition(actual == pair[1], "\(pair[0]) → \(actual) (expected \(pair[1]))")
        }
        for item in fixtures.gaps {
            let gap = TrialGap(item.delta, friend: item.friend, language: item.language) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(gap?.step.rawValue == item.step && gap?.badge == item.badge)
            precondition(gap?.summary == item.summary && gap?.spoken == item.spoken)
        }
        print("Apple and web agree on \(fixtures.pairs.count) translations and \(fixtures.gaps.count) time-trial gaps")
    }
}
