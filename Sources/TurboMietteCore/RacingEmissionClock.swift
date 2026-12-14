/// One shared tick for tire debris and boost trails. Fractions of a tick
/// survive frame boundaries and changes in the thermal budget.
public struct RacingEmissionClock: Sendable {
    private var remaining = 1.0

    public init() {}

    public mutating func advance(dt: Double, conserveEffects: Bool) -> Bool {
        guard dt.isFinite, dt > 0 else { return false }
        remaining -= dt / (conserveEffects ? 0.16 : 0.065)
        guard remaining <= 1e-12 else { return false }
        // Never replay missed ticks at the current axle position after a stall.
        remaining = remaining <= -1 ? 1 : min(1, remaining + 1)
        return true
    }
}
