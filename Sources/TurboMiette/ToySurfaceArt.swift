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

    /// Forty gently stuffed panels become three material batches. The raised
    /// center is less than 4 mm high at household scale, between the sewn edges.
    static func quilt(in parent: Entity, center: SIMD3<Float>, colors: [UInt32]) {
        let steps = 10
        let tile = Float(HouseholdScale.world(meters: Double(SurfaceMaterials.Kind.cotton.tileMeters)))
        for (shade, color) in colors.enumerated() {
            var points: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            for row in 0..<8 {
                for col in 0..<5 where (row + col / 2) % 3 == shade {
                    let origin = center + SIMD3<Float>(Float(col - 2) * 1.42, 0.023, Float(row) * 1.38 - 4.86)
                    let start = UInt32(points.count)
                    for z in 0...steps {
                        for x in 0...steps {
                            let u = Float(x) / Float(steps), v = Float(z) / Float(steps)
                            let dome = sin(.pi * u) * sin(.pi * v)
                            let px = origin.x + (u - 0.5) * 1.42, pz = origin.z + (v - 0.5) * 1.38
                            let dy = 0.031 * dome
                            let sx = 0.031 * Float.pi / 1.42 * cos(.pi*u) * sin(.pi*v)
                            let sz = 0.031 * Float.pi / 1.38 * sin(.pi*u) * cos(.pi*v)
                            points.append([px, origin.y + dy, pz]); normals.append(simd_normalize([-sx,1,-sz]))
                            uv.append([px/tile,-pz/tile])
                            if x < steps && z < steps {
                                let a = start + UInt32(z * (steps + 1) + x), b = a + UInt32(steps + 1)
                                indices += [a,b,a + 1,a + 1,b,b + 1]
                            }
                        }
                    }
                }
            }
            var mesh = MeshDescriptor(name: "Quilted cotton upholstery")
            mesh.positions = .init(points); mesh.normals = .init(normals); mesh.textureCoordinates = .init(uv); mesh.primitives = .triangles(indices)
            if let surface = try? MeshResource.generate(from: [mesh]) {
                let panel = ModelEntity(mesh: surface, materials: [SurfaceMaterials.material(.cotton, tint: color)])
                panel.name = "Stitched cotton panels \(shade)"
                parent.addChild(panel)
            }
        }
        // One batch of short, arched stitches. The ends enter the cotton and
        // the raised center catches light from wheel height without a new collider.
        var points: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
        func stitch(x: Float, z: Float, height: Float, alongX: Bool) {
            let origin = center + SIMD3<Float>(x, height, z)
            let axis: SIMD3<Float> = alongX ? [1, 0, 0] : [0, 0, -1]
            let side: SIMD3<Float> = alongX ? [0, 0, 1] : [1, 0, 0]
            let first = UInt32(points.count)
            points += [origin - axis * 0.051, origin + side * 0.0105,
                       origin + [0, 0.010, 0], origin - side * 0.0105, origin + axis * 0.051]
            normals += [[0, 1, 0], simd_normalize(side + [0, 1, 0]), [0, 1, 0],
                        simd_normalize(-side + [0, 1, 0]), [0, 1, 0]]
            for i: UInt32 in [0,1,2, 0,2,3, 1,4,2, 2,4,3] { indices.append(first + i) }
        }
        for row in 0..<8 {
            for col in 0..<5 {
                let x = Float(col - 2) * 1.42, z = Float(row) * 1.38 - 4.86
                for index in 0..<9 {
                    let along = (Float(index) + 0.5) / 9
                    let edge: Float = 0.025
                    let height = 0.026 + 0.031 * sin(Float.pi * edge) * sin(Float.pi * along)
                    stitch(x: x + (along - 0.5) * 1.42, z: z + (edge - 0.5) * 1.38,
                           height: height, alongX: true)
                    stitch(x: x + (edge - 0.5) * 1.42, z: z + (along - 0.5) * 1.38,
                           height: height, alongX: false)
                }
            }
        }
        var thread = MeshDescriptor(name: "Raised running stitches")
        thread.positions = .init(points); thread.normals = .init(normals); thread.primitives = .triangles(indices)
        if let seam = try? MeshResource.generate(from: [thread]) {
            let cotton = HouseholdMaterials.material(kind: .fabric, color: 0xDABEA9, roughness: 0.88)
            let sewn = ModelEntity(mesh: seam, materials: [cotton])
            sewn.name = "Cotton topstitching"
            parent.addChild(sewn)
        }
    }

    private struct PaintRandom {
        var seed: UInt32
        mutating func unit() -> CGFloat {
            seed = 1664525 &* seed &+ 1013904223
            return CGFloat(seed >> 8) / 16777216
        }
    }
}
