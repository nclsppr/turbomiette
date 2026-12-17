import CoreGraphics
import Foundation
import RealityKit
import TurboMietteCore
import simd
#if os(macOS)
import AppKit
private typealias TrackPolishColor = NSColor
#else
import UIKit
private typealias TrackPolishColor = UIColor
#endif

/// Handmade borders and paper share the cars' coordinate system. They are
/// suggestions to the driver and never acquire collisions.
@MainActor
enum TrackArtPolish {
    private struct Batch {
        var positions: [SIMD3<Float>] = []
        var normals: [SIMD3<Float>] = []
        var indices: [UInt32] = []

        mutating func polygon(_ points: [SIMD3<Float>]) {
            guard points.count >= 3 else { return }
            let offset = UInt32(positions.count)
            let cross = simd_cross(points[1] - points[0], points[2] - points[0])
            let normal = simd_length_squared(cross) > 0.000001 ? simd_normalize(cross) : SIMD3<Float>(0, 1, 0)
            positions += points
            normals += Array(repeating: normal.y >= 0 ? normal : -normal, count: points.count)
            for index in 1..<(points.count - 1) {
                if normal.y >= 0 { indices += [offset, offset + UInt32(index), offset + UInt32(index + 1)] }
                else { indices += [offset, offset + UInt32(index + 1), offset + UInt32(index)] }
            }
        }
    }

    private static let pink: UInt32 = 0xFF2FAD
    private static let cyan: UInt32 = 0x0BDDEC
    private static let cobalt: UInt32 = 0x164AD5
    private static let yellow: UInt32 = 0xFFE436
    private static let paper: UInt32 = 0xFFF9E8
    private static var borderMaterials: [RouteBorderStyle: PhysicallyBasedMaterial] = [:]

    static func make(track: BreakfastTrack, showRoute: Bool) -> Entity {
        let group = Entity(); group.name = "Shared handmade race decorations"
        var guideBatches: [UInt32: Batch] = [:]
        var cardBatches: [UInt32: Batch] = [:]
        let bedroom = track.id == "unicorn-bedroom", garage = track.id == "garage-workshop"
        let seasonal = track.specialStageID != nil

        func polygon(_ points: [TMVector], color: UInt32, lift: Double = 0, flexibleTape: Bool = false) {
            let vertices = points.map { track.decorationVertex($0, lift: lift) }
            if bedroom, flexibleTape, let patches = ToySurfaceArt.quiltTape(vertices, lift: 0.004 + Float(lift) * 0.01) {
                for patch in patches { guideBatches[color, default: Batch()].polygon(patch) }
            } else if flexibleTape {
                guideBatches[color, default: Batch()].polygon(vertices)
            } else {
                cardBatches[color, default: Batch()].polygon(vertices)
            }
        }

        if showRoute {
            // Cream paper blends into snow and sand. Use stage ink there.
            let darkArrows = seasonal || track.id == "christmas-garden" || track.id == "sandbox-square"
            let color = darkArrows ? cobalt : garage ? yellow : paper
            track.forEachRouteArrow { points in
                polygon(points, color: color, lift: TapeMark.arrow.lift, flexibleTape: true)
            }
        }

        track.forEachRaceCard { card in
            card.forEachPatch { points, layer in
                let color = switch layer {
                case .paper: paper
                case .tab: seasonal || garage ? yellow : bedroom ? cyan : pink
                case .chevron: cobalt
                }
                polygon(points, color: color, lift: layer.lift)
            }
            guard !seasonal else { return }
            let local = card.local
            @MainActor func shape(_ points: [SIMD2<Double>], _ color: UInt32 = 0x14254D) {
                polygon(points.map { local($0.x, $0.y) }, color: color, lift: 0.45)
            }
            if bedroom {
                // A five-point star is the bedroom's hand-drawn crest.
                var points: [SIMD2<Double>] = []
                for star in 0..<10 {
                    let angle = Double(star) * .pi / 5
                    let radius = star.isMultiple(of: 2) ? 0.032 : 0.014
                    points.append([sin(angle) * radius, cos(angle) * radius])
                }
                // Each star point is a triangle, keeping the concave
                // silhouette correct without a polygon tessellator.
                for star in 0..<10 { shape([[0, 0], points[star], points[(star + 1) % 10]], cobalt) }
            } else if OutdoorArt.Setting(rawValue: track.id) != nil {
                card.forEachOutdoorPrint(on: track) { vertices in
                    cardBatches[0x447251, default: Batch()].polygon(vertices)
                }
            } else if garage {
                // Open spanner head, shaft, and ring end as solid strips.
                shape([[-0.031, -0.005], [0.023, -0.005], [0.023, 0.005], [-0.031, 0.005]], cobalt)
                shape([[0.014, -0.005], [0.022, -0.021], [0.037, -0.023], [0.034, -0.014], [0.026, -0.013], [0.022, -0.003]], cobalt)
                shape([[0.014, 0.005], [0.022, 0.021], [0.037, 0.023], [0.034, 0.014], [0.026, 0.013], [0.022, 0.003]], cobalt)
                for ring in 0..<12 {
                    let a = Double(ring) * .pi / 6, b = Double(ring + 1) * .pi / 6
                    shape([[-0.030 + cos(a) * 0.014, sin(a) * 0.014], [-0.030 + cos(b) * 0.014, sin(b) * 0.014],
                           [-0.030 + cos(b) * 0.007, sin(b) * 0.007], [-0.030 + cos(a) * 0.007, sin(a) * 0.007]], cobalt)
                }
            } else {
                // A cereal spoon beside three tiny cornflake marks.
                shape([[-0.034, -0.004], [0.024, -0.004], [0.024, 0.004], [-0.034, 0.004]])
                var spoon: [SIMD2<Double>] = []
                for edge in 0..<16 {
                    let a = Double(edge) * .pi / 8
                    spoon.append([0.026 + cos(a) * 0.013, sin(a) * 0.017])
                }
                shape(spoon, pink)
                for grain in 0..<3 {
                    let x = Double(grain) * 0.019 - 0.024
                    shape([[x, 0.020], [x + 0.006, 0.028], [x - 0.002, 0.035], [x - 0.008, 0.027]], yellow)
                }
            }
        }

        addBatches(cardBatches, to: group)
        if showRoute {
            WorldArt.addRouteGuides(to: group) { guides in
                addBatches(guideBatches, to: guides)
                // The browser sweeps the active route at runtime, including
                // reversed stages that share a room with an ordinary circuit.
                #if !WEB_ASSET_EXPORT
                addBorder(track, to: guides)
                #endif
            }
        }
        configureShadows(in: group)
        return group
    }

    /// One indexed mesh for both verges. Adjacent spans share a section for
    /// smooth lighting, with a fresh ring after each gap or cut straw.
    private static func addBorder(_ track: BreakfastTrack, to parent: Entity) {
        let style = track.borderStyle
        let profile = style.profile
        let furrow = style == .sand || style == .earth || style == .snow
        let count = profile.rows.count
        var positions: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
        var length: Float = 0
        func section(_ sample: RouteBorderPoint) {
            // Follow ramp crossfall. On the bed the cord rests on the crests
            // of the quilt and spans its narrow seams, unlike flat stickers.
            let center = track.decorationVertex(sample.center)
            let across = track.decorationVertex(sample.position(1)) - center
            let palette: Float = sample.piece.isMultiple(of: 2) ? 0 : 0.5
            for (i, row) in profile.rows.enumerated() {
                var height = row.y
                if furrow && height > 0 {
                    height *= 1 + 0.30 * sin(7 * center.x + 5.3 * center.z + 3 * row.x)
                }
                positions.append(center + across * row.x + [0, height, 0])
                uv.append([palette + (Float(i) + 0.5) / Float(count * 2), length])
            }
        }
        var previousPiece: Int?
        track.forEachRouteBorder { a, b in
            // A complete loop has no exposed ends, but still needs a ring
            // at its first sample and a separate one for the opposite side.
            if a.piece != previousPiece { length = 0; section(a) }
            previousPiece = b.piece
            let start = UInt32(positions.count - count)
            let distance = simd_distance(track.decorationVertex(a.center), track.decorationVertex(b.center))
            length += style == .straw ? 1 : distance / (style == .yarn ? 0.42 : 0.64)
            section(b)
            for i in 0..<UInt32(count - 1) {
                let p = start + i, q = p + UInt32(count)
                indices += [p, q, q + 1, p, q + 1, p + 1]
            }
        }
        guard !indices.isEmpty else { return }
        let name = "Handmade \(track.borderStyle) borders"
        var descriptor = MeshDescriptor(name: name)
        descriptor.positions = .init(positions)
        descriptor.textureCoordinates = .init(uv)
        descriptor.primitives = .triangles(indices)
        guard let mesh = try? MeshResource.generate(from: [descriptor]) else { return }
        let border = ModelEntity(mesh: mesh, materials: [borderMaterial(style)])
        border.name = name
        parent.addChild(border)
    }

    /// Two palettes side by side, repeating lengthwise. Pack the grain and
    /// soft edges into the same small texture so both sides share one draw.
    private static func borderMaterial(_ style: RouteBorderStyle) -> PhysicallyBasedMaterial {
        if let material = borderMaterials[style] { return material }
        let profile = style.profile
        let rows = profile.rows, width = rows.count * 8, height = 128
        let round = style == .straw || style == .yarn
        var material = PhysicallyBasedMaterial()
        material.roughness = .init(floatLiteral: profile.roughness)
        if round { material.faceCulling = .none }
        let ink = rows[rows.count / 2].color
        material.baseColor.tint = TrackPolishColor(red: CGFloat(ink >> 16) / 255,
            green: CGFloat((ink >> 8) & 255) / 255, blue: CGFloat(ink & 255) / 255, alpha: 1)
        guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
            bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let bytes = context.data?.assumingMemoryBound(to: UInt8.self) else { return material }
        func fade(_ edge: Float, from start: Float, to end: Float = 1) -> Float {
            let t = min(1, max(0, (edge - start) / (end - start)))
            return 1 - t * t * (3 - 2 * t)
        }
        var seed: UInt32 = 127
        for x in 0..<width {
            let column = (Float(x % (width / 2)) + 0.5) / 4 - 0.5
            let r = min(Float(rows.count - 1), max(0, column))
            let a = rows[Int(r)], b = rows[min(rows.count - 1, Int(r) + 1)]
            func rgb(_ row: RouteBorderVertex) -> SIMD3<Float> {
                let c = x < width / 2 ? row.color : row.alternateColor
                return [Float(c >> 16), Float((c >> 8) & 255), Float(c & 255)]
            }
            let f = r - floor(r)
            let tint = rgb(a) + (rgb(b) - rgb(a)) * f
            let across = a.x + (b.x - a.x) * f
            let v = round ? r / Float(rows.count - 1) : 0.5 + 0.5 * across
            for y in 0..<height {
                let u = (Float(y) + 0.5) / Float(height)
                seed = 1664525 &* seed &+ 1013904223
                let noise = Float(seed) / Float(UInt32.max)
                var light: Float = 1, alpha: Float = 1
                switch style {
                case .straw:
                    if (9..<21).contains(y) { light = [0.67, 0.92, 1][y % 3] }
                case .yarn:
                    let twist = 0.5 + 0.5 * cos(2 * .pi * (5 * u + 3 * v))
                    light = 0.99 - 0.29 * twist * twist * twist - 0.11 * noise
                case .chalk:
                    let dust = noise * (0.5 + 0.5 * sin(29 * v + sin(u * 2 * .pi)))
                    let skip = cos(2 * .pi * (8 * u + v)) * sin(2 * .pi * (3 * u - 4 * v))
                    light = 1 - 0.39 * dust
                    alpha = fade(abs(across) + 0.25 * skip + 0.5 * (noise - 0.5), from: 0.36) * (1 - 0.8 * dust)
                case .sand, .earth, .snow:
                    let grit: Float = style == .snow ? 0.11 : style == .sand ? 0.26 : 0.36
                    let drift = 0.11 * sin(6 * .pi * u + 10 * v) + 0.21 * (noise - 0.5)
                    light = 1 - grit * (0.3 + abs(across)) * noise * noise
                    if style == .snow {
                        let pressure = 0.5 + 0.5 * sin(2 * .pi * u + 3 * v)
                        light -= 0.18 * pressure * fade(abs(across), from: 0.15, to: 0.55)
                    }
                    alpha = fade(abs(across) * (1 + drift), from: 0.48)
                }
                let color = tint * (sqrt(light) * alpha)
                let i = (y * width + x) * 4
                bytes[i] = UInt8(color.x); bytes[i + 1] = UInt8(color.y)
                bytes[i + 2] = UInt8(color.z); bytes[i + 3] = UInt8(255 * alpha)
            }
        }
        guard let image = context.makeImage(), let texture = try? artTexture(image: image, withName: "Border \(style.rawValue)",
            options: .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)) else { return material }
        var sampler = MaterialParameters.Texture.Sampler()
        sampler.modify {
            $0.tAddressMode = .repeat
            $0.maxAnisotropy = 4
        }
        material.baseColor = .init(tint: .white, texture: .init(texture, sampler: sampler))
        if !round { material.blending = .transparent(opacity: .init(floatLiteral: 1)) }
        borderMaterials[style] = material
        return material
    }

    private static func addBatches(_ batches: [UInt32: Batch], to parent: Entity) {
        for color in batches.keys.sorted() {
            guard let batch = batches[color], !batch.indices.isEmpty else { continue }
            var descriptor = MeshDescriptor(name: "Batched handmade decorations \(color)")
            descriptor.positions = MeshBuffers.Positions(batch.positions)
            descriptor.normals = MeshBuffers.Normals(batch.normals)
            descriptor.primitives = .triangles(batch.indices)
            guard let mesh = try? MeshResource.generate(from: [descriptor]) else { continue }
            var material = PhysicallyBasedMaterial()
            material.baseColor = .init(tint: TrackPolishColor(red: CGFloat((color >> 16) & 255) / 255,
                green: CGFloat((color >> 8) & 255) / 255, blue: CGFloat(color & 255) / 255, alpha: 1))
            material.roughness = .init(floatLiteral: 0.66)
            material.clearcoat = .init(floatLiteral: 0.10)
            material.faceCulling = .none
            let entity = ModelEntity(mesh: mesh, materials: [material])
            entity.name = "Handmade flat art colour \(String(color, radix: 16))"
            parent.addChild(entity)
        }
    }

    static func configureShadows(in entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(DynamicLightShadowComponent(castsShadow: false))
            entity.components.set(GroundingShadowComponent(castsShadow: false, receivesShadow: true))
        }
        for child in entity.children { configureShadows(in: child) }
    }
}
