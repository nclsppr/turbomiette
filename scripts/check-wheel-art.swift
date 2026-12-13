import Foundation

/// Serialize the same local geometry that the native renderer receives.
@main
struct CheckWheelArt {
    struct Insert: Encodable {
        let color: UInt32
        let parts: [WheelArt.Mesh]
    }

    static func main() throws {
        let inserts = (0..<8).map { index in
            let art = WheelArt(index: index)
            return Insert(color: WheelArt.color(index), parts: [art.lip, art.spokes, art.ink].map(WheelArt.Mesh.init))
        }
        FileHandle.standardOutput.write(try JSONEncoder().encode(inserts))
    }
}
