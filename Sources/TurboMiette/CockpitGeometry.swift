import Foundation

/// The cockpit sign sits above the highest part of the arch. Both are
/// measured from the driving surface at the centre of the same gate.
struct CockpitGateFrame {
    let outdoor: Bool
    let lift: Float = 0.008
    var height: Float { outdoor ? 1.22 : 0.80 }
    var postRadius: Float { outdoor ? 0.075 : 0.036 }
    var rise: Float { outdoor ? 0.37 : 0 }
    var railRadius: Float { outdoor ? postRadius * 1.3 : 0.0375 }
    var crown: Float { lift + height + rise + railRadius }
    var panelHeight: Float { outdoor ? 0.55 : 0.46 }
    var panelCenter: Float { crown + 0.055 + panelHeight / 2 }
    var scale: Float { panelHeight / 0.285 }
    // The foot overlaps the rail by 0.03, without entering the opening.
    var stem: Float { 0.085 / scale }
}

/// Positions in the original cockpit's local space. The panel and steering
/// wheel each submit a complete shape, including all of its coloured insets.
/// Only the wheel, needle and six charge lamps need independent transforms.
struct CockpitGeometry {
    enum Finish: UInt32, CaseIterable { case rubber, metal, trim, paint }

    private(set) var positions = [SIMD3<Float>]()
    private(set) var normals = [SIMD3<Float>]()
    private(set) var uv = [SIMD2<Float>]()
    private(set) var indices = [UInt32]()
    private(set) var finishes = [UInt32]()

    /// Compact, single-material pieces for the simulator. Keep the original
    /// indices for positions and normals, including vertices at UV seams.
    struct Batch {
        let slot: Int
        var vertices = [Int]()
        var indices = [UInt32]()
    }

    func simulatorBatches() -> [Batch] {
        var result = [Batch]()
        for finish in Finish.allCases {
            let slot = Int(finish.rawValue)
            var batch = Batch(slot: slot)
            var remap = [UInt32: UInt32]()
            for face in finishes.indices where finishes[face] == finish.rawValue {
                let triangle = indices[(3 * face)..<(3 * face + 3)]
                // Keep the pieces small, comparable to the needle and lamps.
                if batch.vertices.count + 3 > 240 {
                    result.append(batch)
                    batch = Batch(slot: slot)
                    remap.removeAll(keepingCapacity: true)
                }
                for vertex in triangle {
                    if let local = remap[vertex] {
                        batch.indices.append(local)
                    } else {
                        let local = UInt32(batch.vertices.count)
                        remap[vertex] = local
                        batch.vertices.append(Int(vertex))
                        batch.indices.append(local)
                    }
                }
            }
            if !batch.indices.isEmpty { result.append(batch) }
        }
        return result
    }

    static let dial = SIMD3<Float>(-0.102, -0.130, -0.248)
    static let axle = SIMD3<Float>(0, -0.145, -0.239)
    static func lamp(_ i: Int) -> SIMD3<Float> { [Float(i) * 0.012 + 0.070, -0.134, -0.244] }

    static func colors(driverID: String, base: UInt32) -> (paint: UInt32, trim: UInt32) {
        let paint: UInt32 = driverID == "lola" ? 0x19D9F4 : base
        let trim: UInt32 = driverID == "malia" ? 0xFFAA64 : driverID == "lola" ? 0xFF2FA8 : 0xFFF2B8
        return (paint, trim)
    }

    /// A single mould for the needle and the six lamps. Material is assigned
    /// by the parent, which also supplies the individual scale and pivot.
    static func lens() -> Self {
        var lens = Self()
        lens.plate(.rubber, [1, 1, 1], .zero, radius: 0.12, steps: 2)
        return lens
    }

    static func dashboard(driverID: String, number: Int) -> Self {
        var panel = Self()
        panel.plate(.rubber, [0.43, 0.065, 0.065], [0, -0.147, -0.289], radius: 0.012)
        // Lola has a pink dash above a turquoise bonnet, like her helmet.
        let top: Finish = driverID == "lola" ? .trim : .paint
        panel.plate(top, [0.405, 0.011, 0.063], [0, -0.113, -0.292], radius: 0.005)
        panel.plate(.metal, [0.385, 0.040, 0.005], [0, -0.142, -0.253], radius: 0.006)

        // Continue the bonnet stripes across the painted dashboard top.
        for x: Float in [-0.053, 0.053] {
            panel.moulding(top == .trim ? .paint : .trim, [0.012, 0.002, 0.060], [x, -0.1077, -0.292], radius: 0.003)
        }
        // A trio of recessed-looking air slots beside the gauge.
        for y: Float in [-0.1485, -0.1420, -0.1355] {
            panel.plate(.rubber, [0.021, 0.0035, 0.002], [-0.166, y, -0.250], radius: 0.0017, steps: 1)
        }

        // The face meets the bezel edge to edge. No silver disk behind the
        // dial, no overlapping caps. Keep the same clearance for the needle.
        panel.dialFace()
        panel.scaleMarks()
        panel.plate(.metal, [0.009, 0.009, 0.004], dial + [0, 0, 0.013], radius: 0.0045, steps: 4)
        panel.chargePanel()
        for side: Float in [-1, 1] {
            panel.plate(.metal, [0.007, 0.007, 0.003], [side * 0.186, -0.139, -0.248], radius: 0.0035, steps: 3)
        }
        panel.numberPlate(number)
        return panel
    }

    // Enamel markings in millimetres. A flat, convex stamp needs no side
    // walls. Its origin is the centre of the instrument, not the camera.
    private mutating func decal(_ finish: Finish, at origin: SIMD3<Float>, _ outline: [SIMD2<Float>]) {
        let start = UInt32(positions.count)
        for p in outline {
            vertex(origin + SIMD3(p/1000, 0), [0,0,1], p/100 + SIMD2(repeating: 0.5))
        }
        for i: UInt32 in 1..<(UInt32(outline.count)-1) {
            triangle(finish, start, start+i, start+i+1)
        }
    }

    private mutating func scaleMarks() {
        let face = Self.dial + [0, 0, 0.0066]
        // Same 270° sweep as RaceCockpitCamera. The quarter marks have
        // broad shoulders and a pointed tip, distinct even without colour.
        func radial(_ step: Float) -> SIMD2<Float> {
            let a = (step-10) * (.pi * 0.075)
            return [sin(a),cos(a)]
        }
        for i in 0...20 {
            let axis = radial(Float(i)), side = SIMD2(axis.y, -axis.x)
            let major = i.isMultiple(of: 5)
            let edge = side * (major ? 2 : 1)
            let base = axis * (major ? 25 : 28)
            let tip = axis * 32
            var shape = [base+edge, tip+edge, tip-edge, base-edge]
            if major { shape.append(axis*22) }
            decal(major ? .metal : .trim, at: face, shape)
        }
        // A thin arc breaks into five widening bars at the fast end.
        // The gaps identify the last quarter even on a monochrome kit.
        for i in 0..<20 {
            let hot = i >= 15
            let inner: Float = hot ? 34 - Float(i-15)*0.35 : 34.5
            let from = Float(i) + (hot ? 0.12 : 0)
            let to = Float(i+1) - (hot ? 0.12 : 0)
            for half in 0..<2 {
                let a = radial(half == 0 ? from : (from+to)*0.5)
                let b = radial(half == 0 ? (from+to)*0.5 : to)
                decal(.trim, at: face, [a*inner,b*inner,b*36.5,a*36.5])
            }
        }
        // A winged diamond fills the gap below the needle's travel.
        decal(.trim, at: face, [[0,-27],[4,-23],[0,-19],[-4,-23]])
        decal(.metal, at: face, [[5,-24],[11,-24],[15,-21],[7,-21]])
        decal(.metal, at: face, [[-11,-24],[-5,-24],[-7,-21],[-15,-21]])
    }

    private mutating func chargePanel() {
        // One recessed backing for all six independently lit lenses.
        // The bolt and dividers remain legible when the charge is empty.
        let center = SIMD3<Float>(0.094, -0.134, -0.248)
        plate(.rubber, [0.087,0.016,0.004], center, radius: 0.004, steps: 2)
        let face = center + [0,0,0.0025]
        decal(.trim, at: face, [[-37,0],[-32,0],[-29,6],[-34,6]])
        decal(.trim, at: face, [[-36,-6],[-28.5,0],[-34,0]])
        for i in 0..<5 {
            let x = Float(i*12 - 18)
            decal(.metal, at: face, [[x-0.7,-4],[x+0.7,-4],[x+0.7,4],[x-0.7,4]])
        }
    }

    // The enamel roundel carries the same racing number as the side plaques.
    // Ink sits just above the curved base. All markings use the existing
    // finishes so adding a number never adds another draw to the panel.
    private mutating func numberPlate(_ number: Int) {
        let center = SIMD3<Float>(0.159, -0.140, -0.248)
        plate(.rubber, [0.037, 0.037, 0.006], center, radius: 0.0185, steps: 6)
        plate(.trim, [0.031, 0.031, 0.002], center + [0, 0, 0.0034], radius: 0.0155, steps: 6)

        // Seven small chamfered strokes on a slant, readable at phone scale.
        let masks: [UInt8] = [0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f]
        guard masks.indices.contains(number - 1) else { return }
        let mask = masks[number - 1]
        let strokes: [SIMD2<Float>] = [[0, 9], [5, 4.5], [5, -4.5], [0, -9], [-5, -4.5], [-5, 4.5], [0, 0]]
        for (i, origin) in strokes.enumerated() where mask & (1 << i) != 0 {
            let half: Float = origin.x == 0 ? 4.9 : 4.4
            let vertices: [SIMD2<Float>] = [[-half, 0], [1.1-half, -1.8], [half-1.1, -1.8],
                                             [half, 0], [half-1.1, 1.8], [1.1-half, 1.8]]
            let start = UInt32(positions.count)
            for v in vertices {
                let p = origin + (origin.x == 0 ? v : SIMD2(-v.y, v.x))
                let x = p.x + p.y * 0.16 - (number == 1 ? 5 : 0)
                vertex(center + [x/1000, p.y/1000, 0.0047], [0,0,1], p/30 + SIMD2(repeating: 0.5))
            }
            for j: UInt32 in 1...4 { triangle(.rubber, start, start+j, start+j+1) }
        }
        // A two-row chequer under the charge lamps, clear of their sockets.
        for i in 0..<12 {
            let x = 0.067 + Float(i) * 0.0059
            let y: Float = i.isMultiple(of: 2) ? -0.155 : -0.149
            let start = UInt32(positions.count)
            for p: SIMD2<Float> in [[0,0], [1,0], [1,1], [0,1]] {
                vertex([x + p.x*0.0059, y + p.y*0.0059, -0.250], [0,0,1], p)
            }
            triangle(.rubber, start, start+1, start+2)
            triangle(.rubber, start, start+2, start+3)
        }
    }

    // Keep the top of the rim at the old sight line. At 72° the old axle
    // put the front of the horn right on the lower edge of the screen.
    static func wheel(driverID: String) -> Self {
        var wheel = Self()
        let around = 52, tube = 8
        for a in 0...around {
            let segment = min(a, around / 2 - 1 - a)
            let finish: Finish
            switch segment {
            case 3, 6: finish = .trim
            case 4, 5: finish = .paint
            default: finish = .rubber
            }
            let angle = Float(a) * .pi * 2 / Float(around)
            let radial = SIMD3<Float>(cos(angle), sin(angle), 0)
            // The grips swell at three and nine o'clock.
            let grip = 0.008 + 0.002 * pow(abs(radial.x), 8)
            for b in 0...tube {
                let cross = Float(b) * .pi * 2 / Float(tube)
                let normal = radial * cos(cross) + SIMD3<Float>(0, 0, sin(cross))
                wheel.vertex(radial * 0.0455 + normal * grip, normal,
                             [Float(a) / Float(around), Float(b) / Float(tube)])
                if a < around && b < tube {
                    let i = UInt32(a * (tube + 1) + b), n = UInt32(tube + 1)
                    wheel.triangle(finish, i, i+n, i+n+1)
                    wheel.triangle(finish, i, i+n+1, i+1)
                }
            }
        }
        for angle: Float in [.pi, 1.31, -1.31] {
            let axis = SIMD3<Float>(sin(angle), cos(angle), 0)
            wheel.plate(.metal, [0.014, 0.036, 0.006], axis * 0.026,
                        radius: 0.003, angle: -angle, steps: 1)
            wheel.plate(.paint, [0.006, 0.012, 0.002], axis * 0.029 + [0,0,0.0035],
                        radius: 0.002, angle: -angle, steps: 1)
        }
        wheel.plate(.trim, [0.004, 0.014, 0.002], [0, 0.046, 0.008], radius: 0.0018, steps: 1)
        wheel.horn(driverID)
        return wheel
    }

    private mutating func horn(_ driverID: String) {
        // Turn a painted shoulder and a polished lip around a dark inset.
        // The face shares its edge with the lip. No overlapping caps.
        let steps = 24
        let profile: [(Float, Float, Float)] = [(0.021, 0.001, 0), (0.021, 0.006, 0.02),
                                                (0.018, 0.011, 0.06), (0.015, 0.0115, 0.12)]
        for (level, sample) in profile.enumerated() {
            let (r, z, inset) = sample
            let first = UInt32(positions.count)
            for i in 0..<steps {
                let a = Float(i) * 2 * .pi / Float(steps)
                let xy = SIMD2<Float>(cos(a), sin(a))
                let n = level < 2 ? SIMD3<Float>(xy, 0) : SIMD3<Float>(0, 0, 1)
                vertex(SIMD3(xy*r, z), n, xy * (0.5 - inset) + SIMD2(repeating: 0.5))
            }
            if level > 0 { band(level == 3 ? .metal : .paint, first - UInt32(steps), first, count: steps) }
        }
        let center = UInt32(positions.count)
        vertex([0, 0, 0.0115], [0, 0, 1], [0.5, 0.5])
        for i in 0..<steps {
            let edge = center - UInt32(steps)
            triangle(.rubber, center, edge + UInt32(i), edge + UInt32((i + 1) % steps))
        }

        // Same signatures as the hubcaps, in millimetres. The trim stays
        // legible on the dark enamel even when a body kit changes both inks.
        switch driverID {
        case "rita":
            stamp([[0,2], [-10,0], [-1,11], [7,11], [2,4], [10,4], [-5,-12], [-2,0]])
        case "bob":
            dot(-5, -3, 6, 6)
            dot(4, 6, 4, 4)
            dot(7, -5, 3, 3)
        case "papi":
            stamp([[0,5], [-8,-8], [8,-8], [8,3], [11,4], [10,7], [5,10], [-5,10], [-10,7], [-11,4], [-8,3]])
        case "gigi":
            dot(0, 0, 12, 12, sides: 6)
            dot(0, 0, 5, 5, finish: .rubber)
        case "prune":
            for y: Float in [4, -5] {
                stamp([[0,y+2], [-10,y-4], [-10,y+1], [0,y+7], [10,y+1], [10,y-4], [0,y+1]])
            }
        case "baron":
            stamp([[0,-4], [-8,-5], [-11,6], [-5,1], [0,11], [5,1], [11,6], [8,-5]])
            stamp([[0,-8], [-8,-6.5], [8,-6.5], [7,-10], [-7,-10]])
        case "malia":
            for sign: Float in [-1,1] {
                dot(sign*9, 3, 2.5, 3.2)
                dot(sign*3.25, 8, 2.5, 3.3)
            }
            stamp([[0,-5], [-8,-7], [-6,-3], [-3,1], [0,2], [3,1], [6,-3], [8,-7],
                   [7,-10], [4,-11], [0,-9], [-4,-11], [-7,-10]])
        default:
            dot(0, 0, 13, 13, sides: 10, inset: 0.48)
        }
    }

    private mutating func dot(_ x: Float, _ y: Float, _ rx: Float, _ ry: Float,
                              sides: Int = 12, inset: Float = 1, finish: Finish = .trim) {
        let origin = SIMD2<Float>(x, y)
        var points = [origin]
        for i in 0..<sides {
            let a = Float(i) * 2 * .pi / Float(sides)
            let radius = i.isMultiple(of: 2) ? 1 : inset
            points.append(origin + SIMD2(-rx*sin(a), ry*cos(a)) * radius)
        }
        stamp(points, finish: finish)
    }

    // First point inside the motif, then the contour in either direction.
    // Each bevel runs all the way down to the face it is stamped into.
    private mutating func stamp(_ points: [SIMD2<Float>], finish: Finish = .trim) {
        let a = points[1] - points[0], b = points[2] - points[0]
        var contour = points.dropFirst()
        if a.x*b.y < a.y*b.x { contour.reverse() }
        let z: Float = finish == .trim ? 0.0115 : 0.0122
        let start = UInt32(positions.count), count = contour.count
        for low in [true, false] {
            for p in contour {
                let v = low ? p : p + (points[0] - p) * 0.06
                vertex(SIMD3(v/1000, low ? z : z + 0.0007), [0, 0, 1], v/30 + SIMD2(repeating: 0.5))
            }
        }
        let face = start + UInt32(count), center = UInt32(positions.count)
        band(finish, start, face, count: count)
        vertex(SIMD3(points[0]/1000, z + 0.0007), [0, 0, 1], points[0]/30 + SIMD2(repeating: 0.5))
        for i in 0..<count {
            triangle(finish, center, face + UInt32(i), face + UInt32((i + 1) % count))
        }
    }

    private mutating func vertex(_ p: SIMD3<Float>, _ n: SIMD3<Float>, _ tex: SIMD2<Float>) {
        positions.append(p)
        normals.append(n)
        uv.append(tex)
    }

    private mutating func triangle(_ finish: Finish, _ a: UInt32, _ b: UInt32, _ c: UInt32) {
        indices += [a, b, c]
        finishes.append(finish.rawValue)
    }

    private mutating func band(_ finish: Finish, _ outer: UInt32, _ inner: UInt32, count: Int) {
        for i in 0..<count {
            let a = UInt32(i), b = UInt32((i + 1) % count)
            triangle(finish, outer+a, outer+b, inner+b)
            triangle(finish, outer+a, inner+b, inner+a)
        }
    }

    private mutating func dialFace() {
        let count = 64
        let profile: [(Float, Float, Float)] = [(0.044, -0.003, 0), (0.044, 0.002, 0),
                                                 (0.042, 0.005, 1), (0.038, 0.006, 1)]
        for (level, sample) in profile.enumerated() {
            let (r, z, front) = sample
            let ring = UInt32(positions.count)
            for i in 0..<count {
                let a = Float(i) * 2 * .pi / Float(count)
                let xy = SIMD2<Float>(cos(a), sin(a))
                let normal = SIMD3<Float>(xy * (1-front), front)
                vertex(Self.dial + SIMD3(xy * r, z), normal, xy * (level == 0 ? 0.50 : r / 0.095) + SIMD2(repeating: 0.5))
            }
            if level > 0 { band(.metal, ring - UInt32(count), ring, count: count) }
        }
        let center = UInt32(positions.count)
        vertex(Self.dial + [0, 0, 0.006], [0, 0, 1], [0.5, 0.5])
        let edge = center - UInt32(count)
        for i in 0..<count {
            triangle(.rubber, center, edge + UInt32(i), edge + UInt32((i + 1) % count))
        }
    }

    // Three rings for the wall, bevel and flat face. The back always faces
    // away from the in-car camera, including at full steering lock.
    private mutating func plate(_ finish: Finish, _ size: SIMD3<Float>, _ center: SIMD3<Float>,
                                radius: Float, angle: Float = 0, steps: Int? = nil) {
        let half = size / 2
        let circle = half.x == radius && half.y == radius
        let steps = steps ?? (circle ? 8 : 3)
        let count = circle ? steps * 4 : (steps+1) * 4
        let bevel = min(radius * 0.45, half.z * 0.55)
        let c = cos(angle), s = sin(angle)
        func rotate(_ v: SIMD3<Float>) -> SIMD3<Float> { [v.x*c - v.y*s, v.y*c + v.x*s, v.z] }
        let first = UInt32(positions.count)
        for ring in 0..<3 {
            let r = ring == 2 ? radius-bevel : radius
            let z = ring == 0 ? -half.z : (ring == 1 ? half.z-bevel : half.z)
            for corner in 0..<4 {
                let dx = corner == 0 || corner == 3 ? half.x-radius : radius-half.x
                let dy = corner < 2 ? half.y-radius : radius-half.y
                for i in 0..<(circle ? steps : steps+1) {
                    let a = (Float(corner) + Float(i)/Float(steps)) * .pi / 2
                    let x = dx + cos(a)*r, y = dy + sin(a)*r
                    let normal: SIMD3<Float> = ring == 2 ? [0, 0, 1] : [cos(a), sin(a), 0]
                    // Separate the back edge in UV space too, so a normal map
                    // has a valid tangent across the vertical wall.
                    let scale: Float = ring == 0 ? 1 : 0.95
                    let tex = SIMD2(x/size.x, y/size.y) * scale + SIMD2<Float>(repeating: 0.5)
                    vertex(center + rotate([x, y, z]), rotate(normal), tex)
                }
            }
        }
        let n = UInt32(count), face = first + 2*n
        band(finish, first, first+n, count: count)
        band(finish, first+n, face, count: count)
        let pivot = UInt32(positions.count)
        vertex(center + [0, 0, half.z], [0, 0, 1], [0.5, 0.5])
        for i in 0..<count {
            triangle(finish, pivot, face + UInt32(i), face + UInt32((i+1) % count))
        }
    }
}

extension CockpitGeometry {
    /// One curved casting per crew. Share the borders of the enamel stripes
    /// with the paint so even the pinstripes stay in place at a grazing angle.
    static func bonnet(driverID: String) -> Self {
        var body = Self()
        let half: [Float] = [0, 0.13, 0.23, 0.28, 0.305, 0.386, 0.404, 0.53, 0.66, 0.79, 0.91, 1]
        let columns = half.dropFirst().reversed().map { -$0 } + half
        for row in 0...8 {
            let v = Float(row) / 8
            let width = 0.171 - v * 0.030
            for (column, u) in columns.enumerated() {
                let slope = -0.040 * u / width
                let n = SIMD3<Float>(-slope, 1, (-0.020 + 0.030 * u * slope) / 0.130)
                let p = SIMD3<Float>(u * width, -0.187 - 0.020 * (v + u*u), -0.230 - v * 0.130)
                body.vertex(p, n / sqrt(n.x*n.x + 1 + n.z*n.z), [0.5 + u/2, v])
                guard row > 0, column > 0 else { continue }
                let a = UInt32(body.positions.count - 1), b = a - UInt32(columns.count)
                let stripe = abs(u + columns[column - 1]) / 2
                let ink: Finish
                switch stripe {
                case 0.28..<0.305: ink = .metal
                case 0.305..<0.386: ink = .trim
                case 0.386..<0.404: ink = .rubber
                default: ink = .paint
                }
                body.triangle(ink, b-1, b, a-1)
                body.triangle(ink, b, a, a-1)
            }
        }

        for side: Float in [-1, 1] {
            // Rolled shoulders and inset lamps with a rubber seal.
            body.moulding(.paint, [0.061, 0.047, 0.148], [side * 0.174, -0.220, -0.285],
                          radius: 0.012, roll: side * 0.07)
            body.moulding(.rubber, [0.030, 0.012, 0.027], [side * 0.161, -0.194, -0.340], radius: 0.011)
            body.moulding(.metal, [0.026, 0.011, 0.023], [side * 0.161, -0.186, -0.340], radius: 0.010)
            body.emblem(driverID, side: side)
        }

        switch driverID {
        case "malia":
            for x: Float in [-0.065, 0, 0.065] {
                body.moulding(.trim, [0.028, 0.032, 0.028], [x, -0.1985, -0.313], radius: 0.014)
            }
        case "rita", "gigi":
            for x: Float in [-0.032, 0.032] {
                body.moulding(.metal, [0.017, 0.045, 0.046], [x, -0.187, -0.319], radius: 0.005)
            }
        case "papi":
            body.moulding(.trim, [0.233, 0.030, 0.054], [0, -0.200, -0.328], radius: 0.010)
        case "baron":
            body.moulding(.metal, [0.025, 0.044, 0.023], [0, -0.190, -0.327], radius: 0.011)
        default: break
        }
        return body
    }

    // Reuse the rounded, bevelled plate mould, facing up along the bonnet.
    private mutating func moulding(_ finish: Finish, _ size: SIMD3<Float>, _ center: SIMD3<Float>,
                                   radius: Float, roll: Float = 0) {
        let start = positions.count
        plate(finish, [size.x, size.z, size.y], .zero, radius: radius)
        let c = cos(roll), s = sin(roll)
        func turn(_ v: SIMD3<Float>) -> SIMD3<Float> { [c*v.x - s*v.z, s*v.x + c*v.z, -v.y] }
        for i in start..<positions.count {
            positions[i] = center + turn(positions[i])
            normals[i] = turn(normals[i])
        }
    }

    // Only the shoulders below the instruments peek through at 72°. Stamp
    // the emblems on this curve so a wider turbo view reveals the entire motif.
    private mutating func emblem(_ driverID: String, side: Float) {
        let tips: Int
        let inset: Float
        switch driverID {
        case "lola": (tips, inset) = (5, 0.49)    // star
        case "bob": (tips, inset) = (12, 1)      // bubble
        case "papi": (tips, inset) = (8, 0.85)   // fluted biscuit
        case "gigi": (tips, inset) = (8, 0.65)   // cog
        case "prune": (tips, inset) = (4, 0.60)  // sparkle
        case "baron": (tips, inset) = (6, 0.53)  // rosette
        case "malia": (tips, inset) = (4, 0.94)  // brick stud
        default: (tips, inset) = (3, 0.61)       // sprint arrow
        }
        let start = UInt32(positions.count)
        for i in 0...2*tips {
            let angle = Float(i - 1) * .pi / Float(tips)
            let radius: Float = i == 0 ? 0 : i.isMultiple(of: 2) ? inset : 1
            let u = -sin(angle) * radius, v = cos(angle) * radius
            let x = side * 0.111 + u * 0.012
            let t = 0.414 + v * 0.105
            let width = 0.171 - t * 0.030, s = x / width
            let y = -0.1857 - 0.020 * (t + s*s)
            let n = SIMD3<Float>(0.040 * s / width, 1, -0.18)
            vertex([x, y, -0.230 - t * 0.130], n / sqrt(n.x*n.x + 1 + n.z*n.z), [0.5 + u/2, 0.5 + v/2])
        }
        for i in 0..<2*tips {
            triangle(.trim, start, start + 1 + UInt32(i), start + 1 + UInt32((i + 1) % (2*tips)))
        }
    }
}
