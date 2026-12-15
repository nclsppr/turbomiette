/// Changes the size of a ring of reusable racing effects without allocating
/// another buffer or changing the scene graph.
public enum RacingParticlePool {
    /// Move the newest surviving particles to the front, oldest first.
    /// The caller retires the old suffix and resumes writing at count % budget.
    public static func packNewest<Particle>(
        _ slots: inout [Particle], limit: Int, cursor: Int, budget: Int,
        isAlive: (Particle) -> Bool
    ) -> Int {
        precondition((1...slots.count).contains(limit) && (0..<limit).contains(cursor))
        precondition((1...slots.count).contains(budget))

        func reverse(_ range: Range<Int>) {
            for offset in 0..<(range.count / 2) {
                slots.swapAt(range.lowerBound + offset, range.upperBound - 1 - offset)
            }
        }

        // The last write is immediately before the cursor. Reverse each
        // side separately to visit newest first, even after a wrap.
        reverse(0..<cursor)
        reverse(cursor..<limit)
        var kept = 0
        for i in 0..<limit where isAlive(slots[i]) {
            if i != kept { slots.swapAt(kept, i) }
            kept += 1
            if kept == budget { break }
        }
        reverse(0..<kept)
        return kept
    }
}
