import Foundation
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
    static let tracks: [BreakfastTrack] = [.standard, .unicornBedroom, .garageWorkshop]
    static let phases: [RacePhase] = [.countdown, .racing, .finishing, .roundOver, .finished]
    static var engine: RaceEngine?
    static var cockpit = RaceCockpitCamera()
    // 24 values for the camera/HUD, then 19 values per car. See engine.js.
    static let frame = UnsafeMutablePointer<Double>.allocate(capacity: 24 + 19 * 4)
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
    static func encode(_ value: Any) -> UnsafeMutablePointer<UInt8>? {
        output(try? JSONSerialization.data(withJSONObject: value))
    }
    static func point(_ p: TMVector) -> [String: Double] { ["x": p.x, "y": p.y] }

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

@MainActor @_cdecl("tm_catalog")
func catalog() -> UnsafeMutablePointer<UInt8>? {
    let tracks: [[String: Any]] = Session.tracks.map { track in
        ["id": track.id, "name": track.name, "subtitle": track.subtitle, "size": Session.point(track.size),
         "laps": track.lapsToFinish, "route": track.route.map(Session.point),
         "checkpoints": track.checkpoints.map { Session.point($0.center) }, "finish": Session.point(track.finishLine.center)]
    }
    let drivers: [[String: Any]] = Driver.roster.map { driver in
        let color = String(driver.colorHex, radix: 16)
        return ["id": driver.id, "name": driver.name, "vehicleName": driver.vehicleName, "title": driver.title,
                "quote": driver.quote, "bio": driver.bio, "color": "#" + String(repeating: "0", count: 6 - color.count) + color]
    }
    return Session.encode(["tracks": tracks, "drivers": drivers])
}

@MainActor @_cdecl("tm_start")
func start(_ track: Int32, _ driver: Int32, _ difficulty: Int32, _ mode: Int32, _ seed: UInt32) -> Int32 {
    guard Session.tracks.indices.contains(Int(track)), Driver.roster.indices.contains(Int(driver)),
          RaceMode.allCases.indices.contains(Int(mode)) else { return 0 }
    let ghost = Session.input.flatMap { try? JSONDecoder().decode(RaceGhost.self, from: Data(bytes: $0, count: Session.inputCount)) }
    _ = inputBuffer(0)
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

@MainActor @_cdecl("tm_meta")
func metadata() -> UnsafeMutablePointer<UInt8>? {
    guard let engine = Session.engine else { return nil }
    let results: [[String: Any]] = engine.results.map {
        ["id": $0.racerID, "name": $0.driver.name, "rank": $0.rank as Any, "finishTime": $0.finishTime as Any, "isDNF": $0.isDNF]
    }
    let standings: [[String: Any]] = engine.standings.map {
        ["id": $0.id, "name": $0.driver.name, "points": engine.scores[$0.id, default: 0]]
    }
    return Session.encode(["track": engine.track.id, "round": engine.roundNumber, "mode": engine.mode.rawValue,
                           "racerIDs": engine.racers.map(\.id), "scores": engine.scores, "results": results, "standings": standings,
                           "laps": engine.lapsToFinish, "winnerID": engine.winnerID as Any,
                           "roundWinnerID": engine.roundWinnerID as Any, "referenceTime": engine.referenceTime as Any,
                           "improvedRecord": engine.improvedRecord])
}

@MainActor @_cdecl("tm_ghost")
func ghostData() -> UnsafeMutablePointer<UInt8>? {
    guard let ghost = Session.engine?.personalGhost else { return Session.output(nil) }
    return Session.output(try? JSONEncoder().encode(ghost))
}

@MainActor @_cdecl("tm_frame_count")
func frameCount() -> Int32 { Int32(24 + (Session.engine?.racers.count ?? 0) * 19) }

@MainActor @_cdecl("tm_step")
func step(_ dt: Double, _ steering: Double, _ brake: Int32, _ boost: Int32,
          _ aspectRatio: Double, _ reduceMotion: Int32, _ demo: Int32) -> UnsafeMutablePointer<Double>? {
    guard let e = Session.engine, let playerID = e.racers.first?.id else { return nil }
    let aspect = aspectRatio.isFinite && aspectRatio > 0 ? aspectRatio : 1.65
    let viewportHeight = aspect < 1.1 ? 1150.0 : 840.0
    e.viewportSize = RaceCameraFraming.viewport(height: viewportHeight, aspectRatio: aspect)
    let input = demo != 0 ? e.demoInput(for: playerID) : RaceInput(steering: steering, brake: brake != 0, boost: boost != 0)
    e.update(dt: dt, input: input)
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
    }
    return out
}
