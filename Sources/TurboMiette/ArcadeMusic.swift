import Foundation

/// An original score rendered into a looping PCM buffer before playback begins.
/// The race only reads the finished buffer; it never synthesizes individual notes.
enum ArcadeMusic {
    static let bedroomTitle = "Paillettes en roue libre"
    static let bedroomTempo = 132.0
    static let bedroomBars = 16

    private enum Instrument {
        case celesta, pluck, chime, bass, chord, kick, clap, shaker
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
        let secondsPerBeat = 60 / bedroomTempo
        let count = Int((Double(bedroomBars * 4) * secondsPerBeat * sampleRate).rounded())
        var samples = [Float](repeating: 0, count: count)
        for note in bedroomScore() {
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
