import Foundation
import RealityKit
import TurboMietteCore
import simd
#if os(macOS)
import AppKit
private typealias ToyColor = NSColor
#else
import UIKit
private typealias ToyColor = UIColor
#endif

/// Original procedural toy models. World units are one hundred race units.
/// All geometry and surface detail are authored here and require no downloads.
@MainActor
enum WorldArt {
    private static var meshes: [String: MeshResource] = [:]
    private static var materials: [String: PhysicallyBasedMaterial] = [:]
    private static let porcelain: UInt32 = 0xF4FBFF
    private static let ink: UInt32 = 0x323441

    static let routeGuideName = "Suggested route"

    static func addRouteGuides(to parent: Entity, build: (Entity) -> Void) {
        let guides = Entity()
        guides.name = routeGuideName
        build(guides)
        parent.addChild(guides)
    }

    static func makeTable(track: BreakfastTrack, showRoute: Bool = true, finishLabel: String = "FIN", sprint: Bool = false) -> Entity {
        StudioAsset.beginTrack(track.id)
        if let setting = OutdoorArt.Setting(rawValue: track.id) {
            let world = OutdoorArt.makeWorld(track: track, setting: setting)
            addCheckpointGates(to: world, track: track, finishLabel: finishLabel)
            world.addChild(TrackArtPolish.make(track: track, showRoute: showRoute))
            return world
        }
        if track.id == "unicorn-bedroom" {
            let world = BedroomArt.makeWorld(track: track, showRoute: showRoute)
            addCheckpointGates(to: world, track: track, finishLabel: finishLabel)
            world.addChild(TrackArtPolish.make(track: track, showRoute: showRoute))
            return world
        }
        if track.id == "garage-workshop" {
            let world = GarageArt.makeWorld(track: track, showRoute: showRoute)
            addCheckpointGates(to: world, track: track, finishLabel: finishLabel)
            world.addChild(TrackArtPolish.make(track: track, showRoute: showRoute))
            return world
        }
        let world = Entity()
        world.name = "Breakfast table"
        let width = Float(track.size.x) * 0.01
        let depth = Float(track.size.y) * 0.01
        StudioAsset.addDetails("breakfast-details", to: world)
        StudioAsset.addDetails("kitchen-furniture", to: world)
        addKitchenFloor(to: world, tableWidth: width, tableDepth: depth)
        // Construct the actual tabletop around each void: the bridge is not
        // painted on a continuous surface, and a falling car can pass through.
        var cutsX: [Float] = [0, width]
        var cutsZ: [Float] = [0, depth]
        for gap in track.gaps {
            cutsX += [max(0, Float(gap.center.x - gap.size.x / 2) * 0.01), min(width, Float(gap.center.x + gap.size.x / 2) * 0.01)]
            cutsZ += [max(0, Float(gap.center.y - gap.size.y / 2) * 0.01), min(depth, Float(gap.center.y + gap.size.y / 2) * 0.01)]
        }
        cutsX = Array(Set(cutsX)).sorted()
        cutsZ = Array(Set(cutsZ)).sorted()
        for x in 0..<(cutsX.count - 1) {
            for z in 0..<(cutsZ.count - 1) {
                let cx = (cutsX[x] + cutsX[x + 1]) / 2
                let cz = (cutsZ[z] + cutsZ[z + 1]) / 2
                guard !track.gaps.contains(where: { $0.contains(TMVector(x: Double(cx * 100), y: Double(cz * 100))) }) else { continue }
                let top = SurfaceMaterials.box(world,
                    sizeWorld: [cutsX[x + 1] - cutsX[x], Float(HouseholdScale.world(meters: KitchenLayout.tableThickness)), cutsZ[z + 1] - cutsZ[z]],
                    origin: [cx, -Float(HouseholdScale.world(meters: KitchenLayout.tableThickness)) / 2 - 0.004, -cz],
                    kind: .oak, name: "Continuous oak tabletop around physical gaps")
                top.model?.materials = [SurfaceMaterials.breakfastOak()]
            }
        }
        // The calibrated oak maps supply the grain. Extra painted grain or
        // repeated fake joints would compete with it at the driver's height.
        // Physical gaps remain openings in the actual tabletop geometry.
        for obstacle in track.obstacles {
            let item = makeObject(kind: obstacle.kind.rawValue)
            item.name = obstacle.id
            let w = Float(obstacle.size.x) * 0.01
            item.scale = [w, obstacle.kind == .spoon ? w * 0.3 : w, Float(obstacle.size.y) * 0.01]
            item.position = [Float(obstacle.center.x) * 0.01, 0.005, -Float(obstacle.center.y) * 0.01]
            item.orientation = simd_quatf(angle: Float(obstacle.rotation), axis: [0, 1, 0])
            world.addChild(item)
            if obstacle.kind == .plate,
               let pastry = StudioAsset.instantiate(obstacle.id == "big-plate" ? "croissant" : "tartine") {
                pastry.position = item.position + [0, 0.014 * w, 0]
                pastry.scale = SIMD3(repeating: Float(HouseholdScale.world(meters: 1)))
                world.addChild(pastry)
            }
        }
        for hazard in track.hazards {
            let item: Entity
            if hazard.kind == .ruler {
                // Two drawing rulers share the full width of the physical bridge.
                item = Entity()
                for side: Float in [-1, 1] {
                    let ruler = makeObject(kind: "ruler")
                    ruler.scale = [1, 0.5, 0.5]
                    ruler.position.z = side * 0.25
                    item.addChild(ruler)
                }
            } else { item = makeObject(kind: hazard.kind.rawValue) }
            item.name = hazard.id
            let w = Float(hazard.size.x) * 0.01
            item.scale = [w, w, Float(hazard.size.y) * 0.01]
            let surfaceBase: Float
            switch hazard.kind {
            case .ruler:
                // Board top is 0.022 in the normalized ruler mesh; each
                // side-by-side board has half its parent vertical scale.
                surfaceBase = Float(HouseholdScale.world(meters: KitchenLayout.rulerContactHeight)) - 0.022 * w * 0.5
            case .toast:
                // Bread and its pore detail reach 0.1015. The small butter
                // pat remains a local bump, not the driving surface height.
                surfaceBase = Float(HouseholdScale.world(meters: KitchenLayout.toastContactHeight)) - 0.1015 * w
            default: surfaceBase = 0.012
            }
            item.position = [Float(hazard.center.x) * 0.01, surfaceBase, -Float(hazard.center.y) * 0.01]
            item.orientation = simd_quatf(angle: Float(hazard.rotation), axis: [0, 1, 0])
            world.addChild(item)
        }
        if showRoute {
            let path = sprint ? track.minimapLegs[0] : track.route + [track.route[0]]
            addRouteGuides(to: world) { addWayfinding(to: $0, track: track, path: path) }
        }
        addBreakfastDetails(to: world, track: track)
        KitchenArt.add(to: world, track: track)
        addCheckpointGates(to: world, track: track, finishLabel: finishLabel, sprint: sprint)
        world.addChild(TrackArtPolish.make(track: track, showRoute: showRoute))
        return world
    }

    private static func addKitchenFloor(to parent: Entity, tableWidth: Float, tableDepth: Float) {
        let tileSize = Float(HouseholdScale.world(meters: KitchenLayout.floorTileSize))
        let startX = Float(HouseholdScale.world(meters: KitchenLayout.roomMinX))
        let endX = Float(HouseholdScale.world(meters: KitchenLayout.roomMaxX))
        let startZ = -Float(HouseholdScale.world(meters: KitchenLayout.backWallY))
        let endZ = -Float(HouseholdScale.world(meters: KitchenLayout.roomMinY))
        let floorY = Float(KitchenLayout.floorHeight) * 0.01
        let columns = Int(ceil((endX - startX) / tileSize)), rows = Int(ceil((endZ - startZ) / tileSize))
        var tiles: [UInt32: [(Float, Float, Float, Float)]] = [:]
        for row in 0..<rows {
            for column in 0..<columns {
                let color: UInt32 = (row + column) % 2 == 0 ? 0xF3F7F5 : 0xD3E4EC
                let x = startX + Float(column) * tileSize
                let z = startZ + Float(row) * tileSize
                let w = min(tileSize, endX - x), d = min(tileSize, endZ - z)
                tiles[color, default: []].append((x + w / 2, z + d / 2, w - 0.018, d - 0.018))
            }
        }
        box(parent, size: [endX - startX, 0.06, endZ - startZ], at: [(startX + endX) / 2, floorY - 0.033, (startZ + endZ) / 2], color: 0xB8B9AA, roughness: 0.95, rounded: false)
        for (color, marks) in tiles {
            addSurfaceMarks(to: parent, marks: marks, y: floorY, color: color, name: "30 cm kitchen floor tiles")
        }
        let legWidth = Float(HouseholdScale.world(meters: KitchenLayout.tableLegWidth))
        let inset = Float(HouseholdScale.world(meters: KitchenLayout.tableLegInset))
        let legHeight = Float(HouseholdScale.world(meters: KitchenLayout.tableHeight - KitchenLayout.tableThickness))
        for x in [inset, tableWidth - inset] {
            for z in [-inset, -tableDepth + inset] {
                let leg = box(parent, size: [legWidth, legHeight, legWidth], at: [x, floorY + legHeight / 2, z], color: 0xAC8054, roughness: 0.72, rounded: false, surface: .wood, repeatCount: [1, 3])
                leg.name = "75 cm table supporting leg"
                box(parent, size: [legWidth + 0.015, 0.025, legWidth + 0.015], at: [x, floorY + 0.012, z], color: 0x67574B, roughness: 0.96)
            }
        }
        // The apron is split at the open extension joint, just like the top.
        for z in [-inset, -tableDepth + inset] {
            for interval in [(inset, Float(KitchenLayout.leafGap.center.x - KitchenLayout.leafGap.size.x / 2) * 0.01),
                             (Float(KitchenLayout.leafGap.center.x + KitchenLayout.leafGap.size.x / 2) * 0.01, tableWidth - inset)] {
                box(parent, size: [interval.1 - interval.0, 0.56, 0.14], at: [(interval.0 + interval.1) / 2, -0.55, z], color: 0xA97749, roughness: 0.78, rounded: false, surface: .wood)
            }
        }
        // Extension runners are below the driving surface, visible in the seam.
        for z in [-tableDepth * 0.36, -tableDepth * 0.64] {
            box(parent, size: [3.4, 0.12, 0.11], at: [Float(KitchenLayout.leafGap.center.x) * 0.01, -0.70, z], color: 0x71807C, roughness: 0.32, metallic: 0.7, rounded: false)
        }
    }

    static func makeRecoveryMarker(falling: Bool) -> Entity {
        let name = falling ? "Rescue-Fall.png" : "Rescue-Return.png"
        let marker: Entity
        if let material = StudioAsset.floorPrint(name) {
            let plane = MeshResource.generatePlane(width: 1.28, depth: 1.28)
            marker = ModelEntity(mesh: plane, materials: [material])
        } else {
            marker = Entity()
            _ = torus(marker, radius: 0.37, tube: 0.026, at: .zero,
                      color: falling ? 0xFFBB29 : 0x06E8EA, roughness: 0.48, minor: 6)
        }
        marker.name = name
        StudioLighting.disableShadows(in: marker)
        marker.isEnabled = false
        return marker
    }

    /// Original die-cast silhouettes. +X is forward; wheel attachment
    /// points and names intentionally retain the race renderer's contract.
    static func makeCar(driver: Driver, paint finish: ToyPaint = .stock) -> Entity {
        let car = Entity()
        car.name = "car-\(driver.id)"
        let paint = finish.tint ?? driver.factoryPaint
        let index = driver.portraitIndex
        box(car, size: [0.46, 0.028, 0.222], at: [0, 0.069, 0], color: 0x112347, roughness: 0.5)
        addDieCastWheels(to: car, index: index)
        if driver.id == "malia" {
            MaliaCarArt.build(on: car, iris: paint)
            RacingCarPolish.finish(car, driver: driver)
            return car
        }
        switch index {
        case 0: makeHotrod(car, paint: paint)
        case 1: makeBubbleHatch(car, paint: paint)
        case 2: makeVintageVan(car, paint: paint)
        case 3: makeBuggy(car, paint: paint)
        case 4: makeWedge(car, paint: paint)
        case 6: makePopRoadster(car, cyan: paint)
        default: makeButterCoupe(car, paint: paint)
        }
        RacingCarPolish.finish(car, driver: driver)
        return car
    }

    /// Lola's UI identity is pink, while her approved mascot roadster is cyan.
    private static func makePopRoadster(_ car: Entity, cyan: UInt32) {
        let pink: UInt32 = 0xFF2FA8, yellow: UInt32 = 0xFFE43B
        shell(car, id: "lola-roadster", sections: [
            (-0.265, 0.037, 0.098, 0.154), (-0.213, 0.122, 0.086, 0.204),
            (-0.115, 0.134, 0.082, 0.214), (-0.008, 0.127, 0.082, 0.201),
            (0.117, 0.132, 0.084, 0.182), (0.225, 0.118, 0.092, 0.16),
            (0.275, 0.035, 0.107, 0.145)], color: cyan, stripe: (0.060, pink))
        addWheelArches(to: car, color: cyan)
        let accent = Entity(); accent.position.z = -0.044; car.addChild(accent)
        ribbon(accent, id: "lola-yellow-hood", points: [(0.067360, 0.189618),
            (0.092800, 0.185635),
            (0.117000, 0.181569),
            (0.140616, 0.177268),
            (0.164208, 0.172691),
            (0.186792, 0.168065),
            (0.207384, 0.163621),
            (0.225000, 0.159582),
            (0.239512, 0.155769)], width: 0.012, color: yellow)
        sphere(car, size: [0.174, 0.041, 0.174], at: [-0.08, 0.211, 0], color: 0x102044, roughness: 0.52)
        let seat = box(car, size: [0.043, 0.083, 0.117], at: [-0.144, 0.246, 0], color: 0x123760, roughness: 0.48)
        seat.orientation = simd_quatf(angle: 0.16, axis: [0, 0, 1])
        for side: Float in [-1, 1] {
            rod(car, from: [-0.164, 0.185, side * 0.089], to: [-0.174, 0.354, side * 0.087], radius: 0.011, color: yellow)
            rod(car, from: [-0.174, 0.354, side * 0.087], to: [-0.174, 0.379, side * 0.057], radius: 0.011, color: yellow)
            sphere(car, size: [0.038, 0.023, 0.029], at: [0.005, 0.229, side * 0.145], color: yellow, roughness: 0.19, metallic: 0.18)
            rod(car, from: [0.004, 0.194, side * 0.111], to: [0.005, 0.226, side * 0.145], radius: 0.005, color: pink)
            box(car, size: [0.119, 0.044, 0.006], at: [-0.012, 0.157, side * 0.129], color: yellow, roughness: 0.24, metallic: 0.18)
            sphere(car, size: [0.038, 0.054, 0.048], at: [0.233, 0.161, side * 0.108], color: yellow, roughness: 0.15, metallic: 0.18)
            RacingCarPolish.finishHeadlight(sphere(car, size: [0.018, 0.039, 0.033], at: [0.251, 0.163, side * 0.108], color: 0xFFFABD, roughness: 0.10), color: 0xFFFABD)
            box(car, size: [0.023, 0.018, 0.069], at: [0.260, 0.107, side * 0.09], color: pink, roughness: 0.23, metallic: 0.18)
        }
        rod(car, from: [-0.174, 0.379, -0.057], to: [-0.174, 0.379, 0.057], radius: 0.011, color: yellow)
        sphere(car, size: [0.023, 0.061, 0.155], at: [0.271, 0.126, 0], color: 0xF2FAFF, roughness: 0.21, metallic: 0.52)
        sphere(car, size: [0.014, 0.042, 0.133], at: [0.283, 0.126, 0], color: 0x102044, roughness: 0.39)
        for y: Float in [0.115, 0.127, 0.139] {
            rod(car, from: [0.291, y, -0.055], to: [0.291, y, 0.055], radius: 0.0025, color: 0x486888)
        }
        CrewArt.lola.install(on: car) { seat in
            makePopDriver(seat, cyan: cyan, pink: pink, yellow: yellow)
        }
        addPopMegaphone(car, cyan: cyan, pink: pink, yellow: yellow)
        addTailLights(to: car, x: -0.249, y: 0.15, width: 0.091)
    }

    private static func makePopDriver(_ car: Entity, cyan: UInt32, pink: UInt32, yellow: UInt32) {
        let head = Entity(); head.name = "Lola star helmet"; head.position = [-0.083, 0.278, 0]; car.addChild(head)
        sphere(head, size: [0.140, 0.155, 0.140], at: [0, 0.027, 0], color: yellow, roughness: 0.23, metallic: 0.18)
        let helmetCrown: [(Float, Float)] = (-6...6).map { step in
            let x = Float(step) * 0.0108
            return (x, 0.027 + 0.0775 * sqrt(max(0, 1 - x * x / (0.070 * 0.070))))
        }
        ribbon(head, id: "lola-helmet-cyan", points: helmetCrown, width: 0.025, color: cyan)
        sphere(head, size: [0.040, 0.067, 0.102], at: [0.061, 0.012, 0], color: 0xECC29D, roughness: 0.62)
        for side: Float in [-1, 1] {
            sphere(head, size: [0.017, 0.045, 0.061], at: [0.077, 0.033, side * 0.027], color: 0x102044, roughness: 0.26)
            sphere(head, size: [0.012, 0.032, 0.047], at: [0.085, 0.035, side * 0.027], color: 0x295178, roughness: 0.20, metallic: 0.22)
            let gleam = sphere(head, size: [0.0015, 0.003, 0.024], at: [0.091, 0.041, side * 0.027], color: 0xADF0F4, roughness: 0.24)
            gleam.orientation = simd_quatf(angle: side * 0.16, axis: [1, 0, 0])
            sphere(car, size: [0.026, 0.025, 0.027], at: [0.025, 0.258, side * 0.036], color: pink, roughness: 0.27)
            rod(car, from: [-0.060, 0.242, side * 0.052], to: [0.019, 0.253, side * 0.038], radius: 0.015, color: cyan)
        }
        sphere(head, size: [0.014, 0.016, 0.017], at: [0.086, 0.005, 0], color: 0xE7AE89, roughness: 0.62)
        sphere(head, size: [0.008, 0.006, 0.024], at: [0.080, -0.015, 0], color: 0xD33E72, roughness: 0.45)
        let steering = Entity(); steering.position = [0.037, 0.241, 0]
        steering.orientation = simd_quatf(angle: -.pi / 2, axis: [0, 0, 1]); car.addChild(steering)
        torus(steering, radius: 0.040, tube: 0.006, at: .zero, color: 0x152342, roughness: 0.59)
        let star = cachedMesh("lola-curved-helmet-star") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            func append(_ x: Float, _ y: Float) {
                let z = 0.070 * sqrt(max(0.01, 1 - x * x / (0.070 * 0.070) - pow((y - 0.027) / 0.0775, 2))) + 0.0014
                positions.append([x, y, z])
                normals.append(simd_normalize(SIMD3<Float>(x / (0.070 * 0.070), (y - 0.027) / (0.0775 * 0.0775), z / (0.070 * 0.070))))
            }
            let center = SIMD2<Float>(-0.025, 0.060)
            let outline: [SIMD2<Float>] = (0..<10).map { point in
                let angle = Float(point) * .pi / 5 + .pi / 2
                let radius: Float = point % 2 == 0 ? 0.035 : 0.015
                return center + SIMD2<Float>(cos(angle), sin(angle)) * radius
            }
            // Subdivide before projecting so the sticker follows the curved
            // helmet instead of straight triangle chords cutting through it.
            func triangle(_ a: SIMD2<Float>, _ b: SIMD2<Float>, _ c: SIMD2<Float>, depth: Int) {
                if depth == 0 {
                    let first = UInt32(positions.count)
                    append(a.x, a.y); append(b.x, b.y); append(c.x, c.y)
                    indices += [first, first + 1, first + 2]
                    return
                }
                let ab = (a + b) / 2, bc = (b + c) / 2, ca = (c + a) / 2
                triangle(a, ab, ca, depth: depth - 1)
                triangle(ab, b, bc, depth: depth - 1)
                triangle(ca, bc, c, depth: depth - 1)
                triangle(ab, bc, ca, depth: depth - 1)
            }
            for point in 0..<10 { triangle(center, outline[point], outline[(point + 1) % 10], depth: 2) }
            var descriptor = MeshDescriptor(name: "Lola pink helmet star")
            descriptor.positions = MeshBuffers.Positions(positions); descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
        _ = model(head, mesh: star, size: [1, 1, 1], at: .zero, color: pink, roughness: 0.25, metallic: 0.18)
    }

    private static func addPopMegaphone(_ car: Entity, cyan: UInt32, pink: UInt32, yellow: UInt32) {
        rod(car, from: [-0.212, 0.196, 0.010], to: [-0.212, 0.335, 0.010], radius: 0.011, color: yellow)
        let horn = Entity(); horn.name = "Lola party megaphone"; horn.position = [-0.217, 0.331, -0.067]
        horn.orientation = simd_quatf(from: [0, 1, 0], to: simd_normalize(SIMD3<Float>(0, 0.10, 1))); car.addChild(horn)
        lathe(horn, profile: [(0, 0), (0.022, 0), (0.024, 0.122), (0.037, 0.181),
            (0.050, 0.205), (0.049, 0.213), (0.043, 0.204), (0.018, 0.130), (0, 0.130)], color: cyan, roughness: 0.21)
        lathe(horn, profile: [(0.0435, 0.206), (0.034, 0.183), (0.0185, 0.132)], color: pink, roughness: 0.25)
        torus(horn, radius: 0.047, tube: 0.005, at: [0, 0.211, 0], color: pink, roughness: 0.23)
        cylinder(horn, radius: 0.017, height: 0.002, at: [0, 0.132, 0], color: 0x7B126A, roughness: 0.54)
    }

    private static func makeButterCoupe(_ car: Entity, paint: UInt32) {
        shell(car, id: "coupe-body", sections: [
            (-0.275, 0.035, 0.09, 0.15), (-0.23, 0.117, 0.083, 0.197),
            (-0.15, 0.139, 0.081, 0.219), (-0.03, 0.13, 0.082, 0.198),
            (0.11, 0.137, 0.08, 0.179), (0.23, 0.119, 0.087, 0.157),
            (0.281, 0.035, 0.10, 0.143)], color: paint, stripe: (0.038, 0xFFF2AE))
        addWheelArches(to: car, color: paint)
        CrewArt.baron.install(on: car) { legacy in
            shell(legacy, id: "coupe-glass", sections: [
                (-0.18, 0.024, 0.19, 0.205), (-0.13, 0.085, 0.181, 0.258),
                (-0.062, 0.105, 0.181, 0.298), (0.017, 0.096, 0.181, 0.28),
                (0.105, 0.030, 0.175, 0.195)], color: 0x11264A, roughness: 0.095, metallic: 0.32, stripe: (0.03, 0xFFF2AE), frameColor: paint, frameBands: [-0.067, 0.023], roofColor: 0xFFF2CB)
        }
        for side: Float in [-1, 1] {
            rod(car, from: [0.023, 0.223, side * 0.099], to: [0.025, 0.23, side * 0.137], radius: 0.005, color: paint)
        }
        for z: Float in [-0.117, 0.117] {
            sphere(car, size: [0.041, 0.053, 0.041], at: [0.228, 0.158, z], color: 0xE7EAF4, roughness: 0.16, metallic: 0.72)
            RacingCarPolish.finishHeadlight(sphere(car, size: [0.033, 0.041, 0.034], at: [0.241, 0.16, z], color: 0xFFF6B0, roughness: 0.11), color: 0xFFF6B0)
            sphere(car, size: [0.043, 0.023, 0.025], at: [0.025, 0.231, z * 1.17], color: paint, roughness: 0.18, metallic: 0.18)
            box(car, size: [0.027, 0.004, 0.004], at: [-0.068, 0.194, z * 1.09], color: 0xF9F4C4, roughness: 0.22, metallic: 0.7)
        }
        box(car, size: [0.011, 0.025, 0.143], at: [0.278, 0.115, 0], color: 0x10244C, roughness: 0.4)
        for y: Float in [0.11, 0.119] { box(car, size: [0.013, 0.002, 0.128], at: [0.284, y, 0], color: 0xE5D18D, roughness: 0.19, metallic: 0.75) }
        addTailLights(to: car, x: -0.258, y: 0.142, width: 0.10)
    }

    private static func makeHotrod(_ car: Entity, paint: UInt32) {
        shell(car, id: "hotrod-body", sections: [(-0.277, 0.055, 0.089, 0.16),
            (-0.22, 0.124, 0.083, 0.20), (-0.115, 0.116, 0.084, 0.193),
            (-0.02, 0.09, 0.084, 0.173), (0.155, 0.084, 0.087, 0.175),
            (0.269, 0.062, 0.10, 0.15), (0.29, 0.02, 0.11, 0.14)], color: paint)
        addWheelArches(to: car, color: paint, front: false)
        sphere(car, size: [0.157, 0.039, 0.158], at: [-0.107, 0.199, 0], color: 0x132545, roughness: 0.46)
        CrewArt.rita.install(on: car) { legacy in
            let windshield = box(legacy, size: [0.015, 0.067, 0.155], at: [-0.012, 0.231, 0], color: 0x112E50, roughness: 0.12, metallic: 0.25)
            windshield.name = "Rita inset tinted windscreen"
            windshield.model?.materials = [RacingCarPolish.glass()]
            windshield.orientation = simd_quatf(angle: -0.24, axis: [0, 0, 1])
            rod(legacy, from: [-0.005, 0.265, -0.078], to: [-0.005, 0.265, 0.078], radius: 0.004, color: 0xE8F1F2)
            makeHelmet(parent: legacy, index: 0, at: [-0.115, 0.247, 0], color: paint)
        }
        for side: Float in [-1, 1] {
            rod(car, from: [-0.167, 0.175, side * 0.088], to: [-0.172, 0.356, side * 0.076], radius: 0.010, color: 0xD9EDF4)
            rod(car, from: [-0.172, 0.356, side * 0.076], to: [-0.172, 0.374, side * 0.050], radius: 0.010, color: 0xD9EDF4)
        }
        rod(car, from: [-0.172, 0.374, -0.050], to: [-0.172, 0.374, 0.050], radius: 0.010, color: 0xD9EDF4)
        for z: Float in [-0.035, 0.035] {
            sphere(car, size: [0.028, 0.034, 0.034], at: [0.285, 0.139, z], color: 0xD1E4EC, roughness: 0.2, metallic: 0.7)
            RacingCarPolish.finishHeadlight(sphere(car, size: [0.012, 0.025, 0.026], at: [0.299, 0.139, z], color: 0xFFF6BA, roughness: 0.12), color: 0xFFF6BA)
        }
        box(car, size: [0.073, 0.042, 0.078], at: [0.12, 0.189, 0], color: 0x273855, roughness: 0.3, metallic: 0.65)
        shell(car, id: "hotrod-scoop", sections: [(0.083, 0.025, 0.209, 0.225),
            (0.132, 0.042, 0.212, 0.239), (0.163, 0.038, 0.21, 0.234)], color: 0xD7E9F4, roughness: 0.2, metallic: 0.78)
        box(car, size: [0.006, 0.015, 0.060], at: [0.163, 0.222, 0], color: 0x091933, roughness: 0.55)
        ribbon(car, id: "hotrod-hood", points: [(-0.01, 0.177), (0.06, 0.18), (0.18, 0.175), (0.26, 0.157), (0.28, 0.146)], width: 0.025, color: 0xFFD62D)
        for side: Float in [-1, 1] {
            for index in 0..<3 {
                let x = Float(index) * 0.035 + 0.032
                rod(car, from: [x, 0.14, side * 0.078], to: [x - 0.024, 0.125, side * 0.132], radius: 0.009, color: 0xC2D9ED)
            }
            RacingCarPolish.finishHeadlight(sphere(car, size: [0.038, 0.043, 0.041], at: [0.254, 0.138, side * 0.092], color: 0xFFF5B9, roughness: 0.14), color: 0xFFF5B9)
            rod(car, from: [-0.20, 0.078, side * 0.117], to: [0.035, 0.083, side * 0.128], radius: 0.008, color: 0xABBFCD)
        }
        box(car, size: [0.012, 0.055, 0.105], at: [0.28, 0.129, 0], color: 0x101F3D, roughness: 0.35)
        for z: Float in [-0.036, -0.012, 0.012, 0.036] { box(car, size: [0.014, 0.044, 0.003], at: [0.286, 0.129, z], color: 0xDCE8EF, roughness: 0.22, metallic: 0.75) }
        addTailLights(to: car, x: -0.264, y: 0.132, width: 0.088)
    }

    private static func makeBubbleHatch(_ car: Entity, paint: UInt32) {
        shell(car, id: "hatch-body", sections: [(-0.26, 0.035, 0.1, 0.165),
            (-0.22, 0.122, 0.085, 0.195), (-0.10, 0.135, 0.081, 0.211),
            (0.095, 0.132, 0.083, 0.188), (0.215, 0.105, 0.095, 0.161),
            (0.261, 0.03, 0.113, 0.143)], color: paint)
        addWheelArches(to: car, color: paint)
        CrewArt.bob.install(on: car) { legacy in
            shell(legacy, id: "hatch-bubble", sections: [(-0.213, 0.031, 0.189, 0.208),
                (-0.151, 0.104, 0.191, 0.314), (-0.071, 0.114, 0.185, 0.368),
                (0.029, 0.105, 0.182, 0.341), (0.118, 0.067, 0.183, 0.256),
                (0.159, 0.022, 0.18, 0.198)], color: 0x082952, roughness: 0.09, metallic: 0.35, frameColor: 0x295CF5, frameBands: [-0.122, 0.069], roofColor: 0xFFF8DB)
        }
        for side: Float in [-1, 1] {
            rod(car, from: [0.035, 0.24, side * 0.10], to: [0.035, 0.251, side * 0.132], radius: 0.005, color: 0x295CF5)
            sphere(car, size: [0.029, 0.022, 0.029], at: [0.035, 0.251, side * 0.131], color: 0x295CF5, roughness: 0.18, metallic: 0.18)
            RacingCarPolish.finishHeadlight(sphere(car, size: [0.038, 0.029, 0.061], at: [0.233, 0.146, side * 0.073], color: 0xDAFEFF, roughness: 0.12), color: 0xDAFEFF)
            box(car, size: [0.027, 0.005, 0.005], at: [-0.01, 0.203, side * 0.129], color: 0xE0FCFF, roughness: 0.2, metallic: 0.7)
        }
        sphere(car, size: [0.022, 0.034, 0.153], at: [0.254, 0.11, 0], color: 0x214BD6, roughness: 0.33)
        sphere(car, size: [0.025, 0.026, 0.162], at: [-0.252, 0.114, 0], color: 0x214BD6, roughness: 0.33)
        addTailLights(to: car, x: -0.242, y: 0.157, width: 0.09)
    }

    private static func makeVintageVan(_ car: Entity, paint: UInt32) {
        CrewArt.papi.install(on: car) { cabin in
            makeLegacyCabin(cabin, paint: paint)
        }
        addWheelArches(to: car, color: paint)
        for side: Float in [-1, 1] {
            RacingCarPolish.finishHeadlight(sphere(car, size: [0.023, 0.032, 0.036], at: [0.267, 0.167, side * 0.077], color: 0xFFF6C8, roughness: 0.14), color: 0xFFF6C8)
        }
        box(car, size: [0.025, 0.027, 0.229], at: [0.269, 0.111, 0], color: 0xD4EDF7, roughness: 0.24, metallic: 0.65)
        box(car, size: [0.023, 0.028, 0.22], at: [-0.276, 0.112, 0], color: 0xD4EDF7, roughness: 0.24, metallic: 0.65)
        addTailLights(to: car, x: -0.279, y: 0.155, width: 0.093)
    }

    private static func makeLegacyCabin(_ car: Entity, paint: UInt32) {
        shell(car, id: "van-body", sections: [(-0.283, 0.054, 0.11, 0.245),
            (-0.25, 0.124, 0.086, 0.316), (-0.15, 0.133, 0.082, 0.326),
            (0.15, 0.132, 0.083, 0.326), (0.235, 0.116, 0.09, 0.306),
            (0.278, 0.04, 0.13, 0.264)], color: paint, roundness: 0.42)
        shell(car, id: "van-roof", sections: [(-0.252, 0.033, 0.30, 0.322),
            (-0.203, 0.108, 0.322, 0.352), (0.153, 0.108, 0.324, 0.353),
            (0.232, 0.039, 0.295, 0.325)], color: 0xFFF2C9)
        let windscreen = box(car, size: [0.013, 0.074, 0.189], at: [0.273, 0.259, 0], color: 0x123A60, roughness: 0.12, metallic: 0.25)
        windscreen.name = "Papi split glass windscreen"
        windscreen.model?.materials = [RacingCarPolish.glass()]
        windscreen.orientation = simd_quatf(angle: 0.10, axis: [0, 0, 1])
        box(car, size: [0.017, 0.077, 0.006], at: [0.28, 0.259, 0], color: 0xDAF6FF, roughness: 0.24)
        for side: Float in [-1, 1] {
            for x: Float in [-0.164, -0.061, 0.069] {
                let window = box(car, size: [x > 0 ? 0.091 : 0.072, 0.073, 0.0025], at: [x, 0.26, side * 0.134], color: 0x123A60, roughness: 0.11, metallic: 0.27)
                window.name = "Papi recessed side glazing"
                window.model?.materials = [RacingCarPolish.glass()]
            }
            box(car, size: [0.432, 0.023, 0.004], at: [-0.012, 0.205, side * 0.134], color: 0xBAEEFF, roughness: 0.35)
            box(car, size: [0.028, 0.004, 0.005], at: [0.078, 0.206, side * 0.137], color: 0xE0F4FF, roughness: 0.22, metallic: 0.65)
        }
        for z: Float in [-0.028, 0.028] { sphere(car, size: [0.011, 0.015, 0.066], at: [0.281, 0.204, z], color: 0xDBF6FF, roughness: 0.2, metallic: 0.55) }
    }

    private static func makeBuggy(_ car: Entity, paint: UInt32) {
        shell(car, id: "buggy-pod", sections: [(-0.239, 0.026, 0.105, 0.154),
            (-0.15, 0.083, 0.091, 0.176), (-0.04, 0.098, 0.093, 0.178),
            (0.125, 0.086, 0.092, 0.193), (0.226, 0.038, 0.102, 0.147)], color: paint)
        sphere(car, size: [0.139, 0.028, 0.127], at: [-0.07, 0.183, 0], color: 0x142C49, roughness: 0.62)
        for side: Float in [-1, 1] {
            rod(car, from: [-0.13, 0.15, side * 0.081], to: [-0.115, 0.329, side * 0.083], radius: 0.009, color: 0x163C6A)
            rod(car, from: [-0.115, 0.329, side * 0.083], to: [0.063, 0.297, side * 0.083], radius: 0.009, color: 0x163C6A)
            rod(car, from: [0.063, 0.297, side * 0.083], to: [0.10, 0.17, side * 0.073], radius: 0.009, color: 0x163C6A)
            for x: Float in [-0.155, 0.155] {
                rod(car, from: [x, 0.081, side * 0.14], to: [x * 0.70, 0.169, side * 0.061], radius: 0.008, color: 0xD0E8E8)
                let spring = cylinder(car, radius: 0.014, height: 0.053, at: [x * 0.84, 0.123, side * 0.105], color: 0xFF9B2A, roughness: 0.28, metallic: 0.25)
                spring.orientation = simd_quatf(angle: side * -0.61, axis: [1, 0, 0])
            }
        }
        rod(car, from: [-0.115, 0.329, -0.084], to: [-0.115, 0.329, 0.084], radius: 0.01, color: 0x163C6A)
        rod(car, from: [0.24, 0.115, -0.12], to: [0.24, 0.115, 0.12], radius: 0.01, color: 0xBFE8F5)
        CrewArt.gigi.install(on: car) { legacy in
            makeHelmet(parent: legacy, index: 3, at: [-0.06, 0.232, 0], color: paint)
        }
        for z: Float in [-0.077, -0.026, 0.026, 0.077] {
            sphere(car, size: [0.037, 0.037, 0.036], at: [0.157, 0.212, z], color: 0x153651, roughness: 0.4)
            RacingCarPolish.finishHeadlight(sphere(car, size: [0.014, 0.027, 0.027], at: [0.174, 0.214, z], color: 0xF2FFCF, roughness: 0.13), color: 0xF2FFCF)
        }
        addTailLights(to: car, x: -0.23, y: 0.134, width: 0.065)
    }

    private static func makeWedge(_ car: Entity, paint: UInt32) {
        shell(car, id: "wedge-body", sections: [(-0.284, 0.06, 0.093, 0.18),
            (-0.23, 0.137, 0.08, 0.214), (-0.11, 0.142, 0.077, 0.216),
            (0.10, 0.13, 0.078, 0.157), (0.239, 0.125, 0.081, 0.123),
            (0.287, 0.046, 0.092, 0.112)], color: paint, roundness: 0.36)
        CrewArt.prune.install(on: car) { legacy in
            shell(legacy, id: "wedge-glass", sections: [(-0.175, 0.058, 0.19, 0.235),
                (-0.108, 0.106, 0.187, 0.278), (-0.025, 0.106, 0.176, 0.258),
                (0.108, 0.062, 0.154, 0.166)], color: 0x171A4C, roughness: 0.09, metallic: 0.38, roundness: 0.34, frameColor: 0x7632CF, frameBands: [-0.109, -0.025])
            let roof = box(legacy, size: [0.08, 0.012, 0.153], at: [-0.12, 0.278, 0], color: 0xB8ED27, roughness: 0.19, metallic: 0.18)
            roof.model?.materials = [RacingCarPolish.paint(0xB8ED27)]
        }
        for z: Float in [-0.113, 0.113] {
            box(car, size: [0.026, 0.106, 0.014], at: [-0.23, 0.237, z], color: 0x442181, roughness: 0.29)
            box(car, size: [0.108, 0.054, 0.009], at: [-0.242, 0.291, z * 1.53], color: 0x4F259B, roughness: 0.24, metallic: 0.18)
            RacingCarPolish.finishHeadlight(box(car, size: [0.047, 0.014, 0.075], at: [0.224, 0.138, z * 0.72], color: 0xBEFFFF, roughness: 0.1), color: 0xBEFFFF)
            box(car, size: [0.104, 0.026, 0.01], at: [0.033, 0.149, z * 1.22], color: 0x6322A7, roughness: 0.31)
        }
        box(car, size: [0.118, 0.017, 0.354], at: [-0.242, 0.294, 0], color: 0x6CEAFF, roughness: 0.2, metallic: 0.18)
        box(car, size: [0.036, 0.015, 0.286], at: [0.264, 0.091, 0], color: 0x50238E, roughness: 0.32)
        ribbon(car, id: "wedge-hood", points: [(0.11, 0.163), (0.18, 0.143), (0.26, 0.126)], width: 0.022, color: 0xB8ED27)
        addTailLights(to: car, x: -0.281, y: 0.143, width: 0.105)
    }

    private static func addDieCastWheels(to car: Entity, index: Int) {
        for x: Float in [-0.155, 0.155] {
            for z: Float in [-0.148, 0.148] {
                let wheel = cylinder(car, radius: index == 3 ? 0.078 : 0.074, height: index == 3 ? 0.063 : 0.055,
                                     at: [x, 0.078, z], color: 0x101B30, roughness: 0.88)
                wheel.name = "wheel-\(x)-\(z)"
                wheel.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
                let side: Float = z > 0 ? 1 : -1
                torus(wheel, radius: 0.392, tube: 0.105, at: [0, side * 0.46, 0], color: 0x172239, roughness: 0.87)
                cylinder(wheel, radius: 0.291, height: 0.018, at: [0, side * 0.538, 0], color: 0x142744, roughness: 0.35, metallic: 0.6)
                RacingCarPolish.wheelDetails(on: wheel, index: index, side: side)
                cylinder(wheel, radius: 0.072, height: 0.033, at: [0, side * 0.558, 0], color: index == 6 ? 0xFF2FA8 : index == 3 ? 0xB8ED27 : 0xEFF8FF, roughness: 0.22, metallic: 0.6)
            }
        }
    }

    private static func addWheelArches(to car: Entity, color: UInt32, front: Bool = true) {
        let mesh = cachedMesh("rounded-die-cast-fender") {
            var descriptor = MeshDescriptor(name: "Rounded wheel arch")
            var vertices: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            let arcSteps = 28, ringSteps = 12
            for arc in 0...arcSteps {
                let a = -Float(0.05) + Float(arc) / Float(arcSteps) * (.pi + 0.1)
                for ring in 0...ringSteps {
                    let b = Float(ring) / Float(ringSteps) * 2 * .pi
                    vertices.append([cos(a) * (0.088 + cos(b) * 0.018), sin(a) * (0.088 + cos(b) * 0.018), sin(b) * 0.048])
                    normals.append(simd_normalize(SIMD3<Float>(cos(a) * cos(b) * 0.048, sin(a) * cos(b) * 0.048, sin(b) * 0.018)))
                    if arc < arcSteps && ring < ringSteps {
                        let i = UInt32(arc * (ringSteps + 1) + ring), n = UInt32(ringSteps + 1)
                        indices += [i, i + n, i + n + 1, i, i + n + 1, i + 1]
                    }
                }
            }
            descriptor.positions = MeshBuffers.Positions(vertices)
            descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
        for x: Float in front ? [-0.155, 0.155] : [-0.155] {
            for z: Float in [-0.131, 0.131] {
                _ = model(car, mesh: mesh, size: [1, 1, 1], at: [x, 0.078, z], color: color, roughness: 0.23, metallic: 0.18)
            }
        }
    }

    private static func addTailLights(to car: Entity, x: Float, y: Float, width: Float) {
        RacingCarPolish.rearLamps(on: car, x: x, y: y, width: width)
    }

    private static func rod(_ parent: Entity, from start: SIMD3<Float>, to end: SIMD3<Float>, radius: Float, color: UInt32) {
        let delta = end - start
        let length = simd_length(delta)
        guard length > 0.0001 else { return }
        let entity = cylinder(parent, radius: radius, height: length, at: (start + end) / 2, color: color, roughness: 0.29, metallic: 0.55)
        entity.orientation = simd_quatf(from: [0, 1, 0], to: delta / length)
    }

    /// Smooth longitudinal coachwork with a rounded rectangular cross-section.
    /// Section values are x, half-width, underside y and crown y.
    private static func shell(_ parent: Entity, id: String, sections: [(Float, Float, Float, Float)], color: UInt32,
                              roughness: Float = 0.23, metallic: Float = 0.18, roundness: Float = 0.68, stripe: (Float, UInt32)? = nil,
                              frameColor: UInt32? = nil, frameBands: [Float] = [], roofColor: UInt32? = nil) {
        var samples: [SIMD4<Float>] = []
        for index in 0..<(sections.count - 1) {
            let a = sections[max(0, index - 1)], b = sections[index]
            let c = sections[index + 1], d = sections[min(sections.count - 1, index + 2)]
            let p0 = SIMD4<Float>(a.0, a.1, a.2, a.3), p1 = SIMD4<Float>(b.0, b.1, b.2, b.3)
            let p2 = SIMD4<Float>(c.0, c.1, c.2, c.3), p3 = SIMD4<Float>(d.0, d.1, d.2, d.3)
            let constant = p1 * Float(2)
            let linear = p2 - p0
            let quadratic = p0 * Float(2) - p1 * Float(5) + p2 * Float(4) - p3
            let cubic = -p0 + p1 * Float(3) - p2 * Float(3) + p3
            for step in 0..<5 {
                let t = Float(step) / 5
                let sample = (constant + linear * t + quadratic * (t * t) + cubic * (t * t * t)) * Float(0.5)
                samples.append(sample)
            }
        }
        let end = sections.last!
        samples.append([end.0, end.1, end.2, end.3])
        let mesh = cachedMesh(id) {
            let sides = 32
            var vertices: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            var faceMaterials: [UInt32] = []
            for sample in samples {
                for side in 0...sides {
                    let angle = Float(side) * 2 * .pi / Float(sides)
                    let cosine = cos(angle), sine = sin(angle)
                    let z = max(0.002, sample.y) * (cosine < 0 ? -1 : 1) * pow(abs(cosine), roundness)
                    let vertical = (sine < 0 ? -1 : 1) * pow(abs(sine), roundness)
                    vertices.append([sample.x, (sample.z + sample.w) / 2 + (sample.w - sample.z) / 2 * vertical, z])
                }
            }
            for ring in samples.indices {
                for side in 0...sides {
                    let current = ring * (sides + 1) + side
                    let beforeRing = max(0, ring - 1) * (sides + 1) + side
                    let afterRing = min(samples.count - 1, ring + 1) * (sides + 1) + side
                    let beforeSide = ring * (sides + 1) + (side + sides - 1) % sides
                    let afterSide = ring * (sides + 1) + (side + 1) % sides
                    let normal = simd_cross(vertices[afterRing] - vertices[beforeRing], vertices[afterSide] - vertices[beforeSide])
                    normals.append(simd_length_squared(normal) > 1e-12 ? simd_normalize(normal) : [0, 1, 0])
                    if ring < samples.count - 1 && side < sides {
                        let i = UInt32(current), next = UInt32(sides + 1)
                        indices += [i, i + next, i + next + 1, i, i + next + 1, i + 1]
                        let x = (samples[ring].x + samples[ring + 1].x) / 2
                        let angle = (Float(side) + 0.5) * 2 * .pi / Float(sides)
                        let isRoof = sin(angle) > 0.83 && x > -0.15 && x < 0.025
                        let isFrame = x < -0.145 || frameBands.contains { abs(x - $0) < 0.007 }
                        let face: UInt32 = roofColor != nil && isRoof ? 2 : frameColor != nil && (isRoof || isFrame) ? 1 : 0
                        faceMaterials += [face, face]
                    }
                }
            }
            for (ring, normal) in [(0, SIMD3<Float>(-1, 0, 0)), (samples.count - 1, SIMD3<Float>(1, 0, 0))] {
                let sample = samples[ring]
                let center = UInt32(vertices.count)
                vertices.append([sample.x, (sample.z + sample.w) / 2, 0]); normals.append(normal)
                for side in 0..<sides {
                    let a = UInt32(ring * (sides + 1) + side), b = a + 1
                    indices += ring == 0 ? [center, a, b] : [center, b, a]
                    faceMaterials.append(frameColor != nil && ring == 0 ? 1 : 0)
                }
            }
            var descriptor = MeshDescriptor(name: id)
            descriptor.positions = MeshBuffers.Positions(vertices)
            descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            descriptor.materials = .perFace(faceMaterials)
            return try! MeshResource.generate(from: [descriptor])
        }
        let isGlass = id.contains("glass") || id.contains("bubble")
        var finish: [PhysicallyBasedMaterial] = [isGlass ? RacingCarPolish.glass(color) : RacingCarPolish.paint(color, roughness: roughness, metallic: metallic)]
        if let frameColor { finish.append(RacingCarPolish.paint(frameColor)) }
        if let roofColor { finish.append(RacingCarPolish.paint(roofColor)) }
        let body = ModelEntity(mesh: mesh, materials: finish)
        body.name = "Die-cast \(id)"
        parent.addChild(body)
        if let stripe {
            let supports = frameColor == nil ? samples : samples.filter { $0.x > -0.145 && $0.x < 0.022 }
            ribbon(parent, id: id + "-stripe", points: supports.map { ($0.x, $0.w) }, width: stripe.0, color: stripe.1)
        }
    }

    private static func ribbon(_ parent: Entity, id: String, points: [(Float, Float)], width: Float, color: UInt32) {
        let mesh = cachedMesh(id) {
            var vertices: [SIMD3<Float>] = [], indices: [UInt32] = []
            for (x, y) in points { vertices += [[x, y + 0.002, width / 2], [x, y + 0.002, -width / 2]] }
            for i in 0..<(points.count - 1) {
                let base = UInt32(i * 2)
                indices += [base, base + 2, base + 3, base, base + 3, base + 1]
            }
            var descriptor = MeshDescriptor(name: id)
            descriptor.positions = MeshBuffers.Positions(vertices)
            descriptor.normals = MeshBuffers.Normals(Array(repeating: [0, 1, 0], count: vertices.count))
            descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
        _ = model(parent, mesh: mesh, size: [1, 1, 1], at: .zero, color: color, roughness: 0.26, metallic: 0.05)
    }

    static func makeObject(kind: String) -> Entity {
        let object = Entity()
        switch kind {
        case "plate":
            lathe(object, profile: [(0, 0.009), (0.35, 0.009), (0.49, 0.037), (0.5, 0.05), (0.48, 0.055), (0.36, 0.028), (0.28, 0.014), (0, 0.014)], color: porcelain, roughness: 0.19, surface: .ceramic)
            torus(object, radius: 0.435, tube: 0.006, at: [0, 0.047, 0], color: 0x3B6AFF, roughness: 0.2)
            torus(object, radius: 0.46, tube: 0.003, at: [0, 0.052, 0], color: 0x3B6AFF, roughness: 0.2)
            for i in 0..<6 { sphere(object, size: [0.016, 0.008, 0.012], at: [Float(i * 13 % 17) * 0.013 - 0.1, 0.025, Float(i * 7 % 13) * 0.016 - 0.09], color: 0xC49658, roughness: 0.96) }
        case "cup", "mug":
            let body = Entity(); body.position.x = -0.07; object.addChild(body)
            lathe(body, profile: [(0, 0.01), (0.28, 0.01), (0.32, 0.08), (0.355, 0.6), (0.349, 0.635), (0.321, 0.642), (0.307, 0.61), (0.28, 0.11), (0, 0.09)], color: porcelain, roughness: 0.17, surface: .ceramic)
            if let cup = body.children.first as? ModelEntity { cup.model?.materials = [ToySurfaceArt.breakfastCeramic()] }
            let drink = LiquidSurfaces.drink(radius: 0.302)
            drink.position = [0, 0.585, 0]; body.addChild(drink)
            let handle = torus(object, radius: 0.155, tube: 0.044, at: [0.333, 0.355, 0], color: porcelain, roughness: 0.18)
            handle.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
            torus(body, radius: 0.327, tube: 0.008, at: [0, 0.31, 0], color: 0x04BFDE, roughness: 0.26)
        case "cereal":
            torus(object, radius: 0.335, tube: 0.16, at: [0, 0.16, 0], color: 0xD9A34F, roughness: 0.9)
                .model?.materials = [SurfaceCraft.material(.cereal, repeatCount: [4, 1])]
            for index in 0..<11 {
                let angle = Float(index) * .pi * 2 / 11
                sphere(object, size: [0.064, 0.022, 0.039], at: [cos(angle) * 0.335, 0.313, sin(angle) * 0.335], color: index % 2 == 0 ? 0xEAC16E : 0xBC833C, roughness: 1)
            }
        case "spoon":
            sphere(object, size: [0.37, 0.056, 0.88], at: [-0.306, 0.045, 0], color: 0xB8C7CC, roughness: 0.21, metallic: 0.78)
            sphere(object, size: [0.30, 0.02, 0.69], at: [-0.318, 0.076, 0], color: 0xDCE3E0, roughness: 0.17, metallic: 0.82)
            box(object, size: [0.66, 0.027, 0.22], at: [0.13, 0.055, 0], color: 0xBACBD0, roughness: 0.23, metallic: 0.8, surface: .metal)
            sphere(object, size: [0.14, 0.03, 0.29], at: [0.43, 0.055, 0], color: 0xBACBD0, roughness: 0.23, metallic: 0.8)
        case "butter":
            sphere(object, size: [1.12, 0.05, 1.20], at: [0, 0.035, 0], color: 0x77D7F1, roughness: 0.2)
            box(object, size: [0.80, 0.23, 0.70], at: [0, 0.16, 0], color: 0xF3D477, roughness: 0.42,
                finish: SurfaceCraft.material(.butter))
            box(object, size: [0.76, 0.012, 0.66], at: [0, 0.276, 0], color: 0xFFE49A, roughness: 0.36)
            for x: Float in [-0.15, 0.10, 0.26] { box(object, size: [0.006, 0.003, 0.57], at: [x, 0.284, 0], color: 0xEACA72, roughness: 0.54, rounded: false) }
        case "sugar":
            box(object, size: [0.91, 0.83, 0.91], at: [0, 0.415, 0], color: 0xF2F0DE, roughness: 0.97,
                finish: SurfaceCraft.material(.sugar, repeatCount: [2, 2]))
            for index in 0..<23 {
                let x = Float(index * 17 % 79) / 100 - 0.39
                let z = Float(index * 31 % 79) / 100 - 0.39
                sphere(object, size: [0.025, 0.012, 0.024], at: [x, 0.835, z], color: index % 3 == 0 ? 0xDFE0D4 : 0xFFFAE7, roughness: 1)
            }
        case "napkin":
            box(object, size: [1, 0.014, 1], at: [0, 0.008, 0], color: 0xE9F7FF, roughness: 1, rounded: false, surface: .fabric, repeatCount: [3, 3])
            for x: Float in [-0.43, -0.39, 0.39, 0.43] { box(object, size: [0.014, 0.003, 0.96], at: [x, 0.017, 0], color: 0x477CF1, roughness: 1, rounded: false) }
            for z: Float in [-0.42, 0.42] { box(object, size: [0.97, 0.003, 0.018], at: [0, 0.018, z], color: 0x477CF1, roughness: 1, rounded: false) }
            for i in 0..<16 { box(object, size: [0.98, 0.001, 0.0015], at: [0, 0.017, Float(i) * 0.06 - 0.45], color: 0xC5DFEC, roughness: 1, rounded: false) }
        case "jam", "coffee":
            object.addChild(LiquidSurfaces.spill(kind == "jam" ? .jam : .coffee))
        case "toast":
            object.addChild(ToySurfaceArt.breakfastToast())
            let pat = box(object, size: [0.30, 0.025, 0.29], at: [0.055, 0.113, -0.02], color: 0xF8D87C, roughness: 0.45)
            pat.orientation = simd_quatf(angle: 0.17, axis: [0, 1, 0])
        case "ruler":
            box(object, size: [1, 0.020, 1], at: [0, 0.012, 0], color: 0xE6BD69, roughness: 0.52, rounded: false, surface: .wood, repeatCount: [2, 1])
            box(object, size: [0.99, 0.003, 0.025], at: [0, 0.024, -0.485], color: 0xFFDF8A, roughness: 0.6, rounded: false)
            for i in 0...30 {
                let major = i % 5 == 0
                box(object, size: [0.004, 0.002, major ? 0.27 : 0.14], at: [Float(i) / 30 * 0.94 - 0.47, 0.024, -0.49 + (major ? 0.135 : 0.07)], color: 0x76563A, roughness: 0.7, rounded: false)
            }
            for index in 0..<7 {
                let number = String(index * 5)
                let mesh = cachedMesh("ruler-label-" + number) {
                    MeshResource.generateText(number, extrusionDepth: 0.0001, font: .systemFont(ofSize: 0.07, weight: .medium), containerFrame: .zero, alignment: .left, lineBreakMode: .byClipping)
                }
                let label = ModelEntity(mesh: mesh, materials: [material(0x8B673F, roughness: 0.7)])
                label.orientation = simd_quatf(angle: -.pi / 2, axis: [1, 0, 0])
                // The ruler mesh is normalized independently along length and
                // width. Counteract that stretch so printed numbers retain
                // their shape and stay within the 30 cm board ends.
                label.scale.x = Float(KitchenLayout.rulerWidth / KitchenLayout.rulerLength)
                label.position = [Float(index) / 6 * 0.91 - 0.465, 0.025, -0.11]
                object.addChild(label)
            }
        default:
            sphere(object, size: [0.7, 0.32, 0.53], at: [0, 0.15, 0], color: 0xC49A5F, roughness: 0.95)
        }
        return object
    }

    private static func makeHelmet(parent: Entity, index: Int, at position: SIMD3<Float>, color: UInt32) {
        let head = Entity(); head.name = "Driver head"; head.position = position; parent.addChild(head)
        sphere(head, size: [0.135, 0.145, 0.135], at: [0, 0.021, 0], color: color, roughness: 0.3)
        sphere(head, size: [0.041, 0.069, 0.099], at: [0.060, 0.012, 0], color: index == 1 ? 0x9D775B : 0xE3B187, roughness: 0.64)
        box(head, size: [0.018, 0.032, 0.116], at: [0.076, 0.031, 0], color: index == 1 ? 0x58B6C4 : 0x343947, roughness: 0.17)
        if index == 0 {
            let stem = box(head, size: [0.026, 0.064, 0.022], at: [-0.015, 0.111, 0], color: 0x709952, roughness: 0.75)
            stem.orientation = simd_quatf(angle: -0.38, axis: [0, 0, 1])
        } else if index == 2 {
            for z: Float in [-0.026, 0.026] { sphere(head, size: [0.027, 0.026, 0.066], at: [0.083, -0.010, z], color: 0xFFF0CC, roughness: 0.9) }
        } else if index == 3 {
            for z: Float in [-0.047, 0.047] {
                sphere(head, size: [0.045, 0.047, 0.041], at: [0.015, 0.092, z], color: 0xA5CD7C, roughness: 0.48)
                sphere(head, size: [0.014, 0.024, 0.021], at: [0.037, 0.093, z], color: ink, roughness: 0.3)
            }
        } else if index == 4 {
            for i in 0..<4 { box(head, size: [0.023, 0.047 + Float(i % 2) * 0.02, 0.022], at: [Float(i) * 0.027 - 0.044, 0.1, 0], color: 0xF2A0D0, roughness: 0.5) }
        } else if index == 5 {
            cylinder(head, radius: 0.047, height: 0.031, at: [0, 0.092, 0], color: 0xEAC666, roughness: 0.24, metallic: 0.6)
            for i in 0..<5 {
                let a = Float(i) * .pi * 2 / 5
                box(head, size: [0.015, 0.039, 0.015], at: [cos(a) * 0.036, 0.12, sin(a) * 0.036], color: 0xF0D27B, roughness: 0.24, metallic: 0.6)
            }
        }
    }

    // Web keeps its original instanced geometry and paints the stripes at load.
    private static let finishBeam: MeshResource? = {
        #if WEB_ASSET_EXPORT
        return nil
        #else
        let beam = FinishBeam()
        var mesh = MeshDescriptor(name: "Indoor finish")
        mesh.positions = .init(beam.positions)
        mesh.normals = .init(beam.normals)
        mesh.primitives = .triangles(beam.indices)
        mesh.materials = .perFace(beam.finishes)
        return try? MeshResource.generate(from: [mesh])
        #endif
    }()

    /// These small plastic arches use the simulation's actual crossing planes.
    /// Their inner post edges mark the accepted width; they add no collisions.
    /// Keeping them in the static world also includes them in native map renders.
    private static func addCheckpointGates(to parent: Entity, track: BreakfastTrack, finishLabel: String, sprint: Bool = false) {
        // Sprint keeps the "1" badge and marks its crossing plane with the finish beam and checks.
        let gates = sprint ? [track.checkpoints[0]] : track.checkpoints + [track.finishLine]
        for (index, gate) in gates.enumerated() {
            let finish = index == track.checkpoints.count
            let color = GatePaint.colour(index: index, finish: finish)
            let marker = Entity()
            marker.name = finish ? "finish-line-arch" : "checkpoint-arch-\(index + 1)"
            let angle = Float(atan2(gate.forward.y, gate.forward.x))
            let outdoor = OutdoorArt.Setting(rawValue: track.id) != nil
            let frame = CockpitGateFrame(outdoor: outdoor)
            let baseHeight = track.elevation(at: gate.center)
            marker.position = [Float(gate.center.x) * 0.01, Float(baseHeight) * 0.01 + frame.lift, -Float(gate.center.y) * 0.01]
            marker.orientation = simd_quatf(angle: angle, axis: [0, 1, 0])
            parent.addChild(marker)
            let width = Float(gate.width) * 0.01
            let height = frame.height
            let postRadius = frame.postRadius
            let side = TMVector(x: -gate.forward.y, y: gate.forward.x)
            for sign: Float in [-1, 1] {
                let lateral = sign * (width / 2 + postRadius)
                let foot = gate.center - side * Double(lateral * 100)
                let footHeight = Float(track.elevation(at: foot) - baseHeight) * 0.01
                cylinder(marker, radius: postRadius * 2.1, height: 0.030,
                         at: [0, footHeight + 0.015, lateral], color: ink, roughness: 0.36)
                cylinder(marker, radius: postRadius, height: height - footHeight,
                         at: [0, (height + footHeight) / 2, lateral], color: outdoor ? color : porcelain, roughness: 0.28)
                for band in 0..<4 {
                    cylinder(marker, radius: postRadius + 0.001, height: 0.07,
                             at: [0, height - 0.13 - Float(band) * 0.16, lateral], color: outdoor ? porcelain : color, roughness: 0.25)
                }
                sphere(marker, size: [0.11, 0.11, 0.11], at: [0, height, lateral], color: color, roughness: 0.2)
            }
            if outdoor {
                // A coloured tubular arch is visible at wheel height against trees or snow.
                let count = 18, span = width / 2 + postRadius
                for segment in 0..<count {
                    let a = Float(segment) * .pi / Float(count), b = Float(segment+1) * .pi / Float(count)
                    let start = SIMD3<Float>(0, height + frame.rise * sin(a), span * cos(a))
                    let end = SIMD3<Float>(0, height + frame.rise * sin(b), span * cos(b))
                    rod(marker, from: start, to: end, radius: frame.railRadius, color: finish && segment.isMultiple(of: 3) ? ink : color)
                }
            } else if finish || sprint, let beam = finishBeam {
                let rail = ModelEntity(mesh: beam, materials: [material(color, roughness: 0.25), material(ink, roughness: 0.3)])
                rail.position = [0, height, 0]
                rail.scale = [1, 1, width + postRadius * 2]
                marker.addChild(rail)
            } else {
                box(marker, size: [0.095, frame.railRadius * 2, width + postRadius * 2], at: [0, height, 0], color: color, roughness: 0.25)
                box(marker, size: [0.099, 0.015, width + postRadius * 2], at: [0, height - 0.025, 0], color: ink, roughness: 0.3)
            }
            // A top-facing number stays upright in the race camera on every
            // orientation, including the garage's rotated scenery coordinates.
            // Put the number beside the opening so it never hides a car as
            // it crosses the line in the near-overhead gameplay view.
            // After the dollhouse, its opaque roof covers one post in the
            // race camera. Keep this sign on the exposed side of that arch.
            let badgeSide: Float = track.id == "unicorn-bedroom" && index == 1 ? -1 : 1
            box(marker, size: [0.065, 0.055, 0.30], at: [0, height, badgeSide * (width / 2 + 0.15)], color: color, roughness: 0.25)
            let badge = Entity()
            badge.position = [0, height + 0.045, badgeSide * (width / 2 + 0.30)]
            if outdoor { badge.scale = [1.32, 1.32, 1.32] }
            badge.orientation = simd_quatf(angle: -angle, axis: [0, 1, 0])
            marker.addChild(badge)
            cylinder(badge, radius: finish ? 0.34 : 0.25, height: 0.042, at: [0, 0, 0], color: ink, roughness: 0.25)
            cylinder(badge, radius: finish ? 0.31 : 0.22, height: 0.046, at: [0, 0.008, 0], color: color, roughness: 0.24)
            let text = finish ? finishLabel : String(index + 1)
            let mesh = cachedMesh("checkpoint-label-" + text) {
                MeshResource.generateText(text, extrusionDepth: 0.002,
                    font: .systemFont(ofSize: finish ? (text.count > 3 ? 0.13 : 0.21) : 0.35, weight: .black),
                    containerFrame: .zero, alignment: .center, lineBreakMode: .byClipping)
            }
            let label = ModelEntity(mesh: mesh, materials: [material(ink, roughness: 0.8)])
            let bounds = label.visualBounds(relativeTo: label)
            label.orientation = simd_quatf(angle: -.pi / 2, axis: [1, 0, 0])
            label.position = [-bounds.center.x, 0.034, bounds.center.y]
            badge.addChild(label)
            // The checkered band straddles the exact plane at local x = 0.
            let cells = 10
            for row in 0..<2 {
                for column in 0..<cells {
                    box(marker, size: [0.06, 0.004, width / Float(cells)],
                        at: [Float(row) * 0.06 - 0.03, 0.002, (Float(column) + 0.5) * width / Float(cells) - width / 2],
                        color: (row + column).isMultiple(of: 2) ? (finish || sprint ? ink : color) : porcelain,
                        roughness: 0.85, rounded: false)
                }
            }
            // Short chevrons show the accepted crossing direction, not a
            // mandatory path to follow between checkpoints.
            for offset: Float in [-0.26, 0.26] {
                for sign: Float in [-1, 1] {
                    let arm = box(marker, size: [0.15, 0.004, 0.04],
                        at: [offset - 0.02, 0.004, sign * 0.044], color: color, roughness: 0.85, rounded: false)
                    arm.orientation = simd_quatf(angle: sign * .pi / 4, axis: [0, 1, 0])
                }
            }
        }
    }

    private static func addWayfinding(to parent: Entity, track: BreakfastTrack, path: [TMVector]) {
        // Small tape arrows suggest the usual route. Only the numbered
        // checkpoint arches are mandatory; shortcuts between them are free.
        var tapeVertices: [UInt32: [SIMD3<Float>]] = [:]
        var dashIndex = 0
        for index in path.indices.dropLast() {
            let point = path[index]
            let next = path[index + 1]
            let direction = (next - point).normalized
            let side = TMVector(x: -direction.y, y: direction.x)
            let marker = Entity()
            marker.name = "suggested-route-arrow-\(index)"
            var markerHeight: Float = 0.008
            if let hazard = track.hazards.last(where: { $0.contains(point) }) {
                let width = Float(hazard.size.x) * 0.01
                switch hazard.kind {
                case .wood, .cloth, .ice: markerHeight = Float(track.elevation(at: point)) * 0.01 + 0.022
                case .jam: markerHeight = 0.025 + width * 0.026
                case .coffee, .oil: markerHeight = 0.025 + width * 0.007
                case .toast: markerHeight = 0.025 + width * 0.12
                case .ruler: markerHeight = 0.025 + width * 0.024
                }
            }
            marker.position = [Float(point.x) * 0.01, markerHeight, -Float(point.y) * 0.01]
            marker.orientation = simd_quatf(angle: Float(atan2(direction.y, direction.x)), axis: [0, 1, 0])
            for sign: Float in [-1, 1] {
                let arm = box(marker, size: [0.27, 0.003, 0.058], at: [-0.04, 0, sign * 0.073], color: 0x007FD7, roughness: 0.93, rounded: false)
                arm.orientation = simd_quatf(angle: sign * .pi / 4, axis: [0, 1, 0])
            }
            parent.addChild(marker)
            for distance in stride(from: 42.0, to: max(42, point.distance(to: next) - 25), by: 95) {
                let center = point + direction * distance
                let corners = [center - direction * 7.5 - side * 1.5,
                               center + direction * 7.5 - side * 1.5,
                               center + direction * 7.5 + side * 1.5,
                               center - direction * 7.5 + side * 1.5]
                guard corners.allSatisfy({ track.isSupported($0) && track.surface(at: $0) == .table }) else { continue }
                let color: UInt32 = dashIndex % 3 == 0 ? 0x007FD7 : 0xF3FEFF
                tapeVertices[color, default: []] += corners.map { [Float($0.x) * 0.01, 0.006, -Float($0.y) * 0.01] }
                dashIndex += 1
            }
        }
        for (color, vertices) in tapeVertices {
            var descriptor = MeshDescriptor(name: "Breakfast tape route \(color)")
            var indices: [UInt32] = []
            for index in stride(from: 0, to: vertices.count, by: 4) {
                let base = UInt32(index)
                indices += [base, base + 1, base + 2, base, base + 2, base + 3]
            }
            descriptor.positions = MeshBuffers.Positions(vertices)
            descriptor.normals = MeshBuffers.Normals(Array(repeating: [0, 1, 0], count: vertices.count))
            descriptor.primitives = .triangles(indices)
            if let mesh = try? MeshResource.generate(from: [descriptor]) {
                let tape = ModelEntity(mesh: mesh, materials: [material(color, roughness: 0.95)])
                tape.name = "route-centerline-\(color)"
                parent.addChild(tape)
            }
        }
    }

    private static func addBreakfastDetails(to parent: Entity, track: BreakfastTrack) {
        // A small scattering of crumbs belongs to breakfast, not to collision.
        for index in 0..<26 {
            let x = Float(230 + (index * 139) % Int(track.size.x - 460)) * 0.01
            let z = -Float(240 + (index * 191) % Int(track.size.y - 480)) * 0.01
            sphere(parent, size: [0.035 + Float(index % 3) * 0.01, 0.017, 0.024], at: [x, 0.014, z], color: index % 3 == 0 ? 0xB78749 : 0xE9C37E, roughness: 0.98)
        }
    }

    private static func addSurfaceMarks(to parent: Entity, marks: [(Float, Float, Float, Float)], y: Float, color: UInt32, name: String = "Wood grain") {
        guard !marks.isEmpty else { return }
        var descriptor = MeshDescriptor(name: "\(name) \(color)")
        var positions: [SIMD3<Float>] = []
        var uvs: [SIMD2<Float>] = []
        var indices: [UInt32] = []
        for (x, z, width, depth) in marks {
            let base = UInt32(positions.count)
            positions += [[x - width / 2, y, z + depth / 2], [x + width / 2, y, z + depth / 2],
                          [x + width / 2, y, z - depth / 2], [x - width / 2, y, z - depth / 2]]
            uvs += [[0, 0], [1, 0], [1, 1], [0, 1]]
            indices += [base, base + 1, base + 2, base, base + 2, base + 3]
        }
        descriptor.positions = MeshBuffers.Positions(positions)
        descriptor.textureCoordinates = MeshBuffers.TextureCoordinates(uvs)
        descriptor.normals = MeshBuffers.Normals(Array(repeating: [0, 1, 0], count: positions.count))
        descriptor.primitives = .triangles(indices)
        if let mesh = try? MeshResource.generate(from: [descriptor]) {
            let finish = name == "30 cm kitchen floor tiles" ? HouseholdMaterials.material(kind: .ceramic, color: color, roughness: 0.68) : material(color, roughness: 0.84)
            parent.addChild(ModelEntity(mesh: mesh, materials: [finish]))
        }
    }

    /// Solid paint and plastic share a unit mesh for each bevel radius. Keep
    /// two triangles across each flat panel. At radius 0.5 the core shrinks
    /// to a point, giving a sphere without pinched poles or a doubled equator.
    /// Adjacent faces use the same projection and normal along each seam.
    static func mouldedPart(radius: Float) -> MeshResource {
        #if !WEB_ASSET_EXPORT
        let inner = Float(0.5) - radius
        let steps = inner == 0 ? 6 : 4
        let edge = (0...steps).map { inner + radius * Float($0) / Float(steps) }
        let grid = edge.dropFirst(inner == 0 ? 1 : 0).reversed().map { -$0 } + edge
        var points = [SIMD3<Float>](), normals = [SIMD3<Float>](), indices = [UInt32]()
        for axis in 0..<3 {
            for side: Float in [-1, 1] {
                let base = points.count
                for v in grid {
                    for u in grid {
                        var p = SIMD3<Float>.zero
                        p[axis] = side * 0.5
                        p[(axis + 1) % 3] = u
                        p[(axis + 2) % 3] = v
                        let core = simd_clamp(p, SIMD3(repeating: -inner), SIMD3(repeating: inner))
                        let normal = simd_normalize(p - core)
                        points.append(core + radius * normal)
                        normals.append(normal)
                    }
                }
                for row in 0..<(grid.count - 1) {
                    for column in 0..<(grid.count - 1) {
                        let a = UInt32(base + row * grid.count + column)
                        let b = a + UInt32(grid.count)
                        if side > 0 { indices += [a, a + 1, b, b, a + 1, b + 1] }
                        else { indices += [a, b, a + 1, b, b + 1, a + 1] }
                    }
                }
            }
        }
        var descriptor = MeshDescriptor(name: "Moulded toy part")
        descriptor.positions = .init(points)
        descriptor.normals = .init(normals)
        descriptor.primitives = .triangles(indices)
        if let block = try? MeshResource.generate(from: [descriptor]) { return block }
        #endif
        if radius == 0.5 { return .generateSphere(radius: radius) }
        return .generateBox(size: 1, cornerRadius: radius)
    }

    @discardableResult
    private static func box(_ parent: Entity, size: SIMD3<Float>, at position: SIMD3<Float>, color: UInt32, roughness: Float, metallic: Float = 0, rounded: Bool = true, surface: HouseholdMaterials.Kind? = nil, repeatCount: SIMD2<Float> = [1, 1], finish: PhysicallyBasedMaterial? = nil) -> ModelEntity {
        #if !WEB_ASSET_EXPORT
        // Keep RealityKit's original UVs for all textured surfaces.
        if rounded && surface == nil && finish == nil {
            let mesh = cachedMesh("moulded-box") { mouldedPart(radius: 0.10) }
            return model(parent, mesh: mesh, size: size, at: position, color: color, roughness: roughness, metallic: metallic)
        }
        #endif
        let key = rounded ? "rounded-box" : "box"
        let mesh = cachedMesh(key) { MeshResource.generateBox(size: 1, cornerRadius: rounded ? 0.10 : 0) }
        let entity = model(parent, mesh: mesh, size: size, at: position, color: color, roughness: roughness, metallic: metallic)
        if let surface { entity.model?.materials = [HouseholdMaterials.material(kind: surface, color: color, roughness: roughness, metallic: metallic, repeatCount: repeatCount)] }
        if let finish { entity.model?.materials = [finish] }
        return entity
    }

    @discardableResult
    private static func sphere(_ parent: Entity, size: SIMD3<Float>, at position: SIMD3<Float>, color: UInt32, roughness: Float, metallic: Float = 0) -> ModelEntity {
        let mesh = cachedMesh("sphere") { mouldedPart(radius: 0.5) }
        return model(parent, mesh: mesh, size: size, at: position, color: color, roughness: roughness, metallic: metallic)
    }

    @discardableResult
    private static func cylinder(_ parent: Entity, radius: Float, height: Float, at position: SIMD3<Float>, color: UInt32, roughness: Float, metallic: Float = 0) -> ModelEntity {
        let mesh = cachedMesh("cylinder") { MeshResource.generateCylinder(height: 1, radius: 0.5) }
        return model(parent, mesh: mesh, size: [radius * 2, height, radius * 2], at: position, color: color, roughness: roughness, metallic: metallic)
    }

    @discardableResult
    private static func torus(_ parent: Entity, radius: Float, tube: Float, at position: SIMD3<Float>, color: UInt32, roughness: Float, minor: Int = 12) -> ModelEntity {
        let key = "torus-\(radius)-\(tube)-\(minor)"
        let mesh = cachedMesh(key) {
            var descriptor = MeshDescriptor(name: key)
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            let major = 40
            for a in 0...major {
                let angle = Float(a) * 2 * .pi / Float(major)
                for b in 0...minor {
                    let around = Float(b) * 2 * .pi / Float(minor)
                    let normal: SIMD3<Float> = [cos(angle) * cos(around), sin(around), sin(angle) * cos(around)]
                    positions.append([cos(angle) * radius + normal.x * tube, normal.y * tube, sin(angle) * radius + normal.z * tube])
                    normals.append(normal)
                    if a < major && b < minor {
                        let i = UInt32(a * (minor + 1) + b), n = UInt32(minor + 1)
                        indices += [i, i + n + 1, i + n, i, i + 1, i + n + 1]
                    }
                }
            }
            descriptor.positions = MeshBuffers.Positions(positions)
            descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? MeshResource.generateSphere(radius: radius)
        }
        return model(parent, mesh: mesh, size: [1, 1, 1], at: position, color: color, roughness: roughness)
    }

    private static func lathe(_ parent: Entity, profile: [(Float, Float)], color: UInt32, roughness: Float, surface: HouseholdMaterials.Kind? = nil) {
        let key = "lathe-\(profile)"
        let mesh = cachedMesh(key) {
            var descriptor = MeshDescriptor(name: "Lathed porcelain")
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            var uvs: [SIMD2<Float>] = []
            let low = profile.map(\.1).min() ?? 0, high = profile.map(\.1).max() ?? 1
            let sides = 64
            for ring in profile.indices {
                let before = profile[max(0, ring - 1)], after = profile[min(profile.count - 1, ring + 1)]
                let radial = after.1 - before.1, vertical = before.0 - after.0
                for side in 0...sides {
                    let angle = Float(side) * 2 * .pi / Float(sides)
                    positions.append([cos(angle) * profile[ring].0, profile[ring].1, sin(angle) * profile[ring].0])
                    uvs.append([Float(side) / Float(sides), (profile[ring].1 - low) / max(0.001, high - low)])
                    let normal = SIMD3<Float>(cos(angle) * radial, vertical, sin(angle) * radial)
                    normals.append(simd_length_squared(normal) > 0.00001 ? simd_normalize(normal) : [0, 1, 0])
                    if ring < profile.count - 1 && side < sides {
                        let i = UInt32(ring * (sides + 1) + side), n = UInt32(sides + 1)
                        indices += [i, i + n, i + n + 1, i, i + n + 1, i + 1]
                    }
                }
            }
            descriptor.positions = MeshBuffers.Positions(positions)
            descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.textureCoordinates = MeshBuffers.TextureCoordinates(uvs)
            descriptor.primitives = .triangles(indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? MeshResource.generateSphere(radius: 0.5)
        }
        let entity = model(parent, mesh: mesh, size: [1, 1, 1], at: .zero, color: color, roughness: roughness)
        if let surface { entity.model?.materials = [HouseholdMaterials.material(kind: surface, color: color, roughness: roughness)] }
    }

    private static func model(_ parent: Entity, mesh: MeshResource, size: SIMD3<Float>, at position: SIMD3<Float>, color: UInt32, roughness: Float, metallic: Float = 0) -> ModelEntity {
        let entity = ModelEntity(mesh: mesh, materials: [material(color, roughness: roughness, metallic: metallic)])
        entity.scale = size
        entity.position = position
        parent.addChild(entity)
        return entity
    }

    private static func material(_ hex: UInt32, roughness: Float, metallic: Float = 0) -> PhysicallyBasedMaterial {
        let key = "\(hex)-\(roughness)-\(metallic)"
        if let material = materials[key] { return material }
        var value = PhysicallyBasedMaterial()
        value.baseColor = .init(tint: ToyColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1))
        value.roughness = .init(floatLiteral: roughness)
        value.metallic = .init(floatLiteral: metallic)
        if metallic == 0.18 {
            value.clearcoat = .init(floatLiteral: 0.7)
            value.clearcoatRoughness = .init(floatLiteral: 0.16)
        }
        materials[key] = value
        return value
    }

    private static func cachedMesh(_ key: String, create: () -> MeshResource) -> MeshResource {
        if let mesh = meshes[key] { return mesh }
        let mesh = create()
        meshes[key] = mesh
        return mesh
    }
}
