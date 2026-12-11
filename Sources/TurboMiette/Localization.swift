import Foundation

/// Shared with the web game. Keep model values, saved names and identifiers in
/// their original language. Only user-facing presentation goes through L().
struct GameTranslations: Sendable {
    private struct Catalog: Decodable {
        let exact: [String: String]
        let phrases: [String: String]
    }

    private let exact: [String: String]
    private let phrases: NSRegularExpression

    init(data: Data) throws {
        let messages = try JSONDecoder().decode(Catalog.self, from: data)
        var table = messages.exact.merging(messages.phrases) { _, rhs in rhs }
        for (key, value) in table where table[key.uppercased()] == nil {
            table[key.uppercased()] = value.uppercased()
        }
        exact = table
        // Composite HUD and results strings contain lap counts, nicknames,
        // scores and times. Only the listed phrases may occur within a line.
        let keys = Set(messages.phrases.keys).union(messages.phrases.keys.map { $0.uppercased() })
        let choices = keys.sorted { $0.count > $1.count }
            .map(NSRegularExpression.escapedPattern(for:)).joined(separator: "|")
        phrases = try NSRegularExpression(pattern: #"(?<![\p{L}\p{N}_])(?:"# + choices + #")(?![\p{L}\p{N}_])"#)
    }

    func english(_ source: String) -> String {
        if let translated = exact[source] { return translated }
        guard source.unicodeScalars.contains(where: CharacterSet.letters.contains) else { return source }
        let matches = phrases.matches(in: source, range: NSRange(source.startIndex..., in: source))
        guard !matches.isEmpty else { return source }
        var result = ""
        var start = source.startIndex
        for match in matches {
            guard let range = Range(match.range, in: source) else { continue }
            result += source[start..<range.lowerBound]
            let key = String(source[range])
            result += exact[key] ?? key
            start = range.upperBound
        }
        result += source[start...]
        return result
    }
}

#if canImport(SwiftUI) && !CHECK_TRANSLATIONS
import SwiftUI

@MainActor @Observable
private final class GameLanguage {
    static let shared = GameLanguage()
    private static let key = "ui.language"
    private(set) var code = UserDefaults.standard.string(forKey: GameLanguage.key) == "en" ? "en" : "fr"
    private static let catalog: GameTranslations? = {
        guard let url = Bundle.main.url(forResource: "Translations", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? GameTranslations(data: data)
    }()

    func text(_ source: String) -> String {
        guard code == "en" else { return source }
        return Self.catalog?.english(source) ?? source
    }

    func toggle() {
        code = code == "en" ? "fr" : "en"
        UserDefaults.standard.set(code, forKey: Self.key)
    }
}

@MainActor
func L(_ source: String) -> String {
    GameLanguage.shared.text(source)
}

extension View {
    @MainActor func appLanguage() -> some View {
        environment(\.locale, Locale(identifier: GameLanguage.shared.code))
    }
}

struct LanguageSelection: View {
    var body: some View {
        let language = GameLanguage.shared
        Button(language.code == "en" ? "Language · Français" : "Langue · English") {
            language.toggle()
        }
        .accessibilityIdentifier("languageSelection")
    }
}
#endif
