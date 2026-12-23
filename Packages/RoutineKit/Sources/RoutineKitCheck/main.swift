import Foundation
import RoutineKit

// Runnable assertion harness — mirrors RoutineKitTests so the §B4 grammar can be verified with only
// the Command Line Tools installed (`swift run RoutineKitCheck`). Exits non-zero on any failure.

final class Reporter {
    var failures = 0
    func check(_ name: String, _ problems: [String]) {
        if problems.isEmpty {
            print("  ✅ \(name)")
        } else {
            failures += problems.count
            print("  ❌ \(name)")
            for p in problems.prefix(6) { print("       - \(p)") }
            if problems.count > 6 { print("       … and \(problems.count - 6) more") }
        }
    }
    func expect(_ name: String, _ condition: Bool, _ detail: String = "") {
        if condition { print("  ✅ \(name)") }
        else { failures += 1; print("  ❌ \(name)  \(detail)") }
    }
}

let r = Reporter()
let gen = RoutineGenerator()

print("RoutineKit — grammar verification (spec §B4)\n")

// Representative song, most demanding settings (skill 3, hard intensity, learned map).
let request = SampleSongs.edmAnthem()
let routine = gen.generate(request)
print("Generated \(routine.events.count) move events over \(routine.endCount) counts "
      + "(\(routine.endCount / 32) phrases) at \(Int(request.bpm)) BPM\n")

print("§B4 grammar rules:")
r.check("Rule 1 — boundary alignment (starts on 4-count grid, length in allowedCounts)",
        Grammar.checkBoundaries(routine.events))
r.check("Rule 1 — never a 2-count move",
        Grammar.checkNoTwoCounts(routine.events))
r.check("Rule 2 — section affinity",
        Grammar.checkSectionAffinity(routine.events, sections: request.sections))
r.check("Rule 3 — resistance-floor precedence",
        Grammar.checkResistanceFloor(routine.events))
r.check("Rule 4 — dwell minimum (≥ 8 counts)",
        Grammar.checkDwellMinimum(routine.events))
r.check("Rule 5 — upper-body density cap (runs ≤ 32 counts, ≥ 16 counts of legs between)",
        Grammar.checkDensityCap(routine.events))
r.check("Rule 6 — step-down after 2 peak phrases (never 3 consecutive)",
        Grammar.checkRecovery(routine))
r.check("Rule 7 — lead-leg alternation (~every 2 phrases)",
        Grammar.checkLeadLeg(routine.events))
r.check("Rule 9 — skill gating (no move above rider skill)",
        Grammar.checkSkillGating(routine.events, skill: request.skillLevel))

print("\n§B4 rule 8 — determinism & reshuffle:")
let a = gen.generate(request)
let b = gen.generate(request)
r.expect("same (track, seed) → identical routine", a == b)

let reshuffled = gen.generate(SampleSongs.edmAnthem(seed: 43))
r.expect("different seed → different routine", reshuffled != a)

// Same seed, different track key ⇒ the key must fold into the RNG and change the routine.
let diffTrack = RoutineRequest(trackKey: "sample:other-track", bpm: request.bpm,
                               sections: request.sections, confidence: request.confidence,
                               skillLevel: request.skillLevel, intensity: request.intensity,
                               seed: request.seed)
r.expect("same seed, different track key → different routine", gen.generate(diffTrack) != a)

// Golden snapshots: the two calls above run in one process, so they cannot see a change that
// reshuffles every song the same way (a new RNG formula, toolchain or platform). These compare
// against values recorded on 2026-12-23; `GoldenRoutineTests` holds the same values and more.
// Only re-record when changing every rider's saved classes is the intent.
print("\nGolden snapshots — same song, same class across versions and platforms:")
r.expect("sample anthem (seed 42) matches its recorded fingerprint",
         routine.fingerprint == 0x63d9_f8a6_2c3b_4a14,
         "(got 0x\(String(routine.fingerprint, radix: 16)))")

/// A 9-phrase song in the shape `StructurePrior` gives a short track.
let shortSong: [Section] = {
    let shape: [(SectionType, Int)] = [(.intro, 1), (.verse, 2), (.chorus, 1), (.verse, 2), (.chorus, 2), (.outro, 1)]
    var sections: [Section] = []
    var count = 0
    for (type, phrases) in shape {
        sections.append(Section(type: type, startCount: count, counts: phrases * 32))
        count += phrases * 32
    }
    return sections
}()
let allRoles: [SongRole?] = [nil] + SongRole.allCases
let allDials: [IntensityDial] = [.superEasy, .easy, .medium, .hard, .superHard]

var sweepDigest: UInt64 = 0xcbf2_9ce4_8422_2325
var sweepRuns = 0
for (layoutName, sections) in [("anthem", request.sections), ("short", shortSong)] {
    for seed in UInt64(0)..<10 {
        for role in allRoles {
            for dial in allDials {
                for skill in SkillTier.allCases {
                    for bpm in [96.0, 128.0] {
                        let req = RoutineRequest(
                            trackKey: "sweep:\(layoutName):\(role?.rawValue ?? "none"):\(Int(bpm))",
                            bpm: bpm, sections: sections,
                            confidence: seed % 2 == 0 ? .learned : .prior,
                            skillLevel: skill, intensity: dial, seed: seed, classRole: role)
                        sweepDigest = (sweepDigest ^ gen.generate(req).fingerprint) &* 0x0000_0100_0000_01B3
                        sweepRuns += 1
                    }
                }
            }
        }
    }
}
r.expect("digest over \(sweepRuns) routines (every role, dial, skill, 96 and 128 BPM) matches",
         sweepDigest == 0x221b_9b4f_5fae_e49a,
         "(got 0x\(String(sweepDigest, radix: 16)))")

print("\n§B4 rule 9 — intensity dial biases effort:")
func avgIntensity(_ routine: Routine) -> Double {
    let total = routine.events.reduce(0) { $0 + $1.counts }
    guard total > 0 else { return 0 }
    let weighted = routine.events.reduce(0.0) { $0 + Double($1.move.intensityTier.rawValue * $1.counts) }
    return weighted / Double(total)
}
let easy = gen.generate(SampleSongs.edmAnthem(seed: 7, intensity: .easy))
let hard = gen.generate(SampleSongs.edmAnthem(seed: 7, intensity: .hard))
let easyAvg = avgIntensity(easy), hardAvg = avgIntensity(hard)
r.expect("hard dial average effort > easy dial average effort",
         hardAvg > easyAvg, String(format: "(easy %.2f vs hard %.2f)", easyAvg, hardAvg))
print(String(format: "     easy avg tier = %.2f, hard avg tier = %.2f", easyAvg, hardAvg))

print("\n§B3 — prior maps soften cues (no hard countdowns):")
let prior = gen.generate(SampleSongs.edmAnthem(seed: 7, confidence: .prior))
let priorHasCountdown = prior.events.flatMap { $0.cues }.contains { $0.type == .countdown }
let learnedHasCountdown = routine.events.flatMap { $0.cues }.contains { $0.type == .countdown }
r.expect("learned map emits countdowns", learnedHasCountdown)
r.expect("prior map emits NO countdowns", !priorHasCountdown)

print("\n§B4 rule 9 — skill gating limits vocabulary:")
let novice = gen.generate(SampleSongs.edmAnthem(seed: 7, skill: .one))
let noviceMax = novice.events.map { $0.move.skillTier.rawValue }.max() ?? 0
r.expect("skill-1 rider never gets a skill-2+ move", noviceMax == 1, "(max seen \(noviceMax))")

print("\nFull validation pass:")
r.check("all §B4 rules together", Grammar.validate(routine, request: request))

print("\nFuzz sweep — grammar must hold across every setting the app can send:")

/// Everything `Grammar.validate` checks, plus three things it does not: the events cover a
/// whole-phrase song end to end with no gap or overlap, resistance cues strictly alternate, and
/// no countdown points at a moment before the song starts.
func fuzzProblems(_ routine: Routine, _ request: RoutineRequest) -> [String] {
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

let fuzzRoles: [SongRole?] = [nil] + SongRole.allCases
let fuzzDials: [IntensityDial] = [.superEasy, .easy, .medium, .hard, .superHard]

// The sample anthem: all three skills, all five dial steps (the in-ride nudge reaches 0.0 and
// 1.0), both confidences, every class role and none, and a tempo either side of the 120 BPM
// Standing Climb gate.
var fuzzViolations: [String] = []
var fuzzRuns = 0
var standingClimbBelowGate = 0
var bookendTooHard: [String] = []
for seed in UInt64(0)..<30 {
    for skill in SkillTier.allCases {
        for dial in fuzzDials {
            for conf in MapConfidence.allCases {
                for role in fuzzRoles {
                    for bpm in [96.0, 128.0] {
                        let req = RoutineRequest(
                            trackKey: "fuzz:\(role?.rawValue ?? "none")", bpm: bpm, sections: request.sections,
                            confidence: conf, skillLevel: skill, intensity: dial, seed: seed, classRole: role)
                        let rt = gen.generate(req)
                        let label = "seed \(seed) skill \(skill.rawValue) dial \(dial.value) \(conf.rawValue) "
                            + "role \(role?.rawValue ?? "none") bpm \(Int(bpm))"
                        var problems = fuzzProblems(rt, req)
                        let climbs = rt.events.filter { $0.move.name == "Standing Climb" }.count
                        if bpm < 120 { standingClimbBelowGate += climbs }
                        else if climbs > 0 { problems.append("Standing Climb at \(Int(bpm)) BPM") }
                        if let first = problems.first { fuzzViolations.append("\(label): \(first)") }
                        if role == .warmup || role == .cooldown,
                           rt.events.contains(where: { $0.move.intensityTier > .moderate }) {
                            bookendTooHard.append(label)
                        }
                        fuzzRuns += 1
                    }
                }
            }
        }
    }
}
print("     ran \(fuzzRuns) generations on the sample anthem")
r.check("grammar holds across the full sweep (roles, dial 0.0 to 1.0, 96 and 128 BPM)", fuzzViolations)
r.expect("Standing Climb is generated under 120 BPM (\(standingClimbBelowGate) blocks) and never above",
         standingClimbBelowGate > 0)
r.check("warm-up and cooldown songs never go above the moderate tier", bookendTooHard)

// Songs of 1 to 12 phrases: the settle window, the build phrase and the forced step-down all have
// edge cases when a song is only a few phrases long.
var shortViolations: [String] = []
var shortRuns = 0
for phrases in 1...12 {
    let shape: [SectionType] = [.intro, .verse, .verse, .chorus, .verse, .verse, .chorus, .chorus,
                                .bridge, .chorus, .chorus, .outro]
    var sections: [Section] = []
    for type in shape.prefix(phrases) {
        if let last = sections.last, last.type == type {
            sections[sections.count - 1] = Section(type: type, startCount: last.startCount, counts: last.counts + 32)
        } else {
            sections.append(Section(type: type, startCount: sections.last?.endCount ?? 0, counts: 32))
        }
    }
    for seed in UInt64(0)..<4 {
        for skill in SkillTier.allCases {
            for dial in fuzzDials {
                for role in fuzzRoles {
                    for bpm in [96.0, 128.0] {
                        let req = RoutineRequest(
                            trackKey: "short:\(phrases)", bpm: bpm, sections: sections,
                            confidence: seed % 2 == 0 ? .learned : .prior, skillLevel: skill,
                            intensity: dial, seed: seed, classRole: role)
                        if let first = fuzzProblems(gen.generate(req), req).first {
                            shortViolations.append("\(phrases) phrases seed \(seed) skill \(skill.rawValue) "
                                + "dial \(dial.value) role \(role?.rawValue ?? "none") bpm \(Int(bpm)): \(first)")
                        }
                        shortRuns += 1
                    }
                }
            }
        }
    }
}
print("     ran \(shortRuns) generations on songs of 1 to 12 phrases")
r.check("grammar holds on short songs", shortViolations)

// Sections on the 4-count grid that are not whole phrases. Nothing in the app produces these
// today, but `Section` accepts them: the tail after the last whole phrase must be tiled in legal
// block lengths, and a move must not start a block in a section it has no affinity for.
print("\nSections that are not whole phrases:")
var tailProblems: [String] = []
for tail in stride(from: 4, through: 28, by: 4) {
    let req = RoutineRequest(trackKey: "tail-\(tail)", bpm: 128,
                             sections: [Section(type: .verse, startCount: 0, counts: 128 + tail)],
                             confidence: .learned, skillLevel: .three, intensity: .hard, seed: 1)
    tailProblems += Grammar.validate(gen.generate(req), request: req).map { "tail \(tail): \($0)" }
}
r.check("a tail of 4 to 28 counts is tiled in legal block lengths", tailProblems)

let offPhraseRoles: [SongRole?] = [nil] + SongRole.allCases
var offPhraseRNG = SplitMix64(seed: 20_261_223)
var offPhraseViolations: [String] = []
var offPhraseRuns = 0
for layoutIndex in 0..<60 {
    let lengths = [8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 100, 128]
    var sections: [Section] = []
    var count = 0
    for _ in 0..<(1 + Int(offPhraseRNG.next() % 10)) {
        let length = lengths[Int(offPhraseRNG.next() % UInt64(lengths.count))]
        let type = SectionType.allCases[Int(offPhraseRNG.next() % UInt64(SectionType.allCases.count))]
        sections.append(Section(type: type, startCount: count, counts: length))
        count += length
    }
    for seed in UInt64(0)..<2 {
        for skill in SkillTier.allCases {
            for dial in [IntensityDial.superEasy, .medium, .superHard] {
                for role in offPhraseRoles {
                    for bpm in [96.0, 128.0] {
                        let req = RoutineRequest(
                            trackKey: "fuzz-\(layoutIndex)", bpm: bpm, sections: sections,
                            confidence: seed == 0 ? .learned : .prior, skillLevel: skill,
                            intensity: dial, seed: seed, classRole: role)
                        if let problem = Grammar.validate(gen.generate(req), request: req).first {
                            offPhraseViolations.append(
                                "layout \(layoutIndex) seed \(seed) skill \(skill.rawValue) dial \(dial.value) "
                                + "role \(role?.rawValue ?? "none") bpm \(Int(bpm)): \(problem)")
                        }
                        offPhraseRuns += 1
                    }
                }
            }
        }
    }
}
print("     ran \(offPhraseRuns) generations over 60 random layouts")
r.check("grammar holds when section boundaries fall inside phrases", offPhraseViolations)

// Resistance eases off (round-9 regression): the down-cue must actually fire — it used to key on
// the .recovery tier, which no library move carries anymore, leaving resistance stuck high forever.
print("\nResistance cues:")
var resistanceProblems: [String] = []
var downCues = 0
for seed in UInt64(1)...30 {
    let rt = gen.generate(SampleSongs.edmAnthem(seed: seed))
    var up = false
    for e in rt.events {
        for cue in e.cues {
            if cue.type == .resistanceUp {
                if up { resistanceProblems.append("seed \(seed): double up-cue at \(cue.atCount)") }
                up = true
            }
            if cue.type == .resistanceDown {
                if !up { resistanceProblems.append("seed \(seed): down-cue while down at \(cue.atCount)") }
                up = false
                downCues += 1
            }
        }
    }
}
if downCues == 0 { resistanceProblems.append("no resistanceDown cue across 30 seeds — ease-off path is dead") }
r.check("resistance eases off after demanding work (\(downCues) down-cues/30 seeds)", resistanceProblems)

// Storyboard: the ride as the rider experiences it (consecutive same-move events merged).
print("\nRide storyboard (seed 42, hard, learned — 128 BPM, counts → ≈seconds):")
var blocks: [(name: String, start: Int, counts: Int)] = []
for e in routine.events {
    if var last = blocks.last, last.name == e.move.name {
        last.counts += e.counts
        blocks[blocks.count - 1] = last
    } else {
        blocks.append((e.move.name, e.startCount, e.counts))
    }
}
let spb = 60.0 / request.bpm
for b in blocks {
    let sec = request.sections.last(where: { $0.startCount <= b.start })?.type.rawValue ?? "?"
    print(String(format: "  %4d–%-4d %5.0fs  %-11@ %@",
                 b.start, b.start + b.counts, Double(b.counts) * spb,
                 sec as NSString, b.name as NSString))
}
print("  → \(blocks.count) move blocks, \(Set(blocks.map { $0.name }).count) distinct moves")

print("")
if r.failures == 0 {
    print("ALL CHECKS PASSED ✅")
} else {
    print("FAILURES: \(r.failures) ❌")
    exit(1)
}
