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
    // Keep the original camera and racer rows in place. Recovery visuals follow the last car.
    static let frame = UnsafeMutablePointer<Double>.allocate(capacity: 26 + (19 + 7 + 1) * 4)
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
        let surface = track.surface(at: p)
        let contact = surface == .ruler ? KitchenLayout.rulerContactHeight : (surface == .toast ? KitchenLayout.toastContactHeight : 0)
        return track.elevation(at: p) / 100 + HouseholdScale.world(meters: contact)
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

    init(_ driver: Driver) {
        id = driver.id; name = driver.name; vehicleName = driver.vehicleName
        title = driver.title; quote = driver.quote; bio = driver.bio
        let hex = String(driver.colorHex, radix: 16)
        color = "#" + String(repeating: "0", count: 6 - hex.count) + hex
    }
}

private struct BrowserTrack: Encodable {
    let id, name, subtitle: String
    let size, finish: TMVector
    let laps: Int
    let route, checkpoints: [TMVector]

    init(_ track: BreakfastTrack) {
        id = track.id; name = track.name; subtitle = track.subtitle
        size = track.size; finish = track.finishLine.center; laps = track.lapsToFinish
        route = track.route; checkpoints = track.checkpoints.map(\.center)
    }
}

private struct BrowserCatalog: Encodable {
    let modes = RaceMode.allCases.map(\.rawValue)
    let cups = Dictionary(uniqueKeysWithValues: RaceMode.allCases.filter(\.isCircuitCup).map {
        ($0.rawValue, $0.itinerary.map(\.id))
    })
    let tracks: [BrowserTrack]
    let drivers: [BrowserDriver]
}

@MainActor @_cdecl("tm_catalog")
func catalog() -> UnsafeMutablePointer<UInt8>? {
    Session.encode(BrowserCatalog(tracks: Session.tracks.map(BrowserTrack.init), drivers: Driver.roster.map(BrowserDriver.init)))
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
private func consumeGhost() -> RaceGhost? {
    guard let buffer = Session.input else { return nil }
    defer { _ = inputBuffer(0) }
    return try? JSONDecoder().decode(RaceGhost.self, from: Data(bytes: buffer, count: Session.inputCount))
}

// Called synchronously inside an IndexedDB transaction. Never consult or mutate the
// current race here: the player may already have started a different trial.
@MainActor @_cdecl("tm_valid_ghost")
func validGhost(_ splitCount: Int32) -> Int32 {
    guard let ghost = consumeGhost() else { return 0 }
    // The host checks the storage key against the new record.
    return ghost.valid(for: ghost.key, splitCount: Int(splitCount)) ? 1 : 0
}

@MainActor @_cdecl("tm_start")
func start(_ track: Int32, _ driver: Int32, _ difficulty: Int32, _ mode: Int32, _ seed: UInt32) -> Int32 {
    guard Session.tracks.indices.contains(Int(track)), Driver.roster.indices.contains(Int(driver)),
          RaceMode.allCases.indices.contains(Int(mode)) else { return 0 }
    let ghost = consumeGhost()
    Session.cockpit.reset()
    Session.engine = RaceEngine(player: Driver.roster[Int(driver)], difficulty: difficulty == 0 ? .picnic : .spicy,
                               seed: UInt64(seed), track: Session.tracks[Int(track)], mode: RaceMode.allCases[Int(mode)], ghost: ghost)
    return 1
}

@MainActor @_cdecl("tm_next")
func next() {
    Session.engine?.startNextRound()
    Session.cockpit.reset()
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
    let track, mode: String
    let racerIDs: [String]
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
    return Session.encode(BrowserRaceInfo(track: engine.track.id, mode: engine.mode.rawValue,
        racerIDs: engine.racers.map(\.id), scores: engine.scores, results: results, standings: standings,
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
func frameCount() -> Int32 { Int32(26 + (Session.engine?.racers.count ?? 0) * (19 + 7 + 1)) }

@MainActor @_cdecl("tm_step")
func step(_ dt: Double, _ steering: Double, _ brake: Int32, _ boost: Int32,
          _ aspectRatio: Double, _ reduceMotion: Int32, _ demo: Int32) -> UnsafeMutablePointer<Double>? {
    guard let e = Session.engine, let playerID = e.racers.first?.id else { return nil }
    let aspect = aspectRatio.isFinite && aspectRatio > 0 ? aspectRatio : 1.65
    let viewportHeight = aspect < 1.1 ? 1150.0 : 840.0
    e.viewportSize = RaceCameraFraming.viewport(height: viewportHeight, aspectRatio: aspect)
    if demo != 0 { e.updateDemo(dt: dt) }
    else { e.update(dt: dt, input: RaceInput(steering: steering, brake: brake != 0, boost: boost != 0)) }
    guard let p = e.player else { return nil }
    let pose = Session.cockpit.update(racer: p, track: e.track, dt: dt, reduceMotion: reduceMotion != 0, recoveryCount: e.recoveryCount(for: playerID))
    let phases = Session.phases
    let out = Session.frame
    out[0] = Double(phases.firstIndex(of: e.phase) ?? 0)
    out[1] = e.phaseTime
    out[2] = e.roundTime
    out[3] = Double(e.roundNumber)
    out[4] = e.cameraCenter.x
    out[5] = e.cameraCenter.y
    out[6] = (p.isFalling ? p.fallOriginElevation : e.track.elevation(at: p.position)) / 100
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
    out[19] = ghost.map { Session.elevation($0.position, track: e.track) + $0.jumpHeight * 0.65 } ?? 0
    var events = 0
    for event in e.drainEvents() where event.racerID == nil || event.racerID == playerID {
        switch event.kind {
        case .boost: events |= 1
        case .collision: events |= 2
        case .jump: events |= 4
        case .fall: events |= 8
        case .driftReward: events |= 16
        case .finishedRacer: events |= 32
        case .raceStarted: events |= 64
        default: break
        }
    }
    out[20] = Double(events)
    out[21] = Double(e.racers.count)
    out[22] = Double(e.track.checkpoints.count)
    out[23] = Double(e.lapsToFinish)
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
        let ahead = TMVector(x: cos(racer.heading), y: sin(racer.heading)) * 12
        let slope = e.track.elevation(at: racer.position + ahead) - e.track.elevation(at: racer.position - ahead)
        f[16] = abs(slope) < 60 && !racer.isFalling ? atan2(slope, 24) : 0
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
    let soundIndex = 24 + 27 * e.racers.count
    out[soundIndex] = tires.cutoff
    out[soundIndex + 1] = tires.volume
    return out
}
