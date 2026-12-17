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
    private var illuminatedCharge = -1
    private var lampState: TurboState?
    private static var meshes: [String: MeshResource] = [:]

    init(driver: Driver, bodyKit: String = "", finish: ToyPaint = .stock) {
        root.name = "First person cockpit · \(driver.vehicleName)"
        root.scale = [0.40, 0.40, 0.40]
        let (paint, trimColor) = CockpitGeometry.colors(driverID: driver.id, base: driver.colorHex)
        let kit = RacingCarPolish.colors(for: bodyKit)
        let accent = kit?.accent ?? trimColor
        #if targetEnvironment(simulator)
        // Reuse plain tints for the small, separately submitted parts.
        let body = UnlitMaterial(color: nativeColor(finish.tint ?? kit?.paint ?? paint))
        let rubber = UnlitMaterial(color: nativeColor(0x18243D))
        let metal = UnlitMaterial(color: nativeColor(0xD2E0EA))
        let trim = UnlitMaterial(color: nativeColor(accent))
        #else
        let body = RacingCarPolish.paint(finish.tint ?? kit?.paint ?? paint, roughness: 0.16, metallic: 0.26)
        let rubber = HouseholdMaterials.material(kind: .rubber, color: 0x18243D, roughness: 0.77)
        let metal = HouseholdMaterials.material(kind: .metal, color: 0xD2E0EA, roughness: 0.21, metallic: 0.86)
        let trim = HouseholdMaterials.material(kind: .plastic, color: accent, roughness: 0.24)
        #endif

        let number = driver.portraitIndex + 1
        let finishes: [any Material] = [rubber, metal, trim, body]
        let panel = Self.install("Instrument panel \(number)", on: root, materials: finishes) {
            CockpitGeometry.dashboard(driverID: driver.id, number: number)
        }
        if !panel {
            // Keep a dark background for the needle and lamps if the driver
            // cannot build the detailed mesh.
            box(root, size: [0.43, 0.065, 0.065], at: [0, -0.147, -0.289], material: rubber)
            let face = cylinder(root, radius: 0.044, height: 0.008, at: CockpitGeometry.dial, material: rubber)
            face.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
        }
        speedNeedle.name = "Speed needle"
        speedNeedle.position = CockpitGeometry.dial + [0, 0, 0.010]
        root.addChild(speedNeedle)
        let luminous = Self.mesh("luminous moulding") {
            let lens = CockpitGeometry.lens()
            var descriptor = MeshDescriptor(name: "Enamel lens")
            descriptor.positions = MeshBuffers.Positions(lens.positions)
            descriptor.normals = MeshBuffers.Normals(lens.normals)
            descriptor.primitives = .triangles(lens.indices)
            return (try? MeshResource.generate(from: [descriptor])) ?? .generateBox(size: 1, cornerRadius: 0.12)
        }
        _ = model(speedNeedle, mesh: luminous, size: [0.004, 0.029, 0.002], at: [0, 0.011, 0],
                  material: UnlitMaterial(color: nativeColor(0xFFEB71)))
        for index in 0..<6 {
            let lamp = model(root, mesh: luminous, size: [0.0055, 0.009, 0.002],
                             at: CockpitGeometry.lamp(index),
                             material: UnlitMaterial(color: nativeColor(index == 5 ? 0xFFF375 : 0x79F6CC)))
            lamp.name = "Boost charge lamp \(index + 1)"
            chargeLights.append(lamp)
        }

        steering.name = "Moving cockpit steering wheel"
        steering.position = CockpitGeometry.axle
        root.addChild(steering)
        if !Self.install("Steering wheel \(driver.id)", on: steering, materials: finishes, build: { .wheel(driverID: driver.id) }) {
            let wheel = cylinder(steering, radius: 0.054, height: 0.016, at: .zero, material: rubber)
            wheel.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
            box(steering, size: [0.005, 0.018, 0.002], at: [0, 0.046, 0.009], material: trim)
        }

        let bonnet = Self.install("Bonnet \(driver.id)", on: root, materials: finishes) {
            CockpitGeometry.bonnet(driverID: driver.id)
        }
        if !bonnet {
            box(root, size: [0.34, 0.01, 0.13], at: [0, -0.201, -0.295], material: body)
        }
        Self.configureShadows(in: root)
    }

    func update(racer: RacerState, phase: RacePhase = .racing, pose: RaceCameraPose) {
        steering.orientation = simd_quatf(angle: Float(pose.steeringWheelAngle), axis: [0, 0, 1])
        speedNeedle.orientation = simd_quatf(angle: Float(pose.speedNeedleAngle), axis: [0, 0, 1])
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

    static func configureShadows(in entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(DynamicLightShadowComponent(castsShadow: false))
            entity.components.set(GroundingShadowComponent(castsShadow: false, receivesShadow: false))
        }
        for child in entity.children { configureShadows(in: child) }
    }

    private struct Part {
        let mesh: MeshResource
        let slot: Int?
    }
    private static var assemblies = [String: [Part]]()

    // Build the entire pivot before attaching it. If RealityKit rejects a
    // descriptor, fall back as a unit rather than leaving a partial dial.
    private static func install(_ name: String, on parent: Entity, materials: [any Material],
                                build: () -> CockpitGeometry) -> Bool {
        let parts: [Part]
        if let cached = assemblies[name] {
            parts = cached
        } else {
            let shape = build()
            #if targetEnvironment(simulator)
            // A single large mesh could be missing in the simulator's first
            // capture, while small meshes (needle and lamps) were visible.
            var pieces: [Part] = []
            for (index, batch) in shape.simulatorBatches().enumerated() {
                var descriptor = MeshDescriptor(name: "\(name) \(index)")
                descriptor.positions = MeshBuffers.Positions(batch.vertices.map { shape.positions[$0] })
                descriptor.normals = MeshBuffers.Normals(batch.vertices.map { shape.normals[$0] })
                descriptor.primitives = .triangles(batch.indices)
                guard let mesh = try? MeshResource.generate(from: [descriptor]) else { return false }
                pieces.append(Part(mesh: mesh, slot: batch.slot))
            }
            parts = pieces
            #else
            var descriptor = MeshDescriptor(name: name)
            descriptor.positions = MeshBuffers.Positions(shape.positions)
            descriptor.normals = MeshBuffers.Normals(shape.normals)
            descriptor.textureCoordinates = MeshBuffers.TextureCoordinates(shape.uv)
            descriptor.primitives = .triangles(shape.indices)
            descriptor.materials = .perFace(shape.finishes)
            guard let mesh = try? MeshResource.generate(from: [descriptor]) else { return false }
            parts = [Part(mesh: mesh, slot: nil)]
            #endif
            assemblies[name] = parts
        }
        for part in parts {
            let paints = part.slot.map { [materials[$0]] } ?? materials
            parent.addChild(ModelEntity(mesh: part.mesh, materials: paints))
        }
        return true
    }

    @discardableResult private func box(_ parent: Entity, size: SIMD3<Float>, at: SIMD3<Float>, material: any Material) -> ModelEntity {
        model(parent, mesh: Self.mesh("rounded box") { .generateBox(size: 1, cornerRadius: 0.12) }, size: size, at: at, material: material)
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
