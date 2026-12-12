import Foundation

// Compile alongside TurboMietteCore to sample the same slopes as a car.
@main
struct MapGuide {
    static func main() throws {
        let courses = BreakfastTrack.allCircuits + SeasonChampionship.current.stages.map(\.track)
        let guides = Dictionary(uniqueKeysWithValues: courses.map { track in
            var points = [[Double]]()
            for i in track.route.indices {
                let a = track.route[i]
                let b = track.route[(i + 1) % track.route.count]
                let count = max(1, Int(ceil((b - a).length / 12)))
                for s in 0..<count {
                    let p = a + (b - a) * (Double(s) / Double(count))
                    points.append([p.x, p.y, track.elevation(at: p)])
                }
            }
            return (track.artworkID, points)
        })
        FileHandle.standardOutput.write(try JSONEncoder().encode(guides))
    }
}
