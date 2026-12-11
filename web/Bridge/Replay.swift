#if !os(WASI)
import Foundation
import TurboMietteCore

@MainActor
enum Replay {
    static func verify() {
        for track in BreakfastTrack.allCircuits.indices {
            _ = start(Int32(track), 6, 0, 0, 42)
            var timeline = [[Double]]()
            var passages = Array(repeating: [[Int]](), count: 4)
            for tick in 1...90000 {
                guard let frame = step(1 / 60, 0, 0, 0, 1.65, 1, 1) else { fatalError("Missing state") }
                if tick == 200 || tick == 300 || tick == 450 { timeline.append([frame[24], frame[25], frame[27], frame[32], frame[33]]) }
                for car in passages.indices {
                    let offset = 24 + car * 19
                    let lap = Int(frame[offset + 8]), gate = Int(frame[offset + 9])
                    if let previous = passages[car].last, previous[1] == lap && previous[2] == gate { continue }
                    passages[car].append([tick, lap, gate])
                }
                if frame[0] == 3 || frame[0] == 4 {
                    guard let json = metadata(),
                          let result = try? JSONSerialization.jsonObject(with: Data(bytes: json, count: Int(jsonLength()))) as? [String: Any] else { fatalError("Missing results") }
                    let data = try! JSONSerialization.data(withJSONObject: ["track": track, "timeline": timeline, "passages": passages, "results": result["results"]!])
                    print(String(decoding: data, as: UTF8.self))
                    break
                }
                if tick == 90000 { fatalError("Did not finish") }
            }
        }
    }
}
#endif
