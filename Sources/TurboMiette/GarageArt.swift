import Foundation
import RealityKit
import TurboMietteCore

/// An ordinary adult workshop seen by a pocket-sized die-cast driver.
/// Geometry helpers take metres; the shared scale is applied only at the edge.
@MainActor
enum GarageArt {
    private static var meshes: [String: MeshResource] = [:]
    private static let cobalt: UInt32 = 0x1759E9
    private static let pink: UInt32 = 0xFF2FAD
    private static let orange: UInt32 = 0xFF791A
    private static let yellow: UInt32 = 0xFFE14F
    private static let white: UInt32 = 0xF4F0DC
    private static let steel: UInt32 = 0xACB6BE
    private static let rubber: UInt32 = 0x27303C
    private static let wood: UInt32 = 0xC89962

    static func makeWorld(track: BreakfastTrack, showRoute: Bool = true) -> Entity {
        let root = Entity(); root.name = "Human-scale garage workshop"
        let world = Entity(); world.name = "Garage scenery in authored coordinates"
        root.addChild(world)
        world.position = [m(GarageLayout.roomWidth), 0, -m(GarageLayout.roomDepth)]
        world.orientation = simd_quatf(angle: .pi, axis: [0, 1, 0])
        let width = GarageLayout.roomWidth, depth = GarageLayout.roomDepth
        // The new resin is painted in race coordinates. At the room centre
        // both parents give the same footprint, but world turns the UVs by π.
        let resin = StudioAsset.roomFloor("resin", clearcoat: 0.10)
        let floor = box(resin == nil ? world : root, [width, 0.05, depth], [width / 2, -0.025, depth / 2], 0x137ED0,
            kind: .plastic, roughness: 0.58, repeatCount: [Float(width / 0.25), Float(depth / 0.25)], name: "Blue resin garage floor 3.8 by 4.6 metres")
        floor.model?.materials = [resin ?? ToySurfaceArt.blueWorkshopResin()]
        box(world, [width + 0.12, 2.4, 0.10], [width / 2, 1.2, -0.055], 0xEAE4D5,
            kind: .concrete, roughness: 0.85, repeatCount: [15, 10], name: "Back wall 2.4 metres high", scan: .plaster)
        box(world, [0.10, 2.4, depth], [-0.055, 1.2, depth / 2], 0xD3DADD,
            kind: .concrete, roughness: 0.85, repeatCount: [18, 10], name: "Left garage wall", scan: .plaster)
        box(world, [width, 0.13, 0.017], [width / 2, 0.065, 0.007], cobalt, kind: .plastic)
        box(world, [0.017, 0.13, depth], [0.007, 0.065, depth / 2], cobalt, kind: .plastic)
        addFloorDetails(to: world)
        makeWorkbench(in: world)
        addWorkshopContext(to: world)
        makeBicycle(in: world)
        for obstacle in track.obstacles {
            if obstacle.kind == .workbenchLeg || obstacle.id.hasPrefix("bicycle-") { continue }
            let item = Entity(); item.name = obstacle.id
            item.position = point(obstacle.center)
            item.orientation = simd_quatf(angle: Float(obstacle.rotation - .pi), axis: [0, 1, 0])
            world.addChild(item)
            let width = HouseholdScale.meters(core: obstacle.size.x)
            let depth = HouseholdScale.meters(core: obstacle.size.y)
            switch obstacle.kind {
            case .tire: makeSpareTire(in: item, diameter: width)
            case .toolbox: makeToolbox(in: item, width: width, depth: depth)
            case .paintCan: makePaintCan(in: item, diameter: width, color: obstacle.id == "paint-tin" ? orange : cobalt)
            case .shoe: makeShoe(in: item, length: width, width: depth)
            case .screwdriver: makeScrewdriver(in: item, length: width)
            case .cableReel: makeCableReel(in: item)
            default: break
            }
        }
        makeCableBridge(in: world)
        makeOil(in: world, track: track)
        if showRoute { WorldArt.addRouteGuides(to: world) { addRoute(in: $0, track: track) } }
        let indicator = Entity(); indicator.name = "Garage under-bench indicator"; indicator.isEnabled = false
        for index in 0..<12 {
            let angle = Double(index) * .pi / 6
            sphere(indicator, [0.008, 0.004, 0.008], [cos(angle) * 0.045, 0, sin(angle) * 0.045],
                index.isMultiple(of: 2) ? yellow : white, kind: .plastic)
        }
        if let workshop = StudioAsset.instantiate("garage") {
            workshop.position = [m(2.30), m(0.90), -m(3.97)]
            workshop.scale = SIMD3(repeating: m(1))
            root.addChild(workshop)
        }
        StudioAsset.addDetails("garage-details", to: root)
        StudioAsset.addDetails("bicycle", to: root)
        root.addChild(indicator)
        return root
    }

    static func framing(aspect: Float) -> (scale: Float, target: SIMD3<Float>, offset: SIMD3<Float>) {
        (max(26.2, 21.5 / max(0.5, aspect)), p(1.90, 1.10, 2.20), [-7, 45, 28])
    }

    static func updateIndicator(_ marker: Entity, at position: TMVector, active: Bool) {
        let center = GarageLayout.benchCenter
        // The race camera is tilted by 15 degrees. Include the tabletop's
        // projected fringe until the car emerges again, as in the dollhouse.
        let projectedFringe = HouseholdScale.core(meters: GarageLayout.benchHeight * tan(.pi / 12) + 0.04)
        let halfWidth = HouseholdScale.core(meters: GarageLayout.benchWidth / 2 + 0.04)
        let halfDepth = HouseholdScale.core(meters: GarageLayout.benchDepth / 2)
        marker.isEnabled = active && abs(position.x - center.x) < halfWidth &&
            position.y > center.y - halfDepth - 25 && position.y < center.y + halfDepth + projectedFringe
        let markerHeight = GarageLayout.benchHeight + 0.018
        let projectionOffset = HouseholdScale.core(meters: markerHeight) * tan(.pi / 12)
        marker.position = [Float(position.x) * 0.01, m(markerHeight), -Float(position.y - projectionOffset) * 0.01]
    }

    private static func makeWorkbench(in world: Entity) {
        let center = GarageLayout.benchCenter
        let x = GarageLayout.roomWidth - HouseholdScale.meters(core: center.x), y = GarageLayout.roomDepth - HouseholdScale.meters(core: center.y)
        box(world, [GarageLayout.benchWidth, GarageLayout.benchTopThickness, GarageLayout.benchDepth],
            [x, GarageLayout.benchHeight - GarageLayout.benchTopThickness / 2, y], wood,
            kind: .wood, roughness: 0.64, repeatCount: [4.4, 1.4], name: "Opaque adult workbench top at 90 cm", scan: .oak)
        for (index, center) in GarageLayout.benchLegCenters.enumerated() {
            let x = GarageLayout.roomWidth - HouseholdScale.meters(core: center.x), y = GarageLayout.roomDepth - HouseholdScale.meters(core: center.y)
            box(world, [0.065, 0.855, 0.065], [x, 0.4275, y], cobalt, kind: .metal, roughness: 0.38,
                name: "workbench-leg-\(index)")
            box(world, [0.078, 0.016, 0.078], [x, 0.008, y], rubber, kind: .rubber)
        }
        for z in [y - 0.30, y + 0.30] {
        box(world, [2.10, 0.10, 0.035], [x, 0.80, z], yellow, kind: .metal)
        }
        // A replaceable end-grain edging protects the worktop; the steel
        // washers and black cross slots catch the workshop light from below.
        for edge in [-1.0, 1.0] {
            box(world, [0.014,0.043,0.69], [x+edge*1.092,0.876,y], 0x9C603B, kind: .wood, roughness: 0.77)
            for n in 0..<6 {
                let px = x-0.94+Double(n)*0.374
                cylinder(world, radius: 0.009, height: 0.0014, position: [px,0.901,y+edge*0.32], color: 0xC6B599, kind: .metal, roughness: 0.41, metallic: 0.78)
                box(world,[0.012,0.0007,0.0016],[px,0.902,y+edge*0.32],0x725F4F,kind:.metal)
            }
        }
        // Rolled-steel apron and the two bolted mounting plates locate the
        // workbench from wheel height. Everything attaches to the existing legs.
        box(world, [2.12, 0.027, 0.016], [x, 0.843, y + 0.332], steel, kind: .metal,
            roughness: 0.33, metallic: 0.73, name: "Brushed steel workbench bead")
        for center in GarageLayout.benchLegCenters {
            let px = GarageLayout.roomWidth - HouseholdScale.meters(core: center.x)
            let py = GarageLayout.roomDepth - HouseholdScale.meters(core: center.y)
            box(world, [0.066, 0.044, 0.067], [px, 0.034, py], steel, kind: .metal, roughness: 0.42, metallic: 0.72)
            for h in [0.18, 0.20] {
                box(world, [0.066, 0.009, 0.066], [px, h, py], yellow, kind: .plastic, roughness: 0.42)
            }
        }
        // One bench drawer. It is above a child's head at car scale, not a
        // floor obstacle masquerading as furniture.
        box(world, [0.70, 0.14, 0.53], [1.92, 0.765, y], cobalt, kind: .metal)
        box(world, [0.29, 0.014, 0.025], [1.92, 0.775, y + 0.285], steel, kind: .metal, metallic: 0.7)

        box(world, [2.12, 0.68, 0.035], [1.53, 1.42, 0.025], yellow,
            kind: .wood, roughness: 0.8, repeatCount: [6, 2], name: "Full-size workshop pegboard")
        addPegboardHoles(to: world)
        for (index, length) in [0.17, 0.21, 0.26].enumerated() {
            let x = 0.69 + Double(index) * 0.15
            rod(world, [x, 1.48, 0.074], [x, 1.48 - length, 0.074], radius: 0.011, color: steel, metallic: 0.8)
            let head = ring(world, outer: 0.022, inner: 0.012, height: 0.008, position: [x, 1.50, 0.074], color: steel, kind: .metal)
            head.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
            let lower = ring(world, outer: 0.017, inner: 0.010, height: 0.009, position: [x, 1.47 - length, 0.074], color: steel, kind: .metal)
            lower.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
        }
        // A little hammer, pliers and a folded tape: recognisable adult tools.
        rod(world, [1.44, 1.18, 0.075], [1.44, 1.48, 0.075], radius: 0.015, color: wood, kind: .wood)
        box(world, [0.13, 0.043, 0.045], [1.44, 1.49, 0.075], steel, kind: .metal, metallic: 0.7)
        for side in [-1.0, 1.0] {
            rod(world, [1.78 + side * 0.035, 1.21, 0.075], [1.78, 1.35, 0.075], radius: 0.013, color: orange, kind: .plastic)
            rod(world, [1.78, 1.35, 0.075], [1.78 + side * 0.025, 1.43, 0.075], radius: 0.009, color: steel, metallic: 0.7)
        }
        box(world, [0.075, 0.068, 0.032], [2.12, 1.34, 0.082], yellow, kind: .plastic)
        box(world, [0.11, 0.06, 0.085], [0.65, 0.93, 0.94], cobalt, kind: .metal, name: "Bench vise")
        box(world, [0.13, 0.075, 0.025], [0.65, 1.00, 0.905], steel, kind: .metal, metallic: 0.65)
        box(world, [0.13, 0.075, 0.025], [0.65, 1.00, 0.965], steel, kind: .metal, metallic: 0.65)
        rod(world, [0.65, 0.925, 0.94], [0.65, 0.925, 1.04], radius: 0.009, color: steel, metallic: 0.7)
        rod(world, [0.65, 0.89, 1.04], [0.65, 0.97, 1.04], radius: 0.006, color: steel, metallic: 0.7)
        box(world, [0.34, 0.009, 0.23], [1.18, 0.905, 0.71], white, kind: .paper, name: "Workshop sketch")
        for index in 0..<4 { box(world, [0.17, 0.0008, 0.0015], [1.17, 0.911, 0.64 + Double(index) * 0.032], cobalt, kind: .paper) }
        let rag = cloth(world, width: 0.25, depth: 0.20, position: [2.29, 0.901, 0.68], color: 0xE55E55)
        rag.orientation = simd_quatf(angle: 0.28, axis: [0, 1, 0])
    }

    /// The workshop's story lives on its walls and worktop. New decoration
    /// never acquires a collider or occupies the open driving floor.
    private static func addWorkshopContext(to world: Entity) {
        let context = Entity(); context.name = "Garage lived-in details"; world.addChild(context)

        // A high workshop window supplies a plausible source for room light.
        box(context, [0.92, 0.69, 0.038], [3.18, 1.60, 0.021], white, kind: .wood,
            name: "Workshop high window")
        box(context, [0.83, 0.59, 0.013], [3.18, 1.60, 0.048], 0x9ED6E5, kind: .ceramic, roughness: 0.25)
        box(context, [0.025, 0.60, 0.023], [3.18, 1.60, 0.058], white, kind: .wood)
        box(context, [0.96, 0.028, 0.10], [3.18, 1.25, 0.052], white, kind: .wood)
        for (x, y) in [(2.99, 1.67), (3.40, 1.48)] {
            sphere(context, [0.19, 0.052, 0.002], [x, y, 0.058], 0xEAF5F0, kind: .paper)
        }

        // A canvas apron hangs on the side wall, above the car's world.
        box(context, [0.011, 0.50, 0.40], [0.030, 1.15, 3.45], cobalt, kind: .fabric,
            roughness: 0.96, name: "Canvas workshop apron")
        box(context, [0.012, 0.22, 0.22], [0.031, 1.49, 3.45], cobalt, kind: .fabric, roughness: 0.96)
        box(context, [0.016, 0.16, 0.26], [0.040, 1.23, 3.45], 0x395E92, kind: .fabric, roughness: 0.96)
        for side in [-1.0, 1.0] {
            rod(context, [0.035, 1.59, 3.45 + side * 0.085], [0.035, 1.74, 3.45],
                radius: 0.008, color: 0xBC9569, kind: .fabric)
            rod(context, [0.035, 1.41, 3.45 + side * 0.11], [0.035, 1.20, 3.45 + side * 0.28],
                radius: 0.005, color: 0xBC9569, kind: .fabric)
        }
        sphere(context, [0.025, 0.025, 0.025], [0.039, 1.74, 3.45], steel, kind: .metal)

        // A small safety sign uses a pictogram rather than unreadable tiny text.
        box(context, [0.016, 0.31, 0.39], [0.030, 1.36, 2.41], yellow, kind: .metal,
            name: "Workshop safety glasses sign")
        for side in [-1.0, 1.0] {
            let rim = ring(context, outer: 0.052, inner: 0.039, height: 0.004,
                position: [0.042, 1.38, 2.41 + side * 0.061], color: cobalt, kind: .plastic)
            rim.orientation = simd_quatf(angle: .pi / 2, axis: [0, 0, 1])
        }
        rod(context, [0.047, 1.38, 2.394], [0.047, 1.38, 2.426], radius: 0.005, color: cobalt, kind: .plastic)

        // A pencil, ceramic mug and magnetic tray sit on the existing bench.
        // Their entire footprint remains inside the already solid tabletop.
        cylinder(context, radius: 0.042, height: 0.077, position: [2.30, 0.939, 0.40],
            color: 0xE4E6D5, kind: .ceramic, roughness: 0.24)
        let coffee = LiquidSurfaces.drink(radius: m(0.036))
        coffee.position = p(2.30, 0.978, 0.40); context.addChild(coffee)
        let handle = ring(context, outer: 0.025, inner: 0.017, height: 0.010,
            position: [2.351, 0.947, 0.40], color: 0xE4E6D5, kind: .ceramic)
        handle.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
        rod(context, [1.38, 0.906, 0.86], [1.56, 0.906, 0.80], radius: 0.004, color: yellow, kind: .wood)
        rod(context, [1.56, 0.906, 0.80], [1.568, 0.906, 0.797], radius: 0.002, color: rubber, kind: .wood)
        cylinder(context, radius: 0.068, height: 0.005, position: [1.90, 0.904, 0.69],
            color: steel, kind: .metal, roughness: 0.25, metallic: 0.8)
        _ = ring(context, outer: 0.073, inner: 0.067, height: 0.013,
            position: [1.90, 0.909, 0.69], color: steel, kind: .metal)
        for index in 0..<3 {
            _ = ring(context, outer: 0.010, inner: 0.005, height: 0.006,
                position: [1.87 + Double(index) * 0.027, 0.911, 0.69 + Double(index % 2) * 0.021], color: 0x929AA3, kind: .metal)
        }

        // Two modest repair cartons add a larger silhouette without shrinking
        // the human workbench into a doll's furnishing.
        for index in 0..<2 {
            let center: SIMD3<Double> = [1.91 + Double(index) * 0.035, 0.947 + Double(index) * 0.090, 0.37]
            box(context, [0.26 - Double(index) * 0.025, 0.09, 0.16], center,
                index == 0 ? 0xB9966A : 0xD1B68E, kind: .paper, roughness: 0.91, name: "Bench repair carton")
            box(context, [0.036, 0.002, 0.161], center + [0, 0.046, 0], 0xE5C897, kind: .paper)
            box(context, [0.083, 0.038, 0.001], center + [0.058, 0, 0.081], white, kind: .paper)
        }

        // Exposed conduit makes the existing socket read as part of a room.
        rod(context, [0.017, 0.39, 2.25], [0.017, 1.96, 2.25], radius: 0.007, color: 0xB2B5AE, kind: .metal)
        rod(context, [0.017, 1.96, 0.02], [0.017, 1.96, 2.25], radius: 0.007, color: 0xB2B5AE, kind: .metal)
        for y in [0.70, 1.30, 1.88] {
            box(context, [0.017, 0.018, 0.029], [0.024, y, 2.25], white, kind: .plastic)
        }

        // A faded tyre-service stencil is paint only, distinct from the chalk
        // course. Its pale grey colour cannot be mistaken for the oil hazard.
        let stencil = Entity(); stencil.name = "Faded toy car workshop stencil"
        stencil.position = p(1.06, 0.0006, 4.20); context.addChild(stencil)
        box(stencil, [0.24, 0.0005, 0.095], [0, 0, 0], 0x9B9A93, kind: .paper)
        box(stencil, [0.10, 0.0005, 0.057], [0, 0.0003, 0], 0xB9B6AC, kind: .paper)
        for x in [-0.071, 0.071] {
            for z in [-0.056, 0.056] {
                box(stencil, [0.032, 0.0006, 0.018], [x, 0.0003, z], 0x8B8C86, kind: .paper)
            }
        }
    }

    private static func addPegboardHoles(to world: Entity) {
        // 138 holes used to be 138 small spheres. They are now one static mesh
        // with 8-sided discs, freeing draw calls for the larger room details.
        let resource = mesh("workshop-pegboard-holes") {
            var positions: [SIMD3<Float>] = [], indices: [UInt32] = [], uv: [SIMD2<Float>] = []
            for column in 0..<23 {
                for row in 0..<6 {
                    let x = 0.56 + Double(column) * 0.088, y = 1.18 + Double(row) * 0.095
                    let base = UInt32(positions.count)
                    positions.append(p(x, y, 0.0455)); uv.append([0.5, 0.5])
                    for edge in 0..<8 {
                        let angle = Double(edge) * .pi / 4
                        positions.append(p(x + cos(angle) * 0.0045, y + sin(angle) * 0.0045, 0.0455))
                        uv.append([Float(cos(angle)) * 0.5 + 0.5, Float(sin(angle)) * 0.5 + 0.5])
                        indices += [base, base + UInt32((edge + 1) % 8) + 1, base + UInt32(edge) + 1]
                    }
                }
            }
            var descriptor = MeshDescriptor(name: "Batched workshop pegboard holes")
            descriptor.positions = .init(positions); descriptor.normals = .init(Array(repeating: [0, 0, -1], count: positions.count))
            descriptor.textureCoordinates = .init(uv); descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
        _ = model(world, resource, [1, 1, 1], .zero, 0x5B493C, kind: .wood, roughness: 0.92,
            name: "Batched pegboard perforations")
    }

    private static func makeBicycle(in world: Entity) {
        for y in [0.40, 1.50] {
            let wheel = Entity(); wheel.name = "Adult bicycle wheel 68 cm"; wheel.position = p(0.11, 0.34, y)
            world.addChild(wheel)
            let tire = ring(wheel, outer: GarageLayout.bicycleWheelDiameter / 2, inner: 0.313, height: 0.032,
                position: [0, 0, 0], color: rubber, kind: .rubber)
            tire.orientation = simd_quatf(angle: .pi / 2, axis: [0, 0, 1])
            let rim = ring(wheel, outer: 0.316, inner: 0.307, height: 0.024,
                position: [0, 0, 0], color: steel, kind: .metal)
            rim.orientation = tire.orientation
            for index in 0..<16 {
                let angle = Double(index) * .pi / 8
                rod(wheel, [0, 0, 0], [0, cos(angle) * 0.307, sin(angle) * 0.307], radius: 0.0012, color: steel, metallic: 0.8)
            }
        }
        let rear: SIMD3<Double> = [0.11, 0.34, 0.40], crank: SIMD3<Double> = [0.11, 0.31, 0.91]
        let seat: SIMD3<Double> = [0.11, 0.79, 0.84], head: SIMD3<Double> = [0.11, 0.80, 1.30]
        for (a, b) in [(rear, crank), (rear, seat), (crank, seat), (seat, head), (crank, head)] {
            rod(world, a, b, radius: 0.017, color: 0xE86843, kind: .metal, metallic: 0.20)
        }
        rod(world, head, [0.11, 0.34, 1.50], radius: 0.014, color: steel, metallic: 0.7)
        rod(world, seat, [0.11, 0.91, 0.81], radius: 0.012, color: steel, metallic: 0.7)
        sphere(world, [0.16, 0.035, 0.25], [0.11, 0.92, 0.78], rubber, kind: .rubber)
        rod(world, head, [0.11, 0.98, 1.26], radius: 0.011, color: steel, metallic: 0.7)
        rod(world, [0.03, 0.98, 1.26], [0.31, 0.98, 1.26], radius: 0.012, color: steel, metallic: 0.7)
        rod(world, [0.27, 0.98, 1.26], [0.35, 0.98, 1.26], radius: 0.018, color: rubber, kind: .rubber)
        let sprocket = ring(world, outer: 0.09, inner: 0.052, height: 0.008, position: [0.15, 0.31, 0.91], color: steel, kind: .metal)
        sprocket.orientation = simd_quatf(angle: .pi / 2, axis: [0, 0, 1])
        rod(world, [0.17, 0.31, 0.91], [0.17, 0.19, 0.99], radius: 0.008, color: steel, metallic: 0.7)
        box(world, [0.085, 0.016, 0.035], [0.20, 0.19, 0.99], rubber, kind: .rubber)
    }

    private static func makeSpareTire(in item: Entity, diameter: Double) {
        let outer = diameter / 2, inner = diameter * 0.23
        _ = ring(item, outer: outer, inner: inner, height: 0.19, position: [0, 0.095, 0], color: rubber, kind: .rubber)
        _ = ring(item, outer: outer - 0.014, inner: outer - 0.024, height: 0.003,
            position: [0, 0.192, 0], color: 0x505966, kind: .rubber)
        _ = ring(item, outer: inner + 0.017, inner: inner, height: 0.006,
            position: [0, 0.193, 0], color: 0x545C67, kind: .rubber)
        for side in 0..<2 {
            let rimRadius = outer * (side == 0 ? 0.74 : 0.83)
            _ = ring(item, outer: rimRadius, inner: rimRadius-0.0035, height: 0.0025, position: [0,0.191,0], color: 0x454947, kind: .rubber)
        }
        for index in 0..<40 {
            let angle = Double(index) * .pi / 20
            let tread = box(item, [0.035, 0.16, 0.005], [cos(angle) * (outer + 0.0005), 0.09, sin(angle) * (outer + 0.0005)],
                0x151E29, kind: .rubber, roughness: 0.94)
            // p mirrors the depth axis. Positive yaw keeps each block tangent to the sidewall.
            tread.orientation = simd_quatf(angle: Float(angle + .pi / 2), axis: [0, 1, 0]) * simd_quatf(angle: index.isMultiple(of: 2) ? 0.17 : -0.17, axis: [0, 0, 1])
        }
    }

    private static func makeToolbox(in item: Entity, width: Double, depth: Double) {
        box(item, [width, 0.15, depth], [0, 0.075, 0], pink, kind: .metal, roughness: 0.25)
        box(item, [width - 0.035, 0.015, depth - 0.035], [0, 0.156, 0], rubber, kind: .rubber)
        let lid = Entity(); lid.position = p(0, 0.16, -depth / 2 + 0.01); item.addChild(lid)
        // The raised lid makes a little stage for the scattered tools. It
        // stays inside the toolbox footprint; racers cannot enter the box.
        lid.orientation = simd_quatf(angle: .pi / 4, axis: [1, 0, 0])
        box(lid, [width, 0.022, depth], [0, 0, depth / 2], pink, kind: .metal)
        rod(lid, [-0.08, 0.025, depth / 2], [-0.08, 0.058, depth / 2], radius: 0.008, color: rubber, kind: .rubber)
        rod(lid, [0.08, 0.025, depth / 2], [0.08, 0.058, depth / 2], radius: 0.008, color: rubber, kind: .rubber)
        rod(lid, [-0.08, 0.058, depth / 2], [0.08, 0.058, depth / 2], radius: 0.009, color: rubber, kind: .rubber)
        for x in [-width * 0.30, width * 0.30] {
            box(item, [0.028, 0.04, 0.008], [x, 0.128, depth / 2 + 0.003], steel, kind: .metal, metallic: 0.7)
        }
        for index in 0..<4 {
            cylinder(item, radius: 0.011 + Double(index) * 0.001, height: 0.037,
                position: [-0.13 + Double(index) * 0.034, 0.18, 0.055], color: steel, kind: .metal, metallic: 0.75)
        }
        rod(item, [0.035, 0.177, 0.03], [0.18, 0.177, 0.04], radius: 0.014, color: yellow, kind: .plastic)
    }

    private static func makePaintCan(in item: Entity, diameter: Double, color: UInt32) {
        let radius = diameter / 2, height = diameter * 1.08
        cylinder(item, radius: radius, height: height, position: [0, height / 2, 0], color: color, kind: .metal)
        _ = ring(item, outer: radius + 0.003, inner: radius - 0.004, height: 0.007,
            position: [0, height, 0], color: steel, kind: .metal)
        cylinder(item, radius: radius - 0.004, height: 0.003, position: [0, height - 0.005, 0], color: color, kind: .plastic, roughness: 0.18)
        box(item, [diameter * 0.54, height * 0.44, 0.0015], [0, height * 0.53, radius + 0.001], white, kind: .paper)
        sphere(item, [diameter * 0.24, diameter * 0.24, 0.002], [0, height * 0.56, radius + 0.003], color, kind: .paper)
        for index in 0..<12 {
            let a = Double(index) * .pi / 12, b = Double(index + 1) * .pi / 12
            rod(item, [cos(a) * radius, height * 0.55 + sin(a) * radius, 0],
                [cos(b) * radius, height * 0.55 + sin(b) * radius, 0], radius: 0.0018, color: steel, metallic: 0.7)
        }
    }

    private static func makeShoe(in item: Entity, length: Double, width: Double) {
        sphere(item, [length, 0.033, width], [0, 0.018, 0], 0xDDD4BD, kind: .rubber)
        sphere(item, [length * 0.94, 0.080, width * 0.93], [-0.002, 0.058, 0], 0xAC6745, kind: .fabric, roughness: 0.92)
        sphere(item, [length * 0.34, 0.008, width * 0.60], [-length * 0.23, 0.093, 0], 0x302E2C, kind: .fabric)
        for index in 0..<5 {
            let x = -0.02 + Double(index) * 0.017
            rod(item, [x, 0.096 - Double(index) * 0.003, -width * 0.23],
                [x + 0.011, 0.096 - Double(index) * 0.003, width * 0.23], radius: 0.0024, color: white, kind: .fabric)
        }
    }

    private static func makeScrewdriver(in item: Entity, length: Double) {
        rod(item, [-length / 2, 0.018, 0], [-length * 0.06, 0.018, 0], radius: 0.017, color: orange, kind: .plastic)
        rod(item, [-length * 0.06, 0.018, 0], [length * 0.44, 0.018, 0], radius: 0.004, color: steel, metallic: 0.85)
        box(item, [length * 0.09, 0.003, 0.007], [length * 0.455, 0.018, 0], steel, kind: .metal, metallic: 0.85)
        for index in 0..<4 { box(item, [0.075, 0.001, 0.0018], [-0.068, 0.035, Double(index) * 0.006 - 0.009], rubber, kind: .rubber) }
    }

    private static func makeCableReel(in item: Entity) {
        for x in [-0.081, 0.081] {
            let side = cylinder(item, radius: 0.115, height: 0.015, position: [x, 0.125, 0], color: orange, kind: .plastic)
            side.orientation = simd_quatf(angle: .pi / 2, axis: [0, 0, 1])
        }
        let wire = cylinder(item, radius: 0.084, height: 0.148, position: [0, 0.125, 0], color: 0x253443, kind: .rubber)
        wire.orientation = simd_quatf(angle: .pi / 2, axis: [0, 0, 1])
        for x in [-0.104, 0.104] {
            rod(item, [x, 0.015, -0.07], [x, 0.125, 0], radius: 0.007, color: steel, metallic: 0.6)
            rod(item, [x, 0.015, 0.07], [x, 0.125, 0], radius: 0.007, color: steel, metallic: 0.6)
        }
        rod(item, [-0.06, 0.257, 0], [0.06, 0.257, 0], radius: 0.012, color: rubber, kind: .rubber)
        for y in [-0.037, 0.037] {
            sphere(item, [0.004, 0.035, 0.035], [0.091, 0.127, y], white, kind: .plastic)
        }
    }

    private static func makeCableBridge(in world: Entity) {
        for zone in [GarageLayout.bridgeAscent, GarageLayout.bridgeDeck, GarageLayout.bridgeDescent] {
            let along = TMVector(x: cos(zone.rotation), y: sin(zone.rotation))
            let side = TMVector(x: -along.y, y: along.x)
            let start = zone.center - along * (zone.size.x / 2), end = zone.center + along * (zone.size.x / 2)
            let half = side * (zone.size.y / 2)
            let a = point(start - half, coreHeight: zone.startHeight), b = point(end - half, coreHeight: zone.endHeight)
            let c = point(end + half, coreHeight: zone.endHeight), d = point(start + half, coreHeight: zone.startHeight)
            quad(world, vertices: [a, b, c, d], color: 0xDDB982, name: zone.id, kind: .wood, repeatCount: [1.2, 1])
            for edge in [-1.0, 1.0] {
                let first = point(start + half * edge, coreHeight: zone.startHeight), last = point(end + half * edge, coreHeight: zone.endHeight)
                rodWorld(world, first + [0, 0.006, 0], last + [0, 0.006, 0], radius: m(0.004), color: orange, kind: .plastic)
            }
        }
        let center = GarageLayout.bridgeCenter
        let side = TMVector(x: -sin(GarageLayout.bridgeHeading), y: cos(GarageLayout.bridgeHeading))
        // One continuous lead. Turn onto the bridge axis 5 cm before the
        // near rail, keeping the crosspiece from sticking out past the bend.
        let radius = 0.005
        let cable = [
            p(3.39, radius, 3.47), p(3.56, radius, 3.30), p(3.53, radius, 3.06), p(3.31, radius, 2.99),
            point(center + side * HouseholdScale.core(meters: 0.20), height: radius),
            point(center - side * HouseholdScale.core(meters: 0.38), height: radius)
        ]
        for (a, b) in zip(cable, cable.dropFirst()) {
            rodWorld(world, a, b, radius: m(radius), color: orange, kind: .rubber)
        }
        // Two small supports under the deck make the low climb physically legible.
        let support = Entity(); support.position = point(center); support.orientation = simd_quatf(angle: Float(GarageLayout.bridgeHeading - .pi), axis: [0, 1, 0]); world.addChild(support)
        for z in [-0.12, 0.12] { box(support, [0.10, 0.035, 0.03], [0, 0.0175, z], wood, kind: .wood) }
    }

    private static func makeOil(in world: Entity, track: BreakfastTrack) {
        guard let hazard = track.hazards.first(where: { $0.kind == .oil }) else { return }
        let item = Entity(); item.name = hazard.id; item.position = point(hazard.center, height: 0.001)
        item.orientation = simd_quatf(angle: Float(hazard.rotation - .pi), axis: [0, 1, 0]); world.addChild(item)
        let width = HouseholdScale.meters(core: hazard.size.x), depth = HouseholdScale.meters(core: hazard.size.y)
        let spill = LiquidSurfaces.spill(.oil)
        spill.scale = [m(width), 1, m(depth)]
        item.addChild(spill)
    }

    private static func addFloorDetails(to world: Entity) {
        for x in [1.27, 2.54] { box(world, [0.0018, 0.0008, 4.6], [x, 0.0005, 2.3], 0x0C55A0, kind: .plastic) }
        for y in [1.53, 3.06] { box(world, [3.8, 0.0008, 0.0018], [1.9, 0.0005, y], 0x0C55A0, kind: .plastic) }
        // Subtle footprints and a folded rag enrich the room without changing
        // the collision contract or becoming oversized miniature furniture.
        let rag = cloth(world, width: 0.30, depth: 0.24, position: [2.73, 0.001, 4.09], color: 0x769BAC)
        rag.orientation = simd_quatf(angle: -0.25, axis: [0, 1, 0])
        for index in 0..<6 {
            let x = 2.55 + Double(index % 3) * 0.041, y = 1.41 + Double(index / 3) * 0.06
            cylinder(world, radius: 0.006, height: 0.004, position: [x, 0.003, y], color: steel, kind: .metal, metallic: 0.75)
            rod(world, [x, 0.006, y], [x + 0.025, 0.006, y + 0.010], radius: 0.002, color: steel, metallic: 0.75)
        }
        // A 30 cm carpenter's ruler lies safely outside the normal race line.
        box(world, [0.30, 0.007, 0.035], [1.82, 0.004, 4.20], yellow, kind: .wood)
        for index in 0...30 {
            box(world, [0.001, 0.0008, index.isMultiple(of: 5) ? 0.014 : 0.008],
                [1.67 + Double(index) * 0.01, 0.008, 4.192], cobalt, kind: .paper)
        }
        // Side-wall socket at a believable adult-room height.
        box(world, [0.025, 0.085, 0.085], [0.019, 0.34, 2.25], white, kind: .plastic)
        for y in [2.237, 2.263] { sphere(world, [0.002, 0.008, 0.008], [0.034, 0.342, y], rubber, kind: .plastic) }
        rod(world, [0.028, 0.02, 2.25], [0.028, 0.29, 2.25], radius: 0.006, color: orange, kind: .rubber)
    }

    private static func addRoute(in world: Entity, track: BreakfastTrack) {
        // Five-millimetre chalk dashes suggest a child marked the circuit on
        // the garage floor. They never form an adult-sized road or barrier.
        var distance = 0.0, next = 0.0
        for index in track.route.indices {
            let start = track.route[index], end = track.route[(index + 1) % track.route.count]
            let segment = end - start, length = segment.length
            while next < distance + length {
                let point = start + segment * ((next - distance) / length)
                if !GarageLayout.isUnderBench(point) {
                    let mark = box(world, [0.025, 0.001, 0.005],
                        [GarageLayout.roomWidth - HouseholdScale.meters(core: point.x), HouseholdScale.meters(core: track.elevation(at: point)) + 0.002,
                         GarageLayout.roomDepth - HouseholdScale.meters(core: point.y)], white, kind: .paper, roughness: 0.95)
                    mark.orientation = simd_quatf(angle: Float(atan2(segment.y, segment.x) - .pi), axis: [0, 1, 0])
                }
                next += HouseholdScale.core(meters: 0.10)
            }
            distance += length
        }

    }

    private static func m(_ meters: Double) -> Float { Float(HouseholdScale.world(meters: meters)) }
    private static func p(_ x: Double, _ height: Double, _ y: Double) -> SIMD3<Float> { [m(x), m(height), -m(y)] }
    private static func point(_ value: TMVector, height: Double = 0) -> SIMD3<Float> { [m(GarageLayout.roomWidth) - Float(value.x) * 0.01, m(height), -m(GarageLayout.roomDepth) + Float(value.y) * 0.01] }
    private static func point(_ value: TMVector, coreHeight: Double) -> SIMD3<Float> { [m(GarageLayout.roomWidth) - Float(value.x) * 0.01, Float(coreHeight) * 0.01, -m(GarageLayout.roomDepth) + Float(value.y) * 0.01] }

    private static func cloth(_ parent: Entity, width: Double, depth: Double, position: SIMD3<Double>, color: UInt32) -> ModelEntity {
        let resource = mesh("folded-cloth-\(width)-\(depth)") {
            let columns = 24, rows = 20
            var vertices: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            for row in 0...rows {
                for column in 0...columns {
                    let u = Double(column) / Double(columns), v = Double(row) / Double(rows)
                    let fold = 0.004 + 0.006 * pow(sin((u * 3.1 + v * 0.7) * .pi), 2) +
                        0.004 * pow(sin((v * 2.4 - u * 0.5) * .pi), 6)
                    vertices.append(p((u - 0.5) * width, fold, (v - 0.5) * depth))
                    uv.append([Float(u), Float(v)])
                    if column < columns && row < rows {
                        let first = UInt32(row * (columns + 1) + column), next = first + UInt32(columns + 1)
                        indices += [first, first + 1, next + 1, first, next + 1, next]
                    }
                }
            }
            var descriptor = MeshDescriptor(name: "Folded household cloth")
            descriptor.positions = .init(vertices); descriptor.normals = .init(Array(repeating: [0, 1, 0], count: vertices.count))
            descriptor.textureCoordinates = .init(uv); descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
        return model(parent, resource, [1, 1, 1], p(position.x, position.y, position.z), color,
            kind: .fabric, roughness: 0.92, repeatCount: [3, 3], name: "Folded workshop cloth")
    }

    @discardableResult
    private static func box(_ parent: Entity, _ size: SIMD3<Double>, _ position: SIMD3<Double>, _ color: UInt32,
                            kind: HouseholdMaterials.Kind = .plastic, roughness: Float = 0.48, metallic: Float = 0,
                            repeatCount: SIMD2<Float> = [1, 1], name: String = "", scan: SurfaceMaterials.Kind? = nil) -> ModelEntity {
        if let scan {
            return SurfaceMaterials.box(parent, sizeWorld: [m(size.x), m(size.y), m(size.z)],
                origin: p(position.x, position.y, position.z), kind: scan,
                tint: scan == .oak ? 0xFFFFFF : color, name: name)
        }
        let resource = mesh("box") { .generateBox(size: 1, cornerRadius: 0.015) }
        return model(parent, resource, [m(size.x), m(size.y), m(size.z)], p(position.x, position.y, position.z), color,
            kind: kind, roughness: roughness, metallic: metallic, repeatCount: repeatCount, name: name)
    }
    @discardableResult
    private static func sphere(_ parent: Entity, _ size: SIMD3<Double>, _ position: SIMD3<Double>, _ color: UInt32,
                               kind: HouseholdMaterials.Kind = .plastic, roughness: Float = 0.5) -> ModelEntity {
        model(parent, mesh("sphere") { .generateSphere(radius: 0.5) }, [m(size.x), m(size.y), m(size.z)],
            p(position.x, position.y, position.z), color, kind: kind, roughness: roughness)
    }
    @discardableResult
    private static func cylinder(_ parent: Entity, radius: Double, height: Double, position: SIMD3<Double>, color: UInt32,
                                 kind: HouseholdMaterials.Kind = .metal, roughness: Float = 0.45, metallic: Float = 0) -> ModelEntity {
        model(parent, mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) }, [m(radius * 2), m(height), m(radius * 2)],
            p(position.x, position.y, position.z), color, kind: kind, roughness: roughness, metallic: metallic)
    }
    @discardableResult
    private static func rod(_ parent: Entity, _ start: SIMD3<Double>, _ end: SIMD3<Double>, radius: Double, color: UInt32,
                            kind: HouseholdMaterials.Kind = .metal, metallic: Float = 0) -> ModelEntity {
        rodWorld(parent, p(start.x, start.y, start.z), p(end.x, end.y, end.z), radius: m(radius), color: color, kind: kind, metallic: metallic)
    }
    @discardableResult
    private static func rodWorld(_ parent: Entity, _ start: SIMD3<Float>, _ end: SIMD3<Float>, radius: Float, color: UInt32,
                                 kind: HouseholdMaterials.Kind, metallic: Float = 0) -> ModelEntity {
        let delta = end - start
        let entity = model(parent, mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) },
            [radius * 2, simd_length(delta), radius * 2], (start + end) / 2, color, kind: kind, roughness: 0.45, metallic: metallic)
        entity.orientation = simd_quatf(from: [0, 1, 0], to: simd_normalize(delta)); return entity
    }

    @discardableResult
    private static func ring(_ parent: Entity, outer: Double, inner: Double, height: Double, position: SIMD3<Double>,
                             color: UInt32, kind: HouseholdMaterials.Kind) -> ModelEntity {
        let ratio = inner / outer
        let resource = mesh("ring-\(ratio)") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            let segments = 48
            func face(_ vertices: [SIMD3<Float>], normal: SIMD3<Float>, u: Float) {
                let base = UInt32(positions.count)
                positions += vertices; normals += Array(repeating: normal, count: 4)
                uv += [[u, 0], [u + 1 / Float(segments), 0], [u + 1 / Float(segments), 1], [u, 1]]
                if simd_dot(simd_cross(vertices[1] - vertices[0], vertices[2] - vertices[0]), normal) >= 0 {
                    indices += [base, base + 1, base + 2, base, base + 2, base + 3]
                } else { indices += [base, base + 2, base + 1, base, base + 3, base + 2] }
            }
            for index in 0..<segments {
                let a = Float(index) * .pi * 2 / Float(segments), b = Float(index + 1) * .pi * 2 / Float(segments)
                let u = Float(index) / Float(segments), radius = Float(ratio)
                let oa: SIMD3<Float> = [cos(a), 0.5, sin(a)], ob: SIMD3<Float> = [cos(b), 0.5, sin(b)]
                let ia: SIMD3<Float> = [cos(a) * radius, 0.5, sin(a) * radius]
                let ib: SIMD3<Float> = [cos(b) * radius, 0.5, sin(b) * radius]
                let down: SIMD3<Float> = [0, -1, 0]
                let radial: SIMD3<Float> = [cos((a + b) / 2), 0, sin((a + b) / 2)]
                face([oa, ob, ib, ia], normal: [0, 1, 0], u: u)
                face([ia, ib, ib + down, ia + down], normal: -radial, u: u)
                face([oa + down, ob + down, ib + down, ia + down], normal: down, u: u)
                face([oa, ob, ob + down, oa + down], normal: radial, u: u)
            }
            var descriptor = MeshDescriptor(name: "Original garage annulus")
            descriptor.positions = .init(positions); descriptor.normals = .init(normals)
            descriptor.textureCoordinates = .init(uv); descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
        return model(parent, resource, [m(outer), m(height), m(outer)], p(position.x, position.y, position.z), color,
            kind: kind, roughness: kind == .rubber ? 0.91 : 0.4, metallic: kind == .metal ? 0.72 : 0)
    }

    private static func quad(_ parent: Entity, vertices: [SIMD3<Float>], color: UInt32, name: String,
                             kind: HouseholdMaterials.Kind, repeatCount: SIMD2<Float>) {
        let resource = mesh(name) {
            var normal = simd_normalize(simd_cross(vertices[1] - vertices[0], vertices[2] - vertices[0]))
            let indices: [UInt32]
            if normal.y < 0 { normal = -normal; indices = [0, 2, 1, 0, 3, 2] }
            else { indices = [0, 1, 2, 0, 2, 3] }
            var descriptor = MeshDescriptor(name: name)
            descriptor.positions = .init(vertices); descriptor.normals = .init(Array(repeating: normal, count: 4))
            descriptor.textureCoordinates = .init([[0, 0], [1, 0], [1, 1], [0, 1]])
            descriptor.primitives = .triangles(indices); return try! MeshResource.generate(from: [descriptor])
        }
        _ = model(parent, resource, [1, 1, 1], .zero, color, kind: kind, roughness: 0.65, repeatCount: repeatCount, name: name)
    }
    private static func model(_ parent: Entity, _ mesh: MeshResource, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ color: UInt32,
                              kind: HouseholdMaterials.Kind, roughness: Float, metallic: Float = 0,
                              repeatCount: SIMD2<Float> = [1, 1], name: String = "") -> ModelEntity {
        let entity = ModelEntity(mesh: mesh, materials: [HouseholdMaterials.material(kind: kind, color: color,
            roughness: roughness, metallic: metallic, repeatCount: repeatCount)])
        entity.scale = size; entity.position = position; entity.name = name; parent.addChild(entity); return entity
    }
    private static func mesh(_ key: String, create: () -> MeshResource) -> MeshResource {
        if let existing = meshes[key] { return existing }
        let value = create(); meshes[key] = value; return value
    }
}
