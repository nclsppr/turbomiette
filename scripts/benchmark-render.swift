import AppKit
import Darwin
import Foundation
import ImageIO
import Metal
import RealityKit
import TurboMietteCore
import UniformTypeIdentifiers

/// A deterministic, offscreen native-scene workload. Completion latency is
/// submission to RealityRenderer's completion callback; it is NOT display FPS,
/// an isolated GPU timestamp, or an iPhone/iPad performance measurement.
@main struct BenchmarkRender {
    private static let width = 1600, height = 1000, warmupFrames = 30, measuredFrames = 120
    private static let dt = 1.0 / 60.0

    @MainActor static func main() async throws {
        setbuf(stdout, nil)
        _ = NSApplication.shared
        let arguments = CommandLine.arguments
        guard arguments.count == 3 else {
            throw NSError(domain: "BenchmarkRender", code: 1, userInfo: [NSLocalizedDescriptionKey: "Usage: benchmark-render output-directory baseline|candidate"])
        }
        let outputDirectory = URL(fileURLWithPath: arguments[1], isDirectory: true)
        try FileManager.default.createDirectory(at: outputDirectory, withIntermediateDirectories: true)
        let variant = arguments[2]
        let gpu = MTLCreateSystemDefaultDevice()!
        let renderer = try RealityRenderer()
        renderer.cameraSettings.colorBackground = .color(NSColor(red: 0.045, green: 0.085, blue: 0.23, alpha: 1).cgColor)
        renderer.cameraSettings.antialiasing = .multisample4X
        renderer.cameraSettings.isToneMappingEnabled = true
        let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm_srgb, width: width, height: height, mipmapped: false)
        descriptor.storageMode = .shared; descriptor.usage = [.renderTarget, .shaderRead, .shaderWrite]
        let texture = gpu.makeTexture(descriptor: descriptor)!
        let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
        var cases: [[String: Any]] = []
        var csv = "variant,map,view,frame,scene_update_ms,submit_to_callback_ms,end_to_end_ms,active_liquid_wakes\n"
        let started = Date()
        let runMemoryBefore = memory()
        let tracks: [(String, BreakfastTrack)] = [("kitchen", .standard), ("bedroom", .unicornBedroom), ("garage", .garageWorkshop)]
        print("Offscreen callback-latency benchmark on \(gpu.name), \(width)×\(height), MSAA4, \(warmupFrames)+\(measuredFrames) frames per case")
        for (name, track) in tracks {
            renderer.entities.removeAll()
            let creationStart = DispatchTime.now().uptimeNanoseconds
            let world = WorldArt.makeTable(track: track)
            let roster = makeEngine(track).racers
            var cars: [String: Entity] = [:]
            for racer in roster {
                let car = WorldArt.makeCar(driver: racer.driver)
                car.name = "benchmark racer \(racer.id)"; world.addChild(car); cars[racer.id] = car
            }
            let camera = Entity(); camera.name = "Benchmark race camera"; world.addChild(camera)
            StudioLighting.addDirectLights(to: world)
            renderer.entities.append(world); renderer.activeCamera = camera
            await StudioLighting.prepareEnvironment(on: world)
            let creationMs = milliseconds(creationStart, DispatchTime.now().uptimeNanoseconds)
            let focusHazard = track.hazards.first { $0.kind == .jam || $0.kind == .oil }
            let detailPoint = focusHazard?.center ?? UnicornBedroomLayout.houseCenter
            let detailName = focusHazard == nil ? "dollhouse-passage" : "liquid-passage"
            let detailSetup = findPassageFrame(track: track, focus: detailPoint)
            let definitions: [(String, Float, TMVector, Int)] = [
                ("race-start", 4.2, track.route[0], 181),
                (detailName, 4.2, detailPoint, detailSetup.frame),
                ("duo-wide", 9, track.route[0], 181)
            ]
            for (view, scale, focus, setupFrames) in definitions {
                let engine = makeEngine(track)
                for _ in 0..<setupFrames { advance(engine) }
                let initialRacers = engine.racers
                let initialPoses = initialRacers.map { racer in
                    ["id": racer.id, "positionCore": [racer.position.x, racer.position.y], "heading": racer.heading,
                     "speed": racer.speed, "surface": racer.surface.rawValue] as [String: Any]
                }
                let ambience = KitchenAmbience(root: world)
                #if HAS_LIQUID_SURFACES
                let liquids = LiquidAmbience(root: world)
                #endif
                var projection = OrthographicCameraComponent()
                projection.scale = scale; projection.scaleDirection = .vertical; projection.near = 0.01; projection.far = 90
                camera.components.set(projection)
                let target = point(focus, elevation: track.elevation(at: focus))
                camera.look(at: target, from: target + [0, 9, 9 * 0.26795], relativeTo: nil)
                let beforeMemory = memory()
                var sceneUpdate: [Double] = [], completion: [Double] = [], endToEnd: [Double] = []
                var wakeFrames = 0, maximumWakes = 0
                let thermalBefore = thermalState()
                for frame in -warmupFrames..<measuredFrames {
                    let start = DispatchTime.now().uptimeNanoseconds
                    // Freeze the starting race snapshot during warmup so the
                    // measured liquid pass still contains the intended cars.
                    if frame >= 0 { advance(engine) }
                    syncCars(cars, racers: engine.racers, track: track)
                    ambience.update(dt: dt)
                    #if HAS_LIQUID_SURFACES
                    liquids.update(dt: dt, racers: engine.racers, paused: false, reduceMotion: false)
                    #endif
                    if let marker = world.findEntity(named: "Bedroom under-roof indicator"), let player = engine.player {
                        BedroomArt.updateIndicator(marker, at: player.position, active: true)
                    }
                    if let marker = world.findEntity(named: "Garage under-bench indicator"), let player = engine.player {
                        GarageArt.updateIndicator(marker, at: player.position, active: true)
                    }
                    let submitted = DispatchTime.now().uptimeNanoseconds
                    let completed: UInt64 = try await withCheckedThrowingContinuation { continuation in
                        do {
                            try renderer.updateAndRender(deltaTime: dt, cameraOutput: output, onComplete: { _ in
                                continuation.resume(returning: DispatchTime.now().uptimeNanoseconds)
                            })
                        } catch { continuation.resume(throwing: error) }
                    }
                    let resumed = DispatchTime.now().uptimeNanoseconds
                    if frame >= 0 {
                        let sceneMs = milliseconds(start, submitted)
                        let renderMs = milliseconds(submitted, completed)
                        let totalMs = milliseconds(start, resumed)
                        let wakes = countEnabledWakes(world)
                        wakeFrames += wakes > 0 ? 1 : 0; maximumWakes = max(maximumWakes, wakes)
                        sceneUpdate.append(sceneMs); completion.append(renderMs); endToEnd.append(totalMs)
                        csv += "\(variant),\(name),\(view),\(frame),\(sceneMs),\(renderMs),\(totalMs),\(wakes)\n"
                    }
                }
                let afterMemory = memory()
                let screenshot = "\(name)-\(view)-final.png"
                try save(texture: texture, to: outputDirectory.appendingPathComponent(screenshot))
                let counts = entityCounts(world)
                let summary: [String: Any] = [
                    "map": name, "view": view, "projectionScale": scale,
                    "cameraTargetWorld": [target.x, target.y, target.z], "cameraOffsetWorld": [0, 9, 9 * 0.26795],
                    "raceSetupFrames": setupFrames, "seed": 42, "carCount": cars.count, "initialRacers": initialPoses,
                    "warmupFrames": warmupFrames, "measuredFrames": measuredFrames, "mapCreationAndEnvironmentMs": creationMs,
                    "sceneUpdateMs": statistics(sceneUpdate), "submitToCompletionCallbackMs": statistics(completion),
                    "endToEndMs": statistics(endToEnd), "activeWakeFrames": wakeFrames, "maximumActiveWakes": maximumWakes,
                    "memoryBefore": beforeMemory, "memoryAfter": afterMemory,
                    "metalDeviceAllocatedBytesAfter": gpu.currentAllocatedSize,
                    "thermalStateBefore": thermalBefore, "thermalStateAfter": thermalState(),
                    "modelEntityCount": counts.models, "materialSlots": counts.materials,
                    "screenshot": screenshot
                ]
                cases.append(summary)
                print("\(name)/\(view): callback p50=\(formatted(percentile(completion, 0.5))) ms p95=\(formatted(percentile(completion, 0.95))) ms p99=\(formatted(percentile(completion, 0.99))) ms; models=\(counts.models), wakes=\(wakeFrames)/\(measuredFrames)")
            }
        }
        let report: [String: Any] = [
            "variant": variant, "startedAt": ISO8601DateFormatter().string(from: started),
            "finishedAt": ISO8601DateFormatter().string(from: Date()),
            "measurement": "Monotonic wall-clock submission to RealityRenderer completion callback; separate scene-update and end-to-end timings. Not display FPS, not an isolated GPU timestamp, not a physical iPhone/iPad measurement.",
            "workload": "Fixed camera per case, live deterministic 120 Hz Core simulation advanced at 60 Hz, four native production vehicles, kitchen ambience and candidate liquid wakes. The 30-frame render warmup freezes starting physics; 120 measured frames advance physics. SwiftUI, input delivery, audio, particle collisions and display compositor are outside this harness.",
            "resolution": [width, height], "antialiasing": "multisample4X", "toneMapping": true,
            "cpu": sysctlString("machdep.cpu.brand_string"), "hardwareModel": sysctlString("hw.model"),
            "logicalProcessorCount": ProcessInfo.processInfo.processorCount,
            "physicalMemoryBytes": ProcessInfo.processInfo.physicalMemory,
            "gpu": gpu.name, "gpuRegistryID": gpu.registryID,
            "operatingSystem": ProcessInfo.processInfo.operatingSystemVersionString,
            "lowPowerMode": ProcessInfo.processInfo.isLowPowerModeEnabled,
            "memoryBeforeRun": runMemoryBefore, "memoryAfterRun": memory(),
            "cases": cases
        ]
        let data = try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys])
        try data.write(to: outputDirectory.appendingPathComponent("report.json"))
        try csv.write(to: outputDirectory.appendingPathComponent("frames.csv"), atomically: true, encoding: .utf8)
    }

    private static func makeEngine(_ track: BreakfastTrack) -> RaceEngine {
        let lola = Driver.roster.first { $0.id == "lola" }!
        let malia = Driver.roster.first { $0.id == "malia" }!
        return RaceEngine(player: lola, secondPlayer: malia, difficulty: .picnic, seed: 42, track: track)
    }
    private static func advance(_ engine: RaceEngine) {
        let first = engine.racers.first { $0.playerIndex == 0 }!
        let second = engine.racers.first { $0.playerIndex == 1 }!
        engine.update(dt: dt, input: engine.demoInput(for: first.id), secondInput: engine.demoInput(for: second.id))
    }
    private static func findPassageFrame(track: BreakfastTrack, focus: TMVector) -> (frame: Int, distance: Double) {
        let engine = makeEngine(track)
        var best = (frame: 181, distance: Double.greatestFiniteMagnitude)
        // Only setup: no rendering or measured timing. Replay the nearest
        // first-lap approach identically for the frozen and candidate sources.
        for frame in 1...4200 {
            advance(engine)
            let distance = engine.racers.filter { !$0.isFalling }.map { $0.position.distance(to: focus) }.min() ?? .infinity
            if frame > 180 && distance < best.distance { best = (frame, distance) }
            if distance < 12 && frame > 180 { break }
            if (engine.player?.completedLaps ?? 0) > 0 { break }
        }
        return best
    }
    @MainActor private static func syncCars(_ cars: [String: Entity], racers: [RacerState], track: BreakfastTrack) {
        for racer in racers {
            guard let car = cars[racer.id] else { continue }
            let ground = track.elevation(at: racer.position)
            let offset = racer.surface == .ruler ? HouseholdScale.core(meters: KitchenLayout.rulerContactHeight)
                : racer.surface == .toast ? HouseholdScale.core(meters: KitchenLayout.toastContactHeight) : 0
            car.position = point(racer.position, elevation: ground + offset) + [0, Float(racer.jumpHeight) * 0.65, 0]
            let ahead = TMVector(x: cos(racer.heading), y: sin(racer.heading)) * 12
            let slope = track.elevation(at: racer.position + ahead) - track.elevation(at: racer.position - ahead)
            let pitch = abs(slope) < 60 && !racer.isFalling ? Float(atan2(slope, 24)) : 0
            car.orientation = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0]) * simd_quatf(angle: pitch, axis: [0, 0, 1])
                * simd_quatf(angle: Float(racer.drift) * 0.055, axis: [1, 0, 0])
            car.isEnabled = !racer.isEliminated || racer.isFalling
        }
    }
    private static func point(_ p: TMVector, elevation: Double) -> SIMD3<Float> {
        [Float(p.x) * 0.01, Float(elevation) * 0.01, -Float(p.y) * 0.01]
    }
    @MainActor private static func countEnabledWakes(_ entity: Entity) -> Int {
        (entity.isEnabledInHierarchy && entity.name.hasPrefix("liquid-wake-") ? 1 : 0) + entity.children.reduce(0) { $0 + countEnabledWakes($1) }
    }
    @MainActor private static func entityCounts(_ entity: Entity) -> (models: Int, materials: Int) {
        var models = entity.components.has(ModelComponent.self) ? 1 : 0
        var materials = entity.components[ModelComponent.self]?.materials.count ?? 0
        for child in entity.children { let value = entityCounts(child); models += value.models; materials += value.materials }
        return (models, materials)
    }
    private static func milliseconds(_ start: UInt64, _ finish: UInt64) -> Double { Double(finish - start) / 1_000_000 }
    private static func formatted(_ number: Double) -> String { String(format: "%.3f", number) }
    private static func percentile(_ values: [Double], _ fraction: Double) -> Double {
        let sorted = values.sorted(); return sorted[max(0, min(sorted.count - 1, Int(ceil(Double(sorted.count) * fraction)) - 1))]
    }
    private static func statistics(_ values: [Double]) -> [String: Double] {
        ["min": values.min()!, "p50": percentile(values, 0.50), "p95": percentile(values, 0.95), "p99": percentile(values, 0.99), "max": values.max()!, "mean": values.reduce(0, +) / Double(values.count)]
    }
    private static func thermalState() -> String {
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: return "nominal"
        case .fair: return "fair"
        case .serious: return "serious"
        case .critical: return "critical"
        @unknown default: return "unknown"
        }
    }
    private static func memory() -> [String: Any] {
        var basic = mach_task_basic_info_data_t()
        var basicCount = mach_msg_type_number_t(MemoryLayout<mach_task_basic_info_data_t>.size / MemoryLayout<natural_t>.size)
        let basicResult = withUnsafeMutablePointer(to: &basic) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(basicCount)) {
                task_info(mach_task_self_, task_flavor_t(MACH_TASK_BASIC_INFO), $0, &basicCount)
            }
        }
        var vm = task_vm_info_data_t()
        var vmCount = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let vmResult = withUnsafeMutablePointer(to: &vm) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(vmCount)) {
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &vmCount)
            }
        }
        var result: [String: Any] = [:]
        if basicResult == KERN_SUCCESS { result["residentBytes"] = basic.resident_size }
        if vmResult == KERN_SUCCESS { result["physicalFootprintBytes"] = vm.phys_footprint }
        return result
    }
    private static func sysctlString(_ key: String) -> String {
        var size = 0
        guard sysctlbyname(key, nil, &size, nil, 0) == 0, size > 0 else { return "unavailable" }
        var bytes = [CChar](repeating: 0, count: size)
        guard sysctlbyname(key, &bytes, &size, nil, 0) == 0 else { return "unavailable" }
        return String(cString: bytes)
    }
    private static func save(texture: MTLTexture, to url: URL) throws {
        var pixels = [UInt8](repeating: 0, count: width * height * 4)
        pixels.withUnsafeMutableBytes { texture.getBytes($0.baseAddress!, bytesPerRow: width * 4, from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0) }
        let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: [.byteOrder32Little, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue)],
                            provider: CGDataProvider(data: Data(pixels) as CFData)!, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
        guard let writer = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
            throw NSError(domain: "BenchmarkRender", code: 2)
        }
        CGImageDestinationAddImage(writer, image, nil)
        guard CGImageDestinationFinalize(writer) else { throw NSError(domain: "BenchmarkRender", code: 3) }
    }
}
