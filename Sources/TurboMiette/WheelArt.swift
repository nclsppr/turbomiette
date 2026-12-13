import Foundation

/// Local to the original cylinder. The left insert looks down -Y. A half
/// turn around Z fits the right wheel without changing the face winding.
/// Keep this pure so the Web test can compare the actual production vertices.
struct WheelArt {
    typealias Face = [SIMD3<Float>]
    let lip, spokes, ink: [Face]

    /// Keep the folds sharp. Within each face the two triangles of a swept
    /// blade can have different inclinations. Average their cross products
    /// only at shared vertices, as in Three.js computeVertexNormals().
    struct Mesh: Encodable {
        var positions = [SIMD3<Float>]()
        var normals = [SIMD3<Float>]()
        var indices = [UInt32]()

        init(_ faces: [Face]) {
            for face in faces {
                let start = positions.count
                positions += face
                normals += Array(repeating: .zero, count: face.count)
                for i in 1..<(face.count - 1) {
                    let a = face[i] - face[0], b = face[i+1] - face[0]
                    let cross = SIMD3<Float>(a.y*b.z - a.z*b.y, a.z*b.x - a.x*b.z, a.x*b.y - a.y*b.x)
                    for vertex in [start, start + i, start + i + 1] {
                        normals[vertex] += cross
                        indices.append(UInt32(vertex))
                    }
                }
            }
            for i in normals.indices {
                let n = normals[i]
                normals[i] = n / (n.x*n.x + n.y*n.y + n.z*n.z).squareRoot()
            }
        }
    }

    // Same order as Driver.portraitIndex. Angles measure the half width
    // of a spoke at its root, waist and tip, then its total sweep.
    private static let styles: [(Int, Float, Float, Float, Float, UInt32)] = [
        (5, 0.43, 0.186, 0.089,  0.38, 0xFF674B),
        (6, 0.22, 0.254, 0.114, -0.08, 0x53DEFA),
        (8, 0.29, 0.092, 0.127,     0, 0xFFEDBF),
        (5, 0.34, 0.159, 0.243,     0, 0xB8ED27),
        (6, 0.32, 0.160, 0.076, -0.44, 0xFF68E9),
        (8, 0.19, 0.085, 0.053,  0.17, 0xFFEFBE),
        (5, 0.61, 0.215, 0.046,     0, 0xFF77BC),
        (6, 0.41, 0.201, 0.162,     0, 0x3FE5A8)
    ]

    static func color(_ index: Int) -> UInt32 { styles[index].5 }

    init(index: Int) {
        let (count, root, waist, tip, sweep, _) = Self.styles[index]
        var lip = [Face](), spokes = [Face](), ink = [Face]()
        func point(_ r: Float, _ a: Float, _ h: Float) -> SIMD3<Float> {
            [r * cos(a), -h, r * sin(a)]
        }
        func ring(_ faces: inout [Face], _ steps: Int, _ r: Float, _ h: Float, _ outer: Float, _ height: Float) {
            for i in 0..<steps {
                let a = 2 * Float.pi * Float(i) / Float(steps)
                let b = 2 * Float.pi * Float(i + 1) / Float(steps)
                faces.append([point(r,a,h), point(outer,a,height), point(outer,b,height), point(r,b,h)])
            }
        }
        // Only the exposed bead and the annular recess around the hub cap.
        ring(&lip, 48, 0.259, 0.545, 0.266, 0.567)
        ring(&lip, 48, 0.266, 0.567, 0.286, 0.581)
        ring(&lip, 48, 0.286, 0.581, 0.303, 0.569)
        ring(&lip, 48, 0.303, 0.569, 0.309, 0.533)
        if index != 7 {
            ring(&lip, 24, 0.068, 0.568, 0.084, 0.584)
            ring(&lip, 24, 0.084, 0.584, 0.105, 0.561)
        }
        func strip(_ inner: Face, _ outer: Face) {
            for i in 1..<inner.count {
                spokes.append([inner[i-1], outer[i-1], outer[i], inner[i]])
            }
        }
        for i in 0..<count {
            let a = 2 * Float.pi * Float(i) / Float(count) - Float.pi / 2
            func row(_ r: Float, _ turn: Float, _ w: Float, _ h: Float) -> Face {
                let t = a + turn
                return [point(r,t-w,0.544), point(r,t-w,h), point(r,t,h+0.013), point(r,t+w,h), point(r,t+w,0.544)]
            }
            let middle = row(0.17, sweep * 0.42, waist, 0.561)
            strip(row(index == 7 ? 0.116 : 0.078, 0, root, 0.559), middle)
            strip(middle, row(0.274, sweep, tip, 0.553))
        }
        // The outer rubber face reaches 0.565, well beyond the old print.
        for half in 0..<2 {
            let start = Float(half) * .pi + 0.24
            for i in 0..<13 {
                let a = start + Float(i) * 0.096, b = a + 0.096
                ink.append([point(0.381,a,0.569), point(0.407,a,0.569), point(0.407,b,0.569), point(0.381,b,0.569)])
            }
            for i in 0..<3 {
                let a = start + 1.34 + Float(i) * 0.136
                ink.append([point(0.364,a,0.566), point(0.422,a+0.07,0.566), point(0.422,a+0.145,0.566), point(0.364,a+0.075,0.566)])
            }
        }

        // Hub motifs in thousandths of a wheel diameter. The badges use
        // existing glazes so that even the paw and its toes cost no extra draw.
        func badge(_ points: SIMD2<Float>...) {
            ink.append(points.map { [$0.x / 1000, -0.579, $0.y / 1000] })
        }
        func disk(_ x: Float, _ z: Float, _ rx: Float, _ rz: Float, _ h: Float) {
            var shape = Face()
            for i in 0..<12 {
                let a = Float(i) * .pi / 6
                shape.append([x + rx * cos(a), -h, z + rz * sin(a)])
            }
            ink.append(shape)
        }
        switch index {
        case 0: // Rita
            badge([1,-51],[31,-51],[4,-7],[-26,-7])
            badge([-26,-7],[36,-7],[21,9],[-36,9])
            badge([-6,9],[21,9],[-22,54])
        case 1: // Bob
            disk(-0.017, 0.012, 0.028, 0.028, 0.579)
            disk(0.022, -0.025, 0.017, 0.017, 0.579)
            disk(0.031, 0.019, 0.011, 0.011, 0.579)
        case 2: // Papi
            badge([-36,-15],[36,-15],[36,35],[-36,35])
            badge([-46,-15],[-44,-29],[-24,-41],[24,-41],[44,-29],[46,-15])
        case 3: // Gigi
            ring(&spokes, 6, 0.022, 0.579, 0.047, 0.579)
            for i in 0..<10 {
                let a = Float(i) * .pi / 5
                disk(0.283 * cos(a), 0.283 * sin(a), 0.012, 0.012, 0.586)
            }
        case 4: // Prune
            for z: Float in [-15, 16] {
                badge([-44,z+6],[0,z-22],[0,z],[-44,z+28])
                badge([0,z-22],[44,z+6],[44,z+28],[0,z])
            }
        case 5: // Baron
            badge([-36,11],[36,11],[34,32],[-34,32])
            badge([-47,-30],[-23,11],[-36,11])
            badge([-23,11],[0,-46],[23,11])
            badge([23,11],[47,-30],[36,11])
        case 6: // Lola
            for i in 0..<10 {
                let a = Float(i) * .pi / 5 - .pi / 2
                let even = i.isMultiple(of: 2)
                lip.append([[0,-0.579,0], point(even ? 0.056 : 0.025,a,0.579), point(even ? 0.025 : 0.056,a + .pi / 5,0.579)])
            }
        default: // Malia and Pampy, around the larger mint button
            for offset: Float in [-0.93, -0.31, 0.31, 0.93] {
                let center = point(abs(offset) > 0.5 ? 0.084 : 0.095, offset - .pi / 2, 0)
                disk(center.x, center.z, 0.019, 0.022, 0.589)
            }
        }
        self.lip = lip
        self.spokes = spokes
        self.ink = ink
    }
}
