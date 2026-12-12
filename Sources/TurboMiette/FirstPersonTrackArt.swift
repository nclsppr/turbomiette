import Foundation
import RealityKit
import TurboMietteCore
import simd

/// Completes the existing cutaway rooms only when the driver sits in the car.
/// The original room geometry, household scale and checkpoint planes stay shared.
@MainActor
enum FirstPersonTrackArt {
    private static let boxMesh = MeshResource.generateBox(size: 1)
    private static let sphereMesh = MeshResource.generateSphere(radius: 0.5)
    private static let cylinderMesh = MeshResource.generateCylinder(height: 1, radius: 0.5)
    private static var detailMeshes: [String: MeshResource] = [:]
    private static var labels: [String: MeshResource] = [:]

    static func make(track: BreakfastTrack, finishLabel: String = "FIN") -> Entity {
        let group = Entity(); group.name = "First person room enclosure and checkpoint signs"
        let width = Float(track.size.x) * 0.01, depth = Float(track.size.y) * 0.01
        if let setting = OutdoorArt.Setting(rawValue: track.id) {
            OutdoorArt.horizon(track: track, setting: setting, in: group)
        } else if track.id == "unicorn-bedroom" {
            let height = Float(UnicornBedroomLayout.wallHeight) * 0.01
            let wallpaper = HouseholdMaterials.material(kind: .paper, color: 0xD6F1FF, roughness: 0.91, repeatCount: [6, 4])
            box(group, [0.16, height, depth + 0.32], [width + 0.08, height / 2, -depth / 2], wallpaper)
            box(group, [width + 0.32, height, 0.16], [width / 2, height / 2, 0.08], wallpaper)
            box(group, [width + 0.32, 0.12, depth + 0.32], [width / 2, height + 0.06, -depth / 2],
                HouseholdMaterials.material(kind: .paper, color: 0xFFF5FE, roughness: 0.94))
            let skirting = HouseholdMaterials.material(kind: .wood, color: 0xFFF5FE, roughness: 0.65)
            box(group, [0.10, 0.72, depth], [width - 0.02, 0.36, -depth / 2], skirting)
            box(group, [width, 0.72, 0.10], [width / 2, 0.36, -0.02], skirting)
            addBedroomWallDetails(to: group)
            StudioAsset.addDetails("bedroom-walls", to: group)
        } else if track.id == "garage-workshop" {
            let height: Float = Float(HouseholdScale.world(meters: 2.4))
            let concrete = HouseholdMaterials.material(kind: .concrete, color: 0xD3DADD, roughness: 0.85, repeatCount: [18, 10])
            // GarageArt rotates its authored room by π. The open sides are
            // therefore the global x = 0 and z = 0 sides, not the authored ones.
            box(group, [0.80, height, depth + 0.80], [-0.44, height / 2, -depth / 2], concrete, scan: .plaster, tint: 0xD3DADD)
            box(group, [width + 0.80, height, 0.80], [width / 2, height / 2, 0.44], concrete, scan: .plaster, tint: 0xD3DADD)
            box(group, [width + 0.80, 0.12, depth + 0.80], [width / 2, height + 0.06, -depth / 2],
                HouseholdMaterials.material(kind: .concrete, color: 0xEAE4D5, roughness: 0.94), scan: .plaster, tint: 0xEAE4D5)
            let trim = HouseholdMaterials.material(kind: .plastic, color: 0x1759E9, roughness: 0.38)
            box(group, [0.12, 1.04, depth], [0.06, 0.52, -depth / 2], trim)
            box(group, [width, 1.04, 0.12], [width / 2, 0.52, -0.06], trim)
            addGarageWallDetails(to: group)
            StudioAsset.addDetails("workshop-walls", to: group)
        } else {
            let minX = Float(HouseholdScale.world(meters: KitchenLayout.roomMinX))
            let maxX = Float(HouseholdScale.world(meters: KitchenLayout.roomMaxX))
            let frontZ = -Float(HouseholdScale.world(meters: KitchenLayout.roomMinY))
            let backZ = -Float(HouseholdScale.world(meters: KitchenLayout.backWallY))
            let roomWidth = maxX - minX, roomDepth = frontZ - backZ
            let floor = Float(KitchenLayout.floorHeight) * 0.01
            let height = Float(HouseholdScale.world(meters: KitchenLayout.roomHeight))
            let wall = HouseholdMaterials.material(kind: .paper, color: 0xF0E7CD, roughness: 0.90, repeatCount: [10, 5])
            for x in [minX - 0.32, maxX + 0.32] {
                box(group, [0.60, height, roomDepth], [x, floor + height / 2, (frontZ + backZ) / 2], wall)
            }
            box(group, [roomWidth, height, 0.60], [(minX + maxX) / 2, floor + height / 2, frontZ + 0.32], wall)
            box(group, [roomWidth, 0.12, roomDepth], [(minX + maxX) / 2, floor + height + 0.06, (frontZ + backZ) / 2], wall)
            addKitchenWallDetails(to: group)
            StudioAsset.addDetails("kitchen-walls", to: group)
        }

        let ink = HouseholdMaterials.material(kind: .plastic, color: 0x102448, roughness: 0.52)
        for (index, gate) in (track.checkpoints + [track.finishLine]).enumerated() {
            let finish = index == track.checkpoints.count
            let sign = Entity(); sign.name = finish ? "Cockpit finish sign" : "Cockpit checkpoint sign \(index + 1)"
            let outside = OutdoorArt.Setting(rawValue: track.id) != nil
            sign.position = [Float(gate.center.x) * 0.01, Float(track.elevation(at: gate.center)) * 0.01 + (outside ? 1.67 : 1.025), -Float(gate.center.y) * 0.01]
            if outside { sign.scale = [1.30,1.30,1.30] }
            sign.orientation = simd_quatf(angle: Float(atan2(gate.forward.y, gate.forward.x)), axis: [0, 1, 0])
            group.addChild(sign)
            let label = finish ? finishLabel : String(index + 1)
            let panelWidth: Float = finish ? 0.70 : 0.38
            let color: UInt32 = finish ? 0xFFF035 : [0xFFF035, 0x00DCEC, 0xFF329B][index % 3]
            box(sign, [0.055, 0.285, panelWidth], .zero, ink)
            box(sign, [0.006, 0.245, panelWidth - 0.040], [-0.031, 0, 0],
                HouseholdMaterials.material(kind: .plastic, color: color, roughness: 0.40))
            let mesh: MeshResource
            if let existing = labels[label] { mesh = existing }
            else {
                mesh = MeshResource.generateText(label, extrusionDepth: 0.003,
                    font: .systemFont(ofSize: label.count > 3 ? 0.14 : 0.205, weight: .black), containerFrame: .zero,
                    alignment: .center, lineBreakMode: .byClipping)
                labels[label] = mesh
            }
            let text = ModelEntity(mesh: mesh, materials: [UnlitMaterial(color: nativeColor(0x102448))])
            let bounds = text.visualBounds(relativeTo: text)
            text.orientation = simd_quatf(angle: -.pi / 2, axis: [0, 1, 0])
            text.position = [-0.037, -bounds.center.y, -bounds.center.x]
            sign.addChild(text)
            // The accepted approach reads the sign above the 0.80-high arch;
            // the full opening below remains free, including on the raised bed.
            box(sign, [0.035, 0.105, 0.035], [0, -0.195, 0], ink)
        }
        configureShadows(in: group)
        group.isEnabled = false
        return group
    }

    /// Decoration is measured in metres, on the newly completed walls. The
    /// cabinets and dishes start above one metre from the room floor; nothing
    /// introduces an unmodelled obstacle on a driving surface.
    private static func addKitchenWallDetails(to parent: Entity) {
        let floor = -KitchenLayout.tableHeight
        let blue = HouseholdMaterials.material(kind: .plastic, color: 0x164AD5, roughness: 0.28)
        let cream = HouseholdMaterials.material(kind: .wood, color: 0xF3EAD7, roughness: 0.61)
        let porcelain = HouseholdMaterials.material(kind: .ceramic, color: 0xF9FBEB, roughness: 0.17)
        let mint = HouseholdMaterials.material(kind: .ceramic, color: 0x0BDDEC, roughness: 0.18)
        let shelf = assembly(parent, name: "Wall-mounted kitchen crockery shelf",
            at: [KitchenLayout.roomMaxX - 0.007, floor + 1.60, -0.28], yaw: -.pi / 2)
        metricBox(shelf, [1.22, 0.80, 0.022], [0, 0, 0], blue)
        for x: Double in [-0.60, 0.60] { metricBox(shelf, [0.025, 0.85, 0.18], [x, 0, 0.078], cream) }
        for y: Double in [-0.40, -0.035, 0.40] { metricBox(shelf, [1.25, 0.027, 0.20], [0, y, 0.085], cream) }
        let pink = HouseholdMaterials.material(kind: .plastic, color: 0xFF2FAD, roughness: 0.34)
        for y: Double in [-0.40, -0.035, 0.40] { metricBox(shelf, [1.25, 0.016, 0.012], [0, y, 0.190], pink) }
        for (index, x) in [-0.37, 0.29].enumerated() {
            let cup = metricModel(shelf, mesh: cupMesh(), size: [0.15, 0.19, 0.15], at: [x, -0.38, 0.084], material: index == 0 ? porcelain : mint)
            cup.name = "Glazed kitchen cup"
            metricModel(shelf, mesh: handleMesh(), size: [0.061, 0.085, 0.023], at: [x + 0.078, -0.31, 0.084], material: index == 0 ? porcelain : mint)
        }
        for x: Double in [-0.34, 0.29] {
            let plate = metricModel(shelf, mesh: cupMesh(), size: [0.25, 0.030, 0.25], at: [x, 0.19, 0.044], material: porcelain)
            plate.name = "Upright kitchen plate"
            plate.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
        }

        let clock = assembly(parent, name: "Kitchen wall clock facing the tabletop",
            at: [KitchenLayout.roomMaxX - 0.009, floor + 1.75, 0.76], yaw: -.pi / 2)
        let brass = HouseholdMaterials.material(kind: .metal, color: 0xCCAB62, roughness: 0.33, metallic: 0.54)
        let ink = HouseholdMaterials.material(kind: .plastic, color: 0x243C57, roughness: 0.54)
        for (size, z, material) in [(SIMD3<Double>(0.44, 0.025, 0.44), 0.013, brass), (SIMD3<Double>(0.397, 0.012, 0.397), 0.030, porcelain)] {
            let disc = metricModel(clock, mesh: cylinderMesh, size: size, at: [0, 0, z], material: material)
            disc.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
        }
        metricModel(clock, mesh: clockTicksMesh(), size: [0.37, 0.37, 1], at: [0, 0, 0.039], material: ink)
        for (length, angle) in [(0.10, 0.73), (0.15, -0.93)] {
            let hand = metricModel(clock, mesh: boxMesh, size: [0.012, length, 0.008],
                                   at: [-sin(angle) * length / 2, cos(angle) * length / 2, 0.042], material: ink)
            hand.orientation = simd_quatf(angle: Float(angle), axis: [0, 0, 1])
        }
        let print = assembly(parent, name: "Bright original kitchen spoon print",
            at: [KitchenLayout.roomMaxX - 0.010, floor + 1.56, 1.53], yaw: -.pi / 2)
        let yellow = HouseholdMaterials.material(kind: .plastic, color: 0xFFE436, roughness: 0.44)
        metricBox(print, [0.46, 0.58, 0.014], .zero, pink)
        metricBox(print, [0.40, 0.52, 0.009], [0, 0, 0.012], yellow)
        metricBox(print, [0.025, 0.29, 0.007], [0, -0.055, 0.021], blue)
        metricModel(print, mesh: sphereMesh, size: [0.12, 0.17, 0.012], at: [0, 0.13, 0.020], material: blue)
    }

    private static func addBedroomWallDetails(to parent: Entity) {
        let cream = HouseholdMaterials.material(kind: .plastic, color: 0xFFF5E5, roughness: 0.55)
        let lavender = HouseholdMaterials.material(kind: .wood, color: 0x164AD5, roughness: 0.49)
        let yellow = HouseholdMaterials.material(kind: .plastic, color: 0xFFE337, roughness: 0.48)
        let door = assembly(parent, name: "Bedroom human-scale door on completed wall", at: [3.397, 1.01, -0.73], yaw: -.pi / 2)
        metricBox(door, [0.84, 2.04, 0.014], [0, 0, -0.008], cream)
        metricBox(door, [0.76, 1.99, 0.009], [0, -0.017, 0.004], lavender)
        metricModel(door, mesh: sphereMesh, size: [0.045, 0.045, 0.025], at: [0.29, -0.02, 0.020], material: yellow)

        let decoration = assembly(parent, name: "Original bedroom cloud and star garland", at: [3.396, 1.62, -2.15], yaw: -.pi / 2)
        let cord = HouseholdMaterials.material(kind: .fabric, color: 0xD8BC94, roughness: 0.90)
        metricModel(decoration, mesh: garlandCordMesh(), size: [1.80, 1, 1], at: [0, 0.32, 0.013], material: cord)
        let colors: [UInt32] = [0xFF28AE, 0x0BDDEC, 0xFFE337, 0x164AD5, 0x7947F1]
        for index in 0..<5 {
            let x = Double(index) * 0.34 - 0.68
            let flag = metricModel(decoration, mesh: flagMesh(), size: [0.15, 0.19, 1], at: [x, 0.25 + x * x * 0.055, 0.018],
                                   material: HouseholdMaterials.material(kind: .plastic, color: colors[index], roughness: 0.62))
            flag.name = "Bright bedroom paper bunting"
        }
        for (x, y, diameter) in [(-0.69, -0.15, 0.25), (0.0, 0.01, 0.30), (0.67, -0.12, 0.23)] {
            metricModel(decoration, mesh: starMesh(), size: [diameter, diameter, 1], at: [x, y, 0.023], material: yellow)
        }
        for (index, x) in [-0.41, 0.38].enumerated() {
            let color = index == 0 ? cream : HouseholdMaterials.material(kind: .plastic, color: 0x0BDDEC, roughness: 0.38)
            for (offset, y, width, height) in [(-0.12, -0.30, 0.25, 0.13), (0.0, -0.265, 0.30, 0.22), (0.14, -0.30, 0.26, 0.15)] {
                metricModel(decoration, mesh: sphereMesh, size: [width, height, 0.022], at: [x + offset, y, 0.023], material: color)
            }
        }
        let poster = assembly(parent, name: "Original fuchsia bedroom star poster", at: [2.05, 1.41, -0.006], yaw: .pi)
        let fuchsia = HouseholdMaterials.material(kind: .paper, color: 0xFF28AE, roughness: 0.76)
        metricBox(poster, [0.66, 0.78, 0.015], .zero, lavender)
        metricBox(poster, [0.60, 0.72, 0.008], [0, 0, 0.012], fuchsia)
        metricModel(poster, mesh: starMesh(), size: [0.37, 0.37, 1], at: [0, 0.08, 0.023], material: yellow)
        for index in 0..<3 {
            metricBox(poster, [0.37 - Double(index) * 0.065, 0.014, 0.003], [0, -0.20 - Double(index) * 0.047, 0.022], cream)
        }
    }

    private static func addGarageWallDetails(to parent: Entity) {
        let steel = HouseholdMaterials.material(kind: .metal, color: 0xB4C0C8, roughness: 0.46, metallic: 0.48)
        let dark = HouseholdMaterials.material(kind: .metal, color: 0x4D6174, roughness: 0.57, metallic: 0.38)
        let door = assembly(parent, name: "Human-scale twin-panel garage door", at: [0.003, 1.105, -1.15], yaw: .pi / 2)
        let yellow = HouseholdMaterials.material(kind: .metal, color: 0xFFE436, roughness: 0.34, metallic: 0.24)
        for x: Double in [-0.48, 0.48] { metricBox(door, [0.93, 1.97, 0.022], [x, 0, 0.004], steel) }
        for y: Double in [-0.72, -0.36, 0, 0.36, 0.72] { metricBox(door, [1.91, 0.024, 0.010], [0, y, 0.019], dark) }
        for x: Double in [-1.005, 1.005] { metricBox(door, [0.050, 2.07, 0.025], [x, 0, 0.009], dark) }
        metricBox(door, [2.06, 0.055, 0.025], [0, 1.035, 0.009], yellow)
        for x: Double in [-0.981, 0.981] {
            metricBox(door, [0.024, 1.90, 0.018], [x, 0, 0.035], steel)
            let roller = metricModel(door, mesh: cylinderMesh, size: [0.071, 0.021, 0.071], at: [x, 0.84, 0.048], material: dark)
            roller.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
        }

        let cabinet = assembly(parent, name: "Blue workshop wall cabinet above the circuit", at: [0.010, 1.42, -3.33], yaw: .pi / 2)
        let blue = HouseholdMaterials.material(kind: .metal, color: 0x1759E9, roughness: 0.30, metallic: 0.35)
        let navy = HouseholdMaterials.material(kind: .metal, color: 0x25405E, roughness: 0.52, metallic: 0.35)
        metricBox(cabinet, [0.77, 0.72, 0.12], [0, 0, 0.066], navy)
        for x: Double in [-0.19, 0.19] {
            metricBox(cabinet, [0.37, 0.68, 0.021], [x, 0, 0.137], blue)
            metricBox(cabinet, [0.012, 0.115, 0.012], [x > 0 ? 0.044 : -0.044, 0, 0.156], yellow)
        }
        let plate = assembly(parent, name: "Original yellow garage bolt print", at: [1.95, 1.52, -0.012], yaw: .pi)
        metricBox(plate, [0.62, 0.45, 0.013], .zero, blue)
        metricBox(plate, [0.56, 0.39, 0.006], [0, 0, 0.011], yellow)
        for index in 0..<3 {
            let angle = Float(index) * .pi / 3
            let stripe = metricModel(plate, mesh: boxMesh, size: [0.19, 0.065, 0.003], at: [0, 0.015, 0.016], material: blue)
            stripe.orientation = simd_quatf(angle: angle, axis: [0, 0, 1])
        }
        metricModel(plate, mesh: sphereMesh, size: [0.067, 0.067, 0.003], at: [0, 0.015, 0.019], material: yellow)
    }

    private static func assembly(_ parent: Entity, name: String, at meters: SIMD3<Double>, yaw: Float) -> Entity {
        let group = Entity(); group.name = name
        group.position = world(meters)
        group.orientation = simd_quatf(angle: yaw, axis: [0, 1, 0]); parent.addChild(group)
        return group
    }

    private static func metricBox(_ parent: Entity, _ size: SIMD3<Double>, _ position: SIMD3<Double>, _ material: any Material) {
        metricModel(parent, mesh: boxMesh, size: size, at: position, material: material)
    }

    @discardableResult private static func metricModel(_ parent: Entity, mesh: MeshResource, size: SIMD3<Double>, at meters: SIMD3<Double>, material: any Material) -> ModelEntity {
        let model = ModelEntity(mesh: mesh, materials: [material]); model.scale = world(size); model.position = world(meters); parent.addChild(model); return model
    }

    private static func world(_ meters: SIMD3<Double>) -> SIMD3<Float> {
        SIMD3<Float>(meters / HouseholdScale.metersPerWorldUnit)
    }

    private static func detailMesh(_ name: String, make: () -> MeshResource) -> MeshResource {
        if let existing = detailMeshes[name] { return existing }
        let value = make(); detailMeshes[name] = value; return value
    }

    private static func cupMesh() -> MeshResource {
        detailMesh("open glazed dish") {
            let profile: [(Float, Float)] = [(0, 0), (0.32, 0), (0.37, 0.04), (0.47, 0.72), (0.50, 0.80), (0.43, 0.80), (0.40, 0.72), (0.30, 0.12), (0, 0.12)]
            let steps = 48
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            for ring in profile.indices {
                let before = profile[max(0, ring - 1)], after = profile[min(profile.count - 1, ring + 1)]
                for side in 0...steps {
                    let a = Float(side) * .pi * 2 / Float(steps)
                    positions.append([cos(a) * profile[ring].0, profile[ring].1, sin(a) * profile[ring].0])
                    let n = SIMD3<Float>(cos(a) * (after.1 - before.1), before.0 - after.0, sin(a) * (after.1 - before.1))
                    normals.append(simd_length_squared(n) > 0.00001 ? simd_normalize(n) : [0, 1, 0])
                    uv.append([Float(side) / Float(steps), profile[ring].1 / 0.80])
                    if ring < profile.count - 1 && side < steps {
                        let i = UInt32(ring * (steps + 1) + side), n = UInt32(steps + 1)
                        indices += [i, i + n, i + n + 1, i, i + n + 1, i + 1]
                    }
                }
            }
            var descriptor = MeshDescriptor(name: "Open glazed household dish")
            descriptor.positions = MeshBuffers.Positions(positions); descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.textureCoordinates = MeshBuffers.TextureCoordinates(uv); descriptor.primitives = .triangles(indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? sphereMesh
        }
    }

    private static func handleMesh() -> MeshResource {
        detailMesh("cup handle") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            let major = 28, minor = 8
            for a in 0...major { for b in 0...minor {
                let angle = Float(a) * .pi * 2 / Float(major), cross = Float(b) * .pi * 2 / Float(minor)
                let n = SIMD3<Float>(cos(angle) * cos(cross), sin(angle) * cos(cross), sin(cross))
                positions.append([cos(angle) * 0.37 + n.x * 0.13, sin(angle) * 0.37 + n.y * 0.13, n.z * 0.5]); normals.append(n)
                if a < major && b < minor {
                    let i = UInt32(a * (minor + 1) + b), n = UInt32(minor + 1)
                    indices += [i, i + n, i + n + 1, i, i + n + 1, i + 1]
                }
            } }
            var descriptor = MeshDescriptor(name: "Original ceramic cup handle")
            descriptor.positions = MeshBuffers.Positions(positions); descriptor.normals = MeshBuffers.Normals(normals); descriptor.primitives = .triangles(indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? sphereMesh
        }
    }

    private static func clockTicksMesh() -> MeshResource {
        detailMesh("clock ticks") {
            var positions: [SIMD3<Float>] = [], indices: [UInt32] = []
            for tick in 0..<12 {
                let a = Float(tick) * .pi / 6, up = SIMD3<Float>(sin(a), cos(a), 0), right = SIMD3<Float>(cos(a), -sin(a), 0)
                let center = up * 0.43, half = tick.isMultiple(of: 3) ? Float(0.045) : 0.027
                let base = UInt32(positions.count)
                positions += [center - right * 0.014 - up * half, center + right * 0.014 - up * half,
                              center + right * 0.014 + up * half, center - right * 0.014 + up * half]
                indices += [base, base + 1, base + 2, base, base + 2, base + 3]
            }
            return flatMesh(name: "Batched kitchen clock markings", positions: positions, indices: indices)
        }
    }

    private static func starMesh() -> MeshResource {
        detailMesh("bedroom star") {
            var positions: [SIMD3<Float>] = [[0, 0, 0]], indices: [UInt32] = []
            for index in 0..<10 {
                let a = Float(index) * .pi / 5 + .pi / 2, r: Float = index.isMultiple(of: 2) ? 0.5 : 0.23
                positions.append([cos(a) * r, sin(a) * r, 0])
            }
            for index in 1...10 { indices += [0, UInt32(index), UInt32(index == 10 ? 1 : index + 1)] }
            return flatMesh(name: "Original five-point bedroom star", positions: positions, indices: indices)
        }
    }

    private static func flagMesh() -> MeshResource {
        detailMesh("bedroom bunting flag") {
            flatMesh(name: "Pastel bunting triangle", positions: [[-0.5, 0.5, 0], [0, -0.5, 0], [0.5, 0.5, 0]], indices: [0, 1, 2])
        }
    }

    private static func garlandCordMesh() -> MeshResource {
        detailMesh("bedroom garland cord") {
            var positions: [SIMD3<Float>] = [], indices: [UInt32] = []
            for segment in 0..<20 {
                let x = Float(segment) / 20 - 0.5, next = Float(segment + 1) / 20 - 0.5
                let y = x * x * 0.24 - 0.06, nextY = next * next * 0.24 - 0.06, base = UInt32(positions.count)
                positions += [[x, y - 0.004, 0], [next, nextY - 0.004, 0], [next, nextY + 0.004, 0], [x, y + 0.004, 0]]
                indices += [base, base + 1, base + 2, base, base + 2, base + 3]
            }
            return flatMesh(name: "One-mesh sagging bedroom garland", positions: positions, indices: indices)
        }
    }

    private static func flatMesh(name: String, positions: [SIMD3<Float>], indices: [UInt32]) -> MeshResource {
        var descriptor = MeshDescriptor(name: name)
        descriptor.positions = MeshBuffers.Positions(positions)
        descriptor.normals = MeshBuffers.Normals(Array(repeating: [0, 0, 1], count: positions.count))
        descriptor.primitives = .triangles(indices)
        return (try? MeshResource.generate(from: [descriptor])) ?? boxMesh
    }

    static func configureShadows(in entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(DynamicLightShadowComponent(castsShadow: false))
            entity.components.set(GroundingShadowComponent(castsShadow: false, receivesShadow: true))
        }
        for child in entity.children { configureShadows(in: child) }
    }

    private static func box(_ parent: Entity, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ material: any Material,
                            scan: SurfaceMaterials.Kind? = nil, tint: UInt32 = 0xFFFFFF) {
        if let scan {
            SurfaceMaterials.box(parent, sizeWorld: size, origin: position, kind: scan, tint: tint)
            return
        }
        let model = ModelEntity(mesh: boxMesh, materials: [material]); model.scale = size; model.position = position; parent.addChild(model)
    }
}
