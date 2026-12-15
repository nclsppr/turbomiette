import Foundation

/// Serialize the same local geometry that the native renderer receives.
@main
struct CheckWheelArt {
    struct Insert: Encodable {
        let color: UInt32
        let parts: [DieCastMesh]
    }

    struct Samples: Encodable {
        let wheels: [Insert]
        let kits: [String: [String: DieCastMesh]]
    }

    static func main() throws {
        let inserts = (0..<8).map { index in
            let art = WheelArt(index: index)
            return Insert(color: WheelArt.color(index), parts: [art.lip, art.spokes, art.ink, art.tread].map(DieCastMesh.init))
        }
        let file = URL(fileURLWithPath: "Sources/TurboMiette/KitProfiles.json")
        let profiles = try JSONDecoder().decode(KitArt.self, from: Data(contentsOf: file))
        var kits = [String: [String: DieCastMesh]]()
        for kit in ["raid", "sprint"] {
            for finish in KitArt.Finish.allCases {
                kits[kit, default: [:]][finish.rawValue] = profiles.mesh(for: kit, finish: finish)
            }
        }
        FileHandle.standardOutput.write(try JSONEncoder().encode(Samples(wheels: inserts, kits: kits)))
    }
}
