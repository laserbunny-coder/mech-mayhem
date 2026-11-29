// Mech Mayhem: arena battle, AI pilots, weapons and HUD
(function (MG) {
  'use strict';
  const T = THREE;
  const PI = Math.PI;
  const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $ = id => document.getElementById(id);

  // shared controls state, filled in by ui.js
  MG.input = { mx: 0, mz: 0, lookX: 0, lookY: 0, fire1: false, fire2: false, boost: false, jump: false, saw: false, lock: false, super: false, build: false, buildNext: false, attach: false };

  // ---------- tiny synth for sound effects ----------
  const Sfx = {
    on: true, ctx: null, last: {},
    init() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC();
        const len = this.ctx.sampleRate * 0.6; this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { this.ctx = null; }
    },
    play(kind, vol) {
      if (!this.on || !this.ctx || vol < 0.02) return;
      const now = this.ctx.currentTime; if (this.last[kind] && now - this.last[kind] < 0.05) return; this.last[kind] = now;
      const P = { bullet: [1800, 0.07, 0.25], scatter: [900, 0.16, 0.5], beam: [3200, 0.06, 0.12], rocket: [500, 0.3, 0.35], shell: [260, 0.35, 0.8], plasma: [700, 0.3, 0.4], rail: [2400, 0.5, 0.7], boom: [140, 0.7, 0.9], hit: [1200, 0.05, 0.2], flame: [520, 0.16, 0.16], saw: [3400, 0.1, 0.16], grind: [1500, 0.12, 0.3], step: [150, 0.16, 0.7], tick: [700, 0.06, 0.3], tread: [260, 0.1, 0.4] }[kind];
      if (!P) return;
      const src = this.ctx.createBufferSource(); src.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = kind === 'boom' || kind === 'shell' || kind === 'step' || kind === 'tread' ? 'lowpass' : 'bandpass'; f.frequency.setValueAtTime(P[0], now); f.frequency.exponentialRampToValueAtTime(Math.max(60, P[0] * 0.3), now + P[1]);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(P[2] * vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + P[1]);
      src.connect(f); f.connect(g); g.connect(this.ctx.destination); src.start(now); src.stop(now + P[1] + 0.02);
    }
  };
  // Battle music, a faint crowd and a siren, all synthesised so there is nothing to download.
  // The music is kept well under the guns: slow war drums, a low string pulse, held chords and a brass line in D minor.
  Object.assign(Sfx, {
    mOn: false, mNext: 0, mStep: 0, mg: null, cg: null, E: 0.27, eg: null,
    startMusic(crowd) {
      const c = this.ctx; if (!c) return;
      if (!this.mg) {
        this.mg = c.createGain(); this.mg.gain.value = 0; this.mg.connect(c.destination);
        // crowd: band-passed noise that swells and fades like distant shouting
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 1.4;
        this.cg = c.createGain(); this.cg.gain.value = 0; src.connect(f); f.connect(this.cg); this.cg.connect(this.mg); src.start();
      }
      this.mOn = true; this.crowd = !!crowd; this.mNext = c.currentTime + 0.15; this.mStep = 0;
    },
    stopMusic() { this.mOn = false; if (this.mg) this.mg.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25); if (this.eg) this.eg.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); },
    // your own engine: a low hum that rises as you move. level is 0 to 1.
    hum(level, on) {
      const c = this.ctx; if (!c) return;
      if (!this.eg) {
        this.eg = c.createGain(); this.eg.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.connect(this.eg); this.eg.connect(c.destination);
        this.eo = [c.createOscillator(), c.createOscillator()]; this.eo[0].type = 'sawtooth'; this.eo[1].type = 'square'; this.eo.forEach(o => { o.connect(f); o.start(); });
      }
      const fq = 44 + 30 * level; this.eo[0].frequency.setTargetAtTime(fq, c.currentTime, 0.15); this.eo[1].frequency.setTargetAtTime(fq * 2.01, c.currentTime, 0.15);
      this.eg.gain.setTargetAtTime(this.on && on ? 0.03 + 0.035 * level : 0, c.currentTime, 0.12);
    },
    note(type, freq, t, dur, vol, cut, att) {
      const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cut;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (att || 0.02)); g.gain.setTargetAtTime(0.0001, t + dur * 0.7, dur * 0.18);
      o.connect(f); f.connect(g); g.connect(this.mg); o.start(t); o.stop(t + dur + 0.4);
    },
    drum(t, f0, vol, len) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.42, t + len);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(this.mg); o.start(t); o.stop(t + len + 0.05);
    },
    hit(t, type, freq, vol, len) {
      const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = this.noise; src.loop = true;
      f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(f); f.connect(g); g.connect(this.mg); src.start(t); src.stop(t + len + 0.05);
    },
    sched(step, t) {
      const E = this.E, bar = Math.floor(step / 8), k = step % 8, ch = bar % 4, pass = Math.floor(bar / 4), build = pass % 4;   // every fourth pass drops back so the next one lands harder
      const ROOT = [73.42, 58.27, 87.31, 65.41][ch], MIN = ch === 0, third = MIN ? 1.1892 : 1.2599;            // Dm, Bb, F, C
      const quiet = build === 3;
      // war drums: big hits with a skin slap on top, a driving pattern, and a roll into each new phrase
      if (k === 0 || k === 3 || k === 6 || (k === 5 && !quiet)) { const big = k === 0; this.drum(t, big ? 78 : 66, big ? 0.75 : 0.45, big ? 0.55 : 0.36); this.hit(t, 'lowpass', 400, big ? 0.3 : 0.16, 0.12); }
      if (!quiet && (k === 2 || k === 4 || k === 7)) this.drum(t, 132, 0.2, 0.18);
      if (k === 4 && !quiet) this.hit(t, 'bandpass', 1900, 0.13, 0.2);
      if (ch === 3 && k >= 4) { this.drum(t, 96 + (k - 4) * 14, 0.3 + (k - 4) * 0.08, 0.22); this.drum(t + E / 2, 100 + (k - 4) * 14, 0.24 + (k - 4) * 0.08, 0.2); }
      if (ch === 0 && k === 0) { this.hit(t, 'highpass', 5200, quiet ? 0.05 : 0.12, 2.2); this.drum(t, 52, 0.8, 1.1); }
      // marching strings: short stabs that climb through the chord
      const OST = [1, 1, 1.4983, 1, 2, 1, 1.4983, third][k];
      this.note('sawtooth', ROOT * 4 * OST, t, E * 0.55, quiet ? 0.035 : 0.06, 2000, 0.008); this.note('sawtooth', ROOT * 2 * OST * 1.004, t, E * 0.55, quiet ? 0.035 : 0.055, 1300, 0.008);
      if (k === 0) {
        // bass and a wide chord, like low brass under a choir
        this.note('sawtooth', ROOT, t, E * 8.2, 0.16, 300, 0.05); this.note('sine', ROOT / 2, t, E * 8.2, 0.2, 200, 0.05);
        [ROOT * 4, ROOT * 4 * third, ROOT * 4 * 1.4983, ROOT * 8, ROOT * 8 * third, ROOT * 8 * 1.4983].forEach((fq, i) => { this.note(i < 3 ? 'sawtooth' : 'triangle', fq * (i % 2 ? 1.004 : 0.996), t, E * 8.4, quiet ? 0.022 : i < 3 ? 0.04 : 0.05, i < 3 ? 1200 : 2600, 0.3); });
      }
      // the horn tune: two long notes a bar in octaves, with a second line joining above it on later passes
      if ((k === 0 || k === 4) && !quiet) {
        const A = [[587.33, 698.46], [698.46, 587.33], [880, 698.46], [783.99, 659.25]], B = [[880, 698.46], [932.33, 1174.66], [1046.5, 880], [783.99, 1046.5]];
        const fq = (build === 1 ? B : A)[ch][k / 4]; this.note('sawtooth', fq / 2, t, E * 3.9, 0.085, 1900, 0.07); this.note('sawtooth', fq / 4, t, E * 3.9, 0.07, 1100, 0.07); this.note('square', fq / 4 * 1.4983, t, E * 3.9, 0.02, 900, 0.07);
        if (build === 2) this.note('triangle', B[ch][k / 4], t, E * 3.9, 0.05, 3000, 0.1);
      }
    },
    // call every frame; live is false while paused or in a menu
    tick(live) {
      const c = this.ctx; if (!c || !this.mg || !this.mOn) return;
      this.mg.gain.setTargetAtTime(this.on ? (live ? 0.6 : 0.18) : 0, c.currentTime, 0.3);
      if (this.mNext < c.currentTime - 1) this.mNext = c.currentTime + 0.05;   // tab was asleep
      while (this.mNext < c.currentTime + 0.3) { this.sched(this.mStep++, this.mNext); this.mNext += this.E; }
      if (!live && this.eg) this.eg.gain.setTargetAtTime(0, c.currentTime, 0.1);
      // the crowd murmur drifts, with a far-off shout now and then
      if (this.crowd && live) {
        if (Math.random() < 0.02) this.cg.gain.setTargetAtTime(0.012 + Math.random() * 0.035, c.currentTime, 0.6);
        if (Math.random() < 0.004) { const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime, f0 = 260 + Math.random() * 260; o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (0.75 + Math.random() * 0.5), t + 0.35); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 500; f.Q.value = 3; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.4); o.connect(f); f.connect(g); g.connect(this.mg); o.start(t); o.stop(t + 0.45); }
      } else if (this.cg) this.cg.gain.setTargetAtTime(0, c.currentTime, 0.3);
    },
    // a warning siren when a building starts to go
    siren(vol) {
      const c = this.ctx; if (!this.on || !c || vol < 0.03) return; const now = c.currentTime; if (this.last.siren && now - this.last.siren < 3) return; this.last.siren = now;
      const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle';
      for (let i = 0; i <= 6; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 930 : 620, now + i * 0.45);
      g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.06 * vol, now + 0.15); g.gain.setValueAtTime(0.06 * vol, now + 2.3); g.gain.linearRampToValueAtTime(0.0001, now + 2.7);
      o.connect(g); g.connect(c.destination); o.start(now); o.stop(now + 2.8);
    }
  });
  MG.Sfx = Sfx;

  const TEAM_COL = [0x35c8ff, 0xff4a3a];
  const SHOT_COL = [0xffd27a, 0xff6a5a];

  MG.Battle = function (engine, save, onEnd, opts) {
    // opts.mode: 'free' (team battle), 'boss' (five small mechs against one giant) or 'campaign' (opts.level describes the fight)
    opts = opts || {};
    const gm = opts.mode || 'free', L = opts.level || null, GIANT = 2.2;
    const bossTeam = gm === 'boss' ? (opts.playerBoss ? 0 : 1) : (L && L.boss ? 1 : -1);
    let bossDown = false;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(58, engine.w / engine.h, 0.5, 2000);
    const city = MG.buildCity(scene, engine, (L && L.map) || save.map);
    const fx = MG.FX(scene);
    const cols = city.colliders;
    const input = MG.input;
    const teamSize = engine.touch ? 3 : 4;
    const units = [], shots = [];
    let time = 0, timeLeft = (L && L.time) || 300, over = false, hudT = 0, shake = 0, hitMark = 0;
    const score = [0, 0];
    let camYaw = 0, camPitch = -0.08;
    const tier = L ? clamp(L.tier, 1, 3) : Math.min(3, Math.floor(save.wins / 2));
    // difficulty changes how good and how well equipped the red team is, how hard it hits you, and what a battle pays
    const DIFF = { easy: { tier: -1, skill: -0.2, dmg: 0.7, pay: 0.8 }, normal: { tier: 0, skill: 0, dmg: 1, pay: 1 }, hard: { tier: 1, skill: 0.18, dmg: 1.3, pay: 1.35 } }[L ? 'level' : save.difficulty] || { tier: 0, skill: L ? L.skill || 0 : 0, dmg: L ? L.dmg || 1 : 1, pay: 1 };
    const eTier = L ? L.tier : clamp(tier + DIFF.tier, 0, 3);

    // ---------- shared shot visuals ----------
    const tracerG = new T.BoxGeometry(0.16, 0.16, 5);
    const ballG = new T.SphereGeometry(0.5, 10, 8);
    const rocketG = new T.CylinderGeometry(0.16, 0.16, 1.6, 6); rocketG.rotateX(PI / 2);
    const tracerM = SHOT_COL.map(c => new T.MeshBasicMaterial({ color: c, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
    const shellM = new T.MeshBasicMaterial({ color: 0x333333 });
    const plasmaM = [new T.MeshBasicMaterial({ color: 0x7dffb0 }), new T.MeshBasicMaterial({ color: 0xff7ad0 })];
    const rocketM = new T.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0.2, roughness: 0.5 });
    // a proper rocket: white body, red nose cone, four red tail fins. It points along +Z.
    const rocketRed = new T.MeshStandardMaterial({ color: 0xd8201a, emissive: 0x5a0a06, roughness: 0.5 });
    const noseG = new T.ConeGeometry(0.17, 0.5, 8); noseG.rotateX(PI / 2);
    const finShape = new T.Shape(); finShape.moveTo(0, 0); finShape.lineTo(0.34, -0.12); finShape.lineTo(0.34, -0.42); finShape.lineTo(0, -0.42); finShape.closePath();
    const finG = new T.ExtrudeGeometry(finShape, { depth: 0.04, bevelEnabled: false }); finG.translate(0.14, 0, -0.02); finG.rotateX(PI / 2); finG.rotateZ(PI / 2);
    function makeRocket() {
      const g = new T.Group(); g.add(new T.Mesh(rocketG, rocketM));
      const nose = new T.Mesh(noseG, rocketRed); nose.position.z = 1.05; g.add(nose);
      for (let i = 0; i < 4; i++) { const f = new T.Mesh(finG, rocketRed); f.rotation.z = i * PI / 2; f.position.z = -0.38; g.add(f); }
      return g;
    }
    const barBg = new T.SpriteMaterial({ color: 0x000000, opacity: 0.55, transparent: true, depthTest: false });
    const barFg = TEAM_COL.map(c => new T.SpriteMaterial({ color: c, depthTest: false }));

    // ---------- units ----------
    function spawnPoint(team, idx) {
      const xs = city.spawnX;
      return new T.Vector3(xs[idx % xs.length], 0, (team === 0 ? -1 : 1) * (city.half - 16));
    }
    function makeUnit(team, idx, isPlayer, giant) {
      const lo = isPlayer ? (giant && opts.giantLoadout) || save.loadout : MG.randomLoadout(team === 0 ? Math.max(1, tier) : eTier);
      if (giant && !isPlayer) {
        // a computer giant: heavy frame and a gun in all five places
        const big = ['maul', 'swarm', 'vulcan', 'nova', 'scatter', 'hornet', 'lance'], pk = () => big[Math.floor(Math.random() * big.length)];
        lo.legs = ['bulwark', 'crawler', 'arachnid'][Math.floor(Math.random() * 3)]; lo.torso = Math.random() < 0.5 ? 'citadel' : 'vanguard';
        lo.armL = pk(); lo.armR = pk(); lo.shL = pk(); lo.shR = pk(); lo.head = pk(); lo.mod1 = lo.mod2 = null; lo.mounts = {};
      }
      if (!isPlayer) lo.paint = team === 0 ? [1, 3, 7][idx % 3] : [0, 5, 2][idx % 3];
      const src = isPlayer ? save : { custom: [] };
      const mech = MG.buildMech(lo, src, { team: TEAM_COL[team], unique: true, giant: giant ? GIANT : 0 });
      scene.add(mech.root);
      let st = mech.stats;
      // a giant is slow and steady whatever it carries, and has many times the armor
      if (giant) st = Object.assign({}, st, { speed: 10, turn: 1.7, hp: Math.round(st.hp * 4 + 4000 * ((L && L.boss && L.boss.hp) || opts.bossHp || 12)) });
      const u = {
        team, idx, isPlayer, mech, stats: st, rig: MG.CATALOG[lo.legs].rig, giant: !!giant, name: isPlayer ? 'You' : giant ? (L && L.boss && L.boss.name) || opts.bossName || 'The Giant' : MG.CALLSIGNS[(team * 8 + idx) % MG.CALLSIGNS.length],
        pos: spawnPoint(team, idx), vel: new T.Vector3(), vy: 0, yaw: team === 0 ? 0 : PI, pitch: 0, legsYaw: 0,
        hp: st.hp, maxHp: st.hp, shield: st.shield, maxShield: st.shield, lastHit: -99, alive: true, respawnT: 0,
        heat: 0, heatShown: 0, burnT: -9, boostT: 0, boostCd: 0, fuel: 1, onGround: true, kills: 0, deaths: 0, dmg: 0, aim: new T.Vector3(), collided: false,
        hasBoost: st.mods.filter(m => m === 'booster').length, hasJump: st.mods.filter(m => m === 'jumpjets').length, hasRepair: st.mods.filter(m => m === 'repair').length, hasSaw: st.mods.filter(m => m === 'sawarm').length, hasLock: st.mods.filter(m => m === 'targeter').length, sawOn: false, bricks: 0, attach: null, sup: { uses: giant ? 3 : isPlayer ? 2 : 1, cool: 0, at: 300 - (40 + Math.random() * 200), left: 0, t: 0, hatchT: 0, beamT: 0, prev: false },
        ai: isPlayer ? null : { target: null, think: Math.random(), strafe: Math.random() > 0.5 ? 1 : -1, strafeT: 2, node: null, prev: null, err: new T.Vector3(), errT: 0, stuckT: 0, lastPos: new T.Vector3(), avoidT: 0, range: 90, skill: 0.5 + (team === 1 ? eTier * 0.12 + DIFF.skill : tier * 0.12) + Math.random() * 0.15 }
      };
      if (u.ai) {
        const rs = st.weapons.map(w => w.def.range); u.ai.range = clamp((rs.reduce((a, b) => a + b, 0) / Math.max(1, rs.length)) * 0.4, 35, 150);
        if (u.hasSaw) u.ai.range = 12; // saw pilots want to be in your face
        u.barBg = new T.Sprite(barBg); u.barFg = new T.Sprite(barFg[team]); u.barFg.center.set(0, 0.5);
        u.barBg.renderOrder = 10; u.barFg.renderOrder = 11; scene.add(u.barBg); scene.add(u.barFg);
      }
      mech.root.position.copy(u.pos); mech.root.rotation.y = u.yaw;
      units.push(u); return u;
    }
    let sizeA = teamSize, sizeB = teamSize;
    if (gm === 'boss') { sizeA = opts.playerBoss ? 1 : 5; sizeB = opts.playerBoss ? 5 : 1; }
    if (L) { sizeA = 1 + L.allies; sizeB = Math.min(L.foes, engine.touch ? 4 : 9) + (L.boss ? 1 : 0); }
    const player = makeUnit(0, 0, true, bossTeam === 0);
    for (let i = 1; i < sizeA; i++) makeUnit(0, i, false, false);
    for (let i = 0; i < sizeB; i++) makeUnit(1, i, false, bossTeam === 1 && i === 0);
    const giantUnit = units.find(u => u.giant) || null;
    camYaw = player.yaw;

    const centerOf = (u, out) => out.set(u.pos.x, u.pos.y + u.mech.topY * 0.6, u.pos.z);

    // ---------- hit tests ----------
    const c1 = new T.Vector3(), c2 = new T.Vector3(), tv = new T.Vector3(), tv2 = new T.Vector3(), tv3 = new T.Vector3();
    function raySphere(o, d, c, r) {
      const lx = c.x - o.x, ly = c.y - o.y, lz = c.z - o.z; const tca = lx * d.x + ly * d.y + lz * d.z; if (tca < 0) return -1;
      const d2 = lx * lx + ly * ly + lz * lz - tca * tca; if (d2 > r * r) return -1; return tca - Math.sqrt(r * r - d2);
    }
    // nearest thing along a ray: an enemy of `team` or the scenery
    function rayHit(o, d, maxDist, team) {
      let best = MG.segBoxes(cols, o.x, o.y, o.z, d.x * maxDist, d.y * maxDist, d.z * maxDist) * maxDist, unit = null, box = MG.lastBox;
      for (const u of units) {
        if (!u.alive || u.team === team) continue;
        c1.set(u.pos.x, u.pos.y + 2.6, u.pos.z); c2.set(u.pos.x, u.pos.y + u.mech.topY - 1.9, u.pos.z);
        let t = raySphere(o, d, c1, u.mech.radius * 0.8); const t2 = raySphere(o, d, c2, u.mech.radius * 0.95);
        if (t < 0 || (t2 >= 0 && t2 < t)) t = t2;
        if (t >= 0 && t < best) { best = t; unit = u; box = null; }
      }
      // things built from bricks can be shot too: the other side's turrets, vehicles, drones and posts, and their mines
      let st = null, mine = null;
      for (const s of structs) {
        if (s.team === team) continue;
        if (s.mines) { for (const mn of s.mines) { c1.set(mn.x, 0.4, mn.z); const t = raySphere(o, d, c1, 1.5); if (t >= 0 && t < best) { best = t; unit = null; box = null; st = s; mine = mn; } } }
        else if (s.r) { c1.set(s.g.position.x, s.g.position.y + s.cy, s.g.position.z); const t = raySphere(o, d, c1, s.r); if (t >= 0 && t < best) { best = t; unit = null; box = null; st = s; mine = null; } }
      }
      return { t: best, unit, hit: best < maxDist, box, st, mine };
    }

    // ---------- damage ----------
    function feed(text, cls) {
      const f = $('feed'); const d = document.createElement('div'); d.textContent = text; d.className = cls || ''; f.prepend(d);
      while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => d.remove(), 6000);
    }
    // the closer the shooter, the harder the hit: far is normal, medium is stronger, point blank is brutal
    const NEAR = 40, MID = 110, rangeMul = d => d < NEAR ? 2 : d < MID ? 1.5 : 1;
    function damage(u, amt, from, raw, kind) {
      if (!u.alive || over) return;
      // armor plates of the right metal take the edge off lasers, fire or explosions
      if (kind && u.stats.traits && u.stats.traits[kind]) amt *= 1 - u.stats.traits[kind];
      if (u.attach && from && from !== u && amt < 1e5) {
        // behind a wall with the guns through it: anything coming from the far side lands on the wall instead
        const a = u.attach; if ((from.pos.x - a.cx) * a.nx + (from.pos.z - a.cz) * a.nz > 0) { hurtStruct(a.st, amt); return; }
      }
      const mul = from && !raw ? (u.giant ? 1 : rangeMul(from.pos.distanceTo(u.pos))) : 0;   // a giant is too big for close range to count extra
      if (mul) amt *= mul;
      if (from && from.team === 1 && u.team === 0 && raw !== 'crush') amt *= DIFF.dmg;
      if (from && from.giant && !raw) amt *= 1.5;   // a giant's guns are giant too
      if (from && from !== u && amt < u.hp + u.shield) {
        // armor facing the attacker takes the edge off the hit
        const a = wrap(Math.atan2(from.pos.x - u.pos.x, from.pos.z - u.pos.z) - u.yaw), r = u.stats.resist;
        amt *= 1 - Math.min(0.6, Math.abs(a) < PI / 4 ? r.front : Math.abs(a) > PI * 0.75 ? r.back : a > 0 ? r.left : r.right);
      }
      u.lastHit = time;
      if (from) { from.dmg += amt; if (from.isPlayer) { hitMark = 0.15; if (u !== from) { const n = u.dn || (u.dn = { a: 0, t: 0, m: 0 }); if (n.a <= 0) n.t = 0.2; n.a += Math.min(amt, u.hp + u.shield); n.m = mul; } } }
      if (u.isPlayer) shake = Math.min(1, shake + amt / 250);
      if (u.shield > 0) { const s = Math.min(u.shield, amt); u.shield -= s; amt -= s; }
      u.hp -= amt;
      if (u.hp <= 0) {
        u.hp = 0; u.alive = false; u.respawnT = gm === 'boss' ? 8 : 5; u.deaths++; u.mech.root.visible = false;
        if (u.barBg) { u.barBg.visible = false; u.barFg.visible = false; }
        fx.explosion(centerOf(u, tv), 9); fx.explosion(tv.set(u.pos.x, u.pos.y + 2, u.pos.z), 6);
        Sfx.play('boom', clamp(1.4 - u.pos.distanceTo(player.pos) / 300, 0, 1));
        u.streak = 0; if (u.giant) bossDown = true;
        if (from) {
          from.kills++; if (gm !== 'capture') score[from.team]++; feed(from.name + ' destroyed ' + u.name, from.team === 0 ? 'ally' : 'enemy');
          // three kills without being destroyed earns one more super attack
          from.streak = (from.streak || 0) + 1; from.best = Math.max(from.best || 0, from.streak);
          if (from.streak % 3 === 0 && from.sup) { from.sup.uses++; from.sup.at = 999; feed(from.name + (from.isPlayer ? ' are' : ' is') + ' on a kill streak: extra super', from.team === 0 ? 'ally' : 'enemy'); if (from.isPlayer) Sfx.play('beam', 0.9); }
        }
      }
    }
    function hitStruct(h, dmg, from) { if (h.mine) { if (!h.mine.fuse) h.mine.fuse = 0.01; } else hurtStruct(h.st, dmg, from); }
    function blast(p, radius, dmg, from, direct, raw, chain) {
      for (let i = structs.length - 1; i >= 0; i--) {
        const s = structs[i];
        // an explosion sets off the other side's mines, and a mine going up sets off every mine beside it
        if (s.mines) { if (p.y < radius + 2 && (chain || s.team !== from.team)) for (const mn of s.mines) if (!mn.fuse && Math.hypot(mn.x - p.x, mn.z - p.z) < radius + 1) mn.fuse = 0.1 + Math.random() * 0.12; }
        else if (s.r && s.team !== from.team) { const d = tv.set(s.g.position.x, s.g.position.y + s.cy, s.g.position.z).distanceTo(p) - s.r; if (d < radius) hurtStruct(s, dmg * clamp(1 - d / radius, 0.2, 1), from); }
      }
      for (const u of units) {
        if (!u.alive || u.team === from.team) continue;
        if (u === direct) { damage(u, dmg, from, raw, 'blast'); continue; }
        const d = centerOf(u, tv).distanceTo(p) - u.mech.radius * 0.7;
        if (d < radius) damage(u, dmg * clamp(1 - d / radius, 0.2, 1) * 0.7, from, raw, 'blast');
      }
      city.traffic.hitPoint(p.x, p.y, p.z, radius, carBoom);
      fx.explosion(p, radius * 0.75); Sfx.play('boom', clamp(1 - p.distanceTo(camera.position) / 260, 0, 1) * 0.7);
    }

    // enough damage to a building brings it down on whatever is beside it
    function hitBuilding(box, dmg, u, at) {
      if (box && box.wall) { hurtStruct(box.wall, dmg); return; }
      if (!box || !box.b) return;
      if (at) city.demolition.scar(box.b, box, at.x, at.y, at.z, dmg, fx);
      if (city.demolition.hit(box.b, dmg, u.pos.x, u.pos.z, u)) feed(u.name + ' brought down a building', u.team === 0 ? 'ally' : 'enemy');
    }
    function crushUnder(b) {
      const z = b.zone;
      for (const u of units) {
        if (!u.alive || u.pos.y > 14 || u.pos.x < z.minX || u.pos.x > z.maxX || u.pos.z < z.minZ || u.pos.z > z.maxZ) continue;
        // only an enemy caught underneath scores for whoever felled it
        const by = b.by && b.by.team !== u.team ? b.by : null;
        u.shield = 0; damage(u, u.giant ? 3000 : u.hp + 1, by, 'crush');   // a building hurts a giant but cannot flatten it
        if (!by) feed(u.name + (u.isPlayer ? ' were' : ' was') + ' crushed by a building', u.team === 0 ? 'enemy' : 'ally');
      }
      city.traffic.hitPoint((z.minX + z.maxX) / 2, 0, (z.minZ + z.maxZ) / 2, Math.max(z.maxX - z.minX, z.maxZ - z.minZ) / 2, null);
    }
    function rumble(b, stage) {
      const d = Math.hypot(b.cx - player.pos.x, b.cz - player.pos.z);
      Sfx.play('boom', clamp(1.5 - d / 300, 0.15, 1)); if (stage === 1) Sfx.siren(clamp(1.3 - d / 260, 0, 1)); if (stage === 2) Sfx.play('shell', clamp(1.5 - d / 300, 0.1, 1));
      shake = Math.min(1.5, shake + clamp(1.2 - d / 160, 0, 1.2));
    }

    // cars are scenery: they pop when shot or flatten when stepped on
    const carPos = new T.Vector3(), carFires = [];
    function updateCarFires(dt) {
      for (let i = carFires.length - 1; i >= 0; i--) {
        const f = carFires[i]; f.t -= dt; if (f.t <= 0) { carFires.splice(i, 1); continue; }
        if (Math.random() < dt * 16) { tv.set(f.x + (Math.random() - 0.5) * 1.6, 1 + Math.random(), f.z + (Math.random() - 0.5) * 1.6); tv2.set(0, 5 + Math.random() * 3, 0); fx.spawn(tv, Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, 1.6 + Math.random() * 1.2, 0.4, { vel: tv2, grow: -1.5 }); }
        if (Math.random() < dt * 5) { tv.set(f.x, 2.2, f.z); tv2.set((Math.random() - 0.5) * 2, 5, (Math.random() - 0.5) * 2); fx.spawn(tv, 0x1f1d1b, 2.4, 1.8, { vel: tv2, grow: 4, smoke: true, alpha: 0.6 }); }
      }
    }
    function carBoom(x, z, flat) {
      carPos.set(x, 1, z); const vol = clamp(1 - carPos.distanceTo(camera.position) / 200, 0, 1);
      if (flat) { fx.spark(carPos, 0xffd9a0, 5); fx.smoke(carPos, 2.5, 0x666666); Sfx.play('scatter', vol * 0.7); }
      else {
        // the tank goes up: a big fireball, a second one rolling upward, sparks, and the wreck burns for a while
        fx.explosion(carPos, 6); fx.spark(carPos, 0xffd27a, 10); carPos.y = 4; fx.explosion(carPos, 3.5); carPos.y = 1;
        carFires.push({ x, z, t: 3.5 + Math.random() * 2 }); if (carFires.length > 14) carFires.shift();
        if (vol > 0.5) shake = Math.min(0.6, shake + 0.1); Sfx.play('boom', vol * 0.75);
      }
    }

    // ---------- weapons ----------
    const dir = new T.Vector3(), muz = new T.Vector3();
    function shotDir(u, w, spread) {
      u.mech.weapons.length; // (keeps the model's world matrix use explicit)
      muz.copy(w.muzzles[w.mi % w.muzzles.length]); w.mi++; w.pivot.localToWorld(muz);
      dir.copy(u.aim).sub(muz); const len = dir.length() || 1; dir.multiplyScalar(1 / len);
      let yawD = Math.atan2(dir.x, dir.z), pit = Math.asin(clamp(dir.y, -1, 1));
      yawD = u.yaw + clamp(wrap(yawD - u.yaw), -0.55, 0.55); pit = clamp(pit, Math.max(-1.54, u.pitch - 0.14), Math.min(1.1, u.pitch + 0.14));   // shots leave along the barrels, which take a moment to swing up or down
      if (spread) { yawD += (Math.random() - 0.5) * 2 * spread; pit += (Math.random() - 0.5) * 2 * spread; }
      dir.set(Math.sin(yawD) * Math.cos(pit), Math.sin(pit), Math.cos(yawD) * Math.cos(pit));
    }
    function addShot(u, w, mesh, extra) {
      mesh.position.copy(muz); mesh.lookAt(tv.copy(muz).add(dir)); scene.add(mesh);
      shots.push(Object.assign({ mesh, pos: muz.clone(), vel: dir.clone().multiplyScalar(w.def.speed), life: w.def.range / w.def.speed, owner: u, def: w.def, g: 0, trail: 0, pass: u.attach ? u.attach.col : null }, extra || {}));
    }
    // rockets seek: lock the enemy closest to where the shooter is aiming
    function seekTarget(u, d) {
      if (u.ai) return u.ai.target;
      let best = 0.9, pick = null;
      for (const e of units) {
        if (!e.alive || e.team === u.team) continue;
        centerOf(e, tv3).sub(muz); const dist = tv3.length(); if (dist > d.range * 1.3) continue;
        const dot = tv3.multiplyScalar(1 / dist).dot(dir); if (dot > best) { best = dot; pick = e; }
      }
      return pick;
    }
    function launch(u, w) {
      const d = w.def, vol = clamp(1 - u.pos.distanceTo(player.pos) / 240, 0, 1) * (u.isPlayer ? 1 : 0.6);
      w.kick = d.fire === 'beam' ? 0.25 : 1;
      if (d.fire === 'beam' || d.fire === 'rail') {
        shotDir(u, w, 0);
        const h = rayHit(muz, dir, d.range, u.team); const end = tv2.copy(muz).addScaledVector(dir, h.t);
        if (d.fire === 'rail') { fx.beam(muz, end, 0xbfe9ff, 0.7, 0.45); fx.beam(muz, end, 0x4aa8ff, 1.6, 0.25); fx.muzzle(muz, 0xbfe9ff, 9); }
        else fx.beam(muz, end, u.team === 0 ? 0x6affc0 : 0xff5a8a, 0.22, 0.08);
        city.traffic.hitSegment(muz, end, carBoom); if (!h.unit) hitBuilding(h.box, d.dmg, u, end);
        if (h.st) { hitStruct(h, d.dmg, u); fx.spark(end, 0xffe0a0, 2); }
        if (h.unit) { damage(h.unit, d.dmg, u, false, 'beam'); fx.spark(end, 0xffe0a0, d.fire === 'rail' ? 10 : 1); }
        else if (h.hit && d.fire === 'rail') fx.explosion(end, 2.5);
        Sfx.play(d.fire, vol); return;
      }
      if (d.fire === 'scatter') {
        for (let i = 0; i < d.pellets; i++) { w.mi = 0; shotDir(u, w, d.spread); addShot(u, w, new T.Mesh(tracerG, tracerM[u.team])); }
        fx.muzzle(muz, 0xffd27a, 6); Sfx.play('scatter', vol); return;
      }
      shotDir(u, w, d.spread);
      if (d.fire === 'bullet') { addShot(u, w, new T.Mesh(tracerG, tracerM[u.team])); if (!d.gatling || (w.mi & 1)) fx.muzzle(muz, 0xffd27a, d.gatling ? 2.6 : 3.5); }
      else if (d.fire === 'shell') { const m = new T.Mesh(ballG, shellM); m.scale.setScalar(0.7); addShot(u, w, m, { g: 9 }); fx.muzzle(muz, 0xffc070, 9); fx.smoke(muz, 3); }
      else if (d.fire === 'plasma') { const m = new T.Mesh(ballG, plasmaM[u.team]); m.scale.setScalar(1.5); addShot(u, w, m, { glow: u.team === 0 ? 0x4dff9a : 0xff5ac0 }); fx.muzzle(muz, 0x9dffc8, 6); }
      else if (d.fire === 'rocket') { addShot(u, w, makeRocket(), { smoke: true, target: seekTarget(u, d) }); fx.muzzle(muz, 0xffb060, 4); }
      Sfx.play(d.fire, vol);
    }
    // Grapple claw: shoot a claw on a cable. If it bites an enemy it drags that mech in and crushes it until it lets go.
    function grapple(u, w, dt, want) {
      const d = w.def, g = w.grab;
      if (g) {
        const e = g.e;
        if (!e.alive || time > g.until || u.stunT > 0) { w.grab = null; w.cd = d.interval; return; }
        muz.copy(w.muzzles[0]); w.pivot.localToWorld(muz); centerOf(e, tv2);
        fx.beam(muz, tv2, 0xc8d2dc, 0.28, 0.05);
        const dx = u.pos.x - e.pos.x, dz = u.pos.z - e.pos.z, dist = Math.hypot(dx, dz), stop = u.mech.radius + e.mech.radius + 2;
        // a giant is too heavy to drag
        if (dist > stop && !e.giant) { const st = Math.min(dist - stop, d.pull * dt); detach(e); e.pos.x += dx / dist * st; e.pos.z += dz / dist * st; collide(e); }
        if (Math.random() < dt * 8) fx.spark(tv2, 0xffe0a0, 1);
        w.kick = 0.3; damage(e, d.dmg * dt, u, 'grip'); return;
      }
      if (!want || w.cd > 0) return;
      shotDir(u, w, 0); const h = rayHit(muz, dir, d.range, u.team), end = tv2.copy(muz).addScaledVector(dir, h.t);
      fx.beam(muz, end, 0xc8d2dc, 0.28, 0.16); fx.spark(end, 0xffe0a0, 3); w.kick = 1;
      Sfx.play('scatter', clamp(1 - u.pos.distanceTo(player.pos) / 240, 0, 1) * (u.isPlayer ? 1 : 0.6));
      if (h.unit) { w.grab = { e: h.unit, until: time + d.hold }; w.cd = 0; u.grabs = (u.grabs || 0) + 1; if (h.unit.isPlayer) feed(u.name + ' has you in a grapple claw', 'enemy'); }
      else { w.cd = 1.2; if (h.st) hitStruct(h, 40, u); }
    }
    // Hammer arm: a swing at anything within reach, otherwise a throw in a high arc. A thrown hit stuns.
    const hamHead = new T.BoxGeometry(2.3, 1.3, 1.3), hamShaft = new T.CylinderGeometry(0.2, 0.2, 3.2, 6); hamShaft.rotateX(PI / 2);
    function hammerHit(u, d, h, p, thrown) {
      const near = clamp(1 - p.distanceTo(player.pos) / 220, 0, 1);
      if (h.unit) {
        const e = h.unit; damage(e, d.dmg, u);
        // only a throw stuns, giants shrug it off, and nobody can be stunned again straight away
        if (thrown && e.alive && !e.giant && time > (e.stunFree || 0)) { e.stunT = d.stun; e.stunFree = time + d.stun + 4; u.stuns = (u.stuns || 0) + 1; if (e.isPlayer) feed('Stunned. Your guns are down for ' + d.stun + ' seconds', 'enemy'); else if (u.isPlayer) feed('You stunned ' + e.name, 'ally'); }
        fx.spark(p, 0xfff0a0, 8);
      } else if (h.st) hitStruct(h, d.dmg * 2, u);
      else if (h.hit) { hitBuilding(h.box, d.dmg * d.bld, u, p); fx.explosion(p, 2.4); fx.smoke(p, 4, 0x8a8a8a); }
      Sfx.play('shell', near); if (near > 0.75) shake = Math.min(1, shake + 0.35);
    }
    function hammer(u, w) {
      const d = w.def; shotDir(u, w, 0); w.kick = 1.6;
      const h = rayHit(muz, dir, 11, u.team);
      if (h.hit) { hammerHit(u, d, h, tv2.copy(muz).addScaledVector(dir, h.t).clone(), false); return; }
      // loft the throw so it comes down about where the thrower is aiming
      const dist = Math.min(d.range, muz.distanceTo(u.aim)), loft = 0.5 * Math.asin(Math.min(1, d.g * dist / (d.speed * d.speed)));
      const yawD = Math.atan2(dir.x, dir.z), pit = Math.min(1.2, Math.asin(clamp(dir.y, -1, 1)) + loft);
      dir.set(Math.sin(yawD) * Math.cos(pit), Math.sin(pit), Math.cos(yawD) * Math.cos(pit));
      const m = new T.Group(); m.add(new T.Mesh(hamShaft, shellM)); const hd = new T.Mesh(hamHead, u.mech.mats.paint2); hd.position.z = 1.9; m.add(hd);
      addShot(u, w, m, { g: d.g, hammer: true, life: 5 });
      Sfx.play('scatter', clamp(1 - u.pos.distanceTo(player.pos) / 240, 0, 1) * 0.7);
    }
    // Flamethrower: a continuous stream. Anything in the stream heats up, and damage scales smoothly with heat.
    function flame(u, w, dt) {
      const d = w.def; shotDir(u, w, 0.02);
      const len = Math.min(d.range, MG.segBoxes(cols, muz.x, muz.y, muz.z, dir.x * d.range, dir.y * d.range, dir.z * d.range) * d.range);
      const life = Math.max(0.08, len / 150);
      for (let i = 0; i < 2; i++) {
        tv2.copy(dir).multiplyScalar(150); tv2.x += (Math.random() - 0.5) * 22; tv2.y += (Math.random() - 0.5) * 16 + 5; tv2.z += (Math.random() - 0.5) * 22;
        fx.spawn(muz, Math.random() < 0.3 ? 0xfff0a0 : Math.random() < 0.5 ? 0xff9a1e : 0xff5a10, 1.2 + Math.random(), life, { vel: tv2, grow: 17, alpha: 0.6 });
      }
      if (Math.random() < dt * 10) fx.smoke(tv2.copy(muz).addScaledVector(dir, len * (0.6 + Math.random() * 0.4)), 5, 0x2a2a2a);
      for (const e of units) {
        if (!e.alive || e.team === u.team) continue;
        centerOf(e, tv3).sub(muz); const along = tv3.dot(dir); if (along < 0 || along > len + e.mech.radius) continue;
        // inside the widening cone of fire?
        const off = Math.sqrt(Math.max(0, tv3.lengthSq() - along * along)); if (off > e.mech.radius + along * 0.14) continue;
        if (e.burnT !== time) e.heat = Math.min(1, e.heat + dt / 1.5); e.burnT = time; // two flamers on one target do not heat it faster
        damage(e, d.dmg * e.heat * dt, u, false, 'fire');
      }
      tv2.copy(muz).addScaledVector(dir, len); city.traffic.hitSegment(muz, tv2, carBoom);
      w.kick = 0.15; Sfx.play('flame', clamp(1 - u.pos.distanceTo(player.pos) / 200, 0, 1) * (u.isPlayer ? 1 : 0.6));
    }
    // Super attack: charges over roughly half a battle (faster if you deal damage). What it is depends on the body:
    // Scout fires a giant laser out of its window, Vanguard opens its chest plates on a swarm of missiles,
    // Citadel launches one huge warhead. Super damage ignores the range bonus.
    const SUPER = {
      n: 24, cool: 20,
      rocket: { fire: 'rocket', dmg: 200, splash: 8, speed: 78, range: 620 },
      missile: { fire: 'rocket', dmg: 3000, splash: 26, speed: 52, range: 900 },
      beam: { time: 2.6, dps: 1100, range: 420, half: 1.3 }
    };
    const supW = { muzzles: [new T.Vector3()], mi: 0, pivot: null, def: null };
    const SUP_FEED = { rockets: ' unleashed a missile storm', missile: ' launched a warhead', beam: ' fired a mega laser' };
    function updateSuper(u, dt, want) {
      const sp = u.sup, kind = u.mech.sup.kind, node = u.mech.sup.node, idle = sp.hatchT <= 0;
      sp.cool -= dt;
      // no charging: the player carries two per battle, AI pilots one, with a short wait between uses
      if (want && sp.uses > 0 && sp.cool <= 0 && idle && (u.isPlayer || timeLeft < sp.at)) {
        sp.uses--; sp.cool = SUPER.cool; sp.t = 0.5; feed(u.name + SUP_FEED[kind], u.team === 0 ? 'ally' : 'enemy');
        Sfx.play('shell', clamp(1.3 - u.pos.distanceTo(player.pos) / 300, 0, 1));
        if (kind === 'rockets') { sp.left = SUPER.n; sp.hatchT = 0.5 + SUPER.n * 0.075 + 0.5; }
        else if (kind === 'missile') { sp.left = 1; sp.hatchT = 1.6; }
        else { sp.beamT = SUPER.beam.time; sp.hatchT = 0.5 + SUPER.beam.time; }
      }
      if (sp.hatchT <= 0) return;
      sp.hatchT -= dt; sp.t -= dt; if (sp.t > 0) return;
      const vol = clamp(1 - u.pos.distanceTo(player.pos) / 260, 0, 1) * (u.isPlayer ? 1 : 0.7);
      if (kind === 'beam') {
        if (sp.beamT <= 0) return; sp.beamT -= dt;
        // a beam as wide as the cockpit window, straight down the line of aim, burning everything it crosses
        supW.pivot = node; supW.muzzles[0].set(0, 0, 0); shotDir(u, supW, 0);
        const B = SUPER.beam, len = Math.min(B.range, MG.segBoxes(cols, muz.x, muz.y, muz.z, dir.x * B.range, dir.y * B.range, dir.z * B.range) * B.range), box = MG.lastBox;
        if (len < B.range) hitBuilding(box, 1500 * dt, u, tv.copy(muz).addScaledVector(dir, len));
        for (const e of units) {
          if (!e.alive || e.team === u.team) continue;
          centerOf(e, tv3).sub(muz); const along = tv3.dot(dir); if (along < 0 || along > len + e.mech.radius) continue;
          if (Math.sqrt(Math.max(0, tv3.lengthSq() - along * along)) < e.mech.radius + B.half) damage(e, B.dps * dt, u, true);
        }
        const end = tv2.copy(muz).addScaledVector(dir, len), col = u.team === 0 ? 0x66e0ff : 0xff5a6e, fl = 0.85 + Math.random() * 0.3;
        fx.beam(muz, end, col, B.half * 1.3 * fl, 0.07); fx.beam(muz, end, 0xffffff, B.half * 0.55 * fl, 0.07);
        fx.muzzle(muz, col, 7); fx.spark(end, 0xffe0a0, 2); if (Math.random() < dt * 12) fx.explosion(end, 2.5);
        city.traffic.hitSegment(muz, end, carBoom);
        Sfx.play('beam', vol); Sfx.play('flame', vol); if (u.isPlayer) shake = Math.min(0.5, shake + dt * 3);
        return;
      }
      if (sp.left <= 0) return;
      const targets = units.filter(e => e.alive && e.team !== u.team && e.pos.distanceTo(u.pos) < 480).sort((a, b) => a.pos.distanceTo(u.pos) - b.pos.distanceTo(u.pos));
      if (kind === 'missile') {
        sp.left = 0; muz.set(0, 0, 0.6); node.localToWorld(muz);
        dir.set(Math.sin(u.yaw) * 0.8, 0.6, Math.cos(u.yaw) * 0.8).normalize(); supW.def = SUPER.missile;
        // it goes for what you are locked onto or aiming at; the AI sends it at its current target
        const tg = u.ai ? u.ai.target : (lockT || seekTarget(u, SUPER.missile) || targets[0] || null);
        addShot(u, supW, makeRocket(), { smoke: true, target: tg, turn: 2.2, raw: true });
        shots[shots.length - 1].mesh.scale.setScalar(5);
        fx.muzzle(muz, 0xffb060, 14); fx.smoke(muz, 6); Sfx.play('boom', vol); if (u.isPlayer) shake = Math.min(1, shake + 0.6);
        return;
      }
      sp.t = 0.075; const i = SUPER.n - sp.left; sp.left--;
      muz.set(((i % 4) - 1.5) * 0.5, i % 2 ? 0.27 : -0.27, 0.4); node.localToWorld(muz);
      const side = ((i % 3) - 1) * 0.35 + (Math.random() - 0.5) * 0.3;
      dir.set(Math.sin(u.yaw) * 0.55 + Math.cos(u.yaw) * side, 0.75 + Math.random() * 0.25, Math.cos(u.yaw) * 0.55 - Math.sin(u.yaw) * side).normalize(); supW.def = SUPER.rocket;
      addShot(u, supW, makeRocket(), { smoke: true, target: targets.length ? targets[i % targets.length] : null, turn: 4.2, raw: true });
      shots[shots.length - 1].mesh.scale.setScalar(1.5);
      fx.muzzle(muz, 0xffb060, 6); Sfx.play('rocket', vol); if (u.isPlayer) shake = Math.min(0.6, shake + 0.12);
    }
    // ---------- building with bricks ----------
    // Fallen buildings leave bricks in their rubble. Any mech that walks over it collects them and can spend them on builds.
    const BUILD_IDS = ['b_wall', 'b_turret', 'b_drone', 'b_repair', 'b_mines', 'b_buggy', 'b_tank'];
    const BUILDS = BUILD_IDS.filter(id => save.owned.includes(id)).map(id => MG.CATALOG[id]);
    const MIN_BRICKS = Math.min.apply(null, BUILDS.map(d => d.bricks).concat(1e9));
    const AI_SETS = [['b_wall'], ['b_wall', 'b_turret', 'b_buggy'], ['b_wall', 'b_turret', 'b_mines', 'b_repair', 'b_buggy'], BUILD_IDS].map(a => a.map(id => MG.CATALOG[id]));
    // ---------- capture mode: five beacons ----------
    // Stand in a beacon's circle with no enemy in it and the ring ticks round to your colour. Holding three or more scores.
    const beacons = [], BR = 15, capPts = [0, 0], CAP_GOAL = 100;
    if (gm === 'capture') {
      const segG = new T.BoxGeometry(2.6, 0.5, 1.1), pilG = new T.CylinderGeometry(0.9, 0.9, 90, 8, 1, true), grey = 0x7d8790, kind = city.map;
      const dark = new T.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.6, metalness: 0.5 });
      city.beacons.forEach((p, n) => {
        const g = new T.Group(); g.position.set(p[0], 0, p[1]); scene.add(g);
        const segs = [];
        for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, m = new T.Mesh(segG, new T.MeshBasicMaterial({ color: grey })); m.position.set(Math.sin(a) * BR, 0.3, Math.cos(a) * BR); m.rotation.y = a; g.add(m); segs.push(m); }
        const pm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
        const pil = new T.Mesh(pilG, pm); pil.position.y = 45; g.add(pil);
        // something to fight over that suits the place: a radio mast in the city, a parked bomber on the carrier, a laser cannon on the ship
        const prop = new T.Group(); g.add(prop);
        const lamp = new T.MeshBasicMaterial({ color: 0xffffff });
        if (kind === 'carrier') {
          const sh = new T.Shape(); sh.moveTo(0, 9); sh.lineTo(13, -4); sh.lineTo(9, -6); sh.lineTo(4.5, -3.5); sh.lineTo(0, -6); sh.lineTo(-4.5, -3.5); sh.lineTo(-9, -6); sh.lineTo(-13, -4); sh.closePath();
          const wing = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: false }), dark); wing.rotation.x = -PI / 2; wing.position.y = 0.5; prop.add(wing);
          const hump = new T.Mesh(new T.SphereGeometry(1, 10, 8), dark); hump.scale.set(2.2, 0.9, 4.2); hump.position.set(0, 1.3, -1); prop.add(hump);
          const l = new T.Mesh(new T.BoxGeometry(1.2, 0.3, 1.2), lamp); l.position.set(0, 2.2, -1); prop.add(l);
          prop.rotation.y = n * 1.3;
        } else if (kind === 'ship') {
          const base = new T.Mesh(new T.CylinderGeometry(2.6, 3.4, 2.4, 10), dark); base.position.y = 1.2; prop.add(base);
          const barrel = new T.Mesh(new T.CylinderGeometry(0.7, 1.0, 11, 8), dark); barrel.position.y = 7; prop.add(barrel);
          for (let i = 0; i < 3; i++) { const r = new T.Mesh(new T.TorusGeometry(1.5, 0.22, 6, 18), lamp); r.rotation.x = PI / 2; r.position.y = 5 + i * 2.6; prop.add(r); }
        } else {
          const mast = new T.Mesh(new T.CylinderGeometry(0.35, 0.8, 26, 6), dark); mast.position.y = 13; prop.add(mast);
          for (let i = 0; i < 3; i++) { const d = new T.Mesh(new T.CylinderGeometry(1.6, 0.4, 0.8, 10), dark); d.rotation.z = PI / 2; d.rotation.y = i * 2.1; d.position.set(Math.cos(i * 2.1) * 1.2, 15 + i * 3.5, -Math.sin(i * 2.1) * 1.2); prop.add(d); }
          const l = new T.Mesh(new T.SphereGeometry(0.9, 8, 6), lamp); l.position.y = 26.6; prop.add(l);
        }
        beacons.push({ x: p[0], z: p[1], cap: 0, owner: -1, segs, pm, lamp, shown: -99, name: 'Beacon ' + 'ABCDE'[n] });
      });
    }
    function updateBeacons(dt) {
      const held = [0, 0];
      for (const b of beacons) {
        let n0 = 0, n1 = 0;
        for (const u of units) if (u.alive && u.pos.y < 12 && Math.hypot(u.pos.x - b.x, u.pos.z - b.z) < BR) { if (u.team === 0) n0++; else n1++; }
        const rate = n => dt / 5 * (1 + 0.35 * (Math.min(n, 3) - 1));
        if (n0 && !n1) b.cap = Math.min(1, b.cap + rate(n0)); else if (n1 && !n0) b.cap = Math.max(-1, b.cap - rate(n1));
        else if (!n0 && !n1) { const rest = b.owner === 0 ? 1 : b.owner === 1 ? -1 : 0; b.cap += clamp(rest - b.cap, -dt / 12, dt / 12); }   // left alone it settles back
        const was = b.owner;
        if (b.cap >= 1) b.owner = 0; else if (b.cap <= -1) b.owner = 1; else if ((b.owner === 0 && b.cap <= 0) || (b.owner === 1 && b.cap >= 0)) b.owner = -1;
        if (b.owner !== was) {
          if (b.owner >= 0) { feed((b.owner === 0 ? 'Blue' : 'Red') + ' team captured ' + b.name, b.owner === 0 ? 'ally' : 'enemy'); Sfx.play('beam', b.owner === 0 ? 0.8 : 0.5); }
          else feed(b.name + ' was knocked back to neutral', was === 0 ? 'enemy' : 'ally');
          const c = b.owner < 0 ? 0xffffff : TEAM_COL[b.owner]; b.pm.color.setHex(c); b.lamp.color.setHex(c);
        }
        // the ring ticks round in the colour of whoever is taking it
        const lit = Math.round(Math.abs(b.cap) * 28) * (b.cap < 0 ? -1 : 1);
        if (lit !== b.shown) { b.shown = lit; const col = TEAM_COL[lit < 0 ? 1 : 0], n = Math.abs(lit); b.segs.forEach((m, i) => { m.material.color.setHex(i < n ? col : 0x7d8790); m.position.y = i < n ? 0.5 : 0.3; }); }
        if (b.owner >= 0) held[b.owner]++;
      }
      // three or more beacons score, and every extra one scores faster
      for (let t = 0; t < 2; t++) if (held[t] >= 3) { capPts[t] += dt * (held[t] - 2); score[t] = Math.min(CAP_GOAL, Math.floor(capPts[t])); }
      return held;
    }
    const bDots = $('beacons'); bDots.hidden = !beacons.length; bDots.innerHTML = beacons.map(() => '<i></i>').join('');
    const structs = [], LIMIT = { b_wall: 3, b_turret: 2, b_drone: 1, b_repair: 1, b_mines: 4, b_buggy: 1, b_tank: 1 };
    const brickM = new T.MeshStandardMaterial({ color: 0x8a5a44, roughness: 0.95 }), mortarM = new T.MeshStandardMaterial({ color: 0x5c5a56, roughness: 1 }), portM = new T.MeshBasicMaterial({ color: 0x0a0a0a });
    const gunM = new T.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.5, metalness: 0.6 }), teamMs = TEAM_COL.map(c => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7 }));
    const healM = new T.MeshStandardMaterial({ color: 0x35e08a, emissive: 0x35e08a, emissiveIntensity: 0.9 }), mineM = new T.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.5 });
    const sentryDef = { fire: 'bullet', dmg: 9, speed: 300, range: 210 }, buggyDef = { fire: 'bullet', dmg: 6, speed: 300, range: 180 }, tankDef = { fire: 'shell', dmg: 150, splash: 6, speed: 160, range: 230 }, sentryW = { def: sentryDef };
    const ZERO = new T.Vector3(), tyreM = new T.MeshStandardMaterial({ color: 0x101113, roughness: 0.9 });
    const WALL = { L: 18, H: 10, TH: 3 };
    const TOUCH = !!engine.touch, ringBox = $('ring'), ringEls = [];
    let ringOpen = false, ringSel = -1, ringVX = 0, ringVY = 0, ringT = 0, ringPick = -1;
    // a little picture of each build for the ring
    function buildIcon(id) {
      const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = g.strokeStyle = '#e8ecf0'; g.lineWidth = 2.5; g.lineJoin = 'round';
      const r = (x, y, w, h) => g.fillRect(x, y, w, h), circ = (x, y, rad, fill) => { g.beginPath(); g.arc(x, y, rad, 0, 7); fill ? g.fill() : g.stroke(); };
      if (id === 'b_wall') { for (let row = 0; row < 4; row++) for (let k = -1; k < 4; k++) r(5 + k * 13 + (row % 2 ? 6 : 0), 9 + row * 8, 11, 6); g.clearRect(0, 0, 4, 48); g.clearRect(44, 0, 4, 48); }
      else if (id === 'b_turret') { g.beginPath(); g.moveTo(12, 42); g.lineTo(36, 42); g.lineTo(31, 34); g.lineTo(17, 34); g.closePath(); g.fill(); r(21, 22, 6, 12); r(13, 12, 18, 11); r(31, 14, 14, 3); r(31, 19, 14, 3); }
      else if (id === 'b_drone') { r(17, 20, 14, 9); [[9, 14], [39, 14], [9, 34], [39, 34]].forEach(q => { circ(q[0], q[1], 6); g.beginPath(); g.moveTo(24, 24); g.lineTo(q[0], q[1]); g.stroke(); }); }
      else if (id === 'b_repair') { g.fillStyle = '#35e08a'; r(19, 6, 10, 30); r(9, 16, 30, 10); g.fillStyle = '#e8ecf0'; r(14, 40, 20, 4); }
      else if (id === 'b_mines') { [[12, 32], [24, 22], [36, 32]].forEach(q => { g.beginPath(); g.ellipse(q[0], q[1], 9, 5, 0, 0, 7); g.fill(); g.fillStyle = '#35c8ff'; circ(q[0], q[1] - 3, 2.6, true); g.fillStyle = '#e8ecf0'; }); }
      else if (id === 'b_buggy') { r(8, 24, 32, 8); g.beginPath(); g.moveTo(14, 24); g.lineTo(18, 14); g.lineTo(32, 14); g.lineTo(36, 24); g.stroke(); r(24, 9, 16, 3); circ(15, 35, 6, true); circ(34, 35, 6, true); }
      else { g.beginPath(); g.ellipse(24, 35, 19, 7, 0, 0, 7); g.fill(); r(9, 22, 30, 8); r(16, 13, 15, 10); r(30, 16, 16, 4); }
      return c;
    }
    ringBox.innerHTML = '<div id="ring-mid"></div><div id="ring-tip">' + (TOUCH ? 'Tap what to build' : 'Point at one, then let go') + '</div>'; ringBox.hidden = true;
    BUILDS.forEach((d, i) => {
      const a = -PI / 2 + i * 2 * PI / BUILDS.length, el = document.createElement('button'); el.type = 'button'; el.className = 'ritem';
      el.style.left = (Math.cos(a) * 100).toFixed(1) + '%'; el.style.top = (Math.sin(a) * 100).toFixed(1) + '%';
      el.appendChild(buildIcon(d.id)); const nm = document.createElement('span'); nm.textContent = d.name.replace('Defensive ', '').replace('Escort ', '').replace('Battle ', '').replace('Gun ', ''); el.appendChild(nm);
      const cost = document.createElement('i'); cost.textContent = d.bricks; el.appendChild(cost);
      el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ringPick = i; });
      ringBox.appendChild(el); ringEls.push(el);
    });
    function ringShow(on) { ringOpen = on; ringBox.hidden = !on; ringSel = -1; ringVX = ringVY = 0; ringT = 0; }
    // with the ring open, looking around points at a build instead of turning the view
    function ringLook() {
      if (!ringOpen || TOUCH) return;
      ringVX += input.lookX; ringVY += input.lookY; input.lookX = 0; input.lookY = 0;
      const l = Math.hypot(ringVX, ringVY); if (l > 0.16) { ringVX *= 0.16 / l; ringVY *= 0.16 / l; }
      if (l > 0.05) { let a = Math.atan2(ringVY, ringVX) + PI / 2; ringSel = ((Math.round(a / (2 * PI / BUILDS.length)) % BUILDS.length) + BUILDS.length) % BUILDS.length; }
    }
    let buildSel = 0, buildPrev = false, nextPrev = false, attachPrev = false, buildShown = '', nearWall = null, moveHold = 0;
    const part = (g, geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    function detach(u) { const a = u.attach; if (!a) return; if (a.ports) a.st.g.remove(a.ports); u.attach = null; }
    function removeStruct(st, boom) {
      const i = structs.indexOf(st); if (i >= 0) structs.splice(i, 1);
      if (st.col) { const c = cols.indexOf(st.col); if (c >= 0) cols.splice(c, 1); }
      for (const u of units) if (u.attach && u.attach.st === st) detach(u);
      if (boom) { fx.explosion(tv.copy(st.g.position).setY(st.g.position.y + 3), 6); Sfx.play('boom', clamp(1 - st.g.position.distanceTo(player.pos) / 260, 0, 1) * 0.7); }
      if (st.tgt) st.tgt.alive = false;
      scene.remove(st.g);
    }
    const sv = new T.Vector3();
    function hurtStruct(st, dmg, from) {
      if (!structs.includes(st)) return;
      st.hp -= dmg; if (Math.random() < 0.3) fx.spark(sv.copy(st.g.position).setY(st.g.position.y + (st.cy || 4)), 0xd0a080, 2);
      if (st.hp > 0) return;
      if (st.id !== 'b_wall' && from) feed(from.name + ' destroyed ' + (st.owner.isPlayer ? 'your ' : st.owner.name + "'s ") + MG.CATALOG[st.id].name.toLowerCase(), from.team === 0 ? 'ally' : 'enemy');
      removeStruct(st, true);
    }
    // the nearest street corner that gets closer to (tx, tz): how AI pilots and vehicles find their way round the blocks
    function pickNode(pos, prev, tx, tz) {
      let best = 1e9, pick = null;
      for (const n of city.nodes) {
        if (n === prev) continue;
        const d0 = Math.hypot(n.x - pos.x, n.z - pos.z); if (d0 < 12) continue;
        if (!MG.losClear(cols, pos.x, pos.z, n.x, n.z, 2.5)) continue;
        const cst = d0 * 0.7 + Math.hypot(n.x - tx, n.z - tz);
        if (cst < best) { best = cst; pick = n; }
      }
      return pick;
    }
    // u builds def in front of itself. Returns true if it went up.
    function build(u, def) {
      const say = t => { if (u.isPlayer) feed(t, ''); };
      if (!def || !u.alive) return false;
      if (u.bricks < def.bricks) { say('Not enough bricks. Walk over the rubble of a fallen building'); return false; }
      const fwd = u.mech.radius + 9, sn = Math.sin(u.yaw), cs = Math.cos(u.yaw), x = u.pos.x + sn * fwd, z = u.pos.z + cs * fwd;
      const blocked = (px, pz, hx, hz) => cols.some(c => px + hx > c.minX && px - hx < c.maxX && pz + hz > c.minZ && pz - hz < c.maxZ);
      const g = new T.Group(), st = { id: def.id, g, hp: 1, t: 1e9, col: null, cd: 0, ang: 0, team: u.team, owner: u };
      g.position.set(x, 0, z);
      if (def.id === 'b_wall') {
        // walls line up with the street grid, across the way the builder is facing
        const alongX = Math.abs(cs) > Math.abs(sn), L = WALL.L, H = WALL.H, TH = WALL.TH, hx = (alongX ? L : TH) / 2, hz = (alongX ? TH : L) / 2;
        if (blocked(x, z, hx, hz)) { say('No room to build a wall here'); return false; }
        for (const o of units) if (o.alive && Math.abs(o.pos.x - x) < hx + o.mech.radius && Math.abs(o.pos.z - z) < hz + o.mech.radius) { say('A mech is in the way'); return false; }
        part(g, new T.BoxGeometry(hx * 2 - 0.3, H, hz * 2 - 0.3), mortarM, 0, H / 2, 0);
        for (let r = 0; r < 6; r++) for (let k = 0; k < 5; k++) { const o = (k - 2 + (r % 2 ? 0.25 : -0.25)) * (L / 5); part(g, new T.BoxGeometry(alongX ? L / 5 - 0.35 : TH + 0.2, H / 6 - 0.3, alongX ? TH + 0.2 : L / 5 - 0.35), brickM, alongX ? o : 0, (r + 0.5) * H / 6, alongX ? 0 : o); }
        part(g, new T.BoxGeometry(alongX ? L : TH + 0.4, 0.35, alongX ? TH + 0.4 : L), teamMs[u.team], 0, H + 0.1, 0);
        st.hp = 2500; st.alongX = alongX; st.col = { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, h: H, wall: st }; cols.push(st.col);
      } else if (def.id === 'b_turret') {
        if (blocked(x, z, 2, 2)) { say('No room to build a turret here'); return false; }
        part(g, new T.CylinderGeometry(1.6, 2.2, 1.2, 8), brickM, 0, 0.6, 0); part(g, new T.CylinderGeometry(0.6, 0.8, 2.6, 8), gunM, 0, 2.4, 0);
        st.head = new T.Group(); st.head.position.y = 4.2; g.add(st.head);
        part(st.head, new T.BoxGeometry(2.2, 1.4, 2.6), gunM, 0, 0, 0); part(st.head, new T.BoxGeometry(2.3, 0.25, 1.2), teamMs[u.team], 0, 0.8, -0.3);
        [0.5, -0.5].forEach(o => { const b = part(st.head, new T.CylinderGeometry(0.16, 0.16, 2.6, 8), gunM, o, 0, 2.2); b.rotation.x = PI / 2; });
        st.hp = 600; st.r = 2.8; st.cy = 3; st.gun = { def: sentryDef, cd: 0.125, z: 3.6, y: 0, twin: 0.5, range: 190, los: 5 };
      } else if (def.id === 'b_drone') {
        part(g, new T.BoxGeometry(1.8, 0.7, 2.4), gunM, 0, 0, 0); part(g, new T.BoxGeometry(1.9, 0.2, 0.8), teamMs[u.team], 0, 0.42, -0.4);
        const b = part(g, new T.CylinderGeometry(0.12, 0.12, 1.6, 6), gunM, 0, -0.35, 1.3); b.rotation.x = PI / 2; st.rot = [];
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(q => { part(g, new T.BoxGeometry(1.5, 0.12, 0.16), gunM, q[0] * 1.3, 0.2, q[1] * 1.1).rotation.y = q[0] * q[1] * 0.7; st.rot.push(part(g, new T.CylinderGeometry(0.85, 0.85, 0.05, 12), mortarM, q[0] * 1.9, 0.4, q[1] * 1.6)); });
        st.hp = 220; st.r = 2.2; st.cy = 0; st.drone = true; st.head = g; st.gun = { def: sentryDef, cd: 0.2, z: 2.2, y: -0.35, twin: 0, range: 150, los: 12 }; g.position.set(u.pos.x, u.pos.y + 14, u.pos.z);
      } else if (def.id === 'b_repair') {
        if (blocked(x, z, 2, 2)) { say('No room to build a repair post here'); return false; }
        part(g, new T.CylinderGeometry(1.8, 2.2, 1, 10), brickM, 0, 0.5, 0); part(g, new T.CylinderGeometry(0.35, 0.35, 6, 8), gunM, 0, 4, 0);
        part(g, new T.BoxGeometry(2.2, 0.6, 0.6), healM, 0, 6.4, 0); part(g, new T.BoxGeometry(0.6, 2.2, 0.6), healM, 0, 6.4, 0);
        st.ring = part(g, new T.TorusGeometry(18, 0.18, 6, 48), healM, 0, 0.3, 0); st.ring.rotation.x = PI / 2; st.ring.castShadow = false;
        st.hp = 600; st.r = 2.6; st.cy = 3.5;
      } else if (def.id === 'b_buggy' || def.id === 'b_tank') {
        // little vehicles that drive the streets on their own, hunting the other team
        const tank = def.id === 'b_tank', R = tank ? 3.8 : 2.5;
        if (blocked(x, z, R, R)) { say('No room to build that here'); return false; }
        if (tank) {
          part(g, new T.BoxGeometry(4.6, 1.5, 7.4), gunM, 0, 1.55, 0); part(g, new T.BoxGeometry(4.7, 0.3, 3), teamMs[u.team], 0, 2.4, -1.8);
          [1, -1].forEach(o => { part(g, new T.BoxGeometry(1.3, 1.7, 8), tyreM, o * 2.9, 0.85, 0); for (let k = -3; k <= 3; k++) part(g, new T.CylinderGeometry(0.62, 0.62, 1.4, 8), mineM, o * 2.95, 0.65, k * 1.2).rotation.z = PI / 2; });
          st.head = new T.Group(); st.head.position.y = 3.1; g.add(st.head);
          part(st.head, new T.BoxGeometry(3.2, 1.4, 3.8), gunM, 0, 0, -0.2); part(st.head, new T.BoxGeometry(1.2, 0.5, 1.2), mortarM, 0.7, 0.9, -0.6);
          part(st.head, new T.CylinderGeometry(0.3, 0.36, 5.4, 10), mortarM, 0, 0, 4.2).rotation.x = PI / 2; part(st.head, new T.CylinderGeometry(0.45, 0.45, 0.8, 10), gunM, 0, 0, 6.6).rotation.x = PI / 2;
        } else {
          part(g, new T.BoxGeometry(2.6, 0.8, 5), gunM, 0, 1.2, 0); part(g, new T.BoxGeometry(2.7, 0.25, 1.6), teamMs[u.team], 0, 1.7, 1.5);
          [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(q => { part(g, new T.CylinderGeometry(0.85, 0.85, 0.7, 12), tyreM, q[0] * 1.6, 0.85, q[1] * 1.7).rotation.z = PI / 2; part(g, new T.CylinderGeometry(0.4, 0.4, 0.74, 8), mortarM, q[0] * 1.6, 0.85, q[1] * 1.7).rotation.z = PI / 2; });
          [[1.1, -1.9], [-1.1, -1.9], [1.1, 0.2], [-1.1, 0.2]].forEach(q => part(g, new T.CylinderGeometry(0.09, 0.09, 1.9, 6), mortarM, q[0], 2.5, q[1])); part(g, new T.BoxGeometry(2.4, 0.12, 2.3), mortarM, 0, 3.45, -0.85);
          st.head = new T.Group(); st.head.position.set(0, 4, -0.8); g.add(st.head);
          part(st.head, new T.BoxGeometry(0.7, 0.6, 1.2), gunM, 0, 0, 0); part(st.head, new T.CylinderGeometry(0.13, 0.13, 2.2, 8), mortarM, 0, 0, 1.6).rotation.x = PI / 2;
        }
        st.veh = { speed: tank ? 9 : 21, turn: tank ? 1.3 : 2.8, yaw: u.yaw, node: null, prev: null, stuck: 0 }; g.rotation.y = u.yaw;
        st.pos = g.position; st.mech = { radius: R }; st.attach = null; st.vel = new T.Vector3();   // enough of a mech's shape for collide() to push it out of walls
        st.hp = tank ? 1800 : 500; st.r = R; st.cy = tank ? 2.2 : 1.6;
        st.gun = tank ? { def: tankDef, cd: 2.6, z: 7.2, y: 0, twin: 0, range: 210, los: 4, shell: true } : { def: buggyDef, cd: 0.07, z: 2.8, y: 0, twin: 0, range: 160, los: 3.5 };
      } else {
        // five mines in a row across the street
        st.mines = [];
        for (let k = -2; k <= 2; k++) {
          const mx = x + cs * k * 4.5, mz = z - sn * k * 4.5; if (blocked(mx, mz, 0.5, 0.5)) continue;
          const m = new T.Group(); m.position.set(mx - x, 0, mz - z); part(m, new T.CylinderGeometry(1.1, 1.3, 0.4, 10), mineM, 0, 0.2, 0); part(m, new T.SphereGeometry(0.42, 10, 8), teamMs[u.team], 0, 0.5, 0); g.add(m); st.mines.push({ m, x: mx, z: mz, fuse: 0 });   // the dot shows whose they are: blue is safe for blue, red for red
        }
        if (!st.mines.length) { say('No room to lay mines here'); return false; }
      }
      if (st.r) { st.maxHp = st.hp; st.tgt = { pos: g.position, vel: st.vel || ZERO, alive: true, team: u.team, mech: { topY: st.cy / 0.6, radius: st.r }, isStruct: true }; }
      // only so many of each per mech: the oldest makes way
      const same = structs.filter(o => o.id === def.id && o.owner === u); if (same.length >= LIMIT[def.id]) removeStruct(same[0], true);
      scene.add(g); structs.push(st); u.bricks -= def.bricks;
      fx.smoke(tv.set(g.position.x, g.position.y + 2, g.position.z), 8, 0x9a958a); Sfx.play('shell', clamp(1 - u.pos.distanceTo(player.pos) / 220, 0, 1) * 0.7);
      feed(u.name + ' built a ' + def.name.toLowerCase(), u.team === 0 ? 'ally' : 'enemy');
      return true;
    }
    // Guns through the wall: step up to any wall and shoot through ports while it soaks up what comes back.
    function wallNear(u) {
      for (const st of structs) {
        if (st.id !== 'b_wall') continue; const c = st.col, r = u.mech.radius + 9;
        if (u.pos.x > c.minX - r && u.pos.x < c.maxX + r && u.pos.z > c.minZ - r && u.pos.z < c.maxZ + r) return st;
      }
      return null;
    }
    function attachTo(u, st) {
      const c = st.col, cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, half = WALL.L / 2 - 4, back = WALL.TH / 2 + 2.2;
      let nx = 0, nz = 0;   // normal: from the mech through the wall
      if (st.alongX) { nz = u.pos.z < cz ? 1 : -1; u.pos.x = clamp(u.pos.x, cx - half, cx + half); u.pos.z = cz - nz * back; }
      else { nx = u.pos.x < cx ? 1 : -1; u.pos.z = clamp(u.pos.z, cz - half, cz + half); u.pos.x = cx - nx * back; }
      u.yaw = Math.atan2(nx, nz); u.vel.set(0, 0, 0); u.mech.root.position.copy(u.pos); u.mech.root.rotation.y = u.yaw; u.mech.root.updateMatrixWorld(true);
      // a dark gun port in the wall for each weapon
      const ports = new T.Group();
      u.mech.weapons.forEach(w => { tv.copy(w.muzzles[0]); w.pivot.localToWorld(tv); const m = new T.Mesh(new T.BoxGeometry(st.alongX ? 1.7 : WALL.TH + 0.5, 1.5, st.alongX ? WALL.TH + 0.5 : 1.7), portM); m.position.set(st.alongX ? tv.x - cx : 0, clamp(tv.y, 1, WALL.H - 1), st.alongX ? 0 : tv.z - cz); ports.add(m); });
      st.g.add(ports); u.attach = { st, col: c, nx, nz, cx, cz, yaw: u.yaw, ports };
      if (u.isPlayer) { feed('Guns through the wall. Press again or dash to step back', 'ally'); camYaw = u.yaw; lockT = null; }
    }
    function updateBuild(dt) {
      // bricks go to the first mech that walks over the rubble; AI pilots also scrape a few together over time
      for (const b of city.demolition.buildings) {
        if (b.state !== 2 || !b.bricks) continue; const zn = b.zone;
        for (const u of units) if (u.alive && u.pos.x > zn.minX - 4 && u.pos.x < zn.maxX + 4 && u.pos.z > zn.minZ - 4 && u.pos.z < zn.maxZ + 4) {
          u.bricks += b.bricks; if (u.isPlayer) { feed('Picked up ' + b.bricks + ' bricks', 'ally'); Sfx.play('hit', 0.8); } b.bricks = 0; break;
        }
      }
      // the build ring: press build, pick from pictures of everything you own
      const press = input.build && !buildPrev, rel = !input.build && buildPrev; buildPrev = input.build;
      if (!player.alive && ringOpen) ringShow(false);
      if (press && player.alive && BUILDS.length) {
        if (BUILDS.length === 1) build(player, BUILDS[0]);
        else if (ringOpen) ringShow(false); else ringShow(true);
      }
      if (ringOpen) {
        ringT += dt;
        BUILDS.forEach((d, i) => { ringEls[i].classList.toggle('no', player.bricks < d.bricks); ringEls[i].classList.toggle('sel', i === (ringSel >= 0 ? ringSel : buildSel)); });
        $('ring-mid').textContent = Math.floor(player.bricks) + ' bricks';
        if (TOUCH) { if (ringT > 7) ringShow(false); }
        else if (rel) { const i = ringSel >= 0 ? ringSel : buildSel; buildSel = i; ringShow(false); build(player, BUILDS[i]); }
      }
      if (ringPick >= 0) { const i = ringPick; ringPick = -1; buildSel = i; ringShow(false); build(player, BUILDS[i]); }
      // player: guns through a wall
      nearWall = player.alive && !player.attach ? wallNear(player) : null;
      if (input.attach && !attachPrev && !player.giant) { if (player.attach) detach(player); else if (nearWall) attachTo(player, nearWall); } attachPrev = input.attach;
      if (player.attach) {
        moveHold = Math.hypot(input.mx, input.mz) > 0.6 ? moveHold + dt : 0;
        if (!player.alive || input.boost || input.jump || moveHold > 0.5) { detach(player); moveHold = 0; }
      }
      // AI pilots build when it helps them
      for (const u of units) {
        if (!u.ai || !u.alive) continue; u.bricks += dt * 0.35; u.ai.buildT = (u.ai.buildT === undefined ? 8 + Math.random() * 20 : u.ai.buildT) - dt;
        if (u.ai.buildT > 0) continue; u.ai.buildT = 5 + Math.random() * 8;
        const tg = u.ai.target; if (!tg || !tg.alive || tg.pos.distanceTo(u.pos) > 170 || !MG.losClear(cols, u.pos.x, u.pos.z, tg.pos.x, tg.pos.z, 7)) continue;
        const can = AI_SETS[u.team === 1 ? eTier : tier].filter(d => u.bricks >= d.bricks); if (!can.length) continue;
        const hurt = u.hp < u.maxHp * 0.55, want = id => can.find(d => d.id === id);
        const pick = (hurt && (want('b_repair') || want('b_wall'))) || (Math.random() < 0.5 && want('b_tank')) || (Math.random() < 0.5 && want('b_buggy')) || want('b_turret') || want('b_drone') || (Math.random() < 0.5 && want('b_mines')) || (Math.random() < 0.35 && want('b_wall'));
        if (pick) build(u, pick);
      }
      for (let i = structs.length - 1; i >= 0; i--) {
        const st = structs[i]; if (!st || st.id === 'b_wall') continue;
        const p = st.g.position, own = st.owner;
        if (st.maxHp && st.hp < st.maxHp * 0.45 && Math.random() < dt * 5) fx.smoke(tv.set(p.x, p.y + st.cy + 1, p.z), 2.5, 0x333333);
        if (st.id === 'b_repair') {
          st.ring.scale.setScalar(0.96 + Math.sin(time * 4) * 0.04);
          for (const u of units) if (u.alive && u.team === st.team && u.hp < u.maxHp && Math.hypot(u.pos.x - p.x, u.pos.z - p.z) < 18) { u.hp = Math.min(u.maxHp, u.hp + 35 * dt); if (Math.random() < dt * 6) fx.spawn(centerOf(u, tv), 0x35e08a, 1.6, 0.5, { vel: tv2.set(0, 6, 0) }); }
          continue;
        }
        if (st.id === 'b_mines') {
          // mines wait all battle. One goes up under the first enemy to touch it, or when it is shot or caught in a blast
          for (let k = st.mines.length - 1; k >= 0; k--) {
            const mn = st.mines[k];
            if (!mn.fuse) for (const e of units) if (e.alive && e.team !== st.team && e.pos.y < 4 && Math.hypot(e.pos.x - mn.x, e.pos.z - mn.z) < e.mech.radius + 2) { mn.fuse = 0.01; break; }
            if (!mn.fuse) continue; mn.fuse -= dt; if (mn.fuse > 0) continue;
            st.g.remove(mn.m); st.mines.splice(k, 1); blast(new T.Vector3(mn.x, 1.5, mn.z), 9, 450, own, null, true, true);
          }
          if (!st.mines.length) removeStruct(st, false);
          continue;
        }
        if (st.drone) {
          // circle above its owner
          st.ang += dt * 0.9; const tx = own.pos.x + Math.sin(st.ang) * 13, tz = own.pos.z + Math.cos(st.ang) * 13, k = Math.min(1, dt * 2.5);
          p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; p.y += (own.pos.y + own.mech.topY + 11 + Math.sin(time * 2) * 0.6 - p.y) * k; st.rot.forEach(r => { r.rotation.y += dt * 40; });
        }
        const G = st.gun;
        // nearest enemy in sight
        let best = G.range, tg = null, near = 1e9, chase = null;
        for (const e of units) {
          if (!e.alive || e.team === st.team) continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
          if (d < near) { near = d; chase = e; }
          if (d < best && MG.losClear(cols, p.x, p.z, e.pos.x, e.pos.z, G.los)) { best = d; tg = e; }
        }
        if (st.veh) {
          // drive: straight at an enemy it can see until it is in good range, otherwise corner to corner toward the nearest one
          const v = st.veh; let gx = 0, gz = 0, go = false;
          if (tg) { v.node = null; if (best > G.range * 0.55) { gx = tg.pos.x; gz = tg.pos.z; go = true; } }
          else if (chase) {
            if (!v.node || Math.hypot(v.node.x - p.x, v.node.z - p.z) < 10) { if (v.node) v.prev = v.node; v.node = pickNode(p, v.prev, chase.pos.x, chase.pos.z); }
            gx = v.node ? v.node.x : chase.pos.x; gz = v.node ? v.node.z : chase.pos.z; go = true;
          }
          let sp = 0;
          if (go) {
            const want = Math.atan2(gx - p.x, gz - p.z), dy = wrap(want - v.yaw); v.yaw = wrap(v.yaw + clamp(dy, -v.turn * dt, v.turn * dt));
            sp = v.speed * Math.max(0, Math.cos(dy));
            const ox = p.x, oz = p.z; p.x += Math.sin(v.yaw) * sp * dt; p.z += Math.cos(v.yaw) * sp * dt; collide(st);
            // wedged against something: back off and try another corner
            v.stuck = Math.hypot(p.x - ox, p.z - oz) < sp * dt * 0.3 ? v.stuck + dt : 0;
            if (v.stuck > 1.2) { v.stuck = 0; v.prev = v.node; v.node = null; v.yaw = wrap(v.yaw + 1.6 * (Math.random() < 0.5 ? 1 : -1)); }
          }
          st.vel.set(Math.sin(v.yaw) * sp, 0, Math.cos(v.yaw) * sp); st.g.rotation.y = v.yaw;
          if (sp > 2 && Math.random() < dt * 6) fx.smoke(tv.set(p.x - Math.sin(v.yaw) * 3, 0.6, p.z - Math.cos(v.yaw) * 3), 1.6, 0x8a8478);
        }
        if (!tg) continue;
        const lead = best / G.def.speed; centerOf(tg, tv3); tv3.x += tg.vel.x * lead; tv3.z += tg.vel.z * lead;
        const aimer = st.head; aimer.lookAt(tv3);
        st.cd -= dt; if (st.cd > 0) continue; st.cd = G.cd;
        st.g.updateMatrixWorld(true); muz.set(G.twin ? ((st.flip = !st.flip) ? G.twin : -G.twin) : 0, G.y, G.z); aimer.localToWorld(muz);
        dir.copy(tv3).sub(muz).normalize(); const sprd = G.shell ? 0.012 : 0.03; dir.x += (Math.random() - 0.5) * sprd; dir.y += (Math.random() - 0.5) * sprd; dir.z += (Math.random() - 0.5) * sprd; dir.normalize();
        const was = own.attach; own.attach = null;
        if (G.shell) { const m = new T.Mesh(ballG, shellM); m.scale.setScalar(0.8); addShot(own, { def: G.def }, m, { raw: true }); fx.muzzle(muz, 0xffc070, 9); fx.smoke(muz, 3); Sfx.play('shell', clamp(1 - p.distanceTo(player.pos) / 240, 0, 1) * 0.8); }
        else { addShot(own, { def: G.def }, new T.Mesh(tracerG, tracerM[st.team]), { raw: true }); fx.muzzle(muz, 0xffd27a, 2.5); Sfx.play('bullet', clamp(1 - p.distanceTo(player.pos) / 200, 0, 1) * 0.5); }
        own.attach = was;
      }
      // HUD line
      const def = BUILDS[buildSel], txt = (def ? def.name + ' ' + def.bricks + ' · you have ' + Math.floor(player.bricks) : 'Bricks ' + Math.floor(player.bricks)) + (player.attach ? ' · guns through wall' : nearWall ? (('ontouchstart' in window) ? ' · tap GUNS' : ' · G: guns through wall') : '');
      if (txt !== buildShown) { buildShown = txt; const el = $('build-text'); el.textContent = txt; el.classList.toggle('can', !!def && player.bricks >= def.bricks); }
      $('trow-build').hidden = !BUILDS.length || player.bricks < MIN_BRICKS; $('btn-build').classList.toggle('no', !def || player.bricks < def.bricks);
      $('btn-attach').hidden = !(nearWall || player.attach); $('btn-attach').classList.toggle('on', !!player.attach);
    }
    // Saw arm: melee. Light damage to mechs in reach, and it chews through buildings.
    function saw(u, dt) {
      const n = u.hasSaw, reach = u.mech.radius + 8, fx_ = Math.sin(u.yaw), fz = Math.cos(u.yaw);
      const oy = u.pos.y + u.mech.topY * 0.6; let cut = false;
      for (const e of units) {
        if (!e.alive || e.team === u.team || Math.abs(e.pos.y - u.pos.y) > 9) continue;
        const dx = e.pos.x - u.pos.x, dz = e.pos.z - u.pos.z, along = dx * fx_ + dz * fz;
        if (along < 0 || along > reach + e.mech.radius || Math.abs(dx * fz - dz * fx_) > e.mech.radius + 2) continue;
        damage(e, 150 * n * dt, u, true); cut = true;
        if (Math.random() < dt * 30) fx.spark(centerOf(e, tv), 0xffe0a0, 3);
      }
      if (!cut) {
        const t = MG.segBoxes(cols, u.pos.x, oy, u.pos.z, fx_ * reach, 0, fz * reach), box = MG.lastBox;
        if (t < 1 && box && box.b) {
          cut = true;
          tv.set(u.pos.x + fx_ * reach * t, oy + 1 + Math.random() * 2, u.pos.z + fz * reach * t); hitBuilding(box, 1000 * n * dt, u, tv);
          if (Math.random() < dt * 30) fx.spark(tv, 0xffd27a, 3); if (Math.random() < dt * 8) fx.smoke(tv, 2.5, 0x8a8a8a);
        }
      }
      city.traffic.hitPoint(u.pos.x + fx_ * reach * 0.8, 1.5, u.pos.z + fz * reach * 0.8, 3, carBoom);
      const vol = clamp(1 - u.pos.distanceTo(player.pos) / 160, 0, 1) * (u.isPlayer ? 1 : 0.6);
      Sfx.play(cut ? 'grind' : 'saw', vol); if (cut && u.isPlayer) shake = Math.min(0.5, shake + dt * 2);
    }
    const hotA = new T.Color(1, 0.1, 0.03), hotB = new T.Color(1, 0.62, 0.5), hotC = new T.Color();
    function showHeat(u, dt) {
      if (time - u.burnT > 0.15 && u.heat > 0) u.heat = Math.max(0, u.heat - dt * 0.45);
      if (Math.abs(u.heat - u.heatShown) < 0.01 && !(u.heat === 0 && u.heatShown !== 0)) return;
      u.heatShown = u.heat; const m = u.mech.mats;
      // red at first, pushing toward a whitish red as it gets hotter
      hotC.copy(hotA).lerp(hotB, Math.max(0, u.heat * 2 - 1));
      for (const k of ['paint', 'paint2', 'dark', 'steel']) { m[k].emissive.copy(hotC); m[k].emissiveIntensity = u.heat * 1.5; }
    }
    function updateWeapons(u, dt, fire1, fire2) {
      if (u.stunT > 0) { u.stunT -= dt; if (Math.random() < dt * 14) fx.spark(tv.set(u.pos.x + (Math.random() - 0.5) * 4, u.pos.y + u.mech.topY + 1, u.pos.z + (Math.random() - 0.5) * 4), 0x9fd0ff, 1); }
      for (const w of u.mech.weapons) {
        w.cd -= dt;
        const want = (w.group === 0 ? fire1 : fire2) && !(u.stunT > 0);
        if (w.def.fire === 'grapple') { grapple(u, w, dt, want); continue; }
        if (w.def.fire === 'hammer') { if (want && w.cd <= 0) { w.cd = w.def.interval; hammer(u, w); } continue; }
        if (w.def.fire === 'flame') { w.cd = 0; if (want) flame(u, w, dt); continue; }
        if (w.salvoLeft > 0) { w.salvoT -= dt; if (w.salvoT <= 0) { for (let k = 0; k < (w.def.volley || 1) && w.salvoLeft > 0; k++) { launch(u, w); w.salvoLeft--; } w.salvoT = w.def.salvoGap; } continue; }
        if (want && w.cd <= 0) {
          if (w.def.fire === 'rocket') { w.cd = w.def.interval; w.salvoLeft = w.def.salvo; w.salvoT = 0; }
          else {
            // very fast guns can owe more than one shot per frame, so the fire rate does not depend on frame rate
            if (w.cd < -dt) w.cd = -dt;
            let n = 0; do { w.cd += w.def.interval; for (let k = 0; k < (w.def.burst || 1); k++) launch(u, w); } while (w.cd <= 0 && ++n < 6);
          }
        }
      }
    }
    function updateShots(dt) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; s.life -= dt; s.vel.y -= s.g * dt;
        const sp = s.vel.length(), step = sp * dt; dir.copy(s.vel).multiplyScalar(1 / sp);
        if (s.target) {
          centerOf(s.target, tv3).sub(s.pos).normalize(); const dot = clamp(tv3.dot(dir), -1, 1);
          // give up on a target that died or slipped behind the rocket, so it never circles forever
          if (!s.target.alive || dot < 0) s.target = null;
          else { const ang = Math.acos(dot); if (ang > 0.001) { dir.lerp(tv3, Math.min(1, (s.turn || 2.6) * dt / ang)).normalize(); s.vel.copy(dir).multiplyScalar(sp); s.mesh.lookAt(tv.copy(s.pos).add(dir)); } }
        }
        if (s.pass) s.pass.off = true;
        const h = rayHit(s.pos, dir, step, s.owner.team);
        if (s.pass) s.pass.off = false;
        if (h.hit || s.life <= 0) {
          s.pos.addScaledVector(dir, Math.min(h.t, step));
          if (s.hammer) { if (h.hit) hammerHit(s.owner, s.def, h, s.pos, true); scene.remove(s.mesh); shots.splice(i, 1); continue; }
          if (h.hit && !h.unit) hitBuilding(h.box, s.def.dmg, s.owner, s.pos);
          if (h.st && (!s.def.splash || h.mine)) { hitStruct(h, s.def.dmg, s.owner); fx.spark(s.pos, 0xffe0a0, 2); }
          if (s.def.splash) blast(s.pos, s.def.splash, s.def.dmg, s.owner, h.unit, s.raw);
          else if (h.unit) { damage(h.unit, s.def.dmg, s.owner, s.raw); fx.spark(s.pos, 0xffe0a0, 2); }
          else if (h.hit) fx.spark(s.pos, 0xcccccc, 1);
          scene.remove(s.mesh); shots.splice(i, 1); continue;
        }
        s.pos.addScaledVector(dir, step); s.mesh.position.copy(s.pos);
        // low shots can clip a car on the way past
        if (s.pos.y < 2.4 && city.traffic.hitPoint(s.pos.x, s.pos.y, s.pos.z, 2.3, carBoom)) {
          if (s.def.splash) blast(s.pos, s.def.splash, s.def.dmg, s.owner, null, s.raw);
          scene.remove(s.mesh); shots.splice(i, 1); continue;
        }
        if (s.g) s.mesh.lookAt(tv.copy(s.pos).add(dir));
        if (s.hammer) s.mesh.rotateX(time * 16);   // tumbling end over end
        s.trail -= dt;
        if (s.smoke && s.trail <= 0) { s.trail = 0.035; fx.smoke(s.pos, 1.3, 0xbbbbbb); fx.spawn(s.pos, 0xffa040, 1.6, 0.08); }
        if (s.glow && s.trail <= 0) { s.trail = 0.03; fx.spawn(s.pos, s.glow, 3.4, 0.22); }
      }
    }

    // ---------- movement ----------
    function groundAt(u) {
      let g = 0;
      for (const c of cols) if (u.pos.x > c.minX && u.pos.x < c.maxX && u.pos.z > c.minZ && u.pos.z < c.maxZ && u.pos.y >= c.h - 0.8) g = Math.max(g, c.h);
      return g;
    }
    function collide(u) {
      const r = u.mech.radius; u.collided = false;
      for (const c of cols) {
        if (u.pos.y >= c.h - 0.8 || (u.attach && u.attach.col === c)) continue;
        const nx = clamp(u.pos.x, c.minX, c.maxX), nz = clamp(u.pos.z, c.minZ, c.maxZ);
        let dx = u.pos.x - nx, dz = u.pos.z - nz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        u.collided = true;
        if (d2 > 1e-6) { const d = Math.sqrt(d2); u.pos.x = nx + dx / d * r; u.pos.z = nz + dz / d * r; }
        else {
          const l = u.pos.x - c.minX, rr = c.maxX - u.pos.x, b = u.pos.z - c.minZ, f = c.maxZ - u.pos.z, m = Math.min(l, rr, b, f);
          if (m === l) u.pos.x = c.minX - r; else if (m === rr) u.pos.x = c.maxX + r; else if (m === b) u.pos.z = c.minZ - r; else u.pos.z = c.maxZ + r;
        }
      }
      const lim = city.half - r, limX = city.halfX - r; u.pos.x = clamp(u.pos.x, -limX, limX); u.pos.z = clamp(u.pos.z, -lim, lim);
    }
    // wx, wz: wanted direction in world space (length up to 1)
    function moveUnit(u, dt, wx, wz, wantBoost, wantJump, wantSaw) {
      const st = u.stats; u.sawOn = !!(wantSaw && u.hasSaw);
      u.boostCd -= dt; u.boostT -= dt;
      if (wantBoost && u.hasBoost && u.boostCd <= 0) {
        u.boostT = 0.55; u.boostCd = 4.5;
        if (Math.hypot(wx, wz) < 0.1) { wx = Math.sin(u.yaw); wz = Math.cos(u.yaw); }
        u.boostX = wx; u.boostZ = wz;
      }
      let sp = st.speed;
      if (u.boostT > 0) { wx = u.boostX; wz = u.boostZ; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; sp *= 1 + 1.7 * u.hasBoost; }
      else {
        const fwd = wx * Math.sin(u.yaw) + wz * Math.cos(u.yaw);
        if (fwd < -0.3) sp *= 0.75;
      }
      const acc = Math.min(1, dt * (u.boostT > 0 ? 14 : 5.5 / (0.55 + st.ratio)));
      u.vel.x += (wx * sp - u.vel.x) * acc; u.vel.z += (wz * sp - u.vel.z) * acc;
      u.pos.x += u.vel.x * dt; u.pos.z += u.vel.z * dt;
      // jump jets fight gravity; a heavier mech gets less lift
      const jumping = wantJump && u.hasJump && u.fuel > 0;
      if (jumping) { u.vy = Math.min(15 * u.hasJump, u.vy + 60 * u.hasJump * clamp(1.3 - 0.5 * st.ratio, 0.55, 1.2) * dt); u.fuel -= dt / 2.6; }
      u.vy -= 26 * dt; u.pos.y += u.vy * dt;
      collide(u);
      const g = groundAt(u);
      if (u.pos.y <= g) { u.pos.y = g; u.vy = 0; u.onGround = true; if (!jumping) u.fuel = Math.min(1, u.fuel + dt * 0.4); } else u.onGround = false;
      const hs = Math.hypot(u.vel.x, u.vel.z);
      if (hs > 0.8) u.legsYaw = wrap(Math.atan2(u.vel.x, u.vel.z) - u.yaw);
      // walking backwards should not spin the legs around
      const ly = Math.abs(u.legsYaw) > PI / 2 ? wrap(u.legsYaw + PI) : u.legsYaw;
      u.mech.root.position.copy(u.pos); u.mech.root.rotation.y = u.yaw;
      u.mech.animate(dt, u.onGround ? clamp(hs / Math.max(6, st.speed), 0, 1.2) : 0, u.pitch, ly, { boost: u.boostT > 0, jump: jumping, saw: u.sawOn, hatch: u.sup.hatchT > 0 });
      u.mech.root.updateMatrixWorld(true);
      // footfalls: a thud per step on two legs, quick taps on four, a steady clatter from tracks
      if (u.onGround && hs > 1.5) {
        const vol = clamp(1 - u.pos.distanceTo(camera.position) / 130, 0, 1) * (u.isPlayer ? 0.8 : 0.65);
        if (u.rig === 'treads') { u.stepT = (u.stepT || 0) - dt; if (u.stepT <= 0) { u.stepT = 0.1; Sfx.play('tread', vol * 0.7); } }
        else { const n = Math.floor(u.mech.phase / (u.rig === 'quad' ? PI / 2 : PI)); if (n !== u.stepN) { u.stepN = n; Sfx.play(u.rig === 'quad' ? 'tick' : 'step', vol); } }
      }
      if (u.isPlayer) Sfx.hum(clamp(hs / Math.max(6, st.speed), 0, 1.2), u.alive);
      if (u.sawOn) saw(u, dt);
      // modules
      if (u.maxShield && time - u.lastHit > 4) u.shield = Math.min(u.maxShield, u.shield + u.maxShield * 0.14 * dt);
      if (u.hasRepair && time - u.lastHit > 5) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.035 * u.hasRepair * dt);
      if (u.hp < u.maxHp * 0.3 && Math.random() < dt * 6) fx.smoke(centerOf(u, tv), 2.5, 0x333333);
      showHeat(u, dt);
    }
    function turnToward(u, yaw, dt) { const d = wrap(yaw - u.yaw); u.yaw = wrap(u.yaw + clamp(d, -u.stats.turn * dt, u.stats.turn * dt)); return Math.abs(d); }
    function aimPitch(u, dt) {
      const hgt = u.pos.y + u.mech.topY * 0.75, dx = u.aim.x - u.pos.x, dz = u.aim.z - u.pos.z;
      const p = clamp(Math.atan2(u.aim.y - hgt, Math.hypot(dx, dz)), -1.54, 1.1); u.pitch += clamp(p - u.pitch, -dt * 3.2, dt * 3.2);   // barrels swing at a steady rate you can see
    }

    // ---------- player ----------
    const camDir = new T.Vector3(), pivot = new T.Vector3(), camPos = new T.Vector3();
    let hoverEnemy = false, hoverDist = 0, lockT = null, lockLost = 0, lockPrev = false, lockCool = 0, lockBreak = 0;
    const lockRange = () => 280 * player.hasLock;
    const LOCK_DRIFT = 0.007;
    // the enemy closest to the middle of the scope, inside a cone (cone is the cosine of its half angle)
    function lockPick(cone) {
      let best = cone, pick = null;
      for (const e of units) {
        if (!e.alive || e.team === 0 || e.pos.distanceTo(player.pos) > lockRange()) continue;
        centerOf(e, tv3).sub(camera.position).normalize(); const d = tv3.dot(camDir);
        if (d > best && MG.losClear(cols, player.pos.x, player.pos.z, e.pos.x, e.pos.z, 7)) { best = d; pick = e; }
      }
      return pick;
    }
    // Lock-on targeter: locks by itself when an enemy comes near the scope, then the view, body and guns follow it.
    // A firm pull on the aim (or the lock button) lets go, and it waits a moment before locking again.
    function updateLock(dt) {
      const u = player, press = input.lock && !lockPrev; lockPrev = input.lock; lockCool -= dt;
      if (!u.hasLock || !u.alive) { lockT = null; return; }
      if (press) {
        if (lockT) { lockT = null; lockCool = 2.5; }
        else { lockT = lockPick(0.9); lockLost = 0; lockBreak = 0; }
      } else if (!lockT && lockCool <= 0) {
        lockT = lockPick(0.965); lockLost = 0; lockBreak = 0;
        if (lockT) Sfx.play('beam', 0.8);
      }
      if (!lockT) return;
      lockBreak = lockBreak * Math.max(0, 1 - dt * 3) + Math.abs(input.lookX) + Math.abs(input.lookY);
      if (lockBreak > 0.4) { lockT = null; lockCool = 1.2; return; }
      // the lock also drops when the target dies, gets too far away or stays behind cover
      lockLost = MG.losClear(cols, u.pos.x, u.pos.z, lockT.pos.x, lockT.pos.z, 7) ? 0 : lockLost + dt;
      if (!lockT.alive || lockLost > 1.5 || lockT.pos.distanceTo(u.pos) > lockRange() * 1.15) { lockT = null; lockCool = 0.4; return; }
      centerOf(lockT, tv3).sub(tv.set(u.pos.x, u.pos.y + u.mech.topY + 2.2, u.pos.z));
      const k = Math.min(1, dt * 12);
      camYaw = wrap(camYaw + wrap(Math.atan2(tv3.x, tv3.z) - camYaw) * k);
      camPitch += (clamp(Math.asin(clamp(tv3.y / (tv3.length() || 1), -1, 1)), -1.5, 0.9) - camPitch) * k;
      input.lookX = 0; input.lookY = 0;
    }
    function updatePlayer(dt) {
      const u = player;
      updateLock(dt);
      camYaw = wrap(camYaw - input.lookX); camPitch = clamp(camPitch - input.lookY, -1.5, 0.9); input.lookX = 0; input.lookY = 0;
      camDir.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
      pivot.set(u.pos.x, u.pos.y + u.mech.topY + 2.2, u.pos.z);
      const dist = (u.giant ? 34 : 15) + u.mech.radius * 1.4;
      const t = MG.segBoxes(cols, pivot.x, pivot.y, pivot.z, -camDir.x * dist, -camDir.y * dist, -camDir.z * dist);
      camPos.copy(pivot).addScaledVector(camDir, -dist * Math.max(0.25, t * 0.92));
      if (camPos.y < 1.2) camPos.y = 1.2;
      camera.position.copy(camPos);
      if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake * 0.6; camera.position.y += (Math.random() - 0.5) * shake * 0.6; shake = Math.max(0, shake - dt * 2.5); }
      camera.lookAt(tv.copy(pivot).addScaledVector(camDir, 60));
      if (!u.alive) return;
      // what the crosshair is on
      const start = tv2.copy(camPos).addScaledVector(camDir, dist * 0.9);
      const h = rayHit(start, camDir, 700, 0); hoverEnemy = !!h.unit; if (h.unit) hoverDist = h.unit.pos.distanceTo(u.pos);
      u.aim.copy(start).addScaledVector(camDir, h.t);
      if (engine.touch && !h.unit) {
        // gentle aim help on phones: snap to an enemy that is nearly under the crosshair
        let best = 0.992, pick = null;
        for (const e of units) { if (!e.alive || e.team === 0) continue; centerOf(e, tv3).sub(camPos).normalize(); const d = tv3.dot(camDir); if (d > best) { best = d; pick = e; } }
        if (pick && MG.losClear(cols, u.pos.x, u.pos.z, pick.pos.x, pick.pos.z, 7)) { centerOf(pick, u.aim); hoverEnemy = true; hoverDist = pick.pos.distanceTo(u.pos); }
      }
      if (lockT) {
        // locked: weapons track the target and lead it a little
        hoverDist = lockT.pos.distanceTo(u.pos); hoverEnemy = true;
        const w0 = u.mech.weapons.find(w => w.def.speed && w.def.fire !== 'rocket'), lead = w0 ? hoverDist / w0.def.speed : 0;
        centerOf(lockT, u.aim);
        if (u.hasLock >= 2) { u.aim.x += lockT.vel.x * lead; u.aim.z += lockT.vel.z * lead; }
        else {
          // a single targeter is a looser lock: it only half predicts the target and the aim drifts a little
          const dr = 1.6 + hoverDist * LOCK_DRIFT; u.aim.x += lockT.vel.x * lead * 0.75 + Math.sin(time * 1.7) * dr; u.aim.z += lockT.vel.z * lead * 0.75 + Math.sin(time * 2.3 + 1) * dr; u.aim.y += Math.sin(time * 1.3 + 2) * dr * 0.5;
        }
      }
      turnToward(u, camYaw, dt);
      if (u.attach) u.yaw = wrap(u.attach.yaw + clamp(wrap(u.yaw - u.attach.yaw), -1.05, 1.05));   // at a wall the body still swings with the aim, up to about 60 degrees each way
      aimPitch(u, dt);
      const f = u.attach ? 0 : input.mz, s = u.attach ? 0 : input.mx;
      const wx = Math.sin(camYaw) * f - Math.cos(camYaw) * s, wz = Math.cos(camYaw) * f + Math.sin(camYaw) * s;
      const l = Math.max(1, Math.hypot(wx, wz));
      moveUnit(u, dt, wx / l, wz / l, input.boost, input.jump, input.saw);
      updateWeapons(u, dt, input.fire1, input.fire2);
      const sPress = input.super && !u.sup.prev; u.sup.prev = input.super; updateSuper(u, dt, sPress);
    }

    // ---------- AI ----------
    // true line of sight from chest to chest, so pilots see and shoot up at rooftops and down from them
    function sees(u, e) {
      const y0 = u.pos.y + u.mech.topY * 0.75, dy = e.pos.y + e.mech.topY * 0.6 - y0;
      return MG.segBoxes(cols, u.pos.x, y0, u.pos.z, e.pos.x - u.pos.x, dy, e.pos.z - u.pos.z) >= 1;
    }
    function updateAI(u, dt) {
      const ai = u.ai; ai.think -= dt;
      if (ai.think <= 0 || !ai.target || !ai.target.alive) {
        ai.think = 0.6 + Math.random() * 0.4; let best = 1e9; ai.target = null;
        for (const e of units) {
          if (!e.alive || e.team === u.team) continue;
          let d = e.pos.distanceTo(u.pos); if (!sees(u, e)) d += 120;
          if (d < best) { best = d; ai.target = e; }
        }
        // a turret, vehicle, drone or post the other side built is worth shooting when it is the closest thing in view
        for (const st of structs) {
          const e = st.tgt; if (!e || st.team === u.team) continue;
          const d = e.pos.distanceTo(u.pos) + 25; if (d < best && d < 190 && sees(u, e)) { best = d; ai.target = e; }
        }
      }
      const tg = ai.target; let wx = 0, wz = 0, f1 = false, f2 = false, seen = false;
      // capture mode: every few seconds pick a beacon worth walking to, one the team does not hold yet if there is one
      if (beacons.length) {
        ai.goalT = (ai.goalT || 0) - dt;
        if (ai.goalT <= 0 || !ai.goal) {
          ai.goalT = 3 + Math.random() * 4; let best = 1e9;
          for (const b of beacons) { const d = Math.hypot(b.x - u.pos.x, b.z - u.pos.z) + (b.owner === u.team ? 260 : 0) + Math.random() * 90; if (d < best) { best = d; ai.goal = b; } }
        }
      }
      if (tg) {
        const dx = tg.pos.x - u.pos.x, dz = tg.pos.z - u.pos.z, dist = Math.hypot(dx, dz) || 1;
        const los = sees(u, tg); seen = los;
        if (los) {
          ai.node = null;
          const nx = dx / dist, nz = dz / dist;
          ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafeT = 1.5 + Math.random() * 3; ai.strafe = -ai.strafe; }
          const adv = dist > ai.range * 1.15 ? 1 : dist < ai.range * 0.65 ? -0.8 : 0;
          wx = nx * adv - nz * ai.strafe * 0.7; wz = nz * adv + nx * ai.strafe * 0.7;
          // lead moving targets and wobble the aim a little so the AI can miss
          ai.errT -= dt; if (ai.errT <= 0) { ai.errT = 0.5; const e = (1.25 - ai.skill) * (4 + dist * 0.035); ai.err.set((Math.random() - 0.5) * e, (Math.random() - 0.5) * e * 0.6, (Math.random() - 0.5) * e); }
          const w0 = u.stats.weapons[0], lead = w0 && w0.def.speed ? dist / w0.def.speed : 0;
          centerOf(tg, u.aim); u.aim.x += tg.vel.x * lead + ai.err.x; u.aim.y += ai.err.y; u.aim.z += tg.vel.z * lead + ai.err.z;
          let off = turnToward(u, Math.atan2(u.aim.x - u.pos.x, u.aim.z - u.pos.z), dt);
          if (u.attach) { u.yaw = wrap(u.attach.yaw + clamp(wrap(u.yaw - u.attach.yaw), -1.05, 1.05)); off = Math.abs(wrap(Math.atan2(u.aim.x - u.pos.x, u.aim.z - u.pos.z) - u.yaw)) - 0.3; }
          if (off < 0.3) for (const w of u.mech.weapons) if (dist < w.def.range * 0.95) { if (w.group === 0) f1 = true; else f2 = true; }
        } else {
          // no line of sight: walk the street grid toward the target
          if (!ai.node || Math.hypot(ai.node.x - u.pos.x, ai.node.z - u.pos.z) < 12) {
            if (ai.node) ai.prev = ai.node;
            ai.node = pickNode(u.pos, ai.prev, tg.pos.x, tg.pos.z);
          }
          const gx = ai.node ? ai.node.x : tg.pos.x, gz = ai.node ? ai.node.z : tg.pos.z;
          const ddx = gx - u.pos.x, ddz = gz - u.pos.z, dl = Math.hypot(ddx, ddz) || 1; wx = ddx / dl; wz = ddz / dl;
          centerOf(tg, u.aim); turnToward(u, Math.atan2(wx, wz), dt);
        }
      }
      if (ai.goal && !u.attach) {
        const b = ai.goal, gdx = b.x - u.pos.x, gdz = b.z - u.pos.z, gd = Math.hypot(gdx, gdz), tdist = tg ? Math.hypot(tg.pos.x - u.pos.x, tg.pos.z - u.pos.z) : 1e9;
        if (gd > BR * 0.5) {
          // head for the beacon unless an enemy is right on top of us; the guns keep tracking whatever is in view
          if (!(seen && tdist < 40)) {
            let gx = b.x, gz = b.z;
            if (gd > 70) { if (!ai.node || Math.hypot(ai.node.x - u.pos.x, ai.node.z - u.pos.z) < 12) { if (ai.node) ai.prev = ai.node; ai.node = pickNode(u.pos, ai.prev, b.x, b.z); } if (ai.node) { gx = ai.node.x; gz = ai.node.z; } }
            const l2 = Math.hypot(gx - u.pos.x, gz - u.pos.z) || 1; wx = (gx - u.pos.x) / l2; wz = (gz - u.pos.z) / l2;
            if (!seen) turnToward(u, Math.atan2(wx, wz), dt);
          }
        } else if (!seen) { wx = 0; wz = 0; }
        else { const k = gd > BR * 0.35 ? 0.8 : 0; wx = wx * 0.5 + gdx / (gd || 1) * k; wz = wz * 0.5 + gdz / (gd || 1) * k; }   // fight from inside the circle
      }
      // gun ports: with an enemy in view and a free wall close by that faces it, step up and shoot through the wall for a while
      ai.wallCd = (ai.wallCd || 0) - dt;
      if (u.attach) {
        const a = u.attach; ai.wallT -= dt; wx = 0; wz = 0;
        ai.blind = seen ? 0 : (ai.blind || 0) + dt;
        if (!tg || (tg.pos.x - a.cx) * a.nx + (tg.pos.z - a.cz) * a.nz < 4 || ai.blind > 1.5 || ai.wallT <= 0 || u.hp < ai.wallHp - 200) { detach(u); ai.wallCd = 7 + Math.random() * 7; }
      } else if (tg && ai.wallCd <= 0 && !u.hasSaw && u.onGround && !ai.goal) {
        ai.wallLook = (ai.wallLook || 0) - dt;
        if (ai.wallLook <= 0) {
          ai.wallLook = 1; ai.wall = null; let best = 42;
          for (const st of structs) {
            if (st.id !== 'b_wall' || units.some(o => o.attach && o.attach.st === st)) continue;
            const c = st.col, cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, d = Math.hypot(cx - u.pos.x, cz - u.pos.z); if (d > best) continue;
            const nx = st.alongX ? 0 : (u.pos.x < cx ? 1 : -1), nz = st.alongX ? (u.pos.z < cz ? 1 : -1) : 0;
            const far = (tg.pos.x - cx) * nx + (tg.pos.z - cz) * nz, lat = Math.abs((tg.pos.x - cx) * nz - (tg.pos.z - cz) * nx);
            if (far < 14 || lat > far * 1.1) continue;
            c.off = true; const clear = sees(u, tg); c.off = false; if (!clear) continue;   // it must be able to see the enemy through the ports
            best = d; ai.wall = { st, x: cx - nx * (WALL.TH / 2 + 3), z: cz - nz * (WALL.TH / 2 + 3) };
          }
        }
        const w = ai.wall;
        if (w && structs.includes(w.st)) {
          const gx = w.x - u.pos.x, gz = w.z - u.pos.z, gl = Math.hypot(gx, gz);
          if (gl < 3.5 && !u.giant) { attachTo(u, w.st); ai.wallT = 6 + Math.random() * 9; ai.wallHp = u.hp; ai.blind = 0; ai.wall = null; wx = 0; wz = 0; }
          else { wx = gx / gl; wz = gz / gl; }
        }
      }
      // slide around whatever we just bumped into, and break out if stuck
      if (u.collided && ai.avoidT <= 0) { ai.avoidT = 0.9; ai.avoidSign = Math.random() > 0.5 ? 1 : -1; }
      if (ai.avoidT > 0) { ai.avoidT -= dt; const c = Math.cos(1.2 * ai.avoidSign), s = Math.sin(1.2 * ai.avoidSign); const x = wx * c - wz * s; wz = wx * s + wz * c; wx = x; }
      ai.stuckT += dt;
      if (ai.stuckT > 1.6) {
        if (Math.hypot(wx, wz) > 0.3 && ai.lastPos.distanceTo(u.pos) < 2) { ai.prev = ai.node; ai.node = null; ai.strafe = -ai.strafe; ai.avoidT = 1.4; ai.avoidSign = -(ai.avoidSign || 1); }
        ai.stuckT = 0; ai.lastPos.copy(u.pos);
      }
      const l = Math.max(1, Math.hypot(wx, wz));
      aimPitch(u, dt);
      // dash when freshly hit or now and then in a fight; hop to dodge, or to clear whatever is in the way
      const hurt = time - u.lastHit < 0.4;
      const dash = !u.attach && u.hasBoost && u.boostCd <= 0 && l > 0.3 && ((hurt && Math.random() < dt * 2.5) || (f1 && Math.random() < dt * 0.35) || (tg && !f1 && Math.random() < dt * 0.2));
      ai.jumpT = (ai.jumpT || 0) - dt;
      if (u.attach) ai.jumpT = 0;
      if (!u.attach && u.hasJump && ai.jumpT <= 0 && u.fuel > 0.6 && ((u.collided && Math.random() < dt * 3) || (hurt && Math.random() < dt * 1.5) || (f1 && Math.random() < dt * 0.25))) ai.jumpT = 0.5 + Math.random() * 0.9;
      const sawing = u.hasSaw && tg && tg.alive && Math.hypot(tg.pos.x - u.pos.x, tg.pos.z - u.pos.z) < u.mech.radius + tg.mech.radius + 7 && Math.abs(wrap(Math.atan2(tg.pos.x - u.pos.x, tg.pos.z - u.pos.z) - u.yaw)) < 0.5;
      moveUnit(u, dt, wx / l, wz / l, dash, ai.jumpT > 0, sawing);
      updateWeapons(u, dt, f1, f2);
      // AI pilots fire their super once it is charged and they have a clear enemy in front of them
      updateSuper(u, dt, f1 && tg && Math.hypot(tg.pos.x - u.pos.x, tg.pos.z - u.pos.z) < (u.mech.sup.kind === 'beam' ? 200 : 320));
    }

    function respawn(u) {
      let best = -1, spot = null;
      for (let i = 0; i < 5; i++) {
        const p = spawnPoint(u.team, i); let near = 1e9;
        for (const e of units) if (e.alive && e !== u) near = Math.min(near, e.pos.distanceTo(p));
        if (near > best) { best = near; spot = p; }
      }
      u.pos.copy(spot); u.vel.set(0, 0, 0); u.vy = 0; u.yaw = u.team === 0 ? 0 : PI; u.hp = u.maxHp; u.shield = u.maxShield; u.alive = true; u.fuel = 1; u.heat = 0; u.burnT = -9; showHeat(u, 0); u.sup.left = 0; u.sup.beamT = 0; u.sup.hatchT = 0; detach(u);
      u.mech.root.visible = true; if (u.barBg) { u.barBg.visible = true; u.barFg.visible = true; }
      if (u.isPlayer) { camYaw = u.yaw; lockT = null; }
    }

    // ---------- HUD ----------
    const wpBox = $('weapons'); wpBox.innerHTML = '';
    const wpEls = player.mech.weapons.map(w => {
      const d = document.createElement('div'); d.className = 'wp';
      d.innerHTML = '<span class="wp-key">' + (w.slot === 'head' ? 'HEAD' : w.group === 0 ? 'ARMS' : 'SHLD') + '</span><span class="wp-name"></span><span class="wp-bar"><i></i></span>';
      d.querySelector('.wp-name').textContent = w.def.name; wpBox.appendChild(d); return d.querySelector('i');
    });
    $('sh-row').hidden = !player.maxShield; $('fuel-row').hidden = !player.hasJump; $('boost-row').hidden = !player.hasBoost;
    $('btn-boost').hidden = !player.hasBoost; $('btn-jump').hidden = !player.hasJump; $('btn-next').hidden = true; $('btn-saw').hidden = !player.hasSaw; $('btn-lock').hidden = true;
    $('btn-alt').hidden = !player.mech.weapons.some(w => w.group === 1);
    $('feed').innerHTML = ''; $('score-goal').textContent = gm === 'capture' ? 'Hold 3 beacons. First to ' + CAP_GOAL : bossTeam < 0 ? 'Most kills wins' : bossTeam === 0 ? 'Survive until time runs out' : 'Destroy ' + giantUnit.name.replace(/^The /, 'the ') + ' in time';
    $('bossbar').hidden = !giantUnit; if (giantUnit) { $('boss-name').textContent = giantUnit.isPlayer ? 'You are the giant' : giantUnit.name; $('bossbar').className = giantUnit.team === 0 ? 'ally' : ''; }
    let supShown = -1;
    const radar = $('radar'), rg = radar.getContext('2d');
    const right = new T.Vector3();
    // damage numbers: what your hits did, in the colour of the scope ring at that range
    let dnBox = $('dmgnums'); if (!dnBox) { dnBox = document.createElement('div'); dnBox.id = 'dmgnums'; $('hud').appendChild(dnBox); } dnBox.innerHTML = '';
    const dnPool = [], dnLive = []; for (let i = 0; i < 14; i++) { const el = document.createElement('div'); el.className = 'dn'; el.hidden = true; dnBox.appendChild(el); dnPool.push({ el, life: 0, pos: new T.Vector3() }); }
    function updateDmgNums(dt) {
      for (const u of units) {
        const n = u.dn; if (!n || n.a <= 0) continue; n.t -= dt; if (n.t > 0) continue;
        const d = dnPool.pop() || dnLive.shift();
        d.pos.set(u.pos.x + (Math.random() - 0.5) * 3, u.pos.y + u.mech.topY + 3.5, u.pos.z + (Math.random() - 0.5) * 3); d.life = 0.9;
        d.el.textContent = Math.max(1, Math.round(n.a)); d.el.className = 'dn m' + (n.m === 2 ? 2 : n.m === 1.5 ? 15 : n.m === 1 ? 1 : 0) + (n.a >= 300 ? ' big' : ''); d.el.hidden = false; dnLive.push(d); n.a = 0;
      }
      for (let i = dnLive.length - 1; i >= 0; i--) {
        const d = dnLive[i]; d.life -= dt; d.pos.y += dt * 5;
        tv.copy(d.pos).project(camera);
        if (d.life <= 0) { d.el.hidden = true; dnLive.splice(i, 1); dnPool.push(d); continue; }
        d.el.style.visibility = tv.z < 1 && Math.abs(tv.x) < 1.1 && Math.abs(tv.y) < 1.1 ? 'visible' : 'hidden';
        d.el.style.left = ((tv.x * 0.5 + 0.5) * 100).toFixed(2) + '%'; d.el.style.top = ((0.5 - tv.y * 0.5) * 100).toFixed(2) + '%'; d.el.style.opacity = Math.min(1, d.life * 2.5);
      }
    }
    function updateHud(dt) {
      updateDmgNums(dt);
      // bars over other mechs
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      for (const u of units) {
        if (!u.barBg || !u.alive) continue;
        const d = u.pos.distanceTo(camera.position); const vis = d < 420; u.barBg.visible = u.barFg.visible = vis; if (!vis) continue;
        const w = clamp(d * 0.05, 5, 14), hgt = w * 0.09, y = u.pos.y + u.mech.topY + 2.4;
        u.barBg.position.set(u.pos.x, y, u.pos.z); u.barBg.scale.set(w + hgt, hgt * 2, 1);
        u.barFg.position.set(u.pos.x, y, u.pos.z).addScaledVector(right, -w / 2); u.barFg.scale.set(Math.max(0.001, w * u.hp / u.maxHp), hgt, 1);
      }
      $('crosshair').className = (player.hasLock ? 'lockmod ' : '') + (lockT ? 'locked ' : '') + (hoverEnemy && player.alive ? (hoverDist < NEAR ? 'near ' : hoverDist < MID ? 'mid ' : 'far ') : '') + (hitMark > 0 ? 'hit' : ''); hitMark -= dt;
      $('btn-lock').hidden = !lockT;
      const sp = player.sup, sReady = sp.uses > 0 && sp.cool <= 0 && sp.hatchT <= 0;
      $('super-fill').style.transform = 'scaleX(' + (sp.uses > 0 ? clamp(1 - sp.cool / SUPER.cool, 0, 1) : 0) + ')'; $('super-row').classList.toggle('ready', sReady); $('btn-super').hidden = !sReady;
      if (sp.uses !== supShown) { supShown = sp.uses; $('super-label').textContent = 'Super ×' + sp.uses; }
      wpEls.forEach((el, i) => { const w = player.mech.weapons[i]; el.style.transform = 'scaleX(' + clamp(1 - w.cd / w.def.interval, 0, 1) + ')'; });
      $('hp-fill').style.transform = 'scaleX(' + player.hp / player.maxHp + ')';
      if (player.maxShield) $('sh-fill').style.transform = 'scaleX(' + player.shield / player.maxShield + ')';
      if (player.hasJump) $('fuel-fill').style.transform = 'scaleX(' + Math.max(0, player.fuel) + ')';
      if (player.hasBoost) $('boost-fill').style.transform = 'scaleX(' + clamp(1 - player.boostCd / 4.5, 0, 1) + ')';
      hudT -= dt; if (hudT > 0) return; hudT = 0.12;
      $('hp-text').textContent = Math.ceil(player.hp) + ' / ' + player.maxHp;
      if (giantUnit) $('boss-fill').style.transform = 'scaleX(' + Math.max(0, giantUnit.hp / giantUnit.maxHp) + ')';
      $('score-a').textContent = score[0]; $('score-b').textContent = score[1];
      const tl = Math.max(0, Math.ceil(timeLeft)); $('timer').textContent = Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
      $('speed').textContent = Math.round(Math.hypot(player.vel.x, player.vel.z) * 3.6) + ' km/h';
      const rs = $('respawn'); rs.hidden = player.alive; if (!player.alive) rs.textContent = 'Mech destroyed. Redeploying in ' + Math.ceil(player.respawnT);
      // radar: you in the middle, up is where you are looking
      const R = radar.width / 2, k = R / 190; rg.clearRect(0, 0, R * 2, R * 2);
      rg.fillStyle = 'rgba(8,14,20,0.55)'; rg.beginPath(); rg.arc(R, R, R - 1, 0, 7); rg.fill();
      rg.strokeStyle = 'rgba(160,200,220,0.35)'; rg.lineWidth = 1; rg.beginPath(); rg.arc(R, R, R - 1, 0, 7); rg.moveTo(R, R); rg.arc(R, R, R * 0.5, 0, 7); rg.stroke();
      const cs = Math.cos(camYaw), sn = Math.sin(camYaw);
      for (const u of units) {
        if (!u.alive) continue; const dx = u.pos.x - player.pos.x, dz = u.pos.z - player.pos.z;
        let rx = -(dx * cs - dz * sn) * k, ry = -(dx * sn + dz * cs) * k; const rl = Math.hypot(rx, ry); if (rl > R - 5) { rx *= (R - 5) / rl; ry *= (R - 5) / rl; }
        rg.fillStyle = u.isPlayer ? '#ffffff' : u.team === 0 ? '#35c8ff' : '#ff4a3a'; rg.beginPath(); rg.arc(R + rx, R + ry, u.isPlayer ? 3.5 : 3, 0, 7); rg.fill();
      }
      beacons.forEach((b, i) => {
        const col = b.owner === 0 ? '#35c8ff' : b.owner === 1 ? '#ff4a3a' : '#c9d2da'; bDots.children[i].style.background = col;
        const dx = b.x - player.pos.x, dz = b.z - player.pos.z; let rx = -(dx * cs - dz * sn) * k, ry = -(dx * sn + dz * cs) * k; const rl = Math.hypot(rx, ry); if (rl > R - 6) { rx *= (R - 6) / rl; ry *= (R - 6) / rl; }
        rg.strokeStyle = col; rg.lineWidth = 2; rg.strokeRect(R + rx - 4, R + ry - 4, 8, 8);
      });
    }

    function finish(forfeit) {
      if (over) return; over = true;
      // with a giant on the field the only question is whether it is still standing at the end
      const win = !forfeit && (giantUnit ? (giantUnit.alive ? bossTeam === 0 : bossTeam === 1) : score[0] > score[1]), draw = !forfeit && !giantUnit && !L && score[0] === score[1];
      const credits = L ? Math.round(win ? L.pay : player.kills * 30 + player.dmg / 60) : forfeit ? Math.round(player.kills * 40 + player.dmg / 40) : Math.round((120 + player.kills * 70 + player.dmg / 25 + (win ? 350 : draw ? 120 : 0)) * DIFF.pay);
      onEnd({ mode: gm, level: L, bossTeam, win, draw, forfeit, credits, kills: player.kills, deaths: player.deaths, dmg: Math.round(player.dmg), score: score.slice(), time: Math.round(time), streak: player.best || 0, stuns: player.stuns || 0, grabs: player.grabs || 0, map: city.map, difficulty: save.difficulty || 'normal' });
    }

    return {
      scene, camera, player, units,
      update(dt) {
        if (over) { fx.update(dt); return; }
        time += dt; timeLeft -= dt;
        ringLook();
        { const pc = player.attach && player.attach.col; if (pc) pc.off = true; updatePlayer(dt); if (pc) pc.off = false; }   // at a wall you see, aim, lock and shoot through the gun ports
        if (!player.alive) { player.mech.root.updateMatrixWorld(true); Sfx.hum(0, false); }
        for (const u of units) {
          if (!u.alive) { if (u.giant) continue; u.respawnT -= dt; if (u.respawnT <= 0) respawn(u); continue; }
          if (u.ai) { const ac = u.attach && u.attach.col; if (ac) ac.off = true; updateAI(u, dt); if (ac) ac.off = false; }
        }
        // keep mechs from walking through each other
        for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
          const a = units[i], b = units[j]; if (!a.alive || !b.alive || Math.abs(a.pos.y - b.pos.y) > 6) continue;
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.mech.radius + b.mech.radius;
          if (d < min && d > 0.01) { const p = (min - d) / 2; a.pos.x -= dx / d * p; a.pos.z -= dz / d * p; b.pos.x += dx / d * p; b.pos.z += dz / d * p; }
        }
        city.traffic.update(dt, units, carBoom); updateCarFires(dt); city.demolition.update(dt, fx, crushUnder, rumble);
        if (beacons.length) updateBeacons(dt);
        updateBuild(dt); updateShots(dt); fx.update(dt); city.update(player.pos); updateHud(dt);
        if (timeLeft <= 0 || bossDown || (beacons.length && (score[0] >= CAP_GOAL || score[1] >= CAP_GOAL))) finish(false);
      },
      resize() { camera.aspect = engine.w / engine.h; camera.updateProjectionMatrix(); },
      forfeit() { finish(true); },
      debug: { build: (id, u) => { const w = u || player, had = w.bricks; w.bricks = 999; const ok = build(w, MG.CATALOG[id]); w.bricks = had; return ok; }, bricks: v => { if (v !== undefined) player.bricks = v; return player.bricks; }, structs, beacons, end: () => { timeLeft = 0; }, super: v => { if (v !== undefined) { player.sup.uses = v; player.sup.cool = 0; } return player.sup.uses; }, score, damage, units, traffic: city.traffic, demolition: city.demolition, cols, cam: () => ({ camYaw, camPitch, pos: camera.position.toArray(), pivot: pivot.toArray(), topY: player.mech.topY }) }
    };
  };
})(window.MG);
