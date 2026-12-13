// Compiles on Linux and Apple platforms with CockpitGeometry.swift and
// CockpitReadability.swift. See docs/ATELIER-3D.md for the command.
import Foundation

@main
enum CheckInstruments {
    private static func verify(_ mesh: CockpitGeometry, slots: Int, budget: Int) {
        precondition(mesh.positions.count == mesh.normals.count && mesh.uv.count == mesh.positions.count)
        precondition(mesh.indices.count == 3 * mesh.finishes.count && mesh.finishes.count <= budget)
        precondition(Set(mesh.finishes) == Set(0..<UInt32(slots)))
        for i in mesh.positions.indices {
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
    }

    // Render just the dark silhouettes for the simulator probe. Work in
    // inverse depth so the rim correctly covers the panel behind it.
    private static let width = 656, height = 302
    private static func draw(_ mesh: CockpitGeometry, at center: SIMD3<Float>, angle: Float,
                             depth: inout [Float], rgba: inout [UInt8]) {
        let palette: [SIMD3<UInt8>] = [[24,36,61], [210,224,234], [255,47,168], [25,217,244]]
        let focal = Float(height) / (2 * tan(.pi / Float(5))) // 72° vertical field of view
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

    static func main() {
        let panel = CockpitGeometry.dashboard(), wheel = CockpitGeometry.wheel()
        verify(panel, slots: 3, budget: 2_600)
        verify(wheel, slots: 4, budget: 1_700)
        let empty = [UInt8](repeating: 255, count: width*height*4)
        var pixels = empty, depth = [Float](repeating: 0, count: width*height)
        func complete() -> Bool {
            pixels.withUnsafeBytes { CockpitReadability(rgba: $0, width: width, height: height)!.complete }
        }
        draw(wheel, at: CockpitGeometry.axle, angle: 0, depth: &depth, rgba: &pixels)
        precondition(!complete(), "Missing dashboard not detected")
        pixels = empty
        depth = [Float](repeating: 0, count: depth.count)
        draw(panel, at: .zero, angle: 0, depth: &depth, rgba: &pixels)
        precondition(!complete(), "Missing wheel not detected")
        let fixed = pixels, panelDepth = depth
        for step in -13...13 {
            pixels = fixed
            depth = panelDepth
            draw(wheel, at: CockpitGeometry.axle, angle: Float(step)*0.05, depth: &depth, rgba: &pixels)
            precondition(complete(), "Unrecognizable instrument at steering step \(step)")
        }
        print("Panel \(panel.finishes.count), steering wheel \(wheel.finishes.count) triangles. 27 angles and 2 missing-part controls passed.")
    }
}
