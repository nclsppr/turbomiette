import Foundation
import RealityKit
#if os(macOS)
import AppKit
private typealias BrickColor = NSColor
#else
import UIKit
private typealias BrickColor = UIColor
#endif

/// Original, unbranded construction-brick roadster. WorldArt supplies the
/// four standard wheel children; this assembly never changes their pivots.
@MainActor
enum MaliaCarArt {
    private static let iris: UInt32 = 0x824DEB
    private static let mint: UInt32 = 0x3FE5A8
    private static let apricot: UInt32 = 0xFFAE37
    private static let navy: UInt32 = 0x102448
    private static var meshes: [String: MeshResource] = [:]
    private static var materials: [String: PhysicallyBasedMaterial] = [:]

    static func build(on car: Entity, iris: UInt32) {
        // Hub covers inherit the existing wheel transforms and rolling motion.
        for wheel in car.children where wheel.name.hasPrefix("wheel-") {
            let side: Float = wheel.position.z > 0 ? 1 : -1
            _ = model(wheel, mesh: mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) },
                size: [0.26, 0.021, 0.26], at: [0, side * 0.573, 0], color: apricot)
            _ = model(wheel, mesh: mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) },
                size: [0.11, 0.038, 0.11], at: [0, side * 0.594, 0], color: mint)
        }
        let body = Entity(); body.name = "La Bricabrac studded body"; car.addChild(body)
        #if !WEB_ASSET_EXPORT
        var studs = [UInt32: [SIMD3<Float>]]()
        #endif
        func brick(_ parent: Entity, size: SIMD3<Float>, at position: SIMD3<Float>, color: UInt32,
                   studsX: Int = 0, studsZ: Int = 0) {
            box(parent, size, position, color)
            for x in 0..<studsX { for z in 0..<studsZ {
                let center = position + SIMD3<Float>((Float(x) + 0.5) * size.x / Float(studsX) - size.x / 2,
                    size.y / 2 + 0.006, (Float(z) + 0.5) * size.z / Float(studsZ) - size.z / 2)
                #if WEB_ASSET_EXPORT
                addStud(to: parent, at: center, color: color)
                #else
                studs[color, default: []].append(center)
                #endif
            } }
        }
        // A broad bottom plate, separate bricks and exposed studs make the
        // assembly legible even when the car occupies only a few dozen pixels.
        brick(body, size: [0.51, 0.032, 0.258], at: [0, 0.100, 0], color: apricot)
        brick(body, size: [0.162, 0.047, 0.264], at: [0.176, 0.1365, 0], color: mint)
        brick(body, size: [0.162, 0.027, 0.264], at: [0.176, 0.1735, 0], color: iris, studsX: 2, studsZ: 3)
        brick(body, size: [0.087, 0.083, 0.264], at: [-0.219, 0.156, 0], color: iris, studsX: 1, studsZ: 3)
        for side: Float in [-1, 1] {
            brick(body, size: [0.129, 0.051, 0.040], at: [0.026, 0.141, side * 0.119], color: mint, studsX: 2, studsZ: 1)
            brick(body, size: [0.126, 0.064, 0.040], at: [-0.104, 0.148, side * 0.119], color: mint, studsX: 2, studsZ: 1)
            // Separate fender bricks sit above each wheel, leaving tyres exposed.
            brick(body, size: [0.131, 0.025, 0.038], at: [0.155, 0.174, side * 0.146], color: iris)
            brick(body, size: [0.131, 0.025, 0.038], at: [-0.155, 0.174, side * 0.146], color: iris)
            box(body, [0.012, 0.033, 0.048], [0.263, 0.144, side * 0.080], apricot)
            RacingCarPolish.finishHeadlight(box(body, [0.007, 0.021, 0.035], [0.271, 0.146, side * 0.080], 0xFAFFFF), color: 0xFAFFFF)
        }
        box(body, [0.021, 0.023, 0.281], [0.267, 0.098, 0], apricot)
        box(body, [0.022, 0.019, 0.278], [-0.267, 0.100, 0], apricot)
        box(body, [0.006, 0.018, 0.057], [0.272, 0.143, 0], navy)
        // The open cockpit is deliberately low so both passengers read from above.
        box(body, [0.260, 0.011, 0.181], [-0.044, 0.124, 0], navy)
        for z: Float in [-0.063, 0.063] {
            box(body, [0.089, 0.025, 0.083], [-0.082, 0.151, z], iris)
            box(body, [0.025, 0.086, 0.084], [-0.132, 0.191, z], apricot)
        }
        // Small apricot handlebar behind the passengers, never a roof.
        rod(body, [-0.169, 0.190, -0.093], [-0.169, 0.265, -0.093], 0.006, apricot)
        rod(body, [-0.169, 0.190, 0.093], [-0.169, 0.265, 0.093], 0.006, apricot)
        rod(body, [-0.169, 0.265, -0.093], [-0.169, 0.265, 0.093], 0.006, apricot)
        for side: Float in [-1, 1] {
            brick(body, size: [0.031, 0.064, 0.037], at: [-0.222, 0.232, side * 0.082], color: mint)
        }
        brick(body, size: [0.090, 0.022, 0.282], at: [-0.222, 0.275, 0], color: apricot, studsX: 1, studsZ: 3)
        #if !WEB_ASSET_EXPORT
        for color in [iris, mint, apricot] {
            if let centers = studs[color] { addStudBatch(to: body, centers: centers, color: color) }
        }
        #endif
        CrewArt.malia.install(on: body) { crew in
            makeMalia(in: crew)
            makePampy(in: crew)
        }
    }

    private static func makeMalia(in body: Entity) {
        let girl = Entity(); girl.name = "Malia blonde with translucent glasses"
        girl.position = [-0.052, 0.225, 0.065]; body.addChild(girl)
        let skin: UInt32 = 0xF5C395, blonde: UInt32 = 0xFFD765
        sphere(girl, [0.072, 0.094, 0.078], [-0.008, -0.015, 0], iris)
        sphere(girl, [0.088, 0.102, 0.095], [0, 0.074, 0], skin, roughness: 0.62)
        sphere(girl, [0.095, 0.095, 0.108], [-0.020, 0.093, 0], blonde)
        for side: Float in [-1, 1] {
            sphere(girl, [0.080, 0.089, 0.029], [-0.010, 0.057, side * 0.046], blonde)
            sphere(girl, [0.024, 0.048, 0.031], [0.021, 0.108, side * 0.031], blonde)
            sphere(girl, [0.008, 0.018, 0.017], [0.043, 0.084, side * 0.025], 0xFFFDF1, roughness: 0.38)
            sphere(girl, [0.008, 0.011, 0.010], [0.048, 0.085, side * 0.025], navy)
            sphere(girl, [0.004, 0.004, 0.004], [0.053, 0.088, side * 0.024], 0xFFFFFF, roughness: 0.15)
            let frame = model(girl, mesh: eyeglassRim(), size: [0.006, 0.028, 0.029],
                at: [0.053, 0.085, side * 0.027], color: 0xC2F7FF, roughness: 0.13, opacity: 0.76)
            frame.name = "Translucent spectacle rim"
            sphere(girl, [0.004, 0.048, 0.051], [0.052, 0.085, side * 0.027], 0xD8F9FF, roughness: 0.08, opacity: 0.18)
            rod(girl, [0.049, 0.087, side * 0.054], [-0.020, 0.089, side * 0.053], 0.003, 0xC2F7FF)
            rod(girl, [-0.006, -0.006, side * 0.036], [0.074, -0.012, side * 0.029], 0.014, iris)
            sphere(girl, [0.022, 0.023, 0.022], [0.075, -0.010, side * 0.029], skin)
        }
        box(girl, [0.008, 0.006, 0.016], [0.057, 0.087, 0], 0xC2F7FF)
        sphere(girl, [0.020, 0.017, 0.015], [0.050, 0.063, 0], skin)
        sphere(girl, [0.006, 0.006, 0.028], [0.042, 0.045, 0], 0xBD466E)
        // An open cap with separate side protection leaves the large glasses
        // and blonde bob visible. Its stripe follows the curved helmet mesh.
        _ = model(girl, mesh: helmetCap(stripe: false), size: [0.058, 0.061, 0.061],
            at: [-0.010, 0.100, 0], color: iris)
        _ = model(girl, mesh: helmetCap(stripe: true), size: [0.0585, 0.0615, 0.0615],
            at: [-0.010, 0.100, 0], color: apricot)
        for side: Float in [-1, 1] {
            sphere(girl, [0.067, 0.063, 0.019], [-0.025, 0.081, side * 0.057], iris)
        }
        let steering = model(girl, mesh: eyeglassRim(), size: [0.007, 0.032, 0.034],
            at: [0.081, -0.010, 0], color: navy, roughness: 0.58)
        steering.name = "Malia steering wheel"
    }

    private static func makePampy(in body: Entity) {
        let dog = Entity(); dog.name = "Pampy golden retriever passenger"
        dog.position = [-0.051, 0.227, -0.064]; body.addChild(dog)
        let honey: UInt32 = 0xFF791A, muzzle: UInt32 = 0xFFB567, ear: UInt32 = 0xEB5C0B
        sphere(dog, [0.086, 0.115, 0.084], [-0.020, -0.010, 0], honey)
        sphere(dog, [0.104, 0.090, 0.104], [0.011, 0.074, 0], honey)
        for side: Float in [-1, 1] {
            let floppy = sphere(dog, [0.058, 0.101, 0.037], [-0.008, 0.058, side * 0.055], ear)
            floppy.orientation = simd_quatf(angle: side * 0.10, axis: [1, 0, 0])
            sphere(dog, [0.013, 0.014, 0.013], [0.054, 0.088, side * 0.031], navy)
            sphere(dog, [0.005, 0.005, 0.005], [0.061, 0.091, side * 0.029], 0xFFF9DE, roughness: 0.16)
            sphere(dog, [0.049, 0.035, 0.043], [0.064, 0.057, side * 0.018], muzzle)
            sphere(dog, [0.054, 0.027, 0.028], [0.052, -0.036, side * 0.032], honey)
        }
        sphere(dog, [0.025, 0.019, 0.030], [0.087, 0.067, 0], 0x43302B)
        sphere(dog, [0.020, 0.035, 0.020], [0.075, 0.034, 0], 0xF37794)
        box(dog, [0.066, 0.012, 0.085], [-0.009, 0.012, 0], mint)
        sphere(dog, [0.009, 0.022, 0.022], [0.031, 0.003, 0], apricot)
        rod(dog, [-0.055, -0.020, 0], [-0.083, 0.029, -0.016], 0.011, honey)
    }

    private static func addStud(to parent: Entity, at p: SIMD3<Float>, color: UInt32) {
        let stud = model(parent, mesh: mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) },
            size: [0.032, 0.012, 0.032], at: p, color: color)
        stud.name = "Unbranded construction stud"
    }

    /// Twenty fixed studs share three body-local meshes. Each ring has
    /// distinct normals for its caps and the smooth cylindrical wall.
    private static func addStudBatch(to body: Entity, centers: [SIMD3<Float>], color: UInt32) {
        let key = "Fixed studs \(color)"
        if meshes[key] == nil {
            let sides = 24
            var points = [SIMD3<Float>](), normals = [SIMD3<Float>](), indices = [UInt32]()
            let top = SIMD3<Float>(0, 1, 0)
            for center in centers {
                let base = UInt32(points.count)
                let upper = center + top * 0.006, lower = center - top * 0.006
                points += [upper, lower]
                normals += [top, -top]
                for i in 0..<sides {
                    let angle = Float(i) * 2 * .pi / Float(sides)
                    let normal = SIMD3<Float>(cos(angle), 0, sin(angle))
                    let p = normal * 0.016
                    points += [upper + p, lower + p, upper + p, lower + p]
                    normals += [top, -top, normal, normal]
                    let a = base + 2 + UInt32(i * 4)
                    let b = base + 2 + UInt32((i + 1) % sides * 4)
                    indices += [base, b, a, base + 1, a + 1, b + 1]
                    indices += [a + 3, a + 2, b + 2, a + 3, b + 2, b + 3]
                }
            }
            var descriptor = MeshDescriptor(name: key)
            descriptor.positions = .init(points)
            descriptor.normals = .init(normals)
            descriptor.primitives = .triangles(indices)
            meshes[key] = try? MeshResource.generate(from: [descriptor])
        }
        guard let batch = meshes[key] else {
            for center in centers { addStud(to: body, at: center, color: color) }
            return
        }
        let studs = model(body, mesh: batch, size: SIMD3(repeating: 1), at: .zero, color: color)
        studs.name = key
    }

    @discardableResult private static func box(_ parent: Entity, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ color: UInt32) -> ModelEntity {
        model(parent, mesh: mesh("brick") { WorldArt.mouldedPart(radius: 0.065) }, size: size, at: position, color: color)
    }

    @discardableResult private static func sphere(_ parent: Entity, _ size: SIMD3<Float>, _ position: SIMD3<Float>, _ color: UInt32,
                                                 roughness: Float = 0.29, opacity: Float = 1) -> ModelEntity {
        model(parent, mesh: mesh("sphere") { WorldArt.mouldedPart(radius: 0.5) }, size: size, at: position, color: color, roughness: roughness, opacity: opacity)
    }

    private static func rod(_ parent: Entity, _ start: SIMD3<Float>, _ end: SIMD3<Float>, _ radius: Float, _ color: UInt32) {
        let direction = end - start, length = simd_length(direction)
        let part = model(parent, mesh: mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) },
            size: [radius * 2, length, radius * 2], at: (start + end) / 2, color: color)
        part.orientation = simd_quatf(from: [0, 1, 0], to: direction / length)
    }

    private static func eyeglassRim() -> MeshResource {
        mesh("open spectacle rim") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            let steps = 32, rings = 8
            for i in 0...steps { for j in 0...rings {
                let a = Float(i) * 2 * .pi / Float(steps), b = Float(j) * 2 * .pi / Float(rings)
                positions.append([cos(b), sin(a) * (1 + sin(b) * 0.115), cos(a) * (1 + sin(b) * 0.115)])
                normals.append(simd_normalize(SIMD3<Float>(cos(b) * 0.115, sin(a) * sin(b), cos(a) * sin(b))))
                if i < steps && j < rings {
                    let k = UInt32(i * (rings + 1) + j), n = UInt32(rings + 1)
                    indices += [k, k + n, k + n + 1, k, k + n + 1, k + 1]
                }
            } }
            var descriptor = MeshDescriptor(name: "Open translucent spectacle rim")
            descriptor.positions = MeshBuffers.Positions(positions); descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
    }

    private static func helmetCap(stripe: Bool) -> MeshResource {
        mesh("open helmet \(stripe)") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            let latitudeSteps = 12, longitudeSteps = stripe ? 6 : 40
            let patches: [(Float, Float)] = stripe ? [(-0.19, 0.19), (.pi - 0.19, .pi + 0.19)] : [(0, 2 * .pi)]
            for (start, end) in patches {
                let base = UInt32(positions.count)
                for i in 0...latitudeSteps { for j in 0...longitudeSteps {
                    let latitude = Float(i) / Float(latitudeSteps) * .pi / 2
                    let longitude = start + Float(j) / Float(longitudeSteps) * (end - start)
                    let vertex = SIMD3<Float>(sin(latitude) * cos(longitude), cos(latitude), sin(latitude) * sin(longitude))
                    positions.append(vertex); normals.append(vertex)
                    if i < latitudeSteps && j < longitudeSteps {
                        let k = base + UInt32(i * (longitudeSteps + 1) + j), n = UInt32(longitudeSteps + 1)
                        indices += [k, k + 1, k + n + 1, k, k + n + 1, k + n]
                    }
                } }
            }
            var descriptor = MeshDescriptor(name: stripe ? "Apricot helmet stripe" : "Open iris helmet")
            descriptor.positions = MeshBuffers.Positions(positions); descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return try! MeshResource.generate(from: [descriptor])
        }
    }

    private static func mesh(_ key: String, _ create: () -> MeshResource) -> MeshResource {
        if let cached = meshes[key] { return cached }
        let value = create(); meshes[key] = value; return value
    }

    private static func model(_ parent: Entity, mesh: MeshResource, size: SIMD3<Float>, at position: SIMD3<Float>,
                              color: UInt32, roughness: Float = 0.29, opacity: Float = 1) -> ModelEntity {
        let key = "\(color)-\(roughness)-\(opacity)"
        let material: PhysicallyBasedMaterial
        if let cached = materials[key] { material = cached } else {
            var value = PhysicallyBasedMaterial()
            value.baseColor = .init(tint: BrickColor(red: CGFloat((color >> 16) & 255) / 255,
                green: CGFloat((color >> 8) & 255) / 255, blue: CGFloat(color & 255) / 255, alpha: 1))
            value.roughness = .init(floatLiteral: roughness)
            // Coloured bricks retain polished injection-moulded plastic, while
            // skin and Pampy's coat keep a soft finish distinct from the body.
            let polished = color == iris || color == mint || color == apricot || color == navy
            value.clearcoat = .init(floatLiteral: polished ? 0.85 : 0.12)
            value.clearcoatRoughness = .init(floatLiteral: polished ? 0.12 : 0.35)
            if opacity < 1 { value.blending = .transparent(opacity: .init(floatLiteral: opacity)) }
            materials[key] = value; material = value
        }
        let entity = ModelEntity(mesh: mesh, materials: [material])
        entity.scale = size; entity.position = position; parent.addChild(entity)
        return entity
    }
}
