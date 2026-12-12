/// Gate geometry for the stage layout in its base scene.
public struct SeasonGate: Codable, Equatable, Sendable {
    public let x, y, z, dx, dy, width: Double
    // Presentation only. Older catalogues omit this field. Replay signatures
    // continue to depend exclusively on the physical crossing plane.
    public let approach: GateApproach?

    public init(_ gate: CheckpointGate, track: BreakfastTrack) {
        x = gate.center.x
        y = gate.center.y
        z = track.elevation(at: gate.center)
        dx = gate.forward.x
        dy = gate.forward.y
        width = gate.width
        approach = track.gateApproach(gate)
    }
}

public struct SeasonStage: Identifiable, Codable, Equatable, Sendable {
    public let id, trackID, title, brief: String
    public let laps: Int
    public let route: [TMVector]
    public let gateGeometry: [SeasonGate]
    public let signature: String

    // Only the canonical layouts below become playable. A decoded presentation
    // payload cannot inject arbitrary gate geometry into the simulation.
    public var track: BreakfastTrack {
        switch id {
        case "seau-express": return Self.square
        case "grand-detour": return Self.forest
        default: return Self.garden
        }
    }

    public init(from decoder: Decoder) throws {
        let data = try decoder.container(keyedBy: CodingKeys.self)
        let id = try data.decode(String.self, forKey: .id)
        let signature = try data.decode(String.self, forKey: .signature)
        guard let stage = SeasonChampionship.current.stages.first(where: { $0.id == id && $0.signature == signature }) else {
            throw DecodingError.dataCorruptedError(forKey: .signature, in: data, debugDescription: "Unknown season layout")
        }
        self = stage
    }

    fileprivate init(_ course: BreakfastTrack) {
        id = course.specialStageID!
        trackID = course.id
        title = course.name
        brief = course.subtitle
        laps = course.lapsToFinish
        route = course.route
        gateGeometry = (course.checkpoints + [course.finishLine]).map { SeasonGate($0, track: course) }
        // FNV-1a on quantized course coordinates. This is a layout fingerprint
        // for replay compatibility, not a credential or a proof of performance.
        let values = route.flatMap { [$0.x, $0.y] } + gateGeometry.flatMap { [$0.x, $0.y, $0.z, $0.dx, $0.dy, $0.width] }
        let geometry = values.map { String(Int(($0 * 10000).rounded())) }.joined(separator: ",")
        let bytes = "1|\(id)|\(trackID)|\(laps)|\(geometry)".utf8
        signature = String(bytes.reduce(UInt64(14695981039346656037)) { ($0 ^ UInt64($1)) &* 1099511628211 }, radix: 16)
    }

    fileprivate static let square = build("seau-express", .sandboxSquare,
        "Seau express", "En sens inverse sur la planche, coupe entre le moule et le râteau.",
        [(0.78,1.98), (0.47,1.98), (0.30,1.74), (0.34,1.25), (0.62,1.02), (0.98,0.95),
         (1.23,0.84), (1.43,0.50), (1.68,0.34), (2.19,0.33), (2.60,0.41), (2.82,0.70),
         (2.83,1.03), (2.62,1.28), (2.18,1.31), (1.91,1.44), (1.81,1.78), (1.60,1.98), (1.14,1.98)],
        gates: [4, 10, 13])

    fileprivate static let forest = build("grand-detour", .forestPicnic,
        "Le grand détour", "Longe la clairière, puis resserre ta trajectoire entre la nappe et le panier.",
        [(3.15,0.85), (3.15,1.21), (3.19,1.73), (2.97,2.10), (2.52,2.18), (2.05,2.18),
         (1.72,2.18), (1.28,2.10), (0.65,2.23), (0.40,2.10), (0.31,1.81), (0.39,1.32),
         (0.62,0.85), (0.82,0.58), (1.11,0.48), (1.40,0.74), (1.80,0.89), (2.10,0.95),
         (2.42,0.78), (2.68,0.46), (2.96,0.36), (3.15,0.54)], gates: [2, 8, 15])

    fileprivate static let garden = build("etoile-polaire", .christmasGarden,
        "Étoile polaire", "Contourne le sapin par la glace et enchaîne les virages devant les cadeaux.",
        [(1.00,2.36), (1.54,2.36), (1.95,2.36), (2.43,2.35), (2.87,2.24), (3.04,2.01),
         (2.97,1.75), (2.91,1.35), (2.98,0.97), (2.93,0.62), (2.66,0.35), (2.31,0.34),
         (2.01,0.60), (1.89,0.92), (1.66,1.00), (1.39,0.95), (1.07,0.62), (0.83,0.45),
         (0.55,0.53), (0.34,0.81), (0.31,1.28), (0.33,1.89), (0.53,2.26), (0.72,2.36)],
        gates: [7, 14, 20])

    private static func build(_ id: String, _ base: BreakfastTrack, _ title: String, _ brief: String,
                              _ points: [(Double, Double)], gates: [Int]) -> BreakfastTrack {
        let path = points.map { HouseholdScale.point(x: $0.0, y: $0.1) }
        let checkpoints = gates.map { i in
            CheckpointGate(center: (path[i] + path[i + 1]) / 2, forward: path[i + 1] - path[i],
                           width: HouseholdScale.core(meters: 0.42))
        }
        var result = BreakfastTrack(id: base.id, name: title, subtitle: brief, size: base.size,
            route: path, roadWidth: base.roadWidth, obstacles: base.obstacles, hazards: base.hazards,
            gaps: base.gaps, lapsToFinish: 2, elevationZones: base.elevationZones, checkpoints: checkpoints,
            finishLine: CheckpointGate(center: path[0], forward: path[1] - path[0], width: HouseholdScale.core(meters: 0.48)),
            ground: base.ground, boundary: base.boundary)
        result.specialStageID = id
        return result
    }
}

public struct SeasonChampionship: Codable, Equatable, Identifiable, Sendable {
    public let id, title, brief: String
    public let points: [Int]
    public let stages: [SeasonStage]

    public static let current = SeasonChampionship(id: "flocons-01", title: "La coupe des flocons",
        brief: "Trois tracés de deux tours. 5, 3, 2 ou 1 point à l’arrivée, 0 hors délai. La dernière manche départage les ex æquo.",
        points: [5, 3, 2, 1], stages: [.init(SeasonStage.square), .init(SeasonStage.forest), .init(SeasonStage.garden)])
}

public struct SeasonStatus: Codable, Equatable, Sendable {
    public let seasonID, stageID: String
    public let index: Int
    public let standalone: Bool
    public let signature: String

    init(index: Int, standalone: Bool) {
        let season = SeasonChampionship.current
        let stage = season.stages[index]
        self.seasonID = season.id
        self.stageID = stage.id
        self.index = index
        self.standalone = standalone
        self.signature = stage.signature
    }
}

public struct SeasonResult: Codable, Equatable, Sendable {
    public let stageID: String
    public let points: [String: Int]
    /// Finishers only, in official order. A non-finisher scores zero.
    public let order: [String]
}

/// A tighter performance envelope is shared by humans and rivals in these
/// exhibition events. The original top-speed and handling trade-off remains.
enum SeasonHandling {
    static func speed(_ driver: Driver) -> Double { 1 + (driver.speed - 1) * 0.18 }
    static func grip(_ driver: Driver) -> Double { 1 + (driver.grip - 1) * 0.35 }
}

struct SeasonTactics {
    let style: GrandPrixStyle
    let finalSector: Bool
    let threatened: Bool
    let chasing: Bool

    init(racer: RacerState, rivals: [RacerState], track: BreakfastTrack) {
        style = GrandPrixStyle(driverID: racer.driver.id)
        finalSector = racer.completedLaps + 1 == track.lapsToFinish && racer.passedCheckpoints == track.checkpoints.count
        // Check real proximity in addition to the score to avoid reacting to a
        // car on the far side of the next hairpin or a car a full lap down.
        var behind = false, inFront = false
        for other in rivals where other.id != racer.id && !other.isFalling && !other.isFinished && !other.isEliminated {
            let gap = other.progress - racer.progress
            guard abs(gap) < 400, other.position.distance(to: racer.position) < 350 else { continue }
            if gap < 0 { behind = true }
            if gap > 0 { inFront = true }
        }
        threatened = behind
        chasing = inFront
    }

    func input(for racer: RacerState, time: Double, steering: Double, clear: Bool,
               straightAhead: Bool, difficulty: RaceDifficulty) -> RaceInput {
        let turn = abs(steering)
        let gentle = difficulty == .picnic
        let pace = turn > 0.78 ? (style == .defend ? 0.67 : 0.74) : 1.0
        guard clear, straightAhead, turn < 0.22, !racer.surface.slippery else {
            return RaceInput(steering: steering, throttle: pace)
        }
        let attack: Bool
        let reserve: Double
        switch style {
        case .sprint:
            // Win the launch, then bank enough for another sustained burst.
            attack = time > 0.6 && (!gentle || racer.completedLaps == 0)
            reserve = 0.80
        case .defend:
            // Only spend a reserve to hold off a nearby challenger.
            attack = threatened && time > 3 && (!gentle || racer.completedLaps > 0)
            reserve = 0.52
        case .cut:
            // Accelerate out of corners after passing the first gate.
            attack = chasing && racer.passedCheckpoints > 0
            reserve = gentle ? 0.90 : 0.66
        }
        let charge = finalSector ? RacerState.boostStartCharge : reserve
        let boost = racer.isBoosting || ((finalSector || attack) && racer.boostCharge > charge)
        return RaceInput(steering: steering, throttle: pace, boost: boost)
    }
}
