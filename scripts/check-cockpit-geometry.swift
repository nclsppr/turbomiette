// Compiles on Linux and Apple platforms with CockpitGeometry.swift and
// CockpitReadability.swift. See docs/ATELIER-3D.md for the command.
import Foundation

@main
enum CheckInstruments {
    private static func verify(_ mesh: CockpitGeometry, slots: Int, budget: Int, pieceLimit: Int) {
        precondition(mesh.positions.count == mesh.normals.count && mesh.uv.count == mesh.positions.count)
        precondition(mesh.indices.count == 3 * mesh.finishes.count && mesh.finishes.count <= budget)
        precondition(Set(mesh.finishes) == Set(0..<UInt32(slots)))
        precondition(Set(mesh.indices) == Set(0..<UInt32(mesh.positions.count)))
        for i in mesh.positions.indices {
            let p = mesh.positions[i]
            precondition(p.x.isFinite && p.y.isFinite && p.z.isFinite)
            let n = mesh.normals[i], uv = mesh.uv[i]
            precondition(abs(n.x*n.x + n.y*n.y + n.z*n.z - 1) < 0.0001)
            precondition((0...1).contains(uv.x) && (0...1).contains(uv.y))
        }
        for i in stride(from: 0, to: mesh.indices.count, by: 3) {
            let a = Int(mesh.indices[i]), b = Int(mesh.indices[i+1]), c = Int(mesh.indices[i+2])
            let v = mesh.positions[b]-mesh.positions[a], w = mesh.positions[c]-mesh.positions[a]
            let normal = mesh.normals[a] + mesh.normals[b] + mesh.normals[c]
            let cross = SIMD3<Float>(v.y*w.z-v.z*w.y, v.z*w.x-v.x*w.z, v.x*w.y-v.y*w.x)
            let facing = cross.x*normal.x + cross.y*normal.y + cross.z*normal.z
            precondition(facing > 0, "Degenerate or reversed triangle at index \(i)")
            let s = mesh.uv[b]-mesh.uv[a], t = mesh.uv[c]-mesh.uv[a]
            precondition(abs(s.x*t.y - s.y*t.x) > 1e-9, "Missing tangent at index \(i)")
        }
        verifyBatches(mesh, slots: slots, limit: pieceLimit)
    }

    // A source index identifies the complete position/normal/UV tuple, even
    // across a seam with two coincident points. Reassemble the exact ordered
    // index stream for each finish, preserving winding and repeated triangles.
    private static func verifyBatches(_ mesh: CockpitGeometry, slots: Int, limit: Int) {
        var original = Array(repeating: [UInt32](), count: slots)
        for (face, finish) in mesh.finishes.enumerated() {
            original[Int(finish)] += mesh.indices[(3 * face)..<(3 * face + 3)]
        }
        var rebuilt = Array(repeating: [UInt32](), count: slots)
        let pieces = mesh.simulatorBatches()
        precondition(pieces.count <= limit, "Too many simulator pieces: \(pieces.count)")
        for piece in pieces {
            precondition(rebuilt.indices.contains(piece.slot))
            precondition((3...240).contains(piece.vertices.count))
            precondition(Set(piece.vertices).count == piece.vertices.count)
            precondition(piece.vertices.allSatisfy { mesh.positions.indices.contains($0) })
            precondition(piece.indices.count.isMultiple(of: 3))
            precondition(Set(piece.indices) == Set(0..<UInt32(piece.vertices.count)))
            rebuilt[piece.slot] += piece.indices.map { UInt32(piece.vertices[Int($0)]) }
        }
        precondition(original == rebuilt, "Simulator piece changed an index or finish")
    }

    // Render the four finishes for the simulator probe. Work in
    // inverse depth so the rim correctly covers the panel behind it.
    private static let width = 656, height = 302
    private static let focal = Float(height) / (2 * tan(.pi / Float(5))) // 72° vertical field of view
    private static let palette: [SIMD3<UInt8>] = [[24,36,61], [210,224,234], [255,47,168], [25,217,244]]

    private static func draw(_ mesh: CockpitGeometry, at center: SIMD3<Float>, angle: Float,
                             depth: inout [Float], rgba: inout [UInt8]) {
        let c = cos(angle), s = sin(angle)
        let points = mesh.positions.map { p -> SIMD3<Float> in
            let v = center + SIMD3<Float>(c*p.x - s*p.y, s*p.x + c*p.y, p.z)
            precondition(v.z * 0.4 < -0.015)
            return [Float(width)/2 - focal*v.x/v.z, Float(height)/2 + focal*v.y/v.z, -1/v.z]
        }
        func cross(_ a: SIMD3<Float>, _ b: SIMD3<Float>) -> Float { a.x*b.y - a.y*b.x }
        for (i, finish) in mesh.finishes.enumerated() {
            let a = points[Int(mesh.indices[3*i])]
            let b = points[Int(mesh.indices[3*i+1])]
            let d = points[Int(mesh.indices[3*i+2])]
            let area = cross(b-a, d-a)
            if area >= 0 { continue }
            let left = max(0, Int(min(a.x,b.x,d.x))), right = min(width-1, Int(max(a.x,b.x,d.x)))
            let top = max(0, Int(min(a.y,b.y,d.y))), bottom = min(height-1, Int(max(a.y,b.y,d.y)))
            if left > right || top > bottom { continue }
            for y in top...bottom {
                for x in left...right {
                    let p = SIMD3<Float>(Float(x)+0.5, Float(y)+0.5, 0)-a
                    let u = cross(p, d-a)/area, v = cross(b-a, p)/area
                    if u < 0 || v < 0 || u+v > 1 { continue }
                    let z = a.z + (b.z-a.z)*u + (d.z-a.z)*v
                    let k = y*width+x
                    if z <= depth[k] { continue }
                    depth[k] = z
                    let color = palette[Int(finish)]
                    for channel in 0...2 { rgba[4*k+channel] = color[channel] }
                }
            }
        }
    }

    // Sample the seven stroke centres in the projected roundel. Read rows
    // from the top down, with the lone vertical of number 1 centred.
    private static func verifyNumber(_ number: Int, rgba: [UInt8]) {
        let rows = ["0010010", "1011101", "1011011", "0111010",
                    "1101011", "1101111", "1010010", "1111111"]
        let right: Float = number == 1 ? 0 : 5
        let probes: [(Float, Float)] = [(0,9), (-5,4.5), (right,4.5), (0,0),
                                        (-5,-4.5), (right,-4.5), (0,-9)]
        let ink = probes.map { x, y in
            let scale = focal / 0.2433
            let u = Int(Float(width)/2 + scale * (0.159 + (x + y*0.16)/1000))
            let v = Int(Float(height)/2 - scale * (-0.140 + y/1000))
            let i = 4 * (v * width + u)
            let color = SIMD3(rgba[i], rgba[i+1], rgba[i+2])
            precondition(color == palette[0] || color == palette[2], "Obscured enamel on panel \(number)")
            return color == palette[0] ? "1" : "0"
        }.joined()
        precondition(ink == rows[number - 1], "Panel \(number) shows \(ink)")
    }

    // Sample the instrument faces from the driver's seat. Include the
    // nearest part of the bolt to catch occlusion by a turned grip.
    private static func verifyInstruments(_ rgba: [UInt8]) {
        func sample(_ x: Float, _ y: Float, depth: Float, finish: CockpitGeometry.Finish) {
            let u = Int(Float(width)/2 + focal*x/depth)
            let v = Int(Float(height)/2 - focal*y/depth)
            let i = 4 * (v * width + u)
            let color = SIMD3(rgba[i], rgba[i+1], rgba[i+2])
            precondition(color == palette[Int(finish.rawValue)], "Instrument obscured at (\(x), \(y))")
        }
        for step in -2...2 {
            let a = Float(step) * .pi * 0.375
            sample(-102 + 28*sin(a), -130 + 28*cos(a), depth: 241.4, finish: .metal)
        }
        sample(-102, -153, depth: 241.4, finish: .trim)
        sample(61, -131, depth: 245.5, finish: .trim)
        sample(60, -137, depth: 245.5, finish: .trim)
        // The six lamps are separate moving parts, absent in this pass.
        for i in 0..<6 {
            sample(70 + 12*Float(i), -134, depth: 246, finish: .rubber)
        }
    }

    private static func verifyPodiumCapture() {
        let w = 328, h = 151
        var frame = [UInt8](repeating: 245, count: w * h * 4)
        func paint(_ rows: Range<Int>, _ rgb: [UInt8]) {
            for y in rows {
                for x in 0..<w {
                    let p = 4 * (y * w + x)
                    frame[p] = rgb[0]
                    frame[p + 1] = rgb[1]
                    frame[p + 2] = rgb[2]
                }
            }
        }
        func visible() -> Bool {
            frame.withUnsafeBytes { CupPodium.visible(rgba: $0, width: w, height: h) }
        }
        paint(96..<108, [255, 228, 59])
        precondition(!visible(), "A yellow finish marker alone is not a podium")
        paint(10..<140, [9, 20, 67])
        precondition(!visible(), "The blue panel alone has no action")
        paint(96..<108, [255, 228, 59])
        precondition(visible(), "The composed podium must pass")
        frame.removeLast()
        precondition(!visible(), "A truncated frame must fail")
    }

    static func main() {
        verifyPodiumCapture()
        for outdoor in [false, true] {
            let frame = CockpitGateFrame(outdoor: outdoor)
            let crown: Float = outdoor ? 1.6955 : 0.8455
            let lowerEdge = frame.panelCenter - 0.1425 * frame.scale
            let foot = lowerEdge - frame.stem * frame.scale
            precondition(abs(frame.crown - crown) < 0.0001)
            precondition(lowerEdge > crown + 0.05 && foot < crown && foot > crown - frame.railRadius)
            // Even the lowest point of the face is clear from a low driving seat.
            let depth = frame.railRadius - 0.0275 * frame.scale
            precondition(lowerEdge - depth * (lowerEdge - 0.40) / 3 > crown)
        }
        let lola = CockpitGeometry.wheel(driverID: "lola")
        verify(CockpitGeometry.lens(), slots: 1, budget: 60, pieceLimit: 1)
        func render(_ panel: CockpitGeometry?, _ bonnet: CockpitGeometry?, steering: Float?,
                    wheel: CockpitGeometry = lola) -> [UInt8] {
            var pixels = [UInt8](repeating: 255, count: width*height*4)
            var depth = [Float](repeating: 0, count: width*height)
            if let bonnet { draw(bonnet, at: .zero, angle: 0, depth: &depth, rgba: &pixels) }
            if let panel { draw(panel, at: .zero, angle: 0, depth: &depth, rgba: &pixels) }
            if let steering { draw(wheel, at: CockpitGeometry.axle, angle: steering, depth: &depth, rgba: &pixels) }
            return pixels
        }
        func probe(_ pixels: [UInt8]) -> CockpitReadability {
            pixels.withUnsafeBytes { CockpitReadability(rgba: $0, width: width, height: height)! }
        }
        let drivers = ["rita", "bob", "papi", "gigi", "prune", "baron", "lola", "malia"]
        var stamps = Set<[SIMD3<Float>]>()
        let fallback = CockpitGeometry.wheel(driverID: "preview").positions.filter { $0.z > 0.012 }
        for (i, driver) in drivers.enumerated() {
            let wheel = CockpitGeometry.wheel(driverID: driver)
            verify(wheel, slots: 4, budget: 1_700, pieceLimit: 6)
            // The face of the horn must fit even at minimum FOV, with any
            // steering angle. Rotations preserve the radius of each point.
            let badge = wheel.positions.filter { $0.z > 0.012 }
            precondition(!badge.isEmpty && badge != fallback, "Missing horn on \(driver)")
            precondition(stamps.insert(badge).inserted, "Reused horn on \(driver)")
            for p in badge {
                let center = CockpitGeometry.axle
                let low = center.y - hypot(p.x, p.y)
                let bottom = Float(height) / 2 + focal * low / (center.z + p.z)
                precondition(bottom < Float(height - 2), "Clipped horn on \(driver)")
            }
            let panel = CockpitGeometry.dashboard(driverID: driver, number: i + 1)
            let bonnet = CockpitGeometry.bonnet(driverID: driver)
            verify(panel, slots: 4, budget: 2_150, pieceLimit: 9)
            verify(bonnet, slots: 4, budget: 1_350, pieceLimit: 6)
            for step in -13...13 {
                let rgba = render(panel, bonnet, steering: Float(step)*0.05, wheel: wheel)
                verifyNumber(i + 1, rgba: rgba)
                verifyInstruments(rgba)
                // The image probe is calibrated for Lola's pink and blue paint.
                if driver == "lola" {
                    let reading = probe(rgba)
                    precondition(reading.complete, "Unrecognizable instrument at steering step \(step)")
                    precondition(reading.bonnet >= 80, "Lost bonnet at steering step \(step): \(reading.bonnet)%")
                }
            }
        }
        let panel = CockpitGeometry.dashboard(driverID: "lola", number: 7), bonnet = CockpitGeometry.bonnet(driverID: "lola")
        precondition(!probe(render(nil, bonnet, steering: 0)).complete, "Missing dashboard not detected")
        precondition(!probe(render(panel, bonnet, steering: nil)).complete, "Missing wheel not detected")
        let withoutBonnet = probe(render(panel, nil, steering: 0))
        precondition(withoutBonnet.complete && withoutBonnet.bonnet == 0, "Bonnet must be diagnostic only")
        print("8 crews, 27 angles and 3 missing-part controls passed.")
    }
}
