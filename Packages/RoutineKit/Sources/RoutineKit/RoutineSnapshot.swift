import Foundation

/// A stable text form of a routine, for golden tests.
///
/// "Same song, same class" is a promise across app versions, toolchains and platforms, not just
/// within one process. Comparing two `generate` calls in the same run cannot see a change that
/// reshuffles every song the same way both times, so the golden tests compare against snapshots
/// recorded once and committed.
extension Routine {

    /// One line per event, in order: `start|move|counts|cue@count,cue@count`.
    ///
    /// Cue wording is left out on purpose: a copy edit to a cue's text is not a different class.
    /// What the rider does, when, for how long, and which cues fire when are all pinned.
    public var snapshotLines: [String] {
        events.map { event in
            let cues = event.cues.map { "\($0.type.rawValue)@\($0.atCount)" }.joined(separator: ",")
            return "\(event.startCount)|\(event.move.name)|\(event.counts)|\(cues)"
        }
    }

    /// The routine as a rider experiences it: consecutive same-move events merged into blocks,
    /// written `move×counts`. Readable enough to review in a diff.
    public var storyboard: [String] {
        var blocks: [(name: String, counts: Int)] = []
        for event in events {
            if let last = blocks.last, last.name == event.move.name {
                blocks[blocks.count - 1].counts += event.counts
            } else {
                blocks.append((event.move.name, event.counts))
            }
        }
        return blocks.map { "\($0.name)×\($0.counts)" }
    }

    /// 64-bit FNV-1a of the header and `snapshotLines`. The same on every platform and in every
    /// process (it uses `stableHash`, never `hashValue`).
    public var fingerprint: UInt64 {
        stableHash(([trackKey, String(seed), String(startCount), String(endCount)] + snapshotLines)
            .joined(separator: "\n"))
    }
}
