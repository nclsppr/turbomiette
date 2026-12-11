import AppKit
import CryptoKit
import Foundation
import ImageIO
import Metal
import RealityKit
import TurboMietteCore
import UniformTypeIdentifiers

/// Captures the production RaceWorld and its real camera during a deterministic
/// driving replay. No substitute car/scene/camera or image compositing.
@main struct RenderFirstPerson {
    @MainActor static func main() async throws {
        setbuf(stdout, nil)
        let destination = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? ".build/first-person-captures")
        try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
        guard let gpu = MTLCreateSystemDefaultDevice() else { fatalError("Metal GPU required") }
        let width = 1600, height = 1000
        var captures: [[String: Any]] = []
        for (name, track) in [("kitchen", BreakfastTrack.standard), ("bedroom", .unicornBedroom), ("garage", .garageWorkshop)] {
            let engine = RaceEngine(player: Driver.roster[6], seed: 42, track: track)
            let world = RaceWorld()
            world.cameraMode = .cockpit
            world.build(engine: engine)
            world.resize(size: CGSize(width: width, height: height), engine: engine)
            precondition(world.effectiveCameraMode == .cockpit)
            precondition(world.cars[engine.player!.id]?.isEnabled == false, "Own car must not obstruct the driver's eye")
            precondition(world.cars.values.filter(\.isEnabled).count == 3, "All rivals must remain visible in cockpit mode")
            let renderer = try RealityRenderer()
            renderer.cameraSettings.antialiasing = .multisample4X
            renderer.cameraSettings.isToneMappingEnabled = true
            renderer.entities.append(world.root)
            renderer.activeCamera = world.camera
            await StudioLighting.prepareEnvironment(on: world.root)
            world.prepareCockpitLighting()
            var captured = Set<String>()
            func capture(_ label: String) async throws {
                guard captured.insert(label).inserted else { return }
                let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm_srgb, width: width, height: height, mipmapped: false)
                descriptor.storageMode = .shared
                descriptor.usage = [.renderTarget, .shaderRead, .shaderWrite]
                let texture = gpu.makeTexture(descriptor: descriptor)!
                let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
                for _ in 0..<8 {
                    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
                        do {
                            try renderer.updateAndRender(deltaTime: 1.0 / 60, cameraOutput: output, onComplete: { _ in continuation.resume() })
                        } catch { continuation.resume(throwing: error) }
                    }
                }
                var bytes = [UInt8](repeating: 0, count: width * height * 4)
                bytes.withUnsafeMutableBytes { texture.getBytes($0.baseAddress!, bytesPerRow: width * 4, from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0) }
                let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
                                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: [.byteOrder32Little, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue)],
                                    provider: CGDataProvider(data: Data(bytes) as CFData)!, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
                let file = destination.appendingPathComponent("\(name)-\(label).png")
                let png = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil)!
                CGImageDestinationAddImage(png, image, nil)
                precondition(CGImageDestinationFinalize(png))
                let player = engine.player!
                captures.append(["file": file.lastPathComponent,
                                 "sha256": SHA256.hash(data: try Data(contentsOf: file)).map { String(format: "%02x", $0) }.joined(),
                                 "track": track.id, "position": [player.position.x, player.position.y],
                                 "heading": player.heading, "roundTime": engine.roundTime,
                                 "cameraPosition": [world.camera.position.x, world.camera.position.y, world.camera.position.z],
                                 "fieldOfView": world.camera.components[PerspectiveCameraComponent.self]?.fieldOfViewInDegrees ?? 0,
                                 "cameraMode": world.cameraMode.rawValue])
                print("CAPTURE \(file.path)")
            }
            try await capture("cockpit-start")
            for _ in 0..<18000 {
                guard let player = engine.player, !player.isFinished else { break }
                engine.update(dt: 1.0 / 60, input: engine.demoInput(for: player.id))
                world.sync(engine: engine, dt: 1.0 / 60)
                guard engine.phase == .racing, let racer = engine.player, !racer.isFalling else { continue }
                let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
                for (index, gate) in track.checkpoints.enumerated() where racer.passedCheckpoints == index {
                    let delta = gate.center - racer.position
                    if delta.length < 180 && delta.dot(forward) > 35 { try await capture("cockpit-gate-\(index + 1)") }
                }
                let covered = name == "bedroom" ? UnicornBedroomLayout.isInsideHouse(racer.position)
                    : name == "garage" ? GarageLayout.isUnderBench(racer.position) : racer.surface == .ruler
                if covered { try await capture("cockpit-passage") }
                if name == "bedroom", track.elevationZones.contains(where: { $0.startHeight != $0.endHeight && $0.contains(racer.position) }) {
                    try await capture("cockpit-ramp")
                }
                if racer.completedLaps >= 1 { break }
            }
            precondition(captured.contains("cockpit-passage"), "Replay did not inspect signature passage: \(name)")
            world.cameraMode = .overview
            world.sync(engine: engine, dt: 0)
            precondition(world.camera.components[PerspectiveCameraComponent.self] == nil)
            precondition(world.camera.components[OrthographicCameraComponent.self] != nil)
            precondition(world.cars[engine.player!.id]?.isEnabled == true, "Overview must restore the player's exterior model")
            try await capture("overview-return")
            print("\(name): \(captured.sorted())")
        }
        let manifest: [String: Any] = ["gpu": gpu.name, "pixelSize": [width, height], "antialiasing": "MSAA4X",
                                      "scope": "Native offscreen production geometry and camera, not display FPS or physical device evidence", "captures": captures]
        try JSONSerialization.data(withJSONObject: manifest, options: [.prettyPrinted, .sortedKeys]).write(to: destination.appendingPathComponent("capture-manifest.json"))
    }
}
