import Foundation

/// Deterministic PRNG (SplitMix64). Given the same seed it produces the same stream on every
/// machine and every process — this is what makes routines *learnable* ("same song, same class").
///
/// Do NOT use the system RNG anywhere in generation: it is nondeterministic by design.
public struct SplitMix64: RandomNumberGenerator {
    private var state: UInt64

    public init(seed: UInt64) {
        self.state = seed
    }

    public mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}

/// Stable string hash (FNV-1a, 64-bit). `String.hashValue` is randomized per process, so we cannot
/// use it to derive the seed — this gives a process-independent hash of the track key.
public func stableHash(_ string: String) -> UInt64 {
    var hash: UInt64 = 0xcbf2_9ce4_8422_2325
    for byte in string.utf8 {
        hash ^= UInt64(byte)
        hash = hash &* 0x0000_0100_0000_01B3
    }
    return hash
}

extension SplitMix64 {
    /// A uniform value in `0..<bound`, for a finite `bound > 0`.
    ///
    /// Written out rather than calling `Double.random(in:using:)`: which song gets which moves
    /// must not depend on how the standard library happens to turn random bits into a `Double`
    /// (that routine carries a note that it is due a rewrite). This is the same arithmetic the
    /// standard library used when the golden snapshots were recorded: the low 53 bits of one draw
    /// scaled into `[0, 1)`, drawn again in the one-in-2^53 case that the product rounds up to
    /// `bound`. `GoldenRoutineTests` holds it to that on every platform CI runs.
    mutating func uniform(below bound: Double) -> Double {
        while true {
            let unit = Double(next() & ((1 << 53) - 1)) * 0x1p-53
            let value = bound * unit
            if value < bound { return value }
        }
    }

    /// Weighted pick over `(item, weight)` pairs. Weights need not sum to 1. Deterministic.
    /// Returns nil only if `items` is empty. If no weight is positive, or the weights do not add up
    /// to a finite number, it returns the first item without drawing.
    mutating func weightedPick<T>(_ items: [(T, Double)]) -> T? {
        let total = items.reduce(0.0) { $0 + max($1.1, 0) }
        guard total > 0, total.isFinite else { return items.first?.0 }
        var r = uniform(below: total)
        for (item, weight) in items {
            let w = max(weight, 0)
            if r < w { return item }
            r -= w
        }
        return items.last?.0
    }
}
