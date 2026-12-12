import CoreGraphics
import Foundation
import RealityKit
import TurboMietteCore
import simd
#if os(macOS)
import AppKit
private typealias GardenColor = NSColor
#else
import UIKit
private typealias GardenColor = UIColor
#endif

/// Outdoor scenery is authored in metres. Only the root changes units; Core
/// remains the source of every rideable ramp, obstacle footprint and gate.
@MainActor
enum OutdoorArt {
    enum Setting: String, CaseIterable {
        case square = "sandbox-square", forest = "forest-picnic", christmas = "christmas-garden"
    }
    private static let box = MeshResource.generateBox(size: 1, cornerRadius: 0.035)
    private static let ball = MeshResource.generateSphere(radius: 0.5)
    private static let post = MeshResource.generateCylinder(height: 1, radius: 0.5)
    private static let plane = MeshResource.generatePlane(width: 1, depth: 1)
    private static var meshes: [String: MeshResource] = [:]
    private static var sky: [Setting: UnlitMaterial] = [:]

    static func framing(track: BreakfastTrack, aspect: Float) -> (scale: Float, target: SIMD3<Float>, offset: SIMD3<Float>) {
        let w = Float(track.size.x) / 100, d = Float(track.size.y) / 100
        return (max(d * 0.78, w * 0.77 / max(0.35, aspect)), [w / 2, 1, -d / 2], [6, 28, 20])
    }

    private static func tint(_ hex: UInt32) -> GardenColor {
        GardenColor(red: CGFloat(hex >> 16) / 255, green: CGFloat((hex >> 8) & 255) / 255,
                    blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
    private static func coat(_ color: UInt32, _ family: HouseholdMaterials.Kind = .plastic, rough: Float = 0.64) -> PhysicallyBasedMaterial {
        HouseholdMaterials.material(kind: family, color: color, roughness: rough, metallic: family == .metal ? 0.7 : 0)
    }
    private static func lamp(_ color: UInt32) -> PhysicallyBasedMaterial {
        var m = PhysicallyBasedMaterial()
        m.baseColor.tint = tint(color); m.emissiveColor = .init(color: tint(color)); m.emissiveIntensity = 1.8
        m.roughness = .init(floatLiteral: 0.24)
        return m
    }
    @discardableResult private static func part(_ group: Entity, _ mesh: MeshResource, _ size: SIMD3<Float>, _ pos: SIMD3<Float>,
                                                _ material: any Material, name: String = "") -> ModelEntity {
        let object = ModelEntity(mesh: mesh, materials: [material])
        object.scale = size; object.position = pos; object.name = name; group.addChild(object)
        return object
    }
    private static func link(_ group: Entity, from a: SIMD3<Float>, to b: SIMD3<Float>, radius: Float, material: any Material) {
        let delta = b - a
        let object = part(group, post, [radius * 2, simd_length(delta), radius * 2], (a + b) / 2, material)
        object.orientation = simd_quatf(from: [0, 1, 0], to: simd_normalize(delta))
    }

    /// Surfaces of revolution with a sculpted edge. Shared between all tiered
    /// branches, pinecone scales, the flared pail, pot and scalloped sand mould.
    private static func lathe(_ name: String, rings: [SIMD2<Float>], lobes: Int = 0, depth: Float = 0) -> MeshResource {
        if let m = meshes[name] { return m }
        let sides = 48
        var points: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
        for (r, profile) in rings.enumerated() {
            for j in 0...sides {
                let t = Float(j) / Float(sides), a = t * 2 * .pi
                let lobe = cos(Float(lobes) * a)
                var radius = max(0.0001, profile.x * (1 + depth * lobe))
                if name == "Rounded willow hamper" || name == "Coiled willow rim" {
                    radius /= pow(pow(abs(cos(a)),3.6) + pow(abs(sin(a)),3.6),1/3.6)
                }
                let droop = depth * profile.x * (0.5 + 0.5 * lobe)
                points.append([radius * cos(a), profile.y - droop, radius * sin(a)])
                uv.append([t, name == "Open air horizon" ? profile.y : Float(r) / Float(rings.count - 1)])
                if r + 1 < rings.count && j < sides {
                    let i = UInt32(r * (sides + 1) + j), k = i + UInt32(sides + 1)
                    indices += [i, k, i + 1, i + 1, k, k + 1]
                }
            }
        }
        var d = MeshDescriptor(name: name)
        d.positions = .init(points); d.textureCoordinates = .init(uv); d.primitives = .triangles(indices)
        let m = (try? MeshResource.generate(from: [d])) ?? post
        meshes[name] = m; return m
    }

    private static func star() -> MeshResource {
        if let m = meshes["folded star"] { return m }
        var p: [SIMD3<Float>] = [[0, 0, 0.20], [0, 0, -0.20]], indices: [UInt32] = []
        for i in 0..<10 {
            let a = Float(i) * .pi / 5 + .pi / 2, radius: Float = i.isMultiple(of: 2) ? 0.5 : 0.215
            p.append([radius * cos(a), radius * sin(a), 0])
            indices += [0, UInt32(2 + i), UInt32(2 + (i + 1) % 10), 1, UInt32(2 + (i + 1) % 10), UInt32(2 + i)]
        }
        var d = MeshDescriptor(name: "Folded five-point treetop star")
        d.positions = .init(p); d.primitives = .triangles(indices)
        let m = (try? MeshResource.generate(from: [d])) ?? ball
        meshes["folded star"] = m; return m
    }

    static func makeWorld(track: BreakfastTrack, setting: Setting) -> Entity {
        let root = Entity(); root.name = setting.rawValue
        let meters = Entity(); meters.scale = SIMD3(repeating: Float(HouseholdScale.world(meters: 1))); root.addChild(meters)
        let width = Float(HouseholdScale.meters(core: track.size.x)), depth = Float(HouseholdScale.meters(core: track.size.y))
        let center = SIMD3<Float>(width / 2, 0, -depth / 2)
        let finish: SurfaceCraft.Finish = setting == .square ? .sand : setting == .forest ? .woodland : .snow
        let repeatMeters: Float = setting == .christmas ? 0.76 : 0.91
        let landscape = setting == .square ? "sand" : setting == .forest ? "forest" : "snow"
        let ground = StudioAsset.ground(landscape)
            ?? SurfaceCraft.material(finish, repeatCount: [width / repeatMeters, depth / repeatMeters])
        part(meters, box, [width, 0.105, depth], center - [0, 0.055, 0], ground, name: "Playable ground")
        part(meters, plane, [width, 1, depth], center, ground)
        // A shared duel camera can frame both cars at opposite corners. Give
        // open ground its own two triangles; the UV pitch stays in metres as
        // the backdrop extends past the widest view and showcase framing.
        let margin: Float = 64
        let outerSize = SIMD2(width + 2 * margin, depth + 2 * margin)
        let outerFinish: SurfaceCraft.Finish = setting == .square ? .grass : finish
        let outerPitch: Float = setting == .square ? 0.60 : repeatMeters
        let outerGround = (setting == .christmas ? StudioAsset.ground("snow", repeatCount: [14, 14]) : nil)
            ?? SurfaceCraft.material(outerFinish, repeatCount: outerSize / outerPitch)
        part(meters, plane, [outerSize.x, 1, outerSize.y], center - [0, 0.059, 0],
             outerGround, name: "Outdoor surrounding ground")
        // Sculpted borders use absolute room coordinates, outside the playable footprint.
        let edge = switch setting {
        case .square: "park-edge"
        case .forest: "forest-edge"
        case .christmas: "winter-edge"
        }
        StudioAsset.addDetails(edge, to: root)
        perimeter(meters, setting: setting, w: width, d: depth)
        addGroundDetails(meters, setting: setting, w: width, d: depth)
        if setting == .christmas, let ice = StudioAsset.ice(pond: true) {
            // Decorative pond beyond the driving surface. Keep the timed ice hazard intact.
            let sheet = part(meters, plane, [1.56, 1, 1.08], [4.12, -0.0576, -1.28], ice, name: "Skating pond")
            sheet.orientation = simd_quatf(angle: .pi / 2, axis: [0, 1, 0])
            if let bank = StudioAsset.instantiate("pond") {
                bank.position = [4.12, -0.059, -1.28]
                bank.orientation = sheet.orientation
                meters.addChild(bank)
            }
            if let skates = StudioAsset.instantiate("skates") {
                skates.position = [3.99, -0.059, -2.40]
                skates.orientation = simd_quatf(angle: -.pi / 2, axis: [0, 1, 0])
                meters.addChild(skates)
            }
        }
        for hazard in track.hazards {
            let pos = SIMD3<Float>(Float(HouseholdScale.meters(core: hazard.center.x)), 0.0014, -Float(HouseholdScale.meters(core: hazard.center.y)))
            let w = Float(HouseholdScale.meters(core: hazard.size.x)), d = Float(HouseholdScale.meters(core: hazard.size.y))
            // Ramps draw their own inclined top at the Core surface height.
            if hazard.kind == .wood { continue }
            let material = hazard.kind == .cloth ? SurfaceCraft.material(.gingham, repeatCount: [w / 0.19, d / 0.19]) : (StudioAsset.ice() ?? SurfaceCraft.icePatch())
            let patch = part(meters, plane, [w, 1, d], pos, material, name: hazard.id)
            patch.orientation = simd_quatf(angle: Float(hazard.rotation), axis: [0, 1, 0])
            if hazard.kind == .cloth {
                let hem = coat(0xE9D1A8, .fabric)
                let ends = Entity(); ends.position = pos; ends.orientation = patch.orientation; meters.addChild(ends)
                for side: Float in [-1, 1] {
                    part(ends, box, [w, 0.001, 0.004], [0, 0.001, side * (d / 2 - 0.004)], hem)
                }
            }
        }
        for zone in track.elevationZones {
            let l = Float(HouseholdScale.meters(core: zone.size.x)), w = Float(HouseholdScale.meters(core: zone.size.y))
            let h0 = Float(HouseholdScale.meters(core: zone.startHeight)), h1 = Float(HouseholdScale.meters(core: zone.endHeight))
            let section = Entity(); section.position = [Float(HouseholdScale.meters(core: zone.center.x)), 0, -Float(HouseholdScale.meters(core: zone.center.y))]
            section.orientation = simd_quatf(angle: Float(zone.rotation), axis: [0, 1, 0]); meters.addChild(section)
            let surface: PhysicallyBasedMaterial = setting == .forest ? SurfaceCraft.material(.bark) : coat(0xCC9453, .wood)
            let deck = part(section, box, [hypot(l, h1 - h0), 0.008, w], [0, (h0 + h1) / 2 - 0.004, 0], surface, name: zone.id)
            deck.orientation = simd_quatf(angle: atan2(h1 - h0, l), axis: [0, 0, 1])
        }
        let toys = setting == .square ? StudioAsset.instantiate("sandbox") : nil
        for obstacle in track.obstacles {
            let local = Entity(); local.name = obstacle.id
            local.position = [Float(HouseholdScale.meters(core: obstacle.center.x)), 0,
                              -Float(HouseholdScale.meters(core: obstacle.center.y))]
            local.orientation = simd_quatf(angle: Float(obstacle.rotation), axis: [0, 1, 0]); meters.addChild(local)
            let width = Float(HouseholdScale.meters(core: obstacle.size.x)), depth = Float(HouseholdScale.meters(core: obstacle.size.y))
            switch setting {
            case .square:
                if let toys, ["sand-bucket", "hand-rake", "castle-mould"].contains(obstacle.id) {
                    if obstacle.id == "sand-bucket" { local.addChild(toys) }
                } else { sandboxToy(local, id: obstacle.id, w: width, d: depth) }
            case .forest:
                if obstacle.id == "picnic-basket" {
                    if let picnic = StudioAsset.instantiate("picnic") { local.addChild(picnic) }
                    else { basket(local, w: width, d: depth) }
                } else if let cone = StudioAsset.instantiate("pinecone") {
                    let angle: Float = obstacle.id == "pinecone-west" ? -1.8 : -0.8
                    cone.orientation = simd_quatf(angle: angle, axis: [0, 1, 0])
                    local.addChild(cone)
                } else { pinecone(local, w: width) }
            case .christmas:
                if obstacle.kind == .outdoorRound {
                    if let tree = StudioAsset.instantiate("fir") { local.addChild(tree) }
                    else { fir(local, trunkDiameter: width) }
                } else if let box = StudioAsset.instantiate(obstacle.id == "ribbon-parcel" ? "ribbon" : "square") {
                    local.addChild(box)
                } else { gift(local, w: width, d: depth, large: width > 0.27) }
            }
        }
        return root
    }

    private static func perimeter(_ g: Entity, setting: Setting, w: Float, d: Float) {
        let natural = coat(setting == .square ? 0xAC7549 : 0x75513E, .wood)
        switch setting {
        case .square:
            for x in [-0.025, w + 0.025] { part(g, box, [0.065, 0.095, d + 0.10], [x, 0.001, -d / 2], natural) }
            for z in [0.025, -d - 0.025] { part(g, box, [w, 0.095, 0.065], [w / 2, 0.001, z], natural) }
            // Bench and tree beyond the sandbox make the tiny racers legible at adult scale.
            let bench = Entity(); bench.position = [w * 0.30, -0.075, -d - 0.49]; g.addChild(bench)
            for x: Float in [-0.42, 0.42] {
                for z: Float in [-0.12, 0.12] { part(bench, box, [0.046, 0.40, 0.046], [x, 0.20, z], coat(0x295666, .metal)) }
                part(bench, box, [0.046, 0.45, 0.046], [x, 0.62, -0.13], coat(0x295666, .metal))
            }
            for i in 0..<4 {
                part(bench, box, [1.12, 0.034, 0.077], [0, 0.41, Float(i) * 0.085 - 0.13], natural)
                if i < 3 { part(bench, box, [1.12, 0.075, 0.03], [0, 0.58 + Float(i) * 0.092, -0.14], natural) }
            }
            if let trees = StudioAsset.instantiate("park-grove") {
                g.addChild(trees)
                return
            }
            for i in 0..<3 {
                let x = w * [0.07, 0.68, 0.95][i]
                part(g, post, [0.16,1.08,0.16], [x,0.48,-d-0.91], SurfaceCraft.material(.bark))
                for j in 0..<3 {
                    let a = Float(j) * 2.094 + Float(i)
                    part(g, ball, [0.91,0.76,0.87], [x+cos(a)*0.19,1.12+Float(j)*0.10,-d-0.91+sin(a)*0.19], SurfaceCraft.material(.leaves, repeatCount: [3,2]))
                }
            }
        case .forest:
            let bark = SurfaceCraft.material(.bark, repeatCount: [2, 4])
            let corners: [SIMD3<Float>] = [[0,0.008,0],[w,0.008,0],[w,0.008,-d],[0,0.008,-d]]
            for side in corners.indices {
                let a = corners[side], b = corners[(side+1)%4]
                for i in 0..<7 {
                    link(g, from: a+(b-a)*Float(i)/7, to: a+(b-a)*Float(i+1)/7, radius: 0.019 + Float((i+side)%3)*0.004, material: bark)
                }
            }
            if let trees = StudioAsset.instantiate("forest-grove") {
                g.addChild(trees)
                return
            }
            for i in 0..<10 {
                let x = Float(i % 5) * w / 4.1 + (i < 5 ? -0.16 : 0.09)
                let z = i < 5 ? -d - 0.38 : -d - 1.16
                let h = 0.85 + Float(i % 4) * 0.20
                part(g, post, [0.11, h, 0.11], [x, h / 2 - 0.04, z], SurfaceCraft.material(.bark, repeatCount: [3, 5]))
                for j in 0..<3 {
                    let a = Float(j) * 2.094 + Float(i)
                    part(g, ball, [0.82, 0.58, 0.72], [x + 0.16 * cos(a), h + Float(j) * 0.10, z + 0.15 * sin(a)],
                         SurfaceCraft.material(.leaves, repeatCount: [3,2]))
                }
            }
        case .christmas:
            if let trim = StudioAsset.instantiate("winter-cottage") { g.addChild(trim) }
            // A cottage window gives the garden its warm focal point at wheel height.
            let house = Entity(); house.position = [w * 0.28, 0, -d - 0.64]; g.addChild(house)
            part(house, box, [1.50,1.00,0.62], [0,0.47,0], coat(0xA56B53,.wood))
            for side: Float in [-1,1] {
                let roof = part(house, box, [0.96,0.080,0.77], [side*0.39,1.08,0], coat(0xDCEAF3,.fabric))
                roof.orientation = simd_quatf(angle: -side*0.36, axis: [0,0,1])
                part(house, box, [0.28,0.32,0.026], [side*0.42,0.58,0.319], lamp(0xFFD58D))
                for j: Float in [-1,0,1] {
                    part(house, box, [0.012,0.34,0.035], [side*0.42 + j*0.144,0.58,0.334], natural)
                    part(house, box, [0.30,0.012,0.035], [side*0.42,0.58+j*0.16,0.334], natural)
                }
            }
            for i in 0..<18 {
                let x = w * Float(i) / 17
                part(g, box, [0.13, 0.61, 0.045], [x, 0.26, -d - 0.18], coat(0x798E98, .wood))
                part(g, ball, [0.15, 0.045, 0.064], [x, 0.57, -d - 0.18], coat(0xE0EFF5, .fabric))
            }
            for h: Float in [0.11, 0.36] { part(g, box, [w + 0.17, 0.06, 0.045], [w / 2, h, -d - 0.15], natural) }
            // The row of lanterns sits outside the snow apron, clear of shortcuts.
            for i in 0..<6 {
                let x = 0.18 + Float(i) * (w - 0.36) / 5
                let light = Entity(); light.position = [x, 0, 0.055]; g.addChild(light)
                part(light, box, [0.058, 0.018, 0.058], [0, 0.009, 0], coat(0x364853, .metal))
                part(light, post, [0.039, 0.061, 0.039], [0, 0.046, 0], lamp(0xFFD680))
                part(light, box, [0.063, 0.016, 0.063], [0, 0.082, 0], coat(0x903A41, .metal))
            }
        }
    }

    /// Tiny low relief is batched by colour. One mesh can hold hundreds of
    /// leaves, blades or flakes without hundreds of shadow-casting entities.
    private static func addGroundDetails(_ g: Entity, setting: Setting, w: Float, d: Float) {
        struct Scatter {
            var vertices: [SIMD3<Float>] = []
            var indices: [UInt32] = []
            mutating func quad(_ a: SIMD3<Float>, _ b: SIMD3<Float>, _ c: SIMD3<Float>, _ d: SIMD3<Float>) {
                let i = UInt32(vertices.count); vertices += [a,b,c,d]
                indices += [i,i+1,i+2,i,i+2,i+3]
            }
        }
        let colors: [UInt32] = switch setting {
        case .square: [0xC59863,0xF5D99A,0x87954E,0x526E3C]
        case .forest: [0xA65F37,0xBC8B47,0x6D854D,0x587240]
        case .christmas: [0xC4D8E9,0xE2E9F1,0x526F5B,0x36594F]
        }
        var batches = Array(repeating: Scatter(), count: 4)
        var rng: UInt32 = 32545
        func random() -> Float { rng = 1664525 &* rng &+ 1013904223; return Float(rng >> 8)/16777216 }
        for i in 0..<540 {
            let x = random() * w, z = -random()*d
            let pos = SIMD3<Float>(x,0.0018,z)
            let theta = random() * .pi * 2, length = 0.006 + random()*0.039
            let along = SIMD3<Float>(cos(theta),0,sin(theta))*length
            let cross = SIMD3<Float>(-sin(theta),0,cos(theta))*length
            let edge = min(x, w-x, -z, d+z)
            let stranded = i.isMultiple(of: setting == .forest ? 7 : 19)
            if edge < 0.16 || stranded {
                let breadth: Float = setting == .forest ? 0.38 : 0.18
                batches[i%2].quad(pos-along, pos+cross*breadth+[0,0.002,0], pos+along, pos-cross*breadth)
            }
        }
        // Understory fringing the lawn and tufts tucked into the forest floor.
        // On the snow these read as dark sprigs poking through a drift.
        for i in 0..<175 {
            let r = random(), inset = random()*0.18+0.02
            let edge = i % 4
            let x: Float = edge == 0 ? -inset : edge == 1 ? w+inset : r*w
            let z: Float = edge == 2 ? inset : edge == 3 ? -d-inset : -r*d
            let base = SIMD3<Float>(x,-0.062,z)
            for _ in 0..<5 {
                let a = random() * 2 * .pi, height = 0.045 + random()*0.10
                let side = SIMD3<Float>(cos(a),0,sin(a))*0.007
                let tip = base + [sin(a)*0.024,height,-cos(a)*0.024]
                batches[2 + i%2].quad(base-side, tip-side*0.1, tip+side*0.1, base+side)
            }
        }
        for (i,batch) in batches.enumerated() where !batch.vertices.isEmpty {
            var descriptor = MeshDescriptor(name: "Terrain detail groups")
            descriptor.positions = .init(batch.vertices); descriptor.primitives = .triangles(batch.indices)
            guard let mesh = try? MeshResource.generate(from: [descriptor]) else { continue }
            var m = PhysicallyBasedMaterial(); m.baseColor.tint = tint(colors[i]); m.roughness = .init(floatLiteral: 0.93); m.faceCulling = .none
            part(g,mesh,[1,1,1],.zero,m,name:"Handmade flat art terrain")
        }
        if setting == .christmas {
            let snow = StudioAsset.ground("snow") ?? SurfaceCraft.material(.snow, repeatCount: [3,2])
            let edgeStart: [SIMD3<Float>] = [[0,0,0],[w,0,0],[w,0,-d],[0,0,-d]]
            for side in edgeStart.indices {
                let a = edgeStart[side], b = edgeStart[(side+1)%4]
                let count = Int(ceil(simd_length(b-a)/0.22))
                for i in 0..<count {
                    let p = a + (b-a)*((Float(i)+0.5)/Float(count))
                    part(g, ball, [0.26+random()*0.12,0.054+random()*0.052,0.23+random()*0.10], p-[0,0.024,0], snow)
                }
            }
        }
    }

    private static func sandboxToy(_ group: Entity, id: String, w: Float, d: Float) {
        if id == "hand-rake" {
            link(group, from: [-w * 0.47, 0.015, 0], to: [w * 0.31, 0.018, 0], radius: 0.012, material: coat(0xF5C25E, .wood))
            part(group, box, [0.031, 0.027, d], [w * 0.33, 0.021, 0], coat(0xC74031))
            for i in 0..<6 { part(group, box, [0.065, 0.014, 0.007], [w * 0.41, 0.010, (Float(i) / 5 - 0.5) * (d - 0.009)], coat(0xDC4437)) }
        } else if id == "sand-bucket" {
            let body = lathe("Hollow pail", rings: [[0.001,0.01],[0.35,0.01],[0.49,0.94],[0.52,0.95],[0.52,1],[0.465,1],[0.331,0.06],[0.001,0.06]])
            part(group, body, [w, w * 0.88, d], .zero, coat(0x2466B1, rough: 0.32))
            let rim = lathe("Pail accent", rings: [[0.464,0.79],[0.478,0.85]])
            part(group, rim, [w, w * 0.88, d], .zero, coat(0xFDD660))
            let yellow = coat(0xF4C050)
            for i in 0..<16 {
                let a = Float(i) * .pi / 16, b = Float(i+1) * .pi / 16
                link(group, from: [cos(a)*w*0.49, w*(0.78 + sin(a)*0.45), 0],
                     to: [cos(b)*w*0.49, w*(0.78 + sin(b)*0.45), 0], radius: 0.005, material: yellow)
            }
        } else {
            let sand = SurfaceCraft.material(.sand, repeatCount: [2, 1])
            part(group, box, [w * 0.82, 0.065, d * 0.85], [0,0.032,0], sand)
            let tower = lathe("Tapered sand battlement", rings: [[0.48,0],[0.50,0.08],[0.38,0.96],[0.42,1],[0.001,1]])
            for x in [-w * 0.36, w * 0.36] { for z in [-d * 0.34, d * 0.34] {
                part(group, tower, [w * 0.27,0.112,d * 0.24], [x,0,z], sand)
                for i in 0..<4 {
                    let a = Float(i) * .pi / 2
                    part(group, box, [0.010,0.013,0.010], [x + cos(a)*0.012,0.116,z + sin(a)*0.012], sand)
                }
            } }
        }
    }

    private static func basket(_ g: Entity, w: Float, d: Float) {
        let weave = SurfaceCraft.material(.wicker, repeatCount: [3.5, 1.5])
        let basketShape = lathe("Rounded willow hamper", rings: [[0.001,0.015],[0.37,0.015],[0.44,0.11],[0.49,0.70],[0.50,0.90],[0.48,1],[0.455,1],[0.44,0.87],[0.39,0.24],[0.001,0.17]])
        part(g,basketShape,[w,0.225,d],.zero,weave)
        // The narrow rolled reed projects slightly from the upper and lower rims.
        let rolled = lathe("Coiled willow rim", rings: [[0.47,0],[0.50,0.15],[0.50,0.68],[0.48,1],[0.455,0.79],[0.455,0.17],[0.47,0]])
        part(g,rolled,[w,0.014,d],[0,0.217,0],coat(0x9E693E,.wood))
        part(g,rolled,[w*0.85,0.010,d*0.85],[0,0.022,0],coat(0x895E3B,.wood))
        part(g, ball, [w*0.89,0.045,d*0.84], [0,0.174,0], SurfaceCraft.material(.gingham))
        // A folded edge of gingham hangs over a single side of the curved basket.
        let napkin = part(g, SurfaceCraft.curtain(), [w*0.41,0.105,0.012], [0,0.175,d*0.48], SurfaceCraft.material(.gingham))
        napkin.orientation = simd_quatf(angle: -0.15, axis:[1,0,0])
        let reed = coat(0xA87B48, .wood)
        for i in 0..<18 {
            let a = Float(i) * .pi / 18, b = Float(i+1) * .pi / 18
            link(g, from: [0, 0.22 + 0.22*sin(a), cos(a)*d*0.47], to: [0, 0.22 + 0.22*sin(b), cos(b)*d*0.47], radius: 0.013, material: reed)
        }
        let thermos = coat(0xA6443F, .metal, rough: 0.26)
        part(g, post, [0.069,0.21,0.069], [w*0.28,0.268,d*0.19], thermos)
        part(g, post, [0.071,0.031,0.071], [w*0.28,0.384,d*0.19], coat(0xBDCAD0,.metal))
        for i in 0..<3 {
            let x = Float(i) * 0.111 - 0.13
            part(g, ball, [0.086, 0.078, 0.082], [x, 0.204, -0.054], coat([0xC94342,0xD5A937,0x719947][i], rough: 0.39))
            link(g, from: [x,0.237,-0.054], to: [x+0.006,0.252,-0.054], radius: 0.0025, material: reed)
        }
    }

    private static func pinecone(_ g: Entity, w: Float) {
        let scale = lathe("Pinecone scales", rings: [[0.12,0],[0.49,0.21],[0.40,0.30],[0.10,0.5]], lobes: 8, depth: 0.13)
        for i in 0..<7 {
            let t = Float(i) / 6, r = w * (0.52 + 0.48 * sin(t * .pi))
            let ring = part(g, scale, [r,w*0.44,r], [0,w*t*0.90,0], coat(i.isMultiple(of: 2) ? 0x855536 : 0x976441, .wood))
            ring.orientation = simd_quatf(angle: Float(i)*0.41, axis: [0,1,0])
        }
    }

    private static func gift(_ g: Entity, w: Float, d: Float, large: Bool) {
        let height = w * 0.61
        let wrap = coat(large ? 0x9B364A : 0x216E72, .paper), ribbon = coat(large ? 0xF4C766 : 0xE88855, .fabric)
        part(g, box, [w,height,d], [0,height/2,0], wrap)
        part(g, box, [w*1.03,0.026,d*1.03], [0,height-0.011,0], wrap)
        part(g, box, [w*0.125,height+0.003,d*1.045], [0,height/2+0.002,0], ribbon)
        part(g, box, [w*1.04,height+0.003,d*0.14], [0,height/2+0.003,0], ribbon)
        for side: Float in [-1, 1] {
            let bow = part(g, ball, [w*0.28,0.033,0.039], [side*w*0.115,height+0.026,0], ribbon)
            bow.orientation = simd_quatf(angle: side*0.36, axis: [0,0,1])
        }
    }

    private static func fir(_ g: Entity, trunkDiameter trunk: Float) {
        let height: Float = 1.42, radius: Float = 0.38
        part(g, post, [trunk,0.46,trunk], [0,0.23,0], SurfaceCraft.material(.bark, repeatCount: [4,5]))
        let bough = lathe("Scalloped advancing fir branches", rings: [[0.09,0.04],[0.70,0],[0.99,0.07],[0.72,0.19],[0.47,0.44],[0.17,0.75],[0.01,1]], lobes: 11, depth: 0.078)
        for i in 0..<7 {
            let t = Float(i) / 7, r = radius * (1 - 0.87*t)
            let foliage = SurfaceCraft.material(.needles, repeatCount: [4,1])
            let tier = part(g, bough, [r,0.41 - t*0.12,r], [0,0.20+t*1.08,0], foliage)
            tier.orientation = simd_quatf(angle: Float(i)*0.53, axis: [0,1,0])
        }
        let gold = coat(0xE4BE67, .metal, rough: 0.30)
        let bulbs: [UInt32] = [0xFFD179,0xEE7167,0x88D9D6,0xFFF0AA]
        let balls: [UInt32] = [0xB73049,0xDAA841,0x388F95,0xD77745,0xE9D8AF]
        func spiral(_ t: Float) -> SIMD3<Float> {
            let theta = t * 6.7 * .pi + 0.5
            let r = radius * (1.055 - t * 0.94)
            return [r*cos(theta),0.34+0.96*t + 0.022*sin(theta*2),r*sin(theta)]
        }
        let cable = coat(0x917A41, .metal)
        for i in 0..<90 {
            let p = spiral(Float(i)/90), next = spiral(Float(i+1)/90)
            link(g, from: p, to: next, radius: 0.0035, material: cable)
            if i.isMultiple(of: 2) { part(g, ball, [0.018,0.022,0.018], p-[0,0.007,0], lamp(bulbs[(i/2)%4])) }
            if i % 4 == 1 {
                let radius: Float = 0.039 + Float(i%3)*0.005
                part(g, post, [0.010,0.012,0.010], p-[0,0.017,0], gold)
                part(g, ball, [radius,radius*1.08,radius], p-[0,0.038,0], coat(balls[(i/4)%5], .metal, rough: 0.22))
            }
        }
        let scarlet = coat(0xBB2847,.fabric)
        for i in 0..<8 {
            let t = (Float(i)+0.4)/8, p = spiral(t)
            let bow = Entity(); bow.position = p; bow.orientation = simd_quatf(angle: -atan2(p.z,p.x) + .pi/2,axis:[0,1,0]); g.addChild(bow)
            for s: Float in [-1,1] {
                let loop = part(bow,ball,[0.054,0.030,0.020],[s*0.020,0,0],scarlet)
                loop.orientation = simd_quatf(angle:s*0.42,axis:[0,0,1])
                let tail = part(bow,box,[0.012,0.037,0.005],[s*0.009,-0.020,0],scarlet)
                tail.orientation = simd_quatf(angle:s*0.31,axis:[0,0,1])
            }
        }
        part(g, star(), [0.24,0.24,0.15], [0,height,0], lamp(0xFFCE55))
    }

    /// A single inward panorama per track fills the horizon at wheel height.
    /// Placing it in the cockpit layer keeps it out of the overhead camera.
    static func horizon(track: BreakfastTrack, setting: Setting, in group: Entity) {
        let mat: UnlitMaterial
        if let cached = sky[setting] { mat = cached } else {
            let asset: String = switch setting {
            case .square: "SquareHorizon"
            case .forest: "ForestHorizon"
            case .christmas: "GardenHorizon"
            }
            guard let img = try? SurfaceMaterials.image(named: asset, in: .main, minimumDimension: 256),
                  let texture = try? artTexture(image: img, withName: asset,
                        options: .init(semantic: .color, mipmapsMode: .allocateAndGenerateAll)) else { return }
            var m = UnlitMaterial()
            m.color = .init(tint: .white, texture: .init(texture)); m.faceCulling = .none
            sky[setting] = m; mat = m
        }
        let shell = lathe("Open air horizon", rings: [[1,0],[1,0.42],[0.94,0.64],[0.72,0.83],[0.4,0.96],[0.001,1]])
        let cx = Float(track.size.x)*0.005, cz = -Float(track.size.y)*0.005
        // Flatten the distant layer and keep the mirrored joins off the main axes.
        // Match the dome in scripts/studio3d/prepare-tracks.mjs.
        let azimuth: Float = switch setting {
        case .forest: 2.24
        case .square: 2.09
        case .christmas: 1.98
        }
        let landscape = part(group, shell, [54,45,54], [cx,-7.5,cz], mat, name: "Distant landscape")
        landscape.orientation = simd_quatf(angle: azimuth, axis: [0,1,0])
    }
}
