import XCTest
@testable import RoutineKit

/// Sections that are on the 4-count grid but are not whole 32-count phrases.
///
/// Nothing in the app produces these today (`StructurePrior` and `SectionCapture` both emit whole
/// phrases from count 0), but `Section` accepts them, so the generator has to stay inside its own
/// grammar when it gets them.
final class OffPhraseTests: XCTestCase {

    let gen = RoutineGenerator()

    private func request(_ sections: [Section], key: String = "off-phrase", bpm: Double = 128,
                         skill: SkillTier = .three, dial: IntensityDial = .hard,
                         confidence: MapConfidence = .learned, seed: UInt64 = 1,
                         role: SongRole? = nil) -> RoutineRequest {
        RoutineRequest(trackKey: key, bpm: bpm, sections: sections, confidence: confidence,
                       skillLevel: skill, intensity: dial, seed: seed, classRole: role)
    }

    // MARK: The tail (what is left after the last whole phrase)

    func testTailIsTiledWithLegalBlockLengths() {
        // A 4-phrase verse plus a tail of every length on the 4-count grid.
        for tail in stride(from: 4, through: 28, by: 4) {
            let sections = [Section(type: .verse, startCount: 0, counts: 128 + tail)]
            let routine = gen.generate(request(sections))
            XCTAssertEqual(Grammar.checkBoundaries(routine.events), [], "tail of \(tail) counts")

            // The tail is easy riding, in order, with no overlap, and never runs past the song.
            let tailEvents = routine.events.filter { $0.startCount >= 128 }
            XCTAssertTrue(tailEvents.allSatisfy { $0.move.name == "Seated Flat" }, "tail of \(tail) counts")
            var cursor = 128
            for event in tailEvents {
                XCTAssertEqual(event.startCount, cursor, "tail of \(tail) counts")
                cursor = event.endCount
            }
            XCTAssertLessThanOrEqual(cursor, 128 + tail, "tail of \(tail) counts")
            // Everything that can be covered with 8-count blocks is covered.
            XCTAssertEqual(cursor - 128, (tail / 8) * 8, "tail of \(tail) counts")
        }
    }

    func testTailCountdownAndCuesStayInsideTheRoutine() {
        for tail in stride(from: 8, through: 28, by: 4) {
            let sections = [
                Section(type: .verse, startCount: 0, counts: 64),
                Section(type: .chorus, startCount: 64, counts: 64 + tail),
            ]
            let routine = gen.generate(request(sections))
            XCTAssertEqual(Grammar.validate(routine, request: request(sections)), [], "tail of \(tail) counts")
            for cue in routine.events.flatMap({ $0.cues }) {
                XCTAssertTrue((routine.startCount..<routine.endCount).contains(cue.atCount),
                              "tail of \(tail): cue \(cue.type.rawValue) at \(cue.atCount)")
            }
        }
    }

    // MARK: A section boundary inside a phrase

    func testAMoveDoesNotCarryIntoASectionItHasNoAffinityFor() {
        // The chorus ends 16 counts into the phrase that starts at 32... and an intro follows.
        // Sprints tile in 8s and 16s, so without a check a sprint block starts inside the intro.
        let sections = [
            Section(type: .chorus, startCount: 0, counts: 48),
            Section(type: .intro, startCount: 48, counts: 80),
            Section(type: .chorus, startCount: 128, counts: 96),
        ]
        var sawWorkInFirstChorus = false
        for seed in UInt64(0)..<40 {
            for role in [SongRole?.none, .sprint, .jumps, .arms] {
                let req = request(sections, key: "carry-\(role?.rawValue ?? "none")", seed: seed, role: role)
                let routine = gen.generate(req)
                XCTAssertEqual(Grammar.checkSectionAffinity(routine.events, sections: sections), [],
                               "seed \(seed) role \(role?.rawValue ?? "none")")
                if routine.events.contains(where: { $0.startCount < 48 && $0.move.name != "Seated Flat" }) {
                    sawWorkInFirstChorus = true
                }
            }
        }
        // The test only means something if some routine was doing chorus work at the boundary.
        XCTAssertTrue(sawWorkInFirstChorus, "no routine put a working move in the opening chorus")
    }

    // MARK: Fuzz

    /// Random layouts on the 4-count grid: any section type, lengths that are mostly not whole phrases.
    private func offPhraseLayout(_ rng: inout SplitMix64) -> [Section] {
        let lengths = [8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 100, 128]
        let types = SectionType.allCases
        var sections: [Section] = []
        var count = 0
        for _ in 0..<(1 + Int(rng.next() % 10)) {
            let length = lengths[Int(rng.next() % UInt64(lengths.count))]
            sections.append(Section(type: types[Int(rng.next() % UInt64(types.count))],
                                    startCount: count, counts: length))
            count += length
        }
        return sections
    }

    func testGrammarHoldsOnOffPhraseLayouts() {
        var rng = SplitMix64(seed: 20_261_223)
        let roles: [SongRole?] = [nil] + SongRole.allCases
        var runs = 0
        var failures: [String] = []
        for layoutIndex in 0..<60 {
            let sections = offPhraseLayout(&rng)
            for seed in UInt64(0)..<2 {
                for skill in SkillTier.allCases {
                    for dial in [IntensityDial.superEasy, .medium, .superHard] {
                        for role in roles {
                            for bpm in [96.0, 128.0] {
                                let req = request(sections, key: "fuzz-\(layoutIndex)", bpm: bpm, skill: skill,
                                                  dial: dial, confidence: seed == 0 ? .learned : .prior,
                                                  seed: seed, role: role)
                                let routine = gen.generate(req)
                                runs += 1
                                var problems = Grammar.validate(routine, request: req)
                                // Events stay in order, never overlap, and stay inside the song.
                                var cursor = routine.startCount
                                for event in routine.events {
                                    if event.startCount < cursor { problems.append("overlap at \(event.startCount)") }
                                    cursor = event.endCount
                                }
                                if cursor > routine.endCount { problems.append("events run past the end") }
                                if let first = problems.first, failures.count < 12 {
                                    failures.append("layout \(layoutIndex) \(sections.map { "\($0.type.rawValue):\($0.counts)" }) "
                                        + "seed \(seed) skill \(skill.rawValue) dial \(dial.value) "
                                        + "role \(role?.rawValue ?? "none") bpm \(Int(bpm)): \(first)")
                                }
                            }
                        }
                    }
                }
            }
        }
        XCTAssertEqual(failures, [], "\(runs) runs")
        XCTAssertEqual(runs, 60 * 2 * 3 * 3 * 9 * 2)
    }
}
