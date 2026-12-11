import AppKit
import CryptoKit
import Foundation
import ImageIO
import Metal
import RealityKit
import TurboMietteCore
import UniformTypeIdentifiers

/// Native production geometry, real toy dimensions, no image compositing.
@main struct RenderHumanScale {
    @MainActor static func main() async throws {
        setbuf(stdout, nil)
        let arguments = CommandLine.arguments
        let destination = URL(fileURLWithPath: arguments.dropFirst().first ?? "docs/qa/human-scale/native", isDirectory: true)
        try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
        let filter = arguments.count > 2 ? arguments[2] : "all"
        let checkPerimeter = filter == "outer-edges"
        let gpu = MTLCreateSystemDefaultDevice()!
        print("GPU: \(gpu.name)")
        let renderer = try RealityRenderer()
        renderer.cameraSettings.colorBackground = .color(NSColor(red: 0.045, green: 0.085, blue: 0.23, alpha: 1).cgColor)
        if checkPerimeter { renderer.cameraSettings.colorBackground = .color(NSColor.magenta.cgColor) }
        renderer.cameraSettings.antialiasing = .multisample4X
        renderer.cameraSettings.isToneMappingEnabled = true
        let width = checkPerimeter ? 1360 : 1600, height = checkPerimeter ? 626 : 1000
        let tracks: [(String, BreakfastTrack)] = [("kitchen", .standard), ("bedroom", .unicornBedroom), ("garage", .garageWorkshop)] + BreakfastTrack.outdoorCircuits.map { ($0.id, $0) }
        var carMeasurements: [[String: Any]] = []
        for driver in Driver.roster {
            let car = WorldArt.makeCar(driver: driver)
            let size = car.visualBounds(relativeTo: car).extents
            let meters = size * Float(HouseholdScale.metersPerWorldUnit)
            precondition((0.060...0.085).contains(meters.x), "Vehicle lost its pocket-sized length: \(driver.id)")
            precondition((0.025...0.050).contains(meters.z), "Vehicle lost its toy width: \(driver.id)")
            carMeasurements.append(["driver": driver.id, "metersXYZ": [meters.x, meters.y, meters.z]])
            print("CAR \(driver.id): \(meters) metres")
        }
        for (name, track) in tracks where filter == "all" || filter == name || (checkPerimeter && OutdoorArt.Setting(rawValue: track.id) != nil) {
            renderer.entities.removeAll()
            let world = WorldArt.makeTable(track: track)
            var measurements: [[String: Any]] = []
            var texturedModels = 0, normalMappedModels = 0, models = 0
            func inspect(_ entity: Entity) {
                if !entity.name.isEmpty {
                    let box = entity.visualBounds(relativeTo: world)
                    let size = box.extents * Float(HouseholdScale.metersPerWorldUnit)
                    let center = box.center * Float(HouseholdScale.metersPerWorldUnit)
                    if size.x > 0 || size.y > 0 || size.z > 0 {
                        measurements.append(["name": entity.name, "metersXYZ": [size.x, size.y, size.z], "centerMetersXYZ": [center.x, center.y, center.z]])
                    }
                }
                if let model = entity.components[ModelComponent.self] {
                    models += 1
                    let materials = model.materials.compactMap { $0 as? PhysicallyBasedMaterial }
                    if materials.contains(where: { $0.baseColor.texture != nil }) { texturedModels += 1 }
                    if materials.contains(where: { $0.normal.texture != nil }) { normalMappedModels += 1 }
                }
                for child in entity.children { inspect(child) }
            }
            inspect(world)
            let roster = ["lola", "malia", "rita", "baron"].compactMap { id in Driver.roster.first { $0.id == id } }
            var cars: [Entity] = []
            for (index, driver) in roster.enumerated() {
                let car = WorldArt.makeCar(driver: driver)
                let routeIndex = index * track.route.count / roster.count
                let p = track.route[routeIndex], next = track.route[(routeIndex + 1) % track.route.count]
                car.position = point(p, height: track.elevation(at: p))
                car.orientation = simd_quatf(angle: Float(atan2(next.y - p.y, next.x - p.x)), axis: [0, 1, 0])
                world.addChild(car); cars.append(car)
            }
            let camera = Entity(); world.addChild(camera)
            let cockpit = CockpitArt(driver: roster[0])
            let enclosure = FirstPersonTrackArt.make(track: track)
            cockpit.root.isEnabled = false; enclosure.isEnabled = false
            camera.addChild(cockpit.root); world.addChild(enclosure)
            StudioLighting.addDirectLights(to: world)
            renderer.entities.append(world); renderer.activeCamera = camera
            await StudioLighting.prepareEnvironment(on: world)
            let framing = name == "bedroom" ? BedroomArt.framing(aspect: 1.6)
                : name == "garage" ? GarageArt.framing(aspect: 1.6)
                : OutdoorArt.Setting(rawValue: track.id) != nil ? OutdoorArt.framing(track: track, aspect: 1.6)
                : KitchenFraming.showcase(overview: true, aspect: 1.6)
            let focus = track.route[0]
            let focusPosition = point(focus, height: track.elevation(at: focus))
            var views: [(String, Float, SIMD3<Float>, SIMD3<Float>)] = [
                ("overview", framing.scale, framing.target, framing.offset),
                ("race-start", 4.2, focusPosition, [0, 9, 9 * 0.26795]),
                ("toy-scale", 3.1, focusPosition + [0, 0.18, 0], [3.5, 4.0, 5.0])
            ]
            for (index, gate) in track.checkpoints.enumerated() {
                views.append(("checkpoint-\(index + 1)", 4.2, point(gate.center, height: track.elevation(at: gate.center)), [0, 9, 9 * 0.26795]))
            }
            var detailPoint: TMVector?
            if name == "bedroom" {
                detailPoint = UnicornBedroomLayout.houseCenter
            } else if name == "garage" {
                detailPoint = GarageLayout.benchCenter
            } else if OutdoorArt.Setting(rawValue: track.id) != nil {
                detailPoint = track.obstacles.first?.center
            } else {
                detailPoint = track.hazards.first(where: { $0.kind == .ruler })?.center
            }
            if let detailPoint {
                views.append(("signature-passage", 4.2, point(detailPoint, height: track.elevation(at: detailPoint)), [0, 9, 9 * 0.26795]))
            }
            for hazard in track.hazards where hazard.kind == .coffee || hazard.kind == .jam || hazard.kind == .oil {
                let target = point(hazard.center, height: track.elevation(at: hazard.center))
                views.append(("liquid-\(hazard.kind.rawValue)-race", 4.2, target, [0, 9, 9 * 0.26795]))
                views.append(("liquid-\(hazard.kind.rawValue)-detail", 1.75, target, [3.5, 4, 5]))
            }
            let engine = RaceEngine(player: roster[0], track: track)
            var seat = RaceCockpitCamera()
            let pose = seat.update(racer: engine.racers[0], track: track, dt: 1.0 / 60, reduceMotion: true)
            views.append(("cockpit-start", 0, SIMD3<Float>(pose.worldTarget), SIMD3<Float>(pose.worldPosition - pose.worldTarget)))
            if let ice = track.hazards.first(where: { $0.kind == .ice }) {
                // Capture the thawing edge from the approach; leave the fir in frame.
                let at = point(ice.center, height: track.elevation(at: ice.center))
                views.insert(("ice-hairpin", 2.8, at, [5.5, 5.2, -4]), at: views.count-1)
            }
            if checkPerimeter {
                // Use the largest duel projection (opposite corners), then
                // place it right at each edge, further out than the race camera.
                let aspect = Double(width) / Double(height)
                let height = RaceCameraFraming.requiredHeight(subjects: [.zero, track.size],
                    center: track.size * 0.5, aspectRatio: aspect)
                let offset = SIMD3<Float>(0, 9, 9 * 0.26795)
                let corners: [(String, TMVector)] = [
                    ("west-south", .zero), ("east-south", .init(x: track.size.x, y: 0)),
                    ("east-north", track.size), ("west-north", .init(x: 0, y: track.size.y))]
                views = corners.map { ("perimeter-" + $0.0, Float(height / 200), point($0.1, height: 0), offset) }
            }
            var captures: [[String: Any]] = []
            for (viewName, scale, target, offset) in views {
                if viewName.hasPrefix("liquid-") {
                    cars[0].position = target + [0.18, 0.025, -0.20]
                    cars[0].orientation = simd_quatf(angle: .pi / 3, axis: [0, 1, 0])
                }
                if viewName == "signature-passage", let detailPoint {
                    let offset = name == "kitchen" ? HouseholdScale.core(meters: KitchenLayout.rulerContactHeight) : 0
                    let nearestRoute = track.route.min { $0.distance(to: detailPoint) < $1.distance(to: detailPoint) }
                    let approach = OutdoorArt.Setting(rawValue: track.id) == nil ? detailPoint : (nearestRoute ?? track.route[0])
                    cars[0].position = point(approach, height: track.elevation(at: approach) + offset)
                    cars[0].orientation = simd_quatf(angle: name == "bedroom" ? .pi / 2 : 0, axis: [0, 1, 0])
                    if let marker = world.findEntity(named: "Bedroom under-roof indicator") {
                        BedroomArt.updateIndicator(marker, at: detailPoint, active: true)
                    }
                    if let marker = world.findEntity(named: "Garage under-bench indicator") {
                        GarageArt.updateIndicator(marker, at: detailPoint, active: true)
                    }
                }
                var projection = OrthographicCameraComponent()
                projection.scale = scale; projection.scaleDirection = .vertical
                projection.near = 0.01; projection.far = 160
                if viewName == "cockpit-start" {
                    enclosure.isEnabled = true; cockpit.root.isEnabled = true; cars[0].isEnabled = false
                    cockpit.update(racer: engine.racers[0], phase: engine.phase, dt: 1.0 / 60, reduceMotion: true)
                    camera.components.remove(OrthographicCameraComponent.self)
                    var seatProjection = PerspectiveCameraComponent()
                    seatProjection.fieldOfViewInDegrees = Float(pose.fieldOfViewInDegrees)
                    seatProjection.near = 0.015; seatProjection.far = 100
                    camera.components.set(seatProjection)
                } else { camera.components.set(projection) }
                camera.look(at: target, from: target + offset, relativeTo: nil)
                let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm_srgb, width: width, height: height, mipmapped: false)
                descriptor.storageMode = .shared; descriptor.usage = [.renderTarget, .shaderRead, .shaderWrite]
                let texture = gpu.makeTexture(descriptor: descriptor)!
                let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
                for _ in 0..<8 {
                    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
                        do { try renderer.updateAndRender(deltaTime: 1.0 / 60, cameraOutput: output, onComplete: { _ in continuation.resume() }) }
                        catch { continuation.resume(throwing: error) }
                    }
                }
                var bytes = [UInt8](repeating: 0, count: width * height * 4)
                bytes.withUnsafeMutableBytes { texture.getBytes($0.baseAddress!, bytesPerRow: width * 4, from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0) }
                let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
                                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: [.byteOrder32Little, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue)],
                                    provider: CGDataProvider(data: Data(bytes) as CFData)!, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
                let file = destination.appendingPathComponent("\(name)-\(viewName).png")
                let png = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil)!
                CGImageDestinationAddImage(png, image, nil); precondition(CGImageDestinationFinalize(png))
                let hash = SHA256.hash(data: try Data(contentsOf: file)).map { String(format: "%02x", $0) }.joined()
                captures.append(["file": file.lastPathComponent, "sha256": hash, "scale": scale,
                                 "target": [target.x, target.y, target.z], "offset": [offset.x, offset.y, offset.z]])
                print("RENDER \(file.path)")
            }
            let manifest: [String: Any] = ["track": track.id, "gpu": gpu.name, "pixelSize": [width, height],
                "metersPerWorldUnit": HouseholdScale.metersPerWorldUnit, "cars": carMeasurements,
                "models": models, "texturedModels": texturedModels, "normalMappedModels": normalMappedModels,
                "measurements": measurements, "captures": captures]
            let data = try JSONSerialization.data(withJSONObject: manifest, options: [.prettyPrinted, .sortedKeys])
            try data.write(to: destination.appendingPathComponent("\(name)-manifest.json"))
            print("MATERIALS \(name): \(texturedModels)/\(models) textured, \(normalMappedModels) normal mapped")
            if OutdoorArt.Setting(rawValue: track.id) != nil {
                let ground = world.findEntity(named: "Playable ground")?.components[ModelComponent.self]
                let surface = ground?.materials.first as? PhysicallyBasedMaterial
                precondition(surface?.baseColor.texture != nil && surface?.normal.texture != nil, "Outdoor ground missing its material maps")
                for prop in track.obstacles { precondition(world.findEntity(named: prop.id) != nil, "Missing scenery for " + prop.id) }
            } else {
                precondition(texturedModels > 100 && normalMappedModels > 100, "Missing room surface textures")
            }
        }
    }

    private static func point(_ point: TMVector, height: Double) -> SIMD3<Float> {
        [Float(point.x) * 0.01, Float(height) * 0.01, -Float(point.y) * 0.01]
    }
}
