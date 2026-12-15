import Foundation
import RealityKit
import TurboMietteCore
#if os(macOS)
import AppKit
private typealias BedroomColor = NSColor
#else
import UIKit
private typealias BedroomColor = UIColor
#endif

/// A raised bed, two continuous ramps and an opaque toy-house tunnel.
/// Every driving surface uses the core layout's dimensions and elevation.
@MainActor
enum BedroomArt {
    private static var meshes: [String: MeshResource] = [:]
    private static let pink: UInt32 = 0xFF28AE
    private static let purple: UInt32 = 0x7947F1
    private static let cyan: UInt32 = 0x0BDDEC
    private static let yellow: UInt32 = 0xFFE337
    private static let white: UInt32 = 0xFFF5FE
    private static let navy: UInt32 = 0x1645C9
    private static let rainbow: [UInt32] = [0xFF28AE, 0xFF8B3E, 0xFFE337, 0x61EAA2, 0x0BDDEC, 0x7947F1]

    static func makeWorld(track: BreakfastTrack, showRoute: Bool = true) -> Entity {
        let world = Entity(); world.name = "Unicorn bedroom with raised bed"
        let w = Float(track.size.x) * 0.01, d = Float(track.size.y) * 0.01
        // The parquet includes the 0.16-unit lip on all four sides.
        let floor = box(world, [w + 0.32, 0.18, d + 0.32], [w / 2, -0.10, -d / 2],
                        0xD2A275, material: .wood, repeats: [8, 12])
        if let parquet = StudioAsset.roomFloor("parquet", clearcoat: 0.24) {
            floor.model?.materials = [parquet]
        }
        // Full-height rear/left walls are the two retained faces of a cutaway
        // 3.4 × 3.8 m room. Their scale makes every die-cast car visibly tiny.
        let wallHeight = Float(UnicornBedroomLayout.wallHeight) * 0.01
        box(world, [w + 0.32, wallHeight, 0.16], [w / 2, wallHeight / 2, -d - 0.08], 0xEACFDF, material: .paper, repeats: [6, 4])
        box(world, [0.16, wallHeight, d + 0.32], [-0.08, wallHeight / 2, -d / 2], 0xE2D7EB, material: .paper, repeats: [6, 4])
        box(world, [w, 0.72, 0.10], [w / 2, 0.36, -d + 0.02], white)
        box(world, [0.10, 0.72, d], [0.02, 0.36, -d / 2], white)
        // A 1.5 × 1.2 m woven rug and real 14 cm floorboards provide scale cues.
        for strip in 0..<25 {
            let x = Float(strip) * 1.12 + 0.40
            box(world, [0.014, 0.003, d], [x, 0.003, -d / 2], 0xB89A86)
            // The last longitudinal seam sits on the lip. No full board
            // starts there, so its end joints would hang in open air.
            guard x < w else { continue }
            for joint in 0..<4 {
                let z = -(Float(joint) * 8.0 + Float(strip % 3) * 2.0 + 1.1)
                if z > -d { box(world, [1.10, 0.003, 0.014], [x + 0.55, 0.003, z], 0xB89A86) }
            }
        }
        let rug = UnicornBedroomLayout.rug
        let width = Float(rug.size.x * 0.01), depth = Float(rug.size.y * 0.01)
        sphere(world, [width, 0.055, depth], point(rug.center, height: 1.5), cyan, material: .fabric, repeats: [15, 12])
        sphere(world, [width - 0.35, 0.057, depth - 0.35], point(rug.center, height: 1.8), pink, material: .fabric, repeats: [15, 12])
            .model?.materials = [SurfaceCraft.material(.terry, repeatCount: [12, 9])]
        for i in 0..<9 {
            let x = Float(i) * 2.82 + 1.4
            star(world, size: 0.42, position: [x, 9.0 + Float(i % 3) * 0.85, -d + 0.012], color: rainbow[i % 6])
        }
        makeBed(in: world)
        makeRamp(in: world, zone: UnicornBedroomLayout.downhill)
        makeRamp(in: world, zone: UnicornBedroomLayout.uphill)
        for (index, obstacle) in track.obstacles.enumerated() {
            if obstacle.kind == .bedRail { makeRail(in: world, obstacle: obstacle, track: track); continue }
            if obstacle.kind == .dollHouseWall || obstacle.id == "bedroom-wardrobe" { continue }
            if obstacle.kind == .plush, let toy = StudioAsset.instantiate("plush") {
                toy.name = obstacle.id
                toy.scale = SIMD3(repeating: Float(obstacle.size.x) / 30)
                toy.position = point(obstacle.center, height: track.elevation(at: obstacle.center))
                toy.orientation = simd_quatf(angle: Float(obstacle.rotation), axis: [0, 1, 0])
                let pose: SIMD3<Float> = obstacle.id == "bed-unicorn" ? [0.12, 0.21, -0.14] : [-0.05, -0.12, 0.08]
                toy.findEntity(named: "Head")?.orientation = simd_quatf(angle: pose.x, axis: [1, 0, 0])
                    * simd_quatf(angle: pose.y, axis: [0, 1, 0]) * simd_quatf(angle: pose.z, axis: [0, 0, 1])
                world.addChild(toy)
                continue
            }
            let width = Float(obstacle.size.x) * 0.01
            let depth = Float(obstacle.size.y) * 0.01
            let toy = makeToy(kind: obstacle.kind, tint: rainbow[index % rainbow.count], depthRatio: depth / width)
            toy.name = obstacle.id
            toy.scale = [width, width * (obstacle.kind == .plush ? 0.85 : 1), obstacle.kind == .bookStack ? width : depth]
            toy.position = point(obstacle.center, height: track.elevation(at: obstacle.center))
            toy.orientation = simd_quatf(angle: Float(obstacle.rotation), axis: [0, 1, 0]); world.addChild(toy)
            if obstacle.id == "rainbow-toy-chest", let train = StudioAsset.instantiate("nursery") {
                train.position = toy.position + [0, 0.641 * width, 0]
                train.orientation = toy.orientation
                train.scale = SIMD3(repeating: Float(HouseholdScale.world(meters: 1)))
                world.addChild(train)
            }
        }
        StudioAsset.addDetails("bedroom-details", to: world)
        StudioAsset.addDetails("rails", to: world)
        makeHouse(in: world)
        addRoomDetails(in: world)
        addLivedInDetails(in: world)
        if showRoute { WorldArt.addRouteGuides(to: world) { addRoute(in: $0, track: track) } }
        let marker = Entity(); marker.name = "Bedroom under-roof indicator"; marker.isEnabled = false
        for i in 0..<10 {
            let angle = Float(i) * .pi / 5
            sphere(marker, [0.062, 0.025, 0.062], [cos(angle) * 0.30, 0, sin(angle) * 0.30], i % 2 == 0 ? white : yellow)
        }
        world.addChild(marker)
        return world
    }

    static func framing(aspect: Float) -> (scale: Float, target: SIMD3<Float>, offset: SIMD3<Float>) {
        // The entire 2 m mattress remains visible behind the playable foot.
        (max(24.0, 23.2 / max(0.5, aspect)), [13.8, 6.1, -15.5], [7.5, 35, 23])
    }

    static func updateIndicator(_ marker: Entity, at position: TMVector, active: Bool) {
        let layout = UnicornBedroomLayout.self
        marker.isEnabled = active && layout.isUnderProjectedRoof(position)
        let height = layout.roofHeight + HouseholdScale.core(meters: 0.025)
        // Compensate for projection: the ring is drawn above the opaque roof,
        // yet stays aligned with the hidden car's screen position.
        let markerPosition = position - TMVector(x: 0, y: height * tan(Double.pi / 12))
        marker.position = point(markerPosition, height: height)
    }

    private static func makeBed(in world: Entity) {
        let bed = UnicornBedroomLayout.bed
        let center = point(bed.center, height: bed.startHeight)
        let width = Float(bed.size.x) * 0.01, depth = Float(bed.size.y) * 0.01
        let frameBottom = Float(UnicornBedroomLayout.bedFrameBottom) * 0.01
        let frameTop = Float(UnicornBedroomLayout.bedFrameTop) * 0.01
        let mattressThickness = Float(UnicornBedroomLayout.mattressThickness) * 0.01
        box(world, [width + 0.24, frameTop - frameBottom, depth + 0.24],
            [center.x, (frameTop + frameBottom) / 2, center.z], navy, material: .wood, repeats: [3, 6]).name = "90 × 200 cm cobalt bed frame"
        let quiltDepth: Float = 11.2
        let recess: Float = 0.15
        box(world, [width, mattressThickness - recess, depth], center + [0, -(mattressThickness + recess)/2, 0],
            white, material: .fabric, repeats: [9,20]).name = "Mattress under compressed cotton"
        box(world, [width, recess, depth-quiltDepth], center + [0,-recess/2,-quiltDepth/2],
            white, material: .fabric, repeats: [9,6]).name = "Exposed mattress at pillow"
        // Four 6 cm square legs meet the underside of the wooden bed frame.
        for x: Float in [-width / 2 + 0.30, width / 2 - 0.30] {
            for z: Float in [-depth / 2 + 0.30, depth / 2 - 0.30] {
                box(world, [0.48, frameBottom + 0.10, 0.48],
                    [center.x + x, (frameBottom + 0.10) / 2, center.z + z], navy, material: .wood)
            }
        }
        // The headboard is at the head, with a real pillow in front of it.
        box(world, [width + 0.26, 4.45, 0.24], [center.x, 4.65, center.z - depth / 2 - 0.12], navy)
        for i in 0..<5 {
            star(world, size: 0.38, position: [center.x + Float(i - 2) * 1.08, 5.98, center.z - depth / 2 + 0.025], color: rainbow[i])
        }
        box(world, [width + 0.26, 0.54, 0.24], [center.x, 3.14, center.z + depth / 2 + 0.10], navy)
        let quiltCenter = point(HouseholdScale.point(x: 0.65, y: 2.35), height: bed.startHeight)
        let appliquePositions = ToySurfaceArt.quilt(in: world, center: quiltCenter, colors: [pink, cyan, navy])
        for position in appliquePositions {
            star(world, size: 0.27, position: position, color: 0xFFEAB2, normal: [0, 1, 0])
        }
    }

    private static func makeRamp(in world: Entity, zone: TrackElevationZone) {
        let start = zone.center + TMVector(x: -zone.size.x / 2, y: 0).rotated(by: zone.rotation)
        let end = zone.center + TMVector(x: zone.size.x / 2, y: 0).rotated(by: zone.rotation)
        let halfWidth = TMVector(x: 0, y: zone.size.y / 2).rotated(by: zone.rotation)
        let s = point(start, height: zone.startHeight), e = point(end, height: zone.endHeight)
        let across = point(halfWidth, height: 0)
        for stripe in 0..<6 {
            let a = Float(stripe) / 3 - 1, b = Float(stripe + 1) / 3 - 1
            quad(world, [s + across * a, e + across * a, e + across * b, s + across * b], color: rainbow[stripe], name: zone.id + "-stripe-\(stripe)")
        }
        for side: Float in [-1, 1] {
            let topStart = s + across * side, topEnd = e + across * side
            quad(world, [topStart, topStart - [0, 0.20, 0], topEnd - [0, 0.20, 0], topEnd], color: purple, name: zone.id + "-edge-\(side)")
        }
        for fraction: Float in [0.16, 0.48, 0.78] {
            let support = s + (e - s) * fraction
            if support.y > 0.35 {
                for side: Float in [-0.8, 0.8] {
                    let pos = support + across * side
                    box(world, [0.16, pos.y - 0.13, 0.16], [pos.x, (pos.y - 0.13) / 2, pos.z], white)
                }
            }
        }
    }

    private static func makeRail(in world: Entity, obstacle: TrackObstacle, track: BreakfastTrack) {
        let alongX = obstacle.size.x > obstacle.size.y
        let half = (alongX ? TMVector(x: obstacle.size.x / 2, y: 0) : TMVector(x: 0, y: obstacle.size.y / 2)).rotated(by: obstacle.rotation)
        let first = obstacle.center - half, last = obstacle.center + half
        func elevation(_ p: TMVector) -> Double {
            if obstacle.id.hasPrefix("descent-") { return UnicornBedroomLayout.downhill.elevation(at: p) }
            if obstacle.id.hasPrefix("return-") { return UnicornBedroomLayout.uphill.elevation(at: p) }
            return UnicornBedroomLayout.bed.startHeight
        }
        let a = point(first, height: elevation(first)) + [0, 0.22, 0]
        let b = point(last, height: elevation(last)) + [0, 0.22, 0]
        rod(world, a, b, 0.09, yellow)
        for t: Float in [0, 0.25, 0.5, 0.75, 1] {
            let pos = a + (b - a) * t
            rod(world, pos - [0, 0.22, 0], pos + [0, 0.03, 0], 0.055, white)
        }
    }

    private static func makeHouse(in world: Entity) {
        let layout = UnicornBedroomLayout.self
        let c = point(layout.houseCenter, height: 0)
        let halfX = Float(layout.houseSize.x) * 0.005, halfZ = Float(layout.houseSize.y) * 0.005
        let halfPassage = Float(layout.passageWidth) * 0.005
        let eave = Float(layout.houseEaveHeight) * 0.01
        let gateHeight = Float(layout.passageHeight) * 0.01
        let roomWidth = halfX - halfPassage
        let roomCenter = halfPassage + roomWidth / 2
        let overhang = Float(layout.roofOverhang) * 0.01
        let wall: Float = 0.075
        for side: Float in [-1, 1] {
            let x = side * roomCenter
            let roomColor: UInt32 = side < 0 ? pink : cyan
            // Toy plywood rooms: 23 cm on either side of a genuine 14 cm tunnel.
            box(world, [roomWidth, 0.065, halfZ * 2], c + [x, 0.033, 0], roomColor)
            box(world, [wall, eave, halfZ * 2], c + [side * (halfX - wall / 2), eave / 2, 0], roomColor)
            box(world, [wall, eave, halfZ * 2], c + [side * (halfPassage + wall / 2), eave / 2, 0], roomColor)
            box(world, [roomWidth, 0.055, halfZ * 2], c + [x, eave * 0.49, 0], white)
            for front: Float in [-1, 1] {
                box(world, [roomWidth, eave, wall], c + [x, eave / 2, front * (halfZ - wall / 2)], roomColor)
                for floor in 0..<2 {
                    let y = 0.84 + Float(floor) * 1.68
                    box(world, [0.91, 1.00, 0.05], c + [x, y, front * (halfZ + 0.015)], white)
                    box(world, [0.72, 0.80, 0.055], c + [x, y, front * (halfZ + 0.045)], navy)
                    box(world, [0.055, 0.81, 0.065], c + [x, y, front * (halfZ + 0.07)], white)
                    box(world, [0.74, 0.055, 0.065], c + [x, y, front * (halfZ + 0.07)], white)
                    box(world, [1.00, 0.075, 0.16], c + [x, y - 0.51, front * (halfZ + 0.075)], yellow)
                }
            }
        }
        for front: Float in [-1, 1] {
            // This lintel starts 18 cm above the floor; the car is only 3–5 cm high.
            box(world, [halfPassage * 2, eave - gateHeight, wall],
                c + [0, gateHeight + (eave - gateHeight) / 2, front * halfZ], cyan)
            box(world, [halfPassage * 2 + 0.15, 0.09, 0.12], c + [0, gateHeight, front * halfZ], yellow)
            // A scalloped theatre valance turns the tunnel into the focal
            // point of the toy house. Even its lowest edge clears the opening.
            let valanceY = gateHeight + 0.19
            box(world, [halfPassage * 2 + 0.20, 0.19, 0.13], c + [0, valanceY + 0.07, front * (halfZ + 0.025)], white)
            for scallop in -3...3 {
                let x = Float(scallop) * halfPassage / 3.6
                sphere(world, [halfPassage * 0.37, 0.19, 0.13], c + [x, valanceY - 0.008, front * (halfZ + 0.065)],
                       scallop.isMultiple(of: 2) ? 0xFFC665 : 0xFFF0C4)
            }
            for side: Float in [-1, 1] {
                box(world, [0.07, gateHeight, 0.12], c + [side * (halfPassage + 0.035), gateHeight / 2, front * halfZ], white)
            }
            star(world, size: 0.43, position: c + [0, eave - 0.59, front * (halfZ + 0.065)], color: pink, normal: [0, 0, front])
        }
        let peak = Float(layout.roofHeight) * 0.01
        let frontZ = c.z + halfZ + overhang, backZ = c.z - halfZ - overhang
        box(world, [halfX * 2, 0.07, halfZ * 2], c + [0, eave - 0.035, 0], navy)
        for side: Float in [-1, 1] {
            quad(world, [[c.x, peak, frontZ], [c.x, peak, backZ],
                         [c.x + side * (halfX + overhang), eave, backZ],
                         [c.x + side * (halfX + overhang), eave, frontZ]],
                 color: side < 0 ? 0xA46A9F : 0xB975AE, name: "Opaque dollhouse roof \(side)")
            // Nine shingle rows add tangible detail at the toy's real scale.
            for row in 1..<9 {
                let t = Float(row) / 9
                let x = c.x + side * (halfX + overhang) * t
                let y = peak + (eave - peak) * t + 0.012
                rod(world, [x, y, frontZ], [x, y, backZ], 0.021, 0xD695AD)
                for column in 0..<6 {
                    let seam = (Float(column) + (row.isMultiple(of: 2) ? 0.35 : 0.8)) / 6
                    let z = backZ + (frontZ - backZ) * seam
                    let stepX = side * (halfX + overhang) / 9
                    rod(world, [x,y,z], [x-stepX,y+(peak-eave)/9,z], 0.010, 0x9C6D9E)
                }
            }
            rod(world, [c.x, peak + 0.02, frontZ], [c.x + side * (halfX + overhang), eave + 0.02, frontZ], 0.035, white)
        }
        rod(world, [c.x, peak + 0.015, frontZ], [c.x, peak + 0.015, backZ], 0.035, white)
        for front: Float in [-1, 1] {
            let gateway = c + [0, 0.02, front * (halfZ + 0.24)]
            for i in 0..<5 {
                box(world, [0.12, 0.008, 0.15], gateway + [Float(i - 2) * 0.19, 0, 0], i % 2 == 0 ? white : yellow)
            }
        }
    }

    private static func makeToy(kind: ObstacleKind, tint: UInt32, depthRatio: Float) -> Entity {
        let toy = Entity()
        switch kind {
        case .plush:
            sphere(toy, [0.73, 0.47, 0.59], [-0.03, 0.37, 0], white)
            sphere(toy, [0.27, 0.45, 0.34], [0.22, 0.64, 0], white)
            sphere(toy, [0.38, 0.26, 0.38], [0.33, 0.82, 0], white)
            sphere(toy, [0.26, 0.18, 0.33], [0.46, 0.78, 0], 0xF7D2E4)
            for x: Float in [-0.23, 0.18] { for z: Float in [-0.20, 0.20] {
                sphere(toy, [0.18, 0.25, 0.19], [x, 0.17, z], white)
                sphere(toy, [0.19, 0.10, 0.20], [x, 0.05, z], pink)
            } }
            for side: Float in [-1, 1] {
                sphere(toy, [0.12, 0.24, 0.12], [0.19, 0.98, side * 0.12], white)
                sphere(toy, [0.037, 0.058, 0.025], [0.40, 0.85, side * 0.175], navy)
            }
            cone(toy, radius: 0.065, height: 0.36, position: [0.31, 1.10, 0], color: yellow)
            for i in 0..<6 {
                sphere(toy, [0.20, 0.18, 0.27], [0.15 - Float(i) * 0.07, 0.91 - Float(i) * 0.09, -0.02], rainbow[(i + 3) % 6])
            }
            rod(toy, [-0.32, 0.47, 0], [-0.49, 0.67, 0.04], 0.065, purple)
            sphere(toy, [0.20, 0.24, 0.31], [-0.51, 0.67, 0.05], pink)
        case .pillow:
            sphere(toy, [1.0, 0.14, 0.98], [0, 0.07, 0], white)
            for i in 0..<5 { sphere(toy, [0.27, 0.13, 0.39], [Float(i) * 0.18 - 0.36, 0.09, -0.26], white) }
            for side: Float in [-1, 1] { sphere(toy, [0.045, 0.01, 0.067], [side * 0.17, 0.144, 0.06], navy) }
            star(toy, size: 0.20, position: [0.30, 0.154, -0.01], color: yellow, normal: [0, 1, 0])
        case .bookStack:
            for (i, color) in [pink, cyan, purple].enumerated() {
                let book = Entity()
                book.name = "Picture book \(i + 1)"
                book.position = [Float(i % 2) * 0.05, Float(i) * 0.18, 0]
                // Match the orthogonal axes of the baked Web boxes and the
                // Studio bindings. A non-uniform parent would shear the pages.
                let angle = Float(i - 1) * 0.11
                let c = cos(angle), s = sin(angle)
                book.scale = [hypot(c, depthRatio * s), 1, hypot(s, depthRatio * c)]
                book.orientation = simd_quatf(angle: atan2(depthRatio * s, c), axis: [0, 1, 0])
                toy.addChild(book)
                box(book, [1, 0.18, 0.90], [0, 0.09, 0], color)
                box(book, [0.91, 0.105, 0.87], [0.022, 0.09, 0.008], white)
                box(book, [1.02, 0.035, 0.92], [0, 0.177, 0], color)
            }
            let cover = Entity()
            cover.scale = [1, 1, depthRatio]
            toy.addChild(cover)
            star(cover, size: 0.35, position: [0, 0.56, 0], color: yellow, normal: [0, 1, 0])
        case .toyChest:
            box(toy, [1, 0.49, 0.94], [0, 0.25, 0], purple)
            box(toy, [1.03, 0.15, 0.97], [0, 0.55, 0], pink)
            for i in 0..<6 { box(toy, [0.128, 0.012, 0.90], [Float(i) * 0.147 - 0.365, 0.635, 0], rainbow[i]) }
            box(toy, [0.16, 0.15, 0.033], [0, 0.43, 0.48], yellow)
            star(toy, size: 0.32, position: [-0.28, 0.30, 0.48], color: cyan)
        default:
            box(toy, [0.94, 0.82, 0.94], [0, 0.42, 0], tint)
            box(toy, [0.73, 0.014, 0.73], [0, 0.838, 0], white)
            star(toy, size: 0.49, position: [0, 0.85, 0], color: pink, normal: [0, 1, 0])
            star(toy, size: 0.46, position: [0, 0.45, 0.478], color: yellow)
        }
        let family: HouseholdMaterials.Kind = kind == .plush || kind == .pillow ? .fabric : kind == .bookStack ? .paper : kind == .toyChest ? .wood : .plastic
        if family != .plastic {
            func apply(_ entity: Entity) {
                if let model = entity as? ModelEntity, let material = model.model?.materials.first as? PhysicallyBasedMaterial {
                    // Preserve each toy part's authored tint while changing its
                    // actual surface response from lacquer to cloth/paper/wood.
                    var textured = HouseholdMaterials.material(kind: family, color: 0xFFFFFF, roughness: 0.82,
                        repeatCount: family == .fabric ? [4, 4] : [2, 2])
                    if kind == .plush { textured = SurfaceCraft.material(.velvet, repeatCount: [5, 5]) }
                    textured.baseColor.tint = material.baseColor.tint
                    model.model?.materials = [textured]
                }
                for child in entity.children { apply(child) }
            }
            apply(toy)
        }
        return toy
    }

    private static func addRoomDetails(in world: Entity) {
        let layout = UnicornBedroomLayout.self
        let c = point(layout.wardrobeCenter, height: 0)
        let w = Float(layout.wardrobeSize.x) * 0.01, d = Float(layout.wardrobeSize.y) * 0.01
        let h = Float(layout.wardrobeHeight) * 0.01
        box(world, [w, h, d], c + [0, h / 2, 0], navy).name = "80 × 48 × 180 cm wardrobe"
        for side: Float in [-1, 1] {
            box(world, [w / 2 - 0.10, h - 0.35, 0.09], c + [side * w / 4, h / 2, d / 2 + 0.025], side < 0 ? 0xBC8BBA : 0xCE9AC5, material: .wood)
            rod(world, c + [side * 0.20, h * 0.53, d / 2 + 0.15],
                c + [side * 0.20, h * 0.60, d / 2 + 0.15], 0.035, yellow)
        }
        // A shelf 1.45 m from the floor carries 20–25 cm tall books, not doll books.
        let shelf = Entity(); shelf.position = [5.25, 11.6, -30.05]; world.addChild(shelf)
        box(shelf, [7.4, 0.14, 1.75], .zero, white)
        for side: Float in [-1, 1] {
            rod(shelf, [side * 2.55, -1.40, -0.66], [side * 2.55, -0.10, 0.60], 0.055, 0xDAB99D)
        }
        for i in 0..<7 {
            let book = box(shelf, [0.18 + Float(i % 2) * 0.08, 1.6 + Float(i % 3) * 0.17, 1.20],
                           [Float(i) * 0.28 - 2.4, 0.92, 0], rainbow[i % 6])
            book.orientation = simd_quatf(angle: Float(i % 2) * 0.025, axis: [0, 0, 1])
        }
        sphere(shelf, [1.30, 1.25, 0.80], [1.75, 0.70, 0], 0xFFF0BD)
        star(shelf, size: 0.35, position: [1.75, 0.72, 0.42], color: yellow)
        // A 90 × 110 cm rear window at a normal 95 cm sill height.
        box(world, [7.6, 9.2, 0.16], [21.5, 12.2, -30.30], white)
        box(world, [7.1, 8.7, 0.08], [21.5, 12.2, -30.18], 0xB8D8E3)
        box(world, [0.12, 8.8, 0.14], [21.5, 12.2, -30.10], white)
        box(world, [7.2, 0.12, 0.14], [21.5, 12.2, -30.10], white)
        box(world, [7.8, 0.16, 0.66], [21.5, 7.70, -30.10], white)
        rod(world, [17.0, 17.4, -29.90], [26.0, 17.4, -29.90], 0.045, 0xDAB99D)
        for side: Float in [-1, 1] {
            let cloth = model(world, mesh: SurfaceCraft.curtain(), size: [1.65, 10.45, 0.53],
                              position: [21.5 + side * 3.99, 12.05, -29.74], color: 0xB9578F, kind: .fabric, repeats: [2, 9])
            cloth.name = "Gathered berry curtain"

        }
        // Two ordinary 25 cm dolls and a scattered 22 cm cardigan occupy safe
        // inner corners of the circuit rather than shrinking the room to toys.
        for (x, z) in [(16.2 as Float, -18.0 as Float), (7.7, -4.9)] {
            let doll = Entity(); doll.position = [x, 0, z]; doll.scale = [1.60, 1.60, 1.60]; world.addChild(doll)
            sphere(doll, [0.51, 0.64, 0.44], [0, 0.49, 0], pink)
            sphere(doll, [0.41, 0.42, 0.38], [0, 0.99, 0], 0xDDA37E)
            sphere(doll, [0.45, 0.26, 0.41], [0, 1.12, -0.045], 0x63397D)
            for side: Float in [-1, 1] {
                sphere(doll, [0.20, 0.17, 0.29], [side * 0.16, 0.085, 0.055], yellow)
                sphere(doll, [0.026, 0.038, 0.025], [side * 0.085, 1.0, 0.19], navy)
                rod(doll, [side * 0.23, 0.69, 0], [side * 0.35, 0.42, 0.10], 0.075, 0xDDA37E)
            }
        }
        box(world, [1.8, 0.07, 1.9], [7.3, 0.04, -9.3], 0xE3A6C8, material: .fabric, repeats: [3, 3])
        for side: Float in [-1, 1] {
            let sleeve = box(world, [0.70, 0.07, 1.7], [7.3 + side * 1.1, 0.05, -9.0], 0xE3A6C8, material: .fabric, repeats: [1, 3])
            sleeve.orientation = simd_quatf(angle: side * 0.4, axis: [0, 1, 0])
        }
        for i in 0..<12 {
            star(world, size: 0.16, position: [15.4 + Float(i % 4) * 0.56, 0.04, -19.0 - Float(i / 4) * 0.46], color: rainbow[i % 6], normal: [0, 1, 0])
        }
    }

    /// Wall-mounted keepsakes and nearly flush paper add life without creating
    /// new invisible collisions on the shortcuts. Every accent has an ordinary
    /// household size; the cars retain their pocket-sized scale.
    private static func addLivedInDetails(in world: Entity) {
        let details = Entity(); details.name = "Bedroom lived-in details"; world.addChild(details)

        // The opaque window has a bright outdoor view rather than a grey panel.
        // All clouds stay behind its existing mullions, within the glazing.
        let sky = box(details, [7.08, 8.68, 0.018], [21.5, 12.2, -30.124], 0x72CBEF)
        sky.name = "Bedroom window blue sky"
        sky.model?.materials = [UnlitMaterial(color: BedroomColor(red: 0.45, green: 0.79, blue: 0.94, alpha: 1))]
        for (x, y, width) in [(19.2 as Float, 14.6 as Float, 1.6 as Float), (23.45, 10.7, 2.3), (20.0, 8.8, 1.7)] {
            let cloud = sphere(details, [width, 0.57, 0.025], [x, y, -30.106], white)
            cloud.name = "Bedroom window cloud"
            cloud.model?.materials = [UnlitMaterial(color: BedroomColor(white: 1, alpha: 1))]
            for side: Float in [-1, 1] {
                let puff = sphere(details, [width * 0.44, 0.58, 0.026], [x + side * width * 0.21, y + 0.20, -30.106], white)
                puff.model?.materials = cloud.model?.materials ?? []
            }
        }

        // A broad rainbow print dresses the previously empty side wall.
        box(details, [0.06, 5.1, 4.1], [0.058, 10.6, -18.0], white, material: .paper).name = "Rainbow bedroom print"
        box(details, [0.064, 4.80, 3.80], [0.062, 10.6, -18.0], 0xCBEAE8, material: .paper)
        for index in 0..<6 {
            let arc = model(details, mesh: rainbowBand(index), size: [2.9, 2.9, 2.9],
                position: [0.104, 10.0, -18.0], color: rainbow[index], kind: .paper)
            arc.orientation = simd_quatf(from: [0, 0, 1], to: [1, 0, 0])
        }
        for z: Float in [-19.2, -16.8] {
            sphere(details, [0.08, 0.36, 0.78], [0.14, 10.04, z], white, material: .paper)
        }
        star(details, size: 0.54, position: [0.106, 12.18, -18.0], color: yellow, normal: [1, 0, 0])

        // A single reused pennant mesh and cord: celebration, not extra lights.
        rod(details, [1.1, 18.15, -30.22], [26.0, 18.15, -30.22], 0.018, white)
        for index in 0..<10 {
            let flag = model(details, mesh: pennant(), size: [0.95, 1.25, 1],
                position: [2.0 + Float(index) * 2.55, 18.10, -30.19], color: rainbow[index % 6], kind: .fabric)
            flag.name = "Bedroom fabric pennant"
        }

        // Flat sheets inside the loop, well clear of the bed ramps and gates.
        let drawing = Entity(); drawing.name = "Unfinished star drawing"
        drawing.position = [13.0, 0.035, -12.1]
        drawing.orientation = simd_quatf(angle: -0.18, axis: [0, 1, 0]); details.addChild(drawing)
        box(drawing, [2.90, 0.009, 2.10], .zero, 0xFFF4D9, material: .paper)
        box(drawing, [2.84, 0.008, 2.04], [0.08, 0.008, -0.04], white, material: .paper)
        for (index, tint) in [pink, cyan, yellow].enumerated() {
            star(drawing, size: 0.68, position: [Float(index - 1) * 0.77, 0.022, 0], color: tint, normal: [0, 1, 0])
        }
        for index in 0..<3 {
            let strip = box(drawing, [0.38, 0.006, 0.12], [Float(index - 1) * 0.79, 0.026, -0.90], rainbow[index + 2], material: .paper)
            strip.orientation = simd_quatf(angle: Float(index - 1) * 0.2, axis: [0, 1, 0])
        }

        // Painted inset panels and a keepsake star use the existing wardrobe
        // footprint. No additional furniture obstructs the open floor.
        let wardrobe = point(UnicornBedroomLayout.wardrobeCenter, height: 0)
        for side: Float in [-1, 1] {
            box(details, [2.76, 9.30, 0.014], wardrobe + [side * 1.6, 7.30, 1.994], 0xD6ABDD)
            box(details, [2.75, 0.035, 0.023], wardrobe + [side * 1.6, 11.97, 2.005], 0xF0D9EB)
        }
        star(details, size: 0.64, position: wardrobe + [-1.60, 11.1, 2.015], color: yellow)

        // A low embroidered edge belongs to the rug itself, not the racetrack.
        let edge = model(details, mesh: rugBinding(), size: [1, 1, 1], position: point(UnicornBedroomLayout.rug.center, height: 5), color: 0xF9D0E9,
            kind: .fabric, repeats: [15, 12])
        edge.name = "Woven rug binding"
    }

    private static func rainbowBand(_ band: Int) -> MeshResource {
        mesh("wall-rainbow-band-\(band)") {
            let outer = Float(0.50 - Double(band) * 0.047), inner = outer - 0.042
            var positions: [SIMD3<Float>] = [], indices: [UInt32] = []
            for index in 0...20 {
                let angle = Float(index) * .pi / 20
                positions += [[cos(angle) * outer, sin(angle) * outer, 0], [cos(angle) * inner, sin(angle) * inner, 0]]
                if index < 20 { let i = UInt32(index * 2); indices += [i, i + 2, i + 1, i + 1, i + 2, i + 3] }
            }
            var descriptor = MeshDescriptor(name: "Original rainbow print band")
            descriptor.positions = .init(positions); descriptor.normals = .init(Array(repeating: [0, 0, 1], count: positions.count))
            descriptor.textureCoordinates = .init(positions.map { [$0.x + 0.5, $0.y + 0.5] })
            descriptor.primitives = .triangles(indices); return try! MeshResource.generate(from: [descriptor])
        }
    }

    private static func pennant() -> MeshResource {
        mesh("fabric-pennant") {
            var descriptor = MeshDescriptor(name: "Fabric party pennant")
            descriptor.positions = .init([[-0.5, 0, 0], [0, -0.75, 0], [0.5, 0, 0]])
            descriptor.normals = .init(Array(repeating: [0, 0, 1], count: 3))
            descriptor.textureCoordinates = .init([[0, 1], [0.5, 0], [1, 1]])
            descriptor.primitives = .triangles([0, 1, 2]); return try! MeshResource.generate(from: [descriptor])
        }
    }

    private static func rugBinding() -> MeshResource {
        mesh("woven-rug-binding") {
            var positions: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            for index in 0...80 {
                let angle = Float(index) * .pi / 40
                for inset: Float in [0, 0.12] {
                    let p = SIMD3<Float>(cos(angle) * (5.84 - inset), 0, sin(angle) * (4.64 - inset))
                    positions.append(p); uv.append([p.x / 12 + 0.5, p.z / 9.6 + 0.5])
                }
                if index < 80 { let i = UInt32(index * 2); indices += [i, i + 1, i + 2, i + 1, i + 3, i + 2] }
            }
            var descriptor = MeshDescriptor(name: "Woven rug binding")
            descriptor.positions = .init(positions); descriptor.normals = .init(Array(repeating: [0, 1, 0], count: positions.count))
            descriptor.textureCoordinates = .init(uv); descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
    }

    private static func addRoute(in world: Entity, track: BreakfastTrack) {
        var marks: [UInt32: [[SIMD3<Float>]]] = [:]
        var index = 0
        for i in track.route.indices {
            let start = track.route[i], end = track.route[(i + 1) % track.route.count]
            let delta = end - start, count = max(1, Int(delta.length / 78))
            for j in 0..<count {
                let p = start + delta * ((Double(j) + 0.35) / Double(count))
                if UnicornBedroomLayout.isInsideHouse(p) { continue }
                let tangent = delta.normalized
                let lateral = TMVector(x: -tangent.y, y: tangent.x) * 2.4
                let a = p - tangent * 10, b = p + tangent * 10
                let vertices = [point(a + lateral, height: track.elevation(at: a) + 3), point(b + lateral, height: track.elevation(at: b) + 3),
                                point(b - lateral, height: track.elevation(at: b) + 3), point(a - lateral, height: track.elevation(at: a) + 3)]
                marks[index % 2 == 0 ? navy : white, default: []] += ToySurfaceArt.quiltTape(vertices, lift: 0.006) ?? [vertices]
                index += 1
            }
        }
        for (color, faces) in marks {
            polygons(world, faces, color: color, name: "Bedroom tape route \(color)")
        }
    }

    private static func point(_ p: TMVector, height: Double) -> SIMD3<Float> { [Float(p.x) * 0.01, Float(height) * 0.01, -Float(p.y) * 0.01] }

    private static func star(_ parent: Entity, size: Float, position: SIMD3<Float>, color: UInt32, normal: SIMD3<Float> = [0, 0, 1]) {
        let resource = mesh("five-point-star") {
            var vertices: [SIMD3<Float>] = [[0, 0, 0]], indices: [UInt32] = []
            for i in 0..<10 {
                let angle = Float(i) * .pi / 5 + .pi / 2, radius: Float = i % 2 == 0 ? 0.5 : 0.22
                vertices.append([cos(angle) * radius, sin(angle) * radius, 0])
            }
            for i in 0..<10 { indices += [0, UInt32(i + 1), UInt32((i + 1) % 10 + 1)] }
            var descriptor = MeshDescriptor(name: "Original five-point toy star")
            descriptor.positions = MeshBuffers.Positions(vertices); descriptor.normals = MeshBuffers.Normals(Array(repeating: [0, 0, 1], count: vertices.count))
            descriptor.primitives = .triangles(indices); return try! MeshResource.generate(from: [descriptor])
        }
        let entity = model(parent, mesh: resource, size: [size, size, size], position: position, color: color)
        entity.orientation = simd_quatf(from: [0, 0, 1], to: normal)
    }

    private static func cone(_ parent: Entity, radius: Float, height: Float, position: SIMD3<Float>, color: UInt32) {
        let resource = mesh("unicorn-horn") {
            var vertices: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            for i in 0..<18 {
                let a = Float(i) * .pi / 9, b = Float(i + 1) * .pi / 9
                let index = UInt32(vertices.count)
                vertices += [[cos(a), -0.5, sin(a)], [0, 0.5, 0], [cos(b), -0.5, sin(b)]]
                let normal = simd_normalize(SIMD3<Float>(cos((a + b) / 2), 0.7, sin((a + b) / 2)))
                normals += [normal, normal, normal]; indices += [index, index + 1, index + 2]
            }
            var descriptor = MeshDescriptor(name: "Unicorn horn")
            descriptor.positions = MeshBuffers.Positions(vertices); descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices); return try! MeshResource.generate(from: [descriptor])
        }
        _ = model(parent, mesh: resource, size: [radius, height, radius], position: position, color: color)
    }

    private static func quad(_ parent: Entity, _ vertices: [SIMD3<Float>], color: UInt32, name: String) {
        polygons(parent, [vertices], color: color, name: name)
    }

    private static func polygons(_ parent: Entity, _ faces: [[SIMD3<Float>]], color: UInt32, name: String) {
        let resource = mesh(name) {
            var vertices: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            for face in faces {
                let base = UInt32(vertices.count)
                let cross = simd_cross(face[1] - face[0], face[2] - face[0])
                let n: SIMD3<Float> = simd_length_squared(cross) > 1e-12 ? simd_normalize(cross) : [0, 1, 0]
                vertices += face
                normals += Array(repeating: n.y >= 0 ? n : -n, count: face.count)
                if face.count == 4 {
                    uv += [[0, 0], [1, 0], [1, 1], [0, 1]]
                } else {
                    // The repeating plastic map is periodic. Store only its local
                    // period so the GLB retains precision across the whole room.
                    let tile = SIMD2<Float>(floor(face[0].x), floor(face[0].z))
                    uv += face.map { SIMD2<Float>($0.x, $0.z) - tile }
                }
                for i in 1..<(face.count - 1) {
                    let a = base + UInt32(i), b = a + 1
                    indices += n.y >= 0 ? [base, a, b] : [base, b, a]
                }
            }
            var descriptor = MeshDescriptor(name: name)
            descriptor.positions = .init(vertices); descriptor.normals = .init(normals); descriptor.textureCoordinates = .init(uv)
            descriptor.primitives = .triangles(indices); return try! MeshResource.generate(from: [descriptor])
        }
        _ = model(parent, mesh: resource, size: [1, 1, 1], position: .zero, color: color)
    }

    @discardableResult
    private static func box(_ parent: Entity, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ color: UInt32,
                            material: HouseholdMaterials.Kind = .plastic, repeats: SIMD2<Float> = [1, 1]) -> ModelEntity {
        model(parent, mesh: mesh("box") { .generateBox(size: 1, cornerRadius: 0.025) }, size: size, position: position, color: color, kind: material, repeats: repeats)
    }
    @discardableResult
    private static func sphere(_ parent: Entity, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ color: UInt32,
                               material: HouseholdMaterials.Kind = .plastic, repeats: SIMD2<Float> = [1, 1]) -> ModelEntity {
        model(parent, mesh: mesh("sphere") { .generateSphere(radius: 0.5) }, size: size, position: position, color: color, kind: material, repeats: repeats)
    }
    @discardableResult
    private static func cylinder(_ parent: Entity, _ radius: Float, _ height: Float, _ position: SIMD3<Float>, _ color: UInt32) -> ModelEntity {
        model(parent, mesh: mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) }, size: [radius * 2, height, radius * 2], position: position, color: color)
    }
    @discardableResult
    private static func rod(_ parent: Entity, _ start: SIMD3<Float>, _ end: SIMD3<Float>, _ radius: Float, _ color: UInt32) -> ModelEntity {
        let delta = end - start
        let part = cylinder(parent, radius, simd_length(delta), (start + end) / 2, color)
        part.orientation = simd_quatf(from: [0, 1, 0], to: simd_normalize(delta))
        return part
    }
    private static func model(_ parent: Entity, mesh: MeshResource, size: SIMD3<Float>, position: SIMD3<Float>, color: UInt32,
                              kind: HouseholdMaterials.Kind = .plastic, repeats: SIMD2<Float> = [1, 1]) -> ModelEntity {
        let roughness: Float = kind == .fabric ? 0.88 : kind == .wood ? 0.67 : kind == .paper ? 0.79 : 0.32
        let material = HouseholdMaterials.material(kind: kind, color: color, roughness: roughness, repeatCount: repeats)
        let entity = ModelEntity(mesh: mesh, materials: [material]); entity.scale = size; entity.position = position
        parent.addChild(entity); return entity
    }
    private static func mesh(_ name: String, create: () -> MeshResource) -> MeshResource {
        if let cached = meshes[name] { return cached }
        let result = create(); meshes[name] = result; return result
    }
}
