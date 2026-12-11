#if !os(WASI)
import Foundation

@MainActor
enum Replay {
    static func verify() {
        for track in 0..<3 {
            _ = start(Int32(track), 6, 0, 0, 42)
            var timeline = [[Double]]()
            for tick in 1...90000 {
                guard let frame = step(1 / 60, 0, 0, 0, 1.65, 1, 1) else { fatalError("Missing state") }
                if tick == 200 || tick == 300 || tick == 450 { timeline.append([frame[24], frame[25], frame[27], frame[32], frame[33]]) }
                if frame[0] == 3 || frame[0] == 4 {
                    guard let json = metadata(),
                          let result = try? JSONSerialization.jsonObject(with: Data(bytes: json, count: Int(jsonLength()))) as? [String: Any] else { fatalError("Missing results") }
                    let data = try! JSONSerialization.data(withJSONObject: ["track": track, "timeline": timeline, "results": result["results"]!])
                    print(String(decoding: data, as: UTF8.self))
                    break
                }
                if tick == 90000 { fatalError("Did not finish") }
            }
        }
    }
}
#endif
