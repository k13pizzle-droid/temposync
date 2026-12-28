{
  const { World: W3, Rider, pose, mod, mix, clamp, smooth, V } = window.World, $ = id => document.getElementById(id), body = document.body;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
  const DIALS = ['Super easy', 'Easy', 'Medium', 'Hard', 'Super hard'];
  const TITLES = ['Second Wind', 'Mistral', 'Last Kilometre', 'Goat Track', 'Cold Coffee', 'Night Bus Home', 'Laundry Day', 'Thunder Thighs', 'Velvet Gravel', 'Sundays Are for Hills', 'Borrowed Legs', 'Big Ring Energy', 'Lavender Haze Machine', 'No Brakes, No Notes', 'Tailwind', 'Chain Letter', 'Four on the Floor Pump', 'The Baker Is Awake', 'Salt on the Jersey', 'One More Roundabout'];
  const RED = 0xff5a3c, YEL = 0xffd21f, WHITE = 0xfffaf0, OKMS = .125, FINE = .05;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('breakaway.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('breakaway.' + k, JSON.stringify(v)); } catch { } } };

  const start = data => {
    const saved = { title: 'Second Wind', role: 'auto', dial: .75, ...store.get('setup', {}), ...(data?.title ? data : {}) };
    let song, world, player, notes = [], first = 0, state = 'menu', auto = true, c = 0, last = 0, spin = 0, crank = 0, flow = .6, streak = 0, best = 0, cal = store.get('cal', 0), errs = [], taps = [], lastMove = '', kick = 0, bump = [0, 0], pals = [], menuC = 0, endC = 0, ghost = 1, evI = 0;
    try { world = new W3($('gl')); } catch (e) { $('load').textContent = 'This ride needs WebGL, which this browser has turned off.'; return; }
    const rider = new Rider(world.scene, YEL);
    const kits = [[0xd93420, 0x8d5a3b], [0xffffff, 0xe0ac86], [0x2f7fc1, 0x5b3a27], [0x34a56f, 0xc98d62], [0xff8f3a, 0xa8714b]];
    pals = kits.map(([j, s], i) => { const r = new Rider(world.scene, j, s); r.g.visible = false; return { r, lat: i % 2 ? 2.45 : -2.45, ahead: [1.7, 3, 4.6, 6, 7.6][i], in: 0, ph: i * .013 }; });

    const opt = () => ({ role: $('role').value, dial: +document.querySelector('#dial input:checked').value, skill: 3 });
    const view = { back: 6, up: 2.4, side: 0, ahead: 3, lookUp: .6, lookX: 0, fov: 56, roll: 0, shift: [0, 0], kick: 0, cut: true };

    // Notes: one per downstroke, at the cadence the move calls for. A lead-leg switch really does swap feet.
    function makeNotes() {
      notes = []; let lead = 1; const d = opt().dial;
      for (const e of song.routine.events) {
        if (e.cues.some(q => q.type === 'leadLegSwitch')) lead = -lead;
        const m = e.move, settle = e.start === 0, fancy = m.position === 'hybrid' || m.upper || m.name === 'Tap-Backs';
        const step = settle || m.cadence === 'grind' ? 2 : m.cadence === 'sprint' ? (d <= .25 ? 1 : .5) : d === 0 ? 2 : 1;
        for (let k = 0, q = e.start; q < e.end; q += step, k++) {
          if (settle && q < 8) continue;
          notes.push({ c: q, foot: fancy && (q - e.start) % 4 === 0 ? 0 : k % 2 ? -lead : lead, move: m.name, got: null });
        }
      }
      notes.push({ c: song.total, foot: 0, move: 'Finish', got: null });
    }

    function plan() {
      const o = opt(); song = Song.build($('title').value, o); world.build(song); makeNotes(); drawProfile();
      store.set('setup', { title: $('title').value, role: o.role, dial: o.dial }); view.cut = true; menuC = song.sections.find(s => ['chorus', 'drop'].includes(s.type)).start - 20; lastMove = '';
      const best = store.get('best', {})[song.id], len = Math.round(song.total * song.spb), kind = { run: 'running song', jumps: 'jumps song', climb: 'climb song', sprint: 'sprint song', arms: 'arms song' }[song.role] ?? 'no set style';
      $('facts').textContent = `${song.bpm} bpm, ${song.key}, ${Math.floor(len / 60)}:${String(len % 60).padStart(2, '0')}, ${kind}` + (best ? `. Your best: ${best}%` : '');
      const names = [...new Set(song.routine.events.map(e => e.move.name))].filter(n => n !== 'Seated Flat');
      $('moves').textContent = names.length ? names.join(', ') : 'Easy seated riding all the way';
    }

    const shape = (w, h, top = 0) => {
      const n = 160, P = []; let lo = 1e9, hi = -1e9;
      for (let i = 0; i <= n; i++) { const q = i / n * song.total, y = world.sample(world.Y, world.idx(q)); P.push([q, y]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const s = (h - top) / Math.max(hi - lo, 14), base = h * .16;
      return { n, pt: i => [P[i][0] / song.total * w, Math.max(top, h - base - (P[i][1] - lo) * s * .84)], at: q => { const i = clamp(q / song.total, 0, 1) * n, k = Math.floor(i), a = P[k], b = P[Math.min(k + 1, n)], y = mix(a[1], b[1], i - k); return [q / song.total * w, Math.max(top, h - base - (y - lo) * s * .84)]; } };
    };
    function drawProfile() {
      const svg = $('prof'), w = svg.clientWidth || 360, h = svg.clientHeight || 100, S = shape(w, h, 26); let o = '';
      for (const s of song.sections) {
        const a = Math.round(s.start / song.total * S.n), b = Math.round((s.start + s.counts) / song.total * S.n), hot = ['chorus', 'drop'].includes(s.type); let d = '', top = 1e9;
        for (let i = a; i <= b; i++) { const p = S.pt(i); top = Math.min(top, p[1]); d += (i > a ? 'L' : 'M') + p.map(v => v.toFixed(1)).join(' '); }
        const x0 = a / S.n * w, x1 = b / S.n * w;
        o += `<path d="${d}L${x1.toFixed(1)} ${h}L${x0.toFixed(1)} ${h}Z" fill="${hot ? '#d93420' : '#14181a'}"/>`;
        if (hot) o += `<text x="${(x0 + x1) / 2}" y="${top - 8}" text-anchor="middle">${s.type === 'drop' ? 'Drop' : 'Chorus'}</text>`;
        if (s.start) o += `<path d="M${x0} ${h}V${S.pt(a)[1]}" stroke="#ffd21f" stroke-width="2"/>`;
      }
      svg.innerHTML = o;
    }
    let miniS, histMid = null;
    function drawMini() {
      const svg = $('mini'), w = svg.clientWidth || 300, h = 46; svg.setAttribute('viewBox', `0 0 ${w} ${h}`); miniS = shape(w, h, 6); let d = `M0 ${h}`;
      for (let i = 0; i <= miniS.n; i++) d += 'L' + miniS.pt(i).map(v => v.toFixed(1)).join(' '); d += `L${w} ${h}Z`;
      svg.innerHTML = `<defs><clipPath id="cp"><rect id="cr" width="0" height="${h}"/></clipPath></defs><path d="${d}" fill="#10181c" opacity=".55"/><path d="${d}" fill="#ffd21f" clip-path="url(#cp)"/><circle id="dot" r="6" fill="#fff" stroke="#10181c" stroke-width="2.5"/>`;
    }

    // ---- State changes
    const show = id => { for (const s of ['setup', 'paused', 'done']) $(s).hidden = s !== id; $('sheet').scrollTop = 0; };
    const ride = on => { body.className = on ? 'ride' : 'menu'; };
    function go(self) {
      auto = self; player ??= new Song.Player(); player.ctx.resume();
      for (const n of notes) n.got = null; first = 0; streak = best = 0; flow = .6; errs = []; taps = []; lastMove = ''; for (const p of pals) p.in = 0;
      $('streak').textContent = '0'; $('sl').textContent = auto ? 'autopilot' : 'in a row'; $('cue').textContent = cue = ''; tip = false; $('feet').style.opacity = auto ? 0 : 1;
      state = 'ride'; ride(true); view.cut = true; player.play(song, -4); player.est = null; drawMini(); document.activeElement?.blur();
      try { navigator.wakeLock?.request('screen').catch(() => { }); } catch { }
    }
    function pause() { if (state !== 'ride') return; state = 'paused'; player.stop(); show('paused'); ride(false); $('resume').focus({ preventScroll: true }); }
    function resume() { state = 'ride'; ride(true); const from = Math.max(-4, Math.floor(c / 4) * 4 - 4); while (first && notes[first - 1].c > from) first--; player.ctx.resume(); player.play(song, from); player.setFlow(flow, true); }
    function menu() { player?.stop(); state = 'menu'; auto = true; show('setup'); ride(false); plan(); }
    function finish() {
      state = 'done'; endC = c; const real = notes.filter(n => n.got), hit = real.filter(n => n.got !== 'miss').length, pct = Math.round(100 * hit / Math.max(1, real.length)), fine = real.filter(n => n.got === 'perfect').length;
      $('rt').textContent = auto ? `“${song.name}”, start to sunrise` : pct >= 50 && errs.length < 8 ? `You finished “${song.name}”` : pct >= 95 ? `You owned “${song.name}”` : pct >= 80 ? `Strong ride on “${song.name}”` : pct >= 50 ? `You finished “${song.name}”` : `“${song.name}” got away from you`;
      const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, mid = med(errs), spread = Math.round(1000 * med(errs.map(e => Math.abs(e - mid))));
      $('figs').hidden = $('hw').hidden = $('bym').hidden = auto;
      if (auto) $('rs').textContent = 'That was the autopilot. The road, the band and the class will be exactly the same when you take the pedals.';
      else {
        const all = store.get('best', {}), was = all[song.id] ?? 0; if (pct > was) { all[song.id] = pct; store.set('best', all); }
        $('rs').textContent = errs.length < 8 ? 'Tap each block as it reaches the bike. The band opens up as you find the beat.' : `Half your taps landed within ${spread} ms of your usual timing.` + (was && pct > was ? ` That beats your old best of ${was}%.` : '');
        $('figs').innerHTML = [[pct + '%', 'of strokes on the beat'], [best, 'longest run in a row'], [fine, 'dead centre']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
        const by = {}; for (const n of real) if (n.move !== 'Finish') { const q = by[n.move] ??= [0, 0]; q[1]++; if (n.got !== 'miss') q[0]++; }
        $('bym').innerHTML = Object.entries(by).map(([k, [a, b]]) => `<div><span>${k}</span><u><i style="width:${100 * a / b}%"></i></u><span>${Math.round(100 * a / b)}%</span></div>`).join('');
      }
      show('done'); ride(false); histMid = null; if (!auto) hist(mid);
    }
    function hist(mid) {
      histMid = mid;
      const svg = $('hist'), w = svg.clientWidth || 340, h = 92, B = new Array(25).fill(0); for (const e of errs) B[clamp(Math.round((e - mid) * 100) + 12, 0, 24)]++;
      const m = Math.max(...B, 1), bw = w / 25;
      svg.innerHTML = B.map((n, i) => `<rect x="${i * bw + 1}" y="${68 - 66 * n / m}" width="${bw - 2}" height="${66 * n / m + 1}" fill="${Math.abs(i - 12) <= 4 ? '#14181a' : '#d93420'}"/>`).join('') + `<text x="0" y="88">Early</text><text x="${w / 2}" y="88" text-anchor="middle">Your centre</text><text x="${w}" y="88" text-anchor="end">Late</text>`;
    }

    // ---- Riding
    let jT, cue = '', tip = false;
    function say(t, col) { const j = $('judge'); j.textContent = t; j.style.color = col; j.style.opacity = 1; clearTimeout(jT); jT = setTimeout(() => j.style.opacity = 0, 260); }
    function land(n, kind, foot) {
      n.got = kind;
      if (kind === 'miss') { if (streak > 9) say('Lost it', '#ff8a70'); streak = 0; flow = Math.max(0, flow - .08); }
      else {
        streak++; best = Math.max(best, streak); flow = Math.min(1, flow + (kind === 'perfect' ? .05 : .03));
        for (const f of n.foot ? [n.foot] : [-1, 1]) { world.burst(world.road(n.c, f * 1.15).add(V(0, .15, 0)), n.foot ? (f < 0 ? RED : YEL) : WHITE, kind === 'perfect' ? 7 : 3); bump[f < 0 ? 0 : 1] = 1; }
        if (!auto && streak && streak % 50 === 0) say(streak + ' in a row', '#ffd21f');
        if (n.move === 'Finish') for (let i = 0; i < 9; i++) world.burst(world.road(n.c + i * .3, (i % 3 - 1) * 2).add(V(0, 2, 0)), [RED, YEL, WHITE, 0x2f7fc1][i % 4], 22, 7);
      }
      player.setFlow(auto ? 1 : flow); $('streak').textContent = streak;
    }
    function press(foot, ts) {
      if (state !== 'ride' || auto) return;
      if (foot) bump[foot < 0 ? 0 : 1] = Math.max(.6, bump[foot < 0 ? 0 : 1]);
      const now = c + clamp((ts - last) / 1000, -.05, .1) / song.spb; let hit = null, gap = 9;
      for (let i = first; i < notes.length && notes[i].c < now + 2; i++) { const n = notes[i]; if (n.got || (foot && n.foot && n.foot !== foot)) continue; const e = (now - n.c) * song.spb - cal; if (Math.abs(e) < Math.abs(gap)) { gap = e; hit = n; } }
      if (!hit || Math.abs(gap) > OKMS + .03) {
        flow = Math.max(0, flow - .02); let near = .3, w = '';
        for (let i = Math.max(0, first - 8); i < notes.length && notes[i].c < now + 2; i++) { const n = notes[i], e = (now - n.c) * song.spb - cal; if ((n.got && n.got !== 'miss') || Math.abs(e) >= near) continue; const wrong = foot && n.foot && n.foot !== foot; if (wrong && Math.abs(e) > OKMS) continue; near = Math.abs(e); w = wrong ? 'Other foot' : e < 0 ? 'Early' : 'Late'; }
        if (w) say(w, '#fff'); return;
      }
      const raw = gap + cal; errs.push(raw);
      // Nudge toward the rider's own timing, never snap: speaker and screen delay differ on every device.
      cal = clamp(cal + (raw - cal) * .07, -.14, .14); store.set('cal', +cal.toFixed(4));
      land(hit, Math.abs(gap) <= FINE ? 'perfect' : 'good', foot);
    }
    const isUI = e => e.target.closest?.('button,#sheet');
    addEventListener('pointerdown', e => { if (!isUI(e)) press(e.clientX < innerWidth / 2 ? -1 : 1, e.timeStamp); });
    addEventListener('keydown', e => {
      if (e.repeat || e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase();
      if (state === 'ride') {
        if (['arrowleft', 'a', 'f', 'd'].includes(k)) { press(-1, e.timeStamp); e.preventDefault(); }
        else if (['arrowright', 'l', 'j', 'k'].includes(k)) { press(1, e.timeStamp); e.preventDefault(); }
        else if (k === ' ') { press(0, e.timeStamp); e.preventDefault(); }
        else if (k === 'escape' || k === 'p') pause();
      } else if (state === 'paused' && k === 'escape') resume();
      else if (state === 'menu' && k === 'enter' && e.target.id === 'title') { clearTimeout(tT); plan(); go(false); }
    });
    addEventListener('contextmenu', e => { if (state === 'ride') e.preventDefault(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

    // ---- Frame
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Eu = new THREE.Euler(0, 0, 0, 'YXZ'), S = V(1, 1, 1), P = V(), col = new THREE.Color(), HID = new THREE.Matrix4().makeScale(0, 0, 0);
    function drawNotes() {
      let a = 0, b = 0; const on = state === 'ride' || state === 'paused';
      if (on) for (let i = first; i < notes.length && a < 88; i++) {
        const n = notes[i]; if (n.c > c + 15) break; if (n.got && n.got !== 'miss') continue; if (n.c < c - 1.5) continue;
        const f = world.frame(n.c), late = n.got === 'miss', grow = smooth(15, 12, n.c - c);
        Q.setFromEuler(Eu.set(f.pitch, f.yaw, 0));
        if (n.foot) {
          world.road(n.c, n.foot * 1.15, P).add(V(0, .09, 0)); const short = notes[i + 1] && notes[i + 1].c - n.c < .9 ? .72 : 1;
          world.pads.setMatrixAt(a, M.compose(P, Q, S.set(grow, 1, grow * short))); world.pads.setColorAt(a, col.set(late ? 0x59656b : n.foot < 0 ? RED : YEL)); P.y -= .05;
          world.edge.setMatrixAt(a, M.compose(P, Q, S.set(grow * 1.16, .9, grow * short * 1.18))); a++;
        } else if (b < 30) { world.road(n.c, 0, P).add(V(0, .1, 0)); world.bars.setMatrixAt(b, M.compose(P, Q, S.set(3.4 * grow, 1, 1))); world.bars.setColorAt(b, col.set(late ? 0x59656b : WHITE)); b++; }
      }
      world.pads.count = world.edge.count = a; world.bars.count = b; world.pads.visible = world.edge.visible = a > 0; world.bars.visible = b > 0;
      for (const m of [world.pads, world.edge, world.bars]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      const f = world.frame(c); world.targets.forEach((t, i) => { t.visible = on; world.road(c, i ? 1.15 : -1.15, t.position).y += .1; t.rotation.set(f.pitch, f.yaw, 0, 'YXZ'); const k = 1.12 + bump[i] * .3; t.scale.set(k, 1, k); t.material.color.set(bump[i] > .05 ? (i ? YEL : RED) : WHITE); });
    }
    function seat(r, q, lat, p, cr, tilt) {
      const f = world.frame(q); world.road(q, lat, r.g.position); r.g.rotation.set(f.pitch, f.yaw, 0, 'YXZ'); p.tilt += tilt; r.set(p, cr, spin); r.g.position.y += .02;
    }
    const eventAt = q => { const E = song.routine.events; while (evI > 0 && q < E[evI].start) evI--; while (evI < E.length - 1 && q >= E[evI].end) evI++; return E[evI]; };
    let slow = 0, frames = 0;
    function frame(ts) {
      requestAnimationFrame(frame); const dt = clamp((ts - last) / 1000, .001, .08); last = ts; if (!song) return;
      if (!document.hidden && dt < .079) { slow = mix(slow, dt, .03); if (++frames > 90 && slow > 1 / 38 && world.dpr > .8) { world.dpr = Math.max(.8, world.dpr * .8); world.renderer.setPixelRatio(world.dpr); world.resize(innerWidth, innerHeight); frames = 0; } }
      const wide = innerWidth > 760 && innerWidth > innerHeight, prevC = c;
      if (state === 'ride') { c = player.count(dt); if (c > song.total + 7) finish(); }
      else if (state === 'menu') { menuC += dt / song.spb; if (menuC > song.total) menuC = 8; c = menuC; }
      else if (state === 'done') { endC += (song.total + 58 - endC) * Math.min(1, dt * .12); c = endC; }
      const e = eventAt(clamp(c, 0, song.total - .01)), inside = c >= 0 && c < song.total, m = inside ? e.move : song.routine.events[0].move, kind = world.kindAt(c);

      if (state === 'ride') {
        for (; first < notes.length && notes[first].c < c - 1.6; first++);
        for (let i = first; i < notes.length && notes[i].c < c + .5; i++) { const n = notes[i]; if (n.got) continue; if (auto) { if (n.c <= c) land(n, 'perfect'); } else if ((c - n.c) * song.spb - cal > OKMS) land(n, 'miss'); }
        if (m.name !== lastMove) { lastMove = m.name; $('mv').textContent = m.name; const q = e.cues.find(q => q.type.startsWith('resist')); cue = m.cue || (q ? q.text : ''); if (!tip) $('cue').textContent = cue; }
        const help = !auto && c < 16 && errs.length < 8; if (help !== tip) { tip = help; $('cue').textContent = tip ? 'Left, right, as each block reaches the bike' : cue; }
        const E = song.routine.events; let j = evI; while (j < E.length && E[j].move === m) j++; const left = j < E.length ? Math.ceil(E[j].start - c) : 0;
        const nt = !inside ? (c < 0 ? 'Listen for the beat' : 'Over the line') : j < E.length && left <= 32 ? `${E[j].move.name} in ${left}` : `${Math.round(song.bpm * m.revs)} rpm, ${song.bpm} bpm`; if ($('nx').textContent !== nt) $('nx').textContent = nt;
        if (c > 24 && errs.length >= 8) $('feet').style.opacity = 0; if (miniS) { const p = miniS.at(clamp(c, 0, song.total)); $('dot')?.setAttribute('cx', p[0]); $('dot')?.setAttribute('cy', p[1]); $('cr')?.setAttribute('width', p[0]); }
      }
      kick = Math.pow(1 - mod(c, 1), 3); bump = bump.map(b => b * Math.exp(-dt * 11));
      const day = state === 'menu' ? .56 : clamp(c / song.total, 0, 1); world.setDay(day);

      // The rider: phase comes from the class, so the foot is down when the note says so.
      const into = c - e.start, dc = clamp(c - prevC, 0, 1), rate = m.revs * (state === 'done' ? .8 : 1);
      if (state !== 'paused') spin += dc * world.sample(world.spd, world.idx(c)) / .27 * .5;
      let lead = 0; for (const q of song.routine.events) { if (q.start > c) break; if (q.cues.some(x => x.type === 'leadLegSwitch')) lead ^= 1; }
      const want = rate * (c - e.start) + lead * .5, near = want + Math.round(crank - want); crank = Math.abs(near - crank) > .02 ? crank + dc * rate + (near - crank) * Math.min(1, dt * 9) : near;
      const f0 = world.frame(c - .6), f1 = world.frame(c + .6), bend = clamp((f1.yaw - f0.yaw) * -1.6, -.32, .32);
      seat(rider, c, 0, pose(m.name, c, into), crank, calm ? 0 : bend);
      const squad = state === 'ride' ? (auto ? Math.floor(c / 40) : Math.floor(streak / 16)) : state === 'menu' ? 2 : pals.filter(p => p.in > .5).length, spd = world.sample(world.spd, world.idx(c));
      pals.forEach((p, i) => { const t = i < squad ? 1 : 0; p.in = clamp(p.in + Math.sign(t - p.in) * dt * (t ? .55 : .8)); if (state === 'menu') p.in = t; p.r.g.visible = p.in > .01; if (p.r.g.visible) { const s = smooth(0, 1, p.in), q = c + (p.ahead - (1 - s) * 16) / spd; seat(p.r, q, p.lat, pose(m.name, c + p.ph, into), crank + p.ph, calm ? 0 : bend); } });

      // Camera: closer and wider as the effort climbs, high and slow in the breakdown.
      const big = kind === 'drop' ? 1 : kind === 'chorus' ? .7 : 0, sprint = inside && m.cadence === 'sprint' ? 1 : 0, high = kind === 'breakdown' ? 1 : 0;
      let v;
      if (state === 'menu') { const a = c * .03; v = wide ? { back: 5.6 + Math.sin(a) * .6, up: 1.5, side: 2.5 + Math.sin(a * .7) * .5, ahead: 1.6, lookUp: .95, lookX: .2, fov: 46, shift: [-.2, 0] } : { back: 6.2, up: 1.7, side: 2.2 + Math.sin(a) * .4, ahead: 1.6, lookUp: .6, lookX: -1.1, fov: 46, shift: [0, .27] }; }
      else if (state === 'done') v = wide ? { back: 6.5, up: 2, side: -2.6, ahead: 2, lookUp: .9, lookX: 0, fov: 48, shift: [-.2, 0] } : { back: 7, up: 2, side: -2.2, ahead: 2, lookUp: .6, lookX: 0, fov: 46, shift: [0, .27] };
      else v = { back: (wide ? 5.7 : 6.3) + high * 1.6 - big * .3, up: 2.75 + high * 1.1 - big * .15, side: auto ? 1.6 * Math.sin(c * .06) : .25, ahead: 3, lookUp: .55 + high * .3, lookX: 0, fov: 57 + (calm ? 0 : big * 5 + sprint * 8), shift: [0, wide ? 0 : -.03] };
      const k = view.cut ? 1 : 1 - Math.exp(-dt * 2.6); for (const q of ['back', 'up', 'side', 'ahead', 'lookUp', 'lookX', 'fov']) view[q] = mix(view[q], v[q], k);
      const sh = [mix(view.shift[0], v.shift[0], k), mix(view.shift[1], v.shift[1], k)]; if (Math.abs(sh[0] - view.shift[0]) + Math.abs(sh[1] - view.shift[1]) > .0004 || view.cut) view.shift = sh;
      view.roll = calm ? 0 : mix(view.roll, -bend * .22, 1 - Math.exp(-dt * 4)); view.kick = calm ? 0 : kick * (.4 + big);
      if (sprint && inside && state !== 'paused' && Math.random() < .7) for (const x of [-.27, .27]) world.burst(world.road(c - .06, x).add(V(0, .06, 0)), 0xffe27a, 1, 1.5);
      drawNotes(); world.render(c, dt, ts / 1000, view); view.cut = false;
    }

    // ---- Controls
    $('dial').innerHTML = DIALS.map((d, i) => `<label title="${d}"><input type="radio" name="dial" id="dial${i}" value="${i / 4}" aria-label="${d}"${i / 4 === saved.dial ? ' checked' : ''}><i style="height:${28 + i * 18}%"></i></label>`).join('');
    const paintDial = () => { const i = Math.round(opt().dial * 4); $('dl').textContent = DIALS[i]; document.querySelectorAll('#dial i').forEach((x, k) => x.classList.toggle('on', k <= i)); };
    $('title').value = saved.title; $('role').value = saved.role; paintDial();
    $('how').textContent = touch ? 'Tap the left and right of the screen as each pedal block reaches the bike. White bars take either foot. Sound on.' : 'Press the left and right arrows as each pedal block reaches the bike. White bars take either foot; Space works for both. Sound on.';
    let tT; $('title').addEventListener('input', () => { clearTimeout(tT); tT = setTimeout(plan, 320); });
    $('dial').addEventListener('change', () => { paintDial(); plan(); }); $('role').addEventListener('change', plan);
    $('dice').addEventListener('click', () => { const o = TITLES.filter(t => t !== $('title').value); $('title').value = o[Math.floor(Math.random() * o.length)]; plan(); });
    $('start').addEventListener('click', () => { clearTimeout(tT); if (song.name !== ($('title').value.trim() || 'Untitled')) plan(); go(false); });
    $('watch').addEventListener('click', () => { clearTimeout(tT); if (song.name !== ($('title').value.trim() || 'Untitled')) plan(); go(true); });
    $('again').addEventListener('click', () => { show('setup'); go(false); }); $('pause').addEventListener('click', pause); $('resume').addEventListener('click', resume);
    for (const b of document.querySelectorAll('.quit')) b.addEventListener('click', menu);
    const fit = () => { world.resize(innerWidth, innerHeight); if (song) { drawProfile(); if (state === 'ride') drawMini(); if (state === 'done' && histMid !== null) hist(histMid); } }; addEventListener('resize', fit); fit();
    window.claude?.hot?.snapshot(() => ({ title: $('title').value, role: $('role').value, dial: opt().dial }));
    const boot = () => { plan(); $('load').hidden = true; requestAnimationFrame(frame); };
    Promise.race([document.fonts?.load('800 40px "Barlow Condensed"') ?? 0, new Promise(r => setTimeout(r, 1500))]).then(boot, boot);
    window.__game = { get c() { return c; }, get state() { return state; }, jump(q) { player.play(song, q); player.est = null; first = 0; for (const n of notes) n.got = n.c < q ? 'perfect' : null; }, get notes() { return notes; }, press, get flow() { return flow; }, get cal() { return cal; }, world };
  };
  const hot = window.claude?.hot;
  hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
