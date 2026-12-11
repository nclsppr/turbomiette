/// Cutoff frequency and relative volume for the miniature tires' filtered rolling noise.
/// Both renderers use the same material under the player's contact patch.
public struct TireSound: Sendable {
    public let cutoff: Double
    public let volume: Double

    public static let silent = TireSound(cutoff: 400, volume: 0)

    public init(racer: RacerState, track: BreakfastTrack, phase: RacePhase) {
        guard phase == .racing, !racer.isFalling, !racer.isEliminated, !racer.isFinished,
              racer.jumpHeight < 0.02, racer.speed > 5 else { self = .silent; return }
        var surface = racer.surface
        if surface == .table, track.id == "unicorn-bedroom", UnicornBedroomLayout.bed.contains(racer.position) { surface = .cloth }
        let tone: (Double, Double)
        switch surface {
        case .table: tone = track.id == "garage-workshop" ? (790, 0.054) : (1080, 0.038)
        case .wood: tone = (690, 0.050)
        case .cloth: tone = (280, 0.030)
        case .sand: tone = (2500, 0.085)
        case .earth: tone = (1430, 0.074)
        case .snow: tone = (1840, 0.060)
        case .ice: tone = (3300, 0.025)
        case .ruler: tone = (1840, 0.046)
        case .toast: tone = (2200, 0.060)
        case .coffee, .oil: tone = (1050, 0.054)
        case .jam: tone = (430, 0.055)
        }
        let speed = min(1, racer.speed / 430)
        cutoff = tone.0 * (0.65 + 0.35 * speed)
        volume = tone.1 * speed
    }

    private init(cutoff: Double, volume: Double) { self.cutoff = cutoff; self.volume = volume }
}
