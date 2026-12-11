import Foundation

/// Cross-check the Apple lookup path against the web fixtures without an SDK.
@main
struct CheckTranslations {
    static func main() throws {
        let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
        let translations = try GameTranslations(data: data)
        let fixtures = try JSONDecoder().decode([[String]].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[2])))
        for pair in fixtures {
            let actual = translations.english(pair[0])
            precondition(actual == pair[1], "\(pair[0]) → \(actual) (expected \(pair[1]))")
        }
        print("Apple and web agree on \(fixtures.count) translations")
    }
}
