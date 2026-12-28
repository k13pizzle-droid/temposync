import Foundation

/// A remote tempo-lookup service (the BPM Resolver's network rung).
public protocol BPMLookupService: Sendable {
    /// Returns the track's BPM, or nil when the service answered and does not know the song.
    /// Throws when the service could not be asked or gave no usable answer: offline, timed out,
    /// cancelled, an HTTP error status, a rejected key, a rate limit. The difference matters to the
    /// waterfall, which remembers a nil as a miss for a week and never remembers a throw.
    func lookupBPM(title: String, artist: String) async throws -> Double?
}

/// Why a tempo service gave no usable answer. None of these mean "no such song".
public enum BPMLookupError: Error, Sendable, Equatable {
    /// The HTTP status was outside 200 to 299 (GetSongBPM answers a rejected key with 401).
    case httpStatus(Int)
    /// The service sent its own error message instead of results (Deezer does this with HTTP 200,
    /// for a quota error among others).
    case serviceError(String)
    /// The body was not the JSON shape this client reads.
    case unreadableResponse
}

/// Checks shared by the tempo services, so a failed request is never read as "no such song".
enum BPMLookupResponse {
    static func requireSuccess(_ response: URLResponse) throws {
        guard let http = response as? HTTPURLResponse else { throw BPMLookupError.unreadableResponse }
        guard (200..<300).contains(http.statusCode) else {
            throw BPMLookupError.httpStatus(http.statusCode)
        }
    }

    /// The body as a JSON object. Throws if it is not one, or if it is a top-level error message:
    /// `{"error": "Invalid API Key, or inactive."}` from GetSongBPM, or
    /// `{"error": {"type": ..., "message": ..., "code": ...}}` from Deezer.
    static func jsonObject(from data: Data) throws -> [String: Any] {
        guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw BPMLookupError.unreadableResponse
        }
        if let failure = root["error"] {
            let message = (failure as? String)
                ?? ((failure as? [String: Any])?["message"] as? String)
                ?? "error"
            throw BPMLookupError.serviceError(message)
        }
        return root
    }
}

/// Short-timeout session shared by the tempo services: a dead network must degrade to "BPM est."
/// in seconds — the URLSession default of 60 s per request could hold a mid-ride track change
/// hostage for minutes across the service chain.
public enum BPMLookupSession {
    public static let tuned: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 6
        config.timeoutIntervalForResource = 12
        return URLSession(configuration: config)
    }()
}

/// GetSongBPM.com client — the waterfall's LAST network rung (Deezer runs first; live probing
/// showed GetSongBPM's search ranks obscure covers above popular originals).
///
/// Requires a free API key from https://getsongbpm.com/api. Their terms require attribution with a
/// backlink to getsongbpm.com in any app using the data — the Settings screen carries it.
public struct GetSongBPMService: BPMLookupService {
    public let apiKey: String
    private let session: URLSession

    public init(apiKey: String, session: URLSession = BPMLookupSession.tuned) {
        self.apiKey = apiKey
        self.session = session
    }

    public func lookupBPM(title: String, artist: String) async throws -> Double? {
        var components = URLComponents(string: "https://api.getsong.co/search/")!
        components.queryItems = [
            URLQueryItem(name: "api_key", value: apiKey),
            URLQueryItem(name: "type", value: "both"),
            URLQueryItem(name: "lookup", value: "song:\(title) artist:\(artist)"),
        ]
        guard let url = components.url else { throw URLError(.badURL) }
        let (data, response) = try await session.data(from: url)
        try BPMLookupResponse.requireSuccess(response)
        return try Self.bpm(inSearchResponse: data, title: title, artist: artist)
    }

    /// Parse the search response and pick the best title/artist match. STRICT: if no entry matches
    /// the artist, returns nil — live probing showed their search ranks obscure covers first (e.g.
    /// "Levels" → Nonpoint at 100 BPM before any Avicii result), so a first-result fallback would
    /// hand back confidently wrong tempos. A miss is honest; a wrong lock is not.
    /// Static + synchronous so it unit-tests without a network. Also nil for a body that is an
    /// error or cannot be read; `lookupBPM` uses the throwing form below to tell those apart.
    public static func parseBPM(from data: Data, title: String, artist: String) -> Double? {
        try? bpm(inSearchResponse: data, title: title, artist: artist)
    }

    /// The same parse, but only "the service has no such song" comes back as nil. A rejected key,
    /// any other error message, and a body that cannot be read all throw.
    static func bpm(inSearchResponse data: Data, title: String, artist: String) throws -> Double? {
        let root = try BPMLookupResponse.jsonObject(from: data)
        // {"search": {"error": "no result"}} is how the service says it has no such song. Any other
        // message there is a failure. The array shape is the success case.
        if let failure = (root["search"] as? [String: Any])?["error"] as? String {
            if failure.trimmingCharacters(in: .whitespaces).lowercased() == "no result" { return nil }
            throw BPMLookupError.serviceError(failure)
        }
        guard let results = root["search"] as? [[String: Any]] else {
            throw BPMLookupError.unreadableResponse
        }
        guard !results.isEmpty else { return nil }

        struct Candidate { let bpm: Double; let title: String; let artist: String }
        let candidates: [Candidate] = results.compactMap { entry in
            guard let tempoString = entry["tempo"] as? String ?? (entry["tempo"] as? NSNumber)?.stringValue,
                  let bpm = Double(tempoString), bpm > 0 else { return nil }
            let entryTitle = (entry["title"] as? String) ?? (entry["song_title"] as? String) ?? ""
            let entryArtist = ((entry["artist"] as? [String: Any])?["name"] as? String) ?? ""
            return Candidate(bpm: bpm, title: entryTitle, artist: entryArtist)
        }
        guard !candidates.isEmpty else { return nil }

        let nTitle = TrackTempoResolver.normalize(title)
        let artistWords = Set(TrackTempoResolver.normalize(artist).split(separator: " "))
        return candidates.first(where: { candidate in
            let cTitle = TrackTempoResolver.normalize(candidate.title)
            let titleHit = cTitle == nTitle || cTitle.contains(nTitle) || nTitle.contains(cTitle)
            guard titleHit else { return false }
            let cWords = Set(TrackTempoResolver.normalize(candidate.artist).split(separator: " "))
            return artistWords.isEmpty || !cWords.isDisjoint(with: artistWords)
        })?.bpm
    }
}
