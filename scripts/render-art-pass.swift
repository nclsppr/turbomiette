import AppKit
import CryptoKit
import Foundation
import ImageIO
import Metal
import RealityKit
import TurboMietteCore
import UniformTypeIdentifiers
import simd

/// Production RaceWorld, real demo physics/events and real room lighting.
/// The single explicit showcase view uses the production map-framing helpers.
/// This harness never composites or retouches pixels after native rendering.
@main @MainActor
struct RenderArtPass {
    static let width = 1600, height = 1000
    static let dt = 1.0 / 60.0
    static let warmup = 8, measured = 32
    static let drivingProof = CommandLine.arguments.dropFirst(2).first == "driving-proof"
    static let quiltProof = CommandLine.arguments.dropFirst(2).first == "quilt-proof"
    static let duelProof = CommandLine.arguments.dropFirst(2).first == "duel-recovery-proof"
    static var capturesOnly: Bool { drivingProof || quiltProof || duelProof || CommandLine.arguments.dropFirst(2).first == "captures-only" }
    static let proofViews: Set<String> = [
        "kitchen-overhead-start", "kitchen-cockpit-passage",
        "bedroom-overhead-start", "bedroom-cockpit-ramp",
        "garage-overhead-passage", "garage-cockpit-passage"
    ]
    static var concurrentWork: Bool { ProcessInfo.processInfo.environment["ART_PASS_CONCURRENT_WORK"] == "1" }
    static var variant: String {
        #if ART_PASS_BASELINE
        "baseline"
        #elseif ART_PASS_REFERENCE
        "reference"
        #else
        "candidate"
        #endif
    }

    enum Failure: Error, CustomStringConvertible {
        case contract(String)
        var description: String { switch self { case .contract(let message): message } }
    }

    @MainActor final class Pass {
        let gpu: MTLDevice
        let renderer: RealityRenderer
        let texture: MTLTexture
        let output: RealityRenderer.CameraOutput
        let destination: URL
        var captures: [[String: Any]] = []
        var replays: [[String: Any]] = []
        var videoFrames: [[String: Any]] = []
        var csv = "variant,case,frame,sceneSyncMs,submitToCompletionCallbackMs,endToEndMs\n"
        let startedAt = Date()

        init(destination: URL) throws {
            guard let gpu = MTLCreateSystemDefaultDevice() else { throw Failure.contract("Metal GPU required") }
            self.gpu = gpu; self.destination = destination
            renderer = try RealityRenderer()
            renderer.cameraSettings.antialiasing = .multisample4X
            renderer.cameraSettings.isToneMappingEnabled = true
            renderer.cameraSettings.colorBackground = .color(NSColor(red: 0.045, green: 0.085, blue: 0.23, alpha: 1).cgColor)
            let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm_srgb,
                width: width, height: height, mipmapped: false)
            descriptor.storageMode = .shared
            descriptor.usage = [.renderTarget, .shaderRead, .shaderWrite]
            guard let texture = gpu.makeTexture(descriptor: descriptor) else { throw Failure.contract("Render texture unavailable") }
            self.texture = texture
            output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
        }

        func install(root: Entity, camera: Entity) {
            renderer.entities.removeAll()
            renderer.entities.append(root)
            renderer.activeCamera = camera
        }

        /// Callback time is monotonic wall time, not an isolated GPU timestamp.
        func draw(delta: Double = 1.0 / 60.0) async throws -> UInt64 {
            try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<UInt64, Error>) in
                do {
                    try renderer.updateAndRender(deltaTime: delta, cameraOutput: output, onComplete: { _ in
                        continuation.resume(returning: DispatchTime.now().uptimeNanoseconds)
                    })
                } catch { continuation.resume(throwing: error) }
            }
        }

        func save(_ relative: String) throws -> String {
            let file = destination.appendingPathComponent(relative)
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            var bytes = [UInt8](repeating: 0, count: width * height * 4)
            bytes.withUnsafeMutableBytes {
                texture.getBytes($0.baseAddress!, bytesPerRow: width * 4,
                    from: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0)
            }
            guard let provider = CGDataProvider(data: Data(bytes) as CFData),
                  let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32,
                    bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                    bitmapInfo: [.byteOrder32Little, CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue)],
                    provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent),
                  let png = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil)
            else { throw Failure.contract("PNG writer unavailable: \(relative)") }
            CGImageDestinationAddImage(png, image, nil)
            guard CGImageDestinationFinalize(png) else { throw Failure.contract("PNG write failed: \(relative)") }
            return SHA256.hash(data: try Data(contentsOf: file)).map { String(format: "%02x", $0) }.joined()
        }

        func capture(_ label: String, camera: Entity, metadata: [String: Any],
                     sceneSync: () -> Void = {}) async throws {
            if quiltProof && label == "bedroom-overhead-map-wide" { return }
            if drivingProof && !proofViews.contains(label) && !label.hasSuffix("-front-three-quarter") { return }
            var scene: [Double] = [], callback: [Double] = [], endToEnd: [Double] = []
            for frame in 0..<(capturesOnly ? warmup : warmup + measured) {
                let start = DispatchTime.now().uptimeNanoseconds
                sceneSync()
                let submitted = DispatchTime.now().uptimeNanoseconds
                let completed = try await draw()
                let resumed = DispatchTime.now().uptimeNanoseconds
                if frame >= warmup {
                    let sceneMS = milliseconds(start, submitted), callbackMS = milliseconds(submitted, completed)
                    let totalMS = milliseconds(start, resumed)
                    scene.append(sceneMS); callback.append(callbackMS); endToEnd.append(totalMS)
                    csv += "\(variant),\(label),\(frame - warmup),\(sceneMS),\(callbackMS),\(totalMS)\n"
                }
            }
            let file = label + ".png"
            let digest = try save(file)
            var record = metadata
            record["file"] = file; record["sha256"] = digest
            record["cameraPositionWorld"] = floats(camera.position)
            record["cameraOrientationQuaternion"] = [camera.orientation.imag.x, camera.orientation.imag.y, camera.orientation.imag.z, camera.orientation.real]
            record["fieldOfViewDegrees"] = camera.components[PerspectiveCameraComponent.self]?.fieldOfViewInDegrees ?? 0
            record["orthographicVerticalHalfScale"] = camera.components[OrthographicCameraComponent.self]?.scale ?? 0
            record["concurrentWork"] = concurrentWork
            if capturesOnly {
                record["benchmark"] = ["measurementSuppressed": true, "renderedWarmupFrames": warmup]
            } else {
                record["benchmark"] = ["warmupFrames": warmup, "measuredFrames": measured,
                    "renderDtSeconds": dt, "sceneSyncMs": statistics(scene),
                    "submitToCompletionCallbackMs": statistics(callback), "endToEndMs": statistics(endToEnd)]
            }
            captures.append(record)
            if capturesOnly { print("CAPTURE \(file) preview only; benchmark suppressed") }
            else { print("CAPTURE \(file) callback p50=\(String(format: "%.3f", percentile(callback, 0.50))) ms p95=\(String(format: "%.3f", percentile(callback, 0.95))) ms") }
        }

        func finish() throws {
            var manifest: [String: Any] = ["variant": variant, "gpu": gpu.name,
                "operatingSystem": ProcessInfo.processInfo.operatingSystemVersionString,
                "pixelSize": [width, height], "antialiasing": "MSAA4X", "toneMapping": true,
                "physicsHz": 120, "replayUpdateHz": 60, "seed": duelProof ? 3 : 42,
                "startedAt": ISO8601DateFormatter().string(from: startedAt),
                "finishedAt": ISO8601DateFormatter().string(from: Date()),
                "mode": duelProof ? "duel-recovery-proof" : quiltProof ? "quilt-proof" : drivingProof ? "driving-proof" : (capturesOnly ? "captures-only" : "benchmark"),
                "concurrentWork": concurrentWork, "measurementSuppressed": capturesOnly,
                "lowPowerMode": ProcessInfo.processInfo.isLowPowerModeEnabled,
                "thermalStateAtCompletion": String(describing: ProcessInfo.processInfo.thermalState),
                "metalDeviceAllocatedBytesAtCompletion": gpu.currentAllocatedSize,
                "measurement": capturesOnly ? "Preview captures only; benchmark measurements deliberately suppressed." : "Monotonic wall-clock submission to RealityRenderer completion callback. Separate scene-sync and end-to-end timings. This is not display FPS, an isolated GPU timestamp, or a physical-device measurement.",
                "snapshotPolicy": capturesOnly ? "8 unmeasured warmup render submissions per still, physics frozen." : "40 render submissions per still: 8 warmup, 32 measured. Core physics is frozen; normal cases sync the production scene at dt=0. Native panorama and car showcase cases keep their explicit framing fixed.",
                "scope": "Native production geometry, cameras, lighting and finish effects. SwiftUI, audio, display compositor, user input latency and physical-device performance are outside this harness.",
                "videoWarmup": ["warmupCount": variant == "baseline" ? 0 : 8,
                    "renderDtSeconds": 0, "effectsOnlyAdvanceSeconds": 0, "physicsAdvanceSeconds": 0,
                    "policy": "Before clip t0, settle the offscreen renderer with eight submissions at the exact frozen production pose. Diagnostic-t0 preserves the first-submission artifact and all eight identical states; the renderer's internal cause is not established."],
                "captures": captures, "replays": replays, "videoFrames": videoFrames]
            if drivingProof {
                manifest["videoWarmup"] = ["warmupCount": warmup, "replayStartFrame": 264, "replayStride": 3,
                    "policy": "Continuous production cockpit, deterministic steering. Eight submissions at the first pose, then one frame per three 60 Hz simulation updates."]
            }
            #if MATERIAL_CAPTURE
            manifest["surfacePacks"] = ["loaded": SurfaceMaterials.loadedKinds.map(\.rawValue).sorted(),
                "requested": SurfaceMaterials.requestedKinds.map(\.rawValue).sorted(),
                "source": "Original 1K CC0 PNG maps, metric UVs, OpenGL normals, scanned roughness at scale one"]
            #endif
            try JSONSerialization.data(withJSONObject: manifest, options: [.prettyPrinted, .sortedKeys])
                .write(to: destination.appendingPathComponent("capture-manifest.json"))
            try csv.write(to: destination.appendingPathComponent("frames.csv"), atomically: true, encoding: .utf8)
        }
    }

    static func main() async throws {
        setbuf(stdout, nil)
        let destination = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? ".build/art-pass-captures/\(variant)", isDirectory: true)
        try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
        #if MATERIAL_CAPTURE
        try SurfaceMaterials.validateAssets()
        #endif
        let pass = try Pass(destination: destination)
        print("Native art pass: \(variant), GPU \(pass.gpu.name)")
        #if DUEL_RECOVERY_CAPTURE
        if duelProof {
            try await captureDuelRecovery(pass)
            try pass.finish()
            return
        }
        #endif
        if quiltProof {
            try await captureTrack(name: "bedroom", track: .unicornBedroom, pass: pass)
            try pass.finish()
            return
        }
        for (name, track) in [("kitchen", BreakfastTrack.standard), ("bedroom", .unicornBedroom), ("garage", .garageWorkshop)] {
            try await captureTrack(name: name, track: track, pass: pass)
        }
        for driver in Driver.roster { try await captureCar(driver: driver, pass: pass) }
        #if MATERIAL_CAPTURE
        guard SurfaceMaterials.loadedKinds == Set(SurfaceMaterials.Kind.allCases),
              SurfaceMaterials.requestedKinds == Set(SurfaceMaterials.Kind.allCases) else {
            throw Failure.contract("Every surface pack must be requested and loaded; no silent procedural fallback")
        }
        #endif
        if drivingProof { try await captureDrivingClip(pass) }
        try pass.finish()
        print("Native art pass complete: \(pass.captures.count) stills, \(pass.videoFrames.count) motion frames")
    }

    #if DUEL_RECOVERY_CAPTURE
    /// Papi drives straight off the duvet while Lola follows the course. Use the
    /// production shared camera throughout, including its normal zoom and lag.
    static func captureDuelRecovery(_ pass: Pass) async throws {
        let lola = Driver.roster.first { $0.id == "lola" }!
        let papi = Driver.roster.first { $0.id == "papi" }!
        let engine = RaceEngine(player: lola, secondPlayer: papi, difficulty: .spicy, seed: 3, track: .unicornBedroom)
        let world = RaceWorld()
        world.build(engine: engine)
        world.resize(size: CGSize(width: width, height: height), engine: engine)
        pass.install(root: world.root, camera: world.camera)
        await StudioLighting.prepareEnvironment(on: world.root)
        world.prepareCockpitLighting()
        var fallAt: Double?, returnAt: Double?, observerDistance = 0.0
        var pictures: Set<String> = []

        for _ in 0..<600 {
            let previous = engine.racers[0].position
            let second = fallAt == nil ? RaceInput() : engine.demoInput(for: papi.id)
            engine.update(dt: dt, input: engine.demoInput(for: lola.id), secondInput: second)
            world.sync(engine: engine, dt: dt)
            let racer = engine.racers[1]
            let rescue = racer.recoveryVisual(at: engine.roundTime, reduceMotion: false)
            guard world.effectiveCameraMode == .overview, world.cars[lola.id]?.isEnabled == true,
                  engine.recoveryCount(for: lola.id) == 0 else { throw Failure.contract("Lola lost her view or entered recovery") }
            guard engine.phase == .racing else { continue }
            if racer.isFalling, fallAt == nil { fallAt = engine.roundTime }
            guard let fallAt else { continue }
            if returnAt == nil {
                if !racer.isFalling { returnAt = engine.roundTime }
                observerDistance += previous.distance(to: engine.racers[0].position)
            }
            let label: String
            if racer.isFalling && racer.fallTime >= 0.20 && racer.fallTime < 0.48 { label = "fall" }
            else if let returnAt, engine.roundTime - returnAt >= 0.10 && rescue.markerCenter != nil { label = "return" }
            else if returnAt != nil && rescue.markerCenter == nil { label = "resumed" }
            else { continue }
            guard pictures.insert(label).inserted else { continue }
            guard let car = world.cars[papi.id], car.isEnabled else { throw Failure.contract("Papi’s car was disabled") }
            let markers = world.root.children.filter { $0.name == "Return to the track" && $0.isEnabled }
            if let center = rescue.markerCenter {
                guard let ring = markers.first, markers.count == 1,
                      abs(Double(ring.position.x) * 100 - center.x) < 0.01,
                      abs(-Double(ring.position.z) * 100 - center.y) < 0.01 else {
                    throw Failure.contract("Recovery marker missing at its simulated position")
                }
            } else if !markers.isEmpty { throw Failure.contract("Stale marker after return") }
            let other = engine.racers[0]
            guard let lolaCar = world.cars[lola.id], let lens = world.camera.components[OrthographicCameraComponent.self] else {
                throw Failure.contract("Shared camera or observer car missing")
            }
            func pixelCenter(of entity: Entity) -> [Int] {
                let local = world.camera.convert(position: entity.position(relativeTo: nil), from: nil)
                let pixelsPerUnit = Float(height) / (2 * lens.scale)
                return [Int((Float(width) / 2 + local.x * pixelsPerUnit).rounded()),
                        Int((Float(height) / 2 - local.y * pixelsPerUnit).rounded())]
            }
            var objects = [("lola", lolaCar), ("papi", car)]
            if let marker = markers.first { objects.append(("marker", marker)) }
            var sample: [String: Any] = ["time": engine.roundTime, "fallStartedAt": fallAt, "papiFalling": racer.isFalling,
                "papiPosition": [racer.position.x, racer.position.y], "papiScale": rescue.modelScale, "papiRoll": rescue.roll,
                "lolaPosition": [other.position.x, other.position.y], "lolaSpeed": other.speed,
                "lolaDistanceWhilePapiRecovered": observerDistance, "papiRecoveries": engine.recoveryCount(for: papi.id),
                "lolaRecoveries": engine.recoveryCount(for: lola.id),
                "pixelCenters": Dictionary(uniqueKeysWithValues: objects.map { ($0.0, pixelCenter(of: $0.1)) })]
            if let returnAt { sample["returnedAt"] = returnAt }
            if let center = rescue.markerCenter { sample["markerCenter"] = [center.x, center.y] }
            try await pass.capture("duel-" + label, camera: world.camera, metadata: sample)
            // Freeze the same camera and race state. Hiding one entity at a time
            // lets the image comparison distinguish the marker from yellow scenery.
            for (id, object) in objects {
                object.isEnabled = false
                for _ in 0..<warmup { _ = try await pass.draw(delta: 0) }
                _ = try pass.save("controls/duel-" + label + "-without-" + id + ".png")
                object.isEnabled = true
                for _ in 0..<warmup { _ = try await pass.draw(delta: 0) }
            }
            if label == "resumed" {
                guard pictures.count == 3, observerDistance > 100, engine.recoveryCount(for: papi.id) == 1,
                      rescue.modelScale == 1 else { throw Failure.contract("Incomplete duel recovery") }
                return
            }
        }
        throw Failure.contract("The expected duel recovery did not complete")
    }
    #endif

    static func captureTrack(name: String, track: BreakfastTrack, pass: Pass) async throws {
        let engine = RaceEngine(player: Driver.roster[6], difficulty: .picnic, seed: 42, track: track)
        let world = RaceWorld()
        world.cameraMode = .overview
        world.build(engine: engine)
        world.resize(size: CGSize(width: width, height: height), engine: engine)
        pass.install(root: world.root, camera: world.camera)
        await StudioLighting.prepareEnvironment(on: world.root)
        guard world.root.findEntity(named: "Turbo Miette studio environment")?.components.has(ImageBasedLightComponent.self) == true else {
            throw Failure.contract("Production image-based room lighting unavailable: \(name)")
        }
        world.prepareCockpitLighting()
        #if !ART_PASS_BASELINE
        StudioLighting.configureFinish(root: world.root, camera: world.camera)
        #endif
        var replayFrame = 0
        var captured = Set<String>()
        var eventCounts: [String: Int] = [:]
        var finishEvent: [String: Any]?
        var effectsOnlyTime = 0.0

        func state(_ mode: String) -> [String: Any] {
            let player = engine.player!
            let contact = player.surface == .ruler ? KitchenLayout.rulerContactHeight
                : player.surface == .toast ? KitchenLayout.toastContactHeight : 0
            let ground = track.elevation(at: player.position)
            let expectedY = Float(ground) * 0.01 + Float(HouseholdScale.world(meters: contact)) + Float(player.jumpHeight) * 0.65
            var record: [String: Any] = ["track": track.id, "view": mode, "replayFrame": replayFrame,
                "simulationDtSeconds": dt, "snapshotSceneDtSeconds": 0, "physicsFrozen": true,
                "positionCore": [player.position.x, player.position.y], "headingRadians": player.heading,
                "speedCorePerSecond": player.speed, "roundTimeSeconds": engine.roundTime,
                "phase": engine.phase.rawValue, "completedLaps": player.completedLaps,
                "passedCheckpoints": player.passedCheckpoints, "isFinished": player.isFinished,
                "isFalling": player.isFalling, "surface": player.surface.rawValue,
                "groundElevationCore": ground, "surfaceContactHeightMeters": contact,
                "jumpHeight": player.jumpHeight, "recoveryCount": engine.recoveryCount(for: player.id),
                "effectsOnlyTimeSeconds": effectsOnlyTime, "carCount": world.cars.count,
                "hasProductionImageBasedLight": true, "nativeEntityCounts": entityCounts(world.root)]
            if let car = world.cars[player.id] {
                record["carBasePositionWorld"] = floats(car.position)
                if !player.isFalling { record["carBaseMinusExpectedSurfaceWorldY"] = car.position.y - expectedY }
            }
            #if !ART_PASS_BASELINE
            record["fireworkParticleCount"] = world.activeFireworkParticleCount
            record["fireworksAreActive"] = world.fireworksAreActive
            #endif
            return record
        }

        func snapshot(_ label: String, mode: RaceCameraMode) async throws {
            guard captured.insert(label).inserted else { return }
            world.cameraMode = mode
            world.sync(engine: engine, dt: 0)
            guard world.effectiveCameraMode == mode else { throw Failure.contract("Requested camera mode unavailable") }
            if mode == .cockpit {
                guard world.cars[engine.player!.id]?.isEnabled == false else { throw Failure.contract("Player exterior obstructs cockpit") }
            } else if !engine.player!.isEliminated {
                guard world.cars[engine.player!.id]?.isEnabled == true else { throw Failure.contract("Overview failed to restore exterior") }
            }
            try await pass.capture(name + "-" + label, camera: world.camera, metadata: state(mode.rawValue)) {
                world.sync(engine: engine, dt: 0)
            }
        }

        func pair(_ stem: String) async throws {
            try await snapshot("overhead-" + stem, mode: .overview)
            try await snapshot("cockpit-" + stem, mode: .cockpit)
        }

        // A real production map showcase, on the same root and camera. Save
        // and restore both pose and projection; do not alter race physics.
        world.cameraMode = .overview; world.sync(engine: engine, dt: 0)
        let transform = world.camera.transform
        let originalProjection = world.camera.components[OrthographicCameraComponent.self]!
        let framing = name == "bedroom" ? BedroomArt.framing(aspect: Float(width) / Float(height))
            : name == "garage" ? GarageArt.framing(aspect: Float(width) / Float(height))
            : KitchenFraming.showcase(overview: true, aspect: Float(width) / Float(height))
        var wide = originalProjection; wide.scale = framing.scale; wide.far = 120
        world.camera.components.set(wide)
        world.camera.look(at: framing.target, from: framing.target + framing.offset, relativeTo: nil)
        var wideState = state("overview-map-wide")
        wideState["framingSource"] = "Production KitchenFraming/BedroomArt/GarageArt showcase"
        wideState["cameraTargetWorld"] = floats(framing.target)
        wideState["cameraOffsetWorld"] = floats(framing.offset)
        try await pass.capture(name + "-overhead-map-wide", camera: world.camera, metadata: wideState)
        world.camera.components.set(originalProjection); world.camera.transform = transform
        captured.insert("overhead-map-wide")
        try await pair("start")
        if quiltProof {
            world.cameraMode = .overview
            world.sync(engine: engine, dt: 0)
            world.camera.components.remove(OrthographicCameraComponent.self)
            var lens = PerspectiveCameraComponent()
            lens.fieldOfViewInDegrees = 50
            lens.near = 0.02
            lens.far = 80
            world.camera.components.set(lens)
            let target: SIMD3<Float> = [5.5, 3.92, -15.0]
            world.camera.look(at: target, from: [7.6, 5.14, -9.60], relativeTo: nil)
            var record = state("quilt-foot-inspection")
            record["framingSource"] = "Fixed inspection camera at the foot of the bed"
            try await pass.capture("bedroom-quilt-hem", camera: world.camera, metadata: record)
            return
        }

        for frame in 1...24000 {
            replayFrame = frame
            guard let player = engine.player, !player.isFinished else { break }
            engine.update(dt: dt, input: engine.demoInput(for: player.id))
            world.sync(engine: engine, dt: dt)
            // Match GameSession: effects receive each actual engine event
            // after the current cars/camera have been synchronised.
            for event in engine.drainEvents() {
                eventCounts[event.kind.rawValue, default: 0] += 1
                #if ART_PASS_BASELINE
                world.effect(event: event, engine: engine)
                let triggered = false
                #else
                let triggered = world.effect(event: event, engine: engine)
                #endif
                if event.kind == .finishedRacer, event.racerID == engine.player?.id {
                    finishEvent = ["kind": event.kind.rawValue, "racerID": event.racerID!,
                        "replayFrame": frame, "roundTimeSeconds": engine.roundTime,
                        "completedLaps": engine.player!.completedLaps, "effectTriggered": triggered]
                }
            }
            guard let racer = engine.player, !racer.isFalling else { continue }
            if racer.completedLaps == 0, engine.phase == .racing {
                let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
                for (index, gate) in track.checkpoints.enumerated() where racer.passedCheckpoints == index {
                    let delta = gate.center - racer.position
                    if delta.length < 180, delta.dot(forward) > 35 { try await pair("gate-\(index + 1)") }
                }
                let passage = name == "bedroom" ? UnicornBedroomLayout.isInsideHouse(racer.position)
                    : name == "garage" ? GarageLayout.isUnderBench(racer.position) : racer.surface == .ruler
                if passage { try await pair("passage") }
                if name == "bedroom", track.elevationZones.contains(where: { $0.startHeight != $0.endHeight && $0.contains(racer.position) }) {
                    try await pair("ramp")
                }
            }
            // The return proves the same production camera restores the
            // exterior while the authoritative race is still in progress.
            if racer.completedLaps >= 1 { try await snapshot("overhead-return", mode: .overview) }
            world.cameraMode = .cockpit
            world.sync(engine: engine, dt: 0)
            if racer.isFinished { break }
        }
        guard let player = engine.player, player.isFinished, let finishEvent else {
            throw Failure.contract("Demo never emitted the human finish event: \(name)")
        }
        let required = ["overhead-map-wide", "overhead-start", "cockpit-start", "overhead-return", "overhead-passage", "cockpit-passage"]
            + (1...3).flatMap { ["overhead-gate-\($0)", "cockpit-gate-\($0)"] }
            + (name == "bedroom" ? ["overhead-ramp", "cockpit-ramp"] : [])
        guard Set(required).isSubset(of: captured) else {
            throw Failure.contract("Missing replay views for \(name): \(Set(required).subtracting(captured).sorted())")
        }

        #if !ART_PASS_BASELINE
        guard finishEvent["effectTriggered"] as? Bool == true, world.fireworksAreActive else {
            throw Failure.contract("Human finish event did not launch production fireworks: \(name)")
        }
        let frozenRoundTime = engine.roundTime, frozenPosition = player.position
        if drivingProof {
            // All three races have already finished normally. The moving clip gets
            // its own race and camera, without any intervening showcase views.
        } else if name == "kitchen" {
            world.cameraMode = .cockpit; world.sync(engine: engine, dt: 0)
            let frozenCameraPosition = world.camera.position
            let frozenCameraOrientation = world.camera.orientation.vector
            // Thousands of CPU-only replay updates separate the previous
            // submission from this clip. Settle the offscreen render resources
            // without advancing physics, effects, camera filters or exposure.
            for _ in 0..<8 { _ = try await pass.draw(delta: 0) }
            guard engine.roundTime == frozenRoundTime, engine.player?.position == frozenPosition,
                  world.camera.position == frozenCameraPosition,
                  world.camera.orientation.vector == frozenCameraOrientation else {
                throw Failure.contract("Clip warmup advanced the frozen production pose")
            }
            // 80 real native frames at 20 Hz from the event's launch. The
            // stills at 1.3 s pause the effect clock, then motion resumes.
            for frame in 0..<80 {
                if frame > 0 {
                    world.sync(engine: engine, dt: 1.0 / 20.0)
                    effectsOnlyTime = Double(frame) / 20.0
                }
                if frame == 26 {
                    guard world.activeFireworkParticleCount > 0 else { throw Failure.contract("No bouquet particles at 1.3 s") }
                    try await pair("finish-fireworks")
                }
                world.cameraMode = .cockpit; world.sync(engine: engine, dt: 0)
                _ = try await pass.draw(delta: 1.0 / 20.0)
                let file = String(format: "kitchen-fireworks-frames/frame-%03d.png", frame)
                let digest = try pass.save(file)
                pass.videoFrames.append(["file": file, "sha256": digest, "frame": frame,
                    "effectsOnlyTimeSeconds": effectsOnlyTime, "roundTimeSeconds": engine.roundTime,
                    "fireworkParticleCount": world.activeFireworkParticleCount,
                    "cameraMode": world.effectiveCameraMode.rawValue])
            }
        } else {
            for _ in 0..<78 { world.sync(engine: engine, dt: dt); effectsOnlyTime += dt }
            guard world.activeFireworkParticleCount > 0 else { throw Failure.contract("No bouquet particles at 1.3 s: \(name)") }
            try await pair("finish-fireworks")
        }
        guard engine.roundTime == frozenRoundTime, engine.player?.position == frozenPosition else {
            throw Failure.contract("Frozen firework capture advanced authoritative physics")
        }
        #endif
        pass.replays.append(["track": track.id, "finished": player.isFinished,
            "finishEvent": finishEvent, "eventsDrainedByKind": eventCounts,
            "replayFrames": replayFrame, "roundTimeSeconds": engine.roundTime,
            "completedLaps": player.completedLaps, "views": drivingProof ? pass.captures.filter { $0["track"] as? String == track.id }.compactMap { $0["file"] as? String } : captured.sorted(),
            "fireworkPolicy": drivingProof ? "Finish checked; clip follows a separate moving race." : variant == "baseline" ? "Skipped: pre-art production snapshot" : "Real human finishedRacer event; 1.3 s effects-only advance, physics frozen"])
        print("REPLAY \(name): genuine finish at \(engine.roundTime) s, \(captured.count) views")
    }

    static func captureDrivingClip(_ pass: Pass) async throws {
        let engine = RaceEngine(player: Driver.roster[6], difficulty: .picnic, seed: 42, track: .standard)
        let world = RaceWorld()
        world.cameraMode = .cockpit
        world.build(engine: engine)
        world.resize(size: CGSize(width: width, height: height), engine: engine)
        pass.install(root: world.root, camera: world.camera)
        await StudioLighting.prepareEnvironment(on: world.root)
        world.prepareCockpitLighting()
        for frame in 1...501 {
            guard let player = engine.player else { throw Failure.contract("Missing cockpit driver") }
            engine.update(dt: dt, input: engine.demoInput(for: player.id))
            world.sync(engine: engine, dt: dt)
            for event in engine.drainEvents() { _ = world.effect(event: event, engine: engine) }
            guard frame >= 264, (frame - 264).isMultiple(of: 3) else { continue }
            if frame == 264 {
                for _ in 0..<warmup { _ = try await pass.draw(delta: 0) }
            }
            _ = try await pass.draw(delta: 3 * dt)
            let index = (frame - 264) / 3
            let file = String(format: "driving-frames/frame-%03d.png", index)
            let digest = try pass.save(file)
            let current = engine.player!
            pass.videoFrames.append(["frame": index, "file": file, "sha256": digest, "replayFrame": frame,
                "positionCore": [current.position.x, current.position.y], "headingRadians": current.heading,
                "roundTimeSeconds": engine.roundTime, "passedCheckpoints": current.passedCheckpoints,
                "cameraMode": world.effectiveCameraMode.rawValue])
        }
        guard pass.videoFrames.count == 80, engine.player!.passedCheckpoints > 0 else {
            throw Failure.contract("Driving clip did not cover the approach to the first gate")
        }
    }

    static func captureCar(driver: Driver, pass: Pass) async throws {
        let root = Entity(); root.name = "Native vehicle studio"
        let car = WorldArt.makeCar(driver: driver)
        root.addChild(car)
        var floorMaterial = PhysicallyBasedMaterial()
        floorMaterial.baseColor = .init(tint: NSColor(red: 0.13, green: 0.19, blue: 0.26, alpha: 1))
        floorMaterial.roughness = .init(floatLiteral: 0.31)
        floorMaterial.metallic = .init(floatLiteral: 0.08)
        floorMaterial.clearcoat = .init(floatLiteral: 0.35)
        let floor = ModelEntity(mesh: .generateBox(size: [1.7, 0.035, 1.5]), materials: [floorMaterial])
        floor.name = "Native PBR car inspection slab"; floor.position.y = -0.0215
        root.addChild(floor)
        let camera = Entity(); root.addChild(camera)
        StudioLighting.addDirectLights(to: root)
        await StudioLighting.prepareEnvironment(on: root)
        guard root.findEntity(named: "Turbo Miette studio environment")?.components.has(ImageBasedLightComponent.self) == true else {
            throw Failure.contract("Production image-based vehicle lighting unavailable: \(driver.id)")
        }
        #if !ART_PASS_BASELINE
        let contact = StudioLighting.makeCarContact(); root.addChild(contact)
        StudioLighting.configureFinish(root: root, camera: camera)
        #endif
        pass.install(root: root, camera: camera)
        let bounds = car.visualBounds(relativeTo: car)
        let extentsMeters = bounds.extents * Float(HouseholdScale.metersPerWorldUnit)
        let target = bounds.center
        for (name, scale, offset) in [("front-three-quarter", Float(0.46), SIMD3<Float>(1.3, 0.94, 1.2)),
                                     ("rear-three-quarter", Float(0.46), SIMD3<Float>(-1.3, 0.94, -1.2)),
                                     ("overhead", Float(0.34), SIMD3<Float>(0, 2, 0.12))] {
            var projection = OrthographicCameraComponent()
            projection.scaleDirection = .vertical; projection.scale = scale; projection.near = 0.01; projection.far = 90
            camera.components.set(projection)
            camera.look(at: target, from: target + offset, relativeTo: nil)
            try await pass.capture("car-\(driver.id)-\(name)", camera: camera,
                metadata: ["driver": driver.id, "vehicleName": driver.vehicleName,
                    "view": name, "physicsFrozen": true, "metersXYZ": floats(extentsMeters),
                    "boundsMinimumWorld": floats(bounds.min), "boundsMaximumWorld": floats(bounds.max),
                    "cameraTargetWorld": floats(target), "cameraOffsetWorld": floats(offset),
                    "hasProductionImageBasedLight": true, "nativeEntityCounts": entityCounts(root),
                    "lightingSource": "Production StudioLighting direct lights and environment on native PBR slab"])
        }
    }

    static func floats(_ vector: SIMD3<Float>) -> [Float] { [vector.x, vector.y, vector.z] }
    static func entityCounts(_ root: Entity) -> [String: Int] {
        var entities = 0, models = 0, enabledModels = 0, materialSlots = 0
        func walk(_ entity: Entity) {
            entities += 1
            if let model = entity.components[ModelComponent.self] {
                models += 1; materialSlots += model.materials.count
                if entity.isEnabledInHierarchy { enabledModels += 1 }
            }
            for child in entity.children { walk(child) }
        }
        walk(root)
        return ["entities": entities, "modelEntities": models, "enabledModelEntities": enabledModels, "materialSlots": materialSlots]
    }
    static func milliseconds(_ start: UInt64, _ end: UInt64) -> Double { Double(end - start) / 1_000_000 }
    static func percentile(_ values: [Double], _ fraction: Double) -> Double {
        let sorted = values.sorted()
        return sorted[max(0, min(sorted.count - 1, Int(ceil(Double(sorted.count) * fraction)) - 1))]
    }
    static func statistics(_ values: [Double]) -> [String: Double] {
        ["min": values.min()!, "p50": percentile(values, 0.5), "p95": percentile(values, 0.95),
         "p99": percentile(values, 0.99), "max": values.max()!, "mean": values.reduce(0, +) / Double(values.count)]
    }
}
