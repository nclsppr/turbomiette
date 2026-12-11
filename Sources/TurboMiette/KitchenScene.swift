import CoreGraphics
import Foundation
import RealityKit
import TurboMietteCore
#if os(macOS)
import AppKit
private typealias KitchenColor = NSColor
#else
import UIKit
private typealias KitchenColor = UIColor
#endif

/// Decorative movement stays separate from the authoritative race simulation.
private struct KitchenMotion: Component {
    enum Kind { case fan, clock, jamDrop }
    let kind: Kind
    let phase: Float
}

/// Shared by the native preview and the offscreen camera evidence.
enum KitchenFraming {
    static func showcase(overview: Bool, aspect: Float) -> (scale: Float, target: SIMD3<Float>, offset: SIMD3<Float>) {
        if overview {
            return (max(22.0, 34.5 / max(0.5, aspect)), [9.6, 2.6, -9.2], [6, 35, 31])
        }
        return (max(9.2, 16.0 / max(0.5, aspect)), [9.6, 0, -4.4], [3, 19, 13])
    }
}

@MainActor
final class KitchenAmbience {
    private struct Part {
        let entity: Entity
        let motion: KitchenMotion
        let position: SIMD3<Float>
        let orientation: simd_quatf
        let scale: SIMD3<Float>
    }
    var paused = false
    var reduceMotion = false
    private var elapsed: Float = 0
    private var parts: [Part] = []

    init(root: Entity) {
        func collect(_ entity: Entity) {
            if let motion = entity.components[KitchenMotion.self] {
                parts.append(Part(entity: entity, motion: motion, position: entity.position,
                                  orientation: entity.orientation, scale: entity.scale))
            }
            for child in entity.children { collect(child) }
        }
        collect(root)
    }

    /// Constant-size updates: no entity creation, allocations or scene searches.
    func update(dt: Double) {
        guard !paused else { return }
        if !reduceMotion { elapsed += Float(min(max(0, dt), 0.1)) }
        for part in parts {
            let entity = part.entity
            if reduceMotion {
                entity.position = part.position
                entity.orientation = part.orientation
                entity.scale = part.scale
                entity.isEnabled = part.motion.kind != .jamDrop
                continue
            }
            entity.isEnabled = true
            switch part.motion.kind {
            case .fan:
                entity.orientation = part.orientation * simd_quatf(angle: elapsed * 2.8, axis: [0, 0, 1])
            case .clock:
                entity.orientation = part.orientation * simd_quatf(angle: -elapsed * 0.7, axis: [0, 0, 1])
            case .jamDrop:
                let fraction = (elapsed * 0.52 + part.motion.phase).truncatingRemainder(dividingBy: 1)
                entity.position = part.position + [0, -0.070 * fraction * fraction, -0.020 * fraction]
                entity.scale = part.scale * [0.86, 1 + fraction * 0.65, 0.86]
                entity.isEnabled = fraction < 0.9
            }
        }
    }
}

/// Real furniture surrounds the tabletop. It has no collision components.
@MainActor
enum KitchenArt {
    private static var meshes: [String: MeshResource] = [:]
    private static var materials: [UInt32: PhysicallyBasedMaterial] = [:]
    private static var gardenWindow: PhysicallyBasedMaterial?
    private static let cyan: UInt32 = 0x19D9F4
    private static let pink: UInt32 = 0xFF2FA8
    private static let yellow: UInt32 = 0xFFE43B
    private static let navy: UInt32 = 0x123579
    private static let white: UInt32 = 0xEEF9FF

    static func add(to world: Entity, track: BreakfastTrack) {
        let kitchen = Entity(); kitchen.name = "Human-scale fitted kitchen"
        world.addChild(kitchen)
        let floor = Float(KitchenLayout.floorHeight) * 0.01
        for (index, center) in KitchenLayout.chairCenters.enumerated() {
            let chair = makeChair(color: [yellow, cyan, pink][index % 3])
            chair.position = [Float(center.x) * 0.01, floor, -Float(center.y) * 0.01]
            chair.orientation = simd_quatf(angle: Float(KitchenLayout.chairAngles[index]), axis: [0, 1, 0])
            kitchen.addChild(chair)
        }
        let fridge = makeFridge()
        fridge.position = [Float(KitchenLayout.fridgeCenter.x) * 0.01, floor, -Float(KitchenLayout.fridgeCenter.y) * 0.01]
        kitchen.addChild(fridge)
        let cabinets = makeFittedKitchen()
        cabinets.position = [Float(KitchenLayout.cabinetCenter.x) * 0.01, floor, -Float(KitchenLayout.cabinetCenter.y) * 0.01]
        kitchen.addChild(cabinets)
        let room = Entity(); room.name = "Kitchen walls and human-size window"; room.position.y = floor; kitchen.addChild(room)
        let roomWidth = KitchenLayout.roomMaxX - KitchenLayout.roomMinX
        let roomCenter = (KitchenLayout.roomMaxX + KitchenLayout.roomMinX) / 2
        metricBox(room, [roomWidth, KitchenLayout.roomHeight, 0.075], [roomCenter, KitchenLayout.roomHeight / 2, -KitchenLayout.backWallY - 0.04], 0xEFF5F5, kind: .concrete)
        metricBox(room, [roomWidth, 0.09, 0.025], [roomCenter, 0.045, -KitchenLayout.backWallY + 0.012], 0xF0EADF, kind: .wood)
        // A short wall return gives the room a corner without hiding the race.
        metricBox(room, [0.075, KitchenLayout.roomHeight, 1.05], [KitchenLayout.roomMinX - 0.04, KitchenLayout.roomHeight / 2, -KitchenLayout.backWallY + 0.525], 0xF4F7F2, kind: .concrete)
        // 15 cm ceramic backsplash: a deliberately graphic, three-colour
        // chequerboard behind the blue units, with visible 2 mm grout joints.
        for column in 0..<22 {
            for row in 0..<4 {
                metricBox(room, [0.148, 0.148, 0.012], [-0.325 + Double(column) * 0.15, 0.98 + Double(row) * 0.15, -KitchenLayout.backWallY + 0.01],
                          [0x8CB9BA, 0xF4DEC0, 0xAFD8D1, white][(column / 3 + row) % 4], kind: .ceramic)
            }
        }
        // Above the sink, a 1.10 m window makes the countertop readable as a
        // working kitchen, rather than a line of doll-size coloured boxes.
        metricBox(room, [1.16, 0.91, 0.075], [0.25, 1.90, -KitchenLayout.backWallY + 0.055], 0xFAF6EC, kind: .wood)
        let window = metricBox(room, [1.04, 0.79, 0.020], [0.25, 1.90, -KitchenLayout.backWallY + 0.105], 0x92C7D8, kind: .ceramic)
        window.name = "Kitchen window overlooking a sunlit garden"
        window.model?.materials = [gardenWindowMaterial()]
        metricBox(room, [0.035, 0.81, 0.025], [0.25, 1.90, -KitchenLayout.backWallY + 0.12], 0xFAF6EC, kind: .wood)
        metricBox(room, [1.06, 0.030, 0.025], [0.25, 1.90, -KitchenLayout.backWallY + 0.12], 0xFAF6EC, kind: .wood)
        metricBox(room, [1.26, 0.035, 0.15], [0.25, 1.43, -KitchenLayout.backWallY + 0.09], 0xDDD5BA, kind: .wood)
        let clock = makeClock(); clock.position = [m(2.58), m(1.95), -m(KitchenLayout.backWallY) + 0.14]; room.addChild(clock)
        if let jam = track.hazards.first(where: { $0.kind == .jam }),
           let napkin = track.obstacles.first(where: { $0.kind == .napkin }) {
            addJamStory(to: world, jam: jam, napkin: napkin)
        }
    }

    private static func makeChair(color: UInt32) -> Entity {
        let chair = Entity(); chair.name = "Adult chair: 44 × 43 cm seat, 46 cm seat height, 85 cm back"
        let width = KitchenLayout.chairSeatWidth, depth = KitchenLayout.chairSeatDepth
        metricBox(chair, [width, 0.030, depth], [0, KitchenLayout.chairSeatHeight - 0.044, 0], 0xB99360, kind: .wood)
        metricBox(chair, [width - 0.025, 0.028, depth - 0.025], [0, KitchenLayout.chairSeatHeight - 0.014, -0.005], color, kind: .fabric)
        // The small welt catches the window light around each upholstered seat.
        for side in [-1.0, 1.0] {
            metricBox(chair, [width - 0.040, 0.004, 0.006], [0, KitchenLayout.chairSeatHeight - 0.009, side * (depth / 2 - 0.015) - 0.005], 0xEDDEB9, kind: .fabric)
            metricBox(chair, [0.006, 0.004, depth - 0.040], [side * (width / 2 - 0.015), KitchenLayout.chairSeatHeight - 0.009, -0.005], 0xEDDEB9, kind: .fabric)
        }
        for x in [-width * 0.40, width * 0.40] {
            for z in [-depth * 0.39, depth * 0.39] {
                let leg = rod(chair, [m(x), m(0.435), m(z)], [m(x * 1.05), m(0.0), m(z * 1.10)], m(0.018), 0xB78E5C)
                leg.model?.materials = [HouseholdMaterials.material(kind: .wood, color: 0xB78E5C, roughness: 0.55, repeatCount: [1, 2])]
            }
            let upright = rod(chair, [m(x), m(0.43), m(depth * 0.44)], [m(x), m(KitchenLayout.chairBackHeight - 0.025), m(depth * 0.49)], m(0.017), 0xB78E5C)
            upright.model?.materials = [HouseholdMaterials.material(kind: .wood, color: 0xB78E5C, roughness: 0.55)]
        }
        metricBox(chair, [0.42, 0.16, 0.032], [0, KitchenLayout.chairBackHeight - 0.08, depth * 0.49], 0xC39C67, kind: .wood)
        metricBox(chair, [0.38, 0.025, 0.030], [0, 0.60, depth * 0.46], 0xAE8455, kind: .wood)
        for z in [-0.16, 0.17] { rod(chair, [m(-0.18), m(0.18), m(z)], [m(0.18), m(0.18), m(z)], m(0.010), 0xAD8655) }
        return chair
    }

    /// A single original distant-garden texture supplies the view through the
    /// window. It is scenery, not a painted reflection on a playable surface.
    /// The pane still receives the same PBR room environment as the furniture.
    private static func gardenWindowMaterial() -> PhysicallyBasedMaterial {
        if let gardenWindow { return gardenWindow }
        let width = 384, height = 256
        let space = CGColorSpace(name: CGColorSpace.sRGB)!
        let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        let sky = CGGradient(colorsSpace: space, colors: [CGColor(red: 0.91, green: 0.88, blue: 0.65, alpha: 1),
                                                          CGColor(red: 0.57, green: 0.80, blue: 0.86, alpha: 1),
                                                          CGColor(red: 0.39, green: 0.69, blue: 0.85, alpha: 1)] as CFArray,
                             locations: [0, 0.42, 1])!
        context.drawLinearGradient(sky, start: .zero, end: CGPoint(x: 0, y: height), options: [.drawsAfterEndLocation, .drawsBeforeStartLocation])
        // Soft overlapping foliage, with small gaps that reveal the bright sky.
        // The fixed arithmetic seed keeps the scene identical across devices.
        for index in 0..<48 {
            let x = CGFloat((index * 89 + 17) % 430) - 20
            let y = CGFloat((index * 41 + 9) % 135) - 20
            let radius = CGFloat(20 + index * 13 % 39)
            let warm = CGFloat(index % 5) / 5
            let color = CGColor(red: 0.23 + warm * 0.24, green: 0.38 + warm * 0.19, blue: 0.105 + warm * 0.04, alpha: 1)
            context.setShadow(offset: .zero, blur: 11, color: color)
            context.setFillColor(color)
            context.fillEllipse(in: CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 1.65))
        }
        context.setShadow(offset: .zero, blur: 0, color: nil)
        let glow = CGGradient(colorsSpace: space, colors: [CGColor(red: 1, green: 0.97, blue: 0.75, alpha: 0.42),
                                                           CGColor(red: 1, green: 0.97, blue: 0.75, alpha: 0)] as CFArray,
                              locations: [0, 1])!
        context.drawRadialGradient(glow, startCenter: CGPoint(x: 72, y: 213), startRadius: 0,
                                   endCenter: CGPoint(x: 72, y: 213), endRadius: 190, options: [])
        var finish = PhysicallyBasedMaterial()
        finish.baseColor = .init(tint: .white)
        finish.roughness = .init(floatLiteral: 0.18)
        finish.clearcoat = .init(floatLiteral: 0.7); finish.clearcoatRoughness = .init(floatLiteral: 0.13)
        if let image = context.makeImage(), let texture = try? artTexture(image: image, withName: "Kitchen distant garden", options: .init(semantic: .color)) {
            finish.baseColor.texture = .init(texture)
            finish.emissiveColor = .init(color: .white, texture: .init(texture))
            finish.emissiveIntensity = 0.20
        }
        gardenWindow = finish
        return finish
    }

    private static func makeFridge() -> Entity {
        let fridge = Entity(); fridge.name = "60 × 65 × 186 cm refrigerator against the back wall"
        let width = KitchenLayout.fridgeWidth, depth = KitchenLayout.fridgeDepth, height = KitchenLayout.fridgeHeight
        metricBox(fridge, [width, height - 0.025, depth - 0.055], [0, height / 2 + 0.0125, -0.0275], 0xE5B921, kind: .metal)
        metricBox(fridge, [width - 0.028, 0.52, 0.048], [0, 0.315, depth / 2 - 0.024], yellow, kind: .metal)
        metricBox(fridge, [width - 0.028, 1.245, 0.048], [0, 1.2275, depth / 2 - 0.024], yellow, kind: .metal)
        for y in [0.50, 0.74] { metricBox(fridge, [0.030, 0.18, 0.040], [0.225, y, depth / 2 + 0.020], 0x889A97, kind: .metal) }
        for x in [-0.23, 0.23] {
            for z in [-0.23, 0.23] { metricBox(fridge, [0.040, 0.025, 0.040], [x, 0.0125, z], 0x333D3A, kind: .rubber) }
        }
        // The shopping note and child-made magnet stay physically small.
        metricBox(fridge, [0.12, 0.16, 0.001], [-0.10, 1.37, depth / 2 + 0.002], white, kind: .paper)
        for row in 0..<4 { metricBox(fridge, [0.075 - Double(row % 2) * 0.015, 0.003, 0.001], [-0.10, 1.42 - Double(row) * 0.027, depth / 2 + 0.003], navy) }
        sphere(fridge, [m(0.024), m(0.024), m(0.006)], [m(-0.10), m(1.447), m(depth / 2 + 0.007)], pink)
        sphere(fridge, [m(0.060), m(0.065), m(0.004)], [m(0.11), m(1.08), m(depth / 2 + 0.005)], yellow)
        sphere(fridge, [m(0.010), m(0.012), m(0.002)], [m(0.095), m(1.09), m(depth / 2 + 0.008)], navy)
        sphere(fridge, [m(0.010), m(0.012), m(0.002)], [m(0.125), m(1.09), m(depth / 2 + 0.008)], navy)
        return fridge
    }

    private static func makeFittedKitchen() -> Entity {
        let cabinet = Entity(); cabinet.name = "90 cm worktop: sink, drawers, oven and hob"
        let width = KitchenLayout.cabinetWidth, depth = KitchenLayout.cabinetDepth
        metricBox(cabinet, [width, 0.77, depth - 0.06], [0, 0.505, -0.02], 0x145CD6, kind: .wood)
        metricBox(cabinet, [width - 0.08, 0.12, depth - 0.12], [0, 0.06, -0.035], 0x152F68, kind: .wood)
        metricBox(cabinet, [width + 0.035, 0.030, depth + 0.025], [0, KitchenLayout.cabinetHeight - 0.015, 0], 0xE4D4B1, kind: .wood)
        for index in 0..<6 {
            let x = -width / 2 + 0.275 + Double(index) * 0.55
            metricBox(cabinet, [0.532, 0.728, 0.025], [x, 0.493, depth / 2 - 0.029], index.isMultiple(of: 3) ? 0x1955A8 : 0x246DB0, kind: .wood)
            if index != 3 {
                for edge in [-1.0, 1.0] {
                    metricBox(cabinet, [0.018, 0.61, 0.009], [x + edge * 0.216, 0.49, depth / 2 - 0.012], 0x2F78AF, kind: .wood)
                    metricBox(cabinet, [0.45, 0.019, 0.009], [x, 0.49 + edge * 0.303, depth / 2 - 0.012], 0x2F78AF, kind: .wood)
                }
            }
            if index != 3 { metricBox(cabinet, [0.14, 0.013, 0.025], [x, 0.775, depth / 2 - 0.006], 0xDADDD4, kind: .metal) }
        }
        // The basin is a recessed dark interior with a thin steel rim, at the
        // worktop surface; the tap sits at the wall side, facing the aisle.
        let sinkX = -1.00
        metricBox(cabinet, [0.52, 0.012, 0.43], [sinkX, 0.905, -0.015], 0xBEC6C0, kind: .metal)
        metricBox(cabinet, [0.46, 0.004, 0.36], [sinkX, 0.913, -0.015], 0x526B68, kind: .metal)
        metricBox(cabinet, [0.34, 0.004, 0.25], [sinkX, 0.916, -0.005], 0x77928A, kind: .metal)
        cylinder(cabinet, m(0.018), m(0.003), [m(sinkX), m(0.920), m(-0.005)], 0xA0AAA1)
        let tapX = m(sinkX), tapZ = m(-0.255)
        rod(cabinet, [tapX, m(0.90), tapZ], [tapX, m(1.17), tapZ], m(0.011), 0xB5C5C1)
        rod(cabinet, [tapX, m(1.17), tapZ], [tapX, m(1.17), m(-0.105)], m(0.011), 0xB5C5C1)
        rod(cabinet, [tapX, m(1.17), m(-0.105)], [tapX, m(1.13), m(-0.105)], m(0.012), 0xB5C5C1)
        // Standard 60 cm induction hob and matching oven door.
        let hobX = 0.28
        metricBox(cabinet, [0.60, 0.010, 0.51], [hobX, 0.905, 0], 0x263B40, kind: .ceramic)
        for x in [-0.16, 0.16] {
            for z in [-0.13, 0.13] { ring(cabinet, radius: m(0.086), tube: m(0.0015), position: [m(hobX + x), m(0.913), m(z)], color: 0x8B9994, normal: [0, 1, 0]) }
        }
        metricBox(cabinet, [0.49, 0.54, 0.029], [hobX, 0.465, depth / 2 - 0.006], 0x34484A, kind: .metal)
        metricBox(cabinet, [0.43, 0.37, 0.010], [hobX, 0.422, depth / 2 + 0.013], 0x13262B, kind: .ceramic)
        metricBox(cabinet, [0.36, 0.025, 0.040], [hobX, 0.650, depth / 2 + 0.022], 0xC0CECA, kind: .metal)
        for x in [-0.18, 0.18] { sphere(cabinet, [m(0.027), m(0.027), m(0.020)], [m(hobX + x), m(0.69), m(depth / 2 + 0.018)], 0xACBDB7) }
        // A 35 cm bread bin and a 28 cm saucepan are ordinary-scale clutter.
        metricBox(cabinet, [0.35, 0.20, 0.23], [1.24, 1.00, -0.025], yellow, kind: .metal)
        metricBox(cabinet, [0.10, 0.018, 0.023], [1.24, 1.01, 0.105], 0xC6D2C9, kind: .metal)
        cylinder(cabinet, m(0.09), m(0.065), [m(hobX - 0.16), m(0.945), m(-0.13)], 0x768C83)
        rod(cabinet, [m(hobX - 0.245), m(0.956), m(-0.13)], [m(hobX - 0.36), m(0.97), m(-0.13)], m(0.013), 0x344342)
        cylinder(cabinet, m(0.086), m(0.008), [m(hobX - 0.16), m(0.982), m(-0.13)], 0x9BAEA4)
        sphere(cabinet, [m(0.027), m(0.025), m(0.027)], [m(hobX - 0.16), m(0.997), m(-0.13)], 0x35463E)
        addCountertopLife(to: cabinet)
        return cabinet
    }

    /// Three ordinary countertop stories, kept outside the playable tabletop.
    /// Their dimensions are metric and they reuse existing meshes/materials.
    private static func addCountertopLife(to cabinet: Entity) {
        let bowl = Entity(); bowl.name = "24 cm fruit bowl on the kitchen counter"
        bowl.position = [m(-0.44), m(0.901), m(-0.035)]; cabinet.addChild(bowl)
        let dish = sphere(bowl, [m(0.235), m(0.040), m(0.235)], [0, m(0.020), 0], 0xE7F9F6)
        dish.model?.materials = [HouseholdMaterials.material(kind: .ceramic, color: 0xD9F4E6, roughness: 0.23)]
        ring(bowl, radius: m(0.113), tube: m(0.005), position: [0, m(0.029), 0], color: 0x4BAEAE, normal: [0, 1, 0])
        for (index, fruit) in [SIMD3<Double>(-0.037, 0.055, -0.023), SIMD3<Double>(0.030, 0.055, 0.029)].enumerated() {
            let apple = sphere(bowl, [m(0.072), m(0.068), m(0.072)], [m(fruit.x), m(fruit.y), m(fruit.z)], index == 0 ? 0xE45037 : 0xA5C53E)
            apple.model?.materials = [HouseholdMaterials.material(kind: .plastic, color: index == 0 ? 0xDE432A : 0xA6C63B, roughness: 0.31)]
            rod(bowl, [m(fruit.x), m(0.085), m(fruit.z)], [m(fruit.x + 0.004), m(0.10), m(fruit.z)], m(0.002), 0x77523A)
            let leaf = sphere(bowl, [m(0.024), m(0.003), m(0.011)], [m(fruit.x + 0.012), m(0.092), m(fruit.z)], 0x567E2D)
            leaf.orientation = simd_quatf(angle: 0.35, axis: [0, 0, 1])
        }
        let notebook = Entity(); notebook.name = "18 cm recipe notebook and pencil"
        notebook.position = [m(0.81), m(0.901), m(-0.045)]
        notebook.orientation = simd_quatf(angle: -0.13, axis: [0, 1, 0]); cabinet.addChild(notebook)
        metricBox(notebook, [0.19, 0.007, 0.245], [0, 0.0035, 0], 0xED6399, kind: .paper)
        metricBox(notebook, [0.178, 0.010, 0.232], [0.003, 0.012, 0], 0xFFF2D4, kind: .paper)
        for row in 0..<4 {
            metricBox(notebook, [row == 0 ? 0.105 : 0.118 - Double(row % 2) * 0.020, 0.0007, row == 0 ? 0.004 : 0.002],
                      [-0.005, 0.0175, -0.064 + Double(row) * 0.027], row == 0 ? 0xDB6995 : 0x83A8B1, kind: .paper)
        }
        rod(notebook, [m(0.095), m(0.008), m(-0.077)], [m(0.095), m(0.008), m(0.068)], m(0.0035), yellow)
        rod(notebook, [m(0.095), m(0.008), m(0.068)], [m(0.095), m(0.008), m(0.081)], m(0.002), 0xAE8052)
        let towel = Entity(); towel.name = "Folded 22 cm tea towel and an adult mug"
        towel.position = [m(-1.45), m(0.901), m(0.065)]; cabinet.addChild(towel)
        metricBox(towel, [0.22, 0.005, 0.27], [0, 0.0025, 0], 0xDFEFF1, kind: .fabric)
        metricBox(towel, [0.214, 0.005, 0.245], [0.002, 0.0075, -0.009], 0xF3F8ED, kind: .fabric)
        for x in [-0.090, 0.090] {
            metricBox(towel, [0.009, 0.001, 0.24], [x, 0.0105, -0.009], 0x78BCC9, kind: .fabric)
        }
        let mug = WorldArt.makeObject(kind: "cup")
        mug.name = "Countertop tea break"
        let scale = m(0.105)
        mug.scale = [scale, scale, scale]
        mug.position = [0, m(0.012), m(-0.025)]; towel.addChild(mug)
    }

    private static func makeClock() -> Entity {
        let clock = Entity(); clock.name = "23 cm kitchen clock"
        sphere(clock, [m(0.23), m(0.23), m(0.025)], .zero, 0xD6AA51)
        sphere(clock, [m(0.208), m(0.208), m(0.007)], [0, 0, m(0.014)], 0xFAF6E8)
        for tick in 0..<12 {
            let a = Float(tick) * .pi / 6
            sphere(clock, [m(0.007), m(0.007), m(0.002)], [sin(a) * m(0.088), cos(a) * m(0.088), m(0.02)], navy)
        }
        rod(clock, [0, 0, m(0.023)], [m(-0.035), m(0.025), m(0.023)], m(0.004), navy)
        let hand = Entity(); hand.position.z = m(0.025); hand.components.set(KitchenMotion(kind: .clock, phase: 0)); clock.addChild(hand)
        rod(hand, [0, m(-0.012), 0], [0, m(0.074), 0], m(0.0023), 0xD85E59)
        return clock
    }

    private static func m(_ meters: Double) -> Float { Float(HouseholdScale.world(meters: meters)) }
    @discardableResult
    private static func metricBox(_ parent: Entity, _ size: [Double], _ position: [Double], _ color: UInt32,
                                  kind: HouseholdMaterials.Kind = .plastic) -> ModelEntity {
        let dimensions = SIMD3<Float>(m(size[0]), m(size[1]), m(size[2]))
        let bevel = m(min(0.008, size.min()! * 0.15))
        let shape = mesh("metric-box-\(dimensions)-\(bevel)") { .generateBox(size: dimensions, cornerRadius: bevel) }
        let entity = model(parent, mesh: shape, size: [1, 1, 1], position: [m(position[0]), m(position[1]), m(position[2])], color: color)
        entity.model?.materials = [HouseholdMaterials.material(kind: kind, color: color,
            roughness: kind == .fabric ? 0.94 : (kind == .metal ? 0.30 : 0.57),
            metallic: kind == .metal ? 0.42 : 0,
            repeatCount: [Float(max(1, size[0] / 0.25)), Float(max(1, max(size[1], size[2]) / 0.25))])]
        return entity
    }

    private static func addJamStory(to world: Entity, jam: TrackHazard, napkin: TrackObstacle) {
        let origin = SIMD3<Float>(Float(napkin.center.x) * 0.01 - 0.20, 0.37, -Float(napkin.center.y) * 0.01 - 0.07)
        let destination = SIMD3<Float>(Float(jam.center.x) * 0.01 + 0.23, 0.025, -Float(jam.center.y) * 0.01 - 0.52)
        let direction = simd_normalize(SIMD3<Float>(destination.x - origin.x, 0, destination.z - origin.z))
        let jar = Entity(); jar.name = "Tipped strawberry jam jar"; jar.position = origin
        // The local jar axis points through its open mouth. Rotate that axis
        // towards the actual spill, keeping the strawberry label facing up.
        jar.orientation = simd_quatf(from: [0, 1, 0], to: direction) * simd_quatf(angle: .pi, axis: [0, 1, 0])
        jar.scale = [0.72, 0.72, 0.72]; world.addChild(jar)
        cylinder(jar, 0.45, 0.82, [0, 0.40, 0], 0xB72268)
        cylinder(jar, 0.455, 0.37, [0, 0.40, 0], white)
        cylinder(jar, 0.407, 0.085, [0, 0.84, 0], 0x9C1752)
        ring(jar, radius: 0.398, tube: 0.042, position: [0, 0.89, 0], color: 0xF2E3A3, normal: [0, 1, 0])
        sphere(jar, [0.27, 0.29, 0.026], [0, 0.41, -0.459], pink)
        for x: Float in [-0.07, 0, 0.07] {
            sphere(jar, [0.10, 0.075, 0.029], [x, 0.55, -0.463], 0x7BCB37)
        }
        for seed in 0..<5 {
            sphere(jar, [0.019, 0.028, 0.013], [Float(seed % 2) * 0.09 - 0.042, 0.45 - Float(seed) * 0.026, -0.48], yellow)
        }
        let lid = Entity(); lid.name = "Jam jar pink lid"; lid.position = origin + [0.67, -0.30, 0.05]; world.addChild(lid)
        cylinder(lid, 0.324, 0.07, .zero, pink)
        ring(lid, radius: 0.288, tube: 0.018, position: [0, 0.043, 0], color: yellow, normal: [0, 1, 0])
        let mouth = origin + direction * (0.89 * 0.72) + [0, -0.398 * 0.72, 0]
        let bend = (mouth + destination) / 2 + [0.12, -0.035, 0]
        let stream = LiquidSurfaces.jamTrail(from: mouth, via: bend, to: destination)
        world.addChild(stream)
        stream.name = "Jam trail from the open jar"
        for (index, offset) in [SIMD3<Float>(0, 0.0, 0), SIMD3<Float>(0.10, -0.04, -0.01)].enumerated() {
            let drop = sphere(world, [0.045, 0.055, 0.045], mouth + [0, 0.030, 0] + direction * 0.010 + offset * 0.25, 0xE1297E)
            drop.model?.materials = [LiquidSurfaces.material(.jam)]
            drop.name = "Kitchen animated jam drop"
            drop.components.set(KitchenMotion(kind: .jamDrop, phase: Float(index) * 0.5))
        }
    }

    @discardableResult
    private static func box(_ parent: Entity, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ color: UInt32) -> ModelEntity {
        model(parent, mesh: mesh("box") { .generateBox(size: 1, cornerRadius: 0.075) }, size: size, position: position, color: color)
    }
    @discardableResult
    private static func sphere(_ parent: Entity, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ color: UInt32) -> ModelEntity {
        model(parent, mesh: mesh("sphere") { .generateSphere(radius: 0.5) }, size: size, position: position, color: color)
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
    private static func ring(_ parent: Entity, radius: Float, tube: Float, position: SIMD3<Float>, color: UInt32, normal: SIMD3<Float>) {
        let ringMesh = mesh("ring-\(radius)-\(tube)") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            let sides = 40, rings = 8
            for side in 0...sides {
                let a = Float(side) * .pi * 2 / Float(sides)
                for ring in 0...rings {
                    let b = Float(ring) * .pi * 2 / Float(rings)
                    positions.append([cos(a) * (radius + tube * cos(b)), tube * sin(b), sin(a) * (radius + tube * cos(b))])
                    normals.append([cos(a) * cos(b), sin(b), sin(a) * cos(b)])
                    if side < sides && ring < rings {
                        let i = UInt32(side * (rings + 1) + ring), next = UInt32(rings + 1)
                        indices += [i, i + 1, i + next + 1, i, i + next + 1, i + next]
                    }
                }
            }
            var descriptor = MeshDescriptor(name: "Kitchen round trim")
            descriptor.positions = MeshBuffers.Positions(positions); descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
        let entity = model(parent, mesh: ringMesh, size: [1, 1, 1], position: position, color: color)
        entity.orientation = simd_quatf(from: [0, 1, 0], to: normal)
    }
    private static func model(_ parent: Entity, mesh: MeshResource, size: SIMD3<Float>, position: SIMD3<Float>, color: UInt32) -> ModelEntity {
        let material: PhysicallyBasedMaterial
        if let cached = materials[color] { material = cached }
        else {
            var value = PhysicallyBasedMaterial()
            value.baseColor = .init(tint: KitchenColor(red: CGFloat((color >> 16) & 255) / 255, green: CGFloat((color >> 8) & 255) / 255, blue: CGFloat(color & 255) / 255, alpha: 1))
            value.roughness = .init(floatLiteral: 0.32)
            value.clearcoat = .init(floatLiteral: 0.35)
            value.clearcoatRoughness = .init(floatLiteral: 0.25)
            materials[color] = value; material = value
        }
        let entity = ModelEntity(mesh: mesh, materials: [material]); entity.scale = size; entity.position = position
        parent.addChild(entity); return entity
    }
    private static func mesh(_ name: String, create: () -> MeshResource) -> MeshResource {
        if let cached = meshes[name] { return cached }
        let result = create(); meshes[name] = result; return result
    }
}
