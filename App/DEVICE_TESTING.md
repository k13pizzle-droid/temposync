# TempoSync — on-device testing (round 3)

Round-2 feedback: routines churned way too fast (real classes = 1–3 major moves/song) · track title
didn't update on song change · wire GetSongBPM · shelve the mic mode, focus on headphones · pictogram
should match RPM. All addressed. **"Ride to my music" (Mode H) is now the primary experience.**

## What changed in this build

1. **Class-style pacing (the big one).** The generator now works like a real instructor: it picks a
   small per-song plan — a base move for verses, ONE signature move that returns at every chorus/drop,
   an accent for the bridge — and rides each section as a long block. A typical song is now ~5
   distinct moves in deliberate 15–90 s blocks (was: a new move every 4–8 seconds). Sprints still cap
   at ~30 s with recovery after (safety rule).
2. **"Next:" is honest** — it names the next *different* move ("Next: Tap-Backs in 48"), not the next
   internal block of the same thing.
3. **Track changes are detected** — skip a song or let it end and the app rebuilds for the new track
   (title, BPM, routine) within a second.
4. **Tempo lookup wired.** A song's real BPM resolves automatically: the 10 seeded fixture tracks
   offline, a downloaded track by measuring its own audio on the phone, anything else by a lookup
   from Deezer (no key) and then GetSongBPM (only if the build has a key; see below). A BPM that is
   found is cached on-device forever. A song nothing knows shows an honest "BPM est."
5. **Live mic coaching (Mode S) shelved from the UI** per your call — the code stays dormant. The
   calibration ride has since shipped ("Calibrate a playlist" on the home screen) and is the one
   place the app asks for the microphone.
6. **Pictogram cadence**: the rider's legs turn exactly one crank revolution per 2 beats — i.e. the
   ~RPM number shown in the header. (During sprints the legs intentionally double to one rev/beat.)

## Setup: GetSongBPM key (optional, 2 min)
The app works without one: on-device analysis and Deezer need no key. A key adds GetSongBPM as one
more source.
1. Go to **getsongbpm.com/api** → sign up (free) → copy the API key.
2. Either build it in: put it in `App/Sources/Secrets.swift` (gitignored; `generate.sh` creates the
   file with an empty key on first run). Or in the app: **Settings → Tempo data → paste the key**,
   which overrides the built-in one.
(Their terms require the "Tempo data by GetSongBPM" attribution link — it's in Settings.)

## What to test

### Ride to my music (Mode H — the main flow)
Play any song in the Music app, then open **Ride to my music**.
- [ ] Status shows track title + real BPM (fixture tracks resolve offline; other songs need a
      downloaded file to measure, or a network lookup).
- [ ] **Pacing feels like a class now?** Long blocks, one signature move recurring at choruses,
      sprints ~30 s max. This is the thing to judge.
- [ ] Skip to the next track mid-ride → title/BPM/routine update within ~1 s.
- [ ] Pause / scrub the song → pulse follows.
- [ ] Pedal figure's leg speed matches the ~RPM number.
- [ ] Play an obscure song with a key set → BPM resolves after a beat (status updates from
      "BPM est." to the real number).

### Known honest limitation
Section *timing* (when the chorus actually hits) is a template guess scaled to song length until
the app has learned the song. A downloaded track is learned from its own audio automatically. A
streamed-only track cannot be read (no service provides section maps, and DRM blocks analyzing the
audio), so it stays a guess until a calibration ride (play the playlist out loud once, the app
learns each song's real structure).

## What to send back
Pacing verdict (does it ride like a class?), any track where the BPM came back wrong, and whether
track-skip pickup feels fast enough.

---

## Setup
```bash
cd App && ./generate.sh && open TempoSync.xcodeproj
```
`generate.sh` regenerates the project and keeps your signing team: it lives in
`App/Signing.xcconfig` (gitignored, created on first run). The first run also creates
`App/Sources/Secrets.swift` (gitignored) with an empty GetSongBPM key; the app does not compile
without that file. Set the team once —

```
DEVELOPMENT_TEAM = XXXXXXXXXX      # Xcode → Settings → Accounts → Team ID
```

— and you never have to touch Signing & Capabilities again, on any target, after any
regeneration. Then ⌘R. (Free Apple ID builds expire weekly — just re-run ⌘R.)

### Running on the iPhone + Watch
- **Scheme must be `TempoSync`**, destination your iPhone. Only three schemes exist now
  (TempoSync, TempoSyncWatch, TempoSyncTV) — the widget extension deliberately has none,
  because selecting it made runs fail with `SendProcessControlEvent` / "Failed to show
  Widget ... Failed to get descriptors". It still builds and ships inside the app.
- To boot straight into a screen on device: Product → Scheme → Edit Scheme → Run →
  Arguments → tick one of `TEMPOSYNC_DEMO` / `MODEH` / `CLASS` / `CAL` (pre-wired, off).
- **Unlock the phone before ⌘R.** A locked device refuses the launch request
  ("Unable to launch because the device was not, or could not be, unlocked").
- The watch app installs automatically with the phone app (it's embedded). Keep the Watch
  unlocked and near the phone; first install can take a couple of minutes.
- To debug the watch app itself, switch the scheme to `TempoSyncWatch` and pick the Watch
  as the destination.
- Terminal builds: **never pass `-sdk iphonesimulator`** with the embedded watch target —
  use `-destination` only, or the watch app tries to build against the iOS SDK.
