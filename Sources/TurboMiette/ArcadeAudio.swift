import AVFoundation
import Foundation
import OSLog

/// Original, procedurally composed arcade audio. No recording or network access.
@MainActor
final class ArcadeAudio {
    enum Theme: Hashable {
        case arcade, unicornBedroom
    }

    enum Effect: CaseIterable {
        case collision, boost, countdown, go, elimination, finish, win, champion, firework
    }

    private let engine = AVAudioEngine()
    private let music = AVAudioPlayerNode()
    private let motor = AVAudioPlayerNode()
    private let musicRate = AVAudioUnitVarispeed()
    private let motorRate = AVAudioUnitVarispeed()
    private let voices = (0..<4).map { _ in AVAudioPlayerNode() }
    private let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
    private let logger = Logger(subsystem: "fr.pieper.turbomiette", category: "Audio")
    private var samples: [Effect: AVAudioPCMBuffer] = [:]
    private var musicBuffer: AVAudioPCMBuffer?
    private var motorBuffer: AVAudioPCMBuffer?
    private var prepared = false
    private var enabled = true
    private var requested = false
    private var voiceIndex = 0
    private var reportedFailure = false
    private var lastStartAttempt = Date.distantPast
    private let theme: Theme
    private static var cachedMusic: [Theme: AVAudioPCMBuffer] = [:]

    init(theme: Theme = .arcade) {
        self.theme = theme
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

    /// Inputs are normalized; intensity raises the music tempo as the race tightens.
    func update(speed: Double, intensity: Double) {
        guard enabled, requested else { return }
        // Recover after a headphone/device route change without spinning on a missing device.
        if !engine.isRunning, Date().timeIntervalSince(lastStartAttempt) >= 2 { beginPlayback() }
        guard engine.isRunning else { return }
        let speed = Float(min(1, max(0, speed.isFinite ? speed : 0)))
        let intensity = Float(min(1, max(0, intensity.isFinite ? intensity : 0)))
        motorRate.rate = 0.7 + speed * 2.1
        motor.volume = 0.018 + speed * 0.055
        musicRate.rate = theme == .unicornBedroom ? 0.98 + intensity * 0.10 : 0.94 + intensity * 0.22
    }

    func play(effect: Effect) {
        guard enabled, requested, engine.isRunning, let buffer = samples[effect] else { return }
        let voice = voices[voiceIndex % voices.count]
        voiceIndex += 1
        voice.stop()
        voice.scheduleBuffer(buffer)
        voice.play()
    }

    private func prepare() {
        guard !prepared else { return }
        engine.attach(music)
        engine.attach(motor)
        engine.attach(musicRate)
        engine.attach(motorRate)
        engine.connect(music, to: musicRate, format: format)
        engine.connect(musicRate, to: engine.mainMixerNode, format: format)
        engine.connect(motor, to: motorRate, format: format)
        engine.connect(motorRate, to: engine.mainMixerNode, format: format)
        for voice in voices {
            engine.attach(voice)
            engine.connect(voice, to: engine.mainMixerNode, format: format)
            voice.volume = 0.35
        }
        // The softer bell/pluck score has more transient headroom than the pulse lead.
        music.volume = theme == .unicornBedroom ? 0.28 : 0.18
        motor.volume = 0.02
        engine.mainMixerNode.outputVolume = 0.72
        if let cached = Self.cachedMusic[theme] {
            musicBuffer = cached
        } else {
            let buffer: AVAudioPCMBuffer
            switch theme {
            case .arcade:
                buffer = makeMusic()
            case .unicornBedroom:
                let samples = ArcadeMusic.makeBedroomSamples(sampleRate: format.sampleRate)
                buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count))!
                buffer.frameLength = AVAudioFrameCount(samples.count)
                samples.withUnsafeBufferPointer { source in
                    buffer.floatChannelData![0].update(from: source.baseAddress!, count: source.count)
                }
            }
            Self.cachedMusic[theme] = buffer
            musicBuffer = buffer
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
            #if os(iOS)
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
            #endif
            engine.prepare()
            try engine.start()
            music.stop()
            motor.stop()
            if let musicBuffer { music.scheduleBuffer(musicBuffer, at: nil, options: [.loops]) }
            if let motorBuffer { motor.scheduleBuffer(motorBuffer, at: nil, options: [.loops]) }
            music.play()
            motor.play()
        } catch {
            if !reportedFailure {
                logger.error("Audio unavailable: \(error.localizedDescription, privacy: .public)")
                reportedFailure = true
            }
        }
    }

    private func endPlayback() {
        music.stop()
        motor.stop()
        voices.forEach { $0.stop() }
        engine.stop()
        #if os(iOS)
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

    private func makeMusic() -> AVAudioPCMBuffer {
        // Eight original bars, at 120 BPM, with pulse lead, bass and noise drums.
        let melody = [76, 79, 83, 79, 81, 79, 76, 74, 72, 76, 79, 76, 74, 76, 79, 83,
                      81, 84, 88, 84, 83, 81, 79, 76, 74, 78, 81, 78, 79, 78, 74, 71,
                      76, 79, 83, 86, 83, 79, 76, 79, 72, 76, 79, 83, 79, 76, 74, 72,
                      81, 84, 88, 86, 84, 81, 79, 76, 74, 78, 81, 83, 81, 78, 74, 71]
        let bass = [40, 36, 45, 38, 40, 36, 45, 38]
        var noise: UInt32 = 0x544D_2026
        return makeBuffer(seconds: 16) { time, _ in
            let step = Int(time / 0.25) % melody.count
            let local = time.truncatingRemainder(dividingBy: 0.25)
            let leadEnvelope = min(1, local / 0.005) * max(0, 1 - local / 0.21)
            let lead = pulse(time, frequency: frequency(melody[step]), width: 0.25) * leadEnvelope * 0.21
            let beat = time.truncatingRemainder(dividingBy: 0.5)
            let bassEnvelope = min(1, beat / 0.008) * max(0, 1 - beat / 0.43)
            let bassLine = pulse(time, frequency: frequency(bass[Int(time / 2) % bass.count])) * bassEnvelope * 0.14
            noise = 1_664_525 &* noise &+ 1_013_904_223
            let white = Double(noise & 0xFFFF) / 32768 - 1
            let hat = white * exp(-local * 65) * 0.10
            let kick = sin(2 * .pi * (55 * beat + 1.9 * (1 - exp(-beat * 40)))) * exp(-beat * 17) * 0.3
            let backbeat = Int(time / 0.5) % 2 == 1 ? white * exp(-beat * 23) * 0.15 : 0
            let loopEnvelope = min(1, time / 0.008) * min(1, (16 - time) / 0.008)
            return Float((lead + bassLine + hat + kick + backbeat) * loopEnvelope)
        }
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
