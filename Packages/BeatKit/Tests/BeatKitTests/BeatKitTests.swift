import XCTest
@testable import BeatKit

/// XCTest mirror of BeatKitCheck. Runs with `swift test` once full Xcode is installed.
final class BeatKitTests: XCTestCase {

    let analyzer = BeatAnalyzer()

    // MARK: WAV round-trip

    func testWAVRoundTrip() throws {
        let fixture = SyntheticFixtures.clickTrack(name: "rt", bpm: 120, durationSeconds: 4)
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("beatkit-rt.wav")
        try WAVFile.write(fixture.buffer, to: url)
        let reloaded = try WAVFile.read(url)
        XCTAssertEqual(reloaded.sampleRate, fixture.buffer.sampleRate)
        XCTAssertLessThanOrEqual(abs(reloaded.samples.count - fixture.buffer.samples.count), 1)
        try? FileManager.default.removeItem(at: url)
    }

    // MARK: WAV files with a bad header

    /// Hand-built WAV bytes. `fmtBodySize` is what the fmt chunk says its size is; `fmtBodyBytes`
    /// is how many of those bytes are really written (fewer means the file was cut short).
    private func wavBytes(includeFmt: Bool = true, channels: UInt16 = 1, sampleRate: UInt32 = 44100,
                          bits: UInt16 = 16, fmtBodySize: UInt32 = 16, fmtBodyBytes: Int = 16,
                          samples: [Int16]? = [0, 1000, -1000, 2000]) -> Data {
        var data = Data()
        func append<T: FixedWidthInteger>(_ value: T) {
            var v = value.littleEndian
            withUnsafeBytes(of: &v) { data.append(contentsOf: $0) }
        }
        data.append(contentsOf: "RIFF".utf8)
        append(UInt32(0))                       // overall size: the reader does not use it
        data.append(contentsOf: "WAVE".utf8)
        if includeFmt {
            var body = Data()
            func appendBody<T: FixedWidthInteger>(_ value: T) {
                var v = value.littleEndian
                withUnsafeBytes(of: &v) { body.append(contentsOf: $0) }
            }
            appendBody(UInt16(1))               // PCM
            appendBody(channels)
            appendBody(sampleRate)
            appendBody(sampleRate * UInt32(max(channels, 1)) * 2)
            appendBody(UInt16(max(channels, 1) * 2))
            appendBody(bits)
            data.append(contentsOf: "fmt ".utf8)
            append(fmtBodySize)
            data.append(body.prefix(fmtBodyBytes))
        }
        if let samples {
            data.append(contentsOf: "data".utf8)
            append(UInt32(samples.count * 2))
            for sample in samples { append(sample) }
        }
        return data
    }

    private func readWAV(_ bytes: Data) throws -> AudioBuffer {
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent("beatkit-\(UUID().uuidString).wav")
        try bytes.write(to: url)
        defer { try? FileManager.default.removeItem(at: url) }
        return try WAVFile.read(url)
    }

    private func assertMissingFmt(_ bytes: Data, _ message: String, line: UInt = #line) {
        XCTAssertThrowsError(try readWAV(bytes), message, line: line) { error in
            guard case WAVFile.WAVError.missingFmt = error else {
                return XCTFail("\(message): expected missingFmt, got \(error)", line: line)
            }
        }
    }

    private func assertUnsupported(_ bytes: Data, _ message: String, line: UInt = #line) {
        XCTAssertThrowsError(try readWAV(bytes), message, line: line) { error in
            guard case WAVFile.WAVError.unsupported = error else {
                return XCTFail("\(message): expected unsupported, got \(error)", line: line)
            }
        }
    }

    func testHandBuiltWAVReads() throws {
        // The builder itself has to make a file the reader accepts, or the tests below prove nothing.
        let mono = try readWAV(wavBytes())
        XCTAssertEqual(mono.sampleRate, 44100)
        XCTAssertEqual(mono.samples.count, 4)
        XCTAssertEqual(mono.samples[1], 1000.0 / 32768.0, accuracy: 1e-6)

        // Stereo is averaged down to mono.
        let stereo = try readWAV(wavBytes(channels: 2, samples: [1000, 3000, -2000, -4000]))
        XCTAssertEqual(stereo.samples.count, 2)
        XCTAssertEqual(stereo.samples[0], 2000.0 / 32768.0, accuracy: 1e-6)
        XCTAssertEqual(stereo.samples[1], -3000.0 / 32768.0, accuracy: 1e-6)
    }

    func testWAVCutShortInsideFmtChunkThrows() {
        // The file ends a few bytes into the fmt chunk body. Reading the fields used to run off
        // the end of the data and trap.
        for written in [0, 1, 4, 8, 15] {
            assertMissingFmt(wavBytes(fmtBodyBytes: written, samples: nil), "\(written) bytes of fmt body")
        }
    }

    func testWAVWithUndersizedFmtChunkThrows() {
        // The chunk says it is 8 bytes long, so the bits-per-sample field would be read from
        // whatever comes after it.
        assertMissingFmt(wavBytes(fmtBodySize: 8, fmtBodyBytes: 8), "fmt chunk of 8 bytes")
    }

    func testWAVWithoutFmtChunkThrows() {
        // No fmt chunk at all used to decode as mono 44.1 kHz from the defaults.
        assertMissingFmt(wavBytes(includeFmt: false), "no fmt chunk")
    }

    func testWAVWithZeroChannelsThrows() {
        // Used to divide by zero.
        assertUnsupported(wavBytes(channels: 0), "0 channels")
        assertUnsupported(wavBytes(channels: 9), "9 channels")
    }

    func testWAVWithZeroSampleRateThrows() {
        // Used to return a buffer with a sample rate of 0, which the analysis cannot use.
        assertUnsupported(wavBytes(sampleRate: 0), "sample rate 0")
    }

    func testWAVWithoutDataChunkThrows() {
        XCTAssertThrowsError(try readWAV(wavBytes(samples: nil))) { error in
            guard case WAVFile.WAVError.missingData = error else {
                return XCTFail("expected missingData, got \(error)")
            }
        }
    }

    // MARK: Canonical fixtures (§B3 success bar)

    func testCanonicalFixturesTempoAndPhase() {
        for fixture in SyntheticFixtures.canonicalThree(durationSeconds: 30) {
            let score = ScoringHarness.score(analyzer.analyze(fixture.buffer), against: fixture)
            XCTAssertTrue(score.tempoExact, "\(fixture.name): tempo \(score.estimatedBPM) vs \(score.trueBPM)")
            XCTAssertTrue(score.phaseWithinTarget, "\(fixture.name): phase \(score.beatPhaseErrorMs) ms")
        }
    }

    func testCanonicalFixturesSectionBoundary() {
        for fixture in SyntheticFixtures.canonicalThree(durationSeconds: 30) {
            let score = ScoringHarness.score(analyzer.analyze(fixture.buffer), against: fixture)
            XCTAssertNotNil(score.sectionErrorSeconds)
            XCTAssertLessThanOrEqual(score.sectionErrorSeconds ?? .infinity, 1.0, fixture.name)
        }
    }

    // MARK: Tempo sweep across the spin range

    func testTempoSweepAccuracy() {
        var scores: [FixtureScore] = []
        for bpm in stride(from: 92.0, through: 178.0, by: 6.0) {
            let f = SyntheticFixtures.clickTrack(name: "sweep-\(Int(bpm))", bpm: bpm, durationSeconds: 20)
            scores.append(ScoringHarness.score(analyzer.analyze(f.buffer), against: f))
        }
        let summary = ScoringHarness.summarize(scores)
        XCTAssertGreaterThanOrEqual(summary.tempoAccuracy, 0.90)
        XCTAssertGreaterThanOrEqual(summary.phaseAccuracy, 0.90)
    }

    // MARK: Tempo precision over a whole song

    /// Median distance, in milliseconds, from each true beat to the nearest estimated beat.
    private func medianBeatErrorMs(estimated: [Double], truth: [Double]) -> Double {
        guard !estimated.isEmpty, !truth.isEmpty else { return .infinity }
        let errors = truth.map { beat in estimated.map { abs($0 - beat) }.min()! }.sorted()
        let mid = errors.count / 2
        return 1000 * (errors.count % 2 == 0 ? (errors[mid - 1] + errors[mid]) / 2 : errors[mid])
    }

    func testTempoHoldsToTheEndOfAFourMinuteSong() {
        // The 20 and 30 second fixtures cannot see a tempo that is a few tenths of a BPM out. Four
        // minutes can: 0.3 BPM out at 100 BPM is more than a whole beat of drift by the last bar.
        // The ±2 BPM bar the other tests use is far too loose to catch that, so this one asks for
        // 0.05 BPM and checks the beats at the end of the song as well as the song as a whole.
        for bpm in [100.0, 128.0, 174.0] {
            let fixture = SyntheticFixtures.clickTrack(name: "long-\(Int(bpm))", bpm: bpm, durationSeconds: 240)
            let analysis = analyzer.analyze(fixture.buffer)
            XCTAssertEqual(analysis.tempo.bpm, bpm, accuracy: 0.05, "tempo at \(bpm) BPM over 240 s")

            let whole = medianBeatErrorMs(estimated: analysis.grid.beatTimes, truth: fixture.trueBeatTimes)
            XCTAssertLessThanOrEqual(whole, ScoringHarness.phaseTargetMs,
                                     "whole-song beat phase at \(bpm) BPM")

            let lastTenth = Array(fixture.trueBeatTimes.suffix(max(8, fixture.trueBeatTimes.count / 10)))
            let tail = medianBeatErrorMs(estimated: analysis.grid.beatTimes, truth: lastTenth)
            XCTAssertLessThanOrEqual(tail, ScoringHarness.phaseTargetMs,
                                     "beat phase over the last tenth at \(bpm) BPM")
        }
    }

    // MARK: Half/double disambiguation (§B6.2)

    func testKnownBPMSnapsOctave() {
        // The blind estimate on this fixture is already about 80, so passing knownBPM: 80 would
        // prove nothing: it passes with the octave snap deleted. A reference an octave away is
        // what shows the snap working. A service that lists this song at 160 or at 40 is counting
        // the same pulse in double or half time, and the estimate has to follow it.
        let fixture = SyntheticFixtures.clickTrack(name: "amb", bpm: 80, durationSeconds: 20, energyJumpAt: 10)

        let blind = analyzer.analyze(fixture.buffer)
        XCTAssertEqual(blind.tempo.bpm, 80, accuracy: 2, "blind estimate")

        let doubled = analyzer.analyze(fixture.buffer, knownBPM: 160)
        XCTAssertEqual(doubled.tempo.bpm, 160, accuracy: 2, "reference an octave up")

        let halved = analyzer.analyze(fixture.buffer, knownBPM: 40)
        XCTAssertEqual(halved.tempo.bpm, 40, accuracy: 2, "reference an octave down")

        // A reference in the same octave leaves the estimate where it was.
        let same = analyzer.analyze(fixture.buffer, knownBPM: 83)
        XCTAssertEqual(same.tempo.bpm, blind.tempo.bpm, accuracy: 1e-9, "reference in the same octave")
    }

    // MARK: Streaming analyzer (calibration ride path)

    func testStreamingMatchesOfflineAnalysis() {
        let fixture = SyntheticFixtures.clickTrack(name: "stream", bpm: 128, durationSeconds: 30,
                                                   energyJumpAt: 15)
        // Feed in awkward chunk sizes (like a mic tap would) to exercise frame continuity.
        let streamer = StreamingAnalyzer(sampleRate: fixture.buffer.sampleRate)
        var i = 0
        let chunks = [1234, 2048, 777, 4096]
        while i < fixture.buffer.samples.count {
            let n = min(chunks[i % chunks.count], fixture.buffer.samples.count - i)
            streamer.feed(Array(fixture.buffer.samples[i..<i+n]))
            i += n
        }
        let result = streamer.finalize()

        XCTAssertEqual(result.analysis.tempo.bpm, 128, accuracy: 2, "streamed tempo should match truth")
        XCTAssertEqual(result.durationSeconds, 30, accuracy: 0.1)
        // Energy jump located near 15 s.
        let nearest = result.analysis.sections.min(by: { abs($0.timeSeconds - 15) < abs($1.timeSeconds - 15) })
        XCTAssertNotNil(nearest)
        XCTAssertLessThan(abs((nearest?.timeSeconds ?? 0) - 15), 1.5)
    }

    // MARK: First frame (no false onset at t = 0)

    /// Audio that starts mid-music: a steady bed of two tones from the first sample, and a click
    /// track cut so that the window opens between two clicks.
    private func midMusicBuffer(bpm: Double, durationSeconds: Double) -> AudioBuffer {
        let clicks = SyntheticFixtures.clickTrack(name: "mid-music", bpm: bpm,
                                                  durationSeconds: durationSeconds, quietGain: 0.5)
        let sampleRate = clicks.buffer.sampleRate
        var samples = Array(clicks.buffer.samples.dropFirst(Int(0.13 * sampleRate)))
        for i in 0..<samples.count {
            let t = Double(i) / sampleRate
            samples[i] += Float(0.2 * sin(2 * Double.pi * 220 * t) + 0.1 * sin(2 * Double.pi * 3300 * t))
        }
        return AudioBuffer(samples: samples, sampleRate: sampleRate)
    }

    func testFirstFrameIsNotAnOnset() {
        // The first frame has nothing before it to rise from. Measured against silence, its whole
        // spectrum counted as an onset at t = 0 where no beat is.
        let envelope = OnsetDetector().onsetEnvelope(midMusicBuffer(bpm: 128, durationSeconds: 10))
        XCTAssertGreaterThan(envelope.values.count, 100)
        XCTAssertEqual(envelope.values.first, 0)
        XCTAssertGreaterThan(envelope.values.max() ?? 0, 0, "the clicks should still register")
    }

    func testOfflineAndStreamingAgreeOnTheSameAudio() {
        // Both paths now build the same envelope, so the same audio gives the same answer.
        for bpm in [100.0, 128.0] {
            let buffer = midMusicBuffer(bpm: bpm, durationSeconds: 8)
            let offline = analyzer.analyze(buffer)
            let streamer = StreamingAnalyzer(sampleRate: buffer.sampleRate)
            streamer.feed(buffer.samples)
            let streamed = streamer.finalize().analysis
            XCTAssertEqual(offline.tempo.bpm, streamed.tempo.bpm, accuracy: 1e-9, "\(bpm) BPM")
            XCTAssertEqual(offline.tempo.strength, streamed.tempo.strength, accuracy: 1e-9, "\(bpm) BPM")
            XCTAssertEqual(offline.grid.offsetSeconds, streamed.grid.offsetSeconds, accuracy: 1e-9, "\(bpm) BPM")
            XCTAssertEqual(offline.tempo.bpm, bpm, accuracy: 2, "\(bpm) BPM")
        }
    }

    // MARK: Empty / degenerate input

    func testSilenceDoesNotCrash() {
        let silence = AudioBuffer(samples: [Float](repeating: 0, count: 44100), sampleRate: 44100)
        let analysis = analyzer.analyze(silence)
        XCTAssertGreaterThanOrEqual(analysis.tempo.bpm, 0)  // no crash, defined output
    }
}
