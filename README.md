# TempoSync v2 — Phase 0

*Beat-synced spin coaching for iOS. Tempo data by [GetSongBPM](https://getsongbpm.com).*

Rhythm Coach, per `tempo-sync-spec-v2.md` (RunSync, the spec's other product, is shelved; see
below). This repo contains three **pure-Swift packages** and the iOS app built on them, with its
Watch, widget, and Apple TV (demo scaffold) targets.

## What's here

```
TempoSyncV2/
  Packages/
    RoutineKit/        # §B4 routine generator — move library + grammar (zero platform imports)
    BeatKit/           # §B3 audio understanding — DSP spike + scoring harness (Accelerate only)
    RhythmCoachCore/   # app logic — coordinators, StructurePrior, resolver, SwiftData (pure Swift)
  App/                 # TempoSync iOS app (SwiftUI + iOS adapters), XcodeGen project
  Shelved/RunSync/     # RunSync (Product A) — shelved 2026-07-21, returns as a separate app
```

The three packages are ordinary SwiftPM packages; the app is an XcodeGen-generated Xcode project that
depends on all three. **RunSync is shelved** (Kevin's call after round-1 device testing — spin focus);
everything RunSync lives in `Shelved/RunSync/` with its own README for later revival.

## Toolchain note (important)

- `swift build` / `swift run` need only the Swift command-line toolchain.
- `swift test` on a Mac needs **full Xcode** — neither XCTest nor Swift Testing ships with the
  Command Line Tools.
- RoutineKit has no platform imports, so it also builds and tests on Linux. BeatKit imports
  Accelerate and RhythmCoachCore imports SwiftData, so those two build only on a Mac.
- CI (`.github/workflows/ci.yml`) runs on every pull request: RoutineKit's check harness and tests
  on Linux, the tests of all three packages plus `BeatKitCheck` on macOS, and an unsigned simulator
  build of the app.

So the core IP can be checked without Xcode, the two engine packages each ship two ways to check it:

| Command | Needs Xcode? | What it does |
|---|---|---|
| `swift run RoutineKitCheck` | no | Runs every §B4 grammar rule, the golden snapshots, and a 48,600-run fuzz sweep, prints ✅/❌ |
| `swift run BeatKitCheck`    | no (Mac only) | Generates the 100/128/174 BPM fixtures, round-trips WAV, scores vs the §B3 bar |
| `swift test` (in any of the three packages) | **yes, on a Mac** | The full XCTest suite |

The `*Check` executables assert the core of what the XCTest suites assert — the Checks exist so the
grammar and DSP are provable without Xcode. The XCTest suites cover more cases and are what CI runs.

### Installing Xcode
```bash
open "macappstore://apps.apple.com/app/xcode/id497799835"   # ~17 GB, needs your Apple ID
# then:
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
```

## RoutineKit — the routine generator (§B4)

Pure Swift, deterministic in `(trackKey, seed)` — "same song, same class." Inputs: phrase grid +
section labels + BPM + confidence + skill + intensity dial. Output: a timed `MoveEvent` stream.

Every §B4 grammar rule is enforced by the generator and independently re-checked by `Grammar`:

- **Boundary alignment** — moves start on the 4-count grid; block length ∈ move's `allowedCounts`.
- **No 2-counts / dwell minimum** — every block ≥ 8 counts.
- **Section affinity** — moves only appear in sections they belong to (verse/chorus/drop/…).
- **Resistance-floor precedence** — every out-of-saddle / upper-body / climb move is preceded by an
  "add resistance" cue.
- **Density cap** — a continuous run of upper-body work lasts at most 32 counts, and at least 16
  counts of leg work separate one run from the next.
- **Mandatory step-down** — never 3 consecutive peak phrases; the phrase after 2 peaks drops below
  peak (Standing Run where the section allows it, Seated Flat otherwise).
- **Lead-leg alternation** — a switch cue ~every 2 phrases.
- **Determinism** — same `(track, seed)` → identical routine; different seed or track key → different.
- **Skill gating & intensity dial** — no move above the rider's skill; the dial biases effort tier.

Verified: all rules pass, and the fuzz sweep in `RoutineKitCheck` produces **zero grammar
violations** over 48,600 generations:

- 16,200 on the sample song: 30 seeds × 3 skills × all 5 dial steps × 2 confidences × every class
  role and none × 96 and 128 BPM (either side of the 120 BPM Standing Climb gate).
- 12,960 on songs of 1 to 12 phrases.
- 19,440 on 60 random section lists that are on the 4-count grid but are not whole phrases.

The XCTest suite runs the same three sweeps, the first over 12 seeds instead of 30.

## BeatKit — the audio-understanding spike (§B3, open question 1)

Offline pipeline: `AudioBuffer` → spectral-flux **onset envelope** (vDSP FFT) → **autocorrelation
tempo** (with parabolic sub-lag refinement, a second refinement on multiples of the beat lag, and
half/double folding) → **beat-phase lock** →
**section detection** (energy-step + phrase snap). Reads/writes 16-bit PCM WAV for fixtures.

Scored against the spec's success bar on synthetic click tracks:

| Metric | Spec bar | Result |
|---|---|---|
| Tempo accuracy (within half/double) | ≥ 90% | **100%** (canonical 3 + 15-tempo sweep) |
| Beat-phase error | ≤ 50 ms | **100% pass** (under 7 ms on canonical 3) |
| Tempo held over a whole song | — | within 0.05 BPM on 240 s fixtures, beat phase under 10 ms to the end |
| Section boundary (energy jump) | — | located within 0.5 s |
| Half/double via `knownBPM` (GetSongBPM prior) | — | snaps to correct octave |

**Open-question 1 is answered: hand-rolled Accelerate DSP clears the bar — no need to compile aubio.**

### Real-song fixture set (open question 3)

The 10-track spin-playlist set is captured in `RealTrackFixtures.spinSetOne`, with reference BPM +
key + Camelot code confirmed from GetSongBPM/Tunebat (also seeds the shared `TrackTempo` cache and
RunSync's harmonic ranking). `referenceBPM` is optional by design: a `nil` entry models a track the
resolver can't find, falling back to BeatKit's on-device estimate.

To score BeatKit on real audio, drop a local copy of each track as `Fixtures/real/<slug>.wav`:
```bash
afconvert -f WAVE -d LEI16@44100 -c 1 input.m4a "Fixtures/real/<slug>.wav"   # macOS, owned files
swift run BeatKitCheck   # scores blind — reference BPM is NOT fed in, so it's a real validation
```
`swift run BeatKitCheck` prints the manifest and the exact slugs to use. (In the iOS app the same
buffers come from `AVAudioFile`/`AVAudioEngine`, so no conversion is needed there.)

## RhythmCoachCore — app logic (kickoff steps 3–6, platform-agnostic)

Third pure-Swift package: `BeatClock` + `RoutinePlayer` + `LiveCoach` (turn a count into a renderable
`LiveFrame` incl. BPM + suggested RPM), `StructurePrior` (Mode H heuristic sections), `SectionCapture`
(the learning loop: BeatKit analysis → typed phrase-aligned sections), `TrackTempoResolver` (fuzzy
title/artist → reference BPM, seeded from the fixture set — Mode H's real-tempo fix and Mode S's
half/double killer), and SwiftData `TrackTempoRecord` / `SectionMapRecord` with a higher-quality-replace
store. Platform I/O is behind protocols (`MicAudioSource` with hardware capture timestamps,
`NowPlayingSource`) so all of it is macOS-unit-tested — **49 tests**, including two integration tests
proving `StructurePrior → generator` and `capture → generator` both yield grammar-valid routines, plus
the `ModeSClockEstimator` (phase convergence + "tap the 1" reset).

**Mode S live hardening:** `ModeSClockEstimator` maps BeatKit's buffer-local beat grid onto wall-clock
time, smooths tempo (EMA), and *nudges* phase toward each detection (never snaps) so the pulse stays
smooth; session states `calibrating → locked → coasting → noisy`; a signal-quality gate coasts on the
last good lock instead of firing a wrong cue; "Tap the 1" hard-resets phase; the screen stays awake.

## TempoSync — the iOS app

`App/` is an XcodeGen project (`project.yml` is the source of truth; the `.xcodeproj` is generated and
git-ignored). SwiftUI live screen rendered via `TimelineView(.animation)` at native refresh rate:
beat-pulse ring, **animated Just-Dance-style move pictograms** (`MovePictogram` — rider pedals at the
song's tempo, jumps/tap-backs/corners have tempo-locked motion + direction arrows), BPM · RPM readout,
next-move countdown, phrase dots, resistance state, "Tap the 1" (Mode S). Adapters: `MicAudioSourceAV`
(Mode S — buffers stamped with hardware capture time via `AVAudioTime.hostTime`, the beat-accuracy
fix) and `NowPlayingSourceMP` (Mode H — 3 Hz position polling + extrapolation). Builds and runs on the
iOS 17+ simulator.

```bash
cd App
./generate.sh          # regenerates the project; keeps your signing team (Signing.xcconfig)
                       # first run also creates Sources/Secrets.swift (gitignored), empty key
# NOTE: -destination only — never add `-sdk iphonesimulator`, which forces the embedded
# watchOS target onto the iOS SDK and fails with "WatchKit unresolved".
xcodebuild -project TempoSync.xcodeproj -scheme TempoSync \
  -destination 'platform=iOS Simulator,name=iPhone 17' build
# Launch straight into the live demo (no mic needed):
#   SIMCTL_CHILD_TEMPOSYNC_DEMO=1 xcrun simctl launch <booted-device> com.pizzmusic.TempoSync
```

**Verified in the simulator:** the Demo Ride renders the live coaching screen from real generated
routine data; both simulator and device-arch (arm64) builds succeed. For running on a real iPhone
(signing + a mode-by-mode test checklist) see [`App/DEVICE_TESTING.md`](App/DEVICE_TESTING.md).

**Round-3 state (2026-07-21):** Mode H ("Ride to my music") is the primary experience. The generator
uses **class-style pacing** — a seeded per-song plan (~5 distinct moves in 15–90 s blocks, one
signature move recurring at every chorus/drop, sprints capped at 30 s) instead of per-phrase churn.
Track changes are detected and rebuild the ride. BPM resolves through the **waterfall**: SwiftData
cache → seeded fixtures → **Deezer** (no key; popularity-ranked search, `bpm` on track detail,
0 = not-analyzed = miss) → **GetSongBPM** (key in `App/Sources/Secrets.swift`, gitignored; Settings
overrides; attribution shown as their terms require). Both remote parsers are artist-STRICT: live
probing showed GetSongBPM ranks obscure covers first (Avicii "Levels" is unfindable via their search),
so an honest miss always beats a confidently wrong tempo. First hit is cached on-device forever. **Mode S (mic) UI is shelved** per device-testing feedback — the
code stays dormant in `LiveCoachViewModel` for the future calibration ride.

**Since round 3:** a downloaded track is now measured on the phone from its own audio before any
network lookup (`AssetTempoAnalyzer`), which also gives it a learned section map. The calibration
ride has shipped (home screen, "Calibrate a playlist") and is the one place the app uses the
microphone; live mic coaching (Mode S) is still dormant. `generate.sh` writes
`App/Sources/Secrets.swift` with an empty key, so a fresh clone looks tempos up with Deezer only
until a GetSongBPM key is put there or pasted in Settings.

## Next milestone

The milestone this section used to describe, the **calibration ride** (full-song SectionMap capture
from one speaker playthrough), has shipped, and downloaded tracks are learned from their own audio
without one. Section timing is still a template guess for a track the app has not learned: a
streamed-only track before its calibration ride, or a track whose analysis found no steady beat.
What comes next is tracked in [`ROADMAP.md`](ROADMAP.md).

## Not yet built (Phase 1+)

MusicKit + Spotify adapters, skill tiers above 3 (spec Phase 1); shareable routines,
genre-tuned priors, community section maps (Phase 2). RunSync returns as a separate app (see
`Shelved/RunSync/README.md`).
