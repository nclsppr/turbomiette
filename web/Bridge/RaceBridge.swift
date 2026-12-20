#if os(WASI)
import FoundationEssentials
import WASILibc
#else
import Foundation
#endif
import TurboMietteCore

// Single-threaded WASI reactor. The host owns the frame loop and all rendering.
@main
struct RaceBridge {
    static func main() {
        #if !os(WASI)
        if CommandLine.arguments.contains("--replay") { Replay.verify() }
        #endif
    }
}

@MainActor
private enum Session {
    static let tracks = BreakfastTrack.allCircuits
    static let phases: [RacePhase] = [.countdown, .racing, .finishing, .roundOver, .finished]
    static var engine: RaceEngine?
    static var cockpit = RaceCockpitCamera()
    static var sharedHeight = 0.0
    static let surfaces = SurfaceKind.allCases
    // Keep prior offsets for cached clients. Recharge bonuses follow all chassis pairs.
    static let frame = UnsafeMutablePointer<Double>.allocate(capacity: frameSize(4))
    static func frameSize(_ racers: Int) -> Int { 24 + 27 * racers + 17 + 2 * racers + 4 + 3 * racers }
    static func resetCamera() {
        cockpit.reset()
        sharedHeight = 0
    }
    static var json: UnsafeMutablePointer<UInt8>?
    static var jsonCount = 0
    static var input: UnsafeMutablePointer<UInt8>?
    static var inputCount = 0

    static func output(_ data: Data?) -> UnsafeMutablePointer<UInt8>? {
        json?.deallocate()
        json = nil
        jsonCount = data?.count ?? 0
        guard let data, !data.isEmpty else { return nil }
        let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: data.count)
        data.copyBytes(to: buffer, count: data.count)
        json = buffer
        return buffer
    }
    static func encode(_ value: some Encodable) -> UnsafeMutablePointer<UInt8>? {
        output(try? JSONEncoder().encode(value))
    }

    static func elevation(_ p: TMVector, track: BreakfastTrack) -> Double {
        track.renderedFloorHeight(at: p)
    }
}

@MainActor @_cdecl("tm_json_length")
func jsonLength() -> Int32 { Int32(Session.jsonCount) }

@MainActor @_cdecl("tm_input_buffer")
func inputBuffer(_ length: Int32) -> UnsafeMutablePointer<UInt8>? {
    Session.input?.deallocate()
    Session.input = nil
    Session.inputCount = 0
    guard length > 0, length <= 4 * 1024 * 1024 else { return nil }
    Session.inputCount = Int(length)
    Session.input = .allocate(capacity: Int(length))
    return Session.input
}

private struct BrowserDriver: Encodable {
    let id, name, vehicleName, title, quote, bio, color: String

    let factoryPaint: UInt32
    let speed, grip: Double

    init(_ driver: Driver) {
        factoryPaint = driver.factoryPaint
        speed = driver.speed; grip = driver.grip
        id = driver.id; name = driver.name; vehicleName = driver.vehicleName
        title = driver.title; quote = driver.quote; bio = driver.bio
        let hex = String(driver.colorHex, radix: 16)
        color = "#" + String(repeating: "0", count: 6 - hex.count) + hex
    }
}

private struct BrowserProp: Encodable {
    let id, kind: String
    let x, y, z, width, depth, rotation: Double
    let ellipse: Bool

    init(_ obstacle: TrackObstacle, on track: BreakfastTrack) {
        id = obstacle.id
        kind = obstacle.kind.rawValue
        x = obstacle.center.x; y = obstacle.center.y
        z = track.elevation(at: obstacle.center)
        width = obstacle.size.x; depth = obstacle.size.y
        rotation = obstacle.rotation
        ellipse = obstacle.footprint == .ellipse
    }
}

private struct CardMove: Encodable {
    let from, to: TMVector
}

// Both course palettes reserve ink 2 for paper and 1 for tabs. Ink 0
// is green on classic cards and cobalt on special-stage chevrons.
private struct BrowserArtwork {
    let track: BreakfastTrack
    var quads: [Float] = []

    mutating func append(_ vertices: [SIMD3<Float>], ink: Float) {
        quads.append(ink)
        for v in vertices {
            quads.append(v.x)
            quads.append(v.y)
            quads.append(v.z)
        }
    }

    mutating func appendCard(_ card: RaceCard) {
        card.forEachPatch { points, layer in
            let ink: Float = switch layer {
            case .chevron: 0
            case .tab: 1
            case .paper: 2
            }
            append(points.map { track.decorationVertex($0, lift: layer.lift) }, ink: ink)
        }
        card.forEachOutdoorPrint(on: track) { append($0, ink: 0) }
    }
}

private struct BrowserTrack: Encodable {
    // Garage maps only. Special stages reuse these same surfaces.
    struct MapSurface: Encodable {
        let kind: String
        let center, size: TMVector
        let rotation: Double
    }
    let mapSurfaces: [MapSurface]
    let props: [BrowserProp]
    let id, name, subtitle: String
    let size, finish: TMVector
    let laps: Int
    let route, checkpoints: [TMVector]
    let gateGeometry: [SeasonGate]
    let cardMoves: [CardMove]
    let cardPrint: [Float]?

    init(_ track: BreakfastTrack) {
        id = track.id; name = track.name; subtitle = track.subtitle
        size = track.size; finish = track.finishLine.center; laps = track.lapsToFinish
        mapSurfaces = track.hazards.map {
            MapSurface(kind: $0.kind.rawValue, center: $0.center, size: $0.size, rotation: $0.rotation)
        }
        props = track.obstacles.map { BrowserProp($0, on: track) }
        gateGeometry = (track.checkpoints + [track.finishLine]).map { SeasonGate($0, track: track) }
        route = track.route; checkpoints = track.checkpoints.map(\.center)
        // The outdoor GLBs lost thin ink strokes during simplification.
        // Rebuild the entire card so stale paper positions never detach
        // from the print. Keep displacements for clients with older JS.
        let outdoor = BreakfastTrack.outdoorCircuits.contains { $0.id == track.id }
        var artwork = BrowserArtwork(track: track)
        var moves: [CardMove] = []
        track.forEachRaceCard { card in
            if outdoor { artwork.appendCard(card) }
            let target = card.local(0, 0)
            if target != card.originalOrigin {
                moves.append(CardMove(from: card.originalOrigin, to: target))
            }
        }
        cardMoves = moves
        cardPrint = artwork.quads.isEmpty ? nil : artwork.quads
    }
}

private struct BrowserCatalog: Encodable {
    struct Paint: Encodable {
        let color: UInt32
        let name: String
    }
    let paints = ToyPaint.allCases.map { Paint(color: $0.rawValue, name: $0.name) }
    let surfaces = SurfaceKind.allCases.map(\.rawValue)
    let modes = RaceMode.allCases.map(\.rawValue) + ["grandPrix", "season", "special"]
    let season = SeasonChampionship.current
    let grandPrix = GrandPrixChapter.all
    let cups = Dictionary(uniqueKeysWithValues: RaceMode.allCases.filter(\.isCircuitCup).map {
        ($0.rawValue, $0.itinerary.map(\.id))
    })
    let minimapLegs = Dictionary(uniqueKeysWithValues:
        (BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track)).map {
            ($0.artworkID, $0.minimapLegs)
        })
    let artworkDescriptions = Dictionary(uniqueKeysWithValues:
        (BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track)).map {
            ($0.artworkID, $0.artworkDescription)
        })
    let tracks: [BrowserTrack]
    let drivers: [BrowserDriver]
}

@MainActor @_cdecl("tm_catalog")
func catalog() -> UnsafeMutablePointer<UInt8>? {
    Session.encode(BrowserCatalog(tracks: Session.tracks.map(BrowserTrack.init), drivers: Driver.roster.map(BrowserDriver.init)))
}

// Send only the active layout, once at course load. Each segment has a
// piece ID, two Y-up centres, and their deltas to the left edge. The
// profile is shared across the full course, including sloping surfaces.
private struct BrowserRouteBorder: Encodable {
    let style: String
    let profile: RouteBorderProfile
    var segments: [Float] = []
    var arrows: [Float]?
}

@MainActor @_cdecl("tm_route_border")
func routeBorder() -> UnsafeMutablePointer<UInt8>? {
    guard let track = Session.engine?.track else { return nil }
    let style = track.borderStyle
    var border = BrowserRouteBorder(style: style.rawValue, profile: style.profile)
    track.forEachRouteBorder { a, b in
        let start = track.decorationVertex(a.center), end = track.decorationVertex(b.center)
        let leftA = track.decorationVertex(a.position(1)) - start
        let leftB = track.decorationVertex(b.position(1)) - end
        border.segments.append(Float(a.piece))
        for v in [start, end, leftA, leftB] {
            border.segments.append(v.x)
            border.segments.append(v.y)
            border.segments.append(v.z)
        }
    }
    // The garage GLB batches its yellow arrows with the old yellow edges.
    if track.id == "garage-workshop" {
        var artwork = BrowserArtwork(track: track)
        track.forEachRouteArrow { points in
            artwork.append(points.map { track.decorationVertex($0, lift: TapeMark.arrow.lift) }, ink: 1)
        }
        border.arrows = artwork.quads
    }
    return Session.encode(border)
}

// Special stages replace the classic cards and direction arrows too.
// Each record is one colour selector followed by four Y-up vertices.
@MainActor @_cdecl("tm_stage_ribbon")
func stageRibbon() -> UnsafeMutablePointer<UInt8>? {
    guard let track = Session.engine?.track, track.specialStageID != nil else { return nil }
    var ribbon = BrowserArtwork(track: track)
    track.forEachRouteArrow { points in
        ribbon.append(points.map { track.decorationVertex($0, lift: TapeMark.arrow.lift) }, ink: 0)
    }
    track.forEachRaceCard { ribbon.appendCard($0) }
    return Session.encode(ribbon.quads)
}

@MainActor @_cdecl("tm_ghost_key")
func ghostKey(_ track: Int32, _ driver: Int32, _ difficulty: Int32) -> UnsafeMutablePointer<UInt8>? {
    guard Session.tracks.indices.contains(Int(track)), Driver.roster.indices.contains(Int(driver)) else { return nil }
    let key = RaceGhost.storageKey(trackID: Session.tracks[Int(track)].id,
                                   driverID: Driver.roster[Int(driver)].id,
                                   difficulty: difficulty == 0 ? .picnic : .spicy)
    return Session.output(Data(key.utf8))
}

@MainActor
private func consumeInput<T: Decodable>(_ type: T.Type) -> T? {
    guard let buffer = Session.input else { return nil }
    defer { _ = inputBuffer(0) }
    return try? JSONDecoder().decode(type, from: Data(bytes: buffer, count: Session.inputCount))
}

// Called synchronously inside an IndexedDB transaction. Never consult or mutate the
// current race here: the player may already have started a different trial.
@MainActor @_cdecl("tm_valid_ghost")
func validGhost(_ splitCount: Int32) -> Int32 {
    guard let ghost = consumeInput(RaceGhost.self) else { return 0 }
    // The host checks the storage key against the new record.
    return ghost.valid(for: ghost.key, splitCount: Int(splitCount)) ? 1 : 0
}

@MainActor @_cdecl("tm_start")
func start(_ track: Int32, _ driver: Int32, _ difficulty: Int32, _ mode: Int32, _ seed: UInt32,
           _ secondSlot: Int32 = 0) -> Int32 {
    let index = Int(mode), extra = RaceMode.allCases.count
    let grandPrix = index == extra, season = index == extra + 1, special = index == extra + 2
    guard Session.tracks.indices.contains(Int(track)), Driver.roster.indices.contains(Int(driver)),
          (0...Driver.roster.count).contains(Int(secondSlot)), (0...extra + 2).contains(index) else { return 0 }
    let raceMode: RaceMode = index >= extra ? .freeLaps : RaceMode.allCases[index]
    guard raceMode != .sprint || secondSlot != 0 else { return 0 }
    guard secondSlot == 0 || (index < extra && raceMode != .timeTrial) else { return 0 }
    let course = Session.tracks[Int(track)]
    let specialStage = special ? SeasonChampionship.current.stages.first(where: { $0.trackID == course.id }) : nil
    guard !special || specialStage != nil else { return 0 }
    let second = secondSlot == 0 ? nil : Driver.roster[Int(secondSlot) - 1]
    let ghost = consumeInput(RaceGhost.self)
    Session.resetCamera()
    Session.engine = RaceEngine(player: Driver.roster[Int(driver)], secondPlayer: second,
                               difficulty: difficulty == 0 ? .picnic : .spicy, seed: UInt64(seed),
                               track: course, mode: raceMode, ghost: ghost, grandPrix: grandPrix,
                               season: season, specialStageID: specialStage?.id)
    return 1
}

// Inspect an external snapshot without replacing the live session.
@MainActor @_cdecl("tm_valid_resume")
func validResume() -> Int32 {
    guard let saved = consumeInput(CupResume.self), RaceEngine(resuming: saved) != nil else { return 0 }
    return 1
}

@MainActor @_cdecl("tm_last_trial")
func lastTrial() -> UnsafeMutablePointer<UInt8>? {
    guard let ghost = Session.engine?.lastTrialGhost else { return Session.output(nil) }
    return Session.encode(ghost)
}

@MainActor @_cdecl("tm_resume")
func resumeCup() -> Int32 {
    guard let saved = consumeInput(CupResume.self), let engine = RaceEngine(resuming: saved) else { return 0 }
    Session.resetCamera()
    Session.engine = engine
    return 1
}

@MainActor @_cdecl("tm_next")
func next() {
    Session.engine?.startNextRound()
    Session.resetCamera()
}

private struct BrowserResult: Encodable {
    let id, name: String
    let rank: Int?
    let finishTime: Double?
    let isDNF: Bool
    let medal: RaceMedal?
    let medalName: String?
}

private struct BrowserStanding: Encodable {
    let id, name: String
    let points: Int
}

private struct BrowserRaceInfo: Encodable {
    let track, mode, difficulty: String
    let racerIDs, driverIDs: [String]
    let duel: Bool
    let grandPrixStatus: GrandPrixStatus?
    let rivalFinish: RivalFinish?
    let sprintTotals: [String: Double]?
    let seasonStatus: SeasonStatus?
    let seasonResults: [SeasonResult]?
    // Encode once in Swift. A JS parse/stringify round trip would truncate 64-bit state.
    let cupResume: String?
    let scores: [String: Int]
    let results: [BrowserResult]
    let standings: [BrowserStanding]
    let laps, round: Int
    let winnerID, roundWinnerID: String?
    let trial: TimeTrialAttempt?
    let referenceTime: Double?
    let improvedRecord: Bool
}

@MainActor @_cdecl("tm_meta")
func metadata() -> UnsafeMutablePointer<UInt8>? {
    guard let engine = Session.engine else { return nil }
    let results = engine.results.map { result in
        let medal = result.medal(on: engine.track.id, mode: engine.mode)
        return BrowserResult(id: result.racerID, name: result.driver.name, rank: result.rank,
                             finishTime: result.finishTime, isDNF: result.isDNF, medal: medal, medalName: medal?.name)
    }
    let standings = engine.standings.map {
        BrowserStanding(id: $0.id, name: $0.driver.name, points: engine.scores[$0.id, default: 0])
    }
    let resume = engine.cupResume.flatMap { try? JSONEncoder().encode($0) }.map { String(decoding: $0, as: UTF8.self) }
    let status = engine.grandPrixStatus
    let season = engine.seasonStatus
    let mode = season.map { $0.standalone ? "special" : "season" } ?? (status == nil ? engine.mode.rawValue : "grandPrix")
    return Session.encode(BrowserRaceInfo(track: engine.track.id, mode: mode,
        difficulty: engine.difficulty.rawValue, racerIDs: engine.racers.map(\.id), driverIDs: engine.racers.map { $0.driver.id },
        duel: engine.racers.contains { $0.playerIndex == 1 }, grandPrixStatus: status,
        rivalFinish: engine.rivalFinish, sprintTotals: engine.mode == .sprint ? engine.sprintTotals : nil,
        seasonStatus: season, seasonResults: season == nil ? nil : engine.seasonResults, cupResume: resume,
        scores: engine.scores, results: results, standings: standings,
        laps: engine.lapsToFinish, round: engine.roundNumber, winnerID: engine.winnerID,
        roundWinnerID: engine.roundWinnerID, trial: engine.completedTrial, referenceTime: engine.referenceTime, improvedRecord: engine.improvedRecord))
}

@MainActor @_cdecl("tm_ghost")
func ghostData() -> UnsafeMutablePointer<UInt8>? {
    guard let ghost = Session.engine?.personalGhost else { return Session.output(nil) }
    return Session.output(try? JSONEncoder().encode(ghost))
}

@_cdecl("tm_boost_start_charge")
func boostStartCharge() -> Double { RacerState.boostStartCharge }

@MainActor @_cdecl("tm_frame_count")
func frameCount() -> Int32 { Int32(Session.frameSize(Session.engine?.racers.count ?? 0)) }

@MainActor @_cdecl("tm_step")
func step(_ dt: Double, _ steering: Double, _ brake: Int32, _ boost: Int32,
          _ aspectRatio: Double, _ reduceMotion: Int32, _ demo: Int32,
          _ secondSteering: Double = 0, _ secondBrake: Int32 = 0, _ secondBoost: Int32 = 0) -> UnsafeMutablePointer<Double>? {
    guard let e = Session.engine, let playerID = e.racers.first?.id else { return nil }
    let aspect = aspectRatio.isFinite && aspectRatio > 0 ? aspectRatio : 1.65
    let baseHeight = aspect < 1.1 ? 1150.0 : 840.0
    let secondID = e.racers.first(where: { $0.playerIndex == 1 })?.id
    e.viewportSize = RaceCameraFraming.viewport(height: max(Session.sharedHeight, baseHeight), aspectRatio: aspect)
    // High refresh rates can draw a physics pose more than once. Advance the
    // cockpit filters only with the car, including after the race clock stops.
    var drivingTime: Double { e.roundTime + (e.phase == .finishing ? e.phaseTime : 0) }
    let previousDrivingTime = drivingTime
    if demo != 0 { e.updateDemo(dt: dt) }
    else {
        e.update(dt: dt, input: RaceInput(steering: steering, brake: brake != 0, boost: boost != 0),
                 secondInput: RaceInput(steering: secondSteering, brake: secondBrake != 0, boost: secondBoost != 0))
    }
    guard let p = e.player else { return nil }
    func elevation(_ car: RacerState) -> Double {
        car.isFalling ? car.fallOriginElevation : e.track.elevation(at: car.position)
    }
    var cameraElevation = elevation(p)
    var viewportHeight = baseHeight
    if secondID != nil {
        let subjects = e.cameraSubjects
        cameraElevation = subjects.reduce(0.0) { $0 + elevation($1) } / Double(max(1, subjects.count))
        let projected = subjects.map {
            RaceCameraFraming.projectedPosition($0.position, elevation: elevation($0), cameraElevation: cameraElevation)
        }
        let required = RaceCameraFraming.requiredHeight(subjects: projected, center: e.cameraCenter,
            aspectRatio: aspect, baseHeight: baseHeight,
            fitLastDriver: RaceCameraFraming.followingLastDriver(subjects))
        viewportHeight = RaceCameraFraming.advance(current: Session.sharedHeight, target: required, dt: dt, reduceMotion: reduceMotion != 0)
        Session.sharedHeight = viewportHeight
    }
    let cockpitStep = e.phase == .racing || e.phase == .finishing ? drivingTime - previousDrivingTime : dt
    let pose = Session.cockpit.update(racer: p, track: e.track, dt: cockpitStep,
                                      reduceMotion: reduceMotion != 0, recoveryCount: e.recoveryCount(for: playerID))
    let phases = Session.phases
    let out = Session.frame
    out[0] = Double(phases.firstIndex(of: e.phase) ?? 0)
    out[1] = e.phaseTime
    out[2] = e.roundTime
    out[3] = Double(e.roundNumber)
    out[4] = e.cameraCenter.x
    out[5] = e.cameraCenter.y
    out[6] = cameraElevation / 100
    out[7] = viewportHeight / 100
    out[8] = pose.worldPosition.x
    out[9] = pose.worldPosition.y
    out[10] = pose.worldPosition.z
    out[11] = pose.worldForward.x
    out[12] = pose.worldForward.y
    out[13] = pose.worldForward.z
    out[14] = pose.fieldOfViewInDegrees
    out[15] = e.checkpointDelta ?? .nan
    let ghost = e.ghostPose
    out[16] = ghost?.position.x ?? .nan
    out[17] = ghost?.position.y ?? 0
    out[18] = ghost?.heading ?? 0
    var events = 0, secondEvents = 0
    var driftGain = 0.0, secondDriftGain = 0.0
    for event in e.drainEvents() {
        let bit: Int
        switch event.kind {
        case .boost: bit = 1
        case .collision: bit = 2
        case .jump: bit = 4
        case .fall: bit = 8
        case .driftReward:
            // A nearly full tank only takes part of the bonus. Frame-to-frame
            // charge differences would also include passive refill or use.
            bit = 16
            if event.racerID == playerID { driftGain += event.intensity }
            if let secondID, event.racerID == secondID { secondDriftGain += event.intensity }
        case .finishedRacer: bit = 32
        case .raceStarted: bit = 64
        default: continue
        }
        if event.racerID == nil || event.racerID == playerID { events |= bit }
        if let secondID, event.racerID == secondID { secondEvents |= bit }
    }
    out[20] = Double(events)
    out[21] = Double(e.racers.count)
    out[22] = Double(e.gateCount)
    out[23] = Double(e.lapsToFinish)
    let soundIndex = 24 + 27 * e.racers.count
    let ghostAngles = soundIndex + 17 + 2 * e.racers.count
    out[ghostAngles + 2] = driftGain
    out[ghostAngles + 3] = secondDriftGain
    if let ghost {
        let forward = TMVector(x: cos(ghost.heading), y: sin(ghost.heading))
        let plane = e.track.tirePlane(at: ghost.position, forward: forward)
        let chassis = e.track.chassisPose(at: ghost.position, forward: forward, plane: plane, jumpHeight: ghost.jumpHeight)
        out[19] = Session.elevation(ghost.position, track: e.track) + ghost.jumpHeight * 0.65 + chassis.lift
        out[ghostAngles] = chassis.pitch
        out[ghostAngles + 1] = chassis.bank
    } else {
        out[19] = 0
        out[ghostAngles] = 0
        out[ghostAngles + 1] = 0
    }
    out[soundIndex + 15] = .nan
    out[soundIndex + 16] = .nan
    for (index, racer) in e.racers.enumerated() {
        let f = out.advanced(by: 24 + 19 * index)
        f[0] = racer.position.x
        f[1] = racer.position.y
        f[2] = racer.isFalling ? racer.fallOriginElevation / 100 - racer.fallTime * racer.fallTime * 5.5 : Session.elevation(racer.position, track: e.track) + racer.jumpHeight * 0.65
        f[3] = racer.heading
        f[4] = racer.speed
        f[5] = racer.drift
        f[6] = racer.boostCharge
        f[7] = racer.isBoosting ? 1 : 0
        f[8] = Double(racer.completedLaps)
        f[9] = Double(racer.passedCheckpoints)
        f[10] = racer.missedCheckpoint ? 1 : 0
        f[11] = racer.isFalling ? 1 : 0
        f[12] = racer.isEliminated ? 1 : 0
        f[13] = racer.isFinished ? 1 : 0
        f[14] = e.recoveryTimeRemaining(for: racer.id)
        f[15] = racer.driftChargeReady ? 1 : 0
        let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
        if let seat = racer.playerIndex {
            let rear = e.track.rearTireSurfaces(at: racer.position, forward: forward)
            // A negative index means a wheel over a gap. No particles there.
            let slot = soundIndex + 13 + 2 * seat
            out[slot] = Double(rear.left.flatMap { Session.surfaces.firstIndex(of: $0) } ?? -1)
            out[slot + 1] = Double(rear.right.flatMap { Session.surfaces.firstIndex(of: $0) } ?? -1)
        }
        let plane = e.track.tirePlane(at: racer.position, forward: forward)
        let planeIndex = soundIndex + 17 + 2 * index
        out[planeIndex] = racer.isFalling ? 0 : plane.pitch
        out[planeIndex + 1] = racer.isFalling ? 0 : plane.bank
        let chassis = racer.isFalling ? (lift: 0.0, pitch: 0.0, bank: 0.0)
            : e.track.chassisPose(at: racer.position, forward: forward, plane: plane, jumpHeight: racer.jumpHeight)
        f[16] = chassis.pitch
        let chassisIndex = ghostAngles + 4 + 2 * index
        out[chassisIndex] = chassis.lift
        out[chassisIndex + 1] = chassis.bank
        out[ghostAngles + 4 + 2 * e.racers.count + index] = Double(racer.rechargeBonus.rawValue)
        f[17] = racer.progress
        f[18] = racer.jumpHeight
        let visual = racer.recoveryVisual(at: e.roundTime, reduceMotion: reduceMotion != 0)
        let v = out.advanced(by: 24 + 19 * e.racers.count + 7 * index)
        v[0] = visual.modelScale
        v[1] = visual.lift
        v[2] = visual.roll
        v[3] = visual.markerCenter.map { $0.x / 100 } ?? .nan
        v[4] = visual.markerCenter.map { (racer.isFalling ? racer.fallOriginElevation / 100 : Session.elevation($0, track: e.track)) + 0.012 } ?? 0
        v[5] = visual.markerCenter.map { -$0.y / 100 } ?? 0
        v[6] = visual.markerScale
        out[24 + 26 * e.racers.count + index] = Double(racer.turboState(during: e.phase).rawValue)
    }
    let tires = TireSound(racer: p, track: e.track, phase: e.phase)
    out[soundIndex] = tires.cutoff
    out[soundIndex + 1] = tires.volume
    if secondID != nil {
        let other = TireSound(racer: e.racers[1], track: e.track, phase: e.phase)
        out[soundIndex + 2] = other.cutoff
        out[soundIndex + 3] = other.volume
    } else {
        out[soundIndex + 2] = 400
        out[soundIndex + 3] = 0
    }
    out[soundIndex + 4] = Double(secondEvents)
    out[soundIndex + 8] = .nan
    out[soundIndex + 10] = 0
    for index in 0..<(secondID == nil ? 1 : 2) {
        let car = e.racers[index]
        let guidance = e.gateGuidance(for: car)
        let direction = guidance.target - car.position
        out[soundIndex + 9 + index] = guidance.returning ? 1 : 0
        out[soundIndex + 5 + index] = atan2(direction.y, direction.x)
        var material = car.surface
        if material == .table, e.track.id == "unicorn-bedroom", UnicornBedroomLayout.bed.contains(car.position) {
            material = .cloth
        }
        out[soundIndex + 7 + index] = Double(Session.surfaces.firstIndex(of: material) ?? 0)
    }
    // Append after both players' guidance so older clients keep their offsets.
    out[soundIndex + 11] = pose.steeringWheelAngle
    out[soundIndex + 12] = pose.speedNeedleAngle
    return out
}
