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
    var reduceMotion = false {
        didSet { if reduceMotion { scenery?.reset() } }
    }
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
    private var scenery: SceneryMotion?
    private var thermalElapsed = 1.0
    private var conserveEffects = ProcessInfo.processInfo.thermalState == .serious || ProcessInfo.processInfo.thermalState == .critical
    private var rescueMarkers: [String: (fall: Entity, reentry: Entity)] = [:]
    private var roofMarkers: [String: Entity] = [:]
    private static let approachMesh = MeshResource.generatePlane(width: 1, depth: 1)
    private var gateApproaches: [(index: Int, marker: ModelEntity)] = []

    private var playerKit = ""
    private var paints: [ToyPaint] = []
    // Cosmetic additions belong to the local driver only. A guest, rival or
    // unrecognised inventory entry always keeps the original silhouette.
    func setBodyKits(_ kits: [String], paints: [ToyPaint] = []) {
        self.paints = paints
        playerKit = kits.first ?? ""
    }

    func paint(for racer: RacerState) -> ToyPaint {
        guard let seat = racer.playerIndex, paints.indices.contains(seat) else { return .stock }
        return paints[seat]
    }

    func build(engine: RaceEngine) {
        // Submit the near-camera geometry before the full room and its props.
        localPlayerCount = engine.racers.reduce(0) { $0 + ($1.isHuman ? 1 : 0) }
        if localPlayerCount == 1, let player = engine.player {
            let instruments = CockpitArt(driver: player.driver, bodyKit: playerKit, finish: paints.first ?? .stock)
            instruments.root.isEnabled = cameraMode == .cockpit
            camera.addChild(instruments.root)
            cockpit = instruments
        }
        let table = WorldArt.makeTable(track: engine.track, showRoute: engine.hasRouteGuidance,
                                       finishLabel: L("FIN"), sprint: engine.mode == .sprint)
        root.addChild(table)
        installGateApproaches(on: engine.track)
        if cockpit != nil {
            let enclosure = FirstPersonTrackArt.make(track: engine.track, finishLabel: L("FIN"))
            root.addChild(enclosure)
            firstPersonTrack = enclosure
        }
        cameraSubjects.reserveCapacity(engine.racers.count)
        kitchenAmbience = KitchenAmbience(root: table)
        liquidAmbience = LiquidAmbience(root: root)
        addLighting(to: root)
        camera.name = "Race camera"
        root.addChild(camera)
        let fallTemplate = WorldArt.makeRecoveryMarker(falling: true)
        let returnTemplate = WorldArt.makeRecoveryMarker(falling: false)
        for racer in engine.racers {
            let car = WorldArt.makeCar(driver: racer.driver, paint: paint(for: racer))
            if racer.isPlayer { RacingCarPolish.install(bodyKit: playerKit, on: car) }
            car.name = racer.id
            root.addChild(car)
            cars[racer.id] = car
            vehicleMotion[racer.id] = VehicleMotion(car: car)
            lampReferences[racer.id] = (car.findEntity(named: RacingCarPolish.brakeLampsName),
                                       car.findEntity(named: RacingCarPolish.turboGlowName))
            let indicatorName = engine.track.id == "garage-workshop" ? "Garage under-bench indicator" : "Bedroom under-roof indicator"
            // The solo heading overlay stays visible through an opaque roof.
            // Duel pointers can fade when the cars meet, so keep both locators.
            if localPlayerCount > 1, racer.isHuman, let template = table.findEntity(named: indicatorName) {
                let marker = template.clone(recursive: true)
                marker.name = "Overhead position marker \(racer.id)"
                root.addChild(marker)
                roofMarkers[racer.id] = marker
            }
            let fall = fallTemplate.clone(recursive: true)
            let reentry = returnTemplate.clone(recursive: true)
            root.addChild(fall)
            root.addChild(reentry)
            rescueMarkers[racer.id] = (fall, reentry)
            let ring = StudioLighting.makeCarContact()
            root.addChild(ring)
            shadows[racer.id] = ring
        }
        prepareGhost(engine: engine)
        fireworks = RaceFireworks(root: root)
        racingVFX = RacingVFX(parent: root, racerIDs: engine.racers.map(\.id),
                              track: engine.track, players: localPlayerCount)
        #if targetEnvironment(simulator)
        StudioLighting.prepareSimulatorMaterials(in: root)
        #else
        StudioLighting.configureFinish(root: root, camera: camera)
        #endif
        scenery = SceneryMotion(table: table, enclosure: firstPersonTrack, track: engine.track)
        resize(size: CGSize(width: 1180, height: 780), engine: engine)
    }

    /// One shared plane per crossing, with +X pointing into the gate. A missing
    /// print leaves that arch's fixed arrows and the other prints intact.
    private func installGateApproaches(on track: BreakfastTrack) {
        for (index, gate) in (track.checkpoints + [track.finishLine]).enumerated() {
            guard let material = StudioAsset.floorPrint("GateApproach-\(index + 1).png") else { continue }
            let placement = track.gateApproach(gate)
            let center = gate.center - gate.forward * (placement.distance * 100)
            let elevation = track.elevation(at: center) * 0.01 + placement.lift
            let marker = ModelEntity(mesh: Self.approachMesh, materials: [material])
            marker.name = "Gate approach \(index + 1)"
            marker.position = [Float(center.x * 0.01), Float(elevation), Float(-center.y * 0.01)]
            marker.orientation = simd_quatf(angle: Float(atan2(gate.forward.y, gate.forward.x)), axis: [0, 1, 0])
            marker.scale = [Float(placement.length), 1, Float(placement.width)]
            StudioLighting.disableShadows(in: marker)
            marker.isEnabled = false
            root.addChild(marker)
            gateApproaches.append((index, marker))
        }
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
    }

    private func applyEnvironment(_ light: Entity, to entity: Entity) {
        if entity.components.has(ModelComponent.self) {
            entity.components.set(ImageBasedLightReceiverComponent(imageBasedLight: light))
        }
        for child in entity.children { applyEnvironment(light, to: child) }
    }

    // Preserve the solo pose through perspective changes. Only the visible
    // camera touches RealityKit, and duel keeps its shared framing.
    private func updateCamera(engine: RaceEngine, dt: Double) {
        if localPlayerCount == 1, let player = engine.player {
            let recoveryCount = engine.recoveryCount(for: player.id)
            if cameraRoundNumber != engine.roundNumber || cameraRecoveryCount != recoveryCount {
                resetCameraMotion()
                cameraRoundNumber = engine.roundNumber
                cameraRecoveryCount = recoveryCount
            }
            let pose = cockpitCamera.update(racer: player, track: engine.track, dt: dt,
                reduceMotion: reduceMotion, recoveryCount: recoveryCount)
            if effectiveCameraMode == .cockpit {
                let fieldOfView = Float(pose.fieldOfViewInDegrees)
                if installedFieldOfView == nil || abs(fieldOfView - (installedFieldOfView ?? fieldOfView)) >= 0.01 {
                    camera.components.set(PerspectiveCameraComponent(near: 0.015, far: 90, fieldOfViewInDegrees: fieldOfView))
                    installedFieldOfView = fieldOfView
                }
                camera.look(at: SIMD3<Float>(pose.worldTarget), from: SIMD3<Float>(pose.worldPosition),
                            upVector: SIMD3<Float>(pose.worldUp), relativeTo: nil)
                cockpit?.update(racer: player, phase: engine.phase, pose: pose)
                return
            }
        }
        let c = engine.cameraCenter
        let center = SIMD3<Float>(Float(c.x) * 0.01, Float(cameraElevation) * 0.01, -Float(c.y) * 0.01)
        camera.look(at: center, from: center + [0, cameraHeight, cameraHeight * 0.26795], relativeTo: nil)
    }

    private func selectCameraMode() {
        effectiveCameraMode = cameraMode.effectiveMode(localPlayerCount: localPlayerCount)
        guard installedCameraMode != effectiveCameraMode else { return }
        installedCameraMode = effectiveCameraMode
        StudioLighting.setConservingEffects(conserveEffects, on: root, cameraMode: effectiveCameraMode)
        installedProjectionScale = nil
        installedFieldOfView = nil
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
            aspectRatio: Double(aspect), baseHeight: Double(baseViewportHeight) * 100,
            fitLastDriver: localPlayerCount > 1 && RaceCameraFraming.followingLastDriver(racers))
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
            scenery?.samplePowerMode()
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
        // Free laps still require checkpoints. In a duel the two players may
        // target different gates, or share one print without double blending.
        for (index, marker) in gateApproaches {
            let active = engine.racers.contains {
                $0.isHuman && !$0.isEliminated && !$0.isFinished && $0.passedCheckpoints == index
            }
            if marker.isEnabled != active { marker.isEnabled = active }
        }
        updateProjection(engine: engine, dt: dt)
        updateCamera(engine: engine, dt: dt)
        scenery?.update(dt: dt, paused: engine.paused, reduced: reduceMotion || conserveEffects,
                        eye: effectiveCameraMode == .cockpit ? camera.position : nil, subjects: cameraSubjects)
        for racer in engine.racers {
            guard let car = cars[racer.id] else { continue }
            // Closed car roofs, helmets and passengers would obscure the eye.
            // Rivals retain their complete models; the player's returns in overview.
            let cockpitPlayer = effectiveCameraMode == .cockpit && racer.isPlayer
            let visible = (!racer.isEliminated || racer.isFalling) && !cockpitPlayer
            if car.isEnabled != visible { car.isEnabled = visible }
            let wheelHeight = Float(engine.track.renderedFloorHeight(at: racer.position))
            let rescue = racer.recoveryVisual(at: engine.roundTime, reduceMotion: reduceMotion)
            let height = racer.isFalling
                ? Float(racer.fallOriginElevation) * 0.01 - Float(racer.fallTime * racer.fallTime) * 5.5
                : wheelHeight + Float(racer.jumpHeight) * 0.65
            var position = SIMD3<Float>(Float(racer.position.x) * 0.01, height + Float(rescue.lift), -Float(racer.position.y) * 0.01)
            if let markers = rescueMarkers[racer.id] {
                let falling = rescue.markerCenter != nil && racer.isFalling
                let returning = rescue.markerCenter != nil && !racer.isFalling
                if markers.fall.isEnabled != falling { markers.fall.isEnabled = falling }
                if markers.reentry.isEnabled != returning { markers.reentry.isEnabled = returning }
                if let center = rescue.markerCenter {
                    let marker = racer.isFalling ? markers.fall : markers.reentry
                    let floor = racer.isFalling ? racer.fallOriginElevation * 0.01 : engine.track.renderedFloorHeight(at: center)
                    // Match the bridge's 0.012 plus 0.05 above the quilt and rug.
                    marker.transform = .init(scale: SIMD3(repeating: Float(rescue.markerScale)), rotation: marker.orientation,
                        translation: [Float(center.x) * 0.01, Float(floor) + 0.062, -Float(center.y) * 0.01])
                }
            }
            let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
            let plane = engine.track.tirePlane(at: racer.position, forward: forward)
            let yaw = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0])
            var orientation = yaw
            if !racer.isFalling {
                let chassis = engine.track.chassisPose(at: racer.position, forward: forward, plane: plane, jumpHeight: racer.jumpHeight)
                position.y += Float(chassis.lift)
                orientation = StudioLighting.contactOrientation(yaw: yaw, plane: (chassis.pitch, chassis.bank))
            }
            if rescue.roll != 0 { orientation *= simd_quatf(angle: Float(rescue.roll), axis: [0, 0, 1]) }
            // Commit the whole pose once, including for a hidden cockpit car.
            // Wheel spray and event bursts read this root on the same tick.
            car.transform = .init(scale: SIMD3(repeating: Float(rescue.modelScale)), rotation: orientation, translation: position)
            if let ring = shadows[racer.id] {
                let showsContact = visible && !racer.isFalling
                if ring.isEnabled != showsContact { ring.isEnabled = showsContact }
                if showsContact {
                    let clearance = StudioLighting.contactLift(at: racer.position, track: engine.track)
                    let contact = TireContactAppearance(jumpHeight: racer.jumpHeight, rescueLift: rescue.lift)
                    ring.transform = .init(scale: contact.scale, rotation: StudioLighting.contactOrientation(yaw: yaw, plane: plane),
                        translation: [position.x, wheelHeight + clearance, position.z])
                    if contact.opacity < 1 {
                        ring.components.set(OpacityComponent(opacity: contact.opacity))
                    } else if ring.components.has(OpacityComponent.self) {
                        ring.components.remove(OpacityComponent.self)
                    }
                }
            }
            if let lamps = lampReferences[racer.id] {
                let slowing = dt > 0 && racer.speed > 10 &&
                    (previousSpeeds[racer.id] ?? racer.speed) - racer.speed > 90 * dt
                let braking = engine.phase == .racing && !racer.isFinished && !racer.isFalling &&
                    (racer.playerIndex.map { self.braking[$0] } ?? slowing)
                let previous = lampStates[racer.id]
                if previous?.brake != braking || previous?.turbo != racer.isBoosting {
                    RacingCarPolish.update(brakeLamps: lamps.brake, turboGlow: lamps.turbo,
                        boosting: racer.isBoosting, braking: braking)
                    lampStates[racer.id] = (braking, racer.isBoosting)
                }
            }
            previousSpeeds[racer.id] = racer.isFalling ? nil : racer.speed
            if let marker = roofMarkers[racer.id] {
                let active = effectiveCameraMode == .overview && !racer.isEliminated && !racer.isFalling
                if engine.track.id == "garage-workshop" {
                    GarageArt.updateIndicator(marker, at: racer.position, active: active)
                } else {
                    BedroomArt.updateIndicator(marker, at: racer.position, active: active)
                }
            }
            if !engine.paused || reduceMotion {
                vehicleMotion[racer.id]?.update(racer: racer, dt: engine.paused ? 0 : dt, reduceMotion: reduceMotion)
            }
        }
        updateGhost(engine)
        racingVFX?.update(engine: engine, cars: cars, dt: dt, reduceMotion: reduceMotion,
                          conserveEffects: conserveEffects, cockpit: effectiveCameraMode == .cockpit)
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
        // Use the nearest surface only. A single opacity on overlapping
        // pieces would otherwise turn the centre of the car almost opaque.
        let group = ModelSortGroup(depthPass: .prePass)
        let body = UnlitMaterial(color: TMNativeColor(red: 0.20, green: 0.933, blue: 1, alpha: 1))
        let ink = UnlitMaterial(color: TMNativeColor(red: 0.027, green: 0.086, blue: 0.22, alpha: 1))
        let accents: Set<String> = ["LegacyDriver", "LegacyCabin", RacingCarPolish.brakeLampsName,
                                    RacingCarPolish.turboGlowName]
        func tint(_ entity: Entity, dark: Bool) {
            // Do not cover the driver's helmet with a solid pane in the depth pass.
            if entity.name == "Glass" { entity.isEnabled = false; return }
            let accent = dark || entity.name.hasPrefix("wheel-") || entity.name.hasPrefix("Crew-") ||
                accents.contains(entity.name)
            if var model = entity.components[ModelComponent.self] {
                let trim = entity.name == "Metal" || entity.name == "Soft"
                model.materials = model.materials.map { _ in accent && !trim ? ink : body }
                entity.components.set(model)
                entity.components.set(ModelSortGroupComponent(group: group, order: 0))
            }
            for child in entity.children { tint(child, dark: accent) }
        }
        tint(ghost, dark: false)
        StudioLighting.disableShadows(in: ghost)
        ghost.components.set(OpacityComponent(opacity: 0.64))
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
        let height = engine.track.renderedFloorHeight(at: pose.position) + pose.jumpHeight * 0.65
        let yaw = simd_quatf(angle: Float(pose.heading), axis: [0, 1, 0])
        let forward = TMVector(x: cos(pose.heading), y: sin(pose.heading))
        let plane = engine.track.tirePlane(at: pose.position, forward: forward)
        let chassis = engine.track.chassisPose(at: pose.position, forward: forward, plane: plane, jumpHeight: pose.jumpHeight)
        ghostCar?.isEnabled = true
        ghostCar?.position = [Float(pose.position.x * 0.01), Float(height + chassis.lift), Float(-pose.position.y * 0.01)]
        ghostCar?.orientation = StudioLighting.contactOrientation(yaw: yaw, plane: (chassis.pitch, chassis.bank))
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

/// Cosmetic only. USDZ groups use the same local pivots as the Web models.
/// Capture both layers once, even when the room cutaway hides the enclosure.
@MainActor
private final class SceneryMotion {
    private enum Joint: String {
        case breezeA = "LiveBreezeA", breezeB = "LiveBreezeB"
        case wheelA = "LivePinwheelA", wheelB = "LivePinwheelB"
        case owl = "LiveOwl", bird = "LiveBird", rabbit = "LiveRabbit", mitten = "LiveMitten"
        case skaters = "LiveSkaters", drummer = "LiveDrummer"
        case curtainA = "LiveCurtainA", curtainB = "LiveCurtainB"
        case pendulum = "LivePendulum"
        case mobile = "LiveMobile", towel = "LiveTowel", needle = "LiveNeedle"
    }
    private struct Part {
        let entity: Entity
        let rest: simd_quatf
        let joint: Joint
    }
    private struct Garland {
        let entity: Entity
        let alternate: Bool
        let levels: [ModelComponent]
    }

    private var parts: [Part] = []
    private var strings: [Garland] = []
    private var snow: [ModelEntity] = []
    private var leaves: [ModelEntity] = []
    private let gustDepths: [Float] = [4.5, 9, 13.5, 17.4]
    private var leavesInCockpit = false
    private var level = -1
    private var time: Float = 0
    private var lowPower = false
    private let wheelA = simd_normalize(SIMD3<Float>(0.767292, 0.264906, 0.584028))
    private let wheelB = simd_normalize(SIMD3<Float>(-0.763936, 0.265683, -0.588060))
    private let drumAxis = SIMD3<Float>(cos(0.14), 0, -sin(0.14))
    private let arm = simd_normalize(SIMD3<Float>(0.8473, 0, 0.5312))

    init(table: Entity, enclosure: Entity?, track: BreakfastTrack) {
        collect(table)
        if let enclosure { collect(enclosure) }
        #if !targetEnvironment(simulator)
        if track.id == "christmas-garden", table.findEntity(named: "winter-edge") != nil {
            makeSnow(in: table, width: Float(track.size.x) * 0.01, depth: Float(track.size.y) * 0.01)
        } else if track.id == "forest-picnic" {
            makeLeaves(in: table)
        }
        #endif
    }

    private func collect(_ entity: Entity, strand: Bool? = nil) {
        var alternate = strand
        if let joint = Joint(rawValue: entity.name) {
            parts.append(Part(entity: entity, rest: entity.orientation, joint: joint))
        } else if entity.name == "LiveLightsA" || entity.name == "LiveLightsB" {
            alternate = entity.name == "LiveLightsB"
        }
        if let alternate, let model = entity.components[ModelComponent.self] {
            // Cache discrete levels on the clone, leaving the shared USDZ
            // template, the other strand and fixed lamps untouched.
            var levels: [ModelComponent] = []
            for step in 0..<16 {
                let intensity = 0.72 + Float(step) * (0.28 / 16)
                var variant = model
                variant.materials = model.materials.map { source in
                    if var bulb = source as? PhysicallyBasedMaterial {
                        bulb.emissiveIntensity *= intensity
                        return bulb
                    }
                    #if targetEnvironment(simulator)
                    if var bulb = source as? UnlitMaterial {
                        let tint = CGFloat(intensity)
                        bulb.color.tint = TMNativeColor(red: tint, green: tint, blue: tint, alpha: 1)
                        return bulb
                    }
                    #endif
                    return source
                }
                levels.append(variant)
            }
            levels.append(model)
            strings.append(Garland(entity: entity, alternate: alternate, levels: levels))
        }
        for child in entity.children { collect(child, strand: alternate) }
    }

    func samplePowerMode() {
        #if os(iOS) || os(macOS)
        lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        #endif
    }

    func reset() {
        guard time > 0 else { return }
        time = 0
        level = -1
        for part in parts { part.entity.orientation = part.rest }
        for strand in strings { strand.entity.components.set(strand.levels[16]) }
        for layer in snow { layer.isEnabled = false }
        for leaf in leaves { leaf.isEnabled = false }
    }

    func update(dt: Double, paused: Bool, reduced: Bool, eye: SIMD3<Float>?, subjects: [TMVector]) {
        guard !reduced, !lowPower else { reset(); return }
        let cockpit = eye != nil
        let moving = !paused && dt > 0 && dt.isFinite
        if moving { time += Float(min(dt, 0.1)) }
        // A camera switch while paused changes what could obscure the driver.
        if !leaves.isEmpty, time > 0, moving || cockpit != leavesInCockpit {
            leavesInCockpit = cockpit
            updateLeaves(eye: eye, subjects: subjects)
        }
        guard moving else { return }
        let t = time
        let breezeA = sin(1.7 * t) + 0.32 * sin(3.43 * t)
        let breezeB = sin(1.7 * t + 1.12) + 0.32 * sin(3.43 * t + 0.7)
        let x: SIMD3<Float> = [1, 0, 0], y: SIMD3<Float> = [0, 1, 0], z: SIMD3<Float> = [0, 0, 1]
        for part in parts {
            let turn: simd_quatf
            switch part.joint {
            case .breezeA, .breezeB:
                let second = part.joint == .breezeB
                let phase: Float = second ? 1.12 : 0
                turn = simd_quatf(angle: 0.012 * sin(1.4 * t + phase), axis: x)
                    * simd_quatf(angle: 0.028 * (second ? breezeB : breezeA), axis: z)
            case .wheelA:
                turn = simd_quatf(angle: 2.15 * t + 0.7 * sin(0.86 * t), axis: wheelA)
            case .wheelB:
                turn = simd_quatf(angle: 1.72 * t + 0.56 * sin(1.16 * t), axis: wheelB)
            case .owl:
                turn = simd_quatf(angle: 0.50 * tanh(2.3 * sin(1.07 * t)), axis: y)
                    * simd_quatf(angle: 0.075 * sin(3.1 * t), axis: x)
            case .bird:
                turn = simd_quatf(angle: 0.39 * tanh(3 * sin(2.51 * t)), axis: y)
                    * simd_quatf(angle: 0.075 * sin(5.2 * t), axis: x)
            case .rabbit:
                turn = simd_quatf(angle: 0.22 * sin(1.29 * t), axis: y)
            case .drummer:
                turn = simd_quatf(angle: 0.21 * sin(2 * Float.pi * t), axis: drumAxis)
            case .mitten:
                turn = simd_quatf(angle: 0.16 * sin(2.27 * t), axis: arm)
            case .skaters:
                let arc = Float.pi * t / 5
                turn = simd_quatf(angle: arc + 0.08 * sin(2 * arc), axis: y)
            case .curtainA, .curtainB:
                guard cockpit else { continue }
                let breeze = part.joint == .curtainA ? breezeA : breezeB
                turn = simd_quatf(angle: max(-0.06, min(0, -0.023 * (1 + breeze))), axis: x)
            case .mobile:
                guard cockpit else { continue }
                turn = simd_quatf(angle: 0.12 * sin(2.42 * t), axis: z)
            case .towel:
                guard cockpit else { continue }
                turn = simd_quatf(angle: 0.066 * breezeA, axis: z)
            case .pendulum:
                guard cockpit else { continue }
                turn = simd_quatf(angle: 0.22 * sin(2 * Float.pi * t / 1.1), axis: x)
            case .needle:
                guard cockpit else { continue }
                turn = simd_quatf(angle: 0.155 * sin(3.2 * t) + 0.047 * sin(8.42 * t), axis: x)
            }
            part.entity.orientation = part.rest * turn
        }

        if !strings.isEmpty {
            let next = Int((8 + 8 * cos(1.95 * t)).rounded())
            if next != level {
                for strand in strings {
                    strand.entity.components.set(strand.levels[strand.alternate ? 16 - next : next])
                }
                level = next
            }
        }
        for (i, layer) in snow.enumerated() {
            let k = Float(i)
            // Four units of descent at 0.76, 1.07 and 1.38 units per second.
            let phase = (t * (0.76 + 0.31 * k) / 4 + k / 3).truncatingRemainder(dividingBy: 1)
            let drift = 0.33 * sin(t * 0.74 + 2 * k) + 0.9 * (phase - 0.5)
            layer.position = [drift, 5.85 - 4 * phase, 0.17 * sin(t * 0.87 + k)]
            // Fade each batch at its wrap so distant flakes never pop in unison.
            let opacity = min(1, min(phase, 1 - phase) * 10) * 0.9
            layer.components.set(OpacityComponent(opacity: opacity))
            if !layer.isEnabled { layer.isEnabled = true }
        }
    }

    /// Three drifting meshes, with no particle entities or per-frame geometry.
    private func makeSnow(in table: Entity, width: Float, depth: Float) {
        var seed: UInt32 = 127
        func random() -> Float {
            seed = 1664525 &* seed &+ 1013904223
            return Float(seed >> 8) / 16777216
        }
        let ice = UnlitMaterial(color: nativeColor(0xB3D8FA))
        let white = UnlitMaterial(color: .white)
        let faces: [UInt32] = [0, 2, 4, 1, 4, 2, 0, 4, 3, 1, 3, 4,
                               0, 5, 2, 1, 2, 5, 0, 3, 5, 1, 5, 3]
        for _ in 0..<3 {
            var points: [SIMD3<Float>] = [], triangles: [UInt32] = [], shades: [UInt32] = []
            // Spread flakes over the track. Even the lowest pass clears the
            // driver's eye by 1.45 scene units, keeping the windshield clear.
            for _ in 0..<64 {
                let center: SIMD3<Float> = [random() * (width + 4) - 2, random() * 2, 2 - random() * (depth + 4)]
                let radius = 0.028 + 0.024 * random()
                let base = UInt32(points.count)
                for axis in 0..<3 {
                    var offset = SIMD3<Float>.zero
                    offset[axis] = radius
                    points.append(center + offset)
                    points.append(center - offset)
                }
                for corner in faces { triangles.append(base + corner) }
                shades += [0, 0, 1, 1, 0, 1, 1, 1]
            }
            var descriptor = MeshDescriptor(name: "Drifting snow")
            descriptor.positions = .init(points)
            descriptor.primitives = .triangles(triangles)
            descriptor.materials = .perFace(shades)
            guard let mesh = try? MeshResource.generate(from: [descriptor]) else { continue }
            let layer = ModelEntity(mesh: mesh, materials: [white, ice])
            layer.name = "Snow flurries"
            layer.isEnabled = false
            StudioLighting.disableShadows(in: layer)
            table.addChild(layer)
            snow.append(layer)
        }
    }

    /// One shared folded blade and stem. The two sides catch the light as it turns.
    private func makeLeaves(in table: Entity) {
        let points: [SIMD3<Float>] = [
            [-0.37, 0, 0], [-0.2, -0.04, 0.2], [0.14, -0.02, 0.16], [0.5, 0.04, 0],
            [0.08, -0.03, -0.21], [-0.18, -0.05, -0.18], [-0.03, 0.05, 0],
            [-0.5, -0.04, -0.016], [-0.5, -0.04, 0.016], [-0.31, 0, 0]
        ]
        var shape = MeshDescriptor(name: "Folded autumn leaf")
        shape.positions = .init(points)
        shape.primitives = .triangles([0,1,6, 1,2,6, 2,3,6, 3,4,6, 4,5,6, 5,0,6, 7,8,9])
        guard let mesh = try? MeshResource.generate(from: [shape]) else { return }
        let colors: [UInt32] = [0xFFB73D, 0xB94A17]
        let paints = colors.map { color in
            var paint = PhysicallyBasedMaterial()
            paint.baseColor.tint = nativeColor(color)
            paint.roughness = .init(floatLiteral: 0.9)
            paint.faceCulling = .none
            return paint
        }
        for i in 0..<(gustDepths.count * 6) {
            let leaf = ModelEntity(mesh: mesh, materials: [paints[(i + i / gustDepths.count) % paints.count]])
            leaf.name = "Autumn leaf"
            leaf.isEnabled = false
            StudioLighting.disableShadows(in: leaf)
            table.addChild(leaf)
            leaves.append(leaf)
        }
    }

    private func updateLeaves(eye: SIMD3<Float>?, subjects: [TMVector]) {
        // The Web renderer uses the same four gusts and 7.5-second cycle.
        let cycle = time / 7.5
        let t = 2 * Float.pi * cycle
        let flow = cycle + 0.18 + 0.065 * sin(t) - 0.012 * sin(2 * t)
        for (i, leaf) in leaves.enumerated() {
            let band = i % gustDepths.count, slot = i / gustDepths.count
            let phase = Float(i) * 2.4
            let u = (flow + 0.25 * Float(band) + 0.031 * Float(slot)).truncatingRemainder(dividingBy: 1)
            let x = -2 + 34 * u
            let y = 1.66 + 0.61 * sin(3 * t + phase) + 0.28 * cos(5 * t - phase)
            let z = -gustDepths[band] + 1.12 * sin(2 * t + phase) + 0.52 * cos(3 * t - phase)
            let position = SIMD3<Float>(x, y, z)
            var fade = min(1, min(u, 1 - u) / 0.06)
            if let eye {
                fade = min(fade, (simd_distance(eye, position) - 2) / 2)
            } else {
                // Clear both projected car silhouettes, including in a shared view.
                let point = TMVector(x: Double(x * 100), y: Double(-z * 100))
                let projected = RaceCameraFraming.projectedPosition(point, elevation: Double(y * 100), cameraElevation: 0)
                for subject in subjects {
                    fade = min(fade, (Float(subject.distance(to: projected)) - 65) / 55)
                }
            }
            if leaf.isEnabled != (fade > 0) { leaf.isEnabled = fade > 0 }
            guard fade > 0 else { continue }
            let length = (0.30 + 0.05 * cos(phase)) * fade * fade * (3 - 2 * fade)
            let yaw = simd_quatf(angle: 0.45 * sin(2 * t + phase), axis: [0, 1, 0])
            let tilt = simd_quatf(angle: 0.34 * cos(3 * t + phase), axis: [0, 0, 1])
            let roll = simd_quatf(angle: 4 * t + phase, axis: [1, 0, 0])
            leaf.transform = Transform(scale: .init(repeating: length), rotation: yaw * tilt * roll, translation: position)
        }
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
            content.add(world.camera)
            content.add(world.root)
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
        .background {
            if !session.supportsCockpit, OutdoorArt.Setting(rawValue: session.engine.track.id) == nil {
                RadialGradient(colors: [Color(hex: 0x122961), Color(hex: 0x050D2B)],
                               center: .center, startRadius: 0, endRadius: 640)
            }
        }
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
                    let yaw = simd_quatf(angle: Float(atan2(next.y - point.y, next.x - point.x)), axis: [0, 1, 0])
                    let plane = track.tirePlane(at: point, forward: (next - point).normalized)
                    car.position = [Float(point.x) * 0.01, Float(track.renderedFloorHeight(at: point)), -Float(point.y) * 0.01]
                    car.orientation = StudioLighting.contactOrientation(yaw: yaw, plane: plane)
                    root.addChild(car)
                    let contact = StudioLighting.makeCarContact()
                    contact.position = car.position + [0, StudioLighting.contactLift(at: point, track: track), 0]
                    contact.orientation = car.orientation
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

/// Keep the display link out of SwiftUI. One turn per selection, or no
/// subscription at all in reduced motion. Manual changes only touch the car.
@MainActor
private final class DisplayTurntable {
    var subscription: EventSubscription?
    private weak var car: Entity?
    private weak var camera: Entity?
    private var crewCenter = SIMD3<Float>.zero
    private var aspect: Float = 4 / 3
    private(set) var rotation = ShowcaseRotation(automatic: false)

    func install(car: Entity, camera: Entity, driverID: String, pose: ShowcaseRotation) {
        stop()
        self.car = car
        self.camera = camera
        crewCenter = ShowcaseRotation.crewCenter(driverID: driverID)
        rotation = pose
        configureCamera()
        apply()
    }

    func reset() {
        rotation.resetAngle()
        apply()
    }

    func toggleCloseUp() {
        rotation.toggleCloseUp()
        configureCamera()
        apply()
    }

    func resize(aspect: Float) {
        let previous = rotation.halfHeight(aspect: self.aspect)
        self.aspect = aspect
        if previous != rotation.halfHeight(aspect: aspect) { configureCamera() }
    }

    private func configureCamera() {
        guard let camera else { return }
        var projection = OrthographicCameraComponent()
        projection.scale = rotation.halfHeight(aspect: aspect)
        projection.scaleDirection = .vertical
        projection.near = 0.01
        projection.far = 10
        camera.components.set(projection)
        if !rotation.isCloseUp {
            camera.look(at: [0, 0.130, 0], from: [0.96, 0.79, 1.08], relativeTo: nil)
        }
    }

    func advance(dt: Double) {
        let previous = rotation.turns
        rotation.advance(dt: dt)
        // The initial pause leaves the installed transform untouched.
        if rotation.turns != previous || !rotation.isPlaying { apply() }
    }

    func step(right: Bool) {
        rotation.step(right: right)
        apply()
    }

    func drag(delta: CGFloat, width: CGFloat) {
        rotation.drag(delta: Double(delta), width: Double(width))
        apply()
    }

    private func apply() {
        let orientation = simd_quatf(angle: Float(rotation.turns) * 2 * .pi, axis: [0, 1, 0])
        car?.orientation = orientation
        if rotation.isCloseUp {
            // Follow the seat with the lens. The turntable still pivots about the axle centre.
            let center = orientation.act(crewCenter)
            camera?.look(at: center, from: center + [1, 0.235, 0.268], relativeTo: nil)
        }
        if !rotation.isPlaying { stop() }
    }

    func stop() {
        subscription?.cancel()
        subscription = nil
    }
}

struct CarShowcase: View {
    let index: Int
    var bodyKit: String = ""
    var paint: ToyPaint = .stock
    var loadScene = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("hud.comfort") private var comfort = false

    // Remember manual framing only for this 3D visit, across drivers and kits.
    @State private var manualPose: ShowcaseRotation?

    var body: some View {
        // Give each selection its own subscription. An outgoing preview
        // must never cancel the new one when the TV focus moves rapidly.
        #if targetEnvironment(simulator)
        let automatic = false
        #else
        let automatic = !reduceMotion && !comfort
        #endif
        CarDisplayStage(index: index, bodyKit: bodyKit, paint: paint, automatic: automatic, loadScene: loadScene,
                        manualPose: $manualPose)
            .id("\(index)-\(bodyKit)-\(paint.rawValue)-\(automatic)")
    }
}

private struct CarDisplayStage: View {
    let index: Int
    let bodyKit: String
    let paint: ToyPaint
    let automatic: Bool
    let loadScene: Bool
    @Binding var manualPose: ShowcaseRotation?
    @State private var turntable = DisplayTurntable()
    @State private var completedAngle: Int?
    private var closeUp: Bool { manualPose?.isCloseUp == true }

    // Announce manual gestures and the resting view, never intermediate frames.
    private var angleDescription: String {
        guard let angle = manualPose?.degrees ?? (automatic ? completedAngle : 0) else { return "" }
        let view = L(ShowcaseRotation.viewName(at: angle, closeUp: closeUp))
        return (closeUp ? L("Gros plan") + " · " : "") + "\(view) · \(angle)°"
    }

    #if !os(tvOS)
    @GestureState private var drag: CGFloat? = nil
    #endif
    private static let disc = MeshResource.generateCylinder(height: 1, radius: 0.5)

    private func pedestal(_ root: Entity) {
        let accent = RacingCarPolish.colors(for: bodyKit)?.accent ?? 0xFFD06B
        if let plinth = GaragePedestal.make(accent: accent) {
            root.addChild(plinth)
            return
        }
        // The original stand still works if the enamel resource is unavailable.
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

    private var scene: some View {
        RealityView { content in
            content.camera = .virtual
            let root = Entity()
            let car = WorldArt.makeCar(driver: Driver.roster[index], paint: paint)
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
            root.addChild(camera)
            turntable.install(car: car, camera: camera, driverID: Driver.roster[index].id,
                              pose: manualPose ?? ShowcaseRotation(automatic: automatic))
            content.add(root)
            #if !targetEnvironment(simulator)
            if turntable.rotation.isPlaying {
                let display = turntable
                let completed = $completedAngle
                display.subscription = content.subscribe(to: SceneEvents.Update.self) { [weak display] event in
                    MainActor.assumeIsolated {
                        guard let display else { return }
                        display.advance(dt: event.deltaTime)
                        if let angle = display.rotation.restingDegrees { completed.wrappedValue = angle }
                    }
                }
            }
            content.renderingEffects.antialiasing = .multisample4X
            #endif
            content.renderingEffects.cameraGrain = .disabled
            content.renderingEffects.motionBlur = .disabled
            await StudioLighting.prepareEnvironment(on: root)
        }
    }

    var body: some View {
        // Only defer the GPU work. Keep the layout and the VoiceOver
        // rotation controls in place while scrolling through the collection.
        ZStack {
            if loadScene { scene }
            else { Color.clear }
        }
        .onDisappear { turntable.stop() }
        .onGeometryChange(for: Float.self) { geometry in
            Float(geometry.size.width / max(1, geometry.size.height))
        } action: { aspect in
            turntable.resize(aspect: aspect)
        }
        .background(garageBackdrop)
        .clipShape(RoundedRectangle(cornerRadius: 20))
        .allowsHitTesting(false)
        .accessibilityLabel(L("Le bolide de \(Driver.roster[index].name) en trois dimensions"))
        .accessibilityValue(Text(angleDescription))
        #if !os(tvOS)
        .overlay {
            GeometryReader { geometry in
                // The collection is scrollable. Only follow horizontal drags
                // and let the scroll view handle vertical travel.
                Color.clear.contentShape(Rectangle())
                    .simultaneousGesture(DragGesture(minimumDistance: 10).updating($drag) { value, offset, _ in
                        let shift = value.translation
                        if offset != nil || abs(shift.width) > abs(shift.height) { offset = shift.width }
                    })
                    .onChange(of: drag) { previous, next in
                        guard let next else { return }
                        turntable.drag(delta: next - (previous ?? 0), width: geometry.size.width)
                        if !turntable.rotation.isPlaying { manualPose = turntable.rotation }
                    }
                    .accessibilityHidden(true)
            }
        }
        #endif
        .overlay(alignment: .topTrailing) {
            let label = closeUp ? "Vue d’ensemble" : "Gros plan"
            control(closeUp ? "minus.magnifyingglass" : "plus.magnifyingglass", "zoomCarView", label) {
                turntable.toggleCloseUp()
            }
            #if os(tvOS)
            .padding(24)
            #elseif os(macOS)
            .help(L(label))
            #endif
        }
        .overlay(alignment: .bottom) {
            HStack {
                control("arrow.counterclockwise", "rotateCarLeft", "Tourner le bolide à gauche") {
                    turntable.step(right: false)
                }
                Spacer()
                control("viewfinder", "resetCarView", "Revenir à l’angle initial", caption: angleDescription) {
                    turntable.reset()
                }
                Spacer()
                control("arrow.clockwise", "rotateCarRight", "Tourner le bolide à droite") {
                    turntable.step(right: true)
                }
            }
            #if os(tvOS)
            .padding(24)
            #endif
        }
    }

    // One static background, including the soft shadow beneath the disc.
    // Like the orthographic camera, its scale follows the height of the view.
    private var garageBackdrop: some View {
        Canvas { context, size in
            let unit = size.height / 384
            let center = CGPoint(x: size.width / 2 - 11 * unit, y: 180 * unit)
            let sky = Gradient(stops: [
                .init(color: Color(hex: 0x699FEA), location: 0),
                .init(color: Color(hex: 0x354A9C), location: 0.54),
                .init(color: Color(hex: 0x0C163E), location: 1)
            ])
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .radialGradient(
                sky, center: center, startRadius: 10 * unit, endRadius: 312 * unit))
            let ink = Color(hex: 0x020525)
            let shadow = Gradient(stops: [
                .init(color: ink.opacity(0.94), location: 0),
                .init(color: ink.opacity(0.66), location: 0.6),
                .init(color: ink.opacity(0), location: 1)
            ])
            context.translateBy(x: size.width / 2, y: 283 * unit)
            context.scaleBy(x: unit, y: unit * 0.42)
            let ellipse = Path(ellipseIn: CGRect(x: -242, y: -242, width: 484, height: 484))
            context.fill(ellipse, with: .radialGradient(shadow, center: .zero, startRadius: 126, endRadius: 242))
        }
    }

    // Ordinary buttons leave directional navigation to the TV focus engine.
    private func control(_ symbol: String, _ identifier: String, _ label: String,
                         caption: String = "", action: @escaping () -> Void) -> some View {
        Button {
            action()
            manualPose = turntable.rotation
        } label: {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 6) {
                    Image(systemName: symbol)
                    if !caption.isEmpty { Text(caption).monospacedDigit() }
                }
                .padding(.horizontal, caption.isEmpty ? 0 : 12)
                .fixedSize()
                Image(systemName: symbol)
            }
            #if os(tvOS)
            .font(.system(size: caption.isEmpty ? 34 : 26, weight: .bold))
            .frame(minWidth: 80, minHeight: 80)
            .foregroundStyle(Palette.paper).background(Palette.ink)
            #else
            .font(.system(size: 15, weight: .bold))
            .frame(minWidth: 32, minHeight: 32)
            .foregroundStyle(Palette.paper).background(Palette.ink, in: Capsule())
            .overlay(Capsule().strokeBorder(Palette.cyan, lineWidth: 2))
            .frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
            #endif
        }
        #if os(tvOS)
        .buttonStyle(.card)
        #else
        .buttonStyle(.plain)
        #endif
        .accessibilityIdentifier(identifier)
        .accessibilityLabel(L(label))
        .accessibilityValue(Text(angleDescription))
    }
}

/// Screen-space labels keep a fixed size even when the shared camera zooms out.
struct RaceDriverBadges: View {
    let session: GameSession
    let solo: Bool

    var body: some View {
        GeometryReader { geometry in
            TimelineView(.animation(minimumInterval: 1.0 / 30)) { _ in
                if solo {
                    soloMarker(in: geometry.size)
                } else {
                    ZStack { badges(in: geometry.size, insets: geometry.safeAreaInsets) }
                }
            }
        }
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }

    // Stroke the same path twice. An open centre leaves the driver visible
    // and the tip points forward even when the next gate is behind the car.
    private static let soloPath = Path { path in
        let center = CGPoint(x: 54, y: 54)
        path.addArc(center: center, radius: 34.4, startAngle: .degrees(18), endAngle: .degrees(342), clockwise: false)
        path.addLine(to: CGPoint(x: 103, y: 54))
        path.closeSubpath()
    }

    @ViewBuilder
    private func soloMarker(in size: CGSize) -> some View {
        let engine = session.engine
        if let player = engine.player,
           let badge = RaceCameraFraming.SoloBadge(racer: player, phase: RaceGateStep(for: player, in: engine),
                                                   pointsPerUnit: size.width / engine.viewportSize.x) {
            ZStack {
                Self.soloPath.stroke(Palette.ink, style: StrokeStyle(lineWidth: 8.4, lineJoin: .round))
                Self.soloPath.stroke(Color(hex: 0x62F5F2), style: StrokeStyle(lineWidth: 4.2, lineJoin: .round))
            }
            .frame(width: 108, height: 108)
            .rotationEffect(.radians(badge.angle))
            .scaleEffect(x: badge.scale, y: badge.scale * RaceCameraFraming.groundProjection)
            .position(session.world.screenPoint(for: player, engine: engine, size: size))
        }
    }

    private func badges(in size: CGSize, insets: EdgeInsets) -> some View {
        // Project on the entire RealityView. Only the side of the label depends
        // on the available area, including when the canvas reports zero insets.
        let centerY = (size.height + insets.top - insets.bottom) / 2
        let engine = session.engine
        let racers = engine.racers.filter { RaceCameraFraming.DuelBadge.isVisible($0, at: engine.roundTime) }
        let points = racers.map { session.world.screenPoint(for: $0, engine: engine, size: size) }
        let fontSize = max(11, min(30, size.height * 0.027)) * (session.preferences.largeText ? 1.2 : 1)
        let scale = size.width / engine.viewportSize.x
        return ForEach(racers.indices, id: \.self) { i in
            let racer = racers[i]
            let point = points[i]
            let delta = points.count == 2
                ? TMVector(x: points[1 - i].x - point.x, y: points[1 - i].y - point.y) : nil
            let badge = RaceCameraFraming.DuelBadge(racer: racer, pointsPerUnit: scale, fontSize: fontSize,
                                                    toOpponent: delta, toSafeCenterY: centerY - point.y)
            let color = racer.isPlayer ? Palette.cyan : Palette.mint
            if badge.ringOpacity > 0 {
                headingRing(color)
                    .rotationEffect(.radians(badge.screenAngle))
                    .opacity(badge.ringOpacity)
                    .position(point)
            }
            Text(L(racer.isPlayer ? "J1" : "J2"))
                .font(.system(size: fontSize, weight: .black, design: .rounded))
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 6).padding(.vertical, 2)
                .background(color, in: Capsule())
                .overlay(Capsule().strokeBorder(Palette.ink, lineWidth: 2))
                .position(x: point.x, y: point.y + badge.labelOffset)
        }
    }

    private func headingRing(_ color: Color) -> some View {
        let ring = Path(ellipseIn: CGRect(x: 11, y: 11, width: 24, height: 24))
        let nose = Path { path in
            path.move(to: CGPoint(x: 33, y: 16))
            path.addLine(to: CGPoint(x: 44, y: 23))
            path.addLine(to: CGPoint(x: 33, y: 30))
            path.closeSubpath()
        }
        return ZStack {
            ring.stroke(Palette.ink, lineWidth: 5.75)
            nose.stroke(Palette.ink, style: StrokeStyle(lineWidth: 3, lineJoin: .round))
            nose.fill(color)
            ring.stroke(color, lineWidth: 2.75)
        }
        .frame(width: 46, height: 46)
    }
}
