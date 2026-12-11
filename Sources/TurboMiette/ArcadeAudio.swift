import AVFoundation
import Foundation
import OSLog
import TurboMietteCore

/// Bundled toy-orchestra loops, miniature motors, tires and short synthesized effects.
@MainActor
final class ArcadeAudio {
    enum Effect: CaseIterable {
        case collision, boost, countdown, go, elimination, finish, win, champion, firework, missedGate, turboReady, finalStraight
    }

    private let engine = AVAudioEngine()
    private var music: AVAudioPlayer?
    private var fadingMusic: AVAudioPlayer?
    private var finalLap = false
    private var playingFinalLap: Bool?
    private final class VehicleBus {
        let tires = AVAudioPlayerNode()
        let tireFilter = AVAudioUnitEQ(numberOfBands: 1)
        let motor = AVAudioPlayerNode()
        let motorRate = AVAudioUnitVarispeed()
        let mixer = AVAudioMixerNode()
    }
    private let vehicles: [VehicleBus]
    private var preferences = ArcadePreferences()
    private var musicGain: Float { preferences.music * (preferences.night ? 0.11 : 0.17) }
    private var lastCollision = Date.distantPast
    private let voices = (0..<4).map { _ in AVAudioPlayerNode() }
    private let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
    private let logger = Logger(subsystem: "fr.pieper.turbomiette", category: "Audio")
    private var samples: [Effect: AVAudioPCMBuffer] = [:]
    private var tireBuffer: AVAudioPCMBuffer?
    private var motorBuffer: AVAudioPCMBuffer?
    private var prepared = false
    private var enabled = true
    private var requested = false
    private var voiceIndex = 0
    private var reportedFailure = false
    private var lastStartAttempt = Date.distantPast
    private let trackID: String

    init(trackID: String = "breakfast", duel: Bool = false) {
        self.trackID = trackID
        vehicles = duel ? [VehicleBus(), VehicleBus()] : [VehicleBus()]
    }

    func apply(_ preferences: ArcadePreferences) {
        self.preferences = preferences
        music?.volume = musicGain
        if prepared { engine.mainMixerNode.outputVolume = 0.72 * preferences.effects }
    }

    private func startMusic() {
        let name = trackID + (finalLap ? "-final" : "")
        guard let url = Bundle.main.url(forResource: name, withExtension: "m4a", subdirectory: "audio") else {
            logger.error("Missing bundled score: \(name, privacy: .public)"); return
        }
        do {
            let next = try AVAudioPlayer(contentsOf: url)
            next.numberOfLoops = -1
            next.prepareToPlay()
            if let previous = music {
                next.currentTime = previous.currentTime.truncatingRemainder(dividingBy: next.duration)
                fadingMusic?.stop()
                fadingMusic = previous
                previous.setVolume(0, fadeDuration: 0.10)
                Task { [weak self, weak previous] in
                    try? await Task.sleep(for: .milliseconds(130))
                    if let previous, self?.fadingMusic === previous { previous.stop(); self?.fadingMusic = nil }
                }
            }
            next.volume = 0
            next.play()
            next.setVolume(musicGain, fadeDuration: 0.10)
            music = next
            playingFinalLap = finalLap
        } catch { logger.error("Score unavailable: \(error.localizedDescription, privacy: .public)") }
    }

    func setEnabled(_ value: Bool) {
        guard enabled != value else { return }
        enabled = value
        if enabled, requested { beginPlayback() }
        else if !enabled { endPlayback() }
    }

    func start() {
        requested = true
        if enabled { beginPlayback() }
    }

    func stop() {
        requested = false
        endPlayback()
    }

    func update(race: RaceEngine) {
        let newFinalLap = race.phase != .countdown && race.racers.contains {
            $0.isHuman && $0.completedLaps >= race.lapsToFinish - 1
        }
        let arrangementChanged = finalLap != newFinalLap
        finalLap = newFinalLap
        guard enabled, requested else { return }
        // Recover after a headphone/device route change without spinning on a missing device.
        if !engine.isRunning, Date().timeIntervalSince(lastStartAttempt) >= 2 { beginPlayback() }
        guard engine.isRunning else { return }
        for racer in race.racers {
            guard let index = racer.playerIndex, vehicles.indices.contains(index) else { continue }
            let bus = vehicles[index]
            let tireSound = TireSound(racer: racer, track: race.track, phase: race.phase)
            let moving = race.phase == .racing && !racer.isFinished && !racer.isFalling && !racer.isEliminated
            let speed = moving ? Float(max(0, min(1, racer.speed / 440))) : 0
            bus.tires.volume = Float(tireSound.volume)
            bus.tireFilter.bands[0].frequency = Float(tireSound.cutoff)
            bus.motorRate.rate = (index == 0 ? 0.7 : 0.78) + speed * 2.1
            bus.motor.volume = moving ? 0.018 + speed * 0.055 : 0
        }
        if arrangementChanged { startMusic() }
    }

    func play(effect: Effect, player: Int? = nil) {
        guard enabled, requested, preferences.effects > 0, engine.isRunning, let buffer = samples[effect] else { return }
        // Keep one voice free for the race result. Repeated impacts must not drown out cues.
        if effect == .collision {
            let now = Date()
            guard now.timeIntervalSince(lastCollision) >= 0.12 else { return }
            lastCollision = now
        }
        let fanfare = effect == .win || effect == .champion
        let voice = fanfare ? voices[3] : voices[voiceIndex % 3]
        if !fanfare { voiceIndex = (voiceIndex + 1) % 3 }
        let loud = fanfare || effect == .firework || effect == .collision || effect == .elimination
        voice.volume = preferences.night ? (loud ? 0.11 : 0.24) : 0.35
        voice.pan = vehicles.count == 2 ? (player == 0 ? -0.5 : player == 1 ? 0.5 : 0) : 0
        voice.stop()
        voice.scheduleBuffer(buffer)
        voice.play()
    }

    private func prepare() {
        guard !prepared else { return }
        for (index, bus) in vehicles.enumerated() {
            engine.attach(bus.tires)
            engine.attach(bus.motor)
            engine.attach(bus.tireFilter)
            engine.attach(bus.motorRate)
            engine.attach(bus.mixer)
            let band = bus.tireFilter.bands[0]
            band.filterType = .lowPass
            band.frequency = 400
            band.bypass = false
            engine.connect(bus.tires, to: bus.tireFilter, format: format)
            engine.connect(bus.tireFilter, to: bus.mixer, format: format)
            engine.connect(bus.motor, to: bus.motorRate, format: format)
            engine.connect(bus.motorRate, to: bus.mixer, format: format)
            engine.connect(bus.mixer, to: engine.mainMixerNode, format: format)
            bus.mixer.pan = vehicles.count == 2 ? (index == 0 ? -0.52 : 0.52) : 0
            bus.mixer.outputVolume = vehicles.count == 2 ? 0.68 : 1
            bus.tires.volume = 0
            bus.motor.volume = 0
        }
        for voice in voices {
            engine.attach(voice)
            engine.connect(voice, to: engine.mainMixerNode, format: format)
            voice.volume = 0.35
        }
        engine.mainMixerNode.outputVolume = 0.72 * preferences.effects
        var seed: UInt32 = 0x7AB1
        tireBuffer = makeBuffer(seconds: 0.75) { _, _ in
            seed = 1664525 &* seed &+ 1013904223
            return Float(seed >> 16) / 32768 - 1
        }
        motorBuffer = makeBuffer(seconds: 0.1) { time, _ in
            // Integer cycles make a seamless 80 Hz miniature motor loop.
            let base = sin(time * 80 * 2 * .pi)
            return Float(0.6 * base + 0.23 * sin(time * 160 * 2 * .pi) + 0.12 * sin(time * 320 * 2 * .pi))
        }
        for effect in Effect.allCases { samples[effect] = makeEffect(effect) }
        prepared = true
    }

    private func beginPlayback() {
        guard !engine.isRunning else { return }
        lastStartAttempt = Date()
        prepare()
        do {
            #if os(iOS) || os(tvOS)
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
            #endif
            engine.prepare()
            try engine.start()
            for bus in vehicles {
                bus.tires.stop()
                bus.motor.stop()
                if let tireBuffer { bus.tires.scheduleBuffer(tireBuffer, at: nil, options: [.loops]) }
                if let motorBuffer { bus.motor.scheduleBuffer(motorBuffer, at: nil, options: [.loops]) }
                bus.tires.play()
                bus.motor.play()
            }
            if let music, playingFinalLap == finalLap { music.play() } else { startMusic() }
        } catch {
            if !reportedFailure {
                logger.error("Audio unavailable: \(error.localizedDescription, privacy: .public)")
                reportedFailure = true
            }
        }
    }

    private func endPlayback() {
        music?.pause()
        fadingMusic?.stop(); fadingMusic = nil
        guard prepared else { return }
        for bus in vehicles {
            bus.tires.stop()
            bus.motor.stop()
        }
        voices.forEach { $0.stop() }
        engine.stop()
        #if os(iOS) || os(tvOS)
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
        #endif
    }

    private func makeBuffer(seconds: Double, sample: (Double, Int) -> Float) -> AVAudioPCMBuffer {
        let frames = AVAudioFrameCount(seconds * format.sampleRate)
        let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames)!
        buffer.frameLength = frames
        let data = buffer.floatChannelData![0]
        for index in 0..<Int(frames) {
            data[index] = min(0.95, max(-0.95, sample(Double(index) / format.sampleRate, index)))
        }
        return buffer
    }

    private func pulse(_ time: Double, frequency: Double, width: Double = 0.5) -> Double {
        (time * frequency).truncatingRemainder(dividingBy: 1) < width ? 1 : -1
    }

    private func frequency(_ midi: Int) -> Double {
        440 * pow(2, Double(midi - 69) / 12)
    }

    private func makeEffect(_ effect: Effect) -> AVAudioPCMBuffer {
        let duration: Double
        switch effect {
        case .collision: duration = 0.16
        case .boost: duration = 0.42
        case .countdown: duration = 0.12
        case .go: duration = 0.35
        case .elimination: duration = 0.55
        case .finish: duration = 0.55
        case .win: duration = 1.3
        case .champion: duration = 2.4
        case .firework: duration = 1.2
        case .missedGate, .turboReady: duration = 0.25
        case .finalStraight: duration = 0.42
        }
        var noise: UInt32 = 0xC0FF_EE
        return makeBuffer(seconds: duration) { time, _ in
            let progress = time / duration
            let envelope = min(1, time / 0.004) * pow(1 - progress, 1.5)
            let value: Double
            switch effect {
            case .collision:
                noise = 1_664_525 &* noise &+ 1_013_904_223
                value = (Double(noise & 0xFFFF) / 32768 - 1) * 0.7 + sin(time * 2 * .pi * 95) * 0.25
            case .boost:
                value = pulse(time, frequency: 180 + progress * 950, width: 0.25) * 0.38
            case .countdown:
                value = pulse(time, frequency: 660) * 0.45
            case .go:
                value = (pulse(time, frequency: 990) + pulse(time, frequency: 1320)) * 0.25
            case .elimination:
                value = pulse(time, frequency: max(70, 500 - progress * 430)) * 0.42
            case .finish:
                let note = time < 0.18 ? 79 : 84
                value = sin(time * 2 * .pi * frequency(note)) * 0.4
                    + sin(time * 4 * .pi * frequency(note)) * 0.1
            case .win:
                let notes = [76, 79, 83, 88, 83, 88, 91]
                let note = notes[min(notes.count - 1, Int(time / 0.16))]
                value = pulse(time, frequency: frequency(note), width: 0.25) * 0.32
                    + sin(time * 2 * .pi * frequency(note - 12)) * 0.15
            case .champion:
                // An original call-and-response fanfare, ending on a warm major triad.
                let notes = [72, 76, 79, 84, 79, 84, 88, 91]
                let note = notes[min(notes.count - 1, Int(time / 0.18))]
                let local = time.truncatingRemainder(dividingBy: 0.18)
                let articulation = time < 1.44 ? min(1, local / 0.006) * max(0, 1 - local / 0.2) : 1
                let melody = pulse(time, frequency: frequency(note), width: 0.25) * 0.25
                let harmony = time >= 1.44
                    ? [72, 76, 79].reduce(0.0) { $0 + sin(time * 2 * .pi * frequency($1)) * 0.09 }
                    : sin(time * 2 * .pi * frequency(note - 12)) * 0.15
                value = (melody + harmony) * articulation
            case .missedGate, .turboReady, .finalStraight:
                let tones = effect == .missedGate ? [72, 65] : effect == .turboReady ? [79, 86] : [72, 76, 79]
                let position = time / duration * Double(tones.count)
                let index = min(tones.count - 1, Int(position))
                let beat = sin(Double.pi * (position - Double(index)))
                value = sin(time * 2 * .pi * frequency(tones[index])) * beat * 0.52
            case .firework:
                // A light rocket whistle and a soft, short crackling bouquet.
                // Its level stays below the fanfare; no recording is required.
                noise = 1_664_525 &* noise &+ 1_013_904_223
                let white = Double(noise & 0xFFFF) / 32768 - 1
                let launch = min(1, time / 0.06) * max(0, 1 - time / 0.58)
                let whistlePhase = 2 * Double.pi * (520 * time + 430 * time * time)
                let bloom = max(0, time - 0.56)
                let pop = time >= 0.56 ? exp(-bloom * 13) : 0
                let crackle = time >= 0.56 ? pow(max(0, sin(bloom * 131)), 12) * exp(-bloom * 4.5) : 0
                value = (sin(whistlePhase) * 0.12 + white * 0.09) * launch
                    + white * (pop * 0.35 + crackle * 0.22)
                    + sin(bloom * 2 * .pi * 120) * pop * 0.12
            }
            return Float(value * envelope)
        }
    }
}
