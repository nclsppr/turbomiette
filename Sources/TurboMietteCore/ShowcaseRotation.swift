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
