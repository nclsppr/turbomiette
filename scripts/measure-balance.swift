#!/usr/bin/env swift
import Foundation

#if BALANCE_BENCHMARK
struct BalanceRow: Sendable {
    let track, difficulty, driver, grid: String
    let slot: Int
    let time: Double?
    let rank: Int?
    let falls, passes, lost, dnf: Int
    let timeout: Bool
    var csv: String {
        let ms = time.map { String(Int(($0 * 1000).rounded())) } ?? ""
        return [track, difficulty, driver, String(Balance.seed), grid, String(slot), ms,
                rank.map(String.init) ?? "", String(falls), String(passes), String(lost),
                String(dnf), timeout ? "1" : "0"].joined(separator: ",")
    }
}

enum Balance {
    static let seed: UInt64 = 42

    // Count confirmed changes of relative progress outside a +/-20 unit dead band.
    // Ignore grid shuffling, falls and finished cars. No video inference is involved.
    static func sample(_ engine: RaceEngine, grid: String, slot: Int) -> BalanceRow {
        let driver = engine.player!.id
        var passes = 0, lost = 0
        var signs = [String: Int]()
        for _ in 0..<(240 * 60) {
            engine.update(dt: 1.0 / 60, input: engine.demoInput(for: driver))
            if engine.phase == .roundOver || engine.phase == .finished { break }
            guard engine.roundTime > 1, let actor = engine.player, !actor.isFinished else { continue }
            if actor.isFalling {
                signs.removeAll(keepingCapacity: true)
                continue
            }
            for other in engine.racers where other.id != driver {
                if other.isFalling || other.isFinished {
                    signs[other.id] = nil
                    continue
                }
                let difference = actor.progress - other.progress
                guard abs(difference) > 20 else { continue }
                let sign = difference > 0 ? 1 : -1
                if let before = signs[other.id], before != sign {
                    if sign == 1 { passes += 1 } else { lost += 1 }
                }
                signs[other.id] = sign
            }
        }
        let result = engine.results.first { $0.racerID == driver }
        let timeout = engine.phase != .roundOver && engine.phase != .finished
        return BalanceRow(track: engine.track.id, difficulty: engine.difficulty.rawValue,
            driver: driver, grid: grid, slot: slot, time: result?.finishTime,
            rank: slot > 0 ? result?.rank : nil, falls: engine.recoveryCount(for: driver),
            passes: passes, lost: lost, dnf: engine.results.filter(\.isDNF).count, timeout: timeout)
    }

    static func run(_ index: Int) -> [BalanceRow] {
        let roster = Driver.roster
        let track = BreakfastTrack.allCircuits[index / (roster.count * 2)]
        let difficulty = RaceDifficulty.allCases[(index / roster.count) % 2]
        let driverIndex = index % roster.count
        let start = (driverIndex / 4) * 4
        let group = Array(roster[start..<(start + 4)])
        let solo = RaceEngine(player: roster[driverIndex], difficulty: difficulty,
                              seed: seed, track: track, mode: .timeTrial)
        var rows = [sample(solo, grid: "solo", slot: 0)]
        for slot in 0..<4 {
            let engine = RaceEngine(benchmarkGrid: group, playerIndex: driverIndex - start, slot: slot,
                                    difficulty: difficulty, seed: seed, track: track)
            let rotation = (slot + 4 - (driverIndex - start)) % 4
            let grid = (0..<4).map { group[($0 + 4 - rotation) % 4].id }.joined(separator: "|")
            rows.append(sample(engine, grid: grid, slot: slot + 1))
        }
        return rows
    }
}

// Deterministic output order irrespective of worker scheduling.
final class Results: @unchecked Sendable {
    private let lock = NSLock()
    private var values: [Int: [BalanceRow]] = [:]
    func append(_ index: Int, _ rows: [BalanceRow]) {
        lock.lock()
        values[index] = rows
        lock.unlock()
    }
    func rows() -> [BalanceRow] { values.keys.sorted().flatMap { values[$0]! } }
}

let results = Results()
let queue = OperationQueue()
queue.maxConcurrentOperationCount = 3
for index in 0..<(Driver.roster.count * BreakfastTrack.allCircuits.count * RaceDifficulty.allCases.count) {
    queue.addOperation { results.append(index, Balance.run(index)) }
}
queue.waitUntilAllOperationsAreFinished()
let rows = results.rows()
let header = "track,difficulty,driver,seed,grid,slot,finish_ms,rank,falls,passes,lost,rival_dnf,timeout"
let csv = ([header] + rows.map(\.csv)).joined(separator: "\n") + "\n"
let output = CommandLine.arguments.dropFirst().first ?? "/tmp/gp-balance.csv"
try csv.write(toFile: output, atomically: true, encoding: .utf8)
print("\(rows.count) courses · \(rows.filter(\.timeout).count) délais dépassés · \(output)")
#else
// The installed game never includes the experiment. Make a temporary swiftc
// entry point so this script runs unchanged from any directory on macOS/Linux.
let source = URL(fileURLWithPath: #filePath).standardizedFileURL
let root = source.deletingLastPathComponent().deletingLastPathComponent()
let manager = FileManager.default
let directory = manager.temporaryDirectory.appendingPathComponent("tm-balance-" + UUID().uuidString)
try manager.createDirectory(at: directory, withIntermediateDirectories: false)
defer { try? manager.removeItem(at: directory) }
let entry = directory.appendingPathComponent("main.swift")
let tool = directory.appendingPathComponent("measure-balance")
let code = try String(contentsOf: source, encoding: .utf8)
try String(code.drop(while: { $0 != "\n" })).write(to: entry, atomically: true, encoding: .utf8)
let sources = try manager.contentsOfDirectory(at: root.appendingPathComponent("Sources/TurboMietteCore"),
    includingPropertiesForKeys: nil).filter { $0.pathExtension == "swift" }.map(\.path).sorted()
func run(_ program: String, _ arguments: [String]) throws {
    let task = Process()
    task.executableURL = URL(fileURLWithPath: program)
    task.arguments = arguments
    try task.run()
    task.waitUntilExit()
    if task.terminationStatus != 0 { throw NSError(domain: program, code: Int(task.terminationStatus)) }
}
try run("/usr/bin/env", ["swiftc", "-O", "-whole-module-optimization", "-D", "BALANCE_BENCHMARK"]
        + sources + [entry.path, "-o", tool.path])
try run(tool.path, Array(CommandLine.arguments.dropFirst()))
#endif
