import Foundation

/// Positions in the original cockpit's local space. The panel and steering
/// wheel each submit a complete shape, including all of its coloured insets.
/// Only the wheel, needle and six charge lamps need independent transforms.
struct CockpitGeometry {
    enum Finish: UInt32 { case rubber, metal, trim, paint }

    private(set) var positions = [SIMD3<Float>]()
    private(set) var normals = [SIMD3<Float>]()
    private(set) var uv = [SIMD2<Float>]()
    private(set) var indices = [UInt32]()
    private(set) var finishes = [UInt32]()

    static let dial = SIMD3<Float>(-0.102, -0.130, -0.248)
    static let axle = SIMD3<Float>(0, -0.166, -0.244)
    static func lamp(_ i: Int) -> SIMD3<Float> { [Float(i) * 0.012 + 0.070, -0.134, -0.244] }

    static func dashboard() -> Self {
        var panel = Self()
        panel.plate(.rubber, [0.43, 0.065, 0.065], [0, -0.147, -0.289], radius: 0.012)
        panel.plate(.trim, [0.405, 0.011, 0.063], [0, -0.113, -0.292], radius: 0.005)
        panel.plate(.metal, [0.385, 0.040, 0.005], [0, -0.142, -0.253], radius: 0.006)

        // The face meets the bezel edge to edge. No silver disk behind the
        // dial, no overlapping caps. Keep the same clearance for the needle.
        panel.dialFace()
        for tick in 0..<11 {
            let a = Float(tick) / 10 * .pi * 1.5 - .pi * 0.75
            let position = dial + SIMD3(sin(a) * 0.029, cos(a) * 0.029, 0.008)
            panel.plate(.trim, [0.002, tick.isMultiple(of: 2) ? 0.009 : 0.005, 0.0015],
                        position, radius: 0.0009, angle: -a)
        }
        panel.plate(.metal, [0.009, 0.009, 0.004], dial + [0, 0, 0.013], radius: 0.0045)
        for i in 0..<6 {
            panel.plate(.rubber, [0.0085, 0.013, 0.004], lamp(i) - [0, 0, 0.003], radius: 0.0015)
        }
        for side: Float in [-1, 1] {
            panel.plate(.metal, [0.007, 0.007, 0.003], [side * 0.186, -0.139, -0.248], radius: 0.0035)
        }
        return panel
    }

    static func wheel() -> Self {
        var wheel = Self()
        let around = 56, tube = 10
        for a in 0...around {
            let angle = Float(a) * .pi * 2 / Float(around)
            let radial = SIMD3<Float>(cos(angle), sin(angle), 0)
            for b in 0...tube {
                let cross = Float(b) * .pi * 2 / Float(tube)
                let normal = radial * cos(cross) + SIMD3<Float>(0, 0, sin(cross))
                wheel.vertex(radial * 0.063 + normal * 0.009, normal,
                             [Float(a) / Float(around), Float(b) / Float(tube)])
                if a < around && b < tube {
                    let i = UInt32(a * (tube + 1) + b), n = UInt32(tube + 1)
                    wheel.triangle(.rubber, i, i+n, i+n+1)
                    wheel.triangle(.rubber, i, i+n+1, i+1)
                }
            }
        }
        for angle: Float in [0, .pi * 2 / 3, -.pi * 2 / 3] {
            // Extend each spoke beneath the tyre instead of leaving a gap.
            wheel.plate(.metal, [0.015, 0.060, 0.008], [sin(angle)*0.030, cos(angle)*0.030, 0],
                        radius: 0.004, angle: -angle)
        }
        wheel.plate(.paint, [0.042, 0.042, 0.011], [0, 0, 0.009], radius: 0.021)
        wheel.plate(.trim, [0.005, 0.018, 0.002], [0, 0.060, 0.009], radius: 0.002)
        return wheel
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
                                radius: Float, angle: Float = 0) {
        let half = size / 2
        let circle = half.x == radius && half.y == radius
        let steps = circle ? 8 : 3, count = circle ? steps * 4 : (steps+1) * 4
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
