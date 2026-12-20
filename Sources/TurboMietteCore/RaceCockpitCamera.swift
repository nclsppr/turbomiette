#if os(WASI)
import WASILibc
#else
import Foundation
#endif

public enum RaceCameraMode: String, CaseIterable, Codable, Sendable {
    case overview
    case cockpit

    /// Local duel needs the shared framing of both human drivers.
    public func effectiveMode(localPlayerCount count: Int) -> RaceCameraMode {
        self == .cockpit && count == 1 ? .cockpit : .overview
    }
}

/// A renderer-independent perspective pose. Scene coordinates use +Y up,
/// +X for race X and -Z for race Y; 100 Core units equal one scene unit.
public struct RaceCameraPose: Equatable, Sendable {
    public let worldPosition: SIMD3<Double>
    public let worldForward: SIMD3<Double>
    public let heading: Double
    public let pitch: Double
    public let fieldOfViewInDegrees: Double
    /// Local Z rotations in radians, shared by RealityKit and the web models.
    public let steeringWheelAngle: Double
    public let speedNeedleAngle: Double

    public var worldTarget: SIMD3<Double> { worldPosition + worldForward * 6 }
    /// The cockpit never banks or inherits a falling vehicle's spin.
    public var worldUp: SIMD3<Double> { SIMD3(0, 1, 0) }
}

/// Stable driver-eye camera for every track. Position and yaw are immediate.
/// Only the instruments, terrain pitch and turbo lens have their own motion.
/// Keep RaceEngine.viewportSize on the shared overview framing: a perspective
/// camera's frustum must not change rival recovery or lap rules.
public struct RaceCockpitCamera: Sendable {
    public static let eyeHeight = 0.34
    public static let baseFieldOfView = 72.0
    public static let boostedFieldOfView = 79.0
    public static let maximumPitch = 14.0 * Double.pi / 180

    private var pitch = 0.0
    private var fieldOfView = baseFieldOfView
    private var lastRacerID: String?
    private var lastTrackID: String?
    private var lastRecoveryCount = 0
    private var wasFalling = false
    private var previousSteeringHeading: Double?
    private var lastDrivingTime: Double?
    private var previousPose: RaceCameraPose?

    public init() {}

    /// Signed cockpit navigation bearing in radians, relative to the driver's
    /// heading, including through the -π/π wrap during a turn. Positive means
    /// left in the +X/-Z scene plane; screen rotations normally negate it.
    public static func bearing(to target: TMVector, from position: TMVector, heading: Double) -> Double {
        guard position.x.isFinite, position.y.isFinite, target.x.isFinite, target.y.isFinite else { return 0 }
        let delta = target - position
        guard delta.lengthSquared > 0.0001 else { return 0 }
        let bearing = atan2(delta.y, delta.x)
        return angleDifference(bearing, heading.isFinite ? heading : 0)
    }

    /// Call when restarting a race. Rejoins,
    /// track/driver changes and large discontinuities also reset automatically.
    public mutating func reset() {
        self = RaceCockpitCamera()
    }

    /// A display can present a physics sample more than once, even at 120 Hz
    /// with the 60 Hz demonstration driver. Filter only elapsed driving time.
    public mutating func update(racer: RacerState, engine: RaceEngine, dt: Double,
                                reduceMotion: Bool, recoveryCount: Int) -> RaceCameraPose {
        let now = engine.roundTime + (engine.phase == .finishing ? engine.phaseTime : 0)
        let previous = lastDrivingTime ?? now
        lastDrivingTime = now
        let driving = engine.phase == .racing || engine.phase == .finishing
        let step = driving && dt.isFinite && dt > 0 ? max(0, now - previous) : dt
        return update(racer: racer, track: engine.track, dt: step,
                      reduceMotion: reduceMotion, recoveryCount: recoveryCount)
    }

    /// Invalid or zero dt never advances the filters. The sampled horizontal
    /// position and yaw remain current during layout changes; first use still
    /// produces a complete finite pose. Long frames advance at most 250 ms.
    public mutating func update(racer: RacerState, track: BreakfastTrack, dt: Double,
                                reduceMotion: Bool, recoveryCount: Int = 0) -> RaceCameraPose {
        let step = dt.isFinite && dt > 0 ? min(dt, 0.25) : 0
        let fallbackPosition = previousPose.map {
            TMVector(x: $0.worldPosition.x * HouseholdScale.coreUnitsPerWorldUnit,
                     y: -$0.worldPosition.z * HouseholdScale.coreUnitsPerWorldUnit)
        } ?? .zero
        let position = TMVector(x: finite(racer.position.x, or: fallbackPosition.x),
                                y: finite(racer.position.y, or: fallbackPosition.y))
        let heading = finite(racer.heading, or: previousPose?.heading ?? 0)
        let normalizedHeading = atan2(sin(heading), cos(heading))
        let speed = max(0, finite(racer.speed, or: 0))
        let teleported = previousPose != nil && position.distance(to: fallbackPosition) > max(240, speed * step * 3 + 100)
        let resetRequired = lastRacerID != racer.id || lastTrackID != track.id ||
            lastRecoveryCount != recoveryCount || (wasFalling && !racer.isFalling) || teleported
        let targetPitch = reduceMotion || racer.isFalling ? 0 : terrainPitch(at: position, heading: normalizedHeading, track: track)

        if resetRequired {
            pitch = targetPitch
            fieldOfView = Self.baseFieldOfView
        }
        if reduceMotion {
            pitch = 0
            fieldOfView = Self.baseFieldOfView
        } else {
            pitch += (targetPitch - pitch) * (1 - exp(-step * 7))
            let targetFOV = racer.isBoosting && !racer.isFalling ? Self.boostedFieldOfView : Self.baseFieldOfView
            fieldOfView += (targetFOV - fieldOfView) * (1 - exp(-step * 3.2))
        }
        pitch = clamped(pitch, -Self.maximumPitch, Self.maximumPitch)
        fieldOfView = clamped(fieldOfView, Self.baseFieldOfView, Self.boostedFieldOfView)

        // Actual heading rate works for keyboard, analog and demo driving.
        // Unsigned drift would turn both ways to the left. A layout-only
        // update must not straighten the wheel or replay an old turn.
        let steeringEnabled = !reduceMotion && !racer.isFalling
        var wheel = previousPose?.steeringWheelAngle ?? 0
        if !steeringEnabled || resetRequired {
            wheel = 0
        } else if step > 0, let last = previousSteeringHeading {
            let turn = angleDifference(normalizedHeading, last)
            let target = clamped(turn / max(1.0 / 120, dt) * 0.18, -0.65, 0.65)
            wheel += (target - wheel) * (1 - exp(-step * 14))
        }
        previousSteeringHeading = steeringEnabled ? normalizedHeading : nil
        let needle = Double.pi * 0.75 - clamped(speed / 600, 0, 1) * .pi * 1.5

        // During a fall the vehicle can descend and tumble below the course.
        // Preserve the horizon and the last supported deck height for the brief
        // recovery instead of sending the driver's view through the floor.
        let elevation = racer.isFalling ? racer.fallOriginElevation : track.elevation(at: position)
        let jump = racer.isFalling ? 0 : clamped(finite(racer.jumpHeight, or: 0), 0, 1)
        let contactHeight: Double
        if racer.isFalling { contactHeight = 0 }
        else if let toast = track.toastSupport(at: position, jumpHeight: jump) { contactHeight = toast.body }
        else if racer.surface == .ruler { contactHeight = HouseholdScale.world(meters: KitchenLayout.rulerContactHeight) }
        else if racer.surface == .toast { contactHeight = HouseholdScale.world(meters: KitchenLayout.toastContactHeight) }
        else { contactHeight = 0 }
        let jumpHeight = jump * 0.65
        let fallbackHeight = previousPose?.worldPosition.y ?? Self.eyeHeight
        let height = finite(elevation / HouseholdScale.coreUnitsPerWorldUnit + contactHeight + jumpHeight + Self.eyeHeight,
                            or: fallbackHeight)
        let forward = SIMD3(cos(normalizedHeading) * cos(pitch), sin(pitch), -sin(normalizedHeading) * cos(pitch))
        let pose = RaceCameraPose(worldPosition: SIMD3(position.x / HouseholdScale.coreUnitsPerWorldUnit, height,
                                                      -position.y / HouseholdScale.coreUnitsPerWorldUnit),
                                  worldForward: forward, heading: normalizedHeading, pitch: pitch,
                                  fieldOfViewInDegrees: fieldOfView,
                                  steeringWheelAngle: wheel, speedNeedleAngle: needle)
        lastRacerID = racer.id
        lastTrackID = track.id
        lastRecoveryCount = recoveryCount
        wasFalling = racer.isFalling
        previousPose = pose
        return pose
    }

    private func terrainPitch(at position: TMVector, heading: Double, track: BreakfastTrack) -> Double {
        // Sampling ahead and behind can straddle a deck edge and mistake its
        // drop for a ramp. The active surface's analytic derivative preserves
        // the real slope and naturally returns to level after a ramp.
        guard let zone = track.elevationZones.reversed().first(where: { $0.contains(position) }),
              zone.size.x.isFinite, zone.size.x > 0 else { return 0 }
        let slope = (zone.endHeight - zone.startHeight) / zone.size.x * cos(heading - zone.rotation)
        guard slope.isFinite else { return 0 }
        return clamped(atan(slope) * 0.75, -Self.maximumPitch, Self.maximumPitch)
    }

    private func finite(_ value: Double, or fallback: Double) -> Double {
        value.isFinite ? value : fallback
    }
}
