// World: the road, the country around it, the sky and the riders. Everything is laid out in counts
// (beats), so a chorus is a place and a climb is a hill. Needs THREE and window.Routine.
window.World = (() => {
  const T = THREE, U = .0215, STEP = .125, PRE = 28, POST = 72, ROW = 2.5, HALF = 3.1;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); };

  // Merge coloured primitives into one flat-shaded geometry.
  const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpE = new T.Euler();
  function builder() {
    const P = [], C = [], c = new T.Color(), v = V();
    const self = {
      add(geo, hex, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], s = 1) {
        const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position; c.set(hex);
        tmpM.compose(V(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s));
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(tmpM); P.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b); }
        return self;
      },
      tri(a, b, d, hex) { c.set(hex); for (const q of [a, b, d]) { P.push(q[0], q[1], q[2]); C.push(c.r, c.g, c.b); } return self; },
      quad(a, b, d, e, hex) { return self.tri(a, b, d, hex).tri(a, d, e, hex); },
      done() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
        g.computeVertexNormals(); return g;
      }
    };
    return self;
  }
  const box = (x, y, z) => new T.BoxGeometry(x, y, z), cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n), ico = (r, d = 0) => new T.IcosahedronGeometry(r, d);
  const bar = (b, hex, p, q, r) => { // a rod between two points
    const a = V(...p), d = V(...q).sub(a), l = d.length(), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    const m = V(...p).add(V(...q)).multiplyScalar(.5); b.add(cyl(r, r, l, 8), hex, [m.x, m.y, m.z], [e.x, e.y, e.z]);
  };

  // ---- Props -------------------------------------------------------------
  const PROPS = {
    cypress: () => builder().add(cyl(.12, .16, .8, 5), 0x4b3524, [0, .4, 0]).add(cyl(.12, .62, 3, 7), 0x2f5a3f, [0, 2, 0]).add(cyl(0, .5, 3, 7), 0x3b6f49, [0, 4.6, 0]),
    pine: () => builder().add(cyl(.16, .22, 1.6, 5), 0x5a3d28, [0, .8, 0]).add(cyl(0, 1.7, 2.4, 7), 0x24513f, [0, 2.5, 0]).add(cyl(0, 1.35, 2.2, 7), 0x2d6249, [0, 3.9, 0], [0, .5, 0]).add(cyl(0, .9, 1.9, 7), 0x397656, [0, 5.3, 0]),
    plane: () => builder().add(cyl(.2, .34, 4.4, 6), 0xb7a98c, [0, 2.2, 0]).add(ico(2.1), 0x5d9145, [0, 5.6, 0]).add(ico(1.5), 0x77aa50, [.9, 6.7, .3]).add(ico(1.4), 0x4d7f3f, [-1, 5, -.4]),
    house: () => {
      const b = builder().add(box(6, 4, 5), 0xe9d3aa, [0, 2, 0]).add(box(2.6, 3, 4), 0xdcbf90, [4, 1.5, .3]);
      b.quad([-3.4, 3.9, 2.9], [3.4, 3.9, 2.9], [3.4, 5.6, 0], [-3.4, 5.6, 0], 0xc8603c).quad([3.4, 3.9, -2.9], [-3.4, 3.9, -2.9], [-3.4, 5.6, 0], [3.4, 5.6, 0], 0xb35432);
      b.tri([3, 4, -2.5], [3, 5.5, 0], [3, 4, 2.5], 0xe9d3aa).tri([-3, 4, 2.5], [-3, 5.5, 0], [-3, 4, -2.5], 0xe9d3aa).add(box(3, .25, 4.6), 0xc8603c, [4.1, 3.1, .3], [0, 0, -.12]).add(box(.6, 1.2, .6), 0xdcbf90, [-1.6, 5.4, -.6]);
      for (const x of [-1.9, 1.7]) for (const s of [-.62, .62]) b.add(box(.42, 1.15, .08), 0x5f9fb5, [x + s, 2.6, 2.54]);
      return b.add(box(.9, 1.9, .1), 0x3e6f86, [0, .95, 2.52]);
    },
    windows: () => builder().add(box(.8, 1.1, .06), 0xffd97a, [-1.9, 2.6, 2.53]).add(box(.8, 1.1, .06), 0xffd97a, [1.7, 2.6, 2.53]).add(box(.7, .7, .06), 0xffc65c, [4, 1.9, 2.33]),
    sunflower: () => builder().add(cyl(.03, .04, 1.3, 4), 0x5c8a35, [0, .65, 0]).add(cyl(.36, .3, .07, 9), 0xffc81f, [0, 1.35, .05], [1.15, 0, 0]).add(cyl(.17, .17, .09, 7), 0x5a3316, [0, 1.36, .09], [1.15, 0, 0]).add(box(.5, .03, .16), 0x6c9a3c, [0, .7, 0], [0, .6, .3]),
    fan: () => builder().add(box(.13, .6, .15), 0x2c3e50, [-.1, .3, 0]).add(box(.13, .6, .15), 0x2c3e50, [.1, .3, 0]).add(box(.42, .62, .26), 0xffffff, [0, .9, 0]).add(ico(.17, 1), 0xd9a27a, [0, 1.4, 0]).add(box(.1, .6, .1), 0xffffff, [-.3, 1.42, 0], [0, 0, .35]).add(box(.1, .6, .1), 0xffffff, [.3, 1.42, 0], [0, 0, -.35]),
    flag: () => builder().add(cyl(.035, .035, 3.4, 5), 0xf2ead8, [0, 1.7, 0]).add(box(1.15, .7, .03), 0xffffff, [.6, 3, 0]),
    fence: () => builder().add(box(2.3, .1, .06), 0xf4f1e8, [0, 1, 0]).add(box(2.3, .62, .04), 0xffffff, [0, .62, 0]).add(box(.07, 1, .3), 0xb9bcbd, [-1, .5, 0]).add(box(.07, 1, .3), 0xb9bcbd, [1, .5, 0]),
    sheep: () => builder().add(ico(.5, 1), 0xf6efdf, [0, .75, 0], [0, 0, 0], [1, .8, 1.35]).add(ico(.2), 0x3b3330, [0, .95, .75], [0, 0, 0], [.8, 1, 1.3]).add(box(.1, .5, .1), 0x3b3330, [.2, .25, .35]).add(box(.1, .5, .1), 0x3b3330, [-.2, .25, .35]).add(box(.1, .5, .1), 0x3b3330, [.2, .25, -.35]).add(box(.1, .5, .1), 0x3b3330, [-.2, .25, -.35]),
    post: () => builder().add(box(.14, .95, .12), 0xf7f3e6, [0, .47, 0]).add(box(.15, .16, .13), 0xe2432f, [0, .78, 0]),
    balloon: () => {
      const b = builder(), n = 12, R = [[0, 7.4], [2.6, 6.7], [4.2, 4.8], [4.7, 2.4], [4.1, .2], [2.6, -2], [1, -3.6]];
      for (let i = 0; i < n; i++) for (let j = 0; j < R.length - 1; j++) {
        const a = i / n * 6.2832, d = (i + 1) / n * 6.2832, p = ([r, y], q) => [Math.sin(q) * r, y + 6, Math.cos(q) * r];
        b.quad(p(R[j], a), p(R[j + 1], a), p(R[j + 1], d), p(R[j], d), i % 2 ? 0xffffff : 0xffd21f);
      }
      return b.add(box(1.3, 1, 1.3), 0x9c6a3c, [0, .1, 0]).add(cyl(.03, .03, 2, 4), 0x5b4630, [.6, 1.5, .6]).add(cyl(.03, .03, 2, 4), 0x5b4630, [-.6, 1.5, -.6]);
    },
    rock: () => builder().add(ico(1), 0xb9b0a0, [0, .3, 0], [.3, .7, 0], [1.5, .9, 1.1]),
  };
  const BOB = { fan: .3, sunflower: .1, flag: .06, balloon: .8, cypress: .05, plane: .06, pine: .05, sheep: .12 };
  const TINTS = [0xe2432f, 0xffd21f, 0xffffff, 0x2f7fc1, 0x34a56f, 0xff8f3a, 0xf3a4b8];

  // ---- Riders ------------------------------------------------------------
  // The same pose maths as the app's MovePictogram, in its 100-unit drawing space.
  const pulse = (t, per) => Math.abs(Math.sin(Math.PI * t / per)), up0 = t => Math.max(0, Math.sin(Math.PI * t));
  const mod = (a, b) => ((a % b) + b) % b, ss = t => smooth(0, 1, t);
  function pose(name, t, m) {
    const p = { hip: [39, 43], lean: .35, sag: 2, splay: 0, sway: [0, 0], tilt: 0 };
    const push = () => { const d = up0(t); p.hip = [44, 37]; p.lean = .5 + .35 * d; p.sag = 2 + 5 * d; }, tap = () => { const b = up0(t); p.hip = [39 - 6 * b, 43 - 1.5 * b]; p.lean = .4 + .18 * b; };
    switch (name) {
      case 'Seated Climb': p.lean = .55; break;
      case 'Standing Run': p.hip = [47, 33 + 1.2 * Math.sin(Math.PI * t)]; p.lean = .45; break;
      case 'Standing Climb': p.hip = [44, 35 + Math.sin(Math.PI * t)]; p.lean = .62; break;
      case 'Heavy Climb': p.lean = .62 + .06 * pulse(t, 2); break;
      case 'Standing Heavy Climb': p.hip = [43, 35 + 1.4 * Math.sin(Math.PI * t / 2)]; p.lean = .68; break;
      case 'Seated Sprint': p.lean = .75; break;
      case 'Standing Sprint': p.hip = [47, 33 + .8 * Math.sin(2 * Math.PI * t)]; p.lean = .7; break;
      case 'Jumps': { const cy = m < 8 ? 8 : m < 16 ? 4 : 2, c = mod(t, cy), h = cy / 2, u = c < h ? ss(c / h) : ss(1 - (c - h) / h); p.hip = [39 + 8 * u, 43 - 11 * u]; p.lean = .35 + .15 * u; break; }
      case 'Tap-Backs': tap(); break;
      case 'Press-Downs': { const d = up0(t); p.lean = .4 + .1 * d; p.sag = 2 + 4 * d; break; }
      case 'Handlebar Push-Ups': push(); break;
      case 'Wide Push-Ups': push(); p.splay = 1; break;
      case 'Push-Up Combo': push(); p.splay = mod(m, 8) >= 4 ? 1 : 0; break;
      case 'Push-Up + Tap-Back Combo': mod(m, 8) < 4 ? push() : tap(); break;
      case 'Figure 8s': p.lean = .45; p.sway = [4 * Math.sin(Math.PI * t / 2), 2 * Math.sin(Math.PI * t)]; p.sag = 3; break;
      case 'Hovers': p.hip = [35, 39 - .6 * Math.sin(Math.PI * t)]; p.lean = .5; break;
      case 'Crunches': { const d = up0(t); p.lean = .4 + .3 * d; p.sag = 3 + 4 * d; break; }
      case '64-Count Combo': return pose(['Tap-Backs', 'Handlebar Push-Ups', 'Hovers', 'Crunches'][Math.floor(m / 16) % 4], t, m);
      case 'Corners / Cross-Ups': p.hip = [46, 34]; p.lean = .5; p.tilt = .16 * Math.sin(Math.PI * t / 2); break;
    }
    return p;
  }
  const at = (px, py, x = 0) => [x, (92 - py) * U, -(px - 52) * U];
  let bikeGeo, wheelGeo;
  function makeBike() {
    const b = builder(), W = 0xf5f3ec, K = 0x23272b;
    bar(b, K, at(18, 88), at(78, 88), .035); // floor rail
    for (const px of [22, 74]) { bar(b, K, at(px, 89, -.27), at(px, 89, .27), .032); for (const x of [-.27, .27]) b.add(cyl(.05, .05, .045, 10), 0xe2432f, at(px, 90.2, x), [0, 0, Math.PI / 2]); }
    bar(b, W, at(52, 70), at(58, 88), .03); bar(b, W, at(52, 70), at(40, 49), .034); bar(b, K, at(41, 51), at(39.5, 46), .024);
    bar(b, W, at(52, 70), at(71, 47), .036); bar(b, W, at(71, 47), at(74, 40), .028); bar(b, W, at(52, 70), at(29, 75), .036);
    b.add(box(.17, .055, .15), K, at(37, 45.6)).add(box(.07, .05, .16), K, at(42.5, 45.6));
    for (const s of [-1, 1]) { bar(b, K, at(74, 39.5, s * .03), at(72, 40, s * .22), .02); bar(b, K, at(72, 40, s * .22), at(79, 36, s * .24), .02); }
    b.add(box(.15, .1, .02), 0x1b2a33, at(77, 34.5), [-.5, 0, 0]).add(box(.12, .07, .005), 0xffd21f, at(76.4, 34.3), [-.5, 0, 0]);
    bikeGeo = b.done();
    const w = builder().add(cyl(.27, .27, .05, 20), 0xc9ced1, [0, 0, 0], [0, 0, Math.PI / 2]).add(cyl(.2, .2, .062, 20), 0x2c3236, [0, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 3; i++) w.add(box(.07, .3, .05), 0xffd21f, [0, 0, 0], [i * Math.PI / 3, 0, 0]);
    wheelGeo = w.done();
  }
  const limbGeo = new T.CapsuleGeometry(.5, 1, 3, 8), ballGeo = new T.SphereGeometry(1, 12, 9), upV = V(0, 1, 0);

  class Rider {
    constructor(scene, jersey, skin = 0xc98d62, shorts = 0x1f2326) {
      if (!bikeGeo) makeBike();
      this.g = new T.Group(); this.tilt = new T.Group(); this.g.add(this.tilt); scene.add(this.g);
      const L = c => new T.MeshLambertMaterial({ color: c }), vc = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      this.tilt.add(new T.Mesh(bikeGeo, vc));
      this.wheel = new T.Mesh(wheelGeo, vc); this.wheel.position.set(...at(29, 75)); this.tilt.add(this.wheel);
      const J = L(jersey), S = L(skin), B = L(shorts), W = L(0xffffff), K = L(0x23272b);
      const limb = m => { const q = new T.Mesh(limbGeo, m); this.tilt.add(q); return q; }, ball = m => { const q = new T.Mesh(ballGeo, m); this.tilt.add(q); return q; };
      this.torso = limb(J); this.hips = ball(B); this.neck = limb(S); this.head = ball(S); this.helmet = ball(W); this.stripe = ball(J);
      this.sides = [-1, 1].map(s => ({ s, ua: limb(J), fa: limb(S), th: limb(B), sh: limb(S), shoe: limb(W), crank: limb(K), hand: ball(K) }));
      this.shadow = new T.Mesh(new T.CircleGeometry(1, 20), new T.MeshBasicMaterial({ color: 0x0b1418, transparent: true, opacity: .32, depthWrite: false }));
      this.shadow.scale.set(.42, .95, 1); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = .06; this.g.add(this.shadow);
      this.crankA = 0;
    }
    seg(m, a, b, r) { const d = b.clone().sub(a), l = d.length(); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(upV, d.divideScalar(l || 1)); m.scale.set(r * 2, l / 1.55, r * 2); }
    joint(a, b, l, dir) { const d = b.clone().sub(a), n = Math.min(d.length(), l * 1.995), h = Math.sqrt(l * l - n * n / 4), m = a.clone().addScaledVector(d, .5); d.normalize(); const k = dir.clone().addScaledVector(d, -dir.dot(d)).normalize(); return m.addScaledVector(k, h); }
    // crank: revolutions, right foot at the bottom when it is a whole number.
    set(p, crank, spin) {
      const hip = V(...at(...p.hip)), sx = p.sway[0] * U * 1.6, lean = p.lean + .16;
      const sh = hip.clone().add(V(sx, Math.cos(lean) * .5 + p.sway[1] * U, -Math.sin(lean) * .5));
      const dir = sh.clone().sub(hip).normalize();
      this.seg(this.torso, hip.clone().addScaledVector(dir, .02), sh, .125); this.torso.scale.x *= 1.25;
      this.hips.position.copy(hip); this.hips.scale.set(.17, .125, .14);
      const hd = sh.clone().addScaledVector(dir, .17).add(V(0, .07, -.02)); this.seg(this.neck, sh, hd, .05);
      this.head.position.copy(hd); this.head.scale.set(.092, .115, .105);
      this.helmet.position.copy(hd).add(V(0, .045, .025)); this.helmet.scale.set(.112, .09, .145); this.stripe.position.copy(hd).add(V(0, .058, .03)); this.stripe.scale.set(.035, .09, .142);
      const c = V(...at(52, 70)), A = crank * 2 * Math.PI;
      for (const q of this.sides) {
        const a = A + (q.s < 0 ? Math.PI : 0), ped = c.clone().add(V(q.s * .15, -Math.cos(a) * .18, -Math.sin(a) * -.18));
        const hj = hip.clone().add(V(q.s * .095, -.02, 0)), ank = ped.clone().add(V(0, .06, .05)), knee = this.joint(hj, ank, .475, V(q.s * .06, .35, -1));
        this.seg(q.th, hj, knee, .075); this.seg(q.sh, knee, ank, .05);
        this.seg(q.shoe, ped.clone().add(V(0, .025, .07)), ped.clone().add(V(0, .015, -.11)), .043);
        this.seg(q.crank, c.clone().add(V(q.s * .07, 0, 0)), ped.clone().add(V(-q.s * .06, 0, 0)), .02);
        const wide = p.splay * .07, sj = sh.clone().add(V(q.s * .17, -.03, 0)), hand = V(...at(74.5, 38, q.s * (.2 + wide)));
        const el = this.joint(sj, hand, .37, V(q.s * (.3 + p.splay * 1.6 + p.sag * .06), -1, .1));
        this.seg(q.ua, sj, el, .056); this.seg(q.fa, el, hand, .042); q.hand.position.copy(hand); q.hand.scale.setScalar(.05);
      }
      this.wheel.rotation.x = -spin; this.tilt.rotation.z = -p.tilt;
    }
  }

  // ---- Sky ---------------------------------------------------------------
  const DAY = [ // position, zenith, horizon, sun colour, hill tint, sky light, ground light, sky light power, sun power, sun height, stars
    [0, 0x0a2233, 0x24586a, 0xffc27a, 0x123344, 0x8fc4d8, 0x2a4a52, 1.25, .35, -.16, 1],
    [.26, 0x123a50, 0x8d6f78, 0xffb36b, 0x23465a, 0xa8bfd0, 0x4a4a55, 1.35, .55, -.09, .7],
    [.42, 0x245f7c, 0xf0825e, 0xffd08a, 0x3f5670, 0xf2c0ae, 0x6b5148, 1.5, 1.2, -.01, .15],
    [.6, 0x3f8fae, 0xffb765, 0xfff0bd, 0x6d7488, 0xffdcb4, 0x86684a, 1.7, 2, .085, 0],
    [.8, 0x4aa8cc, 0xffdf9e, 0xfffbe2, 0x7fa0ab, 0xe9f0ea, 0x8f845c, 1.9, 2.4, .2, 0],
    [1, 0x3fa3d8, 0xd9f0ee, 0xffffff, 0x7fb0bd, 0xe6f4fb, 0x90915f, 2, 2.6, .32, 0]];
  const skyMat = () => new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: Object.fromEntries(['top', 'hor', 'sunC', 'hill'].map(k => [k, { value: new T.Color() }]).concat([['sunY', { value: 0 }], ['stars', { value: 0 }], ['beat', { value: 0 }], ['time', { value: 0 }], ['pan', { value: 0 }]])),
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,hill;uniform float sunY,stars,beat,time,pan;
      float h(float x){return fract(sin(x*91.7)*4375.5);} float n(float x){float i=floor(x),f=fract(x);return mix(h(i),h(i+1.),f*f*(3.-2.*f));}
      float h2(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      void main(){vec3 v=normalize(d);float a=atan(v.x,-v.z),y=v.y;
        vec3 c=mix(hor,top,smoothstep(-.02,.55,y));
        vec2 g=vec2(a*42.,y*42.);vec2 gi=floor(g);float s=h2(gi);vec2 gp=fract(g)-.5-(vec2(h(s*7.),h(s*13.))-.5)*.7;
        c+=stars*step(.93,s)*smoothstep(.11,.0,length(gp))*(.5+.5*sin(time*2.+s*90.))*smoothstep(.02,.2,y);
        vec2 q=vec2(a+.17,y-sunY);float r=length(q);
        float low=smoothstep(-.14,.0,sunY);
        c=mix(c,sunC,low*.20*smoothstep(.62,.0,r));
        c=mix(c,mix(hor,sunC,.5),low*(1.-smoothstep(.232,.236,r+beat*-.012))*.35);
        c=mix(c,mix(hor,sunC,.75),low*(1.-smoothstep(.168,.172,r+beat*-.007))*.5);
        c=mix(c,sunC,(1.-smoothstep(.108,.111,r)));
        float cl=0.;for(float k=0.;k<3.;k++){float yc=.2+.085*k+.03*n(a*2.+k*9.),w=n(a*3.4+k*17.+time*.012);cl=max(cl,step(abs(y-yc),.013*smoothstep(.52,.8,w)*(1.+.6*n(a*19.+k))));}
        c=mix(c,mix(hor,vec3(1.,.97,.92),.45),cl*.6*(1.-stars*.85));
        float p=a+pan;
        float v1=.05+.21*exp(-pow(abs(p-.42)*2.6,1.35))+.045*n(p*7.)+.012*n(p*31.);
        float m1=step(y,v1);vec3 k1=mix(hor,hill,.45);float snow=step(.165+.02*n(p*60.),y)*m1;c=mix(c,mix(k1,mix(vec3(1.),sunC,.4),snow*.55),m1);
        float v2=.035+.085*n(p*4.3+9.)+.012*n(p*23.);c=mix(c,mix(hor,hill,.68),step(y,v2));
        float v3=.012+.05*n(p*6.1+31.);c=mix(c,mix(hor,hill,.86),step(y,v3));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });

  // ---- The stage ---------------------------------------------------------
  class World {
    constructor(canvas) {
      const R = this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.dpr = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(this.dpr);
      this.scene = new T.Scene(); this.scene.fog = new T.Fog(0xffffff, 40, 250);
      this.cam = new T.PerspectiveCamera(58, 1, .1, 900);
      this.sky = new T.Mesh(new T.SphereGeometry(400, 32, 20), skyMat()); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
      this.hemi = new T.HemisphereLight(0xffffff, 0x888888, 1); this.sun = new T.DirectionalLight(0xffffff, 1); this.sun.position.set(-6, 7, 2.2); this.scene.add(this.hemi, this.sun, this.sun.target);
      this.lamp = new T.PointLight(0xffe2a8, 0, 26, 1.4); this.scene.add(this.lamp);
      this.bobU = { value: 0 }; this.matLand = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      this.mats = {}; this.geos = {};
      for (const k in PROPS) {
        this.geos[k] = PROPS[k]().done();
        const m = k === 'windows' ? new T.MeshBasicMaterial({ vertexColors: true }) : new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
        if (BOB[k] || k === 'fence') m.onBeforeCompile = s => {
          // Only the white parts of a prop take its tint, so faces stay faces and balloons keep their stripes.
          s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
            #ifdef USE_INSTANCING_COLOR
            if (min(color.r, min(color.g, color.b)) < .98) vColor.xyz = color;
            #endif`);
          if (!BOB[k]) return;
          s.uniforms.uBob = this.bobU;
          s.vertexShader = 'uniform float uBob;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            { float ph = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 43758.5);
              float hop = abs(sin(3.14159 * (uBob + floor(ph * 2.) ))); ${k === 'fan' ? 'transformed.y += hop * ' + BOB[k].toFixed(2) + ';' : k === 'balloon' ? 'transformed.y += sin(uBob * .4 + ph * 6.) * 1.2;' : 'transformed.y *= 1. + (hop - .5) * ' + BOB[k].toFixed(2) + '; transformed.x += sin(3.14159 * uBob * .5 + ph * 2.) * .05 * position.y * .4;'} }`);
        };
        this.mats[k] = m;
      }
      this.group = null; this.day = 0; this.vec = V();
      this.initNotes(); this.initBits();
    }
    initNotes() {
      const s = new T.Shape(), w = .5, h = .42, r = .2;
      s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
      const g = new T.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2, curveSegments: 5 }); g.rotateX(-Math.PI / 2);
      this.pads = new T.InstancedMesh(g, new T.MeshBasicMaterial({ toneMapped: false }), 90); this.pads.frustumCulled = false;
      this.edge = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: 0x10181c }), 90); this.edge.frustumCulled = false;
      const bg = new T.BoxGeometry(1, .12, .5); this.bars = new T.InstancedMesh(bg, new T.MeshBasicMaterial({ color: 0xffffff }), 30); this.bars.frustumCulled = false;
      this.scene.add(this.edge, this.pads, this.bars);
      const ring = s.clone(); const hole = new T.Path(); const k = .8; hole.moveTo(-w * k, -h * k); hole.lineTo(-w * k, h * k); hole.lineTo(w * k, h * k); hole.lineTo(w * k, -h * k); ring.holes.push(hole);
      const rg = new T.ShapeGeometry(ring); rg.rotateX(-Math.PI / 2);
      this.targets = [-1, 1].map(() => { const m = new T.Mesh(rg, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, side: T.DoubleSide })); this.scene.add(m); return m; });
    }
    initBits() {
      const n = this.nb = 260; this.bits = Array.from({ length: n }, () => ({ p: V(0, -99, 0), v: V(), l: 0 })); this.bi = 0;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3).fill(-99), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3));
      this.pts = new T.Points(g, new T.PointsMaterial({ size: .17, vertexColors: true })); this.pts.frustumCulled = false; this.scene.add(this.pts);
    }
    burst(p, hex, n, up = 3) {
      const c = new T.Color(hex), a = this.pts.geometry.attributes.color;
      for (let i = 0; i < n; i++) { const b = this.bits[this.bi]; b.p.copy(p); b.v.set((Math.random() - .5) * 4, Math.random() * up + 1, -this.speedNow * (.7 + Math.random() * .5)); b.l = .5 + Math.random() * .4; a.setXYZ(this.bi, c.r, c.g, c.b); this.bi = (this.bi + 1) % this.nb; }
      a.needsUpdate = true;
    }
    resize(w, h) { this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.w = w; this.h = h; this.cam.updateProjectionMatrix(); }

    // Lay the road: one sample per eighth of a count.
    build(song) {
      if (this.group) { this.scene.remove(this.group); this.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) { o.geometry.dispose(); if (o.material.map) { o.material.map.dispose(); o.material.dispose(); } } }); }
      this.song = song; const g = this.group = new T.Group(); this.scene.add(g); this.chunks = [];
      const r = window.Routine.rng(window.Routine.hash(song.id) ^ 0xB1CEn), seed = this.seed = r.float() * 100, f = () => r.float();
      const N = this.N = Math.round((PRE + song.total + POST) / STEP) + 1, evs = song.routine.events, end = song.total;
      const spd = new Float32Array(N), slope = new Float32Array(N), snake = new Float32Array(N), coast = new Float32Array(N), forest = new Float32Array(N);
      let ei = 0; const ph = [f() * 6, f() * 6, f() * 6];
      this.kindAt = c => c >= end ? 'outro' : c < 0 ? 'intro' : window.Routine.covering(c, song.sections).type;
      for (let i = 0; i < N; i++) {
        const c = i * STEP - PRE; while (ei < evs.length - 1 && c >= evs[ei].end) ei++;
        const inside = c >= 0 && c < end, m = inside ? evs[ei].move : null, k = this.kindAt(c), n = m?.name ?? '';
        const climb = n.includes('Climb');
        spd[i] = !m ? (c < 0 ? 5.5 : 5) : m.cadence === 'sprint' ? 11.5 : m.cadence === 'grind' ? 4.6 : climb ? 5 : k === 'drop' ? 9 : k === 'chorus' ? 7.8 : k === 'breakdown' ? 5.8 : 6.6;
        slope[i] = m?.cadence === 'grind' ? .2 : climb ? .16 : m?.cadence === 'sprint' ? -.03 : k === 'drop' ? -.13 : n === 'Standing Run' ? .055 : k === 'breakdown' ? -.05 : k === 'outro' ? -.03 : .02 * Math.sin(c * .2 + ph[0]);
        snake[i] = n.startsWith('Corners') ? 1 : 0; coast[i] = k === 'drop' ? 1 : 0; forest[i] = k === 'preChorus' ? 1 : 0;
      }
      const blur = (a, w) => { const o = new Float32Array(N), k = Math.round(w / STEP); let s = 0, n = 0; for (let i = -k; i < N; i++) { if (i + k < N) { s += a[i + k]; n++; } if (i - k - 1 >= 0) { s -= a[i - k - 1]; n--; } if (i >= 0) o[i] = s / n; } return o; };
      const S = blur(spd, 3), L = blur(slope, 5), K = blur(snake, 2); this.coast = blur(coast, 6); this.forest = blur(forest, 4); this.spd = S;
      const X = this.X = new Float32Array(N), Y = this.Y = new Float32Array(N), Z = this.Z = new Float32Array(N);
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < N; i++) {
        const c = i * STEP - PRE, hd = (.3 * Math.sin(c * .052 + ph[1]) + .16 * Math.sin(c * .13 + ph[2])) * smooth(end + 20, end - 10, c) * (1 - .5 * K[i]) + .5 * K[i] * Math.sin(Math.PI * c / 8);
        X[i] = x; Y[i] = y; Z[i] = z; const d = S[i] * STEP; x += Math.sin(hd) * d; z -= Math.cos(hd) * d; y += L[i] * d;
      }
      // Jump blocks put real whoops in the road, on the same 8-4-2 ladder the rider jumps.
      for (const e of evs) if (e.move.name === 'Jumps') for (let c = e.start; c < e.end; c += STEP) {
        const m = c - e.start, cy = m < 8 ? 8 : 4, u = .5 - .5 * Math.cos(2 * Math.PI * mod(c, cy) / cy); Y[Math.round((c + PRE) / STEP)] += u * cy * .22;
      }
      this.z0 = Z[0]; this.z1 = Z[N - 1]; this.rows = Math.floor((this.z0 - this.z1) / ROW);
      let j = 0; const q = this.q = new Float32Array(this.rows + 1); // row → fractional sample
      for (let i = 0; i <= this.rows; i++) { const zz = this.z0 - i * ROW; while (j < N - 2 && Z[j + 1] > zz) j++; q[i] = clamp(j + (Z[j] - zz) / (Z[j] - Z[j + 1] || 1), 0, N - 1.001); }
      this.sea = 1e9; for (let i = 0; i < N; i++) if (coast[i]) this.sea = Math.min(this.sea, Y[i]); this.sea -= 11;
      this.land(g, f); this.arches(g); this.chalk(g); this.speedNow = 6;
    }
    sample(a, i) { const k = Math.floor(i), t = i - k; return a[k] + (a[Math.min(k + 1, this.N - 1)] - a[k]) * t; }
    idx(c) { return clamp((c + PRE) / STEP, 0, this.N - 1.01); }
    // A point on the road at count c, `lat` metres to the right of centre.
    road(c, lat = 0, out = V()) { const i = this.idx(c); return out.set(this.sample(this.X, i) + lat, this.sample(this.Y, i), this.sample(this.Z, i)); }
    frame(c) { const i = this.idx(c), a = Math.max(0, i - 4), b = Math.min(this.N - 1.01, i + 4), dx = this.sample(this.X, b) - this.sample(this.X, a), dy = this.sample(this.Y, b) - this.sample(this.Y, a), dz = this.sample(this.Z, b) - this.sample(this.Z, a); return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }; }
    height(row, off) {
      const rk = clamp(Math.floor(row), 0, this.rows - 1), i = mix(this.q[rk], this.q[rk + 1], clamp(row - rk)), z = this.z0 - row * ROW, a = Math.abs(off), Y = this.sample(this.Y, i), co = this.sample(this.coast, i), fo = this.sample(this.forest, i), s = this.seed;
      const hills = smooth(26, 120, a) * (6 + 34 * noise(z * .012 + s, off * .013 + s)) + smooth(7, 30, a) * (noise(z * .05 + s, off * .06) - .4) * 2.4 + fo * smooth(5, 22, a) * 5;
      let h = Y + hills * (1 - .3 * co);
      if (off > 0) h = mix(h, Math.min(Y - smooth(6, 22, off) * 30, h), co);
      return h + (a < HALF + .1 ? -.12 : a < 5 ? -.02 : 0);
    }
    land(g, f) {
      const OFF = [-170, -115, -78, -52, -36, -25, -17, -11, -7, -4.6, -HALF, HALF, 4.6, 7, 11, 17, 25, 36, 52, 78, 115, 170], per = 48;
      const G = { intro: [0x8f9a5a, 0x7d8b50], verse: [0xb59b6a, 0x8d9a58], preChorus: [0x54754a, 0x466a45], chorus: [0x8f8a3f, 0x7f9a4b], drop: [0xa9a066, 0x98a565], bridge: [0x9aa257, 0x7f9a50], breakdown: [0x86b15b, 0x75a353], outro: [0x93a85c, 0x7f9a50] };
      const CROP = { verse: [0x6f4fa3, 0x9a78cf], bridge: [0x3f7a3a, 0x68a04a], chorus: [0x5e8a34, 0xf2b91c] };
      const hi = [], X = i => this.sample(this.X, this.q[i]);
      for (let c0 = 0; c0 < this.rows; c0 += per) {
        const b = builder(), road = builder(), last = Math.min(c0 + per, this.rows), ch = new T.Group(), put = {}; ch.z0 = this.z0 - c0 * ROW; ch.z1 = this.z0 - last * ROW;
        const col = new T.Color(), c2 = new T.Color();
        const place = (k, row, off, s = 1, ry = 0, tint = null, dy = 0) => { const y = this.height(row, off) + dy; (put[k] ??= []).push([mix(X(Math.floor(row)), X(Math.min(Math.floor(row) + 1, this.rows)), row % 1) + off, y, this.z0 - row * ROW, s, ry, tint]); };
        for (let i = c0; i < last; i++) {
          hi[i] ??= OFF.map(o => this.height(i, o)); hi[i + 1] = OFF.map(o => this.height(i + 1, o));
          const z = this.z0 - i * ROW, z2 = z - ROW, xa = X(i), xb = X(i + 1), c = this.q[i] * STEP - PRE, kind = this.kindAt(c), pal = G[kind], co = this.sample(this.coast, this.q[i]);
          for (let k = 0; k < OFF.length - 1; k++) {
            if (OFF[k] === -HALF) continue;
            const o = (OFF[k] + OFF[k + 1]) / 2, a = Math.abs(o), patch = noise(Math.floor(z / 34) * 3.7 + this.seed, Math.floor(o / 30) * 2.1);
            col.set(pal[0]).lerp(c2.set(pal[1]), patch); if (a < 6) col.lerp(c2.set(0xc9b88a), .55); if (a > 40) col.lerp(c2.set(patch > .6 ? 0xd3b45c : 0x5e8a4e), .55); if (co > .3 && o > 6 && o < 30) col.lerp(c2.set(0xd8cdb4), .8);
            col.offsetHSL(0, 0, (h2(i, k) - .5) * .035);
            const h = col.getHex(), p = hi[i], n = hi[i + 1];
            b.quad([xa + OFF[k], p[k], z], [xa + OFF[k + 1], p[k + 1], z], [xb + OFF[k + 1], n[k + 1], z2], [xb + OFF[k], n[k], z2], h);
          }
          // Road surface with painted edges and a dashed centre line
          const ya = this.sample(this.Y, this.q[i]), yb = this.sample(this.Y, this.q[i + 1]);
          const strip = (l, rr, y, hex) => road.quad([xa + l, ya + y, z], [xa + rr, ya + y, z], [xb + rr, yb + y, z2], [xb + l, yb + y, z2], hex);
          strip(-HALF, HALF, 0, i % 2 ? 0x565d63 : 0x596066); strip(-HALF + .12, -HALF + .26, .012, 0xf3efe2); strip(HALF - .26, HALF - .12, .012, 0xf3efe2);
          // Crop rows
          const cr = CROP[kind];
          if (cr && kind === this.kindAt(this.q[i + 1] * STEP - PRE)) for (const s of [-1, 1]) for (let r = 0; r < 9; r++) {
            const o = s * (6.6 + r * 2.1), w = .62, t = kind === 'bridge' ? 1.15 : kind === 'chorus' ? .85 : .72, p = this.height(i, o), n = this.height(i + 1, o);
            const L = [xa + o - w, p, z], R = [xa + o + w, p, z], M = [xa + o, p + t, z], L2 = [xb + o - w, n, z2], R2 = [xb + o + w, n, z2], M2 = [xb + o, n + t, z2];
            b.quad(L, M, M2, L2, cr[1]).quad(M, R, R2, M2, cr[0]);
          }
          if (i % 4 === 0) { place('post', i, -4.1); place('post', i, 4.1); }
          const s = f() < .5 ? -1 : 1, crowd = (n, dens) => { for (const q of [-1, 1]) for (let e = 0; e < n; e++) if (f() < dens && !(q > 0 && co > .5 && e > 1)) place('fan', i + f(), q * (4.6 + e * .75 + f() * .5), .9 + f() * .25, q > 0 ? -1.5 : 1.5, TINTS[Math.floor(f() * 7)]); };
          const wall = (n, p, near, far, k, lo, up) => { for (let e = 0; e < n; e++) if (f() < p) { const q = f() < .5 ? -1 : 1, o = near + f() * (far - near); if (!(q > 0 && co > .3)) place(k, i + f(), q * o, lo + f() * (up - lo), f() * 6); } };
          if (kind === 'intro' || kind === 'outro') {
            if (i % 5 === 0) for (const q of [-1, 1]) if (f() < .75) { const o = 10.5 + f() * 5, ry = q > 0 ? -1.57 : 1.57, sc = .85 + f() * .4; place('house', i, q * o, sc, ry); put.windows ??= []; put.windows.push([...put.house[put.house.length - 1]]); }
            wall(1, .3, 6, 9, 'cypress', .7, 1.1); if (kind === 'outro') { crowd(3, .75); if (i % 3 === 0) place('flag', i, s * 4.4, 1, s > 0 ? 3.1 : 0, TINTS[Math.floor(f() * 7)]); } else crowd(1, .05);
            if (kind === 'outro') { place('fence', i, -3.75, 1, 1.57, TINTS[i % 2 ? 1 : 2]); place('fence', i, 3.75, 1, 1.57, TINTS[i % 2 ? 1 : 2]); }
          }
          if (kind === 'verse') { if (i % 7 === 0) wall(1, .8, 27, 34, 'cypress', .9, 1.4); if (f() < .035) { const q = f() < .5 ? -1 : 1; place('house', i, q * 34, 1.1, f() * 6); } }
          if (kind === 'preChorus') { wall(4, .75, 6, 30, 'pine', .8, 1.5); wall(1, .2, 5, 9, 'rock', .4, 1); }
          if (kind === 'chorus') { for (const q of [-1, 1]) for (let r = 0; r < 4; r++) place('sunflower', i + f(), q * (6.6 + r * 2.1), 1 + f() * .4, (f() - .5) * .8); crowd(2, .4); if (f() < .08) place('flag', i, s * 5, 1.1, s > 0 ? 3.1 : 0, TINTS[Math.floor(f() * 7)]); wall(1, .06, 30, 50, 'plane', 1, 1.5); }
          if (kind === 'drop') { crowd(3, .72); if (i % 4 === 1) place('flag', i, s * 4.4, 1.15, s > 0 ? 3.1 : 0, TINTS[Math.floor(f() * 7)]); wall(1, .4, 9, 30, 'rock', .7, 2.4); wall(1, .25, 12, 34, 'pine', .7, 1.1); }
          if (kind === 'bridge') { if (i % 4 === 0) { place('plane', i, -5.6, 1, f() * 6); place('plane', i, 5.6, 1, f() * 6); } crowd(1, .06); }
          if (kind === 'breakdown') { wall(1, .3, 7, 26, 'sheep', .9, 1.25); wall(1, .07, 14, 40, 'plane', .9, 1.4); if (i % 16 === 3) { const q = f() < .5 ? -1 : 1; place('balloon', i, q * (24 + f() * 45), .9 + f() * .9, f() * 6, TINTS[Math.floor(f() * 7)], 13 + f() * 22); } }
          if (i % 34 === 17 && kind !== 'breakdown' && f() < .5) place('balloon', i, (f() < .5 ? -1 : 1) * (60 + f() * 60), 1.4, f() * 6, TINTS[Math.floor(f() * 7)], 25 + f() * 25);
        }
        ch.add(new T.Mesh(b.done(), this.matLand), new T.Mesh(road.done(), this.matLand));
        const M = new T.Matrix4(), Q = new T.Quaternion(), tint = new T.Color();
        for (const k in put) {
          const im = new T.InstancedMesh(this.geos[k], this.mats[k], put[k].length); im.frustumCulled = false;
          put[k].forEach(([x, y, z, s, ry, t], n) => { M.compose(V(x, y, z), Q.setFromAxisAngle(upV, ry), V(s, s, s)); im.setMatrixAt(n, M); if (t !== null && t !== undefined) im.setColorAt(n, tint.set(t)); else if (put[k].some(e => e[5] != null)) im.setColorAt(n, tint.set(0xffffff)); });
          if (k === 'windows') (ch.lit = im); ch.add(im);
        }
        g.add(ch); this.chunks.push(ch); hi[c0] = undefined;
      }
      if (this.sea < 1e8) { const w = new T.Mesh(new T.PlaneGeometry(1400, 5000), this.water ??= new T.MeshLambertMaterial({ color: 0x3f9fb8 })); w.rotation.x = -Math.PI / 2; w.position.set(720, this.sea, 0); w.isSea = true; this.seaMesh = w; g.add(w); } else this.seaMesh = null;
    }
    label(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
    arches(g) {
      const NAMES = { intro: 'Start', verse: 'Verse', preChorus: 'Build', chorus: 'Chorus', drop: 'The drop', bridge: 'Bridge', breakdown: 'Breakdown', outro: 'Final stretch' };
      const TONE = { chorus: ['#e2432f', '#fff'], drop: ['#e2432f', '#fff'], preChorus: ['#ffd21f', '#14181a'], outro: ['#ffd21f', '#14181a'] };
      const pts = [[-3.9, 0], [-3.95, 3], [-3.5, 4.35], [-2.2, 4.9], [2.2, 4.9], [3.5, 4.35], [3.95, 3], [3.9, 0]].map(p => V(p[0], p[1], 0)), tube = new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, 'catmullrom', .35), 36, .42, 10);
      for (const [c, text, tone] of [...this.song.sections.map(s => [s.start, NAMES[s.type], TONE[s.type] ?? ['#f6f2e6', '#14181a']]), [this.song.total, 'Finish', ['#14181a', '#ffd21f']]]) {
        const a = new T.Group(), map = this.label(1024, 176, x => { x.fillStyle = tone[0]; x.fillRect(0, 0, 1024, 176); x.fillStyle = tone[1]; x.font = '800 150px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 94); });
        a.add(new T.Mesh(tube.clone(), new T.MeshLambertMaterial({ color: tone[0] })));
        const p = new T.Mesh(new T.PlaneGeometry(5.6, .96), new T.MeshBasicMaterial({ map })); p.position.set(0, 4.86, .45); a.add(p);
        this.road(c, 0, a.position); a.rotation.y = this.frame(c).yaw; a.isArch = true; g.add(a);
      }
      tube.dispose();
    }
    // Cues are chalked on the tarmac, the way fans do it on the Tour.
    chalk(g) {
      const put = (c, text, len = 13, hex = '#fffdf2') => {
        const rows = 10, i0 = this.idx(c), z0 = this.sample(this.Z, i0), P = [], UV = [], I = [];
        let i = i0; for (let k = 0; k <= rows; k++) {
          const z = z0 - k / rows * len; while (i < this.N - 2 && this.sample(this.Z, i) > z) i += .25;
          const x = this.sample(this.X, i), y = this.sample(this.Y, i) + .035; P.push(x - 2.5, y, z, x + 2.5, y, z); UV.push(0, k / rows, 1, k / rows); if (k) { const n = k * 2; I.push(n - 2, n - 1, n, n, n - 1, n + 1); }
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
        const lines = text.split('\n'), map = this.label(512, 512, x => {
          x.fillStyle = hex; x.textAlign = 'center'; x.textBaseline = 'middle'; const lh = 512 / lines.length;
          lines.forEach((l, k) => { x.save(); x.font = '800 200px "Barlow Condensed", "Arial Narrow", sans-serif'; const w = x.measureText(l).width; x.translate(256 + (h2(k, c) - .5) * 8, lh * (k + .55)); x.rotate((h2(c, k) - .5) * .05); x.scale(Math.min(490 / w, 2.2), lh / 185); x.fillText(l, 0, 0); x.restore(); });
          x.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 900; k++) { x.globalAlpha = .5 * h2(k, 3); x.fillRect(h2(k, 1) * 512, h2(k, 2) * 512, 1 + h2(k, 4) * 5, 1 + h2(k, 5) * 3); }
        });
        const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map, transparent: true, opacity: .82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.renderOrder = 1; g.add(m);
      };
      const short = n => n.replace(' / Cross-Ups', '').replace('Handlebar ', '').replace('64-Count Combo', '64-count combo').replace(' + ', ' +\n').toUpperCase();
      put(1, 'FIND\nTHE BEAT', 15);
      let prev = 'Seated Flat';
      for (const e of this.song.routine.events) {
        if (e.move.name !== prev && e.start > 0) put(e.start - 8, short(e.move.name).replace(/ (?=[A-Z])/, '\n') + '\nIN 8', 16);
        if (e.cues.some(q => q.type === 'leadLegSwitch')) put(e.start + 1.4, 'SWITCH\nLEGS', 12, '#ffd21f');
        prev = e.move.name;
      }
      put(this.song.total - 14, 'ALLEZ\nALLEZ', 14);
    }

    setDay(p) {
      let i = 0; while (i < DAY.length - 2 && p > DAY[i + 1][0]) i++;
      const a = DAY[i], b = DAY[i + 1], t = clamp((p - a[0]) / (b[0] - a[0])), u = this.sky.material.uniforms, C = (o, k) => o.set(a[k]).lerp(this.tc.set(b[k]), t); this.tc ??= new T.Color();
      C(u.top.value, 1); C(u.hor.value, 2); C(u.sunC.value, 3); C(u.hill.value, 4); u.sunY.value = mix(a[9], b[9], t); u.stars.value = mix(a[10], b[10], t);
      C(this.hemi.color, 5); C(this.hemi.groundColor, 6); this.hemi.intensity = 1.35 * mix(a[7], b[7], t); this.sun.intensity = 1.5 * mix(a[8], b[8], t); C(this.sun.color, 3);
      this.scene.fog.color.copy(u.hor.value).lerp(u.hill.value, .3); this.lamp.intensity = 34 * smooth(.45, .15, p); this.night = u.stars.value; this.renderer.setClearColor(this.scene.fog.color);
    }
    // c: count under the bike. view: {pull, side, fov, shake}
    render(c, dt, time, view) {
      const cam = this.cam, tall = this.w < this.h, u = this.sky.material.uniforms, i = this.idx(c); this.speedNow = this.sample(this.spd, i) / (this.song.spb || .5);
      const bike = this.road(c, 0, this.vec), back = view.back, cz = bike.z + back; let k = i; while (k > 1 && this.sample(this.Z, k) < cz) k -= .5;
      const ry = Math.max(this.sample(this.Y, k), bike.y - 1.2), want = V(mix(bike.x, this.sample(this.X, k), .6) + view.side, ry + view.up, cz);
      this.camY = this.camY == null || view.cut ? want.y : mix(this.camY, want.y, 1 - Math.exp(-dt * 6)); want.y = Math.max(this.camY, ry + .9); cam.position.copy(want);
      const look = this.road(c + view.ahead, 0, V()); look.y = mix(look.y, bike.y, .45) + view.lookUp; look.x = mix(look.x, bike.x, .4) + view.lookX; cam.up.set(Math.sin(view.roll), Math.cos(view.roll), 0); cam.lookAt(look);
      const fov = view.fov + (tall ? 14 : 0); if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
      if (view.shift !== this.shift || this.sw !== this.w || this.sh !== this.h) { this.shift = view.shift; this.sw = this.w; this.sh = this.h; const [sx, sy] = view.shift; cam.setViewOffset(this.w, this.h, sx * this.w, sy * this.h, this.w, this.h); }
      this.sky.position.copy(cam.position); u.time.value = time; u.beat.value = view.kick; u.pan.value = c * .0006; this.bobU.value = c;
      for (const ch of this.chunks) { ch.visible = ch.z1 < cam.position.z + 8 && ch.z0 > cam.position.z - 262; if (ch.lit) ch.lit.visible = this.night > .12; }
      for (const o of this.group.children) if (o.isArch) o.visible = o.position.z < cam.position.z + 2 && o.position.z > cam.position.z - 260;
      if (this.seaMesh) { this.seaMesh.position.z = bike.z; const near = this.sample(this.coast, this.idx(c + 22)) + this.sample(this.coast, this.idx(c)) > .02; this.seaMesh.visible = near; this.seaMesh.position.x = bike.x + 716; }
      this.lamp.position.set(bike.x, bike.y + 1.5, bike.z - 4);
      const pa = this.pts.geometry.attributes.position; for (let n = 0; n < this.nb; n++) { const b = this.bits[n]; if (b.l > 0) { b.l -= dt; b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); if (b.l <= 0) b.p.y = -999; } pa.setXYZ(n, b.p.x, b.p.y, b.p.z); } pa.needsUpdate = true;
      this.renderer.render(this.scene, cam);
    }
  }
  return { World, Rider, pose, mod, mix, clamp, smooth, V };
})();
