import Foundation
import RealityKit
import TurboMietteCore
import simd

/// Original miniature instruments, lit by the same room environment as the cars.
/// The assembly sits entirely inside the car's collision radius. Its close
/// camera-relative scale preserves a clear road view without intersecting a wall.
@MainActor
final class CockpitArt {
    let root = Entity()
    private let steering = Entity()
    private let speedNeedle = Entity()
    private var chargeLights: [ModelEntity] = []
    private var lastHeading: Double?
    private var steeringAngle: Float = 0
    private var illuminatedCharge = -1
    private var lampState: TurboState?
    private static var meshes: [String: MeshResource] = [:]

    init(driver: Driver, bodyKit: String = "") {
        root.name = "First person cockpit · \(driver.vehicleName)"
        root.scale = [0.40, 0.40, 0.40]
        let paint: UInt32 = driver.id == "lola" ? 0x19D9F4 : driver.colorHex
        let trimColor: UInt32 = driver.id == "malia" ? 0xFFAA64 : driver.id == "lola" ? 0xFF2FA8 : 0xFFF2B8
        let kit = RacingCarPolish.colors(for: bodyKit)
        let accent = kit?.accent ?? trimColor
        let body = RacingCarPolish.paint(kit?.paint ?? paint, roughness: 0.16, metallic: 0.26)
        let rubber = HouseholdMaterials.material(kind: .rubber, color: 0x18243D, roughness: 0.77)
        let metal = HouseholdMaterials.material(kind: .metal, color: 0xD2E0EA, roughness: 0.21, metallic: 0.86)
        let trim = HouseholdMaterials.material(kind: .plastic, color: accent, roughness: 0.24)

        // A smooth die-cast bonnet, rather than a screen-space image.
        let bonnet = ModelEntity(mesh: Self.bonnetMesh(), materials: [body])
        bonnet.name = "Clearcoated curved miniature bonnet"
        root.addChild(bonnet)
        for side: Float in [-1, 1] {
            let stripe = ModelEntity(mesh: Self.bonnetStripe(side: side), materials: [trim])
            stripe.name = "Curved cockpit racing stripe"
            root.addChild(stripe)
        }
        for side: Float in [-1, 1] {
            box(root, size: [0.014, 0.007, 0.114], at: [side * 0.055, -0.185, -0.293], material: trim)
            let fender = box(root, size: [0.061, 0.047, 0.148], at: [side * 0.174, -0.220, -0.285], material: body)
            fender.orientation = simd_quatf(angle: side * 0.07, axis: [0, 0, 1])
            sphere(root, size: [0.026, 0.011, 0.023], at: [side * 0.161, -0.186, -0.340], material: metal)
        }
        box(root, size: [0.43, 0.065, 0.065], at: [0, -0.147, -0.289], material: rubber)
        box(root, size: [0.405, 0.011, 0.063], at: [0, -0.113, -0.292], material: trim)
        box(root, size: [0.385, 0.040, 0.005], at: [0, -0.142, -0.253], material: metal)

        // A real moving needle gives speed feedback without claiming a road-car
        // unit for a seven-centimetre toy. Six lamps show the actual boost charge.
        let gauge = Entity(); gauge.position = [-0.102, -0.130, -0.248]; root.addChild(gauge)
        let bezel = cylinder(gauge, radius: 0.044, height: 0.006, at: .zero, material: metal)
        bezel.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
        let face = cylinder(gauge, radius: 0.038, height: 0.008, at: [0, 0, 0.002], material: rubber)
        face.orientation = bezel.orientation
        for tick in 0..<11 {
            let a = Float(tick) / 10 * .pi * 1.5 - .pi * 0.75
            let mark = box(gauge, size: [0.002, tick.isMultiple(of: 2) ? 0.009 : 0.005, 0.0015],
                           at: [sin(a) * 0.029, cos(a) * 0.029, 0.008], material: trim)
            mark.orientation = simd_quatf(angle: -a, axis: [0, 0, 1])
        }
        speedNeedle.name = "Speed needle"
        speedNeedle.position.z = 0.010; gauge.addChild(speedNeedle)
        box(speedNeedle, size: [0.0025, 0.029, 0.002], at: [0, 0.011, 0], material: trim)
        sphere(gauge, size: [0.009, 0.009, 0.004], at: [0, 0, 0.013], material: metal)
        for index in 0..<6 {
            let x = Float(index) * 0.012 + 0.070
            box(root, size: [0.0085, 0.013, 0.004], at: [x, -0.134, -0.247], material: rubber)
            let lamp = ModelEntity(mesh: Self.mesh("lamp") { .generateBox(size: 1, cornerRadius: 0.12) },
                                   materials: [UnlitMaterial(color: nativeColor(index == 5 ? 0xFFF375 : 0x79F6CC))])
            lamp.scale = [0.0055, 0.009, 0.002]
            lamp.position = [x, -0.134, -0.244]
            lamp.name = "Boost charge lamp \(index + 1)"
            root.addChild(lamp); chargeLights.append(lamp)
        }
        for side: Float in [-1, 1] {
            sphere(root, size: [0.007, 0.007, 0.003], at: [side * 0.186, -0.139, -0.248], material: metal)
        }

        steering.name = "Moving cockpit steering wheel"
        steering.position = [0, -0.166, -0.244]
        root.addChild(steering)
        let rim = ModelEntity(mesh: Self.steeringMesh(), materials: [rubber]); steering.addChild(rim)
        for angle: Float in [0, .pi * 2 / 3, -.pi * 2 / 3] {
            let spoke = box(steering, size: [0.015, 0.050, 0.008], at: [sin(angle) * 0.021, cos(angle) * 0.021, 0], material: metal)
            spoke.orientation = simd_quatf(angle: -angle, axis: [0, 0, 1])
        }
        sphere(steering, size: [0.042, 0.042, 0.011], at: [0, 0, 0.009], material: body)
        box(steering, size: [0.005, 0.018, 0.002], at: [0, 0.060, 0.009], material: trim)

        // Small silhouettes distinguish the cars as well as their paint.
        if driver.id == "malia" {
            for x: Float in [-0.065, 0, 0.065] {
                cylinder(root, radius: 0.014, height: 0.007, at: [x, -0.186, -0.313], material: trim)
            }
        } else if driver.id == "rita" || driver.id == "gigi" {
            for x: Float in [-0.032, 0.032] {
                box(root, size: [0.017, 0.027, 0.046], at: [x, -0.178, -0.319], material: metal)
            }
        } else if driver.id == "papi" {
            box(root, size: [0.233, 0.006, 0.054], at: [0, -0.188, -0.328], material: trim)
        } else if driver.id == "baron" {
            sphere(root, size: [0.025, 0.020, 0.023], at: [0, -0.178, -0.327], material: metal)
        }
        Self.configureShadows(in: root)
    }

    func update(racer: RacerState, phase: RacePhase = .racing, dt: Double, reduceMotion: Bool) {
        let turn = lastHeading.map { atan2(sin(racer.heading - $0), cos(racer.heading - $0)) } ?? 0
        lastHeading = reduceMotion ? nil : racer.heading
        // Drift is an unsigned slip amount in the engine. Heading rate keeps
        // right and left steering faithful instead of always adding left lock.
        let target = reduceMotion || dt <= 0 ? Float(0) : Float(max(-0.65, min(0.65, turn / max(1.0 / 120, dt) * 0.18)))
        let blend = Float(dt > 0 && !reduceMotion ? 1 - exp(-min(dt, 0.25) * 14) : 1)
        steeringAngle += (target - steeringAngle) * blend
        steering.orientation = simd_quatf(angle: steeringAngle, axis: [0, 0, 1])
        let speed = Float(max(0, min(1, racer.speed / 600)))
        speedNeedle.orientation = simd_quatf(angle: .pi * 0.75 - speed * .pi * 1.5, axis: [0, 0, 1])
        let charge = max(0, min(6, Int(ceil(racer.boostCharge * 6))))
        let state = racer.turboState(during: phase)
        if state != lampState {
            let color: UInt32 = state == .active ? 0x54EAFF : state == .ready ? 0x79F6CC : 0xFFE43B
            let material = UnlitMaterial(color: nativeColor(color))
            for light in chargeLights { light.model?.materials = [material] }
            lampState = state
        }
        if charge != illuminatedCharge {
            for (index, light) in chargeLights.enumerated() { light.isEnabled = index < charge }
            illuminatedCharge = charge
        }
    }

    func resetMotion() { lastHeading = nil; steeringAngle = 0 }

    static func configureShadows(in entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(DynamicLightShadowComponent(castsShadow: false))
            entity.components.set(GroundingShadowComponent(castsShadow: false, receivesShadow: false))
        }
        for child in entity.children { configureShadows(in: child) }
    }

    private static func bonnetMesh() -> MeshResource {
        mesh("curved bonnet") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = [], indices: [UInt32] = []
            let rows = 12, columns = 20
            for row in 0...rows {
                let v = Float(row) / Float(rows)
                let z = -0.23 - v * 0.13
                let width = 0.171 - v * 0.030
                for column in 0...columns {
                    let u = Float(column) / Float(columns), lateral = u * 2 - 1
                    positions.append([lateral * width, -0.187 - v * 0.020 - lateral * lateral * 0.020, z])
                    normals.append(simd_normalize(SIMD3<Float>(lateral * 0.24, 1, -0.15)))
                    uv.append([u, v])
                    if row < rows && column < columns {
                        let a = UInt32(row * (columns + 1) + column), n = UInt32(columns + 1)
                        indices += [a, a + 1, a + n, a + 1, a + n + 1, a + n]
                    }
                }
            }
            var descriptor = MeshDescriptor(name: "Smooth die-cast cockpit bonnet")
            descriptor.positions = MeshBuffers.Positions(positions)
            descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.textureCoordinates = MeshBuffers.TextureCoordinates(uv)
            descriptor.primitives = .triangles(indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? .generateBox(size: [0.34, 0.01, 0.13])
        }
    }

    private static func bonnetStripe(side: Float) -> MeshResource {
        mesh("bonnet stripe \(side)") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            for row in 0...12 {
                let v = Float(row) / 12, width = 0.171 - v * 0.030
                for edge: Float in [-1, 1] {
                    let x = side * 0.053 + edge * 0.006
                    let lateral = x / width
                    positions.append([x, -0.1862 - v * 0.020 - lateral * lateral * 0.020, -0.23 - v * 0.13])
                    normals.append(simd_normalize([lateral * 0.24, 1, -0.15]))
                }
                if row < 12 {
                    let a = UInt32(row * 2)
                    indices += [a, a + 1, a + 2, a + 1, a + 3, a + 2]
                }
            }
            var descriptor = MeshDescriptor(name: "Painted curve-following bonnet stripes")
            descriptor.positions = MeshBuffers.Positions(positions)
            descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? .generateBox(size: [0.012, 0.001, 0.13])
        }
    }

    private static func steeringMesh() -> MeshResource {
        mesh("steering rim") {
            var positions: [SIMD3<Float>] = [], normals: [SIMD3<Float>] = [], indices: [UInt32] = []
            let around = 56, tube = 10
            for a in 0...around { for b in 0...tube {
                let angle = Float(a) * .pi * 2 / Float(around), cross = Float(b) * .pi * 2 / Float(tube)
                let normal: SIMD3<Float> = [cos(angle) * cos(cross), sin(angle) * cos(cross), sin(cross)]
                positions.append([cos(angle) * 0.063 + normal.x * 0.009, sin(angle) * 0.063 + normal.y * 0.009, normal.z * 0.009])
                normals.append(normal)
                if a < around && b < tube {
                    let i = UInt32(a * (tube + 1) + b), n = UInt32(tube + 1)
                    indices += [i, i + n, i + n + 1, i, i + n + 1, i + 1]
                }
            } }
            var descriptor = MeshDescriptor(name: "Soft rubber cockpit steering rim")
            descriptor.positions = MeshBuffers.Positions(positions); descriptor.normals = MeshBuffers.Normals(normals)
            descriptor.primitives = .triangles(indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? .generateSphere(radius: 0.08)
        }
    }

    @discardableResult private func box(_ parent: Entity, size: SIMD3<Float>, at: SIMD3<Float>, material: any Material) -> ModelEntity {
        model(parent, mesh: Self.mesh("rounded box") { .generateBox(size: 1, cornerRadius: 0.12) }, size: size, at: at, material: material)
    }
    @discardableResult private func sphere(_ parent: Entity, size: SIMD3<Float>, at: SIMD3<Float>, material: any Material) -> ModelEntity {
        model(parent, mesh: Self.mesh("sphere") { .generateSphere(radius: 0.5) }, size: size, at: at, material: material)
    }
    @discardableResult private func cylinder(_ parent: Entity, radius: Float, height: Float, at: SIMD3<Float>, material: any Material) -> ModelEntity {
        model(parent, mesh: Self.mesh("cylinder") { .generateCylinder(height: 1, radius: 0.5) }, size: [radius * 2, height, radius * 2], at: at, material: material)
    }
    private func model(_ parent: Entity, mesh: MeshResource, size: SIMD3<Float>, at: SIMD3<Float>, material: any Material) -> ModelEntity {
        let entity = ModelEntity(mesh: mesh, materials: [material]); entity.scale = size; entity.position = at; parent.addChild(entity); return entity
    }
    private static func mesh(_ key: String, create: () -> MeshResource) -> MeshResource {
        if let cached = meshes[key] { return cached }
        let value = create(); meshes[key] = value; return value
    }
}
