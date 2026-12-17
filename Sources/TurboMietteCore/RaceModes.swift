public enum RaceMode: String, CaseIterable, Sendable {
    case championship, houseCup, timeTrial, freeLaps, promenadeCup, sprint

    public var itinerary: [BreakfastTrack] {
        switch self {
        case .houseCup: BreakfastTrack.houseCircuits
        case .promenadeCup: BreakfastTrack.outdoorCircuits
        default: []
        }
    }

    public var isCircuitCup: Bool { self == .houseCup || self == .promenadeCup }
    public var cupTitle: String { self == .promenadeCup ? "Coupe en promenade" : "Coupe de la maison" }
    public var awardsCup: Bool { self == .championship || isCircuitCup }
}

public struct GhostPose: Codable, Equatable, Sendable {
    public let position: TMVector
    public let heading: Double
    public let jumpHeight: Double
}

public struct RaceGhost: Codable, Sendable {
    struct Frame: Codable, Sendable {
        let time: Double
        let pose: GhostPose?
        let recovery: Int
    }

    public let key: String
    public let finishTime: Double
    public let splits: [Double]
    let frames: [Frame]

    public static func storageKey(trackID: String, driverID: String, difficulty: RaceDifficulty) -> String {
        storageKey(trackID, driverID, difficulty, version: TimeTrialAttempt.rulesVersion(for: trackID))
    }

    public static func previousStorageKey(trackID: String, driverID: String, difficulty: RaceDifficulty) -> String {
        storageKey(trackID, driverID, difficulty, version: TimeTrialAttempt.rulesVersion(for: trackID) - 1)
    }

    private static func storageKey(_ trackID: String, _ driverID: String, _ difficulty: RaceDifficulty, version: Int) -> String {
        "turbo-miette.ghost.v\(version).\(trackID).\(driverID).\(difficulty.rawValue)"
    }

    public func isCompatible(with other: RaceGhost) -> Bool {
        valid(for: other.key, splitCount: other.splits.count)
    }

    public func valid(for key: String, splitCount: Int) -> Bool {
        // Bound imported values before conversion to milliseconds, Float transforms
        // or angle arithmetic. The largest scene is under 4,000 simulation units.
        guard self.key == key, finishTime.isFinite, finishTime > 0, finishTime <= 86400, splits.count == splitCount,
              splits.last == finishTime, frames.count >= 2, frames.count <= GhostRecorder.capacity,
              frames.first?.time == 0, frames.last?.time == finishTime, frames.first?.recovery == 0,
              frames.first?.pose != nil, frames.last?.pose != nil else { return false }
        var previousTime = -1.0
        for split in splits {
            guard split.isFinite, split >= previousTime, split > 0 else { return false }
            previousTime = split
        }
        previousTime = -1
        var previousRecovery = 0
        for frame in frames {
            guard frame.time.isFinite, frame.time > previousTime,
                  (previousRecovery...120000).contains(frame.recovery) else { return false }
            previousRecovery = frame.recovery
            if let pose = frame.pose {
                guard abs(pose.position.x) <= 8192, abs(pose.position.y) <= 8192,
                      abs(pose.heading) <= .pi, (0...1).contains(pose.jumpHeight) else { return false }
            }
            previousTime = frame.time
        }
        return true
    }

    public func pose(at time: Double) -> GhostPose? {
        guard time.isFinite, time >= 0, time <= finishTime, !frames.isEmpty else { return nil }
        var low = 0, high = frames.count - 1
        while low < high {
            let middle = (low + high + 1) / 2
            if frames[middle].time <= time { low = middle } else { high = middle - 1 }
        }
        let start = frames[low]
        guard let a = start.pose else { return nil }
        guard low + 1 < frames.count else { return a }
        let end = frames[low + 1]
        // A recovery is a teleport. Hold the starting pose until its disappearance.
        guard let b = end.pose, start.recovery == end.recovery else { return a }
        let t = (time - start.time) / (end.time - start.time)
        return GhostPose(position: a.position + (b.position - a.position) * t,
                         heading: a.heading + angleDifference(b.heading, a.heading) * t,
                         jumpHeight: a.jumpHeight + (b.jumpHeight - a.jumpHeight) * t)
    }
}

/// Samples at 15 Hz. Long attempts become coarser without growing the save indefinitely.
struct GhostRecorder {
    static let capacity = 8192
    private var frames: [RaceGhost.Frame] = []
    private var tick = 0
    private var stride = 8
    private(set) var splits: [Double] = []

    mutating func record(_ racer: RacerState, time: Double, recovery: Int, hidden: Bool, splitCount: Int, finish: Bool = false) {
        while splits.count < splitCount { splits.append(time) }
        let visibilityChanged = frames.last.map { ($0.pose == nil) != hidden || $0.recovery != recovery } ?? false
        defer { tick += 1 }
        guard tick % stride == 0 || finish || visibilityChanged else { return }
        if frames.count >= Self.capacity {
            frames = frames.enumerated().compactMap { $0.offset.isMultiple(of: 2) ? $0.element : nil }
            stride = min(stride * 2, 1 << 20)
        }
        let pose = hidden ? nil : GhostPose(position: racer.position, heading: racer.heading, jumpHeight: racer.jumpHeight)
        frames.append(.init(time: time, pose: pose, recovery: recovery))
    }

    func result(key: String, time: Double) -> RaceGhost {
        RaceGhost(key: key, finishTime: time, splits: splits, frames: frames)
    }
}

extension RacerState {
    /// Braking through a deliberate slide arms a charge. Regaining grip after releasing
    /// the brake banks it. Sliding through oil, a jump, or a collision cannot arm it.
    mutating func updateDriftReward(_ input: RaceInput, dt: Double, recovering: Bool) -> Double {
        driftLockout = max(0, driftLockout - dt)
        guard !recovering, driftLockout == 0, speed > 72, jumpHeight == 0,
              !surface.slippery, surface != .jam else {
            driftChargeTime = 0
            driftExitTime = 0
            return 0
        }
        if input.brake {
            let sign = input.steering.sign == .minus ? -1.0 : 1.0
            if driftExitTime > 0 || sign != driftDirection { driftChargeTime = 0 }
            driftDirection = sign
            driftExitTime = 0
            if abs(input.steering) >= 0.33 && drift >= 0.19 { driftChargeTime += dt }
            else if !driftChargeReady { driftChargeTime = 0 }
            return 0
        }
        guard driftChargeReady else { driftChargeTime = 0; return 0 }
        driftExitTime += dt
        if drift < 0.28 && driftExitTime <= 0.42 {
            driftChargeTime = 0
            driftExitTime = 0
            driftLockout = 1.0
            let previous = boostCharge
            boostCharge = min(1, previous + 0.15)
            return boostCharge - previous
        }
        if driftExitTime > 0.42 { driftChargeTime = 0; driftExitTime = 0 }
        return 0
    }
}


struct RaceReentryMark: Sendable {
    let position: TMVector
    let time: Double
}

/// Both renderers sample this animation from the simulation clock, including after a pause.
public struct RaceRecoveryVisual: Sendable {
    public fileprivate(set) var modelScale = 1.0
    public fileprivate(set) var lift = 0.0
    public fileprivate(set) var roll = 0.0
    public fileprivate(set) var markerCenter: TMVector?
    public fileprivate(set) var markerScale = 1.0
}

extension RacerState {
    public func recoveryVisual(at time: Double, reduceMotion: Bool) -> RaceRecoveryVisual {
        var visual = RaceRecoveryVisual()
        if isFalling {
            // The ring closes at the lip while the car drops. Rotation starts at impact.
            let shrink = min(1, fallTime / 0.48)
            if !reduceMotion {
                visual.modelScale = 1 - 0.78 * shrink * shrink
                visual.roll = min(fallTime, 0.65) * 4
                visual.markerScale = 1.25 - 0.7 * shrink
            }
            if fallTime < 0.48 { visual.markerCenter = position }
        } else if let mark = reentryMark, !isEliminated {
            let age = time - mark.time
            guard age >= 0 && age < 0.65 else { return visual }
            visual.markerCenter = mark.position
            if !reduceMotion {
                let t = min(1, age / 0.32)
                let ease = t * t * (3 - 2 * t)
                visual.modelScale = 0.34 + 0.66 * ease
                visual.lift = 0.18 * (1 - ease)
                visual.markerScale = 0.72 + 0.58 * age / 0.65
            }
        }
        return visual
    }
}
