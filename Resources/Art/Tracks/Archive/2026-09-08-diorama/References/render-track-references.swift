import AppKit
import Foundation
import Metal
import RealityKit
import ImageIO
import UniformTypeIdentifiers
import TurboMietteCore

@main struct RenderTrackReferences {
    @MainActor static func main() async throws {
        setbuf(stdout, nil)
        let destination = URL(fileURLWithPath: "/tmp/turbomiette-track-references/renders", isDirectory: true)
        try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
        let gpu = MTLCreateSystemDefaultDevice()!
        print("GPU: \(gpu.name)")
        let renderer = try RealityRenderer()
        renderer.cameraSettings.colorBackground = .color(NSColor(red: 0.06, green: 0.12, blue: 0.35, alpha: 1).cgColor)
        renderer.cameraSettings.antialiasing = .multisample4X
        renderer.cameraSettings.isToneMappingEnabled = true
        let width = 1600, height = 1000
        let tracks: [(String, BreakfastTrack)] = [("kitchen-native-reference", .standard), ("bedroom-native-reference", .unicornBedroom)]
        for (name, track) in tracks {
            renderer.entities.removeAll()
            let world = WorldArt.makeTable(track: track)
            let selected = ["lola", "malia", "rita", "baron"].compactMap { id in Driver.roster.first { $0.id == id } }
            assert(selected.count == 4)
            for (index, driver) in selected.enumerated() {
                let car = WorldArt.makeCar(driver: driver)
                let routeIndex = track.id == "unicorn-bedroom" ? [0, 4, 6, 11][index] : [0, 3, 7, 10][index]
                let point = track.route[routeIndex], next = track.route[(routeIndex + 1) % track.route.count]
                car.position = [Float(point.x) * 0.01, Float(track.elevation(at: point)) * 0.01, -Float(point.y) * 0.01]
                car.orientation = simd_quatf(angle: Float(atan2(next.y - point.y, next.x - point.x)), axis: [0, 1, 0])
                world.addChild(car)
            }
            let camera = Entity(); world.addChild(camera)
            let framing = track.id == "unicorn-bedroom" ? BedroomArt.framing(aspect: 1.6) : KitchenFraming.showcase(overview: true, aspect: 1.6)
            let scale = framing.scale, target = framing.target, offset = framing.offset
            StudioLighting.addDirectLights(to: world)
            renderer.entities.append(world); renderer.activeCamera = camera
            await StudioLighting.prepareEnvironment(on: world)
            var projection = OrthographicCameraComponent()
            projection.scale = scale; projection.scaleDirection = .vertical
            projection.near = 0.01; projection.far = 100
            camera.components.set(projection)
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
            let path = destination.appendingPathComponent(name + ".png")
            let png = CGImageDestinationCreateWithURL(path as CFURL, UTType.png.identifier as CFString, 1, nil)!
            CGImageDestinationAddImage(png, image, nil); assert(CGImageDestinationFinalize(png))
            print("\(name): \(track.id), \(width)x\(height), scale=\(scale), target=\(target), offset=\(offset), \(path.path)")
        }
    }
}
