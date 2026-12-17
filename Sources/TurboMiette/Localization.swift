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

/// Keep confirmed duel choices distinct from the portrait being previewed.
struct GarageSeats {
    let numbers: [Int]

    init(driver: Int, first: Int, second: Int?) {
        guard let second else {
            numbers = []
            return
        }
        numbers = [1, 2].filter { driver == ($0 == 1 ? first : second) }
    }

    func announcing(_ details: String, translate: (String) -> String) -> String {
        let players = numbers.map { translate("Joueur \($0)") }
        return (players + [details]).joined(separator: " · ")
    }
}

/// Match the three grid lamps to the clock already used by the race.
/// Passing neither clock keeps the signal off, including at the podium.
struct RaceStartSignal {
    let lights: Int
    let spoken: String

    init?(countdown: Double?, racingTime: Double?, translate: (String) -> String) {
        if let countdown {
            let count = max(1, min(3, Int(ceil(countdown))))
            lights = count
            spoken = count == 3 ? translate("Départ dans 3") : String(count)
        } else if let racingTime, racingTime < 0.9 {
            lights = 0
            spoken = translate("Partez !")
        } else {
            return nil
        }
    }
}

/// Name the driver first so a reader can identify either seat during a duel.
/// Only a classified race has a position. A stopwatch is not a one-car podium.
struct RacePlace {
    let rank: Int?
    let badge: String
    let spoken: String

    init(name: String, playerIndex: Int?, rank: Int?, count: Int, trial: Bool, eliminated: Bool,
         translate: (String) -> String) {
        self.rank = trial || eliminated ? nil : rank
        let who = name + (playerIndex.map { ", " + translate("Joueur \($0 + 1)") } ?? "")
        if let number = self.rank {
            badge = translate(number == 1 ? "1ᵉʳ" : "\(number)ᵉ")
            spoken = who + ", " + translate("position \(number) sur \(count)")
        } else {
            badge = trial ? translate("Chrono") : "—"
            spoken = who + ", " + translate(trial ? "Chrono" : "non classé")
        }
    }
}

private func secondsText(_ ticks: Int, language: String, translate: (String) -> String)
    -> (number: String, spoken: String) {
    let number = String(ticks / 100) + (language == "en" ? "." : ",") + String(format: "%02d", ticks % 100)
    let singular = language == "en" ? ticks == 100 : ticks < 200
    return (number, number + " " + translate(singular ? "seconde" : "secondes"))
}

/// Keep hundredths consistent with RaceTimeText and spell out the units
/// so a screen reader never interprets a duration as a time of day.
private func raceDuration(_ seconds: Double?, language: String, translate: (String) -> String) -> String? {
    guard let seconds, seconds >= 0, let ticks = Int(exactly: (seconds * 100).rounded(.down)) else { return nil }
    let minutes = ticks / 6000
    let part = ticks % 6000
    let prefix = minutes == 0 ? "" : String(minutes) + (minutes == 1 ? " minute" : " minutes")
    let tail = minutes > 0 && part == 0 ? "" : secondsText(part, language: language, translate: translate).spoken
    return [prefix, tail].filter { !$0.isEmpty }.joined(separator: " ")
}

struct RaceFinish {
    let title: String
    let time: Double?
    let spoken: String

    init(isDNF: Bool, time: Double?, language: String, translate: (String) -> String) {
        title = translate(isDNF ? "Abandon" : "Arrivé")
        guard !isDNF, let duration = raceDuration(time, language: language, translate: translate) else {
            self.time = nil
            spoken = isDNF ? translate("Course non terminée") : title
            return
        }
        self.time = time
        spoken = translate("arrivé en") + " " + duration
    }
}

/// Once a human finishes, identify the other player before counting AI
/// opponents. Neither recovering nor falling takes a driver out of the race.
struct FinishWatch {
    let badge: String
    let spoken: String
    let keepClock: Bool

    init?<Racer>(racers: [Racer], racing: Bool, finishing: Bool, gap: DuelGap? = nil,
                 status: (Racer) -> (player: Int?, finished: Bool, eliminated: Bool),
                 translate: (String) -> String) {
        guard racing || finishing else { return nil }
        var crossed = false, remaining = 0
        var playerIndex: Int?
        for racer in racers {
            let car = status(racer)
            if car.eliminated { continue }
            if car.finished {
                if car.player != nil { crossed = true }
            } else {
                remaining += 1
                if let player = car.player { playerIndex = player }
            }
        }
        guard crossed else { return nil }
        keepClock = !finishing && playerIndex != nil
        if finishing {
            badge = gap.map { $0.order + " · " + $0.amount } ?? translate("Course terminée")
            spoken = gap?.spoken ?? badge
        } else if remaining <= 0 {
            return nil
        } else if let playerIndex {
            badge = translate("J\(playerIndex + 1)") + " " + translate("en piste")
            spoken = translate("Joueur \(playerIndex + 1)") + " " + translate("encore en piste")
        } else {
            badge = "\(remaining) " + translate(remaining == 1 ? "pilote en piste" : "pilotes en piste")
            spoken = "\(remaining) " + translate(remaining == 1 ? "pilote encore en piste" : "pilotes encore en piste")
        }
    }
}

/// The shared clock stops being useful when only the AI is still racing.
struct PauseClock {
    let seconds: Double
    let spoken: String

    init?(seconds: Double, racing: Bool, humanOnTrack: Bool, language: String, translate: (String) -> String) {
        guard racing, humanOnTrack, let duration = raceDuration(seconds, language: language, translate: translate) else { return nil }
        self.seconds = seconds
        spoken = translate("Temps écoulé") + ", " + duration
    }
}

/// The duel compares the two local seats, not the top two places. Use
/// official rank for order and subtract the hundredths shown on the podium.
struct DuelGap {
    let order: String
    let amount: String
    let spoken: String

    init?(rank1: Int?, time1: Double?, rank2: Int?, time2: Double?, language: String,
          translate: (String) -> String) {
        guard let rank1, let rank2, rank1 > 0, rank2 > 0, rank1 != rank2,
              let time1, let time2, time1 >= 0, time2 >= 0,
              let first = Int(exactly: (time1 * 100).rounded(.down)),
              let second = Int(exactly: (time2 * 100).rounded(.down)) else { return nil }
        let (a, b) = rank1 < rank2 ? (1, 2) : (2, 1)
        let ahead = translate("devant")
        order = [translate("J\(a)"), ahead, translate("J\(b)")].joined(separator: " ")
        let spokenOrder = [translate("Joueur \(a)"), ahead, translate("Joueur \(b)")].joined(separator: " ")
        let ticks = abs(first - second)
        let seconds = secondsText(ticks, language: language, translate: translate)
        amount = ticks == 0 ? translate("Même centième") : seconds.number + " s"
        let gap = ticks == 0 ? amount : translate("Écart de") + " " + seconds.spoken
        spoken = "Duel. " + spokenOrder + ". " + gap + "."
    }
}

/// A two-lap special reaches the flag one lap earlier than an ordinary race.
/// Once the result is in, the driver's finish or DNF replaces the lap reading.
struct RaceLap {
    let badge: String
    let spoken: String
    let isFinal: Bool

    init(number: Int, total: Int, free: Bool, done: Bool, translate: (String) -> String) {
        let current = min(number, total)
        isFinal = !done && current == total
        badge = translate(free ? "Tour libre" : "Tour") + " \(current)/\(total)"
        let name = translate(free ? "tour libre" : "tour")
        spoken = done ? "" : name + " \(current) " + translate("sur") + " \(total)"
            + (isFinal ? ", " + translate("dernier tour") : "")
    }
}

/// Only the centre surface affects handling. Match RaceEngine.moveRacer's
/// landing threshold even if a rear wheel is still spraying ice or snow.
struct GripWarning {
    let badge: String
    let detail: String

    init?(surface: String, jumpHeight: Double, translate: (String) -> String) {
        guard jumpHeight < 0.15 else { return nil }
        switch surface {
        case "ice": detail = translate("Glace, ça glisse")
        case "oil": detail = translate("Huile, ça glisse")
        case "coffee": detail = translate("Café, ça glisse")
        case "jam": detail = translate("La confiture te ralentit")
        default: return nil
        }
        badge = translate(surface == "jam" ? "Ça colle" : "Ça glisse")
    }
}

/// The direction to steer when resuming, clockwise from the driver's seat.
/// A missing angle means the car can't steer (fall, finish or retirement).
struct PauseGuide {
    let playerIndex: Int?
    let player: String
    let goal: String
    let sector: Int?
    let direction: String
    let warning: String

    let progress: String
    let gates: (passed: Int, total: Int)?
    let finish: RaceFinish?
    private let standing: String

    var spoken: String { [standing, warning, finish?.spoken ?? goal, direction].filter { !$0.isEmpty }.joined(separator: ", ") }

    private static let turns = ["Tout droit", "Un peu à droite", "À droite", "À droite toute",
                                "Demi-tour", "À gauche toute", "À gauche", "Un peu à gauche"]

    init(playerIndex: Int?, title: String, angle: Double?, warning: GripWarning?,
         place: RacePlace, lap: RaceLap, passed: Int, gateCount: Int,
         finish: RaceFinish?, translate: (String) -> String) {
        // Use the frozen race state. A finished driver can be waiting for J2
        // and no longer has a lap to drive. Time trials have no race rank.
        progress = [place.rank == nil ? "" : place.badge, lap.spoken.isEmpty ? "" : lap.badge]
            .filter { !$0.isEmpty }.joined(separator: " · ")
        gates = finish == nil && gateCount > 0 && passed >= 0 && passed <= gateCount ? (passed, gateCount) : nil
        let cleared = gates == nil ? "" : translate("portes validées") + ", \(passed) " + translate("sur") + " \(gateCount)"
        standing = [place.spoken, lap.spoken, cleared].filter { !$0.isEmpty }.joined(separator: ", ")
        self.playerIndex = playerIndex
        self.warning = warning?.detail ?? ""
        player = playerIndex.map { translate("Joueur \($0 + 1)") } ?? ""
        self.finish = finish
        goal = finish?.title ?? translate(title)
        guard finish == nil, let angle, angle.isFinite else {
            sector = nil
            direction = ""
            return
        }
        let bearing = atan2(sin(angle), cos(angle))
        let index = (8 + Int((bearing / (.pi / 4)).rounded())) % 8
        sector = index
        direction = translate(Self.turns[index])
    }
}

/// Keep one on-demand reading for the gauge. A charged drift may remain
/// armed briefly after the driver releases the brake to straighten out.
struct TurboGaugeText {
    static let help = "Relâche le turbo pour le recharger. La recharge double si tu roules vite et droit sans freiner, juste derrière un rival, sur un pont ou en plein saut. Freine en tournant, puis lâche le frein et redresse pour gagner jusqu’à 15 % de turbo."
    let label: String
    let status: String
    let value: String

    static func driftCue(braking: Bool) -> String {
        braking ? "Relâche le frein" : "Redresse"
    }

    init(player: Int, duel: Bool, percent: Int, state: String, braking: Bool,
         driftReady: Bool, bonus: String?, translate: (String) -> String) {
        label = translate(duel ? "Réserve de turbo J\(player + 1)" : "Réserve de turbo")
        status = translate(bonus ?? state)
        let action = driftReady ? Self.driftCue(braking: braking)
            : state == "Relâcher" ? "Relâche le turbo" : state
        let brake = braking && !driftReady ? ", " + translate("Frein") : ""
        let cue = bonus == nil ? "" : status + ", "
        value = "\(percent) " + translate("pour cent") + ", " + cue + translate(action) + brake
    }
}

/// Keep a split readable on the small HUD, and name its reference for VoiceOver.
/// Match the recorded millisecond precision instead of showing a signed zero.
struct TrialGap {
    enum Step: String { case ahead, behind, tie }
    let step: Step
    let badge: String
    let summary: String
    let spoken: String

    init?(_ delta: Double?, friend: Bool, language: String, translate: (String) -> String) {
        guard let delta, let ms = Int(exactly: (abs(delta) * 1000).rounded()) else { return nil }
        guard ms > 0 else {
            step = .tie
            badge = translate("Égalité")
            summary = translate(friend ? "Égalité avec le fantôme ami." : "Égalité avec ton record.")
            spoken = summary
            return
        }
        let ahead = delta < 0
        step = ahead ? .ahead : .behind
        let reference = friend
            ? translate(ahead ? "Avance sur le fantôme ami ·" : "Retard sur le fantôme ami ·")
            : translate(ahead ? "Avance sur ton record ·" : "Retard sur ton record ·")
        let value: String
        let unit: String
        if ms < 1000 {
            value = String(ms)
            unit = ms == 1 ? "milliseconde" : "millisecondes"
        } else {
            let separator = language == "en" ? "." : ","
            value = String(ms / 1000) + separator + String(format: "%03d", ms % 1000)
            unit = ms == 1000 || (language == "fr" && ms < 2000) ? "seconde" : "secondes"
        }
        let amount = value + (ms < 1000 ? " ms" : " s")
        badge = translate(ahead ? "Avance" : "Retard") + " " + amount
        summary = reference + " " + amount
        spoken = reference + " " + value + " " + translate(unit)
    }
}

#if canImport(SwiftUI) && !CHECK_TRANSLATIONS
import SwiftUI
import TurboMietteCore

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

extension RaceFinish {
    @MainActor init(isDNF: Bool, time: Double?) {
        self.init(isDNF: isDNF, time: time, language: GameLanguage.shared.code, translate: L)
    }
}

extension FinishWatch {
    @MainActor init?(engine: RaceEngine) {
        guard !engine.results.isEmpty else { return nil }
        let finishing = engine.phase == .finishing
        // Sprint results use both heats. Last-heat order alone can name the wrong winner.
        let gap = finishing && engine.mode != .sprint ? DuelGap(results: engine.results, racers: engine.racers) : nil
        self.init(racers: engine.racers, racing: engine.phase == .racing, finishing: finishing, gap: gap,
                  status: { ($0.playerIndex, $0.isFinished, $0.isEliminated) }, translate: L)
    }
}

extension PauseClock {
    @MainActor init?(engine: RaceEngine) {
        let active = engine.racers.contains { $0.isHuman && !$0.isFinished && !$0.isEliminated }
        self.init(seconds: engine.roundTime, racing: engine.phase == .racing, humanOnTrack: active,
                  language: GameLanguage.shared.code, translate: L)
    }
}

extension DuelGap {
    @MainActor init?(results: [RaceResult], racers: [RacerState]) {
        func result(for seat: Int) -> RaceResult? {
            guard let car = racers.first(where: { $0.playerIndex == seat }) else { return nil }
            return results.first { $0.racerID == car.id && !$0.isDNF }
        }
        guard let one = result(for: 0), let two = result(for: 1) else { return nil }
        self.init(rank1: one.rank, time1: one.finishTime, rank2: two.rank, time2: two.finishTime,
                  language: GameLanguage.shared.code, translate: L)
    }
}

extension TrialGap {
    @MainActor init?(_ delta: Double?, friend: Bool) {
        self.init(delta, friend: friend, language: GameLanguage.shared.code, translate: L)
    }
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
