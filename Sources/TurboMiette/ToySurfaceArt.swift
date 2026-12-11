import CoreGraphics
import Foundation
import RealityKit
import TurboMietteCore
import simd

/// Close-range art for the three driving surfaces. Each map is generated once;
/// the same geometry and paint are consumed by the native and browser builds.
@MainActor
enum ToySurfaceArt {
    private static var finishes: [String: PhysicallyBasedMaterial] = [:]
    private static var bread: MeshResource?

    private static func painted(_ id: String, size: Int, roughness: Float, coat: Float,
                                paint: (CGContext, CGFloat) -> Void) -> PhysicallyBasedMaterial {
        if let m = finishes[id] { return m }
        let space = CGColorSpace(name: CGColorSpace.sRGB)!
        let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                                bytesPerRow: size * 4, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        paint(context, CGFloat(size))
        var m = PhysicallyBasedMaterial()
        m.baseColor.tint = .white
        m.roughness = .init(floatLiteral: roughness)
        m.clearcoat = .init(floatLiteral: coat)
        m.clearcoatRoughness = .init(floatLiteral: 0.26)
        if let cg = context.makeImage(), let texture = try? artTexture(image: cg, withName: id, options: .init(semantic: .color)) {
            m.baseColor.texture = .init(texture)
        }
        finishes[id] = m
        return m
    }

    /// Hand-painted cobalt scallops and a narrow tangerine band on the creamy
    /// stoneware. A full-turn motif meets itself at the handle seam.
    static func breakfastCeramic() -> PhysicallyBasedMaterial {
        painted("Morning stoneware", size: 512, roughness: 0.28, coat: 0.67) { c, size in
            c.scaleBy(x: size, y: size)
            c.setFillColor(red: 0.99, green: 0.93, blue: 0.76, alpha: 1)
            c.fill(CGRect(x: 0, y: 0, width: 1, height: 1))
            c.setFillColor(red: 0.13, green: 0.29, blue: 0.52, alpha: 1)
            c.fill(CGRect(x: 0, y: 0.08, width: 1, height: 0.16))
            c.setFillColor(red: 0.96, green: 0.49, blue: 0.23, alpha: 1)
            c.fill(CGRect(x: 0, y: 0.28, width: 1, height: 0.025))
            for i in -1...12 {
                let x = CGFloat(i) / 12
                c.setFillColor(red: 0.12, green: 0.36, blue: 0.62, alpha: 1)
                c.fillEllipse(in: CGRect(x: x - 0.038, y: 0.44, width: 0.076, height: 0.17))
                c.setFillColor(red: 0.99, green: 0.93, blue: 0.76, alpha: 1)
                c.fillEllipse(in: CGRect(x: x - 0.029, y: 0.47, width: 0.058, height: 0.13))
                c.setFillColor(red: 0.93, green: 0.44, blue: 0.22, alpha: 1)
                c.fillEllipse(in: CGRect(x: x - 0.014, y: 0.50, width: 0.028, height: 0.065))
                c.setFillColor(red: 0.09, green: 0.52, blue: 0.51, alpha: 1)
                c.fillEllipse(in: CGRect(x: x + 0.027, y: 0.63, width: 0.02, height: 0.047))
            }
        }
    }

    static func blueWorkshopResin() -> PhysicallyBasedMaterial {
        var m = painted("Blue workshop resin flakes", size: 512, roughness: 0.73, coat: 0.10) { c, size in
            c.setFillColor(red: 0.17, green: 0.43, blue: 0.64, alpha: 1)
            c.fill(CGRect(x: 0, y: 0, width: size, height: size))
            var random = PaintRandom(seed: 319)
            for _ in 0..<2900 {
                let x = random.unit() * size, y = random.unit() * size
                let length = 0.6 + random.unit() * 2.8
                let pale = random.unit()
                c.setFillColor(red: 0.11 + 0.40 * pale, green: 0.28 + 0.39 * pale, blue: 0.42 + 0.37 * pale, alpha: 0.52)
                c.fillEllipse(in: CGRect(x: x, y: y, width: length, height: length * 0.58))
            }
            c.setLineWidth(0.7)
            for _ in 0..<110 {
                let x = random.unit() * size, y = random.unit() * size
                let length = 3 + random.unit() * 19
                c.setStrokeColor(red: 0.66, green: 0.79, blue: 0.85, alpha: 0.10 + random.unit() * 0.13)
                c.move(to: CGPoint(x: x, y: y))
                c.addQuadCurve(to: CGPoint(x:x + length, y:y + length * 0.28), control: CGPoint(x:x + length * 0.54, y:y + length * 0.09))
                c.strokePath()
            }
        }
        m.textureCoordinateTransform = .init(scale: [7.6, 9.2])
        return m
    }

    static func breakfastToast() -> Entity {
        if bread == nil {
            // A rounded bread slice, rolled crust and recessed crumb share
            // vertices around the silhouette while preserving the bridge height.
            var p: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], idx: [UInt32] = []
            let rings: [(Float, Float)] = [(0.01,0.1015), (0.53,0.1015), (0.84,0.099), (0.93,0.094), (1,0.079), (1,0.024), (0.95,0.006)]
            for (scale, height) in rings {
                for j in 0...80 {
                    let a = Float(j) * 2 * .pi / 80, dx = cos(a), dz = sin(a)
                    let radius = 1 / pow(pow(abs(dx), 5) + pow(abs(dz), 5), 1 / 5.0)
                    let wobble = 1 + 0.012 * cos(5 * a) + 0.009 * sin(11 * a)
                    let shoulder = 1 - 0.085 * exp(-pow((dz + 0.59) / 0.17, 2))
                    let x = 0.465 * scale * radius * dx * wobble * shoulder
                    let z = 0.451 * scale * radius * dz * wobble
                    p.append([x, height, z]); uv.append([x + 0.50, z + 0.50])
                }
            }
            for ring in 0..<(rings.count - 1) {
                for j in 0..<80 {
                    let a = UInt32(ring * 81 + j), b = a + 81
                    idx += [a, a + 1, b, a + 1, b + 1, b]
                }
            }
            // Cover the tiny center as well, including from the wheel-height view.
            for j in 1..<79 { idx += [0, UInt32(j + 1), UInt32(j)] }
            var desc = MeshDescriptor(name: "Oven-sprung bread crust and crumb")
            desc.positions = .init(p); desc.textureCoordinates = .init(uv); desc.primitives = .triangles(idx)
            bread = try? MeshResource.generate(from: [desc])
        }
        let material = painted("Brioche crumb and caramelized crust", size: 512, roughness: 0.88, coat: 0) { c, size in
            var random = PaintRandom(seed: 8731)
            let space = CGColorSpace(name: CGColorSpace.sRGB)!
            let palette = [CGColor(red: 0.98,green: 0.81,blue: 0.48,alpha: 1),
                           CGColor(red: 0.86,green: 0.55,blue: 0.27,alpha: 1),
                           CGColor(red: 0.55,green: 0.28,blue: 0.13,alpha: 1)]
            c.setFillColor(palette[2]); c.fill(CGRect(x: 0, y: 0, width: size, height: size))
            for i in stride(from: 100, through: 1, by: -1) {
                let s = CGFloat(i) / 100, inset = size * (1 - 0.97 * s) / 2
                let rect = CGRect(x: inset, y: inset, width: size - 2*inset, height: size - 2*inset)
                let t = min(1, max(0, (s - 0.77) / 0.23))
                c.setFillColor(red: 0.96 - t * 0.32, green: 0.76 - t * 0.36, blue: 0.44 - t * 0.25, alpha: 1)
                c.addPath(CGPath(roundedRect: rect, cornerWidth: size * 0.15 * s, cornerHeight: size * 0.15 * s, transform: nil)); c.fillPath()
            }
            let center = CGPoint(x: size * 0.42,y: size * 0.55)
            let toast = CGGradient(colorsSpace: space, colors: [CGColor(red: 0.67,green: 0.34,blue: 0.12,alpha: 0.36), CGColor(red: 0.67,green: 0.34,blue: 0.12,alpha: 0)] as CFArray, locations: [0,1])!
            c.drawRadialGradient(toast, startCenter: center, startRadius: 0, endCenter: center, endRadius: size * 0.4, options: [])
            for _ in 0..<2850 {
                let x = random.unit() * size, y = random.unit() * size
                let r = 0.7 + pow(random.unit(), 4) * 6
                c.setFillColor(red: 0.47,green: 0.29,blue: 0.13,alpha: 0.14 + random.unit() * 0.27)
                c.fillEllipse(in: CGRect(x: x,y: y,width: r * 1.38,height: r))
                c.setFillColor(red: 1, green: 0.87, blue: 0.57, alpha: 0.38)
                c.fillEllipse(in: CGRect(x:x + 0.2,y:y - 0.46,width:r * 1.1,height:max(0.5,r * 0.24)))
            }
        }
        let mesh = bread ?? .generateBox(size: [0.95, 0.09, 0.91], cornerRadius: 0.06)
        let slice = ModelEntity(mesh: mesh, materials: [material])
        slice.name = "Golden brioche crust"
        return slice
    }

    /// One repeat of cotton ticking. The dye is darker where the seam pinches
    /// the filling; a fine crossweave remains visible at driver height.
    private static func quiltCotton(_ tint: UInt32) -> PhysicallyBasedMaterial {
        let size = 384
        let paint = painted("Tufted cotton ticking", size: size, roughness: 0.94, coat: 0) { context, _ in
            guard let bytes = context.data?.assumingMemoryBound(to: UInt8.self) else { return }
            for y in 0..<size {
                for x in 0..<size {
                    let u = (Float(x) + 0.5) / Float(size), v = (Float(y) + 0.5) / Float(size)
                    let a = min(u, 1 - u), b = min(v, 1 - v)
                    let neck = exp(-17 * a) + exp(-17 * b)
                    let pleat =
                        sin(27 * u + 2.4 * sin(11 * v)) * exp(-8 * b)
                        + sin(35 * v - 2.1 * sin(9 * u)) * exp(-8 * a)
                    let yarn =
                        sin(2 * .pi * (88 * u + 0.18 * sin(2 * .pi * 7 * v)))
                        * cos(2 * .pi * (85 * v + 0.15 * sin(2 * .pi * 5 * u)))
                    let mottling = 0.014 * sin(12 * u + 15 * v) * cos(25 * v - 4 * u)
                    let dye = min(1, max(0.44, 0.92 - 0.28 * neck + 0.068 * pleat + 0.039 * yarn + mottling))
                    let i = (y * size + x) * 4
                    bytes[i] = UInt8(dye * 255); bytes[i + 1] = UInt8(dye * 251); bytes[i + 2] = UInt8(dye * 248)
                    bytes[i + 3] = 255
                }
            }
        }
        var cloth = SurfaceMaterials.material(.cotton, tint: tint)
        if let texture = paint.baseColor.texture { cloth.baseColor.texture = texture }
        return cloth
    }

    private static let panelWidth: Float = 1.448
    private static let panelDepth: Float = 1.405
    private static let panelSteps = 14
    private static let quiltColumns = 5 * panelSteps + 1
    private static let quiltRows = 8 * panelSteps + 1
    private static var quiltVertices: [SIMD3<Float>] = []

    /// Cut tape with the actual triangles of the sewn cloth. Its printed face
    /// follows even a narrow seam without clipping a ridge or spanning a dip.
    static func quiltTape(_ corners: [SIMD3<Float>], lift: Float) -> [[SIMD3<Float>]]? {
        guard corners.count == 4, let origin = quiltVertices.first, let end = quiltVertices.last,
              corners.allSatisfy({ $0.x >= origin.x && $0.x <= end.x && $0.z >= origin.z && $0.z <= end.z && abs($0.y - origin.y) < 0.22 }) else { return nil }
        let flat = corners.map { SIMD2<Float>($0.x, $0.z) }
        let xs = flat.map(\.x), zs = flat.map(\.y)
        // Interior seams wander by less than one grid cell from the cutting pattern.
        func cells(_ values: [Float], from start: Float, step: Float, count: Int) -> ClosedRange<Int> {
            let lo = Int(floor((values.min()! - start) / step)), hi = Int(floor((values.max()! - start) / step))
            return max(0, lo - 1)...min(count - 2, hi + 1)
        }
        let xx = cells(xs, from: origin.x, step: panelWidth / Float(panelSteps), count: quiltColumns)
        let zz = cells(zs, from: origin.z, step: panelDepth / Float(panelSteps), count: quiltRows)
        func cross(_ a: SIMD2<Float>, _ b: SIMD2<Float>) -> Float { a.x * b.y - a.y * b.x }
        var patches: [[SIMD3<Float>]] = []
        for z in zz {
            for x in xx {
                let a = z * quiltColumns + x, b = a + quiltColumns
                for ids in [[a, a + 1, b], [a + 1, b + 1, b]] {
                    let triangle = ids.map { quiltVertices[$0] }
                    let t = triangle.map { SIMD2<Float>($0.x, $0.z) }
                    var face = flat
                    for edge in 0..<3 {
                        guard var previous = face.last else { break }
                        let o = t[edge], d = t[(edge + 1) % 3] - o
                        var oldSide = cross(d, previous - o)
                        var cut: [SIMD2<Float>] = []
                        for current in face {
                            let side = cross(d, current - o)
                            if (side >= 0) != (oldSide >= 0) {
                                cut.append(previous + (current - previous) * (oldSide / (oldSide - side)))
                            }
                            if side >= 0 { cut.append(current) }
                            previous = current; oldSide = side
                        }
                        face = cut
                    }
                    guard face.count >= 3 else { continue }
                    let axisU = t[1] - t[0], axisV = t[2] - t[0], area = cross(axisU, axisV)
                    patches.append(face.map { p in
                        let uv = p - t[0], u = cross(uv, axisV) / area, v = cross(axisU, uv) / area
                        let height = triangle[0].y + u * (triangle[1].y - triangle[0].y) + v * (triangle[2].y - triangle[0].y)
                        return [p.x, height + lift, p.y]
                    })
                }
            }
        }
        return patches
    }

    /// The crests reach the wheel plane. Most of the loft is sculpted into the
    /// mattress, so the narrow stitched valleys can read as deep sewn channels
    /// without lifting or swallowing a car anywhere on the quilt.
    @discardableResult
    static func quilt(in parent: Entity, center: SIMD3<Float>, colors: [UInt32]) -> [SIMD3<Float>] {
        let width = panelWidth, depth = panelDepth
        quiltVertices = Array(repeating: .zero, count: quiltColumns * quiltRows)
        let returnRampX = Float(UnicornBedroomLayout.uphill.center.x) * 0.01
        let descentRampZ = -Float(UnicornBedroomLayout.downhill.center.y) * 0.01
        let aperture = Float(UnicornBedroomLayout.uphill.size.y) * 0.005

        func point(_ column: Int, _ row: Int, _ u: Float, _ v: Float) -> SIMD3<Float> {
            let gx = Float(column) + u, gz = Float(row) + v
            let seed = Float(column * 23 + row * 37)
            let a = sin(.pi * u), b = sin(.pi * v)
            let filling = (1 - exp(-4.3 * a)) * (1 - exp(-4.6 * b))
            let crown = a * b
            let pucker =
                sin(24 * v + 2.1 * sin(7 * u) + seed) * exp(-5 * a) * b
                + sin(26 * u - 1.7 * sin(8 * v) + seed) * exp(-5 * b) * a
            let edgeWeight = sin(gx * .pi / 5) * sin(gz * .pi / 8)
            let dx = edgeWeight * (0.070 * sin(2.4 * gz + 1.2 * gx) + 0.026 * sin(4.5 * gz))
            let dz = edgeWeight * (0.055 * sin(2.2 * gx - 0.9 * gz) + 0.030 * sin(3.7 * gx))
            let loft =
                -0.126 + 0.125 * filling + (0.018 + 0.009 * sin(seed)) * crown
                + 0.023 * pucker * filling
            let x = width * (gx - 2.5) + dx
            let z = depth * (gz - 4) + dz
            // The final few centimetres are tucked flat under each ramp lip.
            let atReturn = max(0, 1 - abs(center.x + x - returnRampX) / (aperture + 0.23)) * max(0, 1 - (8 - gz) / 0.46)
            let atDescent = max(0, 1 - abs(center.z + z - descentRampZ) / (aperture + 0.23)) * max(0, 1 - (5 - gx) / 0.46)
            let tuck = min(1, max(atReturn, atDescent) * 1.8)
            return center + [x, loft * (1 - tuck) - 0.004 * tuck, z]
        }
        var stars: [SIMD3<Float>] = []
        var threadPoints: [SIMD3<Float>] = [], threadNormals: [SIMD3<Float>] = [], threadIndices: [UInt32] = []
        func stitch(_ col: Int, _ row: Int, _ u: Float, _ v: Float, alongX: Bool) {
            func pick(_ longitudinal: Float, _ across: Float) -> SIMD3<Float> {
                let x = u + (alongX ? longitudinal : across)
                let y = v + (alongX ? across : -longitudinal)
                return point(col, row, x, y) + [0, 0.004, 0]
            }
            let start = UInt32(threadPoints.count)
            threadPoints += [
                pick(-0.034, 0), pick(0, 0.007), pick(0, 0) + [0, 0.009, 0],
                pick(0, -0.007), pick(0.034, 0),
            ]
            let side: SIMD3<Float> = alongX ? [0, 0, 1] : [1, 0, 0]
            threadNormals += [
                [0, 1, 0], simd_normalize(side + [0, 1, 0]), [0, 1, 0], simd_normalize(-side + [0, 1, 0]), [0, 1, 0],
            ]
            for i: UInt32 in [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3] { threadIndices.append(start + i) }
        }
        for (shade, tint) in colors.enumerated() {
            var points: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            func grid(_ columns: Int, _ rows: Int, shape: (Float, Float) -> SIMD3<Float>) {
                let base = UInt32(points.count)
                for zi in 0...rows {
                    for xi in 0...columns {
                        let u = Float(xi) / Float(columns), v = Float(zi) / Float(rows)
                        let xAxis = shape(min(1, u + 0.006), v) - shape(max(0, u - 0.006), v)
                        let zAxis = shape(u, min(1, v + 0.006)) - shape(u, max(0, v - 0.006))
                        points.append(shape(u, v)); normals.append(simd_normalize(simd_cross(zAxis, xAxis)))
                        uv.append([u, 1 - v])
                        if xi < columns && zi < rows {
                            let a = base + UInt32(zi * (columns + 1) + xi), b = a + UInt32(columns + 1)
                            indices += [a, b, a + 1, a + 1, b, b + 1]
                        }
                    }
                }
            }
            for row in 0..<8 {
                for col in 0..<5 where (row + col / 2) % 3 == shade {
                    let start = points.count
                    grid(panelSteps, panelSteps) { point(col, row, $0, $1) }
                    // Keep the emitted positions for the flexible route markings.
                    for z in 0...panelSteps {
                        for x in 0...panelSteps {
                            quiltVertices[(row * panelSteps + z) * quiltColumns + col * panelSteps + x] = points[start + z * (panelSteps + 1) + x]
                        }
                    }
                    if (row * 5 + col) % 6 == 0 { stars.append(point(col, row, 0.5, 0.5) + [0, 0.009, 0]) }
                    for i in 0..<9 {
                        let along = (Float(i) + 0.5) / 9
                        stitch(col, row, along, 0.030, alongX: true)
                        stitch(col, row, 0.030, along, alongX: false)
                    }
                    // Turn the fabric over the free edges. A slacker hem varies
                    // in length and gathers into broad and fine hanging flutes.
                    // Ramp openings stay flush with the mattress.
                    func drape(_ u: Float, _ v: Float, edge: Int) -> SIMD3<Float> {
                        let top: SIMD3<Float>, outward: SIMD3<Float>, length: Float, clearance: Float
                        if edge == 0 {
                            top = point(col, row, u, 1); outward = [0, 0, 1]; length = top.x
                            clearance = abs(top.x - returnRampX) - aperture - 0.06
                        } else {
                            let right = edge == 1
                            top = point(col, row, right ? 1 : 0, right ? 1 - u : u)
                            outward = [right ? 1 : -1, 0, 0]; length = top.z
                            clearance = right ? abs(top.z - descentRampZ) - aperture - 0.06 : 1
                        }
                        let fade = min(1, max(0, clearance) * 3.5)
                        let billow = 0.070 + 0.053 * sin(5.1 * length + 0.5 * v) + 0.029 * cos(10.3 * length - 1.6 * v)
                        let drop = 0.54 + 0.13 * sin(3.4 * length) + 0.055 * cos(8.7 * length)
                        let turn = sin(.pi * 0.5 * v)
                        let reach = (0.015 + fade * (0.105 + v * billow)) * turn
                        return top + outward * reach - [0, v * v * (0.02 + fade * drop), 0]
                    }
                    if row == 7 { grid(16, 6) { drape($0, $1, edge: 0) } }
                    if col == 4 { grid(16, 6) { drape($0, $1, edge: 1) } }
                    if col == 0 { grid(16, 6) { drape($0, $1, edge: 2) } }
                }
            }
            var mesh = MeshDescriptor(name: "Tufted cotton and hanging folds")
            mesh.positions = .init(points); mesh.normals = .init(normals); mesh.textureCoordinates = .init(uv);
            mesh.primitives = .triangles(indices)
            if let surface = try? MeshResource.generate(from: [mesh]) {
                let sewn = ModelEntity(mesh: surface, materials: [quiltCotton(tint)])
                sewn.name = "Padded cotton panels " + String(shade); parent.addChild(sewn)
            }
        }
        var thread = MeshDescriptor(name: "Running stitch in pinched cotton")
        thread.positions = .init(threadPoints); thread.normals = .init(threadNormals);
        thread.primitives = .triangles(threadIndices)
        if let seam = try? MeshResource.generate(from: [thread]) {
            let cotton = HouseholdMaterials.material(kind: .fabric, color: 0xE2BDA7, roughness: 0.91)
            let sewn = ModelEntity(mesh: seam, materials: [cotton])
            sewn.name = "Cotton topstitching"; parent.addChild(sewn)
        }
        return stars
    }

    private struct PaintRandom {
        var seed: UInt32
        mutating func unit() -> CGFloat {
            seed = 1664525 &* seed &+ 1013904223
            return CGFloat(seed >> 8) / 16777216
        }
    }
}
