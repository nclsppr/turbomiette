// Native offscreen QA of the actual game models, not a mockup or substitute.
// From repository root, after scripts/build.sh macos:
// DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcrun swiftc \
//   -parse-as-library -target arm64-apple-macosx15.0 \
//   -I .build/xcode-macos/Build/Products/Debug \
//   Sources/TurboMiette/WorldArt.swift Sources/TurboMiette/KitchenScene.swift Sources/TurboMiette/BedroomArt.swift \
//   Sources/TurboMiette/StudioLighting.swift Sources/TurboMiette/MaliaCarArt.swift scripts/render-preview.swift \
//   .build/xcode-macos/Build/Products/Debug/TurboMietteCore.o \
//   -o /tmp/turbomiette-render-preview
// /tmp/turbomiette-render-preview [output-directory]

import AppKit
import CoreGraphics
import Foundation
import ImageIO
import Metal
import RealityKit
import TurboMietteCore
import UniformTypeIdentifiers

@main
struct RenderPreview {
    @MainActor
    static func main() async throws {
        setbuf(stdout, nil)
        let outputDirectory = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "docs/qa/renders", isDirectory: true)
        try FileManager.default.createDirectory(at: outputDirectory, withIntermediateDirectories: true)
        guard let device = MTLCreateSystemDefaultDevice() else { throw Failure("No Metal GPU available") }
        print("GPU: \(device.name)")
        let renderer = try RealityRenderer()
        renderer.cameraSettings.colorBackground = .color(NSColor(red: 0.18, green: 0.24, blue: 0.27, alpha: 1).cgColor)
        renderer.cameraSettings.isToneMappingEnabled = true
        renderer.cameraSettings.antialiasing = .multisample4X
        let engine = RaceEngine(player: Driver.roster[0])
        let world = WorldArt.makeTable(track: engine.track)
        print("Models built: \(modelCount(world)); bounds: \(world.visualBounds(relativeTo: nil))")
        addGameLighting(to: world)
        for racer in engine.racers {
            let car = WorldArt.makeCar(driver: racer.driver)
            car.position = [Float(racer.position.x) * 0.01, 0, -Float(racer.position.y) * 0.01]
            car.orientation = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0])
            world.addChild(car)
        }
        let camera = Entity()
        camera.name = "QA orthographic camera"
        world.addChild(camera)
        renderer.entities.append(world)
        renderer.activeCamera = camera
        let views: [(String, Int, Int, Float, SIMD3<Float>, SIMD3<Float>)] = [
            ("01-table-overview", 1440, 1000, 22, [12, 0, -8], [0, 26, 12]),
            ("02-race-start", 1600, 900, 8.4, [Float(engine.cameraCenter.x) * 0.01, 0, -Float(engine.cameraCenter.y) * 0.01], [0, 9, 9 * 0.26795]),
            ("03-kitchen-detail", 1400, 1000, 10, [16.8, 0, -8.8], [7, 19, 13]),
            ("04-bridge-detail", 1400, 900, 6.3, [14.15, 0, -2.84], [3, 9, 5]),
            ("05-race-corrected-half-extent", 1600, 900, 4.2, [Float(engine.cameraCenter.x) * 0.01, 0, -Float(engine.cameraCenter.y) * 0.01], [0, 9, 9 * 0.26795]),
            ("06-kitchen-corrected-half-extent", 1400, 1000, 5, [16.8, 0, -8.8], [7, 19, 13]),
            ("07-studio-ibl-kitchen", 1400, 1000, 5, [16.8, 0, -8.8], [7, 19, 13]),
            ("08-studio-shadows-kitchen", 1400, 1000, 5, [16.8, 0, -8.8], [7, 19, 13]),
            ("09-studio-shadows-race", 1600, 900, 4.2, [Float(engine.cameraCenter.x) * 0.01, 0, -Float(engine.cameraCenter.y) * 0.01], [0, 9, 9 * 0.26795]),
            ("10-studio-car-hero", 1400, 1000, 0.68, [0, 0.14, 0], [1.7, 1.4, 1.5]),
            ("11-studio-automatic-dynamic-only", 1400, 1000, 5, [16.8, 0, -8.8], [7, 19, 13]),
            ("12-shared-production-lighting", 1400, 1000, 5, [16.8, 0, -8.8], [7, 19, 13])
        ]
        for (name, width, height, scale, target, offset) in views {
            if name.hasPrefix("07") {
                renderer.lighting.resource = try await EnvironmentResource(equirectangular: studioEnvironment())
                renderer.lighting.intensityExponent = 0.65
            }
            if name.hasPrefix("08") {
                enableShadows(world)
                if let sun = world.findEntity(named: "QA key light") as? DirectionalLight {
                    sun.shadow = DirectionalLightComponent.Shadow(shadowProjection: .fixed(zNear: 0.1, zFar: 70, orthographicScale: 20), depthBias: 1)
                }
            }
            if name.hasPrefix("10") {
                renderer.entities.removeAll()
                let stage = Entity()
                let floor = ModelEntity(mesh: .generateBox(size: [6, 0.1, 6]), materials: [SimpleMaterial(color: color(0xF2DDAD), roughness: 0.8, isMetallic: false)])
                floor.position.y = -0.055
                stage.addChild(floor)
                let toy = WorldArt.makeCar(driver: Driver.roster[0])
                toy.scale = [1.8, 1.8, 1.8]
                stage.addChild(toy)
                addGameLighting(to: stage)
                if let sun = stage.findEntity(named: "QA key light") as? DirectionalLight {
                    sun.look(at: [0, 0, 0], from: [-3, 6, 4], relativeTo: nil)
                    sun.shadow = DirectionalLightComponent.Shadow(shadowProjection: .fixed(zNear: 0.1, zFar: 15, orthographicScale: 3), depthBias: 1)
                }
                if let fill = stage.findEntity(named: "QA fill light") as? DirectionalLight {
                    fill.look(at: [0, 0, 0], from: [4, 4, -3], relativeTo: nil)
                }
                enableShadows(stage)
                camera.removeFromParent()
                stage.addChild(camera)
                renderer.entities.append(stage)
                renderer.activeCamera = camera
            }
            if name.hasPrefix("11") {
                renderer.entities.removeAll()
                camera.removeFromParent()
                world.addChild(camera)
                renderer.entities.append(world)
                renderer.activeCamera = camera
                removeGroundingShadows(world)
                if let sun = world.findEntity(named: "QA key light") as? DirectionalLight {
                    sun.shadow = DirectionalLightComponent.Shadow(shadowProjection: .automatic(maximumDistance: 50), depthBias: 1)
                }
            }
            if name.hasPrefix("12") {
                renderer.entities.removeAll()
                renderer.lighting.resource = nil
                let production = WorldArt.makeTable(track: engine.track)
                StudioLighting.addDirectLights(to: production)
                for racer in engine.racers {
                    let car = WorldArt.makeCar(driver: racer.driver)
                    car.position = [Float(racer.position.x) * 0.01, 0, -Float(racer.position.y) * 0.01]
                    car.orientation = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0])
                    production.addChild(car)
                }
                camera.removeFromParent()
                production.addChild(camera)
                renderer.entities.append(production)
                renderer.activeCamera = camera
                await StudioLighting.prepareEnvironment(on: production)
            }
            var projection = OrthographicCameraComponent()
            projection.scale = scale
            projection.scaleDirection = .vertical
            projection.near = 0.01
            projection.far = 100
            camera.components.set(projection)
            camera.look(at: target, from: target + offset, relativeTo: nil)
            let textureDescriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm_srgb, width: width, height: height, mipmapped: false)
            textureDescriptor.usage = [.renderTarget, .shaderRead, .shaderWrite]
            textureDescriptor.storageMode = .shared
            guard let texture = device.makeTexture(descriptor: textureDescriptor) else { throw Failure("Cannot allocate render output") }
            let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
            print("Rendering \(name); camera=\(camera.position), scale=\(scale)")
            // Several genuine frames let RealityKit upload meshes and settle its
            // render resources, while completion awaits each GPU submission.
            for _ in 0..<8 {
                try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
                    do {
                        try renderer.updateAndRender(deltaTime: 1.0 / 60, cameraOutput: output, onComplete: { _ in continuation.resume() })
                    } catch { continuation.resume(throwing: error) }
                }
            }
            let url = outputDirectory.appendingPathComponent(name + ".png")
            try writePNG(texture: texture, to: url)
            print("Wrote \(url.path)")
        }
    }

    @MainActor
    private static func modelCount(_ entity: Entity) -> Int {
        (entity.components.has(ModelComponent.self) ? 1 : 0) + entity.children.reduce(0) { $0 + modelCount($1) }
    }

    @MainActor
    private static func addGameLighting(to parent: Entity) {
        // Kept numerically identical to RaceWorld.addLighting for diagnosis.
        let sun = DirectionalLight()
        sun.name = "QA key light"
        sun.light.color = color(0xFFF0D8)
        sun.light.intensity = 2200
        sun.shadow = DirectionalLightComponent.Shadow(shadowProjection: .automatic(maximumDistance: 50), depthBias: 0.2)
        sun.look(at: [12, 0, -8], from: [-5, 20, 4], relativeTo: nil)
        parent.addChild(sun)
        let fill = DirectionalLight()
        fill.name = "QA fill light"
        fill.light.color = color(0xD9ECFF)
        fill.light.intensity = 650
        fill.look(at: [12, 0, -8], from: [24, 12, -20], relativeTo: nil)
        parent.addChild(fill)
    }

    @MainActor
    private static func enableShadows(_ entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(DynamicLightShadowComponent(castsShadow: true))
            entity.components.set(GroundingShadowComponent(castsShadow: true, receivesShadow: true))
        }
        for child in entity.children { enableShadows(child) }
    }

    @MainActor
    private static func removeGroundingShadows(_ entity: Entity) {
        entity.components.remove(GroundingShadowComponent.self)
        for child in entity.children { removeGroundingShadows(child) }
    }

    private static func studioEnvironment() -> CGImage {
        // A tiny, original panoramic studio light: warm ceiling, quiet blue
        // bounce, and a broad soft window. This is lighting, never painted art.
        let width = 256, height = 128
        var pixels = [UInt8](repeating: 255, count: width * height * 4)
        for y in 0..<height {
            let v = Double(y) / Double(height - 1)
            for x in 0..<width {
                let u = Double(x) / Double(width)
                let ceiling = max(0, 1 - v * 1.3)
                let window = exp(-pow((u - 0.22) / 0.09, 4) - pow((v - 0.31) / 0.12, 4))
                let bounce = exp(-pow((u - 0.71) / 0.22, 2) - pow((v - 0.46) / 0.25, 2))
                let r = min(1, 0.30 + ceiling * 0.27 + window * 0.62 + bounce * 0.05)
                let g = min(1, 0.31 + ceiling * 0.24 + window * 0.58 + bounce * 0.08)
                let b = min(1, 0.32 + ceiling * 0.20 + window * 0.49 + bounce * 0.13)
                let offset = (y * width + x) * 4
                pixels[offset] = UInt8(r * 255)
                pixels[offset + 1] = UInt8(g * 255)
                pixels[offset + 2] = UInt8(b * 255)
            }
        }
        return CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
                       space: CGColorSpace(name: CGColorSpace.sRGB)!,
                       bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                       provider: CGDataProvider(data: Data(pixels) as CFData)!, decode: nil, shouldInterpolate: true, intent: .defaultIntent)!
    }

    private static func color(_ value: UInt32) -> NSColor {
        NSColor(red: CGFloat((value >> 16) & 255) / 255, green: CGFloat((value >> 8) & 255) / 255, blue: CGFloat(value & 255) / 255, alpha: 1)
    }

    private static func writePNG(texture: any MTLTexture, to url: URL) throws {
        let width = texture.width, height = texture.height
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        bytes.withUnsafeMutableBytes { pointer in
            texture.getBytes(pointer.baseAddress!, bytesPerRow: width * 4, from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0)
        }
        guard let provider = CGDataProvider(data: Data(bytes) as CFData),
              let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
                                  space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                  bitmapInfo: [.byteOrder32Little, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue)],
                                  provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent),
              let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
            throw Failure("Cannot construct PNG output")
        }
        CGImageDestinationAddImage(destination, image, nil)
        guard CGImageDestinationFinalize(destination) else { throw Failure("PNG encoding failed") }
    }

    struct Failure: Error, CustomStringConvertible {
        var description: String
        init(_ message: String) { description = message }
    }
}
