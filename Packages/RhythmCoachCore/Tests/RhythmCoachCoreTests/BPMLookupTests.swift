import XCTest
import SwiftData
@testable import RhythmCoachCore

/// Answers a URLSession's requests from canned bodies, so the tempo services can be driven end to
/// end (status check, error envelopes, parsing) without a network. Answers are keyed by a prefix
/// of host + path.
final class StubURLProtocol: URLProtocol {
    struct Answer: Sendable {
        let status: Int
        let body: String
    }

    private final class Store: @unchecked Sendable {
        private let lock = NSLock()
        private var answers: [(prefix: String, answer: Answer)] = []

        func set(_ prefix: String, _ answer: Answer) {
            lock.lock(); defer { lock.unlock() }
            answers.removeAll { $0.prefix == prefix }
            answers.append((prefix, answer))
        }

        func reset() {
            lock.lock(); defer { lock.unlock() }
            answers.removeAll()
        }

        func answer(for location: String) -> Answer? {
            lock.lock(); defer { lock.unlock() }
            return answers.first(where: { location.hasPrefix($0.prefix) })?.answer
        }
    }

    private static let store = Store()

    static func reset() { store.reset() }

    static func answer(_ prefix: String, status: Int = 200, _ body: String) {
        store.set(prefix, Answer(status: status, body: body))
    }

    /// A session whose every request is answered here. A request with no canned answer fails.
    static func session() -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubURLProtocol.self]
        return URLSession(configuration: config)
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let url = request.url,
              let answer = Self.store.answer(for: (url.host ?? "") + url.path),
              let response = HTTPURLResponse(url: url, statusCode: answer.status, httpVersion: "HTTP/1.1",
                                             headerFields: ["Content-Type": "application/json"]) else {
            client?.urlProtocol(self, didFailWithError: URLError(.unsupportedURL))
            return
        }
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(answer.body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}

/// A tempo service that follows a script: each lookup takes the next step, and the last step
/// repeats. `duringLookup` runs while the waterfall is waiting on the answer.
actor ScriptedBPMService: BPMLookupService {
    enum Step: Sendable {
        case found(Double)
        case unknown        // the service answered: no such song
        case fails          // the service could not be asked
    }

    private var steps: [Step]
    private var calls = 0
    private var duringLookup: (@Sendable () async -> Void)?

    init(_ steps: Step...) { self.steps = steps }

    func setDuringLookup(_ hook: (@Sendable () async -> Void)?) { duringLookup = hook }
    func callCount() -> Int { calls }

    func lookupBPM(title: String, artist: String) async throws -> Double? {
        calls += 1
        let step = steps.count > 1 ? steps.removeFirst() : steps[0]
        await duringLookup?()
        switch step {
        case .found(let bpm): return bpm
        case .unknown: return nil
        case .fails: throw URLError(.notConnectedToInternet)
        }
    }
}

final class BPMLookupTests: XCTestCase {

    override func setUp() {
        super.setUp()
        StubURLProtocol.reset()
    }

    private func assertLookupThrows(_ expected: BPMLookupError, _ service: any BPMLookupService,
                                    _ message: String, line: UInt = #line) async {
        do {
            let bpm = try await service.lookupBPM(title: "Levels", artist: "Avicii")
            XCTFail("\(message): expected \(expected), got \(String(describing: bpm))", line: line)
        } catch {
            XCTAssertEqual(error as? BPMLookupError, expected, message, line: line)
        }
    }

    // MARK: Response bodies: "no such song" is nil, everything else throws

    func testGetSongBPMBodyTellsAMissFromAFailure() throws {
        let hit = #"{"search":[{"title":"Levels","tempo":"126","artist":{"name":"Avicii"}}]}"#
        XCTAssertEqual(try GetSongBPMService.bpm(inSearchResponse: Data(hit.utf8), title: "Levels", artist: "Avicii"), 126)

        // The service's own "no such song", an empty result list, and results that do not match
        // are all answers: nil, no throw.
        for miss in [#"{"search":{"error":"no result"}}"#, #"{"search":[]}"#] {
            XCTAssertNil(try GetSongBPMService.bpm(inSearchResponse: Data(miss.utf8), title: "Levels", artist: "Avicii"),
                         miss)
        }
        XCTAssertNil(try GetSongBPMService.bpm(inSearchResponse: Data(hit.utf8), title: "Levels", artist: "Nobody"))

        // A rejected key, any other error message, and a body that is not the expected JSON are
        // failures, not answers.
        let failures: [(String, BPMLookupError)] = [
            (#"{"error":"Invalid API Key, or inactive."}"#, .serviceError("Invalid API Key, or inactive.")),
            (#"{"search":{"error":"Too many requests"}}"#, .serviceError("Too many requests")),
            (#"{"search":"unexpected"}"#, .unreadableResponse),
            ("<html>Service Unavailable</html>", .unreadableResponse),
            ("", .unreadableResponse),
        ]
        for (body, expected) in failures {
            XCTAssertThrowsError(try GetSongBPMService.bpm(inSearchResponse: Data(body.utf8), title: "Levels", artist: "Avicii"),
                                 body) { error in
                XCTAssertEqual(error as? BPMLookupError, expected, body)
            }
            // The older non-throwing parser keeps returning nil for all of them.
            XCTAssertNil(GetSongBPMService.parseBPM(from: Data(body.utf8), title: "Levels", artist: "Avicii"), body)
        }
    }

    func testDeezerBodyTellsAMissFromAFailure() throws {
        let search = #"{"data":[{"id":14383880,"title":"Levels","artist":{"name":"Avicii"}}],"total":1}"#
        XCTAssertEqual(try DeezerBPMService.trackID(inSearchResponse: Data(search.utf8), title: "Levels", artist: "Avicii"),
                       14383880)
        XCTAssertNil(try DeezerBPMService.trackID(inSearchResponse: Data(#"{"data":[],"total":0}"#.utf8),
                                                 title: "Levels", artist: "Avicii"))
        XCTAssertEqual(try DeezerBPMService.bpm(inTrackDetail: Data(#"{"id":14383880,"bpm":126.0}"#.utf8)), 126)
        XCTAssertNil(try DeezerBPMService.bpm(inTrackDetail: Data(#"{"id":1457224502,"bpm":0}"#.utf8)),
                     "bpm 0 means not analyzed, which is an answer")

        // Deezer sends its error envelope with HTTP 200, so the body is the only place to see it.
        let quota = #"{"error":{"type":"Exception","message":"Quota limit exceeded","code":4}}"#
        XCTAssertThrowsError(try DeezerBPMService.trackID(inSearchResponse: Data(quota.utf8), title: "Levels", artist: "Avicii")) {
            XCTAssertEqual($0 as? BPMLookupError, .serviceError("Quota limit exceeded"))
        }
        XCTAssertThrowsError(try DeezerBPMService.bpm(inTrackDetail: Data(quota.utf8))) {
            XCTAssertEqual($0 as? BPMLookupError, .serviceError("Quota limit exceeded"))
        }
        XCTAssertThrowsError(try DeezerBPMService.trackID(inSearchResponse: Data(#"{"total":0}"#.utf8), title: "Levels", artist: "Avicii")) {
            XCTAssertEqual($0 as? BPMLookupError, .unreadableResponse)
        }
        XCTAssertThrowsError(try DeezerBPMService.bpm(inTrackDetail: Data("not json".utf8))) {
            XCTAssertEqual($0 as? BPMLookupError, .unreadableResponse)
        }
    }

    // MARK: The services end to end, against canned HTTP answers

    func testGetSongBPMServiceThrowsOnARejectedKey() async {
        // What the live service sends for a bad key: HTTP 401 and a top-level error message.
        StubURLProtocol.answer("api.getsong.co/", status: 401, #"{"error":"Invalid API Key, or inactive."}"#)
        let service = GetSongBPMService(apiKey: "not-a-key", session: StubURLProtocol.session())
        await assertLookupThrows(.httpStatus(401), service, "rejected key")
    }

    func testGetSongBPMServiceThrowsOnAnErrorStatusEvenWithAReadableBody() async {
        StubURLProtocol.answer("api.getsong.co/", status: 429,
                               #"{"search":[{"title":"Levels","tempo":"126","artist":{"name":"Avicii"}}]}"#)
        let service = GetSongBPMService(apiKey: "key", session: StubURLProtocol.session())
        await assertLookupThrows(.httpStatus(429), service, "rate limited")
    }

    func testGetSongBPMServiceAnswers() async throws {
        let service = GetSongBPMService(apiKey: "key", session: StubURLProtocol.session())

        StubURLProtocol.answer("api.getsong.co/", #"{"search":[{"title":"Levels","tempo":"126","artist":{"name":"Avicii"}}]}"#)
        let found = try await service.lookupBPM(title: "Levels", artist: "Avicii")
        XCTAssertEqual(found, 126)

        StubURLProtocol.answer("api.getsong.co/", #"{"search":{"error":"no result"}}"#)
        let unknown = try await service.lookupBPM(title: "Levels", artist: "Avicii")
        XCTAssertNil(unknown, "no result is an answer, not a failure")
    }

    func testDeezerServiceThrowsOnItsErrorEnvelope() async {
        let service = DeezerBPMService(session: StubURLProtocol.session())

        // On the search request.
        StubURLProtocol.answer("api.deezer.com/search",
                               #"{"error":{"type":"Exception","message":"Quota limit exceeded","code":4}}"#)
        await assertLookupThrows(.serviceError("Quota limit exceeded"), service, "search envelope")

        // On the track-detail request, after a good search.
        StubURLProtocol.answer("api.deezer.com/search",
                               #"{"data":[{"id":14383880,"title":"Levels","artist":{"name":"Avicii"}}],"total":1}"#)
        StubURLProtocol.answer("api.deezer.com/track/",
                               #"{"error":{"type":"DataException","message":"no data","code":800}}"#)
        await assertLookupThrows(.serviceError("no data"), service, "detail envelope")
    }

    func testDeezerServiceThrowsOnAnErrorStatus() async {
        let service = DeezerBPMService(session: StubURLProtocol.session())
        StubURLProtocol.answer("api.deezer.com/search", status: 503, "Service Unavailable")
        await assertLookupThrows(.httpStatus(503), service, "search status")

        StubURLProtocol.answer("api.deezer.com/search",
                               #"{"data":[{"id":14383880,"title":"Levels","artist":{"name":"Avicii"}}],"total":1}"#)
        StubURLProtocol.answer("api.deezer.com/track/", status: 500, #"{"id":14383880,"bpm":126.0}"#)
        await assertLookupThrows(.httpStatus(500), service, "detail status")
    }

    func testDeezerServiceAnswers() async throws {
        let service = DeezerBPMService(session: StubURLProtocol.session())

        StubURLProtocol.answer("api.deezer.com/search",
                               #"{"data":[{"id":14383880,"title":"Levels","artist":{"name":"Avicii"}}],"total":1}"#)
        StubURLProtocol.answer("api.deezer.com/track/", #"{"id":14383880,"bpm":126.0}"#)
        let found = try await service.lookupBPM(title: "Levels", artist: "Avicii")
        XCTAssertEqual(found, 126)

        StubURLProtocol.answer("api.deezer.com/track/", #"{"id":14383880,"bpm":0}"#)
        let unanalyzed = try await service.lookupBPM(title: "Levels", artist: "Avicii")
        XCTAssertNil(unanalyzed, "a track Deezer has not analyzed is an answer, not a failure")

        StubURLProtocol.answer("api.deezer.com/search", #"{"data":[],"total":0}"#)
        let unknown = try await service.lookupBPM(title: "Levels", artist: "Avicii")
        XCTAssertNil(unknown, "an empty result list is an answer, not a failure")
    }

    // MARK: Waterfall: what gets remembered

    @MainActor
    func testWaterfallDoesNotRememberAFailedLookup() async throws {
        // Offline in the gym: the lookup fails. That says nothing about the song, so nothing may
        // be cached. It used to be written down as a miss, and the song rode at the default tempo
        // for a week even after the network came back.
        let container = try SectionMapStore.inMemoryContainer()
        let service = ScriptedBPMService(.fails, .found(123))
        let waterfall = BPMWaterfall(service: service, context: ModelContext(container))

        let offline = await waterfall.resolve(title: "Gym Song", artist: "Nobody")
        XCTAssertNil(offline)
        XCTAssertNil(waterfall.resolveLocally(title: "Gym Song", artist: "Nobody"))

        let online = await waterfall.resolve(title: "Gym Song", artist: "Nobody")
        XCTAssertEqual(online, ResolvedBPM(bpm: 123, source: .api), "the next ride must ask again")
        let calls = await service.callCount()
        XCTAssertEqual(calls, 2)
    }

    @MainActor
    func testWaterfallRemembersAMissOnlyWhenEveryServiceAnswered() async throws {
        let container = try SectionMapStore.inMemoryContainer()
        let context = ModelContext(container)

        // One service says "no such song", the other could not be asked, in either order: the
        // song is not known to be unknown, so both are asked again next time.
        for (index, script) in [[ScriptedBPMService.Step.unknown, .fails], [.fails, .unknown]].enumerated() {
            let first = ScriptedBPMService(script[0])
            let second = ScriptedBPMService(script[1])
            let waterfall = BPMWaterfall(services: [first, second], context: context)
            let title = "Half Answered \(index)"
            for _ in 0..<2 {
                let resolved = await waterfall.resolve(title: title, artist: "Nobody")
                XCTAssertNil(resolved)
            }
            let firstCalls = await first.callCount()
            let secondCalls = await second.callCount()
            XCTAssertEqual(firstCalls, 2, "order \(index): first service asked on both rides")
            XCTAssertEqual(secondCalls, 2, "order \(index): second service asked on both rides")
        }

        // Both answer "no such song": that is a real miss, remembered, and the network is skipped.
        let first = ScriptedBPMService(.unknown)
        let second = ScriptedBPMService(.unknown)
        let waterfall = BPMWaterfall(services: [first, second], context: context)
        for _ in 0..<2 {
            let resolved = await waterfall.resolve(title: "Truly Unknown", artist: "Nobody")
            XCTAssertNil(resolved)
        }
        let firstCalls = await first.callCount()
        let secondCalls = await second.callCount()
        XCTAssertEqual(firstCalls, 1)
        XCTAssertEqual(secondCalls, 1)
    }

    @MainActor
    func testWaterfallNeverReplacesATempoThatArrivedDuringTheLookup() async throws {
        // On-device analysis stores a tempo while the services are still being asked. Whether the
        // services then say "no such song" or fail, the stored tempo stays.
        let container = try SectionMapStore.inMemoryContainer()
        for (index, step) in [ScriptedBPMService.Step.unknown, .fails].enumerated() {
            let service = ScriptedBPMService(step)
            let waterfall = BPMWaterfall(service: service, context: ModelContext(container))
            let title = "Slow Lookup \(index)"
            await service.setDuringLookup {
                await MainActor.run {
                    waterfall.store(bpm: 140, title: title, artist: "Nobody", source: "on-device")
                }
            }
            let resolved = await waterfall.resolve(title: title, artist: "Nobody")
            XCTAssertEqual(resolved, ResolvedBPM(bpm: 140, source: .cache), "case \(index)")
            XCTAssertEqual(waterfall.resolveLocally(title: title, artist: "Nobody"),
                           ResolvedBPM(bpm: 140, source: .cache), "case \(index): the tempo is still cached")
        }
    }

    @MainActor
    func testWaterfallDoesNotRememberACancelledLookup() async throws {
        // The rider picks another playlist while a song is being looked up, and the app cancels
        // the task. Whatever comes back after that is not an answer about the song.
        let container = try SectionMapStore.inMemoryContainer()
        let first = ScriptedBPMService(.unknown)
        let second = ScriptedBPMService(.unknown)
        let waterfall = BPMWaterfall(services: [first, second], context: ModelContext(container))

        await first.setDuringLookup { withUnsafeCurrentTask { $0?.cancel() } }
        let cancelled = await Task { @MainActor in
            await waterfall.resolve(title: "Abandoned", artist: "Nobody")
        }.value
        XCTAssertNil(cancelled)
        let secondCallsAfterCancel = await second.callCount()
        XCTAssertEqual(secondCallsAfterCancel, 0, "nobody else is asked once the lookup is cancelled")

        // Not cancelled this time: both services are asked, because nothing was remembered.
        await first.setDuringLookup(nil)
        let again = await waterfall.resolve(title: "Abandoned", artist: "Nobody")
        XCTAssertNil(again)
        let firstCalls = await first.callCount()
        let secondCalls = await second.callCount()
        XCTAssertEqual(firstCalls, 2, "a cancelled lookup must not be cached as a miss")
        XCTAssertEqual(secondCalls, 1)
    }

    @MainActor
    func testWaterfallIgnoresATempoThatIsNotANumber() async throws {
        let container = try SectionMapStore.inMemoryContainer()
        let service = ScriptedBPMService(.found(.infinity))
        let waterfall = BPMWaterfall(service: service, context: ModelContext(container))
        waterfall.store(bpm: .infinity, title: "Odd Answer", artist: "Nobody", source: "on-device")
        XCTAssertNil(waterfall.resolveLocally(title: "Odd Answer", artist: "Nobody"))
        let resolved = await waterfall.resolve(title: "Odd Answer", artist: "Nobody")
        XCTAssertNil(resolved)
        XCTAssertNil(waterfall.resolveLocally(title: "Odd Answer", artist: "Nobody"))
    }
}
