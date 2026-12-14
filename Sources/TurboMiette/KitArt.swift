import Foundation

/// Shared with studio-models.js. Each convex outline is swept along an
/// axis through (depth, scale) pairs. Circular parts use a radius in place
/// of the scale. All dimensions, including the mounting points, are in mm.
struct KitArt: Decodable {
    enum Finish: String, Decodable, CaseIterable { case paint, trim, alloy, graphite }
    enum Axis: String, Decodable { case x, y, z }

    struct Part: Decodable {
        let name: String
        let finish: Finish
        let axis: Axis
        let at: [SIMD3<Float>]
        let outline: [SIMD2<Float>]?
        let sides: Int?
        let sections: [SIMD2<Float>]
        let open: Bool?

        func append(to faces: inout [DieCastMesh.Face]) {
            let loop = outline ?? (0..<(sides ?? 0)).map { i -> SIMD2<Float> in
                let a = Float(i) * 2 * .pi / Float(sides ?? 1)
                return [cos(a), sin(a)]
            }
            guard loop.count >= 3, sections.count >= 2 else { return }
            let rings = sections.map { section in
                loop.map { uv -> SIMD3<Float> in
                    let p = uv * section.y
                    switch axis {
                    case .x: return [section.x, p.x, p.y]
                    case .y: return [p.y, section.x, p.x]
                    case .z: return [p.x, p.y, section.x]
                    }
                }
            }
            for center in at {
                let placed = rings.map { ring in ring.map { (center + $0) * 0.001 } }
                if open != true { faces.append(Array(placed[0].reversed())) }
                for (a, b) in zip(placed, placed.dropFirst()) {
                    for i in loop.indices {
                        let next = (i + 1) % loop.count
                        faces.append([a[i], a[next], b[next], b[i]])
                    }
                }
                if open != true { faces.append(placed[placed.count - 1]) }
            }
        }
    }

    let raid, sprint: [Part]

    func mesh(for kit: String, finish: Finish) -> DieCastMesh {
        var faces = [DieCastMesh.Face]()
        for part in (kit == "raid" ? raid : sprint) where part.finish == finish {
            part.append(to: &faces)
        }
        return DieCastMesh(faces)
    }
}
