#!/usr/bin/env bash
# Pre-render the same gapless AAC loops used by the Apple and browser players.
set -euo pipefail
cd "$(dirname "$0")/../.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cat > "$work/render.swift" <<'SWIFT'
import AVFoundation
import Foundation

@main struct ExportScore {
    static func main() throws {
        let destination = URL(fileURLWithPath: CommandLine.arguments[1])
        let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
        for theme in ToyTheme.allCases {
            for finalLap in [false, true] {
                let samples = ArcadeMusic.render(theme, finalLap: finalLap, sampleRate: format.sampleRate)
                let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count))!
                buffer.frameLength = buffer.frameCapacity
                samples.withUnsafeBufferPointer { source in
                    buffer.floatChannelData![0].update(from: source.baseAddress!, count: source.count)
                }
                let name = theme.rawValue + (finalLap ? "-final" : "")
                let file = try AVAudioFile(forWriting: destination.appendingPathComponent(name + ".caf"), settings: format.settings)
                try file.write(from: buffer)
            }
        }
    }
}
SWIFT
xcrun swiftc -O -parse-as-library Sources/TurboMiette/ArcadeMusic.swift "$work/render.swift" -o "$work/render"
"$work/render" "$work"
mkdir -p web/public/audio
for score in "$work"/*.caf; do
    name=$(basename "$score" .caf)
    ffmpeg -y -loglevel error -i "$score" -c:a aac -b:a 96k -movflags +faststart "web/public/audio/$name.m4a"
done
