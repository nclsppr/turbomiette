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

/// Child-made tape and paper share the same coordinate system as the cars.
/// They are almost flush with the real surface and never acquire collisions.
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
    private nonisolated static let ink: UInt32 = 0x11264A

    static func make(track: BreakfastTrack, showRoute: Bool) -> Entity {
        let group = Entity(); group.name = "Shared handmade race decorations"
        var guideBatches: [UInt32: Batch] = [:]
        var cardBatches: [UInt32: Batch] = [:]
        let bedroom = track.id == "unicorn-bedroom", garage = track.id == "garage-workshop"
        let seasonal = track.specialStageID != nil
        let roomColors: [UInt32] = switch track.id {
        case "garage-workshop": [yellow, paper]
        case "unicorn-bedroom": [pink, cyan]
        case "sandbox-square": [0xCB673C, 0x3B9292]
        case "forest-picnic": [0xC35F46, 0xFFE3AA]
        case "christmas-garden": [0xC94251, 0x398771]
        default: [pink, yellow]
        }

        // Young drivers can distinguish a reverse course even though its
        // props share the normal room. All marks use the stage's live route.
        let ribbonColors = seasonal ? [cobalt, yellow] : roomColors
        // Cream paper blends into snow and sand. Reuse the stage ink on
        // these two floors while keeping each room's own tape and cards.
        let darkArrows = seasonal || track.id == "christmas-garden" || track.id == "sandbox-square"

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
            track.forEachTapeMark { points, mark in
                let color = switch mark {
                case .first: ribbonColors[0]
                case .second: ribbonColors[1]
                case .arrow: darkArrows ? cobalt : garage ? yellow : paper
                }
                polygon(points, color: color, lift: mark.lift, flexibleTape: true)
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
                shape([[-0.030,-0.025],[-0.026,-0.031],[0.033,0.026],[0.028,0.030]], 0x447251)
                for i in 0..<3 {
                    let shift = Double(i) * 0.015 - 0.020
                    shape([[shift,shift],[shift-0.017,shift+0.006],[shift-0.020,shift+0.020],[shift-0.004,shift+0.015]], 0x447251)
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
            WorldArt.addRouteGuides(to: group) { addBatches(guideBatches, to: $0) }
        }
        configureShadows(in: group)
        return group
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
