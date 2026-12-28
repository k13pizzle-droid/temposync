import XCTest
@testable import RoutineKit

/// Golden snapshots: "same song, same class" pinned against recorded output.
///
/// The determinism tests in `RoutineKitTests` compare two `generate` calls in one process, so they
/// cannot see a change that reshuffles every song consistently (a different RNG formula, a new
/// toolchain, another platform). These compare against values recorded on 2026-12-23 from the
/// generator as it stood then. Every input here is made of whole 32-count phrases.
///
/// If one of these fails, every saved class and every song a rider has learned changes. Only
/// re-record when that is the intent, and say so in the commit.
final class GoldenRoutineTests: XCTestCase {

    let gen = RoutineGenerator()

    // MARK: Inputs

    private var anthemSections: [Section] { SampleSongs.edmAnthem().sections }

    /// A 9-phrase song in the shape `StructurePrior` gives a short track.
    private var shortSections: [Section] {
        let shape: [(SectionType, Int)] = [(.intro, 1), (.verse, 2), (.chorus, 1), (.verse, 2), (.chorus, 2), (.outro, 1)]
        var sections: [Section] = []
        var count = 0
        for (type, phrases) in shape {
            sections.append(Section(type: type, startCount: count, counts: phrases * 32))
            count += phrases * 32
        }
        return sections
    }

    private struct Golden {
        let name: String
        let request: RoutineRequest
        let fingerprint: UInt64
        let storyboard: [String]
    }

    private var goldens: [Golden] {
        [
            Golden(
                name: "anthem, seed 42, skill 3, hard, learned",
                request: SampleSongs.edmAnthem(),
                fingerprint: 0x63d9_f8a6_2c3b_4a14,
                storyboard: [
                    "Seated Flat×64", "Push-Up Combo×32", "Seated Flat×32", "Push-Up Combo×32",
                    "Seated Flat×32", "Hovers×64", "Standing Run×32", "Standing Sprint×64",
                    "Standing Run×32", "Push-Up Combo×32", "Seated Flat×32", "Push-Up Combo×32",
                    "Seated Flat×32", "Push-Up Combo×32", "Seated Flat×32", "Hovers×64", "Standing Run×32",
                    "Standing Sprint×64", "Standing Run×32", "Standing Sprint×64", "Standing Run×32",
                    "Standing Sprint×32", "Push-Up Combo×32", "Seated Flat×32", "Standing Run×32",
                    "Standing Sprint×64", "Standing Run×32", "Seated Flat×64"
                ]),
            Golden(
                name: "anthem, seed 7, skill 1, easy, prior",
                request: SampleSongs.edmAnthem(seed: 7, skill: .one, intensity: .easy, confidence: .prior),
                fingerprint: 0xc0fc_bdb2_f2de_ac21,
                storyboard: [
                    "Seated Flat×64", "Tap-Backs×128", "Seated Flat×64", "Standing Run×128",
                    "Press-Downs×16", "Tap-Backs×176", "Seated Flat×64", "Standing Run×256",
                    "Press-Downs×16", "Tap-Backs×48", "Standing Run×128", "Seated Flat×64"
                ]),
            Golden(
                name: "sprint song, seed 3, skill 2, medium, learned",
                request: RoutineRequest(
                    trackKey: "golden:sprint", bpm: 128, sections: anthemSections, confidence: .learned,
                    skillLevel: .two, intensity: .medium, seed: 3, classRole: .sprint),
                fingerprint: 0x966c_863e_d6f4_1166,
                storyboard: [
                    "Seated Flat×64", "Tap-Backs×16", "Seated Flat×112", "Tap-Backs×64", "Standing Run×32",
                    "Standing Sprint×64", "Standing Run×32", "Handlebar Push-Ups×16", "Seated Flat×48",
                    "Tap-Backs×16", "Seated Flat×112", "Tap-Backs×64", "Standing Run×32",
                    "Standing Sprint×64", "Standing Run×32", "Standing Sprint×64", "Standing Run×32",
                    "Standing Sprint×32", "Handlebar Push-Ups×16", "Seated Flat×48", "Standing Run×32",
                    "Standing Sprint×64", "Standing Run×32", "Seated Flat×64"
                ]),
            Golden(
                name: "climb song at 96 BPM, seed 9, skill 3, hard, learned",
                request: RoutineRequest(
                    trackKey: "golden:climb", bpm: 96, sections: anthemSections, confidence: .learned,
                    skillLevel: .three, intensity: .hard, seed: 9, classRole: .climb),
                fingerprint: 0x8887_b8cc_a110_6075,
                storyboard: [
                    "Seated Flat×64", "Tap-Backs×16", "Heavy Climb×112", "Seated Climb×64",
                    "Standing Run×32", "Standing Climb×64", "Standing Run×32", "Press-Downs×16",
                    "Tap-Backs×64", "Heavy Climb×112", "Seated Climb×64", "64-Count Combo×128",
                    "Standing Run×32", "Standing Climb×64", "Standing Run×32", "Press-Downs×16",
                    "Tap-Backs×48", "Standing Run×32", "Standing Climb×64", "Standing Run×32",
                    "Seated Flat×64"
                ]),
            Golden(
                name: "short song, seed 1, skill 3, super hard, prior",
                request: RoutineRequest(
                    trackKey: "golden:short", bpm: 128, sections: shortSections, confidence: .prior,
                    skillLevel: .three, intensity: .superHard, seed: 1),
                fingerprint: 0xed1b_20a8_a7f2_756c,
                storyboard: [
                    "Seated Flat×96", "Standing Heavy Climb×32", "Tap-Backs×16", "Seated Flat×48",
                    "Standing Heavy Climb×64", "Seated Flat×32"
                ]),
        ]
    }

    // MARK: Tests

    func testGoldenRoutines() {
        for golden in goldens {
            let routine = gen.generate(golden.request)
            XCTAssertEqual(routine.storyboard, golden.storyboard, golden.name)
            XCTAssertEqual(routine.fingerprint, golden.fingerprint,
                           "\(golden.name): got 0x\(String(routine.fingerprint, radix: 16))\n"
                           + routine.snapshotLines.joined(separator: "\n"))
        }
    }

    /// One digest over 5,400 routines: every class role, all five dial steps, all three skills,
    /// two tempos either side of the Standing Climb gate, two layouts. This is what pins the
    /// weighted pick, which a handful of routines would only sample.
    func testGoldenSweepDigest() {
        XCTAssertEqual(Self.sweepDigest(gen, anthem: anthemSections, short: shortSections),
                       0x221b_9b4f_5fae_e49a,
                       "the generator's output changed somewhere in the sweep")
    }

    static func sweepDigest(_ gen: RoutineGenerator, anthem: [Section], short: [Section]) -> UInt64 {
        let roles: [SongRole?] = [nil] + SongRole.allCases
        let dials: [IntensityDial] = [.superEasy, .easy, .medium, .hard, .superHard]
        var digest: UInt64 = 0xcbf2_9ce4_8422_2325
        for (layoutName, sections) in [("anthem", anthem), ("short", short)] {
            for seed in UInt64(0)..<10 {
                for role in roles {
                    for dial in dials {
                        for skill in SkillTier.allCases {
                            for bpm in [96.0, 128.0] {
                                let request = RoutineRequest(
                                    trackKey: "sweep:\(layoutName):\(role?.rawValue ?? "none"):\(Int(bpm))",
                                    bpm: bpm, sections: sections,
                                    confidence: seed % 2 == 0 ? .learned : .prior,
                                    skillLevel: skill, intensity: dial, seed: seed, classRole: role)
                                digest = (digest ^ gen.generate(request).fingerprint) &* 0x0000_0100_0000_01B3
                            }
                        }
                    }
                }
            }
        }
        return digest
    }
}
