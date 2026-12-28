import Foundation

/// Deezer public-API tempo lookup — no key required, popularity-ranked search, exact artist
/// filtering. Two requests: search → track detail (which carries `bpm`). A `bpm` of 0 means
/// "not analyzed" and is treated as a miss so the waterfall can try the next source.
public struct DeezerBPMService: BPMLookupService {
    private let session: URLSession

    public init(session: URLSession = BPMLookupSession.tuned) {
        self.session = session
    }

    public func lookupBPM(title: String, artist: String) async throws -> Double? {
        // 1. Search, artist+track scoped (Deezer ranks by popularity — first good hit wins).
        var search = URLComponents(string: "https://api.deezer.com/search")!
        search.queryItems = [URLQueryItem(name: "q", value: "artist:\"\(artist)\" track:\"\(title)\"")]
        guard let searchURL = search.url else { throw URLError(.badURL) }
        let (searchData, searchResponse) = try await session.data(from: searchURL)
        try BPMLookupResponse.requireSuccess(searchResponse)
        guard let trackID = try Self.trackID(inSearchResponse: searchData, title: title, artist: artist)
        else { return nil }

        // 2. Track detail carries the tempo.
        guard let trackURL = URL(string: "https://api.deezer.com/track/\(trackID)") else {
            throw URLError(.badURL)
        }
        let (trackData, trackResponse) = try await session.data(from: trackURL)
        try BPMLookupResponse.requireSuccess(trackResponse)
        return try Self.bpm(inTrackDetail: trackData)
    }

    /// First search hit whose artist overlaps the query (guards against title-only collisions).
    /// Also nil for a body that is an error or cannot be read; `lookupBPM` uses the throwing form
    /// below to tell those apart.
    public static func parseFirstMatchingTrackID(from data: Data, title: String, artist: String) -> Int? {
        try? trackID(inSearchResponse: data, title: title, artist: artist)
    }

    /// The same parse, but only "no matching track in the results" comes back as nil. Deezer's
    /// error envelope (which it sends with HTTP 200) and a body that cannot be read both throw.
    static func trackID(inSearchResponse data: Data, title: String, artist: String) throws -> Int? {
        let root = try BPMLookupResponse.jsonObject(from: data)
        guard let results = root["data"] as? [[String: Any]] else {
            throw BPMLookupError.unreadableResponse
        }
        let queryArtistWords = Set(TrackTempoResolver.normalize(artist).split(separator: " "))
        for entry in results {
            guard let id = entry["id"] as? Int else { continue }
            let entryArtist = ((entry["artist"] as? [String: Any])?["name"] as? String) ?? ""
            let entryWords = Set(TrackTempoResolver.normalize(entryArtist).split(separator: " "))
            if queryArtistWords.isEmpty || !entryWords.isDisjoint(with: queryArtistWords) {
                return id
            }
        }
        return nil
    }

    public static func parseBPM(fromTrackDetail data: Data) -> Double? {
        try? bpm(inTrackDetail: data)
    }

    /// The tempo in a track-detail body. Nil when Deezer has the track but has not analyzed it
    /// (`bpm` of 0); throws for the error envelope and for a body that cannot be read.
    static func bpm(inTrackDetail data: Data) throws -> Double? {
        let root = try BPMLookupResponse.jsonObject(from: data)
        let bpm = (root["bpm"] as? Double) ?? (root["bpm"] as? NSNumber)?.doubleValue ?? 0
        return bpm > 0 ? bpm : nil     // 0 = "not analyzed" → miss, let the next rung try
    }
}
