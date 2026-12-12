import Foundation
import RealityKit
import TurboMietteCore
import simd
#if os(macOS)
import AppKit
private typealias RacingColor = NSColor
#else
import UIKit
private typealias RacingColor = UIColor
#endif

/// Shared die-cast finish and original racing liveries. Detail meshes and all
/// material states are cached; the complete rear lamp pair is a single draw.
@MainActor
enum RacingCarPolish {
    static let brakeLampsName = "Car brake lamps"
    static let turboGlowName = "Car turbo glow"
    static let headlightsName = "Car headlight lens"
    private static var meshes: [String: MeshResource] = [:]
    private static var materials: [String: PhysicallyBasedMaterial] = [:]

    static func paint(_ color: UInt32, roughness: Float = 0.19, metallic: Float = 0.24) -> PhysicallyBasedMaterial {
        material(color, roughness: roughness, metallic: metallic, coat: 0.70)
    }

    static func glass(_ color: UInt32 = 0x12375A) -> PhysicallyBasedMaterial {
        // Opaque tinted glazing gives a clean reflection without sorting eight
        // overlapping transparent car bodies or hiding the miniature roofline.
        material(color, roughness: 0.16, metallic: 0.08, coat: 0.74)
    }

    static func headlight(_ color: UInt32 = 0xFFF6CB) -> PhysicallyBasedMaterial {
        material(color, roughness: 0.13, metallic: 0.12, coat: 0.78, emission: 0.45)
    }

    static func finishHeadlight(_ lens: ModelEntity, color: UInt32) {
        lens.name = headlightsName
        lens.model?.materials = [headlight(color)]
    }

    static func brakeLampMaterial(braking: Bool) -> PhysicallyBasedMaterial {
        material(braking ? 0xFF315C : 0xE92246, roughness: 0.18, metallic: 0.08,
                 coat: 0.65, emission: braking ? 2.4 : 0.28)
    }

    static func turboGlowMaterial(boosting: Bool) -> PhysicallyBasedMaterial {
        material(boosting ? 0x73F5FF : 0x203C59, roughness: 0.23, metallic: 0.32,
                 coat: 0.35, emission: boosting ? 3.0 : 0)
    }

    /// The renderer caches these two references once while building each car.
    /// A material component write happens only on a lamp state transition.
    static func update(brakeLamps: Entity?, turboGlow: Entity?, boosting: Bool, braking: Bool) {
        func apply(_ material: PhysicallyBasedMaterial, to entity: Entity?) {
            guard let entity, var model = entity.components[ModelComponent.self],
                  let current = model.materials.first as? PhysicallyBasedMaterial,
                  current.emissiveIntensity != material.emissiveIntensity else { return }
            model.materials = [material]
            entity.components.set(model)
        }
        apply(brakeLampMaterial(braking: braking), to: brakeLamps)
        apply(turboGlowMaterial(boosting: boosting), to: turboGlow)
    }

    static func rearLamps(on car: Entity, x: Float, y: Float, width: Float) {
        let lamps = cachedMesh("rear lamps \(x) \(y) \(width)") {
            var geometry = Geometry()
            for side: Float in [-1, 1] {
                geometry.ellipsoid(at: [x - 0.004, y, side * width], size: [0.021, 0.034, 0.058])
            }
            return geometry.resource("Twin red die-cast rear lenses")
        }
        let lenses = ModelEntity(mesh: lamps, materials: [brakeLampMaterial(braking: false)])
        lenses.name = brakeLampsName
        car.addChild(lenses)
        let bezels = cachedMesh("rear bezels \(x) \(y) \(width)") {
            var geometry = Geometry()
            for side: Float in [-1, 1] {
                geometry.ellipsoid(at: [x + 0.002, y, side * width], size: [0.022, 0.043, 0.070])
            }
            return geometry.resource("Twin inset rear light bezels")
        }
        car.addChild(ModelEntity(mesh: bezels, materials: [material(0x12233C, roughness: 0.30, metallic: 0.45)]))
    }

    /// Wheel-local details retain the wheel's original cylinder pivot and axis.
    /// The spokes share one mesh, as do all raised tyre blocks on one wheel.
    static func wheelDetails(on wheel: Entity, index: Int, side: Float) {
        let rimColor: UInt32 = [0xEEF8FF, 0xFFF3C8, 0xE9F9FF, 0xFF8A28, 0x57EBF7, 0xDBB650, 0xFFE43B, 0xFFAE37][index]
        let spokeCount = [5, 6, 8, 5, 6, 8, 5, 6][index]
        let spokes = cachedMesh("wheel spokes \(spokeCount) \(side)") {
            var geometry = Geometry()
            for spoke in 0..<spokeCount {
                let angle = Float(spoke) * .pi * 2 / Float(spokeCount)
                geometry.box(at: [sin(angle) * 0.133, side * 0.552, cos(angle) * 0.133],
                             size: [0.044, 0.023, 0.279], orientation: simd_quatf(angle: angle, axis: [0, 1, 0]))
            }
            return geometry.resource("Batched die-cast alloy spokes")
        }
        let blades = ModelEntity(mesh: spokes, materials: [paint(rimColor, roughness: 0.22, metallic: index == 7 ? 0.10 : 0.70)])
        blades.name = "Original alloy wheel spokes"
        wheel.addChild(blades)
        // Discontinuous sidewall printing remains legible while the tyre
        // rotates. It follows the outer rubber face at the native wheel pivot.
        let sidewall = cachedMesh("tyre face print \(side)") {
            var geometry = Geometry()
            for arc in 0..<2 {
                for step in 0..<12 {
                    let a = Float(arc) * .pi + 0.30 + Float(step) * 0.077
                    let b = a + 0.077
                    let y = side * 0.505
                    geometry.polygon([[cos(a)*0.433,y,sin(a)*0.433],[cos(a)*0.449,y,sin(a)*0.449],
                        [cos(b)*0.449,y,sin(b)*0.449],[cos(b)*0.433,y,sin(b)*0.433]], normal: [0,side,0])
                }
            }
            return geometry.resource("Twin arcs of sidewall printing")
        }
        let print = ModelEntity(mesh: sidewall, materials: [material(index == 6 ? 0xFFE9AC : 0x8B9BA4, roughness: 0.77)])
        wheel.addChild(print)
        let blocks = cachedMesh(index == 3 ? "Buggy chunky tread" : "Road tyre siping") {
            var geometry = Geometry()
            let count = index == 3 ? 12 : 18
            for tread in 0..<count {
                let angle = Float(tread) * 2 * .pi / Float(count)
                geometry.box(at: [sin(angle) * 0.469, 0, cos(angle) * 0.469],
                             size: index == 3 ? [0.132, 0.94, 0.085] : [0.025, 0.85, 0.067],
                             orientation: simd_quatf(angle: angle, axis: [0, 1, 0]))
            }
            return geometry.resource("Batched moulded tyre pattern")
        }
        let tread = ModelEntity(mesh: blocks, materials: [material(0x253247, roughness: 0.94)])
        tread.name = "Moulded tyre tread"
        wheel.addChild(tread)
    }

    static func finish(_ car: Entity, driver: Driver) {
        let index = driver.portraitIndex
        let accent: UInt32 = [0xFFE434, 0xFFF8DB, 0xFFF2C9, 0xFF8A28, 0xB8ED27, 0x8F315F, 0xFFE43B, 0xFFAE37][index]
        let rearX: Float = [-0.264, -0.248, -0.280, -0.230, -0.281, -0.258, -0.253, -0.271][index]
        let rearY: Float = index == 2 ? 0.183 : 0.133
        if driver.id == "malia" { rearLamps(on: car, x: rearX, y: 0.148, width: 0.081) }

        // A conspicuous number at the rear belongs to the toy, not an invented
        // sponsor. It remains useful when a rival is viewed from the cockpit.
        let plate = ModelEntity(mesh: cachedMesh("rear number plaque") { .generateBox(size: [0.006, 0.036, 0.077], cornerRadius: 0.004) },
                                materials: [material(0xF7FBF1, roughness: 0.40)])
        plate.name = "Original race number rear plate"
        plate.position = [rearX - 0.015, rearY, 0]
        car.addChild(plate)
        number(on: car, index: index, at: [rearX - 0.019, rearY, 0],
               orientation: simd_quatf(angle: -.pi / 2, axis: [0, 1, 0]), size: 0.029, color: 0x11233D)

        // Side plaques and top numbers use one number mesh shared between all
        // instances. Each silhouette gets its own placement, never a floating
        // decal pretending to be stuck to an incompatible curved surface.
        let sideX: Float = [0.105, -0.022, -0.070, 0.018, -0.080, -0.060, -0.012, 0.030][index]
        let sideY: Float = [0.132, 0.166, 0.176, 0.142, 0.158, 0.171, 0.157, 0.144][index]
        let sideZ: Float = [0.083, 0.135, 0.136, 0.098, 0.140, 0.137, 0.133, 0.142][index]
        let plaques = cachedMesh("side plaques \(index)") {
            var geometry = Geometry()
            for side: Float in [-1, 1] { geometry.ellipsoid(at: [sideX, sideY, side * sideZ], size: [0.076, 0.059, 0.006]) }
            return geometry.resource("Original enamel side race plaques")
        }
        car.addChild(ModelEntity(mesh: plaques, materials: [material(index == 5 ? 0x8F315F : 0xF5FAE8, roughness: 0.35, coat: 0.6)]))
        for side: Float in [-1, 1] {
            number(on: car, index: index, at: [sideX, sideY, side * (sideZ + 0.004)],
                   orientation: simd_quatf(angle: side > 0 ? 0 : .pi, axis: [0, 1, 0]),
                   size: 0.040, color: index == 5 ? 0xFFF3B8 : 0x102448)
        }

        let topX: Float = [0.214, -0.071, 0.012, 0.095, -0.115, -0.065, 0.163, 0.176][index]
        let topY: Float = [0.167, 0.371, 0.356, 0.193, 0.288, 0.301, 0.178, 0.192][index]
        let roofLift = CrewArt.roofLift(on: car, driverID: driver.id)
        number(on: car, index: index, at: [topX, topY + roofLift, 0],
               orientation: simd_quatf(angle: -.pi / 2, axis: [1, 0, 0]), size: index == 2 ? 0.082 : 0.058,
               color: [0x102448, 0x1747C3, 0xE56824, 0x103653, 0x303765, 0x8F315F, 0xFFF8D5, 0xFFF3BD][index], roof: true)

        // Dark rocker edges and a coloured rear bumper break up the candy paint
        // at toy scale. All six moulding strips are batched into one mesh.
        let mouldings = cachedMesh("racing mouldings \(index)") {
            var geometry = Geometry()
            if index != 3 && index != 7 {
                for side: Float in [-1, 1] {
                    geometry.box(at: [-0.01, 0.109, side * 0.127], size: [0.252, 0.017, 0.008])
                    geometry.box(at: [-0.006, 0.170, side * 0.128], size: [0.099, 0.0035, 0.004])
                }
            }
            geometry.box(at: [rearX + 0.003, 0.094, 0], size: [0.018, 0.012, 0.178])
            return geometry.resource("Original toy side and rear mouldings")
        }
        car.addChild(ModelEntity(mesh: mouldings, materials: [paint(accent, roughness: 0.26, metallic: 0.10)]))

        let exhaust = ModelEntity(mesh: cachedMesh("twin rear vent bezel") { .generateBox(size: [0.008, 0.017, 0.078], cornerRadius: 0.004) },
                                  materials: [material(0x0B1B32, roughness: 0.4, metallic: 0.55)])
        exhaust.position = [rearX - 0.009, 0.095, 0]
        car.addChild(exhaust)
        let glow = ModelEntity(mesh: cachedMesh("turbo vent") { .generateBox(size: [0.009, 0.008, 0.058], cornerRadius: 0.003) },
                              materials: [turboGlowMaterial(boosting: false)])
        glow.name = turboGlowName
        glow.position = [rearX - 0.014, 0.095, 0]
        car.addChild(glow)

        // Personality reads in a small overhead footprint, while the marks stay
        // inside the original body dimensions and do not create new collisions.
        if index == 0 { hoodLightning(on: car) }
        if index == 1 { bubbleRoofAccent(on: car) }
        if index == 2 { busBelt(on: car) }
        if index == 4 { wedgeVents(on: car) }
        if index == 5 { royalBonnet(on: car) }
    }

    static func colors(for kit: String) -> (paint: UInt32, accent: UInt32)? {
        switch kit {
        case "raid": return (0xFF6533, 0xFFF0CF)
        case "sprint": return (0x235ACA, 0x48EEDC)
        default: return nil
        }
    }

    /// The same clip-on parts fit the eight chassis. Grouping by finish keeps
    /// either kit to four mesh instances, including the lenses and fasteners.
    static func install(bodyKit kit: String, on car: Entity) {
        guard let colors = colors(for: kit) else { return }
        let raid = kit == "raid"
        let sides: [Float] = [-1, 1]
        let lights: [Float] = [-0.105, -0.035, 0.035, 0.105]
        let wing = simd_quatf(angle: -0.16, axis: [0, 0, 1])
        func batch(_ part: String, _ finish: PhysicallyBasedMaterial, _ draw: (inout Geometry) -> Void) {
            let name = "Body kit \(kit) · \(part)"
            let mesh = cachedMesh(name) {
                var geometry = Geometry()
                draw(&geometry)
                return geometry.resource(name)
            }
            let model = ModelEntity(mesh: mesh, materials: [finish])
            model.name = name
            car.addChild(model)
        }

        batch("enamel", paint(colors.paint)) { g in
            // Side steps meet the chassis between the axles.
            g.box(at: [0, 0.077, 0], size: [0.134, 0.042, 0.353])
            if raid {
                g.box(at: [0.264, 0.105, 0], size: [0.088, 0.042, 0.315])
                g.box(at: [-0.257, 0.070, 0], size: [0.077, 0.029, 0.330])
                for side in sides {
                    g.box(at: [-0.248, 0.068, side * 0.151], size: [0.018, 0.102, 0.079],
                          orientation: simd_quatf(angle: -0.16, axis: [0, 0, 1]))
                }
            } else {
                g.box(at: [0.264, 0.069, 0], size: [0.096, 0.019, 0.356])
                g.box(at: [-0.272, 0.322, 0], size: [0.089, 0.018, 0.362], orientation: wing)
                for side in sides {
                    g.box(at: [-0.272, 0.322, side * 0.178], size: [0.102, 0.059, 0.012], orientation: wing)
                    g.box(at: [0.275, 0.088, side * 0.170], size: [0.073, 0.035, 0.014], orientation: wing)
                }
            }
        }
        batch("pinstripes", paint(colors.accent, metallic: 0.08)) { g in
            for side in sides {
                g.box(at: [0, 0.095, side * 0.169], size: [0.135, 0.013, 0.019])
                if raid {
                    g.box(at: [-0.263, 0.039, side * 0.151], size: [0.008, 0.017, 0.067])
                    g.box(at: [0.310, 0.104, side * 0.103], size: [0.006, 0.018, 0.070])
                } else {
                    g.box(at: [-0.270, 0.333, side * 0.135], size: [0.091, 0.006, 0.041], orientation: wing)
                    g.box(at: [-0.270, 0.333, side * 0.098], size: [0.091, 0.006, 0.010], orientation: wing)
                }
            }
            if raid {
                g.box(at: [-0.249, 0.353, 0], size: [0.029, 0.028, 0.177])
            } else {
                g.box(at: [0.311, 0.069, 0], size: [0.008, 0.022, 0.365])
            }
        }
        batch("graphite", material(0x243450, roughness: 0.25, metallic: 0.65)) { g in
            if raid {
                g.box(at: [-0.249, 0.353, 0], size: [0.025, 0.024, 0.273])
                g.box(at: [0.285, 0.151, 0], size: [0.038, 0.023, 0.281])
                for side in sides {
                    g.box(at: [-0.249, 0.213, side * 0.125], size: [0.026, 0.292, 0.024])
                    g.box(at: [0.285, 0.136, side * 0.114], size: [0.027, 0.046, 0.023])
                }
                for z in lights {
                    g.ellipsoid(at: [0.288, 0.183, z], size: [0.061, 0.069, 0.069])
                }
            } else {
                for side in sides {
                    g.box(at: [-0.252, 0.212, side * 0.087], size: [0.032, 0.211, 0.012],
                          orientation: simd_quatf(angle: 0.21, axis: [0, 0, 1]))
                    g.ellipsoid(at: [-0.327, 0.085, side * 0.105], size: [0.016, 0.034, 0.034])
                }
                for fin in -2...2 {
                    g.box(at: [-0.252, 0.062, Float(fin) * 0.031], size: [0.073, 0.032, 0.009], orientation: wing)
                }
            }
        }
        let detail = raid ? headlight(colors.accent) : paint(0xD4EEFF, roughness: 0.15, metallic: 0.89)
        batch(raid ? "fog lights" : "chrome pipes", detail) { g in
            if raid {
                for z in lights {
                    g.ellipsoid(at: [0.306, 0.183, z], size: [0.036, 0.055, 0.055])
                }
            } else {
                for side in sides {
                    g.ellipsoid(at: [-0.273, 0.085, side * 0.105], size: [0.121, 0.059, 0.059])
                }
            }
        }
    }

    private static func hoodLightning(on car: Entity) {
        let mesh = cachedMesh("Rita twin angular lightning sides") {
            var geometry = Geometry()
            for side: Float in [-1, 1] {
                geometry.polygon([[0.01, 0.172, side * 0.117], [-0.05, 0.169, side * 0.125],
                                  [-0.035, 0.146, side * 0.126], [-0.096, 0.142, side * 0.122],
                                  [-0.046, 0.153, side * 0.124], [-0.052, 0.164, side * 0.125]], normal: [0, 0, side])
            }
            return geometry.resource("Original Piment GT lightning livery")
        }
        car.addChild(ModelEntity(mesh: mesh, materials: [paint(0xFFE434, roughness: 0.32, metallic: 0)]))
    }

    private static func bubbleRoofAccent(on car: Entity) {
        let mesh = cachedMesh("Bob cheerful roof inset") {
            var geometry = Geometry()
            geometry.ellipsoid(at: [-0.085, 0.362, 0], size: [0.093, 0.016, 0.115])
            return geometry.resource("Bulle Express cream roof button")
        }
        car.addChild(ModelEntity(mesh: mesh, materials: [paint(0xFFF8DB, roughness: 0.24, metallic: 0.10)]))
    }

    private static func busBelt(on car: Entity) {
        let mesh = cachedMesh("Papi cream bus waist") {
            var geometry = Geometry()
            for side: Float in [-1, 1] { geometry.box(at: [-0.038, 0.211, side * 0.137], size: [0.351, 0.024, 0.005]) }
            return geometry.resource("Biscotte Bus two tone enamel belt")
        }
        car.addChild(ModelEntity(mesh: mesh, materials: [paint(0xFFF2C9, roughness: 0.27, metallic: 0.08)]))
    }

    private static func wedgeVents(on car: Entity) {
        let mesh = cachedMesh("Prune recessed bonnet louvres") {
            var geometry = Geometry()
            for x: Float in [0.158, 0.177, 0.195] {
                for side: Float in [-1, 1] { geometry.box(at: [x, 0.148 - (x - 0.158) * 0.28, side * 0.067], size: [0.004, 0.002, 0.046]) }
            }
            return geometry.resource("Panique RS six original bonnet louvres")
        }
        car.addChild(ModelEntity(mesh: mesh, materials: [material(0x17273D, roughness: 0.4)]))
    }

    private static func royalBonnet(on car: Entity) {
        let mesh = cachedMesh("Baron burgundy bonnet inlay") {
            var geometry = Geometry()
            geometry.polygon([[0.145, 0.176, -0.018], [0.145, 0.176, 0.018], [0.236, 0.158, 0.014], [0.256, 0.151, 0], [0.236, 0.158, -0.014]], normal: [0, 1, 0])
            return geometry.resource("Motte GT burgundy bonnet inlay")
        }
        car.addChild(ModelEntity(mesh: mesh, materials: [paint(0x8F315F, roughness: 0.24)]))
    }

    private static func number(on parent: Entity, index: Int, at position: SIMD3<Float>, orientation: simd_quatf,
                               size: Float, color: UInt32, roof: Bool = false) {
        let mesh = cachedMesh("race number \(index + 1)") {
            .generateText(String(index + 1), extrusionDepth: 0.015, font: .systemFont(ofSize: 1, weight: .black),
                          containerFrame: .zero, alignment: .center, lineBreakMode: .byClipping)
        }
        let glyph = ModelEntity(mesh: mesh, materials: [material(color, roughness: 0.45)])
        glyph.name = roof ? "RoofNumber" : "Original toy race number \(index + 1)"
        let bounds = glyph.visualBounds(relativeTo: glyph)
        let scale = size / max(0.01, bounds.extents.y)
        glyph.scale = [scale, scale, scale]
        glyph.orientation = orientation
        glyph.position = position - orientation.act(bounds.center * scale)
        parent.addChild(glyph)
    }

    private static func material(_ color: UInt32, roughness: Float, metallic: Float = 0, coat: Float = 0,
                                 emission: Float = 0) -> PhysicallyBasedMaterial {
        let key = "\(color)-\(roughness)-\(metallic)-\(coat)-\(emission)"
        if let cached = materials[key] { return cached }
        let tint = RacingColor(red: CGFloat((color >> 16) & 255) / 255, green: CGFloat((color >> 8) & 255) / 255,
                               blue: CGFloat(color & 255) / 255, alpha: 1)
        var value = PhysicallyBasedMaterial()
        value.baseColor = .init(tint: tint)
        value.roughness = .init(floatLiteral: roughness)
        value.metallic = .init(floatLiteral: metallic)
        value.specular = .init(floatLiteral: 0.55)
        value.clearcoat = .init(floatLiteral: coat)
        value.clearcoatRoughness = .init(floatLiteral: 0.18)
        if emission > 0 { value.emissiveColor = .init(color: tint); value.emissiveIntensity = emission }
        materials[key] = value
        return value
    }

    private static func cachedMesh(_ key: String, _ build: () -> MeshResource) -> MeshResource {
        if let cached = meshes[key] { return cached }
        let mesh = build(); meshes[key] = mesh; return mesh
    }

    /// Static detail groups share one vertex buffer per material. No dozens of
    /// individual bolts, louvres or duplicated emissive lamp draw calls.
    @MainActor private struct Geometry {
        var positions: [SIMD3<Float>] = []
        var normals: [SIMD3<Float>] = []
        var indices: [UInt32] = []

        mutating func polygon(_ points: [SIMD3<Float>], normal: SIMD3<Float>) {
            let wound = simd_dot(simd_cross(points[1] - points[0], points[2] - points[0]), normal) >= 0
                ? points : Array(points.reversed())
            let first = UInt32(positions.count)
            positions += wound; normals += Array(repeating: normal, count: points.count)
            for index in 1..<(points.count - 1) { indices += [first, first + UInt32(index), first + UInt32(index + 1)] }
        }

        mutating func box(at center: SIMD3<Float>, size: SIMD3<Float>, orientation: simd_quatf = simd_quatf()) {
            let half = size / 2
            for (normal, corners) in [
                (SIMD3<Float>(1, 0, 0), [SIMD3<Float>(1, -1, -1), [1, 1, -1], [1, 1, 1], [1, -1, 1]]),
                (SIMD3<Float>(-1, 0, 0), [SIMD3<Float>(-1, -1, 1), [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]),
                (SIMD3<Float>(0, 1, 0), [SIMD3<Float>(-1, 1, -1), [-1, 1, 1], [1, 1, 1], [1, 1, -1]]),
                (SIMD3<Float>(0, -1, 0), [SIMD3<Float>(-1, -1, 1), [-1, -1, -1], [1, -1, -1], [1, -1, 1]]),
                (SIMD3<Float>(0, 0, 1), [SIMD3<Float>(-1, -1, 1), [1, -1, 1], [1, 1, 1], [-1, 1, 1]]),
                (SIMD3<Float>(0, 0, -1), [SIMD3<Float>(1, -1, -1), [-1, -1, -1], [-1, 1, -1], [1, 1, -1]])
            ] {
                polygon(corners.map { center + orientation.act($0 * half) }, normal: orientation.act(normal))
            }
        }

        mutating func ellipsoid(at center: SIMD3<Float>, size: SIMD3<Float>) {
            let first = UInt32(positions.count), sides = 24, rows = 12
            let half = size / 2
            for row in 0...rows { for side in 0...sides {
                let latitude = Float(row) * .pi / Float(rows), longitude = Float(side) * 2 * .pi / Float(sides)
                let unit = SIMD3<Float>(sin(latitude) * cos(longitude), cos(latitude), sin(latitude) * sin(longitude))
                positions.append(center + unit * half)
                normals.append(simd_normalize(unit / half))
                if row < rows && side < sides {
                    let i = first + UInt32(row * (sides + 1) + side), stride = UInt32(sides + 1)
                    indices += [i, i + stride + 1, i + stride, i, i + 1, i + stride + 1]
                }
            } }
        }

        func resource(_ name: String) -> MeshResource {
            var descriptor = MeshDescriptor(name: name)
            descriptor.positions = MeshBuffers.Positions(positions)
            descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
    }
}
