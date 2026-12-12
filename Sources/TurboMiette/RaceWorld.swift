import SwiftUI
import RealityKit
import TurboMietteCore
import simd

@MainActor
final class RaceWorld {
    let root = Entity()
    let camera = Entity()
    var cars: [String: Entity] = [:]
    var showGhost = true
    var braking = [false, false]
    private var ghostCar: Entity?
    var reduceMotion = false
    var cameraMode: RaceCameraMode = .overview
    private(set) var effectiveCameraMode: RaceCameraMode = .overview
    private var cockpitCamera = RaceCockpitCamera()
    private var cockpit: CockpitArt?
    private var firstPersonTrack: Entity?
    private var localPlayerCount = 1
    private var installedCameraMode: RaceCameraMode?
    private var installedProjectionScale: Float?
    private var installedFieldOfView: Float?
    private var cameraRoundNumber = 0
    private var cameraRecoveryCount = 0
    private var cameraSubjects: [TMVector] = []
    private var vehicleMotion: [String: VehicleMotion] = [:]
    private var lampReferences: [String: (brake: Entity?, turbo: Entity?)] = [:]
    private var lampStates: [String: (brake: Bool, turbo: Bool)] = [:]
    private var previousSpeeds: [String: Double] = [:]
    private var racingVFX: RacingVFX?
    private var fireworks: RaceFireworks?
    private var effectsRound = 0
    private var celebratedRacers: Set<String> = []
    private var celebratedChampionship = false
    private var celebrationExposure: Float = 0
    private var installedExposure: Float = 0
    var activeFireworkParticleCount: Int { fireworks?.activeParticleCount ?? 0 }
    var fireworksAreActive: Bool { fireworks?.isActive ?? false }
    private var aspect: Float = 1.65
    private let cameraHeight: Float = 9
    private var viewportHeight: Float = 8.4
    private var baseViewportHeight: Float = 8.4
    private var cameraElevation: Double = 0
    private var shadows: [String: Entity] = [:]
    private var kitchenAmbience: KitchenAmbience?
    private var liquidAmbience: LiquidAmbience?
    private var thermalElapsed = 1.0
    private var conserveEffects = ProcessInfo.processInfo.thermalState == .serious || ProcessInfo.processInfo.thermalState == .critical
    private var rescueMarkers: [String: Entity] = [:]
    private var roofMarkers: [String: Entity] = [:]

    private var playerKit = ""
    // Cosmetic additions belong to the local driver only. A guest, rival or
    // unrecognised inventory entry always keeps the original silhouette.
    func setBodyKits(_ kits: [String]) {
        playerKit = kits.first ?? ""
    }

    func build(engine: RaceEngine) {
        let table = WorldArt.makeTable(track: engine.track, showRoute: engine.hasRouteGuidance, finishLabel: L("FIN"))
        root.addChild(table)
        localPlayerCount = engine.racers.reduce(0) { $0 + ($1.isHuman ? 1 : 0) }
        if localPlayerCount == 1, let player = engine.player {
            let enclosure = FirstPersonTrackArt.make(track: engine.track, finishLabel: L("FIN"))
            root.addChild(enclosure)
            firstPersonTrack = enclosure
            let instruments = CockpitArt(driver: player.driver, bodyKit: playerKit)
            instruments.root.isEnabled = false
            camera.addChild(instruments.root)
            cockpit = instruments
        }
        cameraSubjects.reserveCapacity(engine.racers.count)
        kitchenAmbience = KitchenAmbience(root: table)
        liquidAmbience = LiquidAmbience(root: root)
        addLighting(to: root)
        camera.name = "Race camera"
        root.addChild(camera)
        for racer in engine.racers {
            let car = WorldArt.makeCar(driver: racer.driver)
            if racer.isPlayer { RacingCarPolish.install(bodyKit: playerKit, on: car) }
            car.name = racer.id
            root.addChild(car)
            cars[racer.id] = car
            vehicleMotion[racer.id] = VehicleMotion(car: car)
            lampReferences[racer.id] = (car.findEntity(named: RacingCarPolish.brakeLampsName),
                                       car.findEntity(named: RacingCarPolish.turboGlowName))
            let indicatorName = engine.track.id == "garage-workshop" ? "Garage under-bench indicator" : "Bedroom under-roof indicator"
            if racer.isHuman, let template = table.findEntity(named: indicatorName) {
                let marker = template.clone(recursive: true)
                marker.name = "Overhead position marker \(racer.id)"
                root.addChild(marker)
                roofMarkers[racer.id] = marker
            }
            let rescue = WorldArt.makeRecoveryMarker()
            root.addChild(rescue)
            rescueMarkers[racer.id] = rescue
            let ring = StudioLighting.makeCarContact()
            root.addChild(ring)
            shadows[racer.id] = ring
        }
        prepareGhost(engine: engine)
        fireworks = RaceFireworks(root: root)
        racingVFX = RacingVFX(parent: root, racerIDs: engine.racers.map(\.id))
        #if targetEnvironment(simulator)
        StudioLighting.prepareSimulatorMaterials(in: root)
        #else
        StudioLighting.configureFinish(root: root, camera: camera)
        #endif
        resize(size: CGSize(width: 1180, height: 780), engine: engine)
    }

    /// RealityView detaches the camera from the root to register its active
    /// virtual camera. Explicitly share the room's cached IBL with its cockpit.
    func prepareCockpitLighting() {
        #if !targetEnvironment(simulator)
        if let light = root.findEntity(named: "Turbo Miette studio environment"), let cockpit {
            applyEnvironment(light, to: cockpit.root)
        }
        #endif
        if let cockpit { CockpitArt.configureShadows(in: cockpit.root) }
        if let firstPersonTrack { FirstPersonTrackArt.configureShadows(in: firstPersonTrack) }
    }

    func resetCameraMotion() {
        cockpitCamera.reset()
        cockpit?.resetMotion()
    }

    private func applyEnvironment(_ light: Entity, to entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(ImageBasedLightReceiverComponent(imageBasedLight: light))
        }
        for child in entity.children { applyEnvironment(light, to: child) }
    }

    private func selectCameraMode() {
        effectiveCameraMode = cameraMode.effectiveMode(localPlayerCount: localPlayerCount)
        guard installedCameraMode != effectiveCameraMode else { return }
        installedCameraMode = effectiveCameraMode
        StudioLighting.setConservingEffects(conserveEffects, on: root, cameraMode: effectiveCameraMode)
        installedProjectionScale = nil
        installedFieldOfView = nil
        cockpitCamera.reset()
        cockpit?.resetMotion()
        let firstPerson = effectiveCameraMode == .cockpit
        cockpit?.root.isEnabled = firstPerson
        firstPersonTrack?.isEnabled = firstPerson
        if firstPerson { camera.components.remove(OrthographicCameraComponent.self) }
        else { camera.components.remove(PerspectiveCameraComponent.self) }
    }

    func resize(size: CGSize, engine: RaceEngine) {
        aspect = Float(max(0.05, size.width / max(1, size.height)))
        baseViewportHeight = aspect < 1.1 ? 11.5 : 8.4
        viewportHeight = baseViewportHeight
        updateProjection(engine: engine, dt: 0)
        sync(engine: engine, dt: 0)
    }

    func screenPoint(for racer: RacerState, engine: RaceEngine, size: CGSize) -> CGPoint {
        let point = RaceCameraFraming.projectedPosition(racer.position,
            elevation: engine.track.elevation(at: racer.position) + racer.jumpHeight * 65,
            cameraElevation: cameraElevation)
        let offset = point - engine.cameraCenter
        return CGPoint(x: size.width * (0.5 + offset.x / engine.viewportSize.x),
                       y: size.height * (0.5 - offset.y / engine.viewportSize.y))
    }

    private func updateProjection(engine: RaceEngine, dt: Double) {
        let racers = engine.cameraSubjects
        func subjectElevation(_ racer: RacerState) -> Double {
            racer.isFalling ? racer.fallOriginElevation : engine.track.elevation(at: racer.position)
        }
        let targetElevation = racers.isEmpty ? 0 : racers.reduce(0.0) { $0 + subjectElevation($1) } / Double(racers.count)
        let blend = dt > 0 && !reduceMotion ? 1 - exp(-min(dt, 0.25) * 6) : 1
        cameraElevation += (targetElevation - cameraElevation) * blend
        cameraSubjects.removeAll(keepingCapacity: true)
        for racer in racers {
            cameraSubjects.append(RaceCameraFraming.projectedPosition(racer.position, elevation: subjectElevation(racer), cameraElevation: cameraElevation))
        }
        let required = RaceCameraFraming.requiredHeight(subjects: cameraSubjects, center: engine.cameraCenter,
            aspectRatio: Double(aspect), baseHeight: Double(baseViewportHeight) * 100)
        let next = RaceCameraFraming.advance(current: Double(viewportHeight) * 100, target: required,
            dt: dt, reduceMotion: reduceMotion)
        viewportHeight = Float(next * 0.01)
        if effectiveCameraMode == .overview, installedProjectionScale != viewportHeight / 2 {
            var projection = OrthographicCameraComponent()
            projection.scale = viewportHeight / 2
            projection.scaleDirection = .vertical
            projection.near = 0.01
            projection.far = 90
            camera.components.set(projection)
            installedProjectionScale = projection.scale
        }
        // The simulation keeps its common viewport in both modes. The driver's
        // perspective frustum must never change rival recovery or race rules.
        engine.viewportSize = RaceCameraFraming.viewport(height: Double(viewportHeight) * 100, aspectRatio: Double(aspect))
    }

    func sync(engine: RaceEngine, dt: Double) {
        if effectsRound != engine.roundNumber {
            effectsRound = engine.roundNumber
            for motion in vehicleMotion.values { motion.reset() }
            celebratedRacers.removeAll(keepingCapacity: true)
            celebratedChampionship = false
            fireworks?.reset()
            racingVFX?.reset()
            resetCelebrationLighting()
        }
        thermalElapsed += dt
        if thermalElapsed >= 1 {
            thermalElapsed = 0
            let state = ProcessInfo.processInfo.thermalState
            let conserve = state == .serious || state == .critical
            if conserve != conserveEffects {
                conserveEffects = conserve
                StudioLighting.setConservingEffects(conserve, on: root, cameraMode: effectiveCameraMode)
            }
        }
        // The results screen can stay open indefinitely. Once the final
        // motion and lighting have settled, avoid rewriting every entity.
        // Explicit resize/camera changes and the next grid always resync.
        if dt > 0, engine.phase == .roundOver || engine.phase == .finished,
           engine.phaseTime > 1.2, !fireworksAreActive, (racingVFX?.activeParticleCount ?? 0) == 0,
           celebrationExposure == 0, installedExposure == 0,
           effectiveCameraMode == cameraMode.effectiveMode(localPlayerCount: localPlayerCount) { return }
        kitchenAmbience?.paused = engine.paused
        kitchenAmbience?.reduceMotion = reduceMotion || conserveEffects
        kitchenAmbience?.update(dt: dt)
        liquidAmbience?.update(dt: dt, racers: engine.racers, paused: engine.paused, reduceMotion: reduceMotion || conserveEffects)
        selectCameraMode()
        updateProjection(engine: engine, dt: dt)
        if effectiveCameraMode == .cockpit, let player = engine.player {
            let recoveryCount = engine.recoveryCount(for: player.id)
            if cameraRoundNumber != engine.roundNumber || cameraRecoveryCount != recoveryCount {
                resetCameraMotion()
                cameraRoundNumber = engine.roundNumber
                cameraRecoveryCount = recoveryCount
            }
            let pose = cockpitCamera.update(racer: player, track: engine.track, dt: dt,
                reduceMotion: reduceMotion, recoveryCount: recoveryCount)
            let fieldOfView = Float(pose.fieldOfViewInDegrees)
            if installedFieldOfView == nil || abs(fieldOfView - (installedFieldOfView ?? fieldOfView)) >= 0.01 {
                camera.components.set(PerspectiveCameraComponent(near: 0.015, far: 90, fieldOfViewInDegrees: fieldOfView))
                installedFieldOfView = fieldOfView
            }
            camera.look(at: SIMD3<Float>(pose.worldTarget), from: SIMD3<Float>(pose.worldPosition),
                        upVector: SIMD3<Float>(pose.worldUp), relativeTo: nil)
            cockpit?.update(racer: player, phase: engine.phase, dt: dt, reduceMotion: reduceMotion)
        } else {
            let c = engine.cameraCenter
            let center = SIMD3<Float>(Float(c.x) * 0.01, Float(cameraElevation) * 0.01, -Float(c.y) * 0.01)
            camera.look(at: center, from: center + [0, cameraHeight, cameraHeight * 0.26795], relativeTo: nil)
        }
        for racer in engine.racers {
            guard let car = cars[racer.id] else { continue }
            // Closed car roofs, helmets and passengers would obscure the eye.
            // Rivals retain their complete models; the player's returns in overview.
            car.isEnabled = (!racer.isEliminated || racer.isFalling) && !(effectiveCameraMode == .cockpit && racer.isPlayer)
            let elevation = Float(engine.track.elevation(at: racer.position)) * 0.01
            let surfaceHeight: Float = racer.surface == .ruler
                ? Float(HouseholdScale.world(meters: KitchenLayout.rulerContactHeight))
                : racer.surface == .toast ? Float(HouseholdScale.world(meters: KitchenLayout.toastContactHeight)) : 0
            let rescue = racer.recoveryVisual(at: engine.roundTime, reduceMotion: reduceMotion)
            let height = racer.isFalling
                ? Float(racer.fallOriginElevation) * 0.01 - Float(racer.fallTime * racer.fallTime) * 5.5
                : elevation + Float(racer.jumpHeight) * 0.65 + surfaceHeight
            car.position = [Float(racer.position.x) * 0.01, height + Float(rescue.lift), -Float(racer.position.y) * 0.01]
            car.scale = SIMD3(repeating: Float(rescue.modelScale))
            if let marker = rescueMarkers[racer.id] {
                marker.isEnabled = rescue.markerCenter != nil
                if let center = rescue.markerCenter {
                    let floor = racer.isFalling ? racer.fallOriginElevation : engine.track.elevation(at: center)
                    marker.position = [Float(center.x) * 0.01, Float(floor) * 0.01 + 0.012, -Float(center.y) * 0.01]
                    marker.scale = SIMD3(repeating: Float(rescue.markerScale))
                }
            }
            let ahead = TMVector(x: cos(racer.heading), y: sin(racer.heading)) * 12
            let heightChange = engine.track.elevation(at: racer.position + ahead) - engine.track.elevation(at: racer.position - ahead)
            let pitch = abs(heightChange) < 60 && !racer.isFalling ? Float(atan2(heightChange, 24)) : 0
            let bank = reduceMotion ? 0 : Float(racer.drift) * 0.055
            let yaw = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0])
            car.orientation = yaw * simd_quatf(angle: pitch, axis: [0, 0, 1]) * simd_quatf(angle: bank, axis: [1, 0, 0])
            if rescue.roll != 0 { car.orientation *= simd_quatf(angle: Float(rescue.roll), axis: [0, 0, 1]) }
            if let ring = shadows[racer.id] {
                ring.isEnabled = !racer.isEliminated && !racer.isFalling && !(effectiveCameraMode == .cockpit && racer.isPlayer)
                if ring.isEnabled {
                    let clearance = StudioLighting.contactLift(at: racer.position, track: engine.track, surface: racer.surface)
                    ring.position = [car.position.x, elevation + surfaceHeight + clearance, car.position.z]
                    ring.orientation = StudioLighting.contactOrientation(yaw: yaw, at: racer.position, track: engine.track)
                    // Only write an opacity component in the air. During a
                    // jump or rescue the tires progressively leave the ground.
                    let lift = max(Float(racer.jumpHeight), Float(rescue.lift))
                    if lift > 0 {
                        ring.components.set(OpacityComponent(opacity: 1 - min(1, lift) * 0.83))
                    } else if ring.components.has(OpacityComponent.self) {
                        ring.components.remove(OpacityComponent.self)
                    }
                }
            }
            if let lamps = lampReferences[racer.id] {
                let slowing = dt > 0 && racer.speed > 10 &&
                    (previousSpeeds[racer.id] ?? racer.speed) - racer.speed > 90 * dt
                let braking = racer.playerIndex.map { self.braking[$0] && engine.phase == .racing && !racer.isFinished } ?? slowing
                let previous = lampStates[racer.id]
                if previous?.brake != braking || previous?.turbo != racer.isBoosting {
                    RacingCarPolish.update(brakeLamps: lamps.brake, turboGlow: lamps.turbo,
                        boosting: racer.isBoosting, braking: braking)
                    lampStates[racer.id] = (braking, racer.isBoosting)
                }
            }
            previousSpeeds[racer.id] = racer.speed
            if let marker = roofMarkers[racer.id] {
                let active = effectiveCameraMode == .overview && !racer.isEliminated && !racer.isFalling
                if engine.track.id == "garage-workshop" {
                    GarageArt.updateIndicator(marker, at: racer.position, active: active)
                } else {
                    BedroomArt.updateIndicator(marker, at: racer.position, active: active)
                }
            }
            if !engine.paused {
                vehicleMotion[racer.id]?.update(racer: racer, dt: dt, reduceMotion: reduceMotion)
            }
        }
        updateGhost(engine)
        racingVFX?.update(engine: engine, cars: cars, dt: dt, reduceMotion: reduceMotion, conserveEffects: conserveEffects)
        fireworks?.update(dt: dt, paused: engine.paused, reduceMotion: reduceMotion, conserveEffects: conserveEffects)
        if reduceMotion {
            resetCelebrationLighting()
        } else if #available(iOS 27.0, macOS 27.0, tvOS 27.0, *), !engine.paused, dt > 0 {
            // A short, smooth party-light cue gives luminous colours contrast
            // without a white flash. The interface remains outside this pass.
            let target: Float = fireworksAreActive ? -0.65 : 0
            let blend = Float(1 - exp(-min(dt, 0.1) * 5))
            celebrationExposure += (target - celebrationExposure) * blend
            if target == 0, abs(celebrationExposure) < 0.008 { celebrationExposure = 0 }
            let settling = celebrationExposure == 0 && installedExposure != 0
            if settling || abs(celebrationExposure - installedExposure) > 0.008,
               var curve = camera.components[ToneMappingComponent.self] {
                curve.exposure = celebrationExposure
                camera.components.set(curve)
                installedExposure = celebrationExposure
            }
        }
    }

    func prepareGhost(engine: RaceEngine) {
        guard ghostCar == nil, engine.referenceTime != nil, let player = engine.player else { return }
        let ghost = WorldArt.makeCar(driver: player.driver)
        RacingCarPolish.install(bodyKit: playerKit, on: ghost)
        ghost.name = "Personal best ghost"
        let material = UnlitMaterial(color: TMNativeColor(red: 0.40, green: 0.94, blue: 1, alpha: 1))
        func tint(_ entity: Entity) {
            if var model = entity.components[ModelComponent.self] {
                model.materials = model.materials.map { _ in material }
                entity.components.set(model)
            }
            for child in entity.children { tint(child) }
        }
        tint(ghost)
        ghost.components.set(OpacityComponent(opacity: 0.32))
        root.addChild(ghost)
        ghostCar = ghost
        ghostCar?.isEnabled = false
    }

    private func updateGhost(_ engine: RaceEngine) {
        guard showGhost, let pose = engine.ghostPose, let player = engine.player,
              pose.position.distance(to: player.position) > (effectiveCameraMode == .cockpit ? 53 : 12) else {
            ghostCar?.isEnabled = false
            return
        }
        let surface = engine.track.surface(at: pose.position)
        let contact = surface == .ruler ? KitchenLayout.rulerContactHeight : surface == .toast ? KitchenLayout.toastContactHeight : 0
        let height = engine.track.elevation(at: pose.position) * 0.01 + HouseholdScale.world(meters: contact) + pose.jumpHeight * 0.65
        ghostCar?.isEnabled = true
        ghostCar?.position = [Float(pose.position.x * 0.01), Float(height), Float(-pose.position.y * 0.01)]
        ghostCar?.orientation = simd_quatf(angle: Float(pose.heading), axis: [0, 1, 0])
    }

    private func resetCelebrationLighting() {
        celebrationExposure = 0
        guard installedExposure != 0 else { return }
        if #available(iOS 27.0, macOS 27.0, tvOS 27.0, *), var curve = camera.components[ToneMappingComponent.self] {
            curve.exposure = 0
            camera.components.set(curve)
        }
        installedExposure = 0
    }

    /// True only when a new finite celebration starts, so audio is also deduplicated.
    @discardableResult
    func effect(event: RaceEvent, engine: RaceEngine) -> Bool {
        guard !reduceMotion, let racer = engine.racers.first(where: { $0.id == event.racerID }) else { return false }
        if event.kind == .finishedRacer || event.kind == .roundWon {
            let awardsCup = engine.mode.awardsCup || engine.seasonStatus?.standalone == false
            let champion = event.kind == .roundWon && engine.phase == .finished && awardsCup
            guard event.kind == .roundWon || racer.isHuman else { return false }
            if champion {
                guard !celebratedChampionship else { return false }
                celebratedChampionship = true
            } else {
                guard !celebratedRacers.contains(racer.id) else { return false }
            }
            celebratedRacers.insert(racer.id)
            let carPosition = cars[racer.id]?.position ?? SIMD3<Float>(Float(racer.position.x) * 0.01,
                Float(engine.track.elevation(at: racer.position)) * 0.01, -Float(racer.position.y) * 0.01)
            // Launch down the driver's sight line; a bouquet directly above the
            // car would be invisible from the seat. Overview sees the same show.
            let ahead = SIMD3<Float>(Float(cos(racer.heading)), 0, -Float(sin(racer.heading)))
            fireworks?.trigger(position: carPosition + ahead * 4.5, tint: racer.driver.colorHex, champion: champion)
            return true
        }
        if event.kind == .driftReward, let car = cars[racer.id] {
            for side: Float in [-1, 1] {
                let wheel = car.position + car.orientation.act([-0.16, 0.055, side * 0.14])
                racingVFX?.burst(at: wheel, tint: 0xFFE339, count: 4, conserveEffects: conserveEffects)
            }
        }
        if event.kind == .collision || event.kind == .jump || event.kind == .boost {
            let height = (cars[racer.id]?.position.y ?? Float(engine.track.elevation(at: racer.position)) * 0.01) + 0.15
            racingVFX?.burst(at: [Float(racer.position.x) * 0.01, height, -Float(racer.position.y) * 0.01],
                tint: event.kind == .collision ? 0xFFE339 : event.kind == .jump ? 0xFF3BA6 : 0x36E8FF,
                count: event.kind == .boost ? 10 : 8, conserveEffects: conserveEffects)
        }
        return false
    }

}

@MainActor
func addLighting(to root: Entity) {
    StudioLighting.addDirectLights(to: root)
}


struct RaceRealityView: View {
    let session: GameSession
    var body: some View {
        RealityView { [session, world = session.world] content in
            content.camera = .virtual
            world.camera.removeFromParent()
            content.add(world.root)
            content.add(world.camera)
            await StudioLighting.prepareEnvironment(on: world.root)
            guard !Task.isCancelled, world === session.world else { return }
            world.prepareCockpitLighting()
            content.renderingEffects.motionBlur = .disabled
            content.renderingEffects.cameraGrain = .disabled
            #if !targetEnvironment(simulator)
            content.renderingEffects.antialiasing = .multisample4X
            #endif
            content.renderingEffects.depthOfField = .disabled
            session.subscription = content.subscribe(to: SceneEvents.Update.self) { [weak session] event in
                MainActor.assumeIsolated { session?.tick(dt: event.deltaTime) }
            }
        }
        #if !os(tvOS)
        .realityViewCameraControls(.none)
        #endif
        .id(session.id)
    }
}

struct KitchenIllustration: View {
    var body: some View { TableShowcase(overview: false).clipShape(RoundedRectangle(cornerRadius: 30)) }
}

struct TrackPreview: View {
    var track: BreakfastTrack = .standard
    var body: some View { TableShowcase(overview: true, track: track).id(track.specialStageID ?? track.id).clipShape(RoundedRectangle(cornerRadius: 24)) }
}

struct TableShowcase: View {
    let overview: Bool
    var track: BreakfastTrack = .standard
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var kitchenAmbience: KitchenAmbience?
    @State private var liquidAmbience: LiquidAmbience?
    @State private var ambienceSubscription: EventSubscription?
    var body: some View {
        GeometryReader { geometry in
            RealityView { content in
                content.camera = .virtual
                let root = WorldArt.makeTable(track: track, finishLabel: L("FIN"))
                addLighting(to: root)
                let camera = Entity()
                var projection = OrthographicCameraComponent()
                let aspect = Float(geometry.size.width / max(1, geometry.size.height))
                let framing = track.id == "unicorn-bedroom" ? BedroomArt.framing(aspect: aspect)
                    : track.id == "garage-workshop" ? GarageArt.framing(aspect: aspect)
                    : OutdoorArt.Setting(rawValue: track.id) != nil ? OutdoorArt.framing(track: track, aspect: aspect)
                    : KitchenFraming.showcase(overview: overview, aspect: aspect)
                projection.scale = framing.scale
                projection.scaleDirection = .vertical
                projection.near = 0.01; projection.far = 100
                camera.components.set(projection)
                camera.look(at: framing.target, from: framing.target + framing.offset, relativeTo: nil)
                root.addChild(camera)
                for (index, driver) in Driver.roster.enumerated() {
                    let car = WorldArt.makeCar(driver: driver)
                    let routeIndex = index * 2 % track.route.count
                    let point = track.route[routeIndex]
                    let next = track.route[(routeIndex + 1) % track.route.count]
                    car.position = [Float(point.x) * 0.01, Float(track.elevation(at: point)) * 0.01, -Float(point.y) * 0.01]
                    car.orientation = simd_quatf(angle: Float(atan2(next.y - point.y, next.x - point.x)), axis: [0, 1, 0])
                    root.addChild(car)
                    let contact = StudioLighting.makeCarContact()
                    contact.position = car.position + [0, StudioLighting.contactLift(at: point, track: track), 0]
                    contact.orientation = StudioLighting.contactOrientation(yaw: car.orientation, at: point, track: track)
                    root.addChild(contact)
                }
                content.add(root)
                await StudioLighting.prepareEnvironment(on: root)
                let ambience = KitchenAmbience(root: root)
                ambience.reduceMotion = reduceMotion
                ambience.update(dt: 0)
                kitchenAmbience = ambience
                let liquids = LiquidAmbience(root: root)
                liquidAmbience = liquids
                ambienceSubscription?.cancel()
                ambienceSubscription = content.subscribe(to: SceneEvents.Update.self) { [weak ambience, weak liquids] event in
                    MainActor.assumeIsolated {
                        ambience?.update(dt: event.deltaTime)
                        liquids?.update(dt: event.deltaTime, racers: [], paused: false, reduceMotion: ambience?.reduceMotion ?? true)
                    }
                }
                content.renderingEffects.motionBlur = .disabled
                content.renderingEffects.cameraGrain = .disabled
                #if !targetEnvironment(simulator)
                content.renderingEffects.antialiasing = .multisample4X
                #endif
            }
        }
        .background(Color(hex: 0x1028A8))
        .allowsHitTesting(false)
        .onChange(of: reduceMotion) { _, value in
            kitchenAmbience?.reduceMotion = value
            kitchenAmbience?.update(dt: 0)
        }
        .onDisappear {
            ambienceSubscription?.cancel()
            ambienceSubscription = nil
            kitchenAmbience = nil
            liquidAmbience = nil
        }
    }
}

struct DriverAvatar: View {
    let index: Int
    private let names = ["DriverRita", "DriverBob", "DriverPapi", "DriverGigi", "DriverPrune", "DriverBaron", "DriverLola", "DriverMalia"]
    var body: some View {
        Image(names[index]).resizable().scaledToFit()
            .accessibilityHidden(true)
    }
}

/// One turn per selection. Unsubscribe after the car returns to the
/// three-quarter pose, including when a garage sheet is dismissed mid-turn.
@MainActor
private final class DisplayTurntable {
    var subscription: EventSubscription?
    private var seconds = 0.0

    func update(car: Entity, dt: Double) {
        guard dt.isFinite, dt > 0 else { return }
        seconds += min(dt, 0.1)
        let progress = min(1.0, max(0, seconds - 0.45) / 6.4)
        let ease = progress * progress * (3 - 2 * progress)
        car.orientation = simd_quatf(angle: Float(ease) * 2 * .pi, axis: [0, 1, 0])
        if progress >= 1 { stop() }
    }

    func stop() {
        subscription?.cancel()
        subscription = nil
        seconds = 0
    }
}

struct CarShowcase: View {
    let index: Int
    var bodyKit: String = ""
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("hud.comfort") private var comfort = false
    @State private var turntable = DisplayTurntable()
    private static let disc = MeshResource.generateCylinder(height: 1, radius: 0.5)

    private func pedestal(_ root: Entity) {
        let accent = RacingCarPolish.colors(for: bodyKit)?.accent ?? 0xFFD06B
        func layer(_ diameter: Float, _ height: Float, _ center: Float, _ color: UInt32, _ gloss: Float) {
            let paint = RacingCarPolish.paint(color, roughness: gloss, metallic: 0.46)
            let tier = ModelEntity(mesh: Self.disc, materials: [paint])
            tier.position.y = center
            tier.scale = [diameter, height, diameter]
            root.addChild(tier)
        }
        layer(0.85, 0.037, -0.052, 0x1C244F, 0.27)
        layer(0.847, 0.012, -0.028, accent, 0.19)
        layer(0.823, 0.024, -0.012, 0x464F83, 0.28)
        layer(0.742, 0.003, 0.001, 0x9FABD5, 0.38)
    }

    var body: some View {
        RealityView { content in
            content.camera = .virtual
            let root = Entity()
            let car = WorldArt.makeCar(driver: Driver.roster[index])
            RacingCarPolish.install(bodyKit: bodyKit, on: car)
            root.addChild(car)
            // Rotate the tire footprints with the car, not the pedestal.
            car.addChild(StudioLighting.makeCarContact())
            pedestal(root)
            #if targetEnvironment(simulator)
            StudioLighting.prepareSimulatorMaterials(in: root)
            #endif
            addLighting(to: root)
            let camera = Entity()
            var projection = OrthographicCameraComponent()
            projection.scale = 0.4
            projection.scaleDirection = .vertical
            projection.near = 0.01; projection.far = 10
            camera.components.set(projection)
            camera.look(at: [0, 0.090, 0], from: [0.96, 0.75, 1.08], relativeTo: nil)
            root.addChild(camera)
            content.add(root)
            turntable.stop()
            #if !targetEnvironment(simulator)
            if !reduceMotion && !comfort {
                let display = turntable
                display.subscription = content.subscribe(to: SceneEvents.Update.self) { [weak display, weak car] event in
                    MainActor.assumeIsolated {
                        if let car { display?.update(car: car, dt: event.deltaTime) }
                    }
                }
            }
            content.renderingEffects.antialiasing = .multisample4X
            #endif
            content.renderingEffects.cameraGrain = .disabled
            content.renderingEffects.motionBlur = .disabled
            await StudioLighting.prepareEnvironment(on: root)
        }
        .id("\(index)-\(bodyKit)-\(reduceMotion || comfort)")
        .onDisappear { turntable.stop() }
        .background(RadialGradient(colors: [Color(hex: 0x5767CB), Color(hex: 0x212B68), Color(hex: 0x131940)],
                                   center: .center, startRadius: 0, endRadius: 195))
        .clipShape(RoundedRectangle(cornerRadius: 20))
        .allowsHitTesting(false)
        .accessibilityLabel(L("Le bolide de \(Driver.roster[index].name) en trois dimensions"))
    }
}

/// Screen-space labels keep a fixed size even when the shared camera zooms out.
struct RaceDriverBadges: View {
    let session: GameSession
    var body: some View {
        GeometryReader { geometry in
            TimelineView(.animation(minimumInterval: 1.0 / 30)) { _ in
                ForEach(session.engine.racers.filter { $0.isHuman && !$0.isFalling && !$0.isFinished }) { racer in
                    let point = session.world.screenPoint(for: racer, engine: session.engine, size: geometry.size)
                    let fontSize = max(11, min(30, geometry.size.height * 0.027)) * (session.preferences.largeText ? 1.2 : 1)
                    Text(L(racer.isPlayer ? "J1" : "J2"))
                        .font(.system(size: fontSize, weight: .black, design: .rounded))
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(racer.isPlayer ? Palette.cyan : Palette.mint, in: Capsule())
                        .overlay(Capsule().strokeBorder(Palette.ink, lineWidth: 2))
                        .position(x: point.x, y: point.y + (racer.isPlayer ? -1 : 1) * (fontSize * 2.3))
                }
            }
        }
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}
