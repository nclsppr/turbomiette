import Foundation

/// Both arrangements have the same bar grid so the final lap can enter mid-phrase.
enum ToyTheme: String, CaseIterable {
    case kitchen = "breakfast", bedroom = "unicorn-bedroom", garage = "garage-workshop"
    case square = "sandbox-square", forest = "forest-picnic", christmas = "christmas-garden"

    var tempo: Double {
        switch self {
        case .kitchen: 144
        case .bedroom: 132
        case .garage: 138
        case .square: 108
        case .forest: 116
        case .christmas: 126
        }
    }

    var beatsPerBar: Int { self == .square || self == .forest || self == .christmas ? 3 : 4 }
}

/// An original score rendered into a looping PCM buffer before playback begins.
/// The race only reads the finished buffer; it never synthesizes individual notes.
enum ArcadeMusic {
    static let bedroomTitle = "Paillettes en roue libre"
    static let bedroomTempo = 132.0
    static let bedroomBars = 16

    private enum Instrument {
        case celesta, pluck, chime, bass, chord, kick, clap, shaker, marimba, reed, whistle, tin, sleigh
    }

    private struct Note {
        let beat: Double
        let midi: Int
        let beats: Double
        let gain: Double
        let instrument: Instrument
    }

    /// Mono keeps the tune clear on either speaker and inexpensive to resample.
    /// Note tails wrap around the loop instead of being cut off at the bar line.
    static func makeBedroomSamples(sampleRate: Double) -> [Float] {
        render(.bedroom, finalLap: false, sampleRate: sampleRate)
    }

    static func render(_ theme: ToyTheme, finalLap: Bool, sampleRate: Double) -> [Float] {
        let secondsPerBeat = 60 / theme.tempo
        let count = Int((16 * Double(theme.beatsPerBar) * secondsPerBeat * sampleRate).rounded())
        var samples = [Float](repeating: 0, count: count)
        var notes = theme == .bedroom ? bedroomScore() : toyScore(theme)
        if finalLap {
            // Answer the tune an octave above; the taps tighten on the last beat of each phrase.
            let leads = notes.filter { $0.gain >= 0.145 && $0.midi >= 60 }
            for (index, note) in leads.enumerated() where index.isMultiple(of: 3) {
                notes.append(Note(beat: note.beat + 0.5, midi: note.midi + 12,
                                  beats: 0.38, gain: 0.058, instrument: .chime))
            }
            for bar in 0..<16 {
                let ending = Double((bar + 1) * theme.beatsPerBar)
                let steps = bar % 4 == 3 ? 6 : 2
                for tap in 0..<steps {
                    notes.append(Note(beat: ending - Double(steps - tap) / 6, midi: 0,
                                      beats: 0.16, gain: 0.033 + Double(tap) * 0.007,
                                      instrument: theme == .christmas ? .sleigh : .clap))
                }
            }
        }
        for note in notes {
            let firstFrame = Int((note.beat * secondsPerBeat * sampleRate).rounded())
            let duration = note.beats * secondsPerBeat
            let frames = Int((duration * sampleRate).rounded())
            let frequency = 440 * pow(2, Double(note.midi - 69) / 12)
            var noise: UInt32 = 0x544D_2626 &+ UInt32(firstFrame)
            var previousNoise = 0.0
            for frame in 0..<frames {
                let time = Double(frame) / sampleRate
                let progress = time / duration
                // Every voice starts and ends at zero, including the soft percussion.
                let attack = min(1, time / 0.004)
                let release = min(1, (duration - time) / 0.025)
                let phase = 2 * Double.pi * frequency * time
                let value: Double
                switch note.instrument {
                case .marimba:
                    value = sin(phase) * exp(-3.8 * progress) + sin(3.98 * phase) * 0.29 * exp(-19 * progress)
                case .reed:
                    value = (sin(phase) + 0.29 * sin(phase * 3) + 0.09 * sin(phase * 5))
                        * min(1, time / 0.027) * exp(-1.3 * progress)
                case .whistle:
                    let breath = phase + 0.055 * sin(2 * .pi * 5.2 * time)
                    value = (sin(breath) + 0.11 * sin(2 * breath)) * min(1, time / 0.045) * exp(-1.4 * progress)
                case .tin:
                    value = (sin(phase) + 0.36 * sin(phase * 1.64) + 0.14 * sin(phase * 3.27)) * exp(-6.2 * progress)
                case .sleigh:
                    let ring = sin(time * 2 * .pi * 2497) + 0.64 * sin(time * 2 * .pi * 3731)
                    value = (ring + 0.37 * sin(time * 2 * .pi * 5633)) * exp(-time * 32)
                case .celesta:
                    let body = sin(phase) * exp(-progress * 3.4)
                    let tine = sin(phase * 2.76) * exp(-progress * 9) * 0.28
                    let sparkle = sin(phase * 5.4) * exp(-progress * 20) * 0.07
                    value = body + tine + sparkle
                case .pluck:
                    value = (sin(phase) + sin(phase * 2) * 0.3 + sin(phase * 3) * 0.09)
                        * exp(-progress * 5.2)
                case .chime:
                    value = (sin(phase) + sin(phase * 2.003) * 0.2 + sin(phase * 3.98) * 0.07)
                        * exp(-progress * 3.8)
                case .bass:
                    value = (sin(phase) + sin(phase * 2) * 0.13 + sin(phase * 3) * 0.055)
                        * exp(-progress * 1.6)
                case .chord:
                    value = (sin(phase) + sin(phase * 2) * 0.12) * exp(-progress * 3)
                case .kick:
                    let fallingPhase = 2 * Double.pi * (49 * time + 1.5 * (1 - exp(-time * 34)))
                    value = sin(fallingPhase) * exp(-time * 20)
                case .clap, .shaker:
                    noise = 1_664_525 &* noise &+ 1_013_904_223
                    let white = Double(noise & 0xFFFF) / 32768 - 1
                    let high = (white - previousNoise) * 0.5
                    previousNoise = white
                    if note.instrument == .clap {
                        // A cushioned handclap with a little wooden toy-box body.
                        value = (high * 0.75 + sin(2 * .pi * 185 * time) * 0.25) * exp(-time * 30)
                    } else {
                        value = high * exp(-time * 62)
                    }
                }
                samples[(firstFrame + frame) % count] += Float(value * attack * release * note.gain)
            }
        }
        // Leave headroom for motors and effects; normalization never hard-clips.
        let peak = samples.reduce(Float.zero) { max($0, abs($1)) }
        let rms = sqrt(samples.reduce(0.0) { $0 + Double($1) * Double($1) } / Double(count))
        let gain = min(0.82 / Double(max(peak, 0.001)), 0.20 / max(rms, 0.001))
        for index in samples.indices { samples[index] *= Float(gain) }
        return samples
    }

    private struct Arrangement {
        let tonic: Int
        let scale: [Int]
        let harmony: [Int]
        let call: [Int]
        let answer: [Int]
        let rhythm: [Double]
        let lead: Instrument
        let accompaniment: Instrument
    }

    private static func toyScore(_ theme: ToyTheme) -> [Note] {
        let major = [0, 2, 4, 5, 7, 9, 11], dorian = [0, 2, 3, 5, 7, 9, 10]
        let part: Arrangement
        switch theme {
        case .kitchen:
            // Ragtime teaspoons skip the middle beat, answered by a little reed organ.
            part = Arrangement(tonic: 60, scale: major, harmony: [0,3,1,4,0,5,4,4],
                call: [4,2,0,1,4], answer: [6,4,2,1,0], rhythm: [0,0.65,1.5,2.65,3.35], lead: .marimba, accompaniment: .reed)
        case .garage:
            // A pump-organ riff and stamped metal accents on the backbeat.
            part = Arrangement(tonic: 53, scale: dorian, harmony: [0,0,3,4,5,3,1,4],
                call: [0,0,2,4,3,2], answer: [4,6,5,3,2,0], rhythm: [0,0.5,1.25,2,2.75,3.5], lead: .reed, accompaniment: .tin)
        case .square:
            // A six-eight sand-bucket jig; little wooden mallets echo its pickups.
            part = Arrangement(tonic: 65, scale: major, harmony: [0,4,5,3,1,3,4,0],
                call: [0,2,4,2,1], answer: [5,3,1,2,0], rhythm: [0,0.5,1,1.5,2.5], lead: .marimba, accompaniment: .pluck)
        case .forest:
            // A wooden whistle leaves room for the plucked picnic-basket waltz.
            part = Arrangement(tonic: 55, scale: dorian, harmony: [0,3,5,4,0,2,3,4],
                call: [0,4,2], answer: [6,5,3], rhythm: [0,1.5,2.25], lead: .whistle, accompaniment: .pluck)
        case .christmas:
            // An original sleigh tune in six-eight, with a descending bell answer.
            part = Arrangement(tonic: 62, scale: major, harmony: [0,5,3,4,2,3,4,0],
                call: [2,3,4,6], answer: [7,5,3,2], rhythm: [0,0.5,1.5,2.5], lead: .chime, accompaniment: .celesta)
        case .bedroom: return bedroomScore()
        }
        func pitch(_ degree: Int) -> Int { part.tonic + part.scale[degree % 7] + 12 * (degree / 7) }
        var notes: [Note] = []
        let beats = Double(theme.beatsPerBar)
        for bar in 0..<16 {
            let root = part.harmony[bar % 8]
            let bridge = (8..<12).contains(bar)
            let motif = bar.isMultiple(of: 2) != bridge ? part.call : part.answer
            func add(_ beat: Double, _ midi: Int, _ length: Double, _ gain: Double, _ instrument: Instrument) {
                notes.append(Note(beat: Double(bar) * beats + beat, midi: midi, beats: length, gain: gain, instrument: instrument))
            }
            for (n, beat) in part.rhythm.enumerated() {
                let next = n + 1 < part.rhythm.count ? part.rhythm[n + 1] : beats
                let degree = motif[n] + root + (bridge ? 2 : 0)
                let note = pitch(degree) + (theme == .garage || theme == .forest ? 12 : 0)
                let length = max(0.18, (next - beat) * (theme == .forest ? 0.94 : 0.79))
                add(beat, note, length, n == 0 ? 0.19 : 0.155, part.lead)
                if bar % 4 == 3 { add(beat + 0.12, pitch(degree + 2), length, 0.046, part.accompaniment) }
            }
            add(0, pitch(root) - 24, 0.95, 0.22, .bass)
            add(beats / 2, pitch(root + 4) - 24, 0.69, 0.155, .bass)
            for beat in 0..<theme.beatsPerBar {
                let b = Double(beat)
                add(b + 0.55, pitch(root + (beat.isMultiple(of: 2) ? 2 : 4)), 0.43, 0.07, part.accompaniment)
                if !bridge || beat == 0 { add(b, 0, 0.29, beat == 0 ? 0.15 : 0.07, beat == 0 ? .kick : .clap) }
                add(b + 0.5, 0, 0.27, theme == .christmas ? 0.045 : 0.033, theme == .christmas ? .sleigh : .shaker)
            }
            if bar % 4 == 3 {
                for step in 0..<3 { add(beats - 0.75 + Double(step) / 4, pitch(root + step * 2) + 12, 0.46, 0.048, .celesta) }
            }
        }
        return notes
    }

    private static func bedroomScore() -> [Note] {
        var notes: [Note] = []
        func add(_ bar: Int, _ beat: Double, _ midi: Int, _ duration: Double,
                 _ gain: Double, _ instrument: Instrument) {
            notes.append(Note(beat: Double(bar * 4) + beat, midi: midi,
                              beats: duration, gain: gain, instrument: instrument))
        }

        // D major, with a 16-bar A / answer / daydream / homecoming form.
        // Extensions keep the sweetness playful: Dmaj9, Bm7, Gmaj7, A6...
        let chords = [
            [62, 66, 69, 73, 76], [59, 62, 66, 69, 74],
            [55, 59, 62, 66, 69], [57, 61, 64, 66, 71],
            [54, 62, 66, 69, 76], [52, 59, 62, 67, 71],
            [55, 59, 62, 64, 69], [57, 62, 64, 69, 73],
            [59, 62, 66, 69, 73], [54, 57, 61, 64, 69],
            [55, 59, 62, 66, 69], [54, 62, 66, 69, 74],
            [52, 55, 59, 62, 66], [57, 59, 62, 67, 71],
            [50, 57, 62, 66, 71], [57, 61, 64, 67, 71]
        ]
        let bass = [38, 35, 43, 45, 42, 40, 43, 45, 35, 42, 43, 42, 40, 45, 38, 45]
        // Each tuple is (beat, MIDI pitch, sounding length in beats). Rests and
        // longer answers give the hook space between its skipping little runs.
        let melody: [[(Double, Int, Double)]] = [
            [(0, 78, 0.7), (0.75, 81, 0.4), (1.25, 83, 0.65), (2, 81, 0.45), (2.5, 78, 0.9), (3.5, 76, 0.4)],
            [(0, 74, 1.25), (1.5, 78, 0.4), (2, 81, 0.4), (2.75, 78, 0.9)],
            [(0, 79, 0.65), (0.75, 83, 0.4), (1.25, 86, 0.7), (2.25, 83, 0.4), (2.75, 81, 0.9)],
            [(0, 76, 1.2), (1.5, 73, 0.4), (2.25, 76, 0.65), (3.25, 81, 0.55)],
            [(0, 78, 0.7), (0.75, 81, 0.4), (1.25, 86, 0.75), (2.25, 85, 0.4), (2.75, 83, 0.45), (3.5, 81, 0.4)],
            [(0, 79, 0.9), (1.25, 78, 0.4), (1.75, 76, 0.4), (2.5, 74, 0.95)],
            [(0, 71, 0.6), (0.75, 74, 0.4), (1.25, 79, 0.85), (2.5, 78, 0.45), (3.25, 76, 0.55)],
            [(0, 74, 1.2), (1.5, 73, 0.65), (2.5, 69, 0.55), (3.5, 73, 0.4)],
            [(0, 83, 1.4), (1.75, 81, 0.45), (2.5, 78, 1.1)],
            [(0.25, 81, 1.1), (1.75, 80, 0.4), (2.5, 78, 0.45), (3.25, 76, 0.55)],
            [(0, 79, 1.15), (1.5, 83, 0.4), (2.25, 86, 1.25)],
            [(0.25, 85, 0.8), (1.5, 81, 0.7), (2.5, 78, 0.55), (3.25, 74, 0.6)],
            [(0, 76, 0.7), (0.75, 79, 0.4), (1.25, 83, 0.65), (2, 81, 0.45), (2.75, 79, 0.75)],
            [(0, 78, 0.7), (0.75, 76, 0.4), (1.5, 74, 0.8), (2.5, 73, 0.55), (3.25, 76, 0.6)],
            [(0, 78, 0.7), (0.75, 81, 0.4), (1.25, 86, 1.65), (3.25, 83, 0.55)],
            [(0, 81, 0.65), (0.75, 79, 0.4), (1.5, 76, 0.6), (2.5, 73, 0.45), (3.25, 76, 0.6)]
        ]

        for bar in 0..<bedroomBars {
            let daydream = (8..<12).contains(bar)
            for (beat, midi, duration) in melody[bar] {
                add(bar, beat, midi, duration + 0.5, daydream ? 0.155 : 0.17, .celesta)
            }
            // A soft wooden countervoice enters for the reprise and resolves below the bells.
            if bar >= 12 {
                add(bar, 0.5, chords[bar][1], 0.8, 0.054, .marimba)
                add(bar, 2.5, chords[bar][2], 1.15, 0.048, .whistle)
            }
            // The little plucked answer bounces between the lead phrases.
            let pattern = daydream ? [1, 3, 2, 4] : [1, 3, 2, 4, 2, 3, 1, 4]
            for (step, chordIndex) in pattern.enumerated() {
                let beat = daydream ? Double(step) + 0.54 : Double(step) * 0.5 + (step.isMultiple(of: 2) ? 0 : 0.04)
                add(bar, beat, chords[bar][chordIndex], 0.56, step.isMultiple(of: 2) ? 0.038 : 0.052, .pluck)
            }
            for beat in [0.0, 2.0] {
                for pitch in chords[bar].dropFirst() {
                    add(bar, beat, pitch, 1.85, 0.018, .chord)
                }
            }
            for (beat, interval, duration, gain) in [(0.0, 0, 0.9, 0.19), (1.5, 7, 0.4, 0.115),
                                                       (2.0, 12, 0.75, 0.135), (3.25, 7, 0.55, 0.12)] {
                add(bar, beat, bass[bar] + interval, duration, gain, .bass)
            }
            for beat in [0.0, 2.0] { add(bar, beat, 0, 0.6, daydream ? 0.14 : 0.20, .kick) }
            for beat in [1.0, 3.0] { add(bar, beat, 0, 0.38, daydream ? 0.085 : 0.115, .clap) }
            for step in 0..<8 {
                add(bar, Double(step) * 0.5 + (step.isMultiple(of: 2) ? 0 : 0.04), 0,
                    0.19, step.isMultiple(of: 2) ? 0.029 : 0.043, .shaker)
            }
            // A brief rising glint announces each new four-bar phrase.
            if bar % 4 == 3 {
                for (step, pitch) in [chords[bar][2] + 12, chords[bar][3] + 12, chords[bar][4] + 12].enumerated() {
                    add(bar, 3.0 + Double(step) * 0.25, pitch, 1.15, 0.040, .chime)
                }
            }
        }
        return notes
    }
}
