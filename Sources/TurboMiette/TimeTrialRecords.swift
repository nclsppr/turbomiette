import Foundation
import TurboMietteCore

/// One atomically replaced file per record; loading is independent of audio and rendering.
actor TimeTrialRecords {
    static let shared = TimeTrialRecords()

    nonisolated static func read(key: String) -> RaceGhost? {
        guard let url = try? location(key: key), let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(RaceGhost.self, from: data)
    }

    func save(_ ghost: RaceGhost) throws {
        if let old = Self.read(key: ghost.key), old.isCompatible(with: ghost), old.finishTime <= ghost.finishTime { return }
        let url = try Self.location(key: ghost.key)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(ghost).write(to: url, options: .atomic)
    }

    private nonisolated static func location(key: String) throws -> URL {
        #if os(tvOS)
        // The TV may reclaim these replays. A missing file starts a fresh local record.
        let directory = FileManager.SearchPathDirectory.cachesDirectory
        #else
        let directory = FileManager.SearchPathDirectory.applicationSupportDirectory
        #endif
        return try FileManager.default.url(for: directory, in: .userDomainMask,
                                    appropriateFor: nil, create: false)
            .appendingPathComponent("TurboMiette/TimeTrials", isDirectory: true)
            .appendingPathComponent(key).appendingPathExtension("json")
    }
}
