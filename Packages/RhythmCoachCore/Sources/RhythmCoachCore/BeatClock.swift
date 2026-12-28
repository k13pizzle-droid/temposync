import Foundation
import RoutineKit

/// Where we are on the beat grid at a given moment. `beatIndex` is the absolute count from the start
/// of the routine, so it maps 1:1 onto RoutineKit's `MoveEvent.startCount`.
public struct BeatPosition: Sendable, Equatable {
    public let beatIndex: Int      // 0-based count from the grid origin
    public let phase: Double       // 0...1 within the current beat (drives the pulse ring)
    public let countInPhrase: Int  // beatIndex % 32  (0...31)
    public let phraseIndex: Int    // beatIndex / 32
}

/// A predictive beat grid: given a tempo and the phase offset of beat 0, it extrapolates which beat
/// (and where within it) any wall-clock time falls on. In Mode S the mic analysis periodically
/// refreshes `bpm`/`beatOffset`; between refreshes the clock coasts, so the pulse stays smooth.
public struct BeatClock: Sendable, Equatable {
    public let bpm: Double
    /// Seconds (in the same timebase as the query) at which beat 0 lands.
    public let beatOffset: Double

    public init(bpm: Double, beatOffset: Double = 0) {
        self.bpm = bpm
        self.beatOffset = beatOffset
    }

    public var periodSeconds: Double { bpm > 0 ? 60.0 / bpm : 0 }

    /// Past this many beats there is no song left to be in (at 200 BPM it is close to ten million
    /// years), and `Int` cannot hold a count much larger. Treated like a time that is not a number.
    private static let beatLimit = 1e15

    /// The position at `time`. A time before beat 0 clamps to beat 0. A time, tempo, or offset that
    /// is not a finite number has no position, so it also reads as beat 0 with phase 0 rather than
    /// trapping: the system music player can report NaN for the playback time around a track
    /// change, and this is called at display refresh rate for the whole ride.
    public func position(at time: Double) -> BeatPosition {
        let origin = BeatPosition(beatIndex: 0, phase: 0, countInPhrase: 0, phraseIndex: 0)
        guard bpm > 0, bpm.isFinite, time.isFinite, beatOffset.isFinite else { return origin }
        let beats = (time - beatOffset) / periodSeconds
        guard beats.isFinite, beats > 0, beats < Self.beatLimit else { return origin }
        let whole = beats.rounded(.down)
        let index = Int(whole)
        let phraseLen = Routine.phraseLength   // 32
        return BeatPosition(
            beatIndex: index,
            phase: beats - whole,
            countInPhrase: index % phraseLen,
            phraseIndex: index / phraseLen
        )
    }

    /// Wall-clock time of a given beat index (used to schedule Watch haptics / cue firing).
    public func time(ofBeat index: Int) -> Double {
        beatOffset + Double(index) * periodSeconds
    }
}
