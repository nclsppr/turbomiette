import AVFoundation
import Foundation

/// Offline synthesis QA. The production composition is compiled directly here.
@main
struct PreviewBedroomMusic {
    static func main() throws {
        let output = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first
            ?? "docs/qa/ipad-controls-music/audio", isDirectory: true)
        try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
        let sampleRate = 44_100.0
        var timings: [Double] = []
        var samples: [Float] = []
        for _ in 0..<3 {
            let start = Date()
            samples = ArcadeMusic.makeBedroomSamples(sampleRate: sampleRate)
            timings.append(Date().timeIntervalSince(start) * 1_000)
        }
        let repeated = ArcadeMusic.makeBedroomSamples(sampleRate: sampleRate)
        let deterministic = samples == repeated
        let peak = samples.reduce(Float.zero) { max($0, abs($1)) }
        let energy = samples.reduce(0.0) { $0 + Double($1) * Double($1) }
        let rms = sqrt(energy / Double(samples.count))
        var squaredDeltas = 0.0
        var maxDelta: Float = 0
        for frame in 1..<samples.count {
            let delta = samples[frame] - samples[frame - 1]
            squaredDeltas += Double(delta * delta)
            maxDelta = max(maxDelta, abs(delta))
        }
        let derivativeRMS = sqrt(squaredDeltas / Double(samples.count - 1))
        let seam = abs(samples[0] - samples[samples.count - 1])
        let seamWindow = Int(sampleRate * 0.020)
        let beforeEnergy = samples.suffix(seamWindow).reduce(0.0) { $0 + Double($1) * Double($1) }
        let afterEnergy = samples.prefix(seamWindow).reduce(0.0) { $0 + Double($1) * Double($1) }
        let finite = samples.allSatisfy { $0.isFinite }
        guard finite, peak < 0.83, rms > 0.08, deterministic,
              Double(seam) < max(0.005, derivativeRMS * 2) else {
            fatalError("Music QA failed: peak=\(peak), rms=\(rms), seam=\(seam), derivative RMS=\(derivativeRMS)")
        }

        let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1)!
        func write(_ name: String, _ data: [Float]) throws {
            let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(data.count))!
            buffer.frameLength = AVAudioFrameCount(data.count)
            data.withUnsafeBufferPointer { source in
                buffer.floatChannelData![0].update(from: source.baseAddress!, count: source.count)
            }
            let settings: [String: Any] = [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVSampleRateKey: sampleRate,
                AVNumberOfChannelsKey: 1,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false
            ]
            let file = try AVAudioFile(forWriting: output.appendingPathComponent(name), settings: settings)
            try file.write(from: buffer)
        }
        try write("paillettes-en-roue-libre.wav", samples)
        let seamPreviewFrames = Int(sampleRate * 3)
        try write("loop-seam-6s.wav", Array(samples.suffix(seamPreviewFrames)) + Array(samples.prefix(seamPreviewFrames)))
        let diagnostic: [String: Any] = [
            "title": ArcadeMusic.bedroomTitle,
            "composition": "original, 16-bar D-major celesta/pluck/chime/bass/percussion score",
            "bpm": ArcadeMusic.bedroomTempo,
            "bars": ArcadeMusic.bedroomBars,
            "sampleRate": sampleRate,
            "channels": 1,
            "frames": samples.count,
            "seconds": Double(samples.count) / sampleRate,
            "bufferBytes": samples.count * MemoryLayout<Float>.size,
            "peak": Double(peak),
            "rms": rms,
            "rmsDBFS": 20 * log10(rms),
            "clippedSamples": samples.filter { abs($0) >= 1 }.count,
            "allSamplesFinite": finite,
            "deterministicRepeatedRender": deterministic,
            "loopSeamAbsoluteDelta": Double(seam),
            "adjacentSampleDeltaRMS": derivativeRMS,
            "maxAdjacentSampleDelta": Double(maxDelta),
            "seamBefore20msRMS": sqrt(beforeEnergy / Double(seamWindow)),
            "seamAfter20msRMS": sqrt(afterEnergy / Double(seamWindow)),
            "renderMilliseconds": timings,
            "renderMedianMilliseconds": timings.sorted()[1],
            "osVersion": ProcessInfo.processInfo.operatingSystemVersionString,
            "activeProcessorCount": ProcessInfo.processInfo.activeProcessorCount,
            "listeningStatus": "objective waveform checks only; no subjective listening assertion",
            "runtime": "cached immutable PCM; AVAudioPlayerNode loops it; only varispeed and gain change during a race"
        ]
        let json = try JSONSerialization.data(withJSONObject: diagnostic, options: [.prettyPrinted, .sortedKeys])
        try json.write(to: output.appendingPathComponent("diagnostics.json"))
        print(String(data: json, encoding: .utf8)!)
    }
}
