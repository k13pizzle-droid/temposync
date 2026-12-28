# Breakaway

A browser rhythm game where TempoSync's spin bike leaves the studio. Type a song title and it makes
the music, the class and the road from the name. It does not play or look up the real song.

No build step. Serve the folder and open it: `python3 -m http.server` inside `Web/Breakaway`.

| File | What it does |
|---|---|
| `js/routine.js` | JavaScript port of `Packages/RoutineKit` (generator, move library, RNG) |
| `js/song.js` | Turns a title into a song structure and synthesises it with Web Audio |
| `js/world.js` | Road, landscape, sky and riders. Poses are ported from `MovePictogram.swift` |
| `js/main.js` | Game loop, input timing, scoring, menus |
| `js/three.min.js` | three.js r160 (MIT) |

## Keeping the port honest

`routine.js` must give the same class as the Swift generator for the same track key and seed. After
changing the generator or the move library, run:

```bash
cd Web/Breakaway/parity
swift run -c release RoutineDump | node compare.js
```

It compares 6,480 routines event by event, cue text included, and exits non-zero on any difference.
