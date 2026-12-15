/// The garage turns the whole car, including its tire contacts. The first
/// gesture takes over at the current pose and ends the automatic tour.
public struct ShowcaseRotation: Sendable {
    public private(set) var turns = 0.0
    private var elapsed: Double?

    public init(automatic: Bool) {
        elapsed = automatic ? 0 : nil
    }

    public var isPlaying: Bool { elapsed != nil }
    public var degrees: Int { Int((turns * 360).rounded()) % 360 }
    /// Keep the spoken angle silent until the automatic tour settles.
    public var restingDegrees: Int? { isPlaying ? nil : degrees }

    // The camera looks from (0.96, 0.79, 1.08), 48° to the right of
    // the nose (+X). Describe the visible side, not the turntable dial.
    private static let views = [
        "Vue de face", "Trois quarts avant droit",
        "Profil droit", "Trois quarts arrière droit",
        "Vue de dos", "Trois quarts arrière gauche",
        "Profil gauche", "Trois quarts avant gauche"
    ]

    public static func viewName(at degrees: Int) -> String {
        let bearing = (degrees % 360 + 360 + 48) % 360
        return views[((bearing + 22) / 45) % 8]
    }

    public mutating func advance(dt: Double) {
        guard let elapsed, dt.isFinite, dt > 0 else { return }
        let seconds = elapsed + min(dt, 0.1)
        let progress = max(0, seconds - 0.45) / 6.4
        if progress >= 1 {
            self.elapsed = nil
            turns = 0
        } else {
            self.elapsed = seconds
            turns = progress * progress * (3 - 2 * progress)
        }
    }

    /// Eight presses in the same direction return to the starting angle.
    public mutating func step(right: Bool) {
        turn(by: right ? 0.125 : -0.125)
    }

    /// Use the actual width of the card, independently of screen resolution.
    public mutating func drag(delta: Double, width: Double) {
        guard width.isFinite, width > 0 else { return }
        turn(by: delta / width)
    }

    private mutating func turn(by amount: Double) {
        guard amount.isFinite, amount != 0 else { return }
        elapsed = nil
        turns = (turns + amount).truncatingRemainder(dividingBy: 1)
        if turns < 0 { turns += 1 }
    }
}
