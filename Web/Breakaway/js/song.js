// Song: turns a title into a structure, a class (via Routine) and a playable, synthesised track.
// The band listens to the class: grinds go half-time, sprints double the hats and snare.
window.Song = (() => {
  const { hash, rng, generate, PHRASE } = window.Routine;
  const FORMS = [
    [['intro', 1], ['verse', 2], ['preChorus', 1], ['chorus', 2], ['breakdown', 1], ['drop', 2], ['outro', 1]],
    [['intro', 1], ['verse', 1], ['preChorus', 1], ['chorus', 2], ['bridge', 1], ['verse', 1], ['chorus', 2], ['outro', 1]],
    [['intro', 1], ['verse', 2], ['chorus', 2], ['breakdown', 1], ['preChorus', 1], ['drop', 3], ['outro', 1]],
    [['intro', 1], ['preChorus', 1], ['drop', 2], ['verse', 2], ['breakdown', 1], ['chorus', 3], ['outro', 1]],
  ];
  const RANGE = { climb: [88, 108], sprint: [126, 138], jumps: [118, 130], run: [116, 128], arms: [104, 120] };
  const SCALES = {
    minor: { steps: [0, 2, 3, 5, 7, 8, 10], prog: [[0, 5, 2, 6], [0, 3, 5, 6], [5, 6, 0, 0], [0, 2, 5, 4], [0, 6, 5, 6], [3, 5, 0, 6]] },
    major: { steps: [0, 2, 4, 5, 7, 9, 11], prog: [[0, 4, 5, 3], [5, 3, 0, 4], [3, 4, 5, 0], [0, 2, 3, 3], [3, 0, 4, 5]] },
  };
  const KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

  function build(title, opt) {
    const name = title.trim() || 'Untitled';
    const id = 'breakaway:' + name.toLowerCase();
    const r = rng(hash(id) ^ 0x5EEDn);
    // Always draw in the same order so a role change keeps the tune.
    const rRole = r.float(), rForm = r.int(FORMS.length), rBpm = r.float(), rKey = r.int(12), rMode = r.float(), rProg = r.next();
    const role = opt.role === 'auto' ? ['jumps', 'climb', 'sprint', 'arms', 'run', null, null][Math.floor(rRole * 7)] : opt.role;
    const [lo, hi] = RANGE[role] ?? [112, 128];
    const bpm = Math.round(lo + rBpm * (hi - lo));
    const sections = []; let c = 0;
    for (const [type, n] of FORMS[rForm]) { sections.push({ type, start: c, counts: n * PHRASE }); c += n * PHRASE; }
    const routine = generate({ trackKey: id, bpm, sections, confidence: 'learned', skill: opt.skill, intensity: opt.dial, seed: opt.seed ?? 1, role });

    const mode = rMode < .62 ? 'minor' : 'major', sc = SCALES[mode];
    const prog = sc.prog[Number(rProg % BigInt(sc.prog.length))];
    const deg = (d, oct = 0) => 12 * (oct + Math.floor(d / 7)) + sc.steps[((d % 7) + 7) % 7];

    // A two-bar motif (32 sixteenths), answered with a changed ending.
    const cells = [[0, 3, 6, 8, 11, 14], [0, 2, 4, 7, 10, 12], [0, 3, 6, 10, 12], [2, 4, 6, 8, 12, 14], [0, 4, 6, 7, 10, 14], [0, 6, 8, 14]];
    const cellA = r.pick(cells), cellB = r.pick(cells);
    let p = [0, 2, 4][r.int(3)];
    const walk = cell => cell.map(s => {
      p += [-2, -1, -1, 0, 1, 1, 2, 3][r.int(8)];
      p = p > 8 ? p - 4 : p < -1 ? p + 4 : p;
      return [s, p];
    });
    const a = walk(cellA), b = walk(cellB), b2 = b.map(([s, d], i) => [s, i > b.length - 3 ? d + [2, 1, -1, 3][r.int(4)] : d]);
    const at = (cell, o) => cell.map(([s, d]) => [s + o, d]);
    const lead = [...at(a, 0), ...at(b, 16), ...at(a, 32), ...at(b2, 48)];
    const arp = Array.from({ length: 16 }, () => r.float() < .82 ? r.int(6) : -1);
    const bass = r.pick([
      [2, 6, 10, 14], [2, 3, 6, 7, 10, 11, 14, 15], [0, 3, 6, 10, 12, 14], [0, 2, 3, 6, 8, 10, 11, 14], [0, 3, 6, 9, 12, 14]]);
    const kickSync = r.pick([[0, 6, 10], [0, 7, 10], [0, 3, 10], [0, 10, 11]]);
    const tone = { lead: r.int(3), swing: r.float() < .3 ? .055 : 0, arpWave: r.float() < .5 ? 'square' : 'triangle' };
    return { name, id, role, bpm, sections, routine, key: KEYS[rKey] + ' ' + mode, root: 33 + ((rKey + 3) % 12), prog, deg, lead, arp, bass, kickSync, tone, total: c, spb: 60 / bpm };
  }

  const hz = m => 440 * 2 ** ((m - 69) / 12);

  class Player {
    constructor(ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      this.ctx = ctx ?? new C({ latencyHint: 'interactive' });
      const x = this.ctx, g = (v, to) => { const n = x.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
      this.comp = x.createDynamicsCompressor();
      this.comp.threshold.value = -10; this.comp.ratio.value = 2.5; this.comp.attack.value = .006; this.comp.release.value = .18;
      // Glue, then a soft ceiling so nothing ever clips.
      const lid = x.createWaveShaper(), N = 2049, cv = new Float32Array(N); for (let i = 0; i < N; i++) { const v = (i / (N - 1) * 2 - 1) * 1.6; cv[i] = .92 * Math.tanh(v / .92 * .9); } lid.curve = cv;
      this.out = g(.8, x.destination); const trim = g(.5, lid); lid.connect(this.out); this.comp.connect(trim); this.level = g(.8, this.comp);
      // The rider's flow opens this filter: ride badly and the band sounds like it is next door.
      this.flow = x.createBiquadFilter(); this.flow.type = 'lowpass'; this.flow.frequency.value = 18000; this.flow.Q.value = .4;
      this.flow.connect(this.level);
      this.drums = g(.8, this.level);
      this.duck = g(1, this.flow);
      this.dry = g(1, this.flow);
      const conv = x.createConvolver(); conv.buffer = this.impulse(2.4); const wet = g(.55, this.flow); conv.connect(wet);
      this.verb = g(1, conv);
      this.delay = x.createDelay(1.5); const fb = g(.38, this.delay), dl = x.createBiquadFilter(); dl.type = 'bandpass'; dl.frequency.value = 1800; dl.Q.value = .5;
      this.delay.connect(dl); dl.connect(fb); dl.connect(g(.5, this.duck)); dl.connect(g(.25, this.verb));
      this.samples = this.makeSamples();
      this.g = g;
    }
    impulse(sec) {
      const n = sec * this.ctx.sampleRate | 0, b = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (.75 - .6 * t); d[i] = lp * (1 - t) ** 2.6; } }
      return b;
    }
    makeSamples() {
      const sr = this.ctx.sampleRate, mk = (len, f) => {
        const b = this.ctx.createBuffer(1, len * sr | 0, sr), d = b.getChannelData(0), st = {};
        for (let i = 0; i < d.length; i++) d[i] = f(i / sr, st);
        const n = Math.min(200, d.length); for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n;
        return b;
      };
      const N = () => Math.random() * 2 - 1, hp = (s, v, k) => { s.y = k * ((s.y ?? 0) + v - (s.x ?? 0)); s.x = v; return s.y; };
      return {
        kick: mk(.42, (t, s) => { s.p = (s.p ?? 0) + (46 + 150 * Math.exp(-t * 38)) / sr; return Math.tanh(1.9 * Math.sin(6.2832 * s.p) * Math.exp(-t * 7.5)) * .95 + (t < .004 ? N() * .25 : 0); }),
        clap: mk(.3, (t, s) => { const e = [0, .011, .023].reduce((a, o) => a + (t >= o ? Math.exp(-(t - o) * 150) : 0), 0) * .5 + .75 * Math.exp(-t * 19); s.l = (s.l ?? 0) + (N() - (s.l ?? 0)) * .42; return hp(s, s.l, .88) * e * 1.5; }),
        snare: mk(.24, (t, s) => hp(s, N(), .72) * Math.exp(-t * 20) * .7 + Math.sin(6.2832 * (188 * t + 6 * (1 - Math.exp(-t * 40)))) * Math.exp(-t * 26) * .6),
        hat: mk(.06, (t, s) => hp(s, N(), .3) * Math.exp(-t * 85)),
        open: mk(.26, (t, s) => hp(s, N(), .32) * Math.exp(-t * 15)),
        crash: mk(1.9, (t, s) => hp(s, N(), .42) * Math.exp(-t * 2.6)),
        rise: mk(1, () => N()),
        tom: mk(.3, (t, s) => { s.p = (s.p ?? 0) + (95 + 90 * Math.exp(-t * 20)) / sr; return Math.sin(6.2832 * s.p) * Math.exp(-t * 11); }),
      };
    }
    hit(name, t, v = 1, rate = 1, bus = this.drums, send = 0) {
      const s = this.ctx.createBufferSource(), g = this.g(v, bus); s.buffer = this.samples[name]; s.playbackRate.value = rate; s.connect(g);
      if (send) g.connect(this.g(send, this.verb));
      s.start(t); return s;
    }
    // One synth voice. o: {wave, det[], cut, env, q, a, d, s, r, v, bus, verb, dly, pan}
    voice(t, midi, dur, o) {
      const x = this.ctx, f = x.createBiquadFilter(), g = x.createGain(), det = o.det ?? [0], a = o.a ?? .004, end = t + dur + (o.r ?? .08);
      f.type = 'lowpass'; f.Q.value = o.q ?? 1;
      const cut = Math.min(o.cut, 16000), top = Math.min(cut * (o.env ?? 1), 17000);
      f.frequency.setValueAtTime(top, t); f.frequency.exponentialRampToValueAtTime(cut, t + (o.fd ?? .16));
      const v = o.v / Math.sqrt(det.length);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
      g.gain.setTargetAtTime(v * (o.s ?? .7), t + a, o.d ?? .1);
      g.gain.setTargetAtTime(0, t + dur, (o.r ?? .08) / 3);
      for (const c of det) { const w = x.createOscillator(); w.type = o.wave; w.frequency.value = hz(midi); w.detune.value = c; w.connect(f); w.start(t); w.stop(end + .05); }
      f.connect(g); g.connect(o.bus ?? this.duck);
      if (o.verb) g.connect(this.g(o.verb, this.verb));
      if (o.dly) g.connect(this.g(o.dly, this.delay));
    }
    play(song, from = 0) {
      this.stop();
      this.song = song; this.step = Math.floor(from * 4); this.on = true;
      this.delay.delayTime.value = song.spb * .75;
      this.t0 = this.ctx.currentTime + .15 - from * song.spb;
      this.est = null; this.setFlow(.6, true);
      this.out.gain.cancelScheduledValues(0); this.out.gain.setValueAtTime(.8, this.ctx.currentTime);
      this.timer = setInterval(() => this.pump(), 25); this.pump();
    }
    stop() { clearInterval(this.timer); this.on = false; if (this.song) { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, .12); } }
    pump() {
      const s = this.song, ahead = this.ctx.currentTime + .22;
      while (this.on) {
        const sw = this.step % 2 ? s.tone.swing * s.spb : 0, t = this.t0 + this.step * s.spb / 4 + sw;
        if (t > ahead) break;
        if (this.step >= s.total * 4 + 8) { clearInterval(this.timer); break; }
        if (t > this.ctx.currentTime - .02) this.write(this.step, Math.max(t, this.ctx.currentTime));
        this.step++;
      }
    }
    setFlow(v, now) {
      const f = 420 * 2 ** (v * 5.5), t = this.ctx.currentTime;
      now ? this.flow.frequency.setValueAtTime(f, t) : this.flow.frequency.setTargetAtTime(f, t, .09);
    }
    // Count position of what the ear is hearing right now, smoothed against the coarse audio clock.
    count(dt) {
      const x = this.ctx, lat = Math.min(x.outputLatency || x.baseLatency || 0, .3);
      const raw = x.currentTime - this.t0 - lat;
      if (this.est == null || Math.abs(raw - this.est) > .06) this.est = raw;
      else { this.est += dt; this.est += (raw - this.est) * .12; }
      return this.est / this.song.spb;
    }
    // Everything that sounds on one sixteenth.
    write(step, t) {
      const s = this.song, c = step / 4, six = step % 16, bar = Math.floor(step / 16), s16 = s.spb / 4;
      if (c < 0) { if (step % 4 === 0) { this.hit('clap', t, .5, 1.3, this.drums, .3); this.hit('hat', t, .5); } return; }
      if (c >= s.total) {
        if (step === s.total * 4) {
          this.hit('crash', t, .5, .9, this.drums, .5); this.hit('kick', t, 1);
          const d = s.prog[0]; for (const k of [0, 2, 4, 7]) this.voice(t, s.root + 24 + s.deg(d + k), 2.5, { wave: 'sawtooth', det: [-9, 8], cut: 900, env: 4, fd: 1.4, v: .1, r: 1.4, verb: .7 });
          this.voice(t, s.root + s.deg(d), 2.2, { wave: 'sine', cut: 600, v: .5, r: .8 });
        }
        return;
      }
      const sec = window.Routine.covering(c, s.sections), kind = sec.type, into = c - sec.start, left = sec.counts - into;
      const ev = s.routine.events.find(e => c >= e.start && c < e.end), cad = ev?.move.cadence ?? 'standard';
      const next = s.sections.find(q => q.start === sec.start + sec.counts), lift = next && ['chorus', 'drop'].includes(next.type);
      const big = kind === 'chorus' || kind === 'drop', build = lift && left <= 16 && !big, gap = lift && left <= 1;
      const chord = s.prog[bar % 4], R = s.root + s.deg(chord) - (s.deg(chord) > 7 ? 12 : 0);
      const E = { intro: .25, verse: .55, preChorus: .65, chorus: .9, drop: 1, bridge: .45, breakdown: .2, outro: .4 }[kind];
      const half = cad === 'grind', fast = cad === 'sprint';
      if (step % 4 === 0) this.level.gain.setTargetAtTime({ intro: .5, verse: .62, preChorus: .66, chorus: 1, drop: 1.05, bridge: .58, breakdown: .6, outro: .6 }[kind], t, .02);

      // Drums
      if (!gap) {
        const four = six % 4 === 0;
        let kick = false;
        if (half) kick = s.kickSync.includes(six) && E > .3;
        else if (kind === 'intro') kick = four && into >= 8;
        else if (kind === 'breakdown') kick = six === 0;
        else if (kind === 'bridge') kick = s.kickSync.includes(six);
        else kick = four;
        if (build && !half) kick = left > 8 ? four : step % 2 === 0 && left > 4;
        if (kick) {
          this.hit('kick', t, .95);
          const g = this.duck.gain; g.cancelScheduledValues(t); g.setValueAtTime(big ? .22 : .4, t); g.linearRampToValueAtTime(1, t + s.spb * .55);
        }
        if (kind !== 'intro' && kind !== 'breakdown' && kind !== 'outro') {
          if (half ? six === 8 : six === 4 || six === 12) { this.hit('clap', t, .62, half ? .86 : 1, this.drums, half ? .5 : .18); if (big || half) this.hit('snare', t, .42, half ? .84 : 1); }
          if (fast && six % 4 === 2) this.hit('snare', t, .26, 1.15);
        }
        if (kind === 'intro' ? into >= 16 : kind !== 'breakdown') {
          if (six % 4 === 2 && !half) this.hit('open', t, .17 + .1 * E);
          if (fast || E > .5 || six % 2 === 0) this.hit('hat', t, (six % 4 === 0 ? .16 : .1) * (fast ? 1.5 : 1) * (.7 + Math.random() * .4), 1 + Math.random() * .05);
        }
        if (build) {
          const every = left > 8 ? 4 : left > 4 ? 2 : 1;
          if (step % every === 0) this.hit('snare', t, .14 + .34 * (1 - left / 16), 1 + .5 * (1 - left / 16), this.drums, .15);
        }
        if (left <= 1 && !lift) this.hit('tom', t, .5, 1.25 - .12 * (six % 4), this.drums, .3);
      }
      if (into === 0 && c > 0) { this.hit('crash', t, big ? .42 : .22, 1, this.drums, .4); if (big) this.voice(t, 29, .9, { wave: 'sine', cut: 300, v: .55, a: .002, d: .5, s: .2, bus: this.dry }); }
      if (build && left === 16) {
        const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.g(0, this.dry), len = 15 * s.spb;
        n.buffer = this.samples.rise; n.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(7000, t + len);
        g.gain.linearRampToValueAtTime(.16, t + len); g.gain.linearRampToValueAtTime(0, t + len + .04); n.connect(f); f.connect(g); g.connect(this.g(.4, this.verb)); n.start(t); n.stop(t + len + .1);
      }

      // Bass
      if (!gap && kind !== 'intro' && !(kind === 'breakdown' && into < 16)) {
        const pat = half ? [0, 3, 6, 8, 11] : kind === 'drop' ? [2, 3, 6, 7, 10, 11, 14, 15] : s.bass;
        if (pat.includes(six)) {
          const oct = six % 8 === 6 && big ? 12 : 0, n = R + oct + (R < 31 ? 12 : 0);
          this.voice(t, n, s16 * (half ? 2.4 : 1.25), { wave: 'sawtooth', det: [0, 7], cut: 170 + 420 * E, env: 4.5, fd: .13, q: 5, v: .34, s: .6, r: .05 });
          this.voice(t, n, s16 * (half ? 2.4 : 1.4), { wave: 'sine', cut: 900, v: .4, r: .05 });
        }
      }
      // Pads: one long chord per bar
      const tri = [0, 2, 4, 6].map(k => s.root + 24 + s.deg(chord + k)).map(n => n > s.root + 38 ? n - 12 : n);
      if (six === 0 && !gap) {
        const soft = kind === 'breakdown' || kind === 'intro' || kind === 'bridge' || kind === 'outro';
        for (const [i, n] of tri.entries()) this.voice(t, n, s.spb * 3.9, { wave: 'sawtooth', det: [-8, 7], cut: soft ? 700 : 500, env: soft ? 1.8 : 1, fd: 1.2, q: .6, a: soft ? .35 : .08, v: i === 3 ? .035 : .06, r: .5, verb: .55 });
      }
      // Stabs carry the chorus and drop, and open through the build
      if ((big || build) && !gap) {
        const pat = half ? [0, 6, 12] : [0, 3, 6, 10, 13];
        if (pat.includes(six)) for (const n of tri.slice(0, 3)) this.voice(t, n + 12, s16 * 1.7, { wave: 'sawtooth', det: [-14, -5, 6, 13], cut: big ? 2400 : 400 + 2600 * (1 - left / 16), env: 2.2, fd: .2, q: .8, v: big ? .115 : .07, s: .5, r: .12, verb: .3 });
      }
      // Arp
      if (kind !== 'chorus' && !gap && (kind !== 'intro' || into >= 8)) {
        const k = s.arp[six];
        if (k >= 0) this.voice(t, s.root + 36 + s.deg(chord + [0, 2, 4, 7, 9, 11][k]) - 12, s16 * .8, { wave: s.tone.arpWave, cut: 700 + 2200 * E + 900 * Math.sin(c / 11), env: 2.4, fd: .09, q: 3, v: kind === 'drop' ? .05 : .075, s: .3, d: .05, r: .06, dly: .35, verb: .2 });
      }
      // Lead: full in chorus and drop, hinted at in breakdown and bridge
      if ((big || kind === 'breakdown' || kind === 'bridge' || kind === 'outro') && !gap) {
        const pos = (step - sec.start * 4) % 64, hitN = s.lead.find(([q]) => q === pos);
        if (hitN) {
          const i = s.lead.indexOf(hitN), len = Math.min(((s.lead[i + 1]?.[0] ?? 64) - pos) * s16, s.spb * 1.4), n = s.root + 36 + s.deg(chord + hitN[1]) + (s.root > 40 ? -12 : 0);
          if (big) this.voice(t, n, len * .9, { wave: ['sawtooth', 'square', 'sawtooth'][s.tone.lead], det: s.tone.lead === 1 ? [0, 9] : [-11, 0, 11], cut: 3400, env: 1.8, fd: .25, q: 1.2, v: .16, s: .65, r: .14, dly: .3, verb: .35 });
          else this.voice(t, n, len, { wave: 'triangle', cut: 2600, env: 1.6, a: .01, v: .17, s: .5, d: .25, r: .4, dly: .45, verb: .6 });
        }
      }
    }
  }
  return { build, Player, KEYS };
})();
