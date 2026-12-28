// Routine generator: a line-for-line port of TempoSync's RoutineKit (Swift) to JavaScript.
// Same track key + same seed gives the same class here as it does in the app.
// Exposes window.Routine = { generate, validate, hash, rng, MOVES, PHRASE }.
window.Routine = (() => {
  const PHRASE = 32, M64 = (1n << 64n) - 1n;

  // SplitMix64
  const rng = seed => {
    let s = BigInt(seed) & M64;
    const next = () => {
      s = (s + 0x9E3779B97F4A7C15n) & M64;
      let z = s;
      z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M64;
      z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M64;
      return z ^ (z >> 31n);
    };
    return {
      next,
      int: n => Number(next() % BigInt(n)),
      // Matches Swift's Double.random(in: 0..<total): low 53 bits, scaled.
      upTo(total) {
        for (;;) {
          const r = total * (Number(next() & ((1n << 53n) - 1n)) * 2 ** -53);
          if (r !== total) return r;
        }
      },
      float() { return Number(next() >> 11n) * 2 ** -53; },
      pick(a) { return a[Number(next() % BigInt(a.length))]; }
    };
  };
  // FNV-1a over UTF-8
  const hash = str => {
    let h = 0xcbf29ce484222325n;
    for (const b of new TextEncoder().encode(str)) h = ((h ^ BigInt(b)) * 0x100000001B3n) & M64;
    return h;
  };
  const weighted = (r, items) => {
    const total = items.reduce((a, [, w]) => a + Math.max(w, 0), 0);
    if (!(total > 0)) return items[0]?.[0];
    let x = r.upTo(total);
    for (const [item, w0] of items) { const w = Math.max(w0, 0); if (x < w) return item; x -= w; }
    return items[items.length - 1][0];
  };

  const ALL = ['intro', 'verse', 'preChorus', 'chorus', 'drop', 'bridge', 'breakdown', 'outro'];
  const RECOVERY = 0, MODERATE = 1, HIGH = 2, PEAK = 3;
  // name, allowed counts, tier, position, sections, resistance floor, upper body, skill, cadence, form cue
  const MOVES = [
    ['Seated Flat', [8, 16, 32], 1, 'seated', ALL, 0, 0, 1],
    ['Seated Climb', [16, 32], 2, 'seated', ['verse', 'preChorus', 'chorus', 'bridge'], 1, 0, 1],
    ['Standing Run', [8, 16, 32], 2, 'standing', ['verse', 'preChorus', 'chorus', 'drop'], 1, 0, 1],
    ['Standing Climb', [16, 32], 3, 'standing', ['preChorus', 'chorus', 'bridge'], 1, 0, 2],
    ['Heavy Climb', [16, 32], 2, 'seated', ['verse', 'preChorus', 'chorus', 'bridge'], 1, 0, 2, 'grind', 'Heavy · slow'],
    ['Standing Heavy Climb', [16, 32], 3, 'standing', ['preChorus', 'chorus', 'bridge'], 1, 0, 2, 'grind', 'Heavy · stand'],
    ['Seated Sprint', [8, 16], 3, 'seated', ['chorus', 'drop'], 1, 0, 2, 'sprint'],
    ['Standing Sprint', [8, 16], 3, 'standing', ['chorus', 'drop'], 1, 0, 2, 'sprint'],
    ['Jumps', [8, 16], 2, 'hybrid', ['chorus', 'drop', 'bridge'], 1, 0, 2],
    ['Tap-Backs', [8, 16], 1, 'seated', ['verse', 'preChorus', 'chorus', 'bridge', 'breakdown'], 0, 0, 1],
    ['Hovers', [16, 32], 2, 'hybrid', ['verse', 'preChorus', 'bridge'], 1, 0, 2, 'standard', 'Hips back, hover'],
    ['Press-Downs', [8, 16], 1, 'seated', ['verse', 'preChorus', 'chorus', 'bridge', 'breakdown'], 0, 1, 1],
    ['Crunches', [8, 16], 1, 'seated', ['verse', 'chorus', 'bridge', 'breakdown'], 0, 1, 2],
    ['Handlebar Push-Ups', [8, 16], 2, 'hybrid', ['verse', 'chorus', 'bridge', 'breakdown'], 1, 1, 2, 'standard', 'Narrow grip'],
    ['Wide Push-Ups', [8, 16], 2, 'hybrid', ['verse', 'chorus', 'bridge', 'breakdown'], 1, 1, 2, 'standard', 'Wide grip'],
    ['Push-Up Combo', [8, 16], 2, 'hybrid', ['verse', 'chorus', 'bridge', 'breakdown'], 1, 1, 2, 'standard', 'Narrow · wide'],
    ['Push-Up + Tap-Back Combo', [8, 16], 2, 'hybrid', ['verse', 'chorus', 'bridge', 'breakdown'], 1, 1, 2],
    ['Figure 8s', [8, 16], 1, 'seated', ['verse', 'preChorus', 'bridge', 'breakdown'], 0, 1, 2],
    ['64-Count Combo', [32], 2, 'hybrid', ['chorus', 'drop', 'bridge'], 1, 0, 3],
    ['Corners / Cross-Ups', [16, 32], 2, 'standing', ['verse', 'chorus'], 1, 0, 3],
  ].map(([name, counts, tier, position, sections, floor, upper, skill, cadence = 'standard', cue = '']) => ({
    name, counts, tier, position, sections, upper: !!upper, skill, cadence, cue,
    revs: { grind: .25, standard: .5, sprint: 1 }[cadence],
    needsResistance: position !== 'seated' || !!upper || !!floor
  }));
  const M = Object.fromEntries(MOVES.map(m => [m.name, m]));
  const FLAT = M['Seated Flat'], RUN = M['Standing Run'], TAP = M['Tap-Backs'];
  const isChoreo = m => m.upper || m === TAP;
  const BASE = { intro: 0, verse: 1, preChorus: 2, chorus: 3, drop: 3, bridge: 1, breakdown: 0, outro: 0 };

  const roleBoost = (m, role) => {
    const sprint = m.name.includes('Sprint'), climb = m.name.includes('Climb');
    if (role === 'jumps') return m.name === 'Jumps' ? 25 : 1;
    if (role === 'sprint') return sprint ? 8 : climb ? .3 : 1;
    if (role === 'climb') return climb ? 8 : sprint ? .3 : 1;
    if (role === 'run') return m === RUN ? 5 : 1;
    return 1;
  };

  // The one move a group of sections rides all song.
  function pickPrimary(types, anchor, maxTier, q, r) {
    const cap = Math.min(maxTier, ['warmup', 'cooldown', 'recovery'].includes(q.role) ? MODERATE : PEAK);
    const s = (q.intensity - .5) * 4, shift = Math.sign(s) * Math.round(Math.abs(s));
    const target = Math.min(Math.max(BASE[anchor] + shift, 0), cap);
    const bookend = q.role === 'warmup' || q.role === 'cooldown';
    const c = MOVES.filter(m => m.skill <= q.skill && !m.upper && !(bookend && isChoreo(m)) && m.tier <= cap &&
      !(m.name === 'Standing Climb' && q.bpm >= 120) && types.every(t => m.sections.includes(t)));
    return weighted(r, (c.length ? c : [FLAT]).map(m => [m, 1 / (1 + Math.abs(m.tier - target)) * roleBoost(m, q.role)])) ?? FLAT;
  }

  function buildPlan(q, r) {
    const has = new Set(q.sections.map(s => s.type)), primary = {}, accent = {}, choreo = {};
    for (const [types, anchor, max] of [
      [['intro', 'outro'], 'intro', MODERATE], [['verse'], 'verse', HIGH], [['preChorus'], 'preChorus', HIGH],
      [['chorus'], 'chorus', PEAK], [['drop'], 'drop', PEAK], [['bridge', 'breakdown'], 'bridge', HIGH]]) {
      const present = types.filter(t => has.has(t));
      if (!present.length) continue;
      const m = pickPrimary(present, anchor, max, q, r);
      for (const t of present) primary[t] = m;
    }
    if (primary.chorus && has.has('drop') && primary.chorus.sections.includes('drop')) primary.drop = primary.chorus;

    const bookend = q.role === 'warmup' || q.role === 'cooldown';
    let forward = false;
    if (q.role === 'arms') forward = true;
    else if (!['warmup', 'cooldown', 'sprint', 'climb', 'jumps'].includes(q.role)) forward = r.int(100) < 70;

    if (!bookend && !forward) {
      for (const t of ['bridge', 'breakdown']) if (has.has(t)) {
        const pool = MOVES.filter(m => m.upper && m.sections.includes(t) && m.skill <= q.skill);
        if (pool.length) accent[t] = r.pick(pool);
      }
      if (has.has('verse') && primary.verse !== TAP && TAP.skill <= q.skill) accent.verse = TAP;
    }
    if (forward && !bookend) {
      const arms = q.role === 'arms', setup = ['verse', 'preChorus', 'bridge', 'breakdown'];
      const hosts = (arms ? [...setup, 'chorus', 'drop'] : setup).filter(t => has.has(t));
      const pool = MOVES.filter(m => (arms ? m.upper : isChoreo(m)) && (q.role !== 'recovery' || m.tier <= MODERATE) &&
        m.skill <= q.skill && hosts.some(t => m.sections.includes(t)));
      if (pool.length) {
        const pick = r.pick(pool);
        for (const t of hosts) if (pick.sections.includes(t)) choreo[t] = pick;
      }
    }
    return { primary, accent, choreo, parity: r.int(2) };
  }

  const covering = (c, secs) => {
    let out = null;
    for (const s of secs) if (s.start <= c && c < s.start + s.counts) out = s;
    if (!out) for (const s of secs) if (s.start <= c) out = s;
    return out;
  };

  // q = { trackKey, bpm, sections:[{type,start,counts}], confidence, skill, intensity, seed, role }
  function generate(q) {
    const secs = [...q.sections].sort((a, b) => a.start - b.start);
    if (!secs.length) return { start: 0, end: 0, events: [] };
    const start = secs[0].start, last = secs[secs.length - 1], end = last.start + last.counts;
    const r = rng(BigInt(q.seed) ^ hash(q.trackKey)), plan = buildPlan(q, r);
    const total = Math.floor((end - start) / PHRASE);
    const settle = Math.min(1 + r.int(2), Math.max(1, Math.floor(total / 4))) * PHRASE;

    const events = [];
    let resist = false, peaks = 0, forced = false, upperEnd = null, prev = null, idx = 0, cur = start;

    const emit = (move, at, counts, transition, lead) => {
      const cues = [];
      if (move.needsResistance) {
        if (!resist) { cues.push({ type: 'resistanceUp', at, text: 'Add resistance' }); resist = true; }
      } else if (move.tier <= MODERATE && resist) {
        cues.push({ type: 'resistanceDown', at, text: 'Ease the resistance' }); resist = false;
      }
      if (lead) cues.push({ type: 'leadLegSwitch', at, text: 'Switch your lead leg' });
      if (transition) {
        if (q.confidence === 'learned' && move.tier >= HIGH && at - 8 >= start)
          cues.push({ type: 'countdown', at: at - 8, text: move.name.toUpperCase() + ' in 8' });
        cues.push({ type: 'form', at, text: move.cue });
      }
      if (move.upper) upperEnd = at + counts;
      const e = { start: at, end: at + counts, counts, move, cues };
      events.push(e); prev = move;
      return e;
    };

    const layoutFor = (sec, at) => {
      const main = plan.primary[sec.type] ?? FLAT;
      const i = Math.max(0, Math.floor((at - sec.start) / PHRASE)), n = Math.max(1, Math.floor(sec.counts / PHRASE));
      const rested = m => !m.upper || upperEnd === null || at - upperEnd >= 16;
      if (main.tier === PEAK && n >= 3 && i === 0 && prev !== RUN) return [RUN];
      const ch = plan.choreo[sec.type];
      if (ch && i % 2 === 0 && ch !== main && rested(ch)) return [ch];
      const ac = plan.accent[sec.type];
      if (i === 0 && ac && ac.counts.includes(16) && main.counts.includes(16) && rested(ac) && ac !== main) return [ac, main];
      return [main];
    };

    while (cur + PHRASE <= end) {
      const sec = covering(cur, secs) ?? secs[0], lead = idx % 2 === plan.parity;
      if (cur - start < settle) {
        const e = emit(FLAT, cur, PHRASE, false, false);
        if (cur === start) e.cues.push({ type: 'form', at: cur, text: 'Find the beat' });
      } else if (forced) {
        const down = RUN.sections.includes(sec.type) ? RUN : FLAT;
        emit(down, cur, PHRASE, prev !== down, lead);
        forced = false; peaks = 0;
      } else {
        const layout = layoutFor(sec, cur), first = events.length;
        let off = 0;
        for (const m of layout) {
          const tile = [32, 16, 8].find(n => m.counts.includes(n)) ?? 8;
          const slice = Math.min(layout.length === 1 ? PHRASE : PHRASE / layout.length, PHRASE - off);
          for (let t = 0; t < slice;) {
            const e = emit(m, cur + off + t, Math.min(tile, slice - t), prev !== m && t === 0, lead && off === 0 && t === 0);
            t += e.counts;
          }
          off += slice;
        }
        peaks = events.slice(first).some(e => e.move.tier === PEAK) ? peaks + 1 : 0;
        if (peaks >= 2) { forced = true; peaks = 0; }
      }
      cur += PHRASE; idx++;
    }
    const rest = Math.floor((end - cur) / 4) * 4;
    if (rest >= 8) emit(FLAT, cur, rest, prev !== FLAT, false);
    return { start, end, events };
  }

  return { generate, hash, rng, MOVES, PHRASE, covering };
})();
