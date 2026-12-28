import XCTest
@testable import RoutineKit

/// XCTest mirror of the RoutineKitCheck harness. Runs with `swift test` once full Xcode is
/// installed. Every rule in spec §B4 has a dedicated test, plus a fuzz sweep.
final class RoutineKitTests: XCTestCase {

    let gen = RoutineGenerator()

    private func standardRoutine() -> (Routine, RoutineRequest) {
        let request = SampleSongs.edmAnthem()
        return (gen.generate(request), request)
    }

    // MARK: §B4 grammar rules

    func testBoundaryAlignment() {
        let (routine, _) = standardRoutine()
        XCTAssertEqual(Grammar.checkBoundaries(routine.events), [])
    }

    func testNoTwoCounts() {
        let (routine, _) = standardRoutine()
        XCTAssertEqual(Grammar.checkNoTwoCounts(routine.events), [])
        XCTAssertFalse(routine.events.contains { $0.counts < 8 })
    }

    func testSectionAffinity() {
        let (routine, request) = standardRoutine()
        XCTAssertEqual(Grammar.checkSectionAffinity(routine.events, sections: request.sections), [])
    }

    func testResistanceFloorPrecedence() {
        let (routine, _) = standardRoutine()
        XCTAssertEqual(Grammar.checkResistanceFloor(routine.events), [])
    }

    func testDwellMinimum() {
        let (routine, _) = standardRoutine()
        XCTAssertEqual(Grammar.checkDwellMinimum(routine.events), [])
    }

    func testDensityCap() {
        let (routine, _) = standardRoutine()
        XCTAssertEqual(Grammar.checkDensityCap(routine.events), [])
    }

    func testRecoveryInsertion() {
        let (routine, _) = standardRoutine()
        XCTAssertEqual(Grammar.checkRecovery(routine), [])
        // Assert no 3 consecutive peak phrases directly, too.
        let phrases = Grammar.phraseGrid(routine)
        for i in 0..<phrases.count where i + 2 < phrases.count {
            XCTAssertFalse(phrases[i].isPeak && phrases[i + 1].isPeak && phrases[i + 2].isPeak,
                           "3 consecutive peak phrases at \(phrases[i].start)")
        }
    }

    func testLeadLegAlternation() {
        let (routine, _) = standardRoutine()
        XCTAssertEqual(Grammar.checkLeadLeg(routine.events), [])
        let switches = routine.events.flatMap { $0.cues }.filter { $0.type == .leadLegSwitch }
        XCTAssertGreaterThan(switches.count, 1, "expected multiple lead-leg switch cues")
    }

    func testSkillGating() {
        let (routine, request) = standardRoutine()
        XCTAssertEqual(Grammar.checkSkillGating(routine.events, skill: request.skillLevel), [])

        let novice = gen.generate(SampleSongs.edmAnthem(seed: 7, skill: .one))
        XCTAssertEqual(novice.events.map { $0.move.skillTier.rawValue }.max(), 1,
                       "a skill-1 rider should never be offered a skill-2+ move")
    }

    // MARK: §B4 rule 8 — determinism

    func testDeterminismSameSeedSameRoutine() {
        let request = SampleSongs.edmAnthem()
        XCTAssertEqual(gen.generate(request), gen.generate(request))
    }

    func testDifferentSeedDifferentRoutine() {
        XCTAssertNotEqual(gen.generate(SampleSongs.edmAnthem(seed: 1)),
                          gen.generate(SampleSongs.edmAnthem(seed: 2)))
    }

    func testTrackKeyFoldsIntoSeed() {
        let base = SampleSongs.edmAnthem(seed: 42)
        let other = RoutineRequest(trackKey: "sample:other", bpm: base.bpm, sections: base.sections,
                                   confidence: base.confidence, skillLevel: base.skillLevel,
                                   intensity: base.intensity, seed: base.seed)
        XCTAssertNotEqual(gen.generate(base), gen.generate(other))
    }

    // MARK: §B4 rule 9 — intensity dial & skill

    func testIntensityDialBiasesEffort() {
        func avg(_ r: Routine) -> Double {
            let total = r.events.reduce(0) { $0 + $1.counts }
            guard total > 0 else { return 0 }
            return r.events.reduce(0.0) { $0 + Double($1.move.intensityTier.rawValue * $1.counts) } / Double(total)
        }
        let easy = avg(gen.generate(SampleSongs.edmAnthem(seed: 7, intensity: .easy)))
        let hard = avg(gen.generate(SampleSongs.edmAnthem(seed: 7, intensity: .hard)))
        XCTAssertGreaterThan(hard, easy, "hard dial should raise average effort")
    }

    // MARK: §B3 — cue confidence

    func testLearnedMapEmitsCountdowns() {
        let (routine, _) = standardRoutine()   // learned by default
        XCTAssertTrue(routine.events.flatMap { $0.cues }.contains { $0.type == .countdown })
    }

    func testPriorMapSuppressesCountdowns() {
        let prior = gen.generate(SampleSongs.edmAnthem(confidence: .prior))
        XCTAssertFalse(prior.events.flatMap { $0.cues }.contains { $0.type == .countdown })
    }

    // MARK: Class-style pacing (round-2 feedback: 1–3 major moves per song, not constant churn)

    /// Merge consecutive same-move events into blocks (how a rider experiences the routine).
    private func moveBlocks(_ routine: Routine) -> [(name: String, counts: Int)] {
        var blocks: [(String, Int)] = []
        for e in routine.events {
            if let last = blocks.last, last.0 == e.move.name {
                blocks[blocks.count - 1].1 += e.counts
            } else {
                blocks.append((e.move.name, e.counts))
            }
        }
        return blocks
    }

    func testClassPacingFewDistinctMoves() {
        let (routine, _) = standardRoutine()
        let names = Set(routine.events.map { $0.move.name })
        XCTAssertLessThanOrEqual(names.count, 6,
            "a song should carry a handful of moves, got \(names.sorted())")
    }

    func testClassPacingLongDwell() {
        let (routine, _) = standardRoutine()
        let blocks = moveBlocks(routine)
        let avg = Double(blocks.reduce(0) { $0 + $1.counts }) / Double(blocks.count)
        XCTAssertGreaterThanOrEqual(avg, 24,
            "average move block should be most of a phrase, got \(avg) counts over \(blocks.count) blocks")
        // Transitions stay on the order of the section count, not the phrase count. A choreography
        // song adds some — alternating a phrase of the set with a phrase back on the beat — but the
        // ride is still deliberate blocks (well under one transition per phrase), not churn.
        XCTAssertLessThanOrEqual(blocks.count, 32, "36-phrase song had \(blocks.count) move blocks")
    }

    func testChorusSignatureIsConsistent() {
        let (routine, request) = standardRoutine()
        // The non-build, non-recovery move ridden inside chorus sections must be the same every time.
        let chorusSections = request.sections.filter { $0.type == .chorus }
        var signatures = Set<String>()
        for section in chorusSections {
            for e in routine.events where e.startCount >= section.startCount && e.endCount <= section.endCount {
                let name = e.move.name
                // Exclude the base ride and the build/step-down move — the signature is what's left.
                if name != "Seated Flat" && name != "Standing Run" { signatures.insert(name) }
            }
        }
        XCTAssertEqual(signatures.count, 1, "chorus signature should recur, got \(signatures.sorted())")
    }

    // MARK: Resistance eases off (round-9 regression)

    func testResistanceEasesOffAfterDemandingWork() {
        // The down-cue used to key on the `.recovery` tier, which no move has carried since
        // Recovery Spin merged into Seated Flat — resistance went up and never came down, and the
        // fuzz sweep can't see it (the floor rule never fires on a stuck-high state). Ease-off
        // must fire when easy seated work follows resistance-requiring blocks.
        var sawDown = false
        for seed in UInt64(1)...30 {
            let request = SampleSongs.edmAnthem(seed: seed)
            let routine = gen.generate(request)
            var up = false
            for event in routine.events {
                for cue in event.cues {
                    if cue.type == .resistanceUp {
                        XCTAssertFalse(up, "seed \(seed): up-cue while already up at \(cue.atCount)")
                        up = true
                    }
                    if cue.type == .resistanceDown {
                        XCTAssertTrue(up, "seed \(seed): down-cue while already down at \(cue.atCount)")
                        up = false
                        sawDown = true
                    }
                }
            }
            // The floor rule must still hold with the down-cue back in play.
            XCTAssertEqual(Grammar.checkResistanceFloor(routine.events), [], "seed \(seed)")
        }
        XCTAssertTrue(sawDown, "no resistanceDown cue across 30 seeds — the ease-off path is dead again")
    }

    // MARK: Choreography balance (2026-07-23 — Kevin: "mostly a stand/sprint class")

    /// Share of a song's counts spent on upper-body work.
    private func upperBodyShare(_ routine: Routine) -> Double {
        let total = routine.events.reduce(0) { $0 + $1.counts }
        guard total > 0 else { return 0 }
        let upper = routine.events.filter { $0.move.upperBody }.reduce(0) { $0 + $1.counts }
        return Double(upper) / Double(total)
    }

    func testArmsTrackIsActuallyAnArmsTrack() {
        // An arms song must FEATURE arms, not garnish with one 7-second stab.
        for seed in UInt64(1)...20 {
            let request = SampleSongs.edmAnthem(seed: seed, skill: .three)
            let armsRequest = RoutineRequest(
                trackKey: "arms-\(seed)", bpm: request.bpm, sections: request.sections,
                confidence: .learned, skillLevel: .three, intensity: .medium,
                seed: seed, classRole: .arms)
            let share = upperBodyShare(gen.generate(armsRequest))
            XCTAssertGreaterThanOrEqual(share, 0.20,
                "arms track (seed \(seed)) is only \(Int(share * 100))% upper-body work")
        }
    }

    func testChoreographyCanBeASongsMainEvent() {
        // Upper-body work used to be hard-capped at ONE 16-count accent (~7 s) per song, because
        // it could never be a section primary. Across a spread of songs, choreography must now
        // carry real weight on a meaningful number of them — a "moves" song, not a garnish.
        var choreoLed = 0
        for seed in UInt64(1)...30 {
            let base = SampleSongs.edmAnthem(seed: seed, skill: .three)
            let request = RoutineRequest(
                trackKey: "song-\(seed)", bpm: base.bpm, sections: base.sections,
                confidence: .learned, skillLevel: .three, intensity: .medium,
                seed: seed, classRole: .run)
            if upperBodyShare(gen.generate(request)) >= 0.15 { choreoLed += 1 }
        }
        XCTAssertGreaterThanOrEqual(choreoLed, 3, "choreography rarely carried a song (\(choreoLed)/30)")
    }

    func testUpperBodyRunsStayInsideTheSafetyCap() {
        // The flip side: sustained is allowed, endless is not. Legs must get the ride back.
        for seed in UInt64(1)...30 {
            for role in [SongRole.arms, .run, .recovery] {
                let base = SampleSongs.edmAnthem(seed: seed, skill: .three)
                let request = RoutineRequest(
                    trackKey: "cap-\(seed)-\(role.rawValue)", bpm: base.bpm, sections: base.sections,
                    confidence: .learned, skillLevel: .three, intensity: .medium,
                    seed: seed, classRole: role)
                XCTAssertEqual(Grammar.checkDensityCap(gen.generate(request).events), [],
                               "seed \(seed) role \(role.rawValue)")
            }
        }
    }

    func testSongRolesKeepTheirSignature() {
        // Choreography must not hijack a song whose whole job is something else.
        for seed in UInt64(1)...20 {
            let base = SampleSongs.edmAnthem(seed: seed, skill: .three)
            func routine(_ role: SongRole) -> Routine {
                gen.generate(RoutineRequest(
                    trackKey: "role-\(seed)-\(role.rawValue)", bpm: base.bpm, sections: base.sections,
                    confidence: .learned, skillLevel: .three, intensity: .medium,
                    seed: seed, classRole: role))
            }
            // Bookends stay simple: no upper-body choreography at all.
            XCTAssertEqual(upperBodyShare(routine(.warmup)), 0, "warm-up (seed \(seed)) has choreography")
            XCTAssertEqual(upperBodyShare(routine(.cooldown)), 0, "cooldown (seed \(seed)) has choreography")
            // Effort songs keep the legs as the story.
            XCTAssertLessThan(upperBodyShare(routine(.sprint)), 0.15, "sprint song (seed \(seed)) over-choreographed")
            XCTAssertLessThan(upperBodyShare(routine(.jumps)), 0.15, "jumps song (seed \(seed)) over-choreographed")
        }
    }

    // MARK: Settle window (2026-07-23 — real classes give riders time to get their feet situated)

    func testEverySongOpensWithASettleWindow() {
        var sawShort = false, sawLong = false
        for seed in UInt64(1)...30 {
            for role in [SongRole?.none, .run, .sprint, .climb, .arms, .jumps] {
                let base = SampleSongs.edmAnthem(seed: seed, skill: .three)
                let routine = gen.generate(RoutineRequest(
                    trackKey: "settle-\(seed)-\(role?.rawValue ?? "n")", bpm: base.bpm,
                    sections: base.sections, confidence: .learned, skillLevel: .three,
                    intensity: .hard, seed: seed, classRole: role))
                // The first phrase is always plain base riding — no accents, choreo, or effort moves.
                let opening = routine.events.filter { $0.startCount < routine.startCount + 32 }
                XCTAssertTrue(opening.allSatisfy { $0.move.name == "Seated Flat" },
                    "seed \(seed) role \(String(describing: role)) opened with \(opening.map { $0.move.name })")
                // And the song opens with the settle prompt.
                XCTAssertTrue(opening.first?.cues.contains { $0.text == "Find the beat" } ?? false,
                    "seed \(seed): no settle cue at song start")
            }
        }
        // Settle length is only observable when the song opens on a non-flat section — a
        // chorus-first layout guarantees the first working phrase is the signature move.
        let chorusFirst = [
            Section(type: .chorus, startCount: 0, counts: 128),
            Section(type: .verse, startCount: 128, counts: 128),
            Section(type: .chorus, startCount: 256, counts: 128),
        ]
        for seed in UInt64(1)...30 {
            let routine = gen.generate(RoutineRequest(
                trackKey: "settle-var-\(seed)", bpm: 128, sections: chorusFirst,
                confidence: .learned, skillLevel: .three, intensity: .hard, seed: seed))
            guard let firstWork = routine.events.first(where: { $0.move.name != "Seated Flat" }) else { continue }
            let settle = firstWork.startCount - routine.startCount
            XCTAssertGreaterThanOrEqual(settle, 32, "seed \(seed): settle shorter than one phrase")
            if settle == 32 { sawShort = true }
            if settle >= 64 { sawLong = true }
        }
        XCTAssertTrue(sawShort && sawLong,
            "settle should vary between ~15s and ~30s across songs (short: \(sawShort), long: \(sawLong))")
    }

    // MARK: Cadence & new moves (2026-07-23)

    func testCadenceIsAssignedCorrectly() {
        // Sprints ride the beat, heavy grinds cut it in half, everything else is base cadence.
        for move in MoveLibrary.v1 {
            switch move.name {
            case "Seated Sprint", "Standing Sprint":
                XCTAssertEqual(move.cadence, .sprint, move.name)
            case "Heavy Climb", "Standing Heavy Climb":
                XCTAssertEqual(move.cadence, .grind, move.name)
            default:
                XCTAssertEqual(move.cadence, .standard, move.name)
            }
        }
    }

    func testHeavyAndComboMovesCanAppear() {
        // The new vocabulary must actually reach the rider: heavy grinds on climb songs, the
        // combo on advanced choreography songs.
        var sawHeavy = false, sawCombo = false
        for seed in UInt64(1)...40 {
            let base = SampleSongs.edmAnthem(seed: seed, skill: .three)
            let climb = gen.generate(RoutineRequest(
                trackKey: "climb-\(seed)", bpm: base.bpm, sections: base.sections,
                confidence: .learned, skillLevel: .three, intensity: .medium,
                seed: seed, classRole: .climb))
            if climb.events.contains(where: { $0.move.cadence == .grind }) { sawHeavy = true }
            let choreo = gen.generate(RoutineRequest(
                trackKey: "choreo-\(seed)", bpm: base.bpm, sections: base.sections,
                confidence: .learned, skillLevel: .three, intensity: .medium,
                seed: seed, classRole: .run))
            if choreo.events.contains(where: { $0.move.name == "64-Count Combo" }) { sawCombo = true }
        }
        XCTAssertTrue(sawHeavy, "no half-time heavy grind ever appeared on a climb song")
        XCTAssertTrue(sawCombo, "the 64-count combo never appeared on a choreography song")
    }

    // MARK: Fuzz — grammar holds across the settings space

    /// Everything `Grammar.validate` checks, plus three things it does not: the events cover a
    /// whole-phrase song end to end with no gap or overlap, resistance cues strictly alternate,
    /// and no countdown points at a moment before the song starts.
    private func problems(in routine: Routine, for request: RoutineRequest) -> [String] {
        var problems = Grammar.validate(routine, request: request)
        var cursor = routine.startCount
        for event in routine.events {
            if event.startCount != cursor {
                problems.append("gap or overlap at \(cursor) (next block starts at \(event.startCount))")
                break
            }
            cursor = event.endCount
        }
        if cursor != routine.endCount { problems.append("blocks end at \(cursor), song ends at \(routine.endCount)") }
        var resistanceUp = false
        for cue in routine.events.flatMap({ $0.cues }) {
            switch cue.type {
            case .resistanceUp:
                if resistanceUp { problems.append("resistance up cue while already up at \(cue.atCount)") }
                resistanceUp = true
            case .resistanceDown:
                if !resistanceUp { problems.append("resistance down cue while already down at \(cue.atCount)") }
                resistanceUp = false
            case .countdown:
                if cue.atCount < routine.startCount { problems.append("countdown before the song starts at \(cue.atCount)") }
            default:
                break
            }
        }
        return problems
    }

    private static let allRoles: [SongRole?] = [nil] + SongRole.allCases
    private static let allDials: [IntensityDial] = [.superEasy, .easy, .medium, .hard, .superHard]

    /// The first `phrases` phrases of a plain pop shape, one section per run of the same type:
    /// the kind of layout `StructurePrior` gives a song of that length.
    private func shortSong(phrases: Int) -> [Section] {
        let shape: [SectionType] = [.intro, .verse, .verse, .chorus, .verse, .verse, .chorus, .chorus,
                                    .bridge, .chorus, .chorus, .outro]
        var sections: [Section] = []
        for type in shape.prefix(phrases) {
            if let last = sections.last, last.type == type {
                sections[sections.count - 1] = Section(type: type, startCount: last.startCount,
                                                       counts: last.counts + 32)
            } else {
                sections.append(Section(type: type, startCount: sections.last?.endCount ?? 0, counts: 32))
            }
        }
        return sections
    }

    func testGrammarHoldsUnderFuzz() {
        // The sample anthem across every setting the app can send: all three skills, all five
        // dial steps (the in-ride nudge reaches 0.0 and 1.0), both confidences, every class role
        // and none, and a tempo either side of the 120 BPM Standing Climb gate.
        let anthem = SampleSongs.edmAnthem().sections
        var runs = 0
        var failures: [String] = []
        var standingClimbBelowGate = 0
        for seed in UInt64(0)..<12 {
            for skill in SkillTier.allCases {
                for dial in Self.allDials {
                    for conf in MapConfidence.allCases {
                        for role in Self.allRoles {
                            for bpm in [96.0, 128.0] {
                                let req = RoutineRequest(
                                    trackKey: "fuzz:\(role?.rawValue ?? "none")", bpm: bpm, sections: anthem,
                                    confidence: conf, skillLevel: skill, intensity: dial,
                                    seed: seed, classRole: role)
                                let routine = gen.generate(req)
                                runs += 1
                                let climbs = routine.events.filter { $0.move.name == "Standing Climb" }.count
                                if bpm < 120 { standingClimbBelowGate += climbs }
                                var found = problems(in: routine, for: req)
                                if bpm >= 120, climbs > 0 { found.append("Standing Climb at \(Int(bpm)) BPM") }
                                if let first = found.first, failures.count < 12 {
                                    failures.append("seed \(seed) skill \(skill.rawValue) dial \(dial.value) "
                                        + "\(conf.rawValue) role \(role?.rawValue ?? "none") bpm \(Int(bpm)): \(first)")
                                }
                            }
                        }
                    }
                }
            }
        }
        XCTAssertEqual(failures, [], "\(runs) runs")
        XCTAssertEqual(runs, 12 * 3 * 5 * 2 * 9 * 2)
        // The sweep has to reach the move the tempo gate guards, or it proves nothing about it.
        XCTAssertGreaterThan(standingClimbBelowGate, 0, "Standing Climb never generated under 120 BPM")
    }

    func testGrammarHoldsOnShortSongs() {
        // One to twelve phrases: the settle window, the build phrase and the forced step-down all
        // have edge cases when a song is only a few phrases long.
        var runs = 0
        var failures: [String] = []
        for phrases in 1...12 {
            let sections = shortSong(phrases: phrases)
            for seed in UInt64(0)..<4 {
                for skill in SkillTier.allCases {
                    for dial in Self.allDials {
                        for role in Self.allRoles {
                            for bpm in [96.0, 128.0] {
                                let req = RoutineRequest(
                                    trackKey: "short:\(phrases)", bpm: bpm, sections: sections,
                                    confidence: seed % 2 == 0 ? .learned : .prior, skillLevel: skill,
                                    intensity: dial, seed: seed, classRole: role)
                                runs += 1
                                if let first = problems(in: gen.generate(req), for: req).first, failures.count < 12 {
                                    failures.append("\(phrases) phrases seed \(seed) skill \(skill.rawValue) "
                                        + "dial \(dial.value) role \(role?.rawValue ?? "none") bpm \(Int(bpm)): \(first)")
                                }
                            }
                        }
                    }
                }
            }
        }
        XCTAssertEqual(failures, [], "\(runs) runs")
        XCTAssertEqual(runs, 12 * 4 * 3 * 5 * 9 * 2)
    }

    func testBookendSongsStayEasyAtEveryDialStep() {
        // A warm-up or cooldown never goes above the moderate tier, whatever the dial says.
        let anthem = SampleSongs.edmAnthem().sections
        for seed in UInt64(0)..<12 {
            for role in [SongRole.warmup, .cooldown] {
                for dial in Self.allDials {
                    for bpm in [96.0, 128.0] {
                        let routine = gen.generate(RoutineRequest(
                            trackKey: "bookend", bpm: bpm, sections: anthem, confidence: .learned,
                            skillLevel: .three, intensity: dial, seed: seed, classRole: role))
                        let hardest = routine.events.map { $0.move.intensityTier }.max() ?? .recovery
                        XCTAssertLessThanOrEqual(hardest, .moderate,
                            "\(role.rawValue) seed \(seed) dial \(dial.value) bpm \(Int(bpm))")
                    }
                }
            }
        }
    }
}
