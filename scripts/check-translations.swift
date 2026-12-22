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
        struct Seats: Decodable {
            let driver, first: Int
            let second: Int?
            let numbers: [Int]
            let language, spoken, details: String
        }
        let seats: [Seats]
        struct Place: Decodable {
            let name, language, badge, spoken: String
            let playerIndex, rank: Int?
            let count: Int
            let trial, eliminated: Bool
        }
        struct Start: Decodable {
            let countdown, racingTime: Double?
            let language: String
            let lights: Int?
            let spoken: String?
        }
        let starts: [Start]
        struct Guide: Decodable {
            let playerIndex, sector: Int?
            let angle, finishTime: Double?
            let finishReading: String?
            let title, language, player, goal, direction, warning, badge: String
            let name, mode, progress, standing: String
            let rank, count, lap, total, passed, gateCount: Int
            let eliminated, done: Bool
            let surface: String?
            let jumpHeight: Double?
        }
        let guides: [Guide]
        struct Clock: Decodable {
            let seconds: Double
            let racing, active: Bool
            let language: String
            let spoken: String?
        }
        let clocks: [Clock]
        struct Watch: Decodable {
            struct Racer: Decodable {
                let playerIndex: Int?
                let finished, eliminated: Bool?
            }
            let racers: [Racer]
            let language, phase: String
            let badge, spoken: String?
            let keepClock: Bool?
        }
        let watches: [Watch]
        struct Finish: Decodable {
            let isDNF: Bool
            let seconds: Double?
            let language, title, spoken: String
        }
        let finishes: [Finish]
        struct Duel: Decodable {
            let rank1, rank2: Int?
            let time1, time2: Double?
            let language: String
            let order, amount, spoken: String?
            let banner: String
        }
        let duels: [Duel]
        struct Lap: Decodable {
            let number, total: Int
            let free, done, final: Bool
            let language, badge, spoken: String
        }
        let laps: [Lap]
        struct Gauge: Decodable {
            let player, percent: Int
            let duel, braking, driftReady: Bool
            let bonus: String?
            let language, state, label, status, value: String
        }
        let gauges: [Gauge]
        let places: [Place]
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
        for item in fixtures.seats {
            let seats = GarageSeats(driver: item.driver, first: item.first, second: item.second)
            let spoken = seats.announcing(item.details) { item.language == "en" ? translations.english($0) : $0 }
            precondition(seats.numbers == item.numbers && spoken == item.spoken, spoken)
        }
        for item in fixtures.places {
            let place = RacePlace(name: item.name, playerIndex: item.playerIndex, rank: item.rank,
                                  count: item.count, trial: item.trial, eliminated: item.eliminated) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(place.rank == (item.trial || item.eliminated ? nil : item.rank))
            precondition(place.badge == item.badge && place.spoken == item.spoken, place.spoken)
        }
        for item in fixtures.watches {
            let watch = FinishWatch(racers: item.racers, racing: item.phase == "racing", finishing: item.phase == "finishing",
                                    status: { ($0.playerIndex, $0.finished == true, $0.eliminated == true) }) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(watch?.badge == item.badge && watch?.spoken == item.spoken && watch?.keepClock == item.keepClock)
        }
        for item in fixtures.clocks {
            let clock = PauseClock(seconds: item.seconds, racing: item.racing, humanOnTrack: item.active, language: item.language) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(clock?.spoken == item.spoken)
            if let clock { precondition(clock.seconds == item.seconds) }
        }
        for item in fixtures.guides {
            let translate: (String) -> String = { item.language == "en" ? translations.english($0) : $0 }
            let warning = GripWarning(surface: item.surface ?? "", jumpHeight: item.jumpHeight ?? 0, translate: translate)
            precondition((warning?.badge ?? "") == item.badge)
            let place = RacePlace(name: item.name, playerIndex: item.playerIndex ?? 0, rank: item.rank, count: item.count,
                                  trial: item.mode == "timeTrial", eliminated: item.eliminated, translate: translate)
            let lap = RaceLap(number: item.lap, total: item.total, free: item.mode == "freeLaps" && item.playerIndex == nil,
                              done: item.done, translate: translate)
            let finish = item.done ? RaceFinish(isDNF: item.eliminated, time: item.finishTime,
                                                 language: item.language, translate: translate) : nil
            let guide = PauseGuide(playerIndex: item.playerIndex, title: item.title, angle: item.angle,
                                   warning: warning, place: place, lap: lap, passed: item.passed,
                                   gateCount: item.gateCount, finish: finish, translate: translate)
            precondition(guide.gates?.passed == (item.done ? nil : item.passed))
            precondition(guide.gates?.total == (item.done ? nil : item.gateCount))
            precondition(guide.finish?.time == item.finishTime)
            precondition(guide.progress == item.progress, guide.progress)
            precondition(guide.warning == item.warning)
            precondition(guide.playerIndex == item.playerIndex && guide.player == item.player && guide.goal == item.goal)
            precondition(guide.spoken == [item.standing, item.warning, item.finishReading ?? item.goal, item.direction].filter { !$0.isEmpty }.joined(separator: ", "))
            precondition(guide.sector == item.sector && guide.direction == item.direction)
        }
        for item in fixtures.starts {
            let signal = RaceStartSignal(countdown: item.countdown, racingTime: item.racingTime) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(signal?.lights == item.lights && signal?.spoken == item.spoken)
        }
        for item in fixtures.duels {
            let gap = DuelGap(rank1: item.rank1, time1: item.time1, rank2: item.rank2, time2: item.time2,
                              language: item.language) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(gap?.order == item.order && gap?.amount == item.amount && gap?.spoken == item.spoken)
            let watch = FinishWatch(racers: [0, 1], racing: false, finishing: true, gap: gap,
                                    status: { ($0, true, false) }) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(watch?.badge == item.banner && watch?.spoken == (item.spoken ?? item.banner))
        }
        for item in fixtures.finishes {
            let finish = RaceFinish(isDNF: item.isDNF, time: item.seconds, language: item.language) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(finish.title == item.title && finish.spoken == item.spoken, finish.spoken)
        }
        for item in fixtures.laps {
            let lap = RaceLap(number: item.number, total: item.total, free: item.free, done: item.done) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(lap.badge == item.badge && lap.spoken == item.spoken && lap.isFinal == item.final, lap.spoken)
        }
        for item in fixtures.gauges {
            let gauge = TurboGaugeText(player: item.player, duel: item.duel, percent: item.percent, state: item.state,
                                       braking: item.braking, driftReady: item.driftReady, bonus: item.bonus) {
                item.language == "en" ? translations.english($0) : $0
            }
            // Apple shows the drift instruction separately from the charge.
            if !item.driftReady { precondition(gauge.status == item.status, gauge.status) }
            precondition(gauge.label == item.label && gauge.value == item.value, gauge.label + " " + gauge.value)
        }
        for item in fixtures.gaps {
            let gap = TrialGap(item.delta, friend: item.friend, language: item.language) {
                item.language == "en" ? translations.english($0) : $0
            }
            precondition(gap?.step.rawValue == item.step && gap?.badge == item.badge)
            precondition(gap?.summary == item.summary && gap?.spoken == item.spoken)
        }
        print("Apple and web agree on \(fixtures.pairs.count) translations, \(fixtures.seats.count) garage choices, \(fixtures.starts.count) start signals, \(fixtures.guides.count) pause directions, \(fixtures.clocks.count) pause clocks, \(fixtures.duels.count) duel gaps, \(fixtures.finishes.count) finish readings, \(fixtures.watches.count) finish watches, \(fixtures.laps.count) lap badges, \(fixtures.gauges.count) turbo gauges, \(fixtures.places.count) race places and \(fixtures.gaps.count) time-trial gaps")
    }
}
