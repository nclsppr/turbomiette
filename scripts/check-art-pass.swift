import AppKit
import Darwin
import Foundation
import RealityKit
import TurboMietteCore
import simd

/// Exercises the real Core -> RaceWorld event path without a renderer or images.
/// All RaceEvents below are emitted by normal physics and drainEvents().
@main struct CheckArtPass {
    @MainActor static func main() {
        setbuf(stdout, nil)
        let output = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first
                         ?? NSTemporaryDirectory() + "turbomiette-art-check")
        var reports: [[String: Any]] = []
        var failure: String?
        do {
            try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
            try Audit.checkGaragePlinth()
            try Audit.checkCorneringMotion()
            try Audit.checkRecoveryMotion()
            try Audit.checkTirePatterns()
            try Audit.checkTireTrails()
            try Audit.checkOutdoorPrints()
            try Audit.checkFinishingPrints()
            try Audit.checkJamDrops()
            try Audit.checkSandBounce()
            try Audit.checkLeafTumble()
            try Audit.checkCockpitTrails()
            let tracks: [(String, BreakfastTrack)] = [("kitchen", .standard), ("bedroom", .unicornBedroom), ("garage", .garageWorkshop)]
            for (name, track) in tracks {
                for (label, mode, duel) in [("solo-overview", RaceCameraMode.overview, false),
                                             ("solo-cockpit", .cockpit, false),
                                             ("duel-overview-fallback", .cockpit, true)] {
                    print("CHECK \(name) / \(label)")
                    reports.append(try Audit.run(name: name, track: track, label: label, mode: mode, duel: duel,
                                                 championship: name == "kitchen" && label == "solo-cockpit"))
                }
            }
            try Audit.require(reports.count == 9, "All three maps and all camera/player configurations must run")
            let suppressedHumanWins = reports.reduce(0) { $0 + ($1["normalHumanWinSuppressed"] as? Int ?? 0) }
            try Audit.require(suppressedHumanWins > 0, "The replay must cover a human round winner after that human's arrival")
            let championShows = reports.reduce(0) { $0 + ($1["championShows"] as? Int ?? 0) }
            try Audit.require(championShows == 1, "Exactly one real three-point championship must be celebrated")
        } catch { failure = String(describing: error) }
        let report: [String: Any] = [
            "status": failure == nil ? "pass" : "failed",
            "dateUTC": ISO8601DateFormatter().string(from: Date()),
            "scope": "Native production Core/RaceWorld event integration, no rendering, display FPS, audio listening, or physical-device claim",
            "os": ProcessInfo.processInfo.operatingSystemVersionString,
            "stepSeconds": 1.0 / 60,
            "assertions": Audit.assertionCount,
            "scenarios": reports,
            "failure": failure.map { $0 as Any } ?? NSNull()
        ]
        do {
            let data = try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys])
            try data.write(to: output.appendingPathComponent("check-result.json"), options: .atomic)
            print(String(decoding: data, as: UTF8.self))
            print("REPORT \(output.appendingPathComponent("check-result.json").path)")
        } catch {
            fputs("Cannot write native art-pass report: \(error)\n", stderr)
            exit(1)
        }
        if failure != nil { exit(1) }
    }
}

@MainActor private enum Audit {
    static var assertionCount = 0
    private static let dt = 1.0 / 60
    private static let viewport = CGSize(width: 1600, height: 1000)
    private static let maxFramesPerRound = 24_000
    private static var toneMappingSupported: Bool {
        if #available(macOS 27.0, *) { return true }
        return false
    }

    private static func exposure(in world: RaceWorld) -> Float? {
        if #available(macOS 27.0, *) { return world.camera.components[ToneMappingComponent.self]?.exposure }
        return nil
    }

    static func checkGaragePlinth() throws {
        guard let design = GaragePlinth.design else { throw Failure(description: "Missing garage profile") }
        let shape = design.geometry()
        try require(shape.indices.count == 1440 * 3 && shape.positions.count == 1728, "Garage mesh budget")
        try require(shape.positions.map(\.y).max() == 0.0025, "Deck above tire contact or too low")
        for i in stride(from: 0, to: shape.indices.count, by: 3) {
            let a = Int(shape.indices[i]), b = Int(shape.indices[i + 1]), c = Int(shape.indices[i + 2])
            let face = simd_cross(shape.positions[b] - shape.positions[a], shape.positions[c] - shape.positions[a])
            try require(simd_dot(face, shape.normals[a]) > 0, "Reversed or degenerate garage face")
        }
        for band in 0..<8 {
            for panel in 0..<12 {
                let last = (band * 12 + panel) * 18 + 16
                let next = (band * 12 + (panel + 1) % 12) * 18
                try require(shape.positions[last] == shape.positions[next] &&
                            shape.positions[last + 1] == shape.positions[next + 1], "Open garage seam")
                try require(shape.uv[last].x == 1 && shape.uv[next].x == 0, "Garage enamel panel UV")
            }
        }
        for kit in ["classic", "raid", "sprint"] {
            let accent = RacingCarPolish.colors(for: kit)?.accent ?? 0xFFD06B
            let pixels = design.pixels(accent: accent)
            func ink(_ x: Int, _ y: Int) -> UInt32 {
                let i = (y * 128 + x) * 4
                return UInt32(pixels[i]) << 16 | UInt32(pixels[i + 1]) << 8 | UInt32(pixels[i + 2])
            }
            try require(ink(64, 104) == accent && ink(80, 104) != accent, "Garage enamel star")
            for x in 0..<128 {
                try require(ink(x, 35) == accent && ink(x, 46) != ink(x, 57), "Garage checks and pinstripe")
            }
            let stand = GaragePedestal.make(accent: accent)
            try require(stand?.model?.materials.count == 1, "Garage pedestal missing its single enamel material")
        }
    }

    static func checkCorneringMotion() throws {
        let car = Entity()
        let motion = VehicleMotion(car: car)
        guard let body = car.findEntity(named: "Suspension") else {
            throw Failure(description: "Missing vehicle suspension")
        }
        // The lateral axis is unaffected by the separate pitch rotation.
        func lean() -> Float { -body.orientation.act([0, 0, 1]).y }
        for hz in [30, 60, 120] {
            let dt = 1 / Double(hz)
            var opposite: Float = 0
            for direction in [-1.0, 1.0] {
                motion.reset()
                let race = RaceEngine(player: Driver.roster[7], mode: .timeTrial)
                for tick in 0..<(5 * hz + hz / 5) {
                    race.update(dt: dt, input: RaceInput(steering: tick < 5 * hz ? 0 : direction))
                    motion.update(racer: race.racers[0], dt: dt, reduceMotion: false)
                }
                let bank = lean()
                try require(bank * Float(direction) < -0.01 && abs(bank) <= 0.095, "Outward bank at \(hz) Hz")
                if direction > 0 { try require(abs(bank + opposite) < 0.00001, "Asymmetric bank at \(hz) Hz") }
                opposite = bank
                motion.update(racer: race.racers[0], dt: 0, reduceMotion: false)
                try require(abs(lean() - bank) < 0.00001, "Pause changed the bank")
                motion.update(racer: race.racers[0], dt: 0, reduceMotion: true)
                try require(abs(lean()) < 0.00001, "Reduced motion retained bank while paused")
            }
        }

        motion.reset()
        let race = RaceEngine(player: Driver.roster[7], mode: .timeTrial)
        let step = 1.0 / 60
        for _ in 0..<(12 * 60) {
            race.updateDemo(dt: step)
            motion.update(racer: race.racers[0], dt: step, reduceMotion: false)
            if race.racers[0].jumpHeight > 0.02 {
                try require(abs(lean()) < 0.00001, "Airborne body retained cornering load")
                return
            }
        }
        throw Failure(description: "Expected the demonstration driver to jump in the kitchen")
    }

    static func checkRecoveryMotion() throws {
        for hz in [30, 60, 120] {
            let engine = RaceEngine(player: Driver.roster[7], mode: .timeTrial)
            let car = Entity(), step = 1 / Double(hz)
            let motion = VehicleMotion(car: car)
            guard let body = car.findEntity(named: "Suspension") else {
                throw Failure(description: "Missing vehicle suspension")
            }
            var recovered = false
            for tick in 0..<(9 * hz) {
                let previous = engine.racers[0]
                let turning = tick >= 5 * hz && tick < 5 * hz + hz / 10
                engine.update(dt: step, input: RaceInput(steering: turning ? -1 : 0))
                let racer = engine.racers[0]
                motion.update(racer: racer, dt: step, reduceMotion: false)
                if previous.isFalling && !racer.isFalling {
                    try require(previous.speed - racer.speed > 100, "Expected recovery speed change")
                    try require(abs(body.orientation.imag.x) < 0.00001, "False bank on re-entry at \(hz) Hz")
                    try require(abs(body.orientation.imag.z) < 0.00001, "False braking pitch on re-entry at \(hz) Hz")
                    engine.update(dt: step)
                    motion.update(racer: engine.racers[0], dt: step, reduceMotion: false)
                    try require(body.orientation.imag.z > 0, "Actual acceleration ignored after re-entry")
                    recovered = true
                    break
                }
            }
            try require(recovered, "No vehicle recovery at \(hz) Hz")
        }
    }

    static func checkTirePatterns() throws {
        for ids in [["rita"], ["gigi", "malia"], ["malia", "gigi"], ["malia", "malia-p2"]] {
            let atlas = TirePrintAtlas(racers: ids[...])
            let pixels = atlas.pixels(deep: 0x415884, rim: 0xF2FBFF)
            try require(pixels.count == 1024 * 32 * 4, "One print atlas per race")
            let split = ids.count == 2 && ids[1] != "malia-p2"
            for wheel in 0..<(ids.count * 2) {
                let id = ids[wheel / 2]
                func center(row: Int, level: Float) -> Double {
                    let (u, v) = atlas.bounds(wheel: wheel, level: level)
                    let left = Int(u * 1024), span = Int((v - u) * 1024)
                    var weight = 0.0, moment = 0.0
                    for x in (span / 2)..<span {
                        let a = max(0, Double(pixels[(row * 1024 + left + x) * 4 + 3]) - 135)
                        weight += a
                        moment += a * ((Double(x) + 0.5) * 2 / Double(span) - 1)
                    }
                    return weight == 0 ? 0 : moment / weight
                }
                let (u, v) = atlas.bounds(wheel: wheel, level: 15)
                try require(v - u == (split ? 1.0 / 32 : 1.0 / 16), "Wrong width for print tile")
                try require(center(row: 19, level: 0) == 0, "A faded print is still present")
                let sweep = center(row: 26, level: 15) - center(row: 19, level: 15)
                if id.hasPrefix("malia") {
                    try require(abs(sweep) < 0.04 && center(row: 19, level: 15) - center(row: 12, level: 15) > 0.35,
                                "Bricabrac lost its staggered blocks")
                } else {
                    try require(sweep > 0.06 && (sweep > 0.14) == (id == "gigi"), "Wrong pitch on \(id)")
                }
            }
        }
    }

    static func checkTireTrails() throws {
        for hz in [30, 60, 120] {
            for capacity in [12, 24] {
                var tire = TireTrail(capacity: capacity, life: 1.65)
                let step = 1 / Double(hz)
                for i in 0...hz {
                    let point = TMVector(x: 5.3 * Double(i) / Double(hz), y: 2)
                    tire.step(to: point, heading: 0, dt: step)
                }
                try require(tire.count == capacity, "Tire print pool did not wrap at \(hz) Hz")
                for i in 0..<capacity {
                    let mark = tire.stamp(i)
                    let x = Double(26 - i) * 0.2
                    try require(abs(mark.center.x - x) < 1e-8 && mark.center.y == 2, "Tire spacing at \(hz) Hz")
                    try require(abs(mark.age - (1 - x / 5.3)) < 1e-8, "Stamp age after interpolation")
                }
                try require(tire.opacity(0) > 0.99 && tire.opacity(capacity - 1) <= 0.25, "Tire print fade")
                // Breaking contact resets the spacing, not the fade of old marks.
                var stationary = tire
                let end = TMVector(x: 5.3, y: 2)
                for point: TMVector? in [nil, end, .zero] {
                    tire.step(to: point, heading: 0, dt: step)
                    stationary.step(to: end, heading: 0, dt: step)
                    for i in (capacity - 4)..<capacity {
                        try require(abs(tire.opacity(i) - stationary.opacity(i)) < 1e-8, "Tire fade changed on loss or return of contact")
                    }
                }
                for _ in 0..<(2 * hz) { tire.step(to: nil, heading: 0, dt: step) }
                try require(tire.count == 0, "Tire prints did not expire")
            }
        }
        var tire = TireTrail(capacity: 24, life: 1.05)
        tire.step(to: .zero, heading: 3.1, dt: dt)
        tire.step(to: TMVector(x: -0.41, y: 0), heading: -3.1, dt: dt)
        try require(tire.count == 2 && tire.stamp(1).forward.x < -0.999, "Turn across ±π reversed the tread")
        tire.step(to: nil, heading: 0, dt: dt)
        tire.step(to: .zero, heading: 0, dt: dt)
        tire.step(to: TMVector(x: 0.4, y: 0), heading: 0, dt: 0.16)
        tire.step(to: TMVector(x: 0.8, y: 0), heading: 0, dt: dt)
        tire.step(to: TMVector(x: 2.0, y: 0), heading: 0, dt: dt)
        try require(tire.count == 2, "Tire marks joined across a surface change, stall or recovery")
        tire.reset()
        tire.step(to: TMVector(x: 2.5, y: 0), heading: 0, dt: dt)
        try require(tire.count == 0, "New round kept a previous tire sample")
    }

    static func checkOutdoorPrints() throws {
        for track in BreakfastTrack.outdoorCircuits + SeasonChampionship.current.stages.map(\.track) {
            let other = track.specialStageID == nil ? Driver.roster[3] : nil
            let engine = RaceEngine(player: Driver.roster[7], secondPlayer: other, seed: 42, track: track,
                                    mode: .freeLaps, specialStageID: track.specialStageID)
            let root = Entity(), ids = engine.racers.map(\.id)
            let cars = Dictionary(uniqueKeysWithValues: ids.map { ($0, Entity()) })
            let effects = RacingVFX(parent: root, racerIDs: ids, track: track, players: other == nil ? 1 : 2)
            guard let prints = root.findEntity(named: "Outdoor tire prints") as? ModelEntity else {
                throw Failure(description: "Missing tire print mesh for \(track.name)")
            }
            try require(!prints.isEnabled && prints.model?.materials.count == 1, "Only one shared print material")
            func advance(_ step: Double, cockpit: Bool = false, economy: Bool = false) {
                effects.update(engine: engine, cars: cars, dt: step, reduceMotion: false,
                               conserveEffects: economy, cockpit: cockpit)
            }
            for _ in 0..<900 {
                engine.updateDemo(dt: dt)
                advance(dt)
                if prints.isEnabled { break }
            }
            try require(prints.isEnabled, "No tire prints in \(track.name)")
            engine.paused = true
            advance(dt)
            try require(prints.isEnabled, "Pause cleared existing tire prints")
            advance(0, cockpit: other == nil, economy: other != nil)
            try require(!prints.isEnabled, "Tire prints persisted in cockpit or power saving mode")
            if other == nil {
                // Camera changes in the pause menu synchronise with dt=0.
                // A paused frame with a positive dt must keep the same marks too.
                advance(dt, cockpit: true)
                advance(0)
                try require(prints.isEnabled, "A paused camera round trip erased the tire prints on \(track.name)")
                advance(0, cockpit: true)
                engine.paused = false
                advance(dt, cockpit: true)
            }
            advance(0)
            try require(!prints.isEnabled, "Tire prints returned after driving in cockpit or entering power saving mode")
            engine.paused = false
            advance(dt)
            try require(!prints.isEnabled, "The first draw at the same position revived retired marks")
        }
    }

    static func checkFinishingPrints() throws {
        guard let baron = Driver.roster.first(where: { $0.id == "baron" }) else {
            throw Failure(description: "Missing Baron for snow finish")
        }
        let engine = RaceEngine(player: baron, seed: 2, track: .christmasGarden)
        let root = Entity(), car = Entity(), id = engine.racers[0].id
        let effects = RacingVFX(parent: root, racerIDs: [id], track: engine.track, players: 1)
        guard let prints = root.findEntity(named: "Outdoor tire prints") as? ModelEntity else {
            throw Failure(description: "Missing snow prints")
        }
        let cars = [id: car]
        func advance() {
            engine.updateDemo(dt: dt)
            effects.update(engine: engine, cars: cars, dt: dt, reduceMotion: false, conserveEffects: false)
        }
        for _ in 0..<7200 {
            advance()
            if engine.phase == .finishing { break }
        }
        try require(engine.phase == .finishing && prints.isEnabled, "Snow prints erased at the line")
        engine.paused = true
        for _ in 0..<120 { advance() }
        try require(prints.isEnabled, "Snow prints aged while paused")
        engine.paused = false
        for _ in 0..<120 { advance() }
        try require(engine.phase == .finishing && !prints.isEnabled, "Snow prints must expire before results")
    }

    static func checkJamDrops() throws {
        let kitchen = BreakfastTrack.standard
        // Rounded positions from Lola's pass over the jam in the Web replay.
        // Expected world heights include the 0.026 clearance above the film.
        var wheel = SIMD3<Float>(5.0974, 0.026, -6.7916)
        wheel.y = RacingVFX.tireHeight(wheel, on: .jam, track: kitchen)
        try require(abs(wheel.y - 0.053541) < 0.00001, "Jam drop started below the curved film")
        let life: Float = 0.32, travel = life * 0.68
        let velocity = SIMD3<Float>(0.0909 / travel, 0.108, 0.0454 / travel)
        let climb = RacingVFX.tireClimb(on: .jam, from: wheel, velocity: velocity, life: Double(life), track: kitchen)
        func centre(_ t: Float) -> SIMD3<Float> {
            let distance = life * t * (1 - 0.32 * t)
            let height = 4 * velocity.y * t * (1 - t) + distance * climb
            return wheel + SIMD3<Float>(velocity.x * distance, height, velocity.z * distance)
        }
        let end = centre(1)
        try require(abs(end.y - 0.084170) < 0.00001, "Jam drop landed below the rising pulp")
        let downhill = RacingVFX.tireClimb(on: .jam, from: end, velocity: -velocity, life: Double(life), track: kitchen)
        try require(downhill == 0, "Jam pulled a descending drop down")
        for t: Float in [0.1, 0.5, 0.9] {
            let drop = RacingVFX.dropletPose(velocity: velocity, life: life, phase: t, stretch: 0.4, climb: climb)
            let tangent = simd_normalize(centre(t + 0.01) - centre(t - 0.01))
            try require(simd_dot(drop.rotation.act([0, 1, 0]), tangent) > 0.99999,
                        "Jam drop ignored the slope of the film")
        }
    }

    static func checkSandBounce() throws {
        guard let lola = Driver.roster.first(where: { $0.id == "lola" }) else {
            throw Failure(description: "Missing Lola for Seau express")
        }
        let engine = RaceEngine(player: lola, seed: 42, track: .sandboxSquare,
                                mode: .freeLaps, specialStageID: "seau-express")
        let units = HouseholdScale.coreUnitsPerWorldUnit
        for _ in 0..<3600 {
            engine.updateDemo(dt: dt)
            let racer = engine.racers[0]
            let height = engine.track.elevation(at: racer.position) / units
            guard height > 0.15, racer.speed >= 160, racer.jumpHeight < 0.02 else { continue }
            let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
            let axle = engine.track.rearTireSurfaces(at: racer.position, forward: forward)
            guard axle.left == .sand, axle.right == .wood else { continue }

            let car = Entity()
            car.position = [Float(racer.position.x / units), Float(height), -Float(racer.position.y / units)]
            car.orientation = simd_quatf(angle: Float(racer.heading), axis: [0, 1, 0])
            let effects = RacingVFX(parent: Entity(), racerIDs: [racer.id])
            // Skip the right tire tick so the first pooled grain comes from the left tire.
            let tick = 0.065
            effects.update(engine: engine, cars: [:], dt: tick, reduceMotion: false, conserveEffects: false)
            effects.update(engine: engine, cars: [racer.id: car], dt: tick, reduceMotion: false, conserveEffects: false)
            let life = 0.26 * (1 + 0.12 * Double(sin(Float(2.399963))))
            effects.update(engine: engine, cars: [:], dt: 0.75 * life - tick, reduceMotion: false, conserveEffects: false)
            guard let grain = effects.root.children.first, grain.isEnabled else {
                throw Failure(description: "No sand grain on Seau express")
            }
            try require(abs(grain.position.y - 0.012) < 0.00001, "Sand bounced above the floor on Seau express")
            return
        }
        throw Failure(description: "Missing split axle on Seau express")
    }

    static func checkLeafTumble() throws {
        let engine = RaceEngine(player: Driver.roster[0], seed: 42, track: .forestPicnic,
                                mode: .freeLaps, specialStageID: "grand-detour")
        for _ in 0..<900 {
            engine.updateDemo(dt: dt)
            if engine.racers[0].speed >= 160 { break }
        }
        let racer = engine.racers[0]
        let forward = TMVector(x: cos(racer.heading), y: sin(racer.heading))
        let axle = engine.track.rearTireSurfaces(at: racer.position, forward: forward)
        try require(racer.speed >= 160 && axle.right == .earth, "Missing forest launch on Le grand détour")
        let root = Entity(), car = Entity()
        let effects = RacingVFX(parent: root, racerIDs: [racer.id])
        // The first slot uses the first spin. Compare the real pooled head
        // with the Web matrix at launch and after the driver has turned.
        let spin: Float = 2.399963, yaw = Float(racer.heading) + spin
        let variance = sin(spin), life = 0.42 * (1 + 0.12 * Double(variance))
        let size: Float = 0.036 * (0.9 + 0.18 * variance + 0.16 * Float(racer.drift))
        var age = 0.0
        for step in [0.065, 0.15] {
            if age > 0 { engine.updateDemo(dt: step) }
            effects.update(engine: engine, cars: [racer.id: car], dt: step, reduceMotion: false, conserveEffects: false)
            guard let leaf = effects.root.children.first, leaf.isEnabled else {
                throw Failure(description: "No leaf in the first tire debris slot")
            }
            age += step
            let t = Float(age / life)
            let flutter = 0.048 * 4 * t * (1 - t) * sin(spin + 8 * t)
            let x = spin + 4 * t, z = 3 * t + 12 * flutter
            let axis = SIMD3<Float>(cos(yaw) * cos(z),
                cos(x) * sin(z) + sin(x) * cos(z) * sin(yaw),
                sin(x) * sin(z) - cos(x) * cos(z) * sin(yaw))
            let scale = SIMD3<Float>(1.6, 0.24, 1) * (2 * size * (1 - t * t))
            try require(simd_length(leaf.orientation.act([1, 0, 0]) - axis) < 0.00001,
                        "Leaf lost its launch heading or fluttered around the wrong axis")
            try require(simd_length(leaf.scale - scale) < 0.00001, "Leaf size ignored the tire force")
        }
    }

    static func checkCockpitTrails() throws {
        let engine = RaceEngine(player: Driver.roster[0], seed: 42, track: .forestPicnic,
                                mode: .freeLaps, specialStageID: "grand-detour")
        for _ in 0..<1_600 {
            engine.updateDemo(dt: dt)
            if engine.racers.contains(where: { !$0.isHuman && $0.isBoosting }) { break }
        }
        engine.update(dt: dt, input: RaceInput(boost: true))
        guard let player = engine.player, player.isBoosting, player.speed > 160,
              let rival = engine.racers.first(where: { !$0.isHuman && $0.isBoosting }) else {
            throw Failure(description: "Missing simultaneous turbos on Le grand détour")
        }
        // Separate the two exhausts and the reward so each can be counted
        // independently of ring order, including after a budget change.
        let cars = [player.id: Entity(), rival.id: Entity()]
        cars[rival.id]?.position = [8, 0, 0]
        for economy in [false, true] {
            let effects = RacingVFX(parent: Entity(), racerIDs: [player.id, rival.id])
            let tick = economy ? 0.16 : 0.065, jets = economy ? 2 : 4
            func advance(_ step: Double, cockpit: Bool) {
                effects.update(engine: engine, cars: cars, dt: step, reduceMotion: false,
                               conserveEffects: economy, cockpit: cockpit)
            }
            func visible(near x: Float) -> Int {
                effects.root.children.filter { $0.isEnabled && abs($0.position.x - x) < 2 }.count
            }
            advance(tick, cockpit: false)
            effects.burst(at: [16, 0, 0], tint: 0xFFE339, count: 1, conserveEffects: economy)
            let before = poses(in: effects.root)
            try require(visible(near: 0) == jets + 4 + (economy ? 0 : 1), "Missing player trail before camera cut")
            engine.paused = true
            advance(0, cockpit: true)
            advance(dt, cockpit: true)
            try require(visible(near: 0) == 0 && visible(near: 8) == jets + 4 && visible(near: 16) == 2,
                        "Paused camera cut hid the wrong trail")
            advance(0, cockpit: false)
            try require(poses(in: effects.root) == before, "A paused round trip changed the frozen pool")
            advance(0, cockpit: true)
            engine.paused = false
            advance(tick, cockpit: true)
            try require(effects.activeParticleCount == 5 && visible(near: 0) == 0
                        && visible(near: 8) == jets + 8 && visible(near: 16) == 2,
                        "Cockpit must keep both rival trails and the reward")
            advance(0.001, cockpit: false)
            try require(visible(near: 0) == jets, "Stale particles returned with the player's exhaust")
            advance(tick, cockpit: false)
            try require(visible(near: 0) > jets, "Trail did not resume in overview")

            if !economy {
                // Newer player debris must not evict older visible rewards
                // when switching to the 20-slot budget on the same frame.
                effects.reset()
                effects.burst(at: [16, 0, 0], tint: 0xFFE339, count: 18, conserveEffects: false)
                advance(tick, cockpit: false)
                effects.update(engine: engine, cars: cars, dt: 0.001, reduceMotion: false, conserveEffects: true, cockpit: true)
                try require(effects.activeParticleCount == 20 && visible(near: 16) == 36,
                            "Hidden trail displaced a reward during thermal fallback")
            }
        }

        // A skipped touchdown must not produce four new chips on return.
        let kitchen = RaceEngine(player: Driver.roster[0], seed: 42, mode: .freeLaps)
        for _ in 0..<1_200 {
            kitchen.updateDemo(dt: dt)
            if kitchen.racers[0].jumpHeight >= 0.02 { break }
        }
        let control = RacingVFX(parent: Entity(), racerIDs: [player.id])
        let switched = RacingVFX(parent: Entity(), racerIDs: [player.id])
        func sample(_ fx: RacingVFX, cockpit: Bool) {
            fx.update(engine: kitchen, cars: cars, dt: 0.001, reduceMotion: false, conserveEffects: false, cockpit: cockpit)
        }
        sample(control, cockpit: false)
        sample(switched, cockpit: false)
        for _ in 0..<180 {
            kitchen.updateDemo(dt: dt)
            if kitchen.racers[0].jumpHeight < 0.02 { break }
        }
        sample(control, cockpit: false)
        sample(switched, cockpit: true)
        sample(switched, cockpit: false)
        try require(control.activeParticleCount == 4 && switched.activeParticleCount == 0,
                    "A landing in the cockpit was replayed on return to overview")
    }

    private static func checkFreshRacingBurst(engine: RaceEngine, context: String) throws -> [String: Any] {
        let root = Entity()
        let effects = RacingVFX(parent: root, racerIDs: [])
        let fixedIDs = effects.root.children.map { ObjectIdentifier($0) }
        try require(fixedIDs.count == 144, "\(context): fresh racing fixture must use the actual 72-slot head/tail pool")
        func rgb(_ color: NSColor) -> SIMD3<Double>? {
            guard let value = color.usingColorSpace(.sRGB) else { return nil }
            return [Double(value.redComponent), Double(value.greenComponent), Double(value.blueComponent)]
        }
        func inspectTrails(_ label: String) throws {
            let parts = Array(effects.root.children)
            for i in stride(from: 0, to: parts.count, by: 2) where parts[i].isEnabled {
                let head = parts[i], tail = parts[i + 1]
                let tip = tail.position + tail.orientation.act([0, tail.scale.y / 2, 0])
                try require(tail.isEnabled && simd_length(tip - head.position) < 0.00001,
                            "\(context): \(label) detached the trail in slot \(i / 2)")
            }
        }
        func inspect(origin: SIMD3<Float>, tint: UInt32, count: Int, label: String) throws {
            let enabled = effects.root.children.filter(\.isEnabled)
            try require(effects.activeParticleCount == count, "\(context): \(label) did not expose its exact particle count immediately")
            try require(enabled.count == count * 2, "\(context): \(label) must immediately enable exactly one head and trail per particle")
            guard let expected = rgb(nativeColor(tint)) else { throw Failure(description: "\(context): expected racing tint cannot convert to sRGB") }
            for entity in enabled {
                let scale = entity.scale
                try require(scale.x.isFinite && scale.y.isFinite && scale.z.isFinite
                            && scale.x > 0 && scale.y > 0 && scale.z > 0
                            && scale.x < 0.16 && scale.y < 0.16 && scale.z < 0.16,
                            "\(context): \(label) exposed a unit-sized or invalid pooled mesh before the next tick")
                try require(simd_length(entity.position - origin) < 0.16,
                            "\(context): \(label) enabled a stale/origin mesh away from the emitted point")
                guard let model = entity as? ModelEntity, let material = model.model?.materials.first as? PhysicallyBasedMaterial,
                      let base = rgb(material.baseColor.tint), let emission = rgb(material.emissiveColor.color) else {
                    throw Failure(description: "\(context): \(label) lacks the real tinted emissive racing material")
                }
                try require(simd_length(base - expected) < 0.002 && simd_length(emission - expected) < 0.002
                            && material.emissiveIntensity > 0,
                            "\(context): \(label) retained a stale/default material tint before the next tick")
            }
            try require(effects.root.children.map { ObjectIdentifier($0) } == fixedIDs,
                        "\(context): \(label) allocated/replaced scene entities instead of reusing the pool")
            try inspectTrails(label)
        }
        let tireCases: [(SIMD3<Float>, SurfaceKind, String, Float)] = [
            ([5.6, 0.026, -6.8], .jam, "breakfast", 0.096729),
            ([5.6, 0.136, -6.8], .jam, "breakfast", 0.136),
            ([5.9, 0.026, -6.46], .jam, "breakfast", 0.050637),
            ([5.9, 0.026, -6.41], .jam, "breakfast", 0.026),
            ([5.6, 0.026, -6.8], .coffee, "breakfast", 0.026),
            ([12.4, 0.026, -2], .ruler, "breakfast", 0.0644),
            ([12.4, 0.0644, -2], .table, "breakfast", 0.026),
            ([16.7, 0.136, -2.8], .table, "breakfast", 0.026),
            ([17.2, 0.026, -2.48], .toast, "breakfast", 0.136),
            ([14.1, 0.026, -9], .cloth, "unicorn-bedroom", 0.080),
            ([14.1, 0.026, -14], .wood, "unicorn-bedroom", 0.026),
            ([3.54, 4.026, -13.044], .wood, "unicorn-bedroom", 3.966),
            ([8.93, 4.026, -15.2], .wood, "unicorn-bedroom", 3.976),
            ([8.76, 4.057, -15.2], .cloth, "unicorn-bedroom", 4.026),
            ([14.1, 4.25, -9], .cloth, "unicorn-bedroom", 4.25),
            ([19.07, 0.026, -15.2], .wood, "unicorn-bedroom", 0.076),
            ([3.2, 0.026, -2.93], .wood, "unicorn-bedroom", 0.076),
            ([19.07, 0.026, -15.2], .wood, "sandbox-square", 0.026),
            ([14, 0.026, -15.2], .wood, "unicorn-bedroom", 0.026),
            ([14.1, 0.026, -9], .cloth, "forest-picnic", 0.026),
            ([1, -0.01, -1], .sand, "sandbox-square", 0.026),
            ([14.18, 0.161, -14.4], .sand, "sandbox-square", 0.026),
            ([14.18, 0.161, -14.4], .earth, "sandbox-square", 0.161),
            ([10.72, 0.026, -15.92], .wood, "sandbox-square", 0.206),
            ([15.52, 0.026, -17.44], .wood, "forest-picnic", 0.166),
            // A level chassis at the crest must not lift the chip off the slope.
            ([12.54, 0.386, -15.92], .wood, "sandbox-square", 0.371),
            ([16.576, 0.306, -17.44], .wood, "forest-picnic", 0.278)
        ]
        for (point, surface, trackID, expected) in tireCases {
            guard let course = BreakfastTrack.allCircuits.first(where: { $0.id == trackID }) else {
                throw Failure(description: "\(context) unknown course \(trackID)")
            }
            let actual = RacingVFX.tireHeight(point, on: surface, track: course)
            try require(abs(actual - expected) < 0.00001, "\(context) wrong tire height on \(trackID) \(surface)")
        }
        // Face either direction along the kitchen table, straddling the rotated crust.
        let kitchen = BreakfastTrack.standard
        let edge = TMVector(x: 17.2 - 0.4 * sin(1.07), y: 2.48 + 0.4 * cos(1.07))
        for direction: Double in [-1, 1] {
            let forward = TMVector(x: direction, y: 0)
            let position = (edge + forward * 0.155) * HouseholdScale.coreUnitsPerWorldUnit
            let rear = kitchen.rearTireSurfaces(at: position, forward: forward)
            guard let left = rear.left, let right = rear.right else {
                throw Failure(description: "\(context) missing kitchen wheel")
            }
            try require(left == (direction > 0 ? .table : .toast) && right == (direction > 0 ? .toast : .table),
                        "\(context) test wheels must straddle the crust")
            let wheel = SIMD3<Float>(Float(edge.x), 0.095, -Float(edge.y))
            let l = RacingVFX.tireHeight(wheel, on: left, track: kitchen)
            let r = RacingVFX.tireHeight(wheel, on: right, track: kitchen)
            try require(abs(r - l - Float(direction) * 0.11) < 0.00001,
                        "\(context) both kitchen tires followed the chassis")
        }
        guard let detour = SeasonChampionship.current.stages.first(where: { $0.id == "grand-detour" })?.track else {
            throw Failure(description: "\(context) missing forest special")
        }
        for course in [BreakfastTrack.forestPicnic, detour] {
            // Straddle each side of the root with the chassis halfway up the slope.
            for side: Float in [-1, 1] {
                let north = 17.44 + side * 1.44
                let soil = SIMD3<Float>(15.52, 0.166, -(north + side * 0.146))
                let wood = SIMD3<Float>(15.52, 0.166, -(north - side * 0.146))
                func material(_ wheel: SIMD3<Float>) -> SurfaceKind {
                    course.surface(at: TMVector(x: Double(wheel.x), y: -Double(wheel.z)) * HouseholdScale.coreUnitsPerWorldUnit)
                }
                try require(material(soil) == .earth && material(wood) == .wood,
                            "\(context) test wheels must straddle the root")
                let leaf = RacingVFX.tireHeight(soil, on: .earth, track: course)
                let chip = RacingVFX.tireHeight(wood, on: .wood, track: course)
                try require(abs(leaf - 0.026) < 0.00001 && abs(chip - 0.166) < 0.00001,
                            "\(context) earth must leave the ground beside the raised root")
            }
        }
        let ramps: [(SIMD3<Float>, SIMD3<Float>)] = [
            ([19.07, 0.076, -15.2], [-0.5, 0.05, 0]),
            ([3.2, 0.076, -2.93], [0, 0.05, -0.5])
        ]
        for (wheel, velocity) in ramps {
            let climb = RacingVFX.tireClimb(on: .wood, from: wheel, velocity: velocity, life: 0.23, track: .unicornBedroom)
            let reverse = RacingVFX.tireClimb(on: .wood, from: wheel, velocity: -velocity, life: 0.23, track: .unicornBedroom)
            try require(abs(climb - 0.5 / 2.6) < 0.00001 && reverse == 0,
                        "\(context): wood spray must clear the rising ramp and stay free downhill")
        }
        let outdoorSlopes: [(String, SIMD3<Float>, Float)] = [
            ("seau-express", [10.72, 0.206, -15.92], 0.36 / 3.36),
            ("grand-detour", [15.52, 0.166, -17.44], 0.28 / 1.76)
        ]
        for (id, wheel, slope) in outdoorSlopes {
            guard let course = SeasonChampionship.current.stages.first(where: { $0.id == id })?.track else {
                throw Failure(description: "\(context) unknown stage \(id)")
            }
            let raised = wheel + SIMD3<Float>(0, 0.02, 0)
            let launch = RacingVFX.tireHeight(raised, on: .wood, track: course)
            try require(abs(launch - wheel.y) < 0.00001, "\(context) floating wood chip on \(id)")
            let uphill = RacingVFX.tireClimb(on: .wood, from: wheel, velocity: [0.5, 0.05, 0], life: 0.23, track: course)
            let downhill = RacingVFX.tireClimb(on: .wood, from: wheel, velocity: [-0.5, 0.05, 0], life: 0.23, track: course)
            try require(abs(uphill - slope * 0.5) < 0.00001 && downhill == 0,
                        "\(context) wrong wood spray on \(id)")
        }
        let velocity = SIMD3<Float>(-0.5, 0.103, 0.38), life: Float = 0.27
        func centre(_ t: Float) -> SIMD3<Float> {
            let distance = life * t * (1 - 0.32 * t)
            return [velocity.x * distance, 4 * velocity.y * t * (1 - t), velocity.z * distance]
        }
        for t: Float in [0.1, 0.5, 0.9] {
            let drop = RacingVFX.dropletPose(velocity: velocity, life: life, phase: t, stretch: 0.8)
            let tangent = simd_normalize(centre(t + 0.01) - centre(t - 0.01))
            try require(simd_dot(drop.rotation.act([0, 1, 0]), tangent) > 0.99999,
                        "\(context): coffee drop turned away from its trajectory")
            let s = drop.scale
            try require(abs(s.x * s.y * s.z - 1) < 0.00001 && (t == 0.5 ? s.y == 1 : s.y > s.x),
                        "\(context): wrong coffee drop volume or shape")
        }
        let phases: [Float] = [0.375, 0.74999, 0.75, 0.75001, 0.875, 1]
        let sand = phases.map { RacingVFX.sandFlight(phase: $0, rise: 0.068) }
        let impact = sand[2]
        try require(abs(impact.height + 0.014) < 0.00001 && sand[4].height > impact.height
                    && sand[4].height < sand[0].height && sand[5].height < impact.height,
                    "\(context): sand did not settle after one small bounce")
        try require(abs(sand[1].travel - impact.travel) < 0.00001 && sand[1].travel < impact.travel
                    && sand[3].travel > impact.travel && sand[3].travel - impact.travel < impact.travel - sand[1].travel,
                    "\(context): sand skipped forward or accelerated at the bounce")
        let firstOrigin = SIMD3<Float>(4.25, 0.65, -2.8)
        let firstTint: UInt32 = 0x36E8FF
        effects.burst(at: firstOrigin, tint: firstTint, count: 8, conserveEffects: false)
        try inspect(origin: firstOrigin, tint: firstTint, count: 8, label: "fresh burst")
        let firstPose = poses(in: effects.root)
        effects.update(engine: engine, cars: [:], dt: 0, reduceMotion: false, conserveEffects: false)
        try require(poses(in: effects.root) == firstPose, "\(context): dt=0 changed a fresh burst")
        try inspect(origin: firstOrigin, tint: firstTint, count: 8, label: "fresh burst after dt=0")
        let originalPause = engine.paused
        engine.paused = true
        for _ in 0..<30 { effects.update(engine: engine, cars: [:], dt: dt, reduceMotion: false, conserveEffects: false) }
        engine.paused = originalPause
        try require(poses(in: effects.root) == firstPose, "\(context): pause changed a fresh burst before its first tick")
        try inspect(origin: firstOrigin, tint: firstTint, count: 8, label: "fresh burst after pause")
        let first = Array(effects.root.children.prefix(16))
        let launch = first.map { $0.transform }
        for _ in 0..<10 {
            effects.update(engine: engine, cars: [:], dt: dt, reduceMotion: false, conserveEffects: false)
            try inspectTrails("moving burst")
        }
        for i in stride(from: 0, to: first.count, by: 2) {
            let head = first[i], tail = first[i + 1]
            try require(head.isEnabled && head.position != firstOrigin && head.scale.x < launch[i].scale.x,
                        "\(context): spark failed to advance and fade")
            try require(tail.scale == launch[i + 1].scale && tail.orientation.vector == launch[i + 1].rotation.vector,
                        "\(context): a live trail changed its emission axis or length")
        }
        effects.reset()
        try require(effects.activeParticleCount == 0 && effects.root.children.allSatisfy { !$0.isEnabled },
                    "\(context): racing reset left a fresh mesh enabled")
        // Fill every slot so previously-used slots are necessarily reused,
        // rather than merely selecting untouched slots after reset.
        let secondOrigin = SIMD3<Float>(9.5, 1.1, -7.25)
        let secondTint: UInt32 = 0xFF3BA6
        effects.burst(at: secondOrigin, tint: secondTint, count: 72, conserveEffects: false)
        try inspect(origin: secondOrigin, tint: secondTint, count: 72, label: "reused full pool after reset")
        effects.update(engine: engine, cars: [:], dt: 0, reduceMotion: false, conserveEffects: false)
        try inspect(origin: secondOrigin, tint: secondTint, count: 72, label: "reused pool at dt=0")
        let economyOrigin = SIMD3<Float>(-2.75, 0.45, 5.25)
        // No reset during a thermal transition. The complete old range must
        // vanish immediately even when a new event lands in that same frame.
        effects.burst(at: economyOrigin, tint: 0xFFE339, count: 100, conserveEffects: true)
        try inspect(origin: economyOrigin, tint: 0xFFE339, count: 20, label: "live switch to economy pool")
        effects.burst(at: secondOrigin, tint: secondTint, count: 72, conserveEffects: false)
        try inspect(origin: secondOrigin, tint: secondTint, count: 72, label: "full pool after thermal recovery")
        effects.update(engine: engine, cars: [:], dt: dt, reduceMotion: false, conserveEffects: true)
        effects.burst(at: economyOrigin, tint: 0xFFE339, count: 20, conserveEffects: true)
        try inspect(origin: economyOrigin, tint: 0xFFE339, count: 20, label: "economy burst on transition frame")
        effects.reset()
        effects.burst(at: economyOrigin, tint: 0xFFE339, count: 100, conserveEffects: true)
        try inspect(origin: economyOrigin, tint: 0xFFE339, count: 20, label: "bounded fresh economy burst")
        for expected in [20, 20, 6, 0] {
            effects.update(engine: engine, cars: [:], dt: 0.25, reduceMotion: false, conserveEffects: true)
            try require(effects.activeParticleCount == expected, "\(context): sparks linger after a stalled frame")
        }
        effects.reset()

        // A small burst must not evict the last four sparks while older
        // ones from the same frame remain on screen. Count only the heads.
        func checkOrigins(_ expected: [Int]) throws {
            let parts = Array(effects.root.children)
            let heads = stride(from: 0, to: parts.count, by: 2).map { parts[$0] }.filter(\.isEnabled)
            let counts = [firstOrigin, secondOrigin, economyOrigin].map { origin in
                heads.filter { simd_length($0.position - origin) < 0.00001 }.count
            }
            try require(counts == expected && effects.activeParticleCount == heads.count
                        && heads.count == expected.reduce(0, +) && parts.filter(\.isEnabled).count == 2 * heads.count,
                        "\(context): thermal transition changed recent bursts \(counts), expected \(expected)")
            try require(parts.map { ObjectIdentifier($0) } == fixedIDs, "\(context): thermal transition replaced entities")
            try inspectTrails("mixed bursts")
        }
        effects.burst(at: firstOrigin, tint: firstTint, count: 20, conserveEffects: false)
        effects.burst(at: secondOrigin, tint: secondTint, count: 4, conserveEffects: false)
        try checkOrigins([20, 4, 0])
        effects.burst(at: economyOrigin, tint: 0xFFE339, count: 1, conserveEffects: true)
        try checkOrigins([15, 4, 1])
        effects.burst(at: secondOrigin, tint: secondTint, count: 1, conserveEffects: false)
        try checkOrigins([15, 5, 1])
        effects.burst(at: economyOrigin, tint: 0xFFE339, count: 1, conserveEffects: true)
        try checkOrigins([13, 5, 2])
        effects.reset()
        return ["status": "passed", "freshCount": 8, "reusedCount": 72, "economyCount": 20,
                "fixedModels": fixedIDs.count, "liveBudgetTransition": true, "zeroDTAndPauseNoUnitMesh": true, "materialTintChecked": true,
                "scope": "Real RacingVFX bursts before the next update, including live thermal transitions; no synthetic RaceEvent or rendering"]
    }

    private static func checkShadowTransitions(in world: RaceWorld, engine: RaceEngine, duel: Bool,
                                               context: String) throws -> [String: Any] {
        guard #available(macOS 27.0, *) else { return ["status": "not-supported-on-this-OS"] }
        guard let sun = world.root.findEntity(named: "Turbo Miette key light") as? DirectionalLight,
              let originalShadow = sun.components[DirectionalLightComponent.Shadow.self] else {
            throw Failure(description: "\(context): installed production sun shadow component missing")
        }
        let originalMode = world.cameraMode
        let originalViewport = engine.viewportSize
        defer {
            world.cameraMode = originalMode
            world.sync(engine: engine, dt: 0)
            sun.components.set(originalShadow)
            engine.viewportSize = originalViewport
        }
        func installed(_ count: Int, _ transition: String) throws {
            guard let shadow = sun.components[DirectionalLightComponent.Shadow.self] else {
                throw Failure(description: "\(context): \(transition) removed the real sun shadow component")
            }
            try require(shadow.cascades == .fixed(count, bias: 0.35),
                        "\(context): \(transition) did not install the expected \(count) shadow cascade(s)")
        }
        let state = ProcessInfo.processInfo.thermalState
        let machineConserving = state == .serious || state == .critical
        // Fixed scene fixtures, inspected after actual RaceWorld transitions.
        // The real thermal branch may keep either view at one cascade. The
        // direct economy API below covers restoration independently of heat.
        let modeFixtures: [(RaceCameraMode, Int)] = duel || machineConserving
            ? [(.overview, 1), (.cockpit, 1), (.overview, 1)]
            : [(.overview, 1), (.cockpit, 3), (.overview, 1)]
        for (mode, expected) in modeFixtures {
            world.cameraMode = mode
            world.sync(engine: engine, dt: 0)
            try installed(expected, "RaceWorld camera transition to \(mode.rawValue)")
            if duel {
                try require(world.effectiveCameraMode == .overview, "\(context): duel shadow transition must use the effective overview camera")
            }
        }
        let normalFixtures: [(RaceCameraMode, Int)] = duel
            ? [(.overview, 1), (.cockpit, 1)] : [(.overview, 1), (.cockpit, 3)]
        for (mode, restoredCount) in normalFixtures {
            world.cameraMode = mode
            world.sync(engine: engine, dt: 0)
            StudioLighting.setConservingEffects(false, on: world.root, cameraMode: world.effectiveCameraMode)
            try installed(restoredCount, "normal scene in \(mode.rawValue)")
            StudioLighting.setConservingEffects(true, on: world.root, cameraMode: world.effectiveCameraMode)
            try installed(1, "economy enabled in \(mode.rawValue)")
            StudioLighting.setConservingEffects(false, on: world.root, cameraMode: world.effectiveCameraMode)
            try installed(restoredCount, "normal restoration in \(mode.rawValue)")
        }
        return ["status": "passed", "realCameraTransitions": modeFixtures.count,
                "economyAndRestorationViews": normalFixtures.count,
                "machineConservingAtStart": machineConserving,
                "scope": "Installed RealityKit shadow component after camera/economy transitions; no physical heating or GPU cadence measurement"]
    }

    struct Failure: Error, CustomStringConvertible {
        let description: String
    }

    static func require(_ value: @autoclosure () -> Bool, _ message: String) throws {
        assertionCount += 1
        if !value() { throw Failure(description: message) }
    }

    private struct Pose: Equatable {
        let name: String
        let position: SIMD3<Float>
        let scale: SIMD3<Float>
        let rotation: SIMD4<Float>
        let enabled: Bool
        let lightIntensity: Float?
    }

    private static func poses(in entity: Entity) -> [Pose] {
        var result = [Pose(name: entity.name, position: entity.position, scale: entity.scale,
                           rotation: entity.orientation.vector, enabled: entity.isEnabled,
                           lightIntensity: entity.components[PointLightComponent.self]?.intensity)]
        for child in entity.children { result += poses(in: child) }
        return result
    }

    // Compare the six book frames with the baked Web boxes in millimetres.
    // The thin page block would disappear at one end of a sheared cover.
    private static func checkBindings(in world: RaceWorld) throws {
        for id in ["bedtime-books", "corner-books"] {
            guard let stack = world.root.findEntity(named: id) else { throw Failure(description: id) }
            for i in 0..<3 {
                let label = "Picture book \(i + 1)"
                guard let book = stack.findEntity(named: label) else { throw Failure(description: label) }
                let x = book.orientation.act([book.scale.x, 0, 0]) * stack.scale * 125
                let z = book.orientation.act([0, 0, book.scale.z]) * stack.scale * 125
                let halfWidth: Float = i == 1 ? 110 : 109.78
                let halfDepth: Float = i == 1 ? 81 : 81.24
                let angle: Float = Float(i - 1) * 0.09011
                try require(abs(simd_length(x) * 0.5 - halfWidth) < 0.1, label + " page width")
                try require(abs(simd_length(z) * 0.45 - halfDepth) < 0.1, label + " page depth")
                try require(abs(atan2(-x.z, x.x) - angle) < 0.0002, label + " binding angle")
                try require(abs(simd_dot(simd_normalize(x), simd_normalize(z))) < 0.0001, label + " shear")
            }
        }
    }

    static func run(name: String, track: BreakfastTrack, label: String, mode: RaceCameraMode,
                    duel: Bool, championship: Bool) throws -> [String: Any] {
        let context = "\(name)/\(label)"
        let engine = RaceEngine(player: Driver.roster[6], secondPlayer: duel ? Driver.roster[7] : nil,
                                difficulty: .picnic, seed: 42, track: track)
        let world = RaceWorld()
        world.cameraMode = mode
        let kit = duel ? "raid" : mode == .cockpit ? "sprint" : "standard"
        world.setBodyKits([kit, "sprint"])
        world.build(engine: engine)
        world.resize(size: viewport, engine: engine)
        if track.id == "unicorn-bedroom" { try checkBindings(in: world) }
        let humans = engine.racers.filter(\.isHuman).sorted { ($0.playerIndex ?? 0) < ($1.playerIndex ?? 0) }
        let humanIDs = Set(humans.map(\.id))
        for racer in engine.racers {
            guard let car = world.cars[racer.id], let body = car.findEntity(named: "Suspension") else {
                throw Failure(description: "\(context): missing car suspension for \(racer.id)")
            }
            let parts = body.children.filter { $0.name.hasPrefix("Body kit ") }
            let expected = racer.isPlayer && kit != "standard" ? 4 : 0
            try require(parts.count == expected && parts.allSatisfy { $0.name.hasPrefix("Body kit \(kit) · ") },
                        "\(context): kit mismatch for \(racer.id)")
        }
        try require(humans.count == (duel ? 2 : 1), "\(context): real human count")
        try require(world.effectiveCameraMode == (duel ? .overview : mode), "\(context): correct effective camera")
        try require((world.camera.components[PerspectiveCameraComponent.self] != nil) == (!duel && mode == .cockpit),
                    "\(context): perspective camera installed only for solo cockpit")
        try require((world.camera.components[OrthographicCameraComponent.self] != nil) == (duel || mode == .overview),
                    "\(context): overview camera installed without a competing perspective")
        let shadowTransitions = try checkShadowTransitions(in: world, engine: engine, duel: duel, context: context)
        let freshRacingBurst = try checkFreshRacingBurst(engine: engine, context: context)
        guard let fireworkGroup = world.root.findEntity(named: "Pooled finish fireworks"),
              let racingGroup = world.root.findEntity(named: "Pooled candy racing sparks and turbo jets") else {
            throw Failure(description: "\(context): production pooled effects are missing")
        }
        let fixedFireworkEntities = fireworkGroup.children.count
        let fixedRacingEntities = racingGroup.children.count
        try require(fixedFireworkEntities == 521, "\(context): fixed fireworks pool must contain 521 entities")
        try require(fixedRacingEntities <= 160, "\(context): racing sparks and jets must remain bounded")
        try require(!world.fireworksAreActive && world.activeFireworkParticleCount == 0, "\(context): no celebration before arrival")
        if toneMappingSupported {
            try require(exposure(in: world) == 0, "\(context): initial tone-mapping exposure must be exactly zero")
        }

        // A fresh world proves the accessibility gate independently of deduplication.
        let reducedWorld = RaceWorld()
        reducedWorld.cameraMode = mode
        reducedWorld.reduceMotion = true
        let originalViewport = engine.viewportSize
        reducedWorld.build(engine: engine)
        reducedWorld.resize(size: viewport, engine: engine)
        engine.viewportSize = originalViewport

        var frames = 0, peak = 0, humanShows = 0, duplicateRejections = 0
        var rivalFinishEvents = 0, otherEvents = 0, normalHumanWinSuppressed = 0
        var championShows = 0, roundWonShows = 0
        var pausedChecked = false, reducedChecked = false, resetChecked = false
        var minimumExposure: Float = 0
        var rounds: [[String: Any]] = []

        func bounded() throws {
            let count = world.activeFireworkParticleCount
            try require(count >= 0 && count <= 168, "\(context): fireworks exceeded the 168-star pool (\(count))")
            peak = max(peak, count)
            if toneMappingSupported {
                guard let value = exposure(in: world) else { throw Failure(description: "\(context): production tone-mapping component disappeared") }
                try require(value.isFinite && value >= -0.65001 && value <= 0,
                            "\(context): celebration exposure must stay in [-0.65, 0], got \(value)")
                minimumExposure = min(minimumExposure, value)
            }
            if frames.isMultiple(of: 120) {
                for racer in engine.racers {
                    guard let car = world.cars[racer.id] else { throw Failure(description: "\(context): missing car root") }
                    let visible = (!racer.isEliminated || racer.isFalling) && !(racer.isPlayer && world.effectiveCameraMode == .cockpit)
                    let recovery = racer.recoveryVisual(at: engine.roundTime, reduceMotion: false)
                    try require(car.isEnabled == visible && abs(car.scale.x - Float(recovery.modelScale)) < 0.00001,
                                "\(context): wrong visibility or recovery scale for \(racer.id)")
                    try require(abs(car.position.x - Float(racer.position.x) * 0.01) < 0.00001
                                && abs(car.position.z + Float(racer.position.y) * 0.01) < 0.00001,
                                "\(context): car root left the simulated position for \(racer.id)")
                }
                try require(fireworkGroup.children.count == fixedFireworkEntities, "\(context): fireworks allocated extra scene entities")
                try require(racingGroup.children.count == fixedRacingEntities, "\(context): racing effects allocated extra scene entities")
                let enabledStars = fireworkGroup.children.filter { $0.name.hasPrefix("Firework star ") && $0.isEnabled }.count
                try require(enabledStars == count, "\(context): exposed star count differs from real enabled meshes")
                try require(racingGroup.children.filter(\.isEnabled).count <= 160, "\(context): too many active racing meshes")
            }
        }

        func checkPause() throws {
            guard !pausedChecked, world.activeFireworkParticleCount > 0 else { return }
            let before = poses(in: fireworkGroup)
            let racingBefore = poses(in: racingGroup)
            let roundTime = engine.roundTime
            let count = world.activeFireworkParticleCount
            let frozenExposure = exposure(in: world)
            if toneMappingSupported {
                try require((frozenExposure ?? 0) < -0.1, "\(context): pause exposure must be tested during a visible party-light cue")
            }
            engine.paused = true
            world.sync(engine: engine, dt: 0)
            if toneMappingSupported {
                try require(exposure(in: world) == frozenExposure, "\(context): paused dt=0 changed celebration exposure")
            }
            for _ in 0..<90 {
                engine.update(dt: dt, input: engine.demoInput(for: humans[0].id),
                              secondInput: duel ? engine.demoInput(for: humans[1].id) : nil)
                world.sync(engine: engine, dt: dt)
            }
            try require(poses(in: fireworkGroup) == before, "\(context): pause changed firework transforms, light, or visibility")
            try require(poses(in: racingGroup) == racingBefore, "\(context): pause changed racing effects")
            try require(world.activeFireworkParticleCount == count && engine.roundTime == roundTime, "\(context): paused clocks advanced")
            if toneMappingSupported {
                try require(exposure(in: world) == frozenExposure, "\(context): pause advanced the tone-mapping exposure")
            }
            engine.paused = false
            pausedChecked = true
        }

        func checkReduction(with event: RaceEvent) throws {
            guard !reducedChecked else { return }
            let retainedViewport = engine.viewportSize
            defer { engine.viewportSize = retainedViewport }
            reducedWorld.sync(engine: engine, dt: dt)
            try require(!reducedWorld.effect(event: event, engine: engine), "\(context): reduced motion accepted a fresh human arrival")
            try require(!reducedWorld.fireworksAreActive && reducedWorld.activeFireworkParticleCount == 0, "\(context): reduced motion scheduled a show")
            if toneMappingSupported {
                try require(exposure(in: reducedWorld) == 0, "\(context): reduced-motion startup exposure must be exactly zero")
            }
            reducedWorld.reduceMotion = false
            reducedWorld.sync(engine: engine, dt: 0)
            try require(reducedWorld.effect(event: event, engine: engine), "\(context): blocked event incorrectly consumed deduplication")
            for _ in 0..<70 { reducedWorld.sync(engine: engine, dt: dt) }
            try require(reducedWorld.activeFireworkParticleCount > 0, "\(context): fresh real arrival did not animate in the control world")
            if toneMappingSupported {
                try require((exposure(in: reducedWorld) ?? 0) < -0.1,
                            "\(context): reduction must be tested from a real negative celebration exposure")
            }
            let retainedPause = engine.paused
            engine.paused = true
            reducedWorld.reduceMotion = true
            reducedWorld.sync(engine: engine, dt: 0)
            if toneMappingSupported {
                try require(exposure(in: reducedWorld) == 0, "\(context): reduced motion must restore exposure immediately while paused and dt=0")
            }
            reducedWorld.sync(engine: engine, dt: dt)
            if toneMappingSupported {
                try require(exposure(in: reducedWorld) == 0, "\(context): paused reduced-motion exposure must remain zero with a positive dt")
            }
            engine.paused = retainedPause
            reducedWorld.sync(engine: engine, dt: 0)
            if toneMappingSupported {
                try require(exposure(in: reducedWorld) == 0, "\(context): unpaused reduced-motion exposure must remain zero at dt=0")
            }
            try require(!reducedWorld.fireworksAreActive && reducedWorld.activeFireworkParticleCount == 0, "\(context): reduction failed to extinguish a running show")
            try require(!reducedWorld.effect(event: event, engine: engine), "\(context): reduction restarted an extinguished show")
            if let group = reducedWorld.root.findEntity(named: "Pooled finish fireworks") {
                try require(!group.isEnabled && group.children.allSatisfy { !$0.isEnabled }, "\(context): reduction left real firework meshes or light enabled")
            } else { throw Failure(description: "\(context): reduced-motion control group disappeared") }
            reducedChecked = true
        }

        func runRound() throws -> RaceEvent {
            print("ROUND \(context) / \(engine.roundNumber)")
            var finishes = Set<String>()
            var roundEvent: RaceEvent?
            var ticks = 0
            while engine.phase != .roundOver && engine.phase != .finished && ticks < maxFramesPerRound {
                engine.update(dt: dt, input: engine.demoInput(for: humans[0].id),
                              secondInput: duel ? engine.demoInput(for: humans[1].id) : nil)
                world.sync(engine: engine, dt: dt)
                frames += 1; ticks += 1
                try bounded()
                for event in engine.drainEvents() {
                    let racer = engine.racers.first { $0.id == event.racerID }
                    let beforeCount = world.activeFireworkParticleCount
                    let beforeActive = world.fireworksAreActive
                    let starts = world.effect(event: event, engine: engine)
                    if event.kind == .finishedRacer, let racer, racer.isHuman {
                        try require(starts, "\(context): round \(engine.roundNumber), \(racer.id) human arrival failed to launch")
                        try require(finishes.insert(racer.id).inserted, "\(context): duplicate genuine human finish event")
                        try require(world.fireworksAreActive, "\(context): successful arrival has no active sequence")
                        humanShows += 1
                        try checkReduction(with: event)
                    } else if event.kind == .roundWon, let racer {
                        roundEvent = event
                        if engine.phase == .finished {
                            try require(starts, "\(context): genuine three-point championship failed to launch")
                            championShows += 1
                        } else if racer.isHuman {
                            try require(!starts, "\(context): human roundWon duplicated that driver's arrival show")
                            normalHumanWinSuppressed += 1
                        } else {
                            try require(starts, "\(context): AI round winner did not receive its result celebration")
                        }
                        if starts { roundWonShows += 1 }
                    } else {
                        try require(!starts, "\(context): \(event.kind.rawValue) incorrectly reported a firework launch")
                        try require(world.activeFireworkParticleCount == beforeCount && world.fireworksAreActive == beforeActive,
                                    "\(context): non-celebration event changed the fireworks")
                        if event.kind == .finishedRacer { rivalFinishEvents += 1 }
                        else { otherEvents += 1 }
                    }
                    if event.kind == .finishedRacer || event.kind == .roundWon {
                        let count = world.activeFireworkParticleCount
                        let active = world.fireworksAreActive
                        try require(!world.effect(event: event, engine: engine), "\(context): exact event replay bypassed deduplication")
                        try require(world.activeFireworkParticleCount == count && world.fireworksAreActive == active,
                                    "\(context): rejected duplicate still changed the fireworks")
                        duplicateRejections += 1
                    }
                }
                try checkPause()
            }
            try require(engine.phase == .roundOver || engine.phase == .finished, "\(context): demo did not finish round \(engine.roundNumber) in \(maxFramesPerRound) frames")
            try require(finishes == humanIDs, "\(context): every human must produce one real arrival per round")
            try require(engine.racers.filter(\.isHuman).allSatisfy { $0.isFinished && $0.completedLaps == engine.lapsToFinish && ($0.finishTime ?? 0) > 0 },
                        "\(context): human arrivals must come from all real laps and positive race times")
            guard let event = roundEvent else { throw Failure(description: "\(context): missing real roundWon event") }
            rounds.append(["round": engine.roundNumber, "frames": ticks, "roundTime": engine.roundTime,
                           "phase": engine.phase.rawValue, "winner": engine.roundWinnerID ?? "",
                           "humanArrivals": finishes.sorted(), "scores": engine.scores])
            return event
        }

        let firstRoundEvent = try runRound()
        try require(pausedChecked && reducedChecked, "\(context): pause and reduction must run on a real arrival")
        try require(engine.phase == .roundOver, "\(context): first round must permit a normal next-round reset")
        // Replay the genuine result event into a fresh owner to ensure a live,
        // already-bursting pool is present when startNextRound resets the world.
        let resetWorld = RaceWorld()
        resetWorld.cameraMode = mode
        let retainedViewport = engine.viewportSize
        resetWorld.build(engine: engine)
        resetWorld.resize(size: viewport, engine: engine)
        try require(resetWorld.effect(event: firstRoundEvent, engine: engine), "\(context): reset probe did not receive a real round result")
        for _ in 0..<70 { resetWorld.sync(engine: engine, dt: dt) }
        try require(resetWorld.activeFireworkParticleCount > 0, "\(context): reset must be tested while real stars are active")
        if toneMappingSupported {
            try require((exposure(in: resetWorld) ?? 0) < -0.1, "\(context): next-round reset must start from a real negative exposure")
        }
        engine.viewportSize = retainedViewport
        engine.startNextRound()
        engine.paused = true
        world.sync(engine: engine, dt: 0)
        resetWorld.sync(engine: engine, dt: 0)
        try require(engine.roundNumber == 2 && engine.phase == .countdown, "\(context): next round did not reset normal Core state")
        try require(!world.fireworksAreActive && world.activeFireworkParticleCount == 0,
                    "\(context): production owner retained old fireworks into the next round")
        try require(!resetWorld.fireworksAreActive && resetWorld.activeFireworkParticleCount == 0,
                    "\(context): next round failed to extinguish the active reset probe")
        if toneMappingSupported {
            try require(exposure(in: world) == 0 && exposure(in: resetWorld) == 0,
                        "\(context): next-round reset must restore exposure immediately while paused and dt=0")
        }
        engine.paused = false
        engine.viewportSize = retainedViewport
        resetChecked = true
        _ = try runRound() // New genuine arrivals prove the racer deduplication was cleared.

        if championship {
            while engine.phase != .finished && rounds.count < 9 {
                try require(engine.phase == .roundOver, "\(context): championship must advance through ordinary round results")
                engine.startNextRound()
                world.sync(engine: engine, dt: 0)
                try require(!world.fireworksAreActive && world.activeFireworkParticleCount == 0, "\(context): championship next-round reset")
                if toneMappingSupported {
                    try require(exposure(in: world) == 0, "\(context): championship next-round exposure must reset at dt=0")
                }
                _ = try runRound()
            }
            try require(engine.phase == .finished && engine.winnerID != nil, "\(context): genuine championship did not finish within nine rounds")
            try require(engine.scores[engine.winnerID ?? ""] == 3 && championShows == 1,
                        "\(context): championship must celebrate exactly the actual three-point winner")
        }
        for _ in 0..<480 {
            engine.update(dt: dt, input: RaceInput(throttle: 0), secondInput: duel ? RaceInput(throttle: 0) : nil)
            world.sync(engine: engine, dt: dt)
            frames += 1
            try bounded()
            try require(engine.drainEvents().isEmpty, "\(context): settled result emitted additional race events")
        }
        try require(!world.fireworksAreActive && world.activeFireworkParticleCount == 0, "\(context): finite show did not completely expire")
        if toneMappingSupported {
            try require(minimumExposure < -0.1, "\(context): actual race must exercise the gradual party-light cue")
            try require(exposure(in: world) == 0, "\(context): finished show must return tone-mapping exposure to exactly zero")
        }
        try require(fireworkGroup.children.count == fixedFireworkEntities && racingGroup.children.count == fixedRacingEntities,
                    "\(context): pooled scene size changed after all races")
        try require(peak > 0, "\(context): no real enabled firework star was observed")
        print("PASS \(context): \(rounds.count) real rounds, \(humanShows) human arrivals, peak \(peak)/168 stars")
        return ["map": track.id, "scenario": label, "seed": 42, "difficulty": engine.difficulty.rawValue, "requestedCamera": mode.rawValue,
                "effectiveCamera": world.effectiveCameraMode.rawValue, "humanCount": humans.count,
                "humanFinishShows": humanShows, "duplicateEventRejections": duplicateRejections,
                "normalHumanWinSuppressed": normalHumanWinSuppressed, "roundWonShows": roundWonShows,
                "championShows": championShows, "rivalFinishEventsRejected": rivalFinishEvents,
                "nonCelebrationEventsRejected": otherEvents, "peakFireworkParticles": peak,
                "fixedFireworkEntities": fixedFireworkEntities, "fixedRacingEntities": fixedRacingEntities,
                "pauseFrozen": pausedChecked, "reduceMotionCheckedWithFreshEvent": reducedChecked,
                "activeShowResetOnNextRound": resetChecked, "finiteExpiry": true,
                "toneMappingChecks": toneMappingSupported ? "passed" : "not-supported-on-this-OS",
                "minimumExposure": minimumExposure, "pauseExposureFrozen": toneMappingSupported && pausedChecked,
                "reduceMotionExposureZeroAtPausedZeroDT": toneMappingSupported && reducedChecked,
                "nextRoundExposureZeroAtPausedZeroDT": toneMappingSupported && resetChecked,
                "exposureReturnedToZero": toneMappingSupported,
                "shadowCascadeTransitions": shadowTransitions,
                "freshRacingBurst": freshRacingBurst,
                "totalUnpausedFrames": frames, "rounds": rounds]
    }
}
