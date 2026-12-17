#if os(WASI)
import WASILibc
#else
import Foundation
#endif

/// Deterministic 120 Hz simulation, independent of SpriteKit and screen refresh rate.
/// Call `update` with wall-clock seconds; a single frame is capped at 250 ms after interruptions.
public final class RaceEngine {
    public private(set) var track: BreakfastTrack
    public let mode: RaceMode
    public private(set) var seasonStatus: SeasonStatus?
    public private(set) var seasonResults: [SeasonResult] = []
    private var campaign: GrandPrixRun?
    public var grandPrixStatus: GrandPrixStatus? { campaign?.status }
    public var rivalFinish: RivalFinish? {
        guard let campaign, phase == .finished,
              let player = results.first(where: { $0.racerID == racers[0].id }),
              let rival = results.first(where: { $0.racerID == racers[1].id }) else { return nil }
        return RivalFinish(player: player, rival: rival, playerLed: campaign.playerLedAtFirstGate)
    }
    // Grand Prix and seasonal events use the free-lap race format with a marked route.
    public var hasRouteGuidance: Bool { mode != .freeLaps || campaign != nil || seasonStatus != nil }
    public private(set) var personalGhost: RaceGhost?
    public private(set) var checkpointDelta: Double?
    public private(set) var improvedRecord = false
    public var ghostPose: GhostPose? {
        guard mode == .timeTrial, phase == .racing else { return nil }
        return referenceGhost?.pose(at: roundTime)
    }
    public var referenceTime: Double? { referenceGhost?.finishTime }
    private var referenceGhost: RaceGhost?
    public private(set) var completedTrial: TimeTrialAttempt?
    /// The latest complete trace, even when the previous personal best still stands.
    public private(set) var lastTrialGhost: RaceGhost?
    private var recorder = GhostRecorder()
    private var cupRanks: [String: [Int]] = [:]
    public var standings: [RacerState] {
        racers.sorted { left, right in
            if let a = sprintTotals[left.id], let b = sprintTotals[right.id], a != b { return a < b }
            let a = scores[left.id, default: 0], b = scores[right.id, default: 0]
            if a != b { return a > b }
            let leftRanks = cupRanks[left.id, default: []].reversed()
            let rightRanks = cupRanks[right.id, default: []].reversed()
            if !leftRanks.elementsEqual(rightRanks) { return leftRanks.lexicographicallyPrecedes(rightRanks) }
            return left.id < right.id
        }
    }
    private var ghostKey: String {
        RaceGhost.storageKey(trackID: track.id, driverID: racers[0].driver.id, difficulty: difficulty)
    }

    public let difficulty: RaceDifficulty
    public let pointsToWin = 3
    public let aiFinishGraceDuration: Double = 5
    public var finishingDuration: Double { mode == .sprint ? 1 : 2.5 }
    public var lapsToFinish: Int { mode == .sprint ? 1 : track.lapsToFinish }
    public var gateCount: Int { mode == .sprint ? 1 : track.checkpoints.count }
    public private(set) var racers: [RacerState] = []
    public private(set) var phase: RacePhase = .countdown
    /// Countdown: seconds remaining. Racing/results: seconds elapsed in that phase.
    public private(set) var phaseTime: Double = 3
    public private(set) var roundTime: Double = 0
    public private(set) var roundNumber = 1
    public private(set) var scores: [String: Int] = [:]
    /// Seconds, keyed by seat-specific racer ID. Bank a heat only once both cars finish.
    public private(set) var sprintTotals: [String: Double] = [:]
    public private(set) var winnerID: String?
    public private(set) var roundWinnerID: String?
    public private(set) var cameraCenter = TMVector.zero
    public private(set) var events: [RaceEvent] = []
    public private(set) var results: [RaceResult] = []
    /// World-space visible size. Use the actual camera viewport, including its zoom.
    public var viewportSize = TMVector(x: 1050, y: 740)
    public var paused = false
    public var player: RacerState? { racers.first { $0.isPlayer } }
    public var leader: RacerState? { racers.filter { !$0.isEliminated && !$0.isFinished && recoveries[$0.id] == nil }.max { $0.progress < $1.progress } }
    /// Human drivers own the camera, including during a recovery. Spectate only when all humans are out.
    public var cameraSubjects: [RacerState] {
        let humans = racers.filter { $0.isHuman && !$0.isEliminated && !$0.isFinished }
        if !humans.isEmpty { return humans }
        return leader.map { [$0] } ?? racers.first(where: \.isHuman).map { [$0] } ?? []
    }
    public var countdownNumber: Int { max(1, Int(ceil(phaseTime))) }
    public func recoveryTimeRemaining(for racerID: String) -> Double { recoveries[racerID]?.remaining ?? 0 }
    public func recoveryCount(for racerID: String) -> Int { recoveryCounts[racerID, default: 0] }
    public func isFinished(for racerID: String) -> Bool { racers.first { $0.id == racerID }?.isFinished ?? false }
    /// Only used by the explicit demo launch mode: drives normal physics, checkpoints and timing.
    public func demoInput(for racerID: String) -> RaceInput {
        guard let racer = racers.first(where: { $0.id == racerID }), !racer.isFinished, !racer.isEliminated else { return RaceInput(throttle: 0) }
        return aiInput(for: racer)
    }
    private var accumulator: Double = 0
    private var demoAccumulator: Double = 0
    private let fixedStep = 1.0 / 120.0
    private let initialSeed: UInt64
    private var podiums: [[String]] = []
    private var randomState: UInt64
    private struct Recovery {
        var remaining: Double
        let distance: Double
    }
    private var recoveries: [String: Recovery] = [:]
    private var recoveryCounts: [String: Int] = [:]
    private var humansFinishedAt: Double?

    public init(player: Driver, secondPlayer: Driver? = nil, difficulty: RaceDifficulty = .picnic, seed: UInt64 = 42, track: BreakfastTrack = .standard, mode: RaceMode = .championship, ghost: RaceGhost? = nil, grandPrix: Bool = false,
                season: Bool = false, specialStageID: String? = nil) {
        // A solo session cannot run a two-seat sprint.
        let mode = mode == .sprint && secondPlayer == nil ? .championship : mode
        self.mode = mode
        let base = track.specialStageID == nil ? track : BreakfastTrack.allCircuits.first { $0.id == track.id } ?? .standard
        self.track = mode == .sprint ? .standard : mode.itinerary.first ?? base
        if mode == .freeLaps, !grandPrix, secondPlayer == nil, season || specialStageID != nil {
            let stages = SeasonChampionship.current.stages
            if let index = season ? 0 : stages.firstIndex(where: { $0.id == specialStageID }) {
                self.seasonStatus = SeasonStatus(index: index, standalone: !season)
                self.track = stages[index].track
            }
        }
        self.difficulty = difficulty
        self.initialSeed = seed == 0 ? 42 : seed
        self.randomState = initialSeed
        let humanDrivers = (mode == .timeTrial ? nil : secondPlayer).map { [player, $0] } ?? [player]
        var available = Driver.roster.filter { candidate in !humanDrivers.contains { $0.id == candidate.id } }
        // Every personality can appear in the opposing pack. The seed keeps replays and tests reproducible.
        if available.count > 1 {
            for index in stride(from: available.count - 1, through: 1, by: -1) {
                let other = min(index, Int(randomUnit() * Double(index + 1)))
                available.swapAt(index, other)
            }
        }
        if grandPrix, mode == .freeLaps, secondPlayer == nil,
           let chapter = GrandPrixChapter.all.first(where: { $0.trackID == track.id }) {
            campaign = GrandPrixRun(chapter: chapter)
            available = GrandPrixStyle.rivals(for: chapter, excluding: player)
        }
        if seasonStatus != nil {
            // One seeded opponent of each style, with the same cast in all stages.
            let pool = available
            available = GrandPrixStyle.allCases.compactMap { style in
                pool.first { GrandPrixStyle(driverID: $0.id) == style }
            }
        }
        let drivers = mode == .timeTrial || mode == .sprint ? humanDrivers : humanDrivers + available.prefix(4 - humanDrivers.count)
        racers = drivers.enumerated().map { index, driver in
            let id = index == 1 && driver.id == player.id ? driver.id + "-p2" : driver.id
            return RacerState(id: id, driver: driver, playerIndex: index < humanDrivers.count ? index : nil, position: .zero, heading: 0)
        }
        for racer in racers { scores[racer.id] = 0 }
        if mode == .timeTrial, let ghost, ghost.valid(for: ghostKey, splitCount: track.lapsToFinish * (track.checkpoints.count + 1)) {
            personalGhost = ghost
        }
        resetGrid()
    }

    public func drainEvents() -> [RaceEvent] {
        let result = events
        events.removeAll(keepingCapacity: true)
        return result
    }

    public func update(dt: Double, input: RaceInput = RaceInput(), secondInput: RaceInput? = nil) {
        guard !paused, dt.isFinite, dt > 0 else { return }
        accumulator += min(dt, 0.25)
        while accumulator + 1e-10 >= fixedStep {
            accumulator -= fixedStep
            step(dt: fixedStep, input: input, secondInput: secondInput)
        }
    }

    /// Sample the demonstration driver at 60 Hz even when rendering stalls.
    /// Each sample still drives two normal 120 Hz physics steps.
    public func updateDemo(dt: Double) {
        guard !paused, dt.isFinite, dt > 0 else { return }
        let interval = 2 * fixedStep
        demoAccumulator += min(dt, 0.25)
        while demoAccumulator + 1e-10 >= interval {
            demoAccumulator -= interval
            let first = demoInput(for: racers[0].id)
            let second = racers.first { $0.playerIndex == 1 }.map { demoInput(for: $0.id) }
            update(dt: interval, input: first, secondInput: second)
        }
    }

    public func startNextRound() {
        if let status = seasonStatus {
            if status.standalone {
                guard phase == .finished else { return }
                seasonResults.removeAll()
                cupRanks.removeAll()
                winnerID = nil
                for racer in racers { scores[racer.id] = 0 }
            } else {
                let next = status.index + 1
                guard phase == .roundOver, SeasonChampionship.current.stages.indices.contains(next) else { return }
                seasonStatus = SeasonStatus(index: next, standalone: false)
                track = SeasonChampionship.current.stages[next].track
            }
        } else if mode == .sprint {
            guard phase == .roundOver || phase == .finished else { return }
            if phase == .finished {
                sprintTotals.removeAll()
                winnerID = nil
                roundNumber = 0
            }
        } else if !mode.awardsCup {
            guard phase == .finished else { return }
        } else {
            guard phase == .roundOver else { return }
            if mode.isCircuitCup {
                track = mode.itinerary[roundNumber]
            }
        }
        roundNumber += 1
        resetGrid()
    }

    // On the table each starting file points at the middle of its own ruler.
    private var gridOffset: Double {
        track.id == "breakfast" ? HouseholdScale.core(meters: KitchenLayout.rulerWidth / 2) : 35
    }

    private func resetGrid() {
        if let chapter = campaign?.chapter { campaign = GrandPrixRun(chapter: chapter) }
        let heading = atan2(track.route[1].y - track.route[0].y, track.route[1].x - track.route[0].x)
        let forward = TMVector(x: cos(heading), y: sin(heading))
        let sideways = TMVector(x: -forward.y, y: forward.x)
        // A one-slot rotation puts J2 behind J1 in the second round. In a duel,
        // move the pair together, cycling both drivers through all four slots.
        let duel = racers.count == 4 && racers[1].playerIndex == 1
        let rotation = [0, 3, 1, 2][(roundNumber - 1) % 4]
        for index in racers.indices {
            let old = racers[index]
            let slot = duel ? (index ^ rotation) : (index + roundNumber - 1) % racers.count
            let lane = slot % 2 == 0 ? -gridOffset : gridOffset
            let row = Double(slot / 2) * 70
            racers[index] = RacerState(id: old.id, driver: old.driver, playerIndex: old.playerIndex,
                position: track.route[0] - forward * row + sideways * lane, heading: heading)
            racers[index].aiOffset = (randomUnit() - 0.5) * 34
        }
        cameraCenter = track.route[0] + forward * 140
        phase = .countdown
        phaseTime = 3
        roundTime = 0
        roundWinnerID = nil
        results.removeAll()
        humansFinishedAt = nil
        recoveries.removeAll()
        recoveryCounts.removeAll()
        accumulator = 0
        demoAccumulator = 0
        if mode == .timeTrial {
            referenceGhost = personalGhost
            recorder = GhostRecorder()
            completedTrial = nil
            lastTrialGhost = nil
            checkpointDelta = nil
            improvedRecord = false
            recorder.record(racers[0], time: 0, recovery: 0, hidden: false, splitCount: 0)
        }
        events.removeAll(keepingCapacity: true)
    }

    // Two recoveries can request the same spot and a glancing contact can
    // tie on two axes. Give each sprint lane the same priority in both heats.
    private func simulationIndex(_ position: Int) -> Int {
        mode == .sprint && roundNumber == 2 ? 1 - position : position
    }

    private func step(dt: Double, input: RaceInput, secondInput: RaceInput?) {
        if phase == .countdown {
            phaseTime = max(0, phaseTime - dt)
            if phaseTime <= 0.00001 {
                phase = .racing; phaseTime = 0
                emit(.raceStarted)
            }
            return
        }
        if phase == .finishing {
            phaseTime += dt
            for index in racers.indices { coastRacer(at: index, dt: dt) }
            resolveCarCollisions()
            updateCamera(dt: dt)
            if phaseTime >= finishingDuration { publishResults() }
            return
        }
        guard phase == .racing else { phaseTime += dt; return }
        roundTime += dt
        phaseTime = roundTime
        var movements: [(index: Int, start: TMVector, input: RaceInput)] = []
        for position in racers.indices {
            let index = simulationIndex(position)
            let id = racers[index].id
            if racers[index].isFinished { coastRacer(at: index, dt: dt); continue }
            if var recovery = recoveries[id] {
                recovery.remaining -= dt
                if racers[index].isFalling { racers[index].fallTime += dt }
                if recovery.remaining <= 0 {
                    recoveries.removeValue(forKey: id)
                    rejoinRacer(at: index, distance: recovery.distance)
                } else { recoveries[id] = recovery }
                continue
            }
            if racers[index].isEliminated {
                if racers[index].isFalling { racers[index].fallTime += dt }
                continue
            }
            let controls: RaceInput
            if racers[index].playerIndex == 0 {
                controls = assistedInput(input, for: racers[index])
            } else if racers[index].playerIndex == 1 {
                controls = assistedInput(secondInput ?? RaceInput(throttle: 0), for: racers[index])
            } else {
                controls = aiInput(for: racers[index])
            }
            let start = racers[index].position
            if moveRacer(at: index, dt: dt, input: controls) { movements.append((index, start, controls)) }
        }
        resolveCarCollisions()
        // Include contact displacement in gate crossings. A recovery teleport never
        // enters this list, and finishing cars can't lose a crossing between frames.
        var arrivals: [(index: Int, fraction: Double)] = []
        for (index, start, controls) in movements {
            if let fraction = validateMovement(at: index, from: start) {
                arrivals.append((index, fraction))
            } else if racers[index].isHuman {
                let gained = racers[index].updateDriftReward(controls, dt: dt, recovering: recoveries[racers[index].id] != nil)
                if gained > 0 { emit(.driftReward, racerID: racers[index].id, intensity: gained) }
            }
        }
        // The plane crossing orders arrivals within a tick, regardless of controller slot.
        // Exact ties use the stable driver ID, as in the cup standings.
        arrivals.sort {
            $0.fraction == $1.fraction ? racers[$0.index].id < racers[$1.index].id : $0.fraction < $1.fraction
        }
        for (index, fraction) in arrivals {
            // Time trials, including ghost frames and splits, use the end of the tick.
            let time = mode == .timeTrial ? roundTime : roundTime - (1 - fraction) * dt
            racers[index].isFinished = true
            racers[index].finishTime = time
            racers[index].isBoosting = false
            let racer = racers[index]
            let sharedFirst = mode == .sprint && results.first?.finishTime == time
            results.append(RaceResult(racerID: racer.id, driver: racer.driver, rank: sharedFirst ? 1 : results.count + 1, finishTime: time, isDNF: false))
            emit(.finishedRacer, racerID: racer.id)
        }
        // Both seats see the same positions, after contacts and finish crossings.
        // Like drift rewards, extra charge is for players. Rivals already have catch-up.
        for index in racers.indices where racers[index].isHuman {
            var car = racers[index]
            car.updateRechargeBonus(among: racers, on: track, dt: dt)
            racers[index] = car
        }
        if campaign != nil, let player = racers.first,
           !player.isFinished || arrivals.contains(where: { $0.index == 0 }) {
            campaign?.observe(player, input: input, time: roundTime, dt: dt, recoveries: recoveryCount(for: player.id), rival: racers[1])
        }
        updateCamera(dt: dt)
        if mode == .timeTrial {
            let racer = racers[0]
            let splits = racer.completedLaps * (track.checkpoints.count + 1) + racer.passedCheckpoints
            let previousSplitCount = recorder.splits.count
            recorder.record(racer, time: roundTime, recovery: recoveryCount(for: racer.id),
                            hidden: recoveries[racer.id] != nil, splitCount: splits, finish: racer.isFinished)
            if splits > previousSplitCount, let referenceGhost, splits <= referenceGhost.splits.count {
                checkpointDelta = roundTime - referenceGhost.splits[splits - 1]
            }
            if racer.isFinished {
                completedTrial = TimeTrialAttempt(splits: recorder.splits, gatesPerLap: track.checkpoints.count + 1,
                                                  reference: referenceGhost?.splits)
                lastTrialGhost = recorder.result(key: ghostKey, time: roundTime)
                if personalGhost.map({ roundTime < $0.finishTime }) ?? true {
                    personalGhost = lastTrialGhost
                    improvedRecord = true
                }
            }
        }
        let humans = racers.filter(\.isHuman)
        if humans.allSatisfy(\.isFinished) {
            if humansFinishedAt == nil { humansFinishedAt = roundTime }
            if racers.allSatisfy(\.isFinished) || roundTime - humansFinishedAt! >= aiFinishGraceDuration {
                beginFinishing()
            }
        }
    }

    private func assistedInput(_ input: RaceInput, for racer: RacerState) -> RaceInput {
        var controls = input
        controls.steering = clamped(input.steering.isFinite ? input.steering : 0, -1, 1)
        controls.throttle = clamped(input.throttle.isFinite ? input.throttle : 0, 0, 1)
        if hasRouteGuidance && difficulty == .picnic && controls.steering == 0 && !input.brake && controls.throttle > 0 {
            // Straight-line stabilization only: no lookahead, obstacle avoidance or corner following.
            // A released control can correct a small wobble, never choose the next turn for the player.
            let previous = track.route[(racer.checkpoint - 1 + track.route.count) % track.route.count]
            let direction = (track.route[racer.checkpoint] - previous).normalized
            let error = angleDifference(atan2(direction.y, direction.x), racer.heading)
            let lateral = abs((racer.position - previous).dot(TMVector(x: -direction.y, y: direction.x)))
            if abs(error) < 0.14 && lateral < track.roadWidth * 0.35 && racer.surface == track.ground {
                controls.steering = clamped(error * 0.7, -0.08, 0.08)
            }
        }
        return controls
    }

    private func aiInput(for racer: RacerState) -> RaceInput {
        let style = (campaign != nil || seasonStatus != nil) && !racer.isHuman ? GrandPrixStyle(driverID: racer.driver.id) : nil
        let free = style != nil && hasClearRun(for: racer)
        let (steering, lift) = routeControls(for: racer, style: free ? style : nil)
        let turn = abs(steering)
        let throttle = turn > 0.85 ? 0.67 : 1.0
        let featured = !racer.isHuman && seasonStatus == nil && (campaign != nil
            ? racer.id == racers[1].id
            : GrandPrixChapter.all.contains { $0.trackID == track.id && $0.rivalID == racer.driver.id })
        if featured, let move = signatureMove(for: racer, steering: steering) {
            return move
        }
        if lift { return RaceInput(steering: steering, throttle: min(throttle, 0.85)) }
        if seasonStatus != nil && !racer.isHuman {
            let tactics = SeasonTactics(racer: racer, rivals: racers, track: track)
            let ahead = point(onRouteAt: racer.navigationProgress + 240)
            let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
            let straight = (ahead - racer.position).normalized.dot(forward) > 0.94 && !track.surface(at: ahead).slippery
            return tactics.input(for: racer, time: roundTime, steering: steering, clear: free,
                                 straightAhead: straight, difficulty: difficulty)
        }
        let allowed = !racer.surface.slippery && racer.surface != .ruler
        let boostReady = racer.boostCharge > (racer.isBoosting ? 0.02 : 0.86)
        if let style {
            let early = style == .sprint
            let canBoost = free && allowed && turn < 0.16 && boostReady
            let boost = canBoost && (early ? roundTime > 0.55 : difficulty == .spicy && roundTime > 4)
            let pace = style == .defend && turn > 0.60 ? 0.74 : throttle
            return RaceInput(steering: steering, throttle: pace, boost: boost)
        }
        let boost = difficulty == .spicy && turn < 0.16 && boostReady && allowed && roundTime > 4
        return RaceInput(steering: steering, throttle: throttle, boost: boost)
    }

    /// The chapter rival (or their substitute) shows one move. All driving
    /// still goes through the same tyres, turbo reservoir and gate crossings.
    private func signatureMove(for car: RacerState, steering: Double) -> RaceInput? {
        let p = car.position
        let gate = car.passedCheckpoints
        switch track.id {
        case "breakfast" where gate == 0:
            let gap = KitchenLayout.leafGap
            if p.x > gap.center.x + gap.size.x / 2 && p.x < gap.center.x + 340 {
                return RaceInput(steering: steering, boost: abs(steering) < 0.3 && car.velocity.normalized.x > 0.95)
            }
        case "unicorn-bedroom" where gate == 0:
            let ramp = UnicornBedroomLayout.downhill
            guard p.x < ramp.center.x + ramp.size.x * 0.32 else { break }
            // From the front row, clear the pack before moving to the
            // middle. Release turbo as the nose starts down the rainbow.
            let launch = campaign != nil && car.completedLaps == 0
            let entry = ramp.center.x - ramp.size.x / 2
            if p.x < entry - 210 { return launch ? RaceInput(steering: steering, boost: true) : nil }
            let steer = aim(car, at: TMVector(x: p.x + 120, y: ramp.center.y))
            let boost = launch ? p.x < entry + 20 : ramp.contains(p) && abs(steer) < 0.13 && hasClearRun(for: car, distance: 95)
            return RaceInput(steering: steer, boost: boost)
        case "garage-workshop" where gate == 0 && car.completedLaps == 0:
            guard let oil = track.hazards.first(where: { $0.kind == .oil }) else { break }
            let dy = p.y - oil.center.y
            if dy < -oil.size.y * 1.4 { return RaceInput(steering: steering) }
            if dy < oil.size.y {
                let dry = TMVector(x: oil.center.x - oil.size.x * 0.5 - 35, y: p.y + 170)
                let exit = track.checkpoints[0]
                let target = dy < oil.size.y * 0.2 ? dry : exit.center + exit.forward * 100
                return RaceInput(steering: aim(car, at: target))
            }
        case "sandbox-square":
            let entry = track.checkpoints[0]
            if gate == 1 && (p - entry.center).dot(entry.forward) < 45 && p.distance(to: entry.center) < entry.width {
                return RaceInput(steering: steering, brake: true)
            }
            if gate == 2, let plank = track.hazards.first(where: { $0.kind == .wood }),
               abs(p.x - plank.center.x) < plank.size.x * 0.65, abs(p.y - plank.center.y) < plank.size.y / 2 {
                let steer = aim(car, at: TMVector(x: p.x - 150, y: plank.center.y))
                return RaceInput(steering: steer, boost: abs(steer) < 0.16 && hasClearRun(for: car, distance: 95))
            }
        case "forest-picnic" where gate == 2 && car.completedLaps == 0:
            guard let root = track.hazards.first(where: { $0.kind == .wood }), p.x < root.center.x,
                  car.checkpoint > 0, track.route[car.checkpoint - 1] == root.center else { break }
            let exit = track.checkpoints[2].center
            let direction = (exit - root.center).normalized
            let side = TMVector(x: -direction.y, y: direction.x)
            // While still at the fork, stay on the loop if the exit is occupied.
            if root.contains(p) && racers.contains(where: {
                let delta = $0.position - p
                return $0.id != car.id && (0...170).contains(delta.dot(direction)) && abs(delta.dot(side)) < 45
            }) { break }
            let steer = aim(car, at: exit + direction * 60)
            return RaceInput(steering: steer, throttle: difficulty == .picnic ? 0.76 : 1)
        case "christmas-garden":
            if gate == 1 {
                if let ice = track.hazards.first(where: { $0.kind == .ice }),
                   p.x > ice.center.x && abs(p.y - ice.center.y) < ice.size.y {
                    let exit = ice.center + TMVector(x: -ice.size.x / 4, y: ice.size.y)
                    return RaceInput(steering: aim(car, at: exit))
                }
                return RaceInput(steering: steering)
            }
            if gate == 2 && abs(steering) < 0.2 && car.collisionCooldown == 0 {
                return RaceInput(steering: steering, boost: true)
            }
        default: break
        }
        return nil
    }

    private func aim(_ car: RacerState, at target: TMVector) -> Double {
        let delta = target - car.position
        return clamped(angleDifference(atan2(delta.y, delta.x), car.heading) * 2.3, -1, 1)
    }

    private func hasClearRun(for racer: RacerState, distance: Double = 195) -> Bool {
        guard racer.collisionCooldown == 0, !racer.surface.slippery, racer.surface != .ruler,
              !racer.isFalling, racer.jumpHeight == 0 else { return false }
        let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
        let side = TMVector(x: -forward.y, y: forward.x)
        return !racers.contains { other in
            guard other.id != racer.id, !other.isFalling, !other.isEliminated else { return false }
            let delta = other.position - racer.position
            return (-30...distance).contains(delta.dot(forward)) && abs(delta.dot(side)) < 60
        }
    }

    private func openLine(at point: TMVector) -> Bool {
        track.isSupported(point) && track.elevation(at: point) == 0 &&
            !track.surface(at: point).slippery && !track.obstacles.contains { obstacle in
                let local = (point - obstacle.center).rotated(by: -obstacle.rotation)
                return abs(local.x) < obstacle.size.x / 2 + 35 && abs(local.y) < obstacle.size.y / 2 + 35
            }
    }

    /// Find room alongside traffic on a straight. Use the same road axis
    /// for every neighbour, even while the driver is steering out to pass.
    private func passingLine(for racer: RacerState, toward target: TMVector, fallback: TMVector) -> (aim: TMVector, lift: Bool) {
        guard !racer.isHuman, racer.speed > 120, !racer.surface.slippery, racer.jumpTime == 0,
              track.elevation(at: racer.position) == 0 else { return (fallback, false) }
        let start = track.route[(racer.checkpoint + track.route.count - 1) % track.route.count]
        let forward = (track.route[racer.checkpoint] - start).normalized
        let side = TMVector(x: -forward.y, y: forward.x)
        guard abs((target - start).dot(side)) < 15,
              racer.velocity.normalized.dot(forward) > 0.9 else { return (fallback, false) }

        // A body is 36–37 wide. Leave a margin to steer on either side.
        let limit = min(48, track.roadWidth / 2 - 22)
        let own = (racer.position - start).dot(side)
        guard limit >= 40, abs(own) <= limit + 15 else { return (fallback, false) }
        var lower = -limit, upper = limit
        var lift = false
        for other in racers where other.id != racer.id && !other.isFinished && !other.isEliminated && recoveries[other.id] == nil {
            let delta = other.position - racer.position
            let along = delta.dot(forward), across = delta.dot(side)
            guard (-75...200).contains(along), abs(across) < 110, other.jumpTime == 0,
                  track.elevation(at: other.position) == 0 else { continue }
            if along < 0 && abs(across) < 30 { continue } // Not yet alongside.
            // Inside a length and a half, ease off until there is room to pass.
            let closing = (racer.velocity - other.velocity).dot(forward) > 6
            if along > 90 && !closing { continue }
            if closing && along > 0 && along <= 90 && abs(across) < 40 { lift = true }
            let lane = own + across
            // Choose the wider opening when catching up. Keep the chosen
            // side until the rear bumper is a full length clear.
            let keepSide = abs(across) >= 20 || along < 65
            let passRight = keepSide ? across < 0 : (abs(lane) < 5 ? racer.aiOffset > 0 : lane < 0)
            let clearance = clamped(limit - abs(lane), 40, 48)
            if passRight { lower = max(lower, lane + clearance) }
            else { upper = min(upper, lane - clearance) }
        }
        // Boxed in by two neighbours? Stay in lane until one is clear.
        let offset = lower <= upper ? clamped(racer.aiOffset, lower, upper) : clamped(own, -limit, limit)
        guard offset != racer.aiOffset else { return (fallback, lift) }
        // A clear patch just ahead is not enough. Leave time to settle
        // before a bend, a jump or the next narrow crossing.
        let exit = point(onRouteAt: racer.navigationProgress + 265)
        guard abs((exit - start).dot(side)) < 18,
              track.surface(at: exit) == track.ground else { return (fallback, false) }
        let entry = target + side * offset
        let end = exit + side * offset
        guard openLine(at: entry), openLine(at: end) else { return (fallback, lift) }
        // Aim farther along the opening to change lanes gradually. A sharp
        // change of direction costs momentum, especially on loose surfaces.
        return ((entry + end) * 0.5, lift)
    }

    private func routeControls(for racer: RacerState, style: GrandPrixStyle?) -> (steering: Double, lift: Bool) {
        // AI navigation has its own dense itinerary; humans only owe the visible gates.
        let lookahead = max(85, min(160, racer.speed * 0.42))
        let preview = point(onRouteAt: racer.navigationProgress + lookahead)
        let next = track.route[racer.checkpoint]
        var target = racer.position.distance(to: next) > 350 ? next : preview
        var lift = false
        let routeDirection = (target - racer.position).normalized
        let lateral = TMVector(x: -routeDirection.y, y: routeDirection.x)
        if racer.surface != .ruler && !track.gaps.contains(where: { $0.center.distance(to: racer.position) < 400 }) {
            var offset = racer.aiOffset
            if let style, style != .sprint, track.elevation(at: racer.position) == 0 {
                let ahead = point(onRouteAt: racer.navigationProgress + lookahead + 100)
                let bend = (ahead - target).normalized.dot(lateral)
                // Defenders hold the inside line. Cutters aim farther through a
                // bend, only on open terrain with enough room to rejoin.
                if abs(bend) > 0.12 {
                    let inside = bend > 0 ? 1.0 : -1.0
                    let proposed = inside * track.roadWidth * (style == .cut ? 0.15 : 0.08)
                    let point = target + lateral * proposed
                    if openLine(at: point) { offset = proposed }
                }
            }
            (target, lift) = passingLine(for: racer, toward: preview, fallback: target + lateral * offset)
        }
        // A local detour around cereal/sugar makes the pack lively while preserving its route order.
        for obstacle in track.obstacles where obstacle.size.x < 130 && obstacle.size.y < 130 {
            let delta = obstacle.center - racer.position
            let along = delta.dot(routeDirection)
            let across = delta.dot(lateral)
            if along > 10 && along < 180 && abs(across) < 48 {
                let side = across >= 0 ? -1.0 : 1.0
                target += lateral * side * (65 - abs(across)) * (1 - along / 220)
            }
        }
        // Keep the pack two abreast on the opening straight. Cutting in before
        // the gap used to push a driver who held a perfectly straight line off.
        if !racer.isHuman && track.id == "breakfast" {
            let gap = KitchenLayout.leafGap
            let start = track.route[0]
            if racer.navigationProgress < gap.center.x + gap.size.x / 2 - start.x {
                target.y = start.y + (racer.position.y < start.y ? -gridOffset : gridOffset)
                lift = false
            }
        }
        return (aim(racer, at: target), lift)
    }

    private func moveRacer(at index: Int, dt: Double, input: RaceInput) -> Bool {
        var racer = racers[index]
        let previousElevation = track.elevation(at: racer.position)
        racer.surface = track.surface(at: racer.position)
        racer.collisionCooldown = max(0, racer.collisionCooldown - dt)
        racer.jumpCooldown = max(0, racer.jumpCooldown - dt)
        racer.jumpTime = max(0, racer.jumpTime - dt)
        racer.jumpHeight = racer.jumpTime > 0 ? sin(.pi * racer.jumpTime / 0.85) : 0
        if racer.surface == .toast && racer.speed > 130 && racer.jumpCooldown == 0 {
            racer.jumpTime = 0.85
            racer.jumpCooldown = 1.8
            emit(.jump, racerID: racer.id)
        }
        let wasBoosting = racer.isBoosting
        racer.updateBoost(input, dt: dt)
        if racer.isBoosting && !wasBoosting { emit(.boost, racerID: racer.id) }
        let grounded = racer.jumpHeight < 0.15
        let rolling = grounded ? racer.surface.rollingSpeedFactor(drift: racer.drift) : 1
        let sliding = grounded && racer.surface.slippery
        let gap = max(0, (leader?.progress ?? racer.progress) - racer.progress - 180)
        let special = seasonStatus != nil
        let (speed, grip): (Double, Double)
        if mode == .sprint { (speed, grip) = (1, 1) }
        else if special { (speed, grip) = (SeasonHandling.speed(racer.driver), SeasonHandling.grip(racer.driver)) }
        else { (speed, grip) = (racer.driver.speed, racer.driver.grip) }
        let catchup = racer.isHuman ? 1 : 1 + min(special ? 0.06 : 0.14, gap / 3000)
        let rivalSpeed = difficulty == .picnic ? 320.0 : (special ? 339.0 : 333.0)
        let baseSpeed = (racer.isHuman ? 330.0 : rivalSpeed) * speed * catchup
        let maxSpeed = baseSpeed * (racer.isBoosting ? 1.48 : 1) * rolling
        let desiredSpeed = maxSpeed * clamped(input.throttle, 0, 1) * (input.brake ? 0.30 : 1)
        let acceleration = input.brake ? 5.5 : (grounded && racer.surface == .jam ? 4.0 : 2.2)
        racer.speed += (desiredSpeed - racer.speed) * min(1, acceleration * dt)
        // A brief manual press must bend the path within the narrow toy roads.
        // Rivals retain their navigation tuning; analog input still scales this rate.
        let rivalTurn = special && difficulty == .spicy ? 2.45 : 2.2
        let turnRate = (racer.isHuman ? (input.brake ? 4.6 : 3.6) : (input.brake ? 2.9 : rivalTurn)) * grip
        let turnSpeedFactor = 0.25 + 0.75 * min(1, racer.speed / 160)
        racer.heading += clamped(input.steering, -1, 1) * turnRate * turnSpeedFactor * dt
        racer.heading = atan2(sin(racer.heading), cos(racer.heading))
        let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
        let dryTraction = racer.isHuman ? 14.0 : 8.5
        let traction = (sliding ? 1.5 : (input.brake ? 3.6 : dryTraction)) * grip
        let targetVelocity = forward * racer.speed
        racer.velocity += (targetVelocity - racer.velocity) * min(1, traction * dt)
        racer.drift = clamped(abs(racer.velocity.normalized.dot(TMVector(x: -forward.y, y: forward.x))), 0, 1)
        racer.position += racer.velocity * dt
        if racer.jumpHeight < 0.18 { resolveObstacles(for: &racer) }
        resolvePerimeter(for: &racer)
        let crossedLedge = abs(track.elevation(at: racer.position) - previousElevation) > 45
        let fell = crossedLedge || (!track.isSupported(racer.position) && racer.jumpHeight < 0.10)
        racers[index] = racer
        if fell {
            racers[index].fallOriginElevation = previousElevation
            beginFall(at: index)
        }
        return !fell
    }

    private func validateMovement(at index: Int, from start: TMVector) -> Double? {
        var racer = racers[index]
        resolvePerimeter(for: &racer)
        if abs(track.elevation(at: racer.position) - track.elevation(at: start)) > 45 ||
            (!track.isSupported(racer.position) && racer.jumpHeight < 0.10) {
            racers[index].fallOriginElevation = track.elevation(at: start)
            beginFall(at: index)
            return nil
        }
        updateNavigation(for: &racer)
        let previousGate = racer.passedCheckpoints
        let lapFraction = mode == .sprint
            ? racer.lapProgress.sprint(from: start, to: racer.position, through: track.checkpoints[0])
            : racer.lapProgress.advance(from: start, to: racer.position, on: track)
        // After a legal shortcut, leave old steering targets behind. Only
        // physical gate crossings can move the lower bound forward.
        if !racer.isHuman && racer.passedCheckpoints > previousGate {
            let validated = racer.lapProgress.lastValidatedDistance(on: track)
            while racer.checkpointDistance < validated {
                let previous = (racer.checkpoint - 1 + track.route.count) % track.route.count
                let end = racer.checkpointDistance + track.route[previous].distance(to: track.route[racer.checkpoint])
                guard end <= validated else { break }
                racer.checkpointDistance = end
                racer.checkpoint = (racer.checkpoint + 1) % track.route.count
            }
            racer.navigationProgress = max(racer.navigationProgress, validated)
        }
        racer.progress = racer.lapProgress.distance(at: racer.position, on: track, freeLaps: mode == .freeLaps && seasonStatus == nil)
        racers[index] = racer
        return racer.completedLaps >= lapsToFinish ? lapFraction : nil
    }

    /// Outdoor cars brush the rim of the sandpit, forest clearing or snowbank.
    /// Apply again after car-to-car contacts so another racer cannot push through it.
    private func resolvePerimeter(for racer: inout RacerState) {
        guard track.boundary == .lowBarrier else { return }
        let inset = 20.0
        let inside = TMVector(x: clamped(racer.position.x, inset, track.size.x - inset),
                              y: clamped(racer.position.y, inset, track.size.y - inset))
        let correction = inside - racer.position
        guard correction.lengthSquared > 0 else { return }
        let normal = correction.normalized
        racer.position = inside
        let incoming = racer.velocity.dot(normal)
        guard incoming < 0 else { return }
        racer.velocity = racer.velocity - normal * (incoming * 1.15)
        racer.driftLockout = 0.45
        if racer.collisionCooldown == 0 {
            racer.speed *= 0.7
            racer.collisionCooldown = 0.3
            emit(.collision, racerID: racer.id, intensity: min(1, -incoming / 250))
        }
    }

    private func resolveObstacles(for racer: inout RacerState) {
        for obstacle in track.obstacles {
            let relative = (racer.position - obstacle.center).rotated(by: -obstacle.rotation)
            let half = obstacle.size * 0.5
            let closest = TMVector(x: clamped(relative.x, -half.x, half.x), y: clamped(relative.y, -half.y, half.y))
            let difference = relative - closest
            let radius = 19.0
            var normal: TMVector
            var overlap: Double
            if obstacle.footprint == .ellipse {
                // Round artwork must not conceal a square collision box at its corners.
                let expanded = half + TMVector(x: radius, y: radius)
                let scaled = TMVector(x: relative.x / expanded.x, y: relative.y / expanded.y)
                guard scaled.length < 1 else { continue }
                let radial = scaled.length > 0.001 ? scaled.normalized : TMVector(x: 1, y: 0)
                let boundary = TMVector(x: radial.x * expanded.x, y: radial.y * expanded.y)
                let correction = boundary - relative
                normal = correction.normalized
                overlap = correction.length
            } else if difference.length >= radius {
                continue
            } else if difference.length > 0.001 {
                normal = difference.normalized
                overlap = radius - difference.length
            } else {
                let dx = half.x - abs(relative.x)
                let dy = half.y - abs(relative.y)
                normal = dx < dy ? TMVector(x: relative.x >= 0 ? 1 : -1, y: 0) : TMVector(x: 0, y: relative.y >= 0 ? 1 : -1)
                overlap = min(dx, dy) + radius
            }
            racer.driftLockout = 0.45
            normal = normal.rotated(by: obstacle.rotation)
            racer.position += normal * overlap
            let incoming = racer.velocity.dot(normal)
            if incoming < 0 {
                racer.velocity = racer.velocity - normal * (incoming * 1.38)
                if racer.collisionCooldown == 0 {
                    // Apply impact loss once, not every contact frame: scraping an obstacle must allow recovery.
                    racer.speed *= 0.70
                    emit(.collision, racerID: racer.id, intensity: min(1, -incoming / 250))
                    racer.collisionCooldown = 0.3
                }
            }
        }
    }

    private func resolveCarCollisions() {
        guard racers.count > 1 else { return }
        // A contact can push a third car. Revisit the six possible pairs until
        // they separate, with a fixed iteration bound for dense four-car packs.
        for _ in 0..<8 {
            var touched = false
            for i in 0..<(racers.count - 1) {
                let left = simulationIndex(i)
                guard !racers[left].isEliminated, recoveries[racers[left].id] == nil else { continue }
                for j in (i + 1)..<racers.count {
                    let right = simulationIndex(j)
                    guard !racers[right].isEliminated, recoveries[racers[right].id] == nil else { continue }
                    guard let contact = CarContact.between(racers[left], racers[right], on: track,
                                                           equalBumpers: mode == .sprint) else { continue }
                    touched = true
                    racers[left].driftLockout = 0.45
                    racers[right].driftLockout = 0.45
                    // A returning car can steer clear of the hazard without the
                    // next arrival shoving it back into the fall. Both remain solid.
                    let leftMark = racers[left].reentryMark?.time ?? -Double.infinity
                    let rightMark = racers[right].reentryMark?.time ?? -Double.infinity
                    let leftProtected = roundTime - leftMark < 1.5
                    let rightProtected = roundTime - rightMark < 1.5
                    var leftShare = 0.5
                    if leftProtected && (!rightProtected || leftMark < rightMark) { leftShare = 0 }
                    if rightProtected && (!leftProtected || rightMark < leftMark) { leftShare = 1 }
                    let correction = contact.normal * (contact.depth + 0.001)
                    racers[left].position += -correction * leftShare
                    racers[right].position += correction * (1 - leftShare)
                    let relativeSpeed = (racers[right].velocity - racers[left].velocity).dot(contact.normal)
                    if relativeSpeed < 0 {
                        let impulse = contact.normal * (-relativeSpeed * 1.36)
                        racers[left].velocity += -impulse * leftShare
                        racers[right].velocity += impulse * (1 - leftShare)
                        if racers[left].collisionCooldown == 0 {
                            emit(.collision, racerID: racers[left].id, intensity: min(1, -relativeSpeed / 220))
                            racers[left].collisionCooldown = 0.3
                        }
                    }
                }
            }
            if !touched { break }
        }
    }

    private func updateNavigation(for racer: inout RacerState) {
        let previousIndex = (racer.checkpoint - 1 + track.route.count) % track.route.count
        let previous = track.route[previousIndex]
        let target = track.route[racer.checkpoint]
        let segment = target - previous
        let rawFraction = (racer.position - previous).dot(segment) / segment.lengthSquared
        let fraction = clamped(rawFraction, 0, 1)
        let approachingForward = racer.velocity.dot(segment.normalized) > 5
        let side = TMVector(x: -segment.normalized.y, y: segment.normalized.x)
        let crossedFinishLine = rawFraction >= 1 && abs((racer.position - target).dot(side)) < track.roadWidth / 2
        let reachedCheckpoint = racer.checkpoint == 0 ? crossedFinishLine : racer.position.distance(to: target) < 82 && fraction > 0.65
        if reachedCheckpoint && approachingForward {
            racer.checkpointDistance += segment.length
            racer.checkpoint = (racer.checkpoint + 1) % track.route.count
            racer.lastSegmentFraction = 0
            racer.navigationProgress = racer.checkpointDistance
        } else {
            racer.lastSegmentFraction = fraction
            racer.navigationProgress = racer.checkpointDistance + fraction * segment.length
        }
    }

    /// Aim along the visible route, stopping at the gate the driver still owes.
    public func guidanceTarget(for racer: RacerState) -> TMVector {
        gateGuidance(for: racer).target
    }

    /// A reverse crossing cannot earn a gate. After a missed lap, send a
    /// driver on the exit side back to the painted approach before aiming
    /// through the gate. This cue never changes lap or navigation state.
    public func gateGuidance(for racer: RacerState) -> (target: TMVector, returning: Bool) {
        let index = racer.passedCheckpoints
        let finish = index == track.checkpoints.count
        let gate = finish ? track.finishLine : track.checkpoints[index]
        if racer.missedCheckpoint {
            let offset = racer.position - gate.center
            let upstream = -offset.dot(gate.forward)
            let approach = track.gateApproach(gate).distance * HouseholdScale.coreUnitsPerWorldUnit
            let side = TMVector(x: -gate.forward.y, y: gate.forward.x)
            let heading = TMVector(x: cos(racer.heading), y: sin(racer.heading))
            let lateral = abs(offset.dot(side))
            let entry = gate.center - gate.forward * approach
            // A missed finish puts the player back at the start of the route.
            // Lead them along the deck (including its bridges) rather than
            // across the gap or the side of the bed towards a distant gate.
            if lateral > gate.width || upstream > gate.width {
                let upper = track.checkpointRouteDistances[index]
                let ahead = track.projectedDistance(at: racer.position, from: 0, through: upper) + 110
                return (ahead < upper - approach ? point(onRouteAt: ahead) : entry, true)
            }
            // A side approach must stay in return mode until inside the span.
            // Don't flip the arrow on the plane while driving back through it.
            if upstream <= 0 || lateral > gate.width / 2 ||
                (heading.dot(gate.forward) < 0 && upstream < approach * 0.75) {
                return (entry, true)
            }
            return (gate.center, false)
        }
        if !hasRouteGuidance { return (gate.center, false) }
        let lower = index == 0 ? 0 : track.checkpointRouteDistances[index - 1]
        let upper = finish ? track.routeLength : track.checkpointRouteDistances[index]
        // Look about 14 cm ahead so the arrow leads into a turn without skipping the approach.
        let ahead = track.projectedDistance(at: racer.position, from: lower, through: upper) + 110
        return (ahead < upper ? point(onRouteAt: ahead) : gate.center, false)
    }

    private func point(onRouteAt distance: Double) -> TMVector {
        var remaining = distance.truncatingRemainder(dividingBy: track.routeLength)
        if remaining < 0 { remaining += track.routeLength }
        for index in track.route.indices {
            let start = track.route[index]
            let end = track.route[(index + 1) % track.route.count]
            let length = start.distance(to: end)
            if remaining <= length { return start + (end - start) * (remaining / length) }
            remaining -= length
        }
        return track.route[0]
    }

    private func updateCamera(dt: Double) {
        let subjects = cameraSubjects
        guard !subjects.isEmpty else { return }
        let center = subjects.reduce(TMVector.zero) { $0 + $1.position } / Double(subjects.count)
        // Prediction follows actual movement, not an AI/checkpoint on another part of the table.
        let prediction: TMVector
        if subjects.count == 1 {
            let velocity = subjects[0].velocity
            prediction = velocity.normalized * min(55, velocity.length * 0.12)
        } else { prediction = .zero }
        let target = center + prediction
        cameraCenter += (target - cameraCenter) * min(1, dt * 5.5)
        let half = visibleHalfSize
        // The renderer fits both human subjects. Clamp a solo subject immediately on resize/rejoin.
        cameraCenter.x = clamped(cameraCenter.x, center.x - half.x * 0.55, center.x + half.x * 0.55)
        cameraCenter.y = clamped(cameraCenter.y, center.y - half.y * 0.55, center.y + half.y * 0.55)
    }

    private func beginFall(at index: Int) {
        let racer = racers[index]
        racers[index].driftChargeTime = 0
        racers[index].driftExitTime = 0
        racers[index].driftLockout = 0.45
        racers[index].isFalling = true
        racers[index].fallTime = 0
        racers[index].isBoosting = false
        // Return behind the last mandatory gate, keeping all earned gates and laps.
        // Teleporting cannot run crossing validation or award another gate.
        // AI rivals have already driven their dense itinerary: bring them
        // back locally so a wide gate sector doesn't trap them at the starting grid.
        let reached = !racer.isHuman
            ? min(racer.checkpointDistance, racer.progress)
            : racer.lapProgress.lastValidatedDistance(on: track)
        recoveries[racer.id] = Recovery(remaining: difficulty == .picnic ? 0.85 : 1.2,
            distance: max(Double(racer.completedLaps) * track.routeLength, reached - 100))
        recoveryCounts[racer.id, default: 0] += 1
        emit(.fall, racerID: racer.id)
    }

    private func rejoinRacer(at index: Int, distance: Double) {
        var racer = racers[index]
        var chosenDistance = max(0, distance)
        var safePosition: TMVector?
        // Search only backwards along validated route history for a supported, unoccupied place.
        search: for back in stride(from: 0.0, through: 480.0, by: 30.0) {
            let candidateDistance = max(Double(racer.completedLaps) * track.routeLength, distance - back)
            let origin = point(onRouteAt: candidateDistance)
            let tangent = (point(onRouteAt: candidateDistance + 1) - origin).normalized
            let lateral = TMVector(x: -tangent.y, y: tangent.x)
            // Match the segment selected below, including the first at a new lap.
            let withinLap = candidateDistance.truncatingRemainder(dividingBy: track.routeLength)
            let approach = withinLap > 0
                ? origin - point(onRouteAt: candidateDistance - min(0.001, withinLap)) : tangent
            let heading = atan2(approach.y, approach.x)
            for offset in [0.0, -42, 42, -68, 68] {
                let candidate = origin + lateral * offset
                let supported = [TMVector.zero, TMVector(x: 20, y: 0), TMVector(x: -20, y: 0),
                                 TMVector(x: 0, y: 20), TMVector(x: 0, y: -20)].allSatisfy { track.isSupported(candidate + $0) }
                let blocked = track.obstacles.contains { obstacle in
                    let relative = (candidate - obstacle.center).rotated(by: -obstacle.rotation)
                    let expanded = obstacle.size * 0.5 + TMVector(x: 26, y: 26)
                    if obstacle.footprint == .ellipse {
                        return TMVector(x: relative.x / expanded.x, y: relative.y / expanded.y).length < 1
                    }
                    return abs(relative.x) < expanded.x && abs(relative.y) < expanded.y
                }
                guard supported && !blocked else { continue }
                var arriving = racer
                arriving.position = candidate
                arriving.heading = heading
                arriving.jumpHeight = 0
                arriving.surface = track.surface(at: candidate)
                let occupied = racers.contains { other in
                    other.id != racer.id && !other.isEliminated && recoveries[other.id] == nil
                        && CarContact.between(arriving, other, on: track, clearance: 4, equalBumpers: mode == .sprint) != nil
                }
                if !occupied {
                    chosenDistance = candidateDistance
                    safePosition = candidate
                    break search
                }
            }
        }
        // Preserve the solitary time-trial recovery and its versioned recordings.
        // In a race, a blocked landing waits until the traffic clears.
        let soloFallback = mode == .timeTrial ? point(onRouteAt: chosenDistance) : nil
        guard let position = safePosition ?? soloFallback else {
            recoveries[racer.id] = Recovery(remaining: 0.1, distance: distance)
            return
        }
        let length = track.routeLength
        let lap = Int(chosenDistance / length)
        var remaining = chosenDistance - Double(lap) * length
        var validated = Double(lap) * length
        for segmentIndex in track.route.indices {
            let start = track.route[segmentIndex]
            let end = track.route[(segmentIndex + 1) % track.route.count]
            let segmentLength = start.distance(to: end)
            if remaining <= segmentLength {
                racer.checkpoint = (segmentIndex + 1) % track.route.count
                racer.checkpointDistance = validated
                racer.lastSegmentFraction = remaining / segmentLength
                racer.heading = atan2(end.y - start.y, end.x - start.x)
                break
            }
            remaining -= segmentLength
            validated += segmentLength
        }
        racer.position = position
        if chosenDistance <= Double(racer.completedLaps) * track.routeLength + 0.001 {
            racer.lapProgress.prepareForGridDeparture()
        }
        racer.navigationProgress = chosenDistance
        racer.progress = racer.lapProgress.distance(at: position, on: track, freeLaps: mode == .freeLaps && seasonStatus == nil)
        racer.speed = 150
        racer.velocity = TMVector(x: cos(racer.heading), y: sin(racer.heading)) * racer.speed
        racer.isEliminated = false; racer.isFalling = false; racer.fallTime = 0; racer.fallOriginElevation = 0
        racer.jumpHeight = 0; racer.jumpTime = 0; racer.jumpCooldown = 0.6
        racer.isBoosting = false; racer.boostCharge = min(racer.boostCharge, 0.6)
        racer.drift = 0; racer.collisionCooldown = 0.3
        racer.surface = track.surface(at: position)
        racer.reentryMark = RaceReentryMark(position: position, time: roundTime)
        racers[index] = racer
    }

    private var visibleHalfSize: TMVector {
        TMVector(x: viewportSize.x.isFinite && viewportSize.x > 0 ? viewportSize.x / 2 : 525,
                 y: viewportSize.y.isFinite && viewportSize.y > 0 ? viewportSize.y / 2 : 370)
    }

    private func coastRacer(at index: Int, dt: Double) {
        guard !racers[index].isEliminated else { return }
        racers[index].velocity = racers[index].velocity * exp(-4 * dt)
        racers[index].speed = racers[index].velocity.length
        racers[index].position += racers[index].velocity * dt
        racers[index].isBoosting = false
        racers[index].jumpHeight = max(0, racers[index].jumpHeight - dt * 3)
    }

    private func beginFinishing() {
        guard phase == .racing, let first = results.first else { return }
        let unfinished = racers.filter { !$0.isFinished }.sorted {
            $0.progress == $1.progress ? $0.id < $1.id : $0.progress > $1.progress
        }
        results += unfinished.map { RaceResult(racerID: $0.id, driver: $0.driver, rank: nil, finishTime: nil, isDNF: true) }
        for index in racers.indices where !racers[index].isFinished {
            racers[index].isEliminated = true
            racers[index].isFalling = false
        }
        recoveries.removeAll()
        roundWinnerID = first.racerID
        if mode == .sprint {
            for result in results {
                if let time = result.finishTime { sprintTotals[result.racerID, default: 0] += time }
            }
            if first.finishTime == results.last?.finishTime { roundWinnerID = nil }
        }
        phase = .finishing
        phaseTime = 0
    }

    private func publishResults() {
        guard phase == .finishing else { return }
        phaseTime = 0
        if mode == .sprint {
            phase = roundNumber == 1 ? .roundOver : .finished
            if phase == .finished {
                let a = racers[0].id, b = racers[1].id
                if let first = sprintTotals[a], let second = sprintTotals[b], first != second {
                    winnerID = first < second ? a : b
                }
            }
            emit(.roundWon, racerID: phase == .finished ? winnerID : roundWinnerID)
            return
        }
        guard let winner = roundWinnerID else { return }
        if mode.awardsCup { podiums.append(results.filter { !$0.isDNF }.map(\.racerID)) }
        if mode == .championship { scores[winner, default: 0] += 1 }
        if let status = seasonStatus {
            let season = SeasonChampionship.current
            var points = [String: Int]()
            for result in results {
                let value = result.rank.map { season.points[$0 - 1] } ?? 0
                scores[result.racerID, default: 0] += value
                points[result.racerID] = value
                cupRanks[result.racerID, default: []].append(result.rank ?? 5)
            }
            seasonResults.append(SeasonResult(stageID: status.stageID, points: points,
                order: results.filter { !$0.isDNF }.map(\.racerID)))
            if status.standalone || status.index + 1 == season.stages.count {
                winnerID = standings.first?.id
                phase = .finished
            } else { phase = .roundOver }
        } else if !mode.awardsCup {
            phase = .finished
        } else if mode.isCircuitCup {
            for result in results {
                scores[result.racerID, default: 0] += result.rank.map { 5 - $0 } ?? 0
                cupRanks[result.racerID, default: []].append(result.rank ?? 5)
            }
            if roundNumber == mode.itinerary.count {
                winnerID = standings.first?.id
                phase = .finished
            } else { phase = .roundOver }
        } else if scores[winner, default: 0] >= pointsToWin {
            winnerID = winner
            phase = .finished
        } else { phase = .roundOver }
        emit(.roundWon, racerID: winnerID ?? winner)
    }

    private func emit(_ kind: RaceEvent.Kind, racerID: String? = nil, intensity: Double = 1) {
        if events.count >= 100 { events.removeFirst() }
        events.append(RaceEvent(kind: kind, racerID: racerID, intensity: intensity))
    }

    private func randomUnit() -> Double {
        randomState = randomState &* 6364136223846793005 &+ 1442695040888963407
        return Double(randomState >> 11) / 9_007_199_254_740_992
    }
}

extension RaceEngine {
    /// Save only after points were published, before the next grid starts.
    public var cupResume: CupResume? {
        guard mode.awardsCup, phase == .roundOver,
              BreakfastTrack.allCircuits.contains(where: { $0.id == track.id }) else { return nil }
        let itinerary = mode.itinerary.map(\.id)
        return CupResume(rules: CupResume.currentRules, mode: mode.rawValue,
            difficulty: difficulty.rawValue, trackID: track.id,
            nextTrackID: mode.isCircuitCup ? itinerary[roundNumber] : track.id,
            driverIDs: racers.map { $0.driver.id }, humanCount: racers.filter(\.isHuman).count,
            roundNumber: roundNumber, scores: scores, seed: String(initialSeed),
            itinerary: itinerary, podiums: podiums)
    }

    /// Restore directly to the next countdown. Never republish the saved podium.
    public convenience init?(resuming save: CupResume) {
        guard save.rules == CupResume.currentRules,
              let mode = RaceMode(rawValue: save.mode), mode.awardsCup,
              let difficulty = RaceDifficulty(rawValue: save.difficulty),
              let seed = UInt64(save.seed), seed > 0, String(seed) == save.seed,
              let track = BreakfastTrack.allCircuits.first(where: { $0.id == save.trackID }),
              (1...2).contains(save.humanCount), save.driverIDs.count == 4,
              let player = Driver.roster.first(where: { $0.id == save.driverIDs[0] }) else { return nil }
        let second = save.humanCount == 2 ? Driver.roster.first { $0.id == save.driverIDs[1] } : nil
        self.init(player: player, secondPlayer: second, difficulty: difficulty, seed: seed, track: track, mode: mode)
        guard let ranks = save.validatedRanks(for: self) else { return nil }
        // Only the roster shuffle and grid offsets use the seeded generator. Replay
        // those draws in order, preserving lanes and the next race's AI behaviour.
        for _ in 0..<save.roundNumber {
            phase = .roundOver
            startNextRound()
        }
        cupRanks = ranks
        scores = save.scores
        podiums = save.podiums
    }
}

#if BALANCE_BENCHMARK
extension RaceEngine {
    /// Offline experiment only. Keep the four driver indices and their seeded
    /// offsets fixed, rotating the normal starting lanes around the test driver.
    convenience init(benchmarkGrid: [Driver], playerIndex: Int, slot: Int,
                     difficulty: RaceDifficulty, seed: UInt64, track: BreakfastTrack) {
        precondition(benchmarkGrid.count == 4 && Set(benchmarkGrid.map(\.id)).count == 4)
        precondition(benchmarkGrid.indices.contains(playerIndex) && benchmarkGrid.indices.contains(slot))
        self.init(player: benchmarkGrid[playerIndex], difficulty: difficulty, seed: seed, track: track)
        racers = benchmarkGrid.enumerated().map { index, driver in
            RacerState(id: driver.id, driver: driver, playerIndex: index == playerIndex ? 0 : nil,
                       position: .zero, heading: 0)
        }
        scores = Dictionary(uniqueKeysWithValues: benchmarkGrid.map { ($0.id, 0) })
        roundNumber = 1 + (slot + racers.count - playerIndex) % racers.count
        resetGrid()
        roundNumber = 1
    }
}
#endif
