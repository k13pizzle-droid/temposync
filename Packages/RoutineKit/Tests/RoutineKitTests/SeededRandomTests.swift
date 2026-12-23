import XCTest
@testable import RoutineKit

/// The seeded RNG is what makes a routine repeatable, so its output is pinned here bit for bit.
/// `GoldenRoutineTests` pins the routines that come out of it.
final class SeededRandomTests: XCTestCase {

    func testSplitMix64Stream() {
        var rng = SplitMix64(seed: 42)
        XCTAssertEqual((0..<4).map { _ in rng.next() },
                       [0xbdd7_3226_2feb_6e95, 0x28ef_e333_b266_f103, 0x4752_6757_130f_9f52, 0x581c_e1ff_0e4a_e394])
    }

    func testUniformIsTheLow53BitsScaledIntoTheBound() {
        // Recorded on 2026-12-23, when this was checked equal to `Double.random(in: 0..<bound,
        // using:)` over 2,000,000 draws on Linux (Swift 6.4.4).
        var unit = SplitMix64(seed: 42)
        XCTAssertEqual((0..<4).map { _ in unit.uniform(below: 1.0).bitPattern },
                       [0x3fe7_3226_2feb_6e95, 0x3fdf_c667_64cd_e206, 0x3fe2_6757_130f_9f52, 0x3fec_e1ff_0e4a_e394])
        var scaled = SplitMix64(seed: 42)
        XCTAssertEqual((0..<4).map { _ in scaled.uniform(below: 37.5).bitPattern },
                       [0x403b_2ec4_c027_e597, 0x4032_9e40_9510_a270, 0x4035_911a_0a56_4eb4, 0x4040_ec6b_725f_e159])
    }

    func testUniformStaysBelowTheBoundAndUsesOneDrawEach() {
        var rng = SplitMix64(seed: 7)
        var reference = SplitMix64(seed: 7)
        for bound in [1e-9, 0.3, 1, 3.25, 1e12] {
            for _ in 0..<2_000 {
                let value = rng.uniform(below: bound)
                _ = reference.next()
                XCTAssertGreaterThanOrEqual(value, 0)
                XCTAssertLessThan(value, bound)
            }
        }
        XCTAssertEqual(rng.next(), reference.next(), "uniform(below:) should take one draw per value")
    }

    func testUniformDrawsAgainWhenTheProductRoundsUpToTheBound() {
        // With the smallest positive bound every product rounds to either 0 or the bound itself,
        // so this walks the draw-again path many times. The result must still be below the bound.
        var rng = SplitMix64(seed: 11)
        for _ in 0..<200 {
            XCTAssertEqual(rng.uniform(below: .leastNonzeroMagnitude), 0)
        }
    }

    func testWeightedPickFollowsTheWeights() {
        var rng = SplitMix64(seed: 3)
        var counts = ["a": 0, "b": 0, "c": 0]
        for _ in 0..<20_000 {
            let pick = rng.weightedPick([("a", 1.0), ("b", 3.0), ("c", 0.0)])
            counts[pick ?? "nil", default: 0] += 1
        }
        XCTAssertEqual(counts["c"], 0, "a zero weight is never picked")
        XCTAssertEqual(Double(counts["b"]!) / Double(counts["a"]!), 3.0, accuracy: 0.2)
    }

    func testWeightedPickWithNoUsableWeightsReturnsTheFirstItemWithoutDrawing() {
        var rng = SplitMix64(seed: 5)
        var reference = SplitMix64(seed: 5)
        XCTAssertNil(rng.weightedPick([(String, Double)]()))
        XCTAssertEqual(rng.weightedPick([("a", 0.0), ("b", -1.0)]), "a")
        XCTAssertEqual(rng.weightedPick([("a", 1.0), ("b", .infinity)]), "a")
        XCTAssertEqual(rng.weightedPick([("a", .nan), ("b", 1.0)]), "a")
        XCTAssertEqual(rng.next(), reference.next())
    }
}
