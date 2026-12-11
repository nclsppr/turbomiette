#!/usr/bin/env bash
# macOS build-time extract of the game's original compositions, never played on the build host.
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p web/public/audio
cp Sources/TurboMiette/ArcadeAudio.swift "$work/ArcadeAudio.swift"
cat >> "$work/ArcadeAudio.swift" <<'SWIFT'
@main @MainActor
private struct ExportLoops {
    static func main() throws {
        let audio = ArcadeAudio()
        let dir = URL(fileURLWithPath: CommandLine.arguments[1])
        try audio.writeArcadeLoop(dir)
        let samples = ArcadeMusic.makeBedroomSamples(sampleRate: 44100)
        let format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)!
        let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count))!
        buffer.frameLength = buffer.frameCapacity
        buffer.floatChannelData![0].update(from: samples, count: samples.count)
        try save(buffer, to: dir.appendingPathComponent("bedroom.caf"))
    }
    static func save(_ buffer: AVAudioPCMBuffer, to url: URL) throws {
        let file = try AVAudioFile(forWriting: url, settings: buffer.format.settings)
        try file.write(from: buffer)
    }
}
private extension ArcadeAudio {
    func writeArcadeLoop(_ dir: URL) throws {
        try ExportLoops.save(makeMusic(), to: dir.appendingPathComponent("arcade.caf"))
    }
}
SWIFT
xcrun swiftc -O -parse-as-library "$work/ArcadeAudio.swift" Sources/TurboMiette/ArcadeMusic.swift -o "$work/export"
"$work/export" "$work"
for loop in arcade bedroom; do
    ffmpeg -y -loglevel error -i "$work/$loop.caf" -c:a aac -b:a 96k -movflags +faststart "web/public/audio/$loop.m4a"
done
