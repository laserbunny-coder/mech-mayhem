// Mech Mayhem: Alien run, a side-scrolling mini game. Your mech is shrunk down, keeps only its two arm weapons,
// and fights along an alien world to the hive at the far end. It drives the same HUD and controls as a battle.
(function (MG) {
  'use strict';
  const T = THREE, PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $ = id => document.getElementById(id);
  const SCALE = 0.45, GRAV = 46, JUMP = 21.5;
  MG.RUN_COST = 100; MG.RUN_PRIZE = 1000;
  MG.RUN_STAGES = [
    { name: 'The crater', desc: 'A first push across broken ground. Crawlers and a few spitters.', len: 380, pay: 400 },
    { name: 'Spore fields', desc: 'Wider gaps, more spitters, and flyers that dive at you.', len: 500, pay: 700 },
    { name: 'The hive', desc: 'The nest itself. Everything the aliens have, and the biggest heart at the end.', len: 620, pay: 1100 }
  ];

  // the guns and modules picked for the run in the Arcade menu; it starts as whatever the mech is carrying
  MG.RUN_MODS = ['jumpjets', 'booster'];
  MG.runKit = function (save) {
    const lo = save.loadout, k = save.runKit || (save.runKit = { L: lo.armL, R: lo.armR, m1: MG.RUN_MODS.includes(lo.mod1) ? lo.mod1 : null, m2: MG.RUN_MODS.includes(lo.mod2) ? lo.mod2 : null });
    ['L', 'R'].forEach(a => { const d = MG.weaponDef(save, k[a]); if (!d || d.kind !== 'weapon' || !(d.custom || save.owned.includes(k[a]))) k[a] = null; });
    ['m1', 'm2'].forEach(a => { if (!MG.RUN_MODS.includes(k[a]) || !save.owned.includes(k[a])) k[a] = null; });
    return k;
  };
  MG.Runner = function (engine, save, onEnd, opts) {
    const stage = clamp((opts && opts.stage) || 0, 0, MG.RUN_STAGES.length - 1), ST = MG.RUN_STAGES[stage];
    let seed = 9173 + stage * 7919; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const input = MG.input, Sfx = MG.Sfx;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, engine.w / engine.h, 0.5, 900);
    scene.background = new T.Color(0x2a1638); scene.fog = new T.Fog(0x2a1638, 90, 320); scene.environment = engine.env;
    scene.add(new T.HemisphereLight(0xd9b8ff, 0x24402f, 0.85));
    const sun = new T.DirectionalLight(0xffe2c4, 1.2); sun.castShadow = true; sun.shadow.mapSize.set(engine.touch ? 1024 : 2048, engine.touch ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 50; sc.bottom = -30; sc.near = 5; sc.far = 260; sun.shadow.bias = -0.0008; scene.add(sun); scene.add(sun.target);
    const fx = MG.FX(scene);
    const tv = new T.Vector3(), tv2 = new T.Vector3(), muz = new T.Vector3();

    // ---------- the level: slabs of ground with gaps, steps and ledges ----------
    const solids = [], checkpoints = [0], aliens = [], shots = [], pickups = [];
    const rockM = new T.MeshStandardMaterial({ color: 0x4a3558, roughness: 0.95 }), mossM = new T.MeshStandardMaterial({ color: 0x1d5a48, roughness: 1, metalness: 0, envMapIntensity: 0.2 }), ledgeM = new T.MeshStandardMaterial({ color: 0x6a4a78, roughness: 0.85 });
    function slab(x0, x1, top, ledge) {
      const y0 = ledge ? top - 1 : -40, m = new T.Mesh(new T.BoxGeometry(x1 - x0, top - y0, ledge ? 7 : 16), ledge ? ledgeM : rockM); m.position.set((x0 + x1) / 2, (top + y0) / 2, 0); m.receiveShadow = true; m.castShadow = !!ledge; scene.add(m);
      const cap = new T.Mesh(new T.BoxGeometry(x1 - x0 + 0.3, 0.35, ledge ? 7.3 : 16.3), mossM); cap.position.set((x0 + x1) / 2, top - 0.1, 0); cap.receiveShadow = true; scene.add(cap);
      const s = { x0, x1, y0, y1: top }; solids.push(s); return s;
    }
    // towers and walls are stacks of blocks that can be shot apart; whatever rests on a broken block falls
    const BS = 2.4, blocks = [], blockG = new T.BoxGeometry(BS - 0.1, BS - 0.1, 6.4), blockMs = [0x3f6b6a, 0x35595c, 0x4a7a72].map(c => new T.MeshStandardMaterial({ color: c, roughness: 0.85, envMapIntensity: 0.3 }));
    function block(bx, by) { const m = new T.Mesh(blockG, blockMs[(blocks.length * 7 + Math.round(by)) % 3]); m.position.set(bx + BS / 2, by + BS / 2, 0); m.castShadow = m.receiveShadow = true; scene.add(m); const b = { x0: bx, x1: bx + BS, y0: by, y1: by + BS, hp: 120 + stage * 40, m, block: true, vy: 0, flash: 0 }; solids.push(b); blocks.push(b); return b; }
    function tower(tx, base, w, h) { let top = null; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const b = block(tx + i * BS, base + j * BS); if (i === 0 && j === h - 1) top = b; } return top; }
    function breakBlock(b) {
      if (b.dead) return; b.dead = true; solids.splice(solids.indexOf(b), 1); blocks.splice(blocks.indexOf(b), 1); scene.remove(b.m);
      tv.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 1); fx.spark(tv, 0x9fe0d0, 6); fx.smoke(tv, 1.6, 0x4a6a66); Sfx.play('hit', 0.5);
      for (const o of blocks) if (o.x0 < b.x1 - 0.1 && o.x1 > b.x0 + 0.1 && o.y0 >= b.y1 - 0.1) o.fall = true;
    }
    function hitBlock(b, dmg) { if (!b || !b.block || b.dead) return; b.hp -= dmg; b.flash = 0.08; b.m.scale.setScalar(0.93); if (b.hp <= 0) breakBlock(b); }
    const solidAt = (px, py) => { for (const s of solids) if (px > s.x0 && px < s.x1 && py > s.y0 && py < s.y1) return s; return null; };
    function support(px, py) { let best = null; for (const s of solids) if (px >= s.x0 - 0.3 && px <= s.x1 + 0.3 && s.y1 <= py + 0.6 && (!best || s.y1 > best.y1)) best = s; return best; }
    const spawns = [];
    let x = -30, gy = 0;
    slab(x, 44, 0); x = 44;
    while (x < ST.len) {
      // gaps and steps are kept small enough for the slowest, heaviest mech to clear
      const gap = 4.5 + rnd() * (1.5 + stage), len = 26 + rnd() * 26, step = [-3, 0, 0, 3][Math.floor(rnd() * 4)];
      x += gap; gy = clamp(gy + (gap > 6 && step > 0 ? 0 : step), 0, 9);
      const s = slab(x, x + len, gy); checkpoints.push(x + 4);
      // a ledge to climb on, sometimes
      let lx0 = 1e9, lx1 = -1e9; const first = spawns.length;
      if (rnd() < 0.45) { const lw = 8 + rnd() * 6, lx = x + 5 + rnd() * (len - lw - 10), ly = gy + 5.2 + rnd() * 1.5; const l = slab(lx, lx + lw, ly, true); lx0 = lx; lx1 = lx + lw; if (rnd() < 0.6) spawns.push({ k: 'spitter', x: lx + lw / 2, s: l }); }
      const n = 2 + Math.floor(rnd() * (2 + stage));
      for (let i = 0; i < n; i++) spawns.push({ k: rnd() < 0.72 - stage * 0.08 ? 'crawler' : 'spitter', x: x + 6 + rnd() * (len - 10), s });
      if (stage > 0 && rnd() < 0.3 + stage * 0.2) spawns.push({ k: 'flyer', x: x + len / 2, y: gy + 13 + rnd() * 4 });
      // a watchtower with a spitter on top, or a low wall, and sometimes a pod beside it that blows up
      if (len > 30) {
        const w = rnd() < 0.4 ? 1 : 2, h = 2 + Math.floor(rnd() * (2 + Math.min(2, stage + 1))), tx = x + 12 + Math.floor(rnd() * (len - 22 - w * BS));
        if (tx + w * BS + 1 < lx0 || tx - 1 > lx1) {
          for (let i = first; i < spawns.length; i++) { const sp = spawns[i]; if (sp.s === s && sp.x > tx - 1.6 && sp.x < tx + w * BS + 1.6) sp.x = tx - 3 - rnd() * 3; }
          const top = tower(tx, gy, w, h); spawns.push({ k: 'spitter', x: tx + w * BS / 2, s: top });
          if (rnd() < 0.55) spawns.push({ k: 'pod', x: tx + (rnd() < 0.5 ? -1.5 : w * BS + 1.5), s });
        }
      }
      x += len;
    }
    x += 5; const arena = slab(x, x + 86, 0); checkpoints.push(x + 4); slab(x + 86, x + 130, 40);
    const heartX = x + 66, endX = x + 84;
    tower(heartX - 20, 0, 2, 3); spawns.push({ k: 'pod', x: heartX - 22, s: arena });
    // scenery behind the path: spires, glowing pods and two moons
    const spireM = new T.MeshStandardMaterial({ color: 0x3a2350, roughness: 1 }), farM = new T.MeshBasicMaterial({ color: 0x1f0f2c, fog: true }), podM = new T.MeshBasicMaterial({ color: 0x7dffb0 });
    for (let i = 0; i < 70; i++) { const h = 14 + rnd() * 40, m = new T.Mesh(new T.ConeGeometry(3 + rnd() * 5, h, 5), i % 2 ? spireM : farM); m.position.set(-40 + rnd() * (endX + 120), h / 2 - 12, -(i % 2 ? 22 + rnd() * 20 : 60 + rnd() * 70)); m.rotation.z = (rnd() - 0.5) * 0.25; scene.add(m); }
    for (let i = 0; i < 40; i++) { const m = new T.Mesh(new T.SphereGeometry(0.5 + rnd() * 0.7, 8, 6), podM); m.position.set(rnd() * (endX + 60), 1 + rnd() * 16, -14 - rnd() * 26); scene.add(m); }
    [[-120, 150, 0xffd9a8, 26], [260, 120, 0xa8c8ff, 12]].forEach(m => { const o = new T.Mesh(new T.SphereGeometry(m[3], 20, 14), new T.MeshBasicMaterial({ color: m[2], fog: false })); o.position.set(m[0], m[1], -420); camera.add(o); });
    scene.add(camera);
    const floorFog = new T.Mesh(new T.PlaneGeometry(3000, 400), new T.MeshBasicMaterial({ color: 0x5a2f7a, transparent: true, opacity: 0.55 })); floorFog.rotation.x = -PI / 2; floorFog.position.y = -14; scene.add(floorFog);

    // ---------- the player: the pilot's own mech, shrunk, arms only ----------
    const kit = MG.runKit(save), lo = Object.assign({}, save.loadout, { armL: kit.L, armR: kit.R, mod1: kit.m1, mod2: kit.m2, shL: null, shR: null, head: null });
    const mech = MG.buildMech(lo, save, { team: 0x35c8ff, unique: true, giant: SCALE }); scene.add(mech.root);
    mech.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const st = mech.stats, mods = st.mods;
    const P = { x: 8, y: 0, vx: 0, vy: 0, on: true, face: 1, aim: 0, hp: st.hp, maxHp: st.hp, lives: (opts && opts.lives) || 3, alive: true, deadT: 0, jumps: 0, jumpHeld: false, dashT: 0, dashCd: 0, safeT: 0, hw: 1.25, h: Math.max(3.4, mech.topY), cp: 0, kills: 0, dmg: 0 };
    const speed = clamp(8 + st.speed * 0.45, 10, 17), maxJumps = mods.includes('jumpjets') ? 2 : 1, hasDash = mods.includes('booster');
    const reticle = new T.Mesh(new T.RingGeometry(0.42, 0.56, 20), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false })); reticle.renderOrder = 20; scene.add(reticle);

    // ---------- aliens ----------
    const skin = [0x58c44a, 0xc4a23a, 0xb44ac4].map(c => new T.MeshStandardMaterial({ color: c, roughness: 0.6, emissive: 0x000000 })), eyeM = new T.MeshBasicMaterial({ color: 0xfff27a }), darkM = new T.MeshStandardMaterial({ color: 0x1d1426, roughness: 0.8 }), heartM = new T.MeshStandardMaterial({ color: 0xd8344a, roughness: 0.4, emissive: 0x5a0a16 }), podSkin = new T.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.4, emissive: 0xa03400 });
    const G = { ball: new T.SphereGeometry(1, 12, 9), leg: new T.BoxGeometry(0.22, 1.3, 0.22), cone: new T.ConeGeometry(0.9, 3.2, 8), wing: new T.BoxGeometry(2.2, 0.12, 1.1), spike: new T.ConeGeometry(0.7, 4, 6) };
    const part = (g, geo, mat, px, py, pz, sx, sy, sz) => { const m = new T.Mesh(geo, mat); m.position.set(px, py, pz); if (sx) m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); return m; };
    function addAlien(k, ax, ay, s) {
      const g = new T.Group(), a = { k, g, x: ax, y: ay, vx: 0, vy: 0, s, t: rnd() * 6, cd: 1 + rnd() * 2, stun: 0, punch: 0, dir: -1, home: ax };
      if (k === 'crawler') { a.hp = 240 + stage * 110; a.r = 1.3; a.cy = 0.9; part(g, G.ball, skin[0], 0, 0.9, 0, 1.5, 0.8, 1.1); a.legs = []; for (let i = 0; i < 6; i++) a.legs.push(part(g, G.leg, darkM, (i % 3 - 1) * 0.9, 0.5, i < 3 ? 0.9 : -0.9)); part(g, G.ball, eyeM, 1.2, 1.2, 0.4, 0.2, 0.2, 0.2); part(g, G.ball, eyeM, 1.2, 1.2, -0.4, 0.2, 0.2, 0.2); }
      else if (k === 'spitter') { a.hp = 360 + stage * 140; a.r = 1.4; a.cy = 2.2; part(g, G.cone, skin[1], 0, 1.6, 0); a.head = part(g, G.ball, skin[1], 0, 3.3, 0, 1, 0.9, 1); part(g, G.ball, eyeM, 0.8, 3.5, 0, 0.3, 0.3, 0.3); part(g, G.ball, darkM, 0, 0.3, 0, 1.3, 0.35, 1.3); }
      else if (k === 'flyer') { a.hp = 180 + stage * 80; a.r = 1.2; a.cy = 0; a.base = ay; part(g, G.ball, skin[2], 0, 0, 0, 1.1, 0.8, 0.9); a.wings = [part(g, G.wing, darkM, 0, 0.3, 1.2), part(g, G.wing, darkM, 0, 0.3, -1.2)]; part(g, G.ball, eyeM, 0.9, 0.2, 0, 0.25, 0.25, 0.25); }
      else if (k === 'pod') { a.hp = 30; a.r = 1.1; a.cy = 1.1; a.pod = true; part(g, G.ball, podSkin, 0, 1.1, 0, 1.05, 1.3, 1.05); part(g, G.ball, darkM, 0, 0.2, 0, 1.2, 0.3, 1.2); }
      else { a.hp = a.maxHp = 8000 + stage * 4000; a.r = 5.5; a.cy = 6; a.boss = true; part(g, G.ball, darkM, 0, 0.8, 0, 8, 1.6, 6); a.core = part(g, G.ball, heartM, 0, 6, 0, 5, 5, 5); for (let i = 0; i < 7; i++) { const an = i / 7 * PI * 2, sp = part(g, G.spike, darkM, Math.cos(an) * 5.4, 6 + Math.sin(an) * 5.4, 0); sp.rotation.z = an - PI / 2; } }
      g.position.set(ax, ay, 0); scene.add(g); aliens.push(a); return a;
    }
    spawns.forEach(sp => addAlien(sp.k, sp.x, sp.k === 'flyer' ? sp.y : sp.s.y1, sp.s));
    const heart = addAlien('heart', heartX, 0, arena);
    const orbG = new T.SphereGeometry(0.55, 8, 6), orbM = new T.MeshBasicMaterial({ color: 0x9dff5a });
    function spit(ax, ay, tx, ty, sp) { const d = Math.hypot(tx - ax, ty - ay) || 1, m = new T.Mesh(orbG, orbM); m.position.set(ax, ay, 0); scene.add(m); shots.push({ m, x: ax, y: ay, vx: (tx - ax) / d * sp, vy: (ty - ay) / d * sp, life: 5, foe: true, dmg: 110 + stage * 25, r: 0.6 }); }

    // ---------- shooting ----------
    const tracerG = new T.BoxGeometry(1.6, 0.12, 0.12), ballG = new T.SphereGeometry(0.35, 8, 6), rocketG = new T.CylinderGeometry(0.12, 0.12, 1.1, 6); rocketG.rotateZ(PI / 2);
    const tracerM = new T.MeshBasicMaterial({ color: 0xffd27a }), shellM = new T.MeshBasicMaterial({ color: 0x2a2a2a }), plasmaM = new T.MeshBasicMaterial({ color: 0x7dffb0 }), rocketM = new T.MeshBasicMaterial({ color: 0xf2f2f2 }), hamM = new T.MeshStandardMaterial({ color: 0x555a60, roughness: 0.5, metalness: 0.5 });
    const inSolid = (px, py) => !!solidAt(px, py);
    function hurt(a, dmg, stun) {
      if (a.dead) return; a.hp -= dmg; a.punch = 1; P.dmg += dmg; if (stun && !a.boss) a.stun = stun;
      if (a.hp <= 0) {
        a.dead = true; scene.remove(a.g); if (a.pod) { blast(a.x, a.y + 1.1, 6.5, 650); if (P.alive && Math.hypot(P.x - a.x, P.y + P.h / 2 - a.y - 1) < 6.5) hitPlayer(220); shake = 1; return; } P.kills++; tv.set(a.x, a.y + a.cy, 0); fx.explosion(tv, a.boss ? 14 : 3); fx.spark(tv, 0x9dff5a, a.boss ? 30 : 8); Sfx.play('boom', a.boss ? 1 : 0.5);
        if (!a.boss && Math.random() < 0.16) { const m = new T.Mesh(orbG, new T.MeshBasicMaterial({ color: 0x4dd0ff })); m.position.set(a.x, a.y + 1.2, 0); scene.add(m); pickups.push({ m, x: a.x, y: a.y + 1.2 }); }
      }
    }
    // first alien or wall along a ray; returns the distance
    function ray(ox, oy, dx, dy, max, each) {
      let best = max, hit = null, wall = null;
      for (let d = 0; d < max; d += 0.8) { const w = solidAt(ox + dx * d, oy + dy * d); if (w) { best = d; wall = w; break; } }
      for (const a of aliens) {
        if (a.dead) continue; const lx = a.x - ox, ly = a.y + a.cy - oy, t = lx * dx + ly * dy; if (t < 0 || t > best) continue;
        if (Math.hypot(lx - dx * t, ly - dy * t) < a.r + 0.3) { if (each) each(a); else { best = t; hit = a; wall = null; } }
      }
      return { t: best, hit, wall };
    }
    function blast(bx, by, r, dmg, stun) { for (const b of blocks.slice()) if (Math.hypot((b.x0 + b.x1) / 2 - bx, (b.y0 + b.y1) / 2 - by) < r + 1.2) hitBlock(b, dmg * (stun ? 3 : 1)); for (const a of aliens) if (!a.dead && Math.hypot(a.x - bx, a.y + a.cy - by) < r + a.r) hurt(a, dmg, stun); tv.set(bx, by, 0); fx.explosion(tv, r * 0.8); Sfx.play('boom', 0.45); }
    function fire(w, dt) {
      const d = w.def, k = d.fire, dx = Math.cos(P.aim) * P.face, dy = Math.sin(P.aim);
      muz.copy(w.muzzles[w.mi++ % w.muzzles.length]); w.pivot.localToWorld(muz); const ox = muz.x, oy = muz.y; muz.z *= 0.4;
      const proj = (mesh, sp, extra, spread) => { const an = Math.atan2(dy, dx) + (spread ? (Math.random() - 0.5) * spread : 0); mesh.position.copy(muz); mesh.rotation.z = an; scene.add(mesh); shots.push(Object.assign({ m: mesh, x: ox, y: oy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 2.2, dmg: d.dmg, r: 0.3 }, extra || {})); };
      w.kick = 1;
      if (k === 'flame') {
        w.kick = 0.15; const r = ray(ox, oy, dx, dy, 17, a => hurt(a, d.dmg * 0.8 * dt)); hitBlock(r.wall, d.dmg * 0.8 * dt);
        for (let i = 0; i < 2; i++) { tv2.set(dx * 34 + (Math.random() - 0.5) * 6, dy * 34 + (Math.random() - 0.5) * 6 + 2, 0); fx.spawn(muz, Math.random() < 0.4 ? 0xfff0a0 : 0xff7a1e, 0.8, Math.max(0.1, r.t / 34), { vel: tv2, grow: 6, alpha: 0.6 }); }
        Sfx.play('flame', 0.8); return;
      }
      if (k === 'beam' || k === 'rail') {
        const max = k === 'rail' ? 90 : 46, r = k === 'rail' ? ray(ox, oy, dx, dy, max, a => hurt(a, d.dmg)) : ray(ox, oy, dx, dy, max);
        if (r.hit) hurt(r.hit, d.dmg); hitBlock(r.wall, d.dmg); tv.set(ox + dx * r.t, oy + dy * r.t, 0); fx.beam(muz, tv, k === 'rail' ? 0xbfe9ff : 0x6affc0, k === 'rail' ? 0.5 : 0.14, k === 'rail' ? 0.3 : 0.07); fx.spark(tv, 0xffe0a0, 1); Sfx.play(k, 0.8); return;
      }
      if (k === 'grapple') {
        const r = ray(ox, oy, dx, dy, 44); tv.set(ox + dx * r.t, oy + dy * r.t, 0); fx.beam(muz, tv, 0xc8d2dc, 0.2, 0.18);
        if (r.hit) { hurt(r.hit, 240, 1.2); if (!r.hit.boss && !r.hit.dead) { r.hit.x = P.x + P.face * 3.5; if (r.hit.k !== 'flyer') { r.hit.y = P.y; r.hit.s = support(r.hit.x, P.y + 0.2) || r.hit.s; } } } else hitBlock(r.wall, 240);
        Sfx.play('scatter', 0.8); return;
      }
      if (k === 'scatter') { for (let i = 0; i < d.pellets; i++) proj(new T.Mesh(tracerG, tracerM), 80, { life: 0.5 }, 0.3); fx.muzzle(muz, 0xffd27a, 2.4); Sfx.play('scatter', 0.9); return; }
      if (k === 'rocket') { for (let i = 0; i < Math.min(4, d.salvo || 1); i++) proj(new T.Mesh(rocketG, rocketM), 34, { splash: 4.5, seek: true, smoke: true, life: 3 }, 0.5); fx.muzzle(muz, 0xffb060, 2); Sfx.play('rocket', 0.9); return; }
      if (k === 'shell') { proj(new T.Mesh(ballG, shellM), 52, { g: 22, splash: 6, life: 4 }); fx.muzzle(muz, 0xffc070, 3.5); Sfx.play('shell', 0.9); return; }
      if (k === 'plasma') { const m = new T.Mesh(ballG, plasmaM); m.scale.setScalar(1.7); proj(m, 30, { splash: 4, life: 3, r: 0.6 }); Sfx.play('plasma', 0.9); return; }
      if (k === 'hammer') { const m = new T.Mesh(new T.BoxGeometry(1.2, 0.8, 0.8), hamM); proj(m, 36, { g: 40, splash: 3, stun: 3, spin: 14, life: 4, vyAdd: 13 }); Sfx.play('scatter', 0.7); return; }
      proj(new T.Mesh(tracerG, tracerM), 95, null, d.spread * 2); if (!d.gatling || (w.mi & 1)) fx.muzzle(muz, 0xffd27a, 1.4); Sfx.play('bullet', 0.8);
    }
    // how long between shots here: slow launchers are sped up a little so every weapon is fun in a run and gun
    const gap = d => d.fire === 'rocket' ? Math.min(d.interval, 1.6) : d.fire === 'rail' ? Math.min(d.interval, 1.8) : d.fire === 'grapple' ? 1.3 : d.fire === 'hammer' ? 1.1 : d.interval;

    // ---------- HUD ----------
    const hud = $('hud'); hud.classList.add('runmode');
    const wpBox = $('weapons'); wpBox.innerHTML = '';
    const wpEls = mech.weapons.map(w => { const d = document.createElement('div'); d.className = 'wp'; d.innerHTML = '<span class="wp-key">' + (w.slot === 'armL' ? 'LEFT' : 'RIGHT') + '</span><span class="wp-name"></span><span class="wp-bar"><i></i></span>'; d.querySelector('.wp-name').textContent = w.def.name; wpBox.appendChild(d); return d.querySelector('i'); });
    $('feed').innerHTML = ''; $('score-goal').textContent = 'Stage ' + (stage + 1) + ': reach the hive and destroy its heart'; $('beacons').hidden = true; $('respawn').hidden = true;
    $('btn-jump').hidden = false; $('btn-boost').hidden = !hasDash; $('btn-alt').hidden = true; $('btn-saw').hidden = true; $('btn-lock').hidden = true; $('btn-super').hidden = true; $('btn-attach').hidden = true; $('trow-build').hidden = true; $('ring').hidden = true;
    $('bossbar').hidden = true; $('boss-name').textContent = 'Hive heart'; $('bossbar').className = '';
    function feed(text, cls) { const f = $('feed'), d = document.createElement('div'); d.textContent = text; d.className = cls || ''; f.prepend(d); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => d.remove(), 6000); }
    feed(engine.touch ? 'Left thumb runs, right thumb aims up and down. JUMP jumps, FIRE shoots both arms.' : 'A and D run, W and S or the mouse aim up and down, Space jumps. Left click fires the left arm, right click the right arm.', 'ally');
    feed('Shoot the blocks to bring towers down. Orange pods blow up.', '');

    let time = 0, over = false, hudT = 0, shake = 0, camX = P.x;
    function finish(win, forfeit) {
      if (over) return; over = true;
      // an arcade machine: nothing for trying, the whole prize for beating the last stage
      const credits = win && stage === MG.RUN_STAGES.length - 1 ? MG.RUN_PRIZE : 0;
      onEnd({ mode: 'run', stage, win, draw: false, forfeit: !!forfeit, credits, kills: 0, aliens: P.kills, lives: P.lives, deaths: 0, dmg: Math.round(P.dmg), score: [P.kills, 0], time: Math.round(time), streak: 0, stuns: 0, grabs: 0, map: 'alien', difficulty: 'normal', bossTeam: -1, level: null });
    }
    function killPlayer(fell) {
      if (!P.alive) return; P.alive = false; P.lives--; P.deadT = 1.6; mech.root.visible = false;
      tv.set(P.x, Math.max(P.y, -8) + 2, 0); fx.explosion(tv, 5); Sfx.play('boom', 0.9); shake = 1;
      feed(fell ? 'You fell. ' + P.lives + (P.lives === 1 ? ' life' : ' lives') + ' left' : 'Mech destroyed. ' + P.lives + (P.lives === 1 ? ' life' : ' lives') + ' left', 'enemy');
    }
    function hitPlayer(dmg) { if (!P.alive || P.safeT > 0) return; P.hp -= dmg; shake = Math.min(1, shake + dmg / 300); if (P.hp <= 0) { P.hp = 0; killPlayer(false); } }

    function update(dt) {
      if (over) { fx.update(dt); return; }
      dt = Math.min(dt, 0.05); time += dt;
      // ----- the player -----
      if (!P.alive) {
        P.deadT -= dt;
        if (P.deadT <= 0) { if (P.lives <= 0) { finish(false); return; } P.alive = true; P.hp = P.maxHp; P.x = checkpoints[P.cp]; P.y = 30; for (const s of solids) if (P.x > s.x0 && P.x < s.x1 && s.y1 < 30 && s.y0 < -10) P.y = s.y1; P.vx = P.vy = 0; P.safeT = 2; mech.root.visible = true; }
      } else {
        const mx = clamp(input.mx, -1, 1);
        if (Math.abs(mx) > 0.2) P.face = mx > 0 ? 1 : -1;
        P.aim = clamp(P.aim - input.lookY * 1.4 + (engine.touch ? 0 : input.mz * dt * 2.4), -1.25, 1.35); input.lookX = 0; input.lookY = 0;
        P.dashCd -= dt; P.dashT -= dt; P.safeT -= dt;
        if (hasDash && input.boost && P.dashCd <= 0) { P.dashT = 0.22; P.dashCd = 1.6; Sfx.play('scatter', 0.5); }
        P.vx = P.dashT > 0 ? P.face * speed * 3 : mx * speed;
        if (input.jump && !P.jumpHeld && (P.on || P.jumps < maxJumps)) { P.vy = JUMP; P.jumps = P.on ? 1 : P.jumps + 1; P.on = false; Sfx.play('step', 0.6); if (P.jumps > 1) { tv.set(P.x, P.y, 0); fx.spark(tv, 0x7fd4ff, 6); } }
        P.jumpHeld = input.jump;
        if (!input.jump && P.vy > 6) P.vy -= GRAV * dt * 1.2;   // let go early for a short hop
        P.vy -= GRAV * dt;
        // sideways first, then up and down, pushing out of anything solid
        P.x += P.vx * dt;
        for (const s of solids) if (P.y < s.y1 - 0.05 && P.y + P.h > s.y0 && P.x + P.hw > s.x0 && P.x - P.hw < s.x1) P.x = P.vx > 0 ? s.x0 - P.hw : s.x1 + P.hw;
        const py = P.y; P.y += P.vy * dt; P.on = false;
        for (const s of solids) {
          if (P.x + P.hw <= s.x0 || P.x - P.hw >= s.x1) continue;
          if (P.vy <= 0 && py >= s.y1 - 0.01 && P.y < s.y1) { P.y = s.y1; P.vy = 0; P.on = true; P.jumps = 0; }
          else if (P.vy > 0 && py + P.h <= s.y0 + 0.01 && P.y + P.h > s.y0) { P.y = s.y0 - P.h; P.vy = 0; }
        }
        P.x = Math.max(-26, Math.min(endX, P.x));
        if (P.on) while (P.cp < checkpoints.length - 1 && P.x > checkpoints[P.cp + 1]) P.cp++;
        if (P.y < -22) killPlayer(true);
        // guns: the left button fires the left arm and the right button the right arm; on a phone FIRE fires both
        mech.weapons.forEach((w, i) => {
          w.cd -= dt; const want = engine.touch ? input.fire1 : (w.slot === 'armL' ? input.fire1 : input.fire2) || (mech.weapons.length === 1 && (input.fire1 || input.fire2));
          if (!want) return;
          if (w.def.fire === 'flame') { fire(w, dt); return; }
          if (w.cd <= 0) { w.cd = gap(w.def); fire(w, dt); }
        });
      }
      mech.root.position.set(P.x, P.y, 0);
      const turn = P.face > 0 ? PI / 2 : -PI / 2; let dr = turn - mech.root.rotation.y; mech.root.rotation.y += dr * Math.min(1, dt * 16);
      mech.animate(dt, P.alive && P.on ? Math.min(1, Math.abs(P.vx) / speed) : 0, P.aim, 0, { jump: !P.on && P.vy > 0, boost: P.dashT > 0 });
      if (P.alive && P.on && Math.abs(P.vx) > 2) { const n = Math.floor(mech.phase / PI); if (n !== P.stepN) { P.stepN = n; Sfx.play('step', 0.35); } }
      mech.root.updateMatrixWorld(true);
      reticle.visible = P.alive; reticle.position.set(P.x + Math.cos(P.aim) * P.face * 13, P.y + P.h * 0.62 + Math.sin(P.aim) * 13, 2); reticle.quaternion.copy(camera.quaternion);

      // ----- aliens -----
      const pcx = P.x, pcy = P.y + P.h * 0.5;
      for (let i = aliens.length - 1; i >= 0; i--) {
        const a = aliens[i]; if (a.dead) { aliens.splice(i, 1); continue; }
        a.punch = Math.max(0, a.punch - dt * 6); a.g.scale.setScalar(1 + a.punch * 0.14);
        const dx = pcx - a.x, near = Math.abs(dx) < 62 && P.alive; a.t += dt;
        // anything standing on a block falls when the block goes
        if (a.s && !a.boss) {
          if (a.s.dead) a.s = support(a.x, a.y);
          if (!a.s) { a.vy -= GRAV * dt; a.y += a.vy * dt; a.g.position.set(a.x, a.y, 0); if (a.y < -25) { a.dead = true; scene.remove(a.g); if (!a.pod) P.kills++; } continue; }
          if (a.y > a.s.y1 + 0.01) { a.vy -= GRAV * dt; a.y = Math.max(a.s.y1, a.y + a.vy * dt); } else { a.y = a.s.y1; a.vy = 0; }
        }
        if (a.stun > 0) { a.stun -= dt; a.g.rotation.z = Math.sin(a.t * 30) * 0.12; a.g.position.set(a.x, a.y, 0); continue; } a.g.rotation.z = 0;
        if (a.k === 'crawler') {
          if (near) a.dir = dx > 0 ? 1 : -1;
          const nx = a.x + a.dir * (7 + stage * 1.5) * dt * (near ? 1 : 0.4); if (nx > a.s.x0 + 1 && nx < a.s.x1 - 1 && !solidAt(nx + a.dir * a.r, a.y + 0.7)) a.x = nx; else if (!near) a.dir = -a.dir;
          a.g.rotation.y = a.dir > 0 ? 0 : PI; a.legs.forEach((l, n) => { l.rotation.z = Math.sin(a.t * 14 + n * 2) * 0.5; });
          if (P.alive && Math.abs(dx) < a.r + P.hw && P.y < a.y + 2.2 && P.y + P.h > a.y) hitPlayer((170 + stage * 40) * dt);
        } else if (a.k === 'spitter') {
          a.g.rotation.y = dx > 0 ? 0 : PI; a.head.position.y = 3.3 + Math.sin(a.t * 3) * 0.15; a.cd -= dt;
          if (near && a.cd <= 0) { a.cd = 2.4 - stage * 0.3 + Math.random(); spit(a.x, a.y + 3.4, pcx, pcy, 15 + stage * 3); Sfx.play('plasma', 0.4); }
        } else if (a.k === 'pod') { a.g.scale.y = 1 + Math.sin(a.t * 5) * 0.07;
        } else if (a.k === 'flyer') {
          a.wings.forEach((w, n) => { w.rotation.x = Math.sin(a.t * 18) * 0.7 * (n ? -1 : 1); }); a.g.rotation.y = dx > 0 ? 0 : PI;
          if (near) { a.cd -= dt; if (a.cd <= 0 && !a.dive) { a.dive = 1.5; a.cd = 3 + Math.random() * 2; } }
          if (a.dive > 0) { a.dive -= dt; const d = Math.hypot(dx, pcy - a.y) || 1; a.x += dx / d * 17 * dt; a.y += (pcy - a.y) / d * 17 * dt; if (d < a.r + 1.4) { hitPlayer(150 + stage * 30); a.dive = 0; a.vy = 14; } }
          else { a.y += ((a.base + Math.sin(a.t * 2) * 1.5) - a.y) * Math.min(1, dt * 2); a.x += Math.sign(a.home - a.x) * dt * 3 + (near ? Math.sign(dx) * dt * 4 : 0); }
        } else {
          a.core.scale.setScalar(5 + Math.sin(a.t * 4) * 0.35); a.cd -= dt;
          if (near && a.cd <= 0) { a.cd = 2.6 - stage * 0.4; for (let n = -1; n <= 1; n++) spit(a.x - 4, a.y + 6, pcx, pcy + n * 7, 17 + stage * 2); Sfx.play('plasma', 0.6); a.brood = (a.brood || 0) + 1; if (a.brood % 2 === 0 && aliens.filter(o => o.k === 'crawler' && o.s === arena).length < 3 + stage) addAlien('crawler', a.x - 9, 0, arena); if (stage > 0 && a.brood % 5 === 0) addAlien('flyer', a.x - 8, 14, null); }
          if (P.alive && Math.abs(dx) < a.r + P.hw) { hitPlayer(300 * dt); P.x = a.x - a.r - P.hw; }
        }
        a.g.position.set(a.x, a.y, 0);
      }
      // ----- shots, both sides -----
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; s.life -= dt; if (s.g) s.vy -= s.g * dt; if (s.vyAdd) { s.vy += s.vyAdd; s.vyAdd = 0; }
        if (s.seek) { let best = 40, tg = null; for (const a of aliens) { if (a.dead) continue; const d = Math.hypot(a.x - s.x, a.y + a.cy - s.y); if (d < best && (a.x - s.x) * s.vx > -4) { best = d; tg = a; } } if (tg) { const sp = Math.hypot(s.vx, s.vy), an = Math.atan2(s.vy, s.vx), want = Math.atan2(tg.y + tg.cy - s.y, tg.x - s.x); let da = want - an; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI; const na = an + clamp(da, -dt * 5, dt * 5); s.vx = Math.cos(na) * sp; s.vy = Math.sin(na) * sp; s.m.rotation.z = na; } }
        s.x += s.vx * dt; s.y += s.vy * dt; s.m.position.x = s.x; s.m.position.y = s.y; if (s.spin) s.m.rotation.z += s.spin * dt;
        if (s.smoke && Math.random() < dt * 30) fx.smoke(s.m.position, 0.7, 0xbbbbbb);
        const wall = solidAt(s.x, s.y); let gone = s.life <= 0 || !!wall, hitA = null;
        if (s.foe) { if (P.alive && Math.abs(s.x - P.x) < P.hw + s.r && s.y > P.y && s.y < P.y + P.h) { hitPlayer(s.dmg); gone = true; fx.spark(s.m.position, 0x9dff5a, 4); } }
        else for (const a of aliens) if (!a.dead && Math.hypot(a.x - s.x, a.y + a.cy - s.y) < a.r + s.r) { hitA = a; gone = true; break; }
        if (gone) {
          if (s.splash && !s.foe) blast(s.x, s.y, s.splash, s.dmg, s.stun); else if (hitA) { hurt(hitA, s.dmg, s.stun); fx.spark(s.m.position, 0xffe0a0, 1); } else if (wall && !s.foe) { hitBlock(wall, s.dmg); fx.spark(s.m.position, 0x9fe0d0, 1); }
          scene.remove(s.m); shots.splice(i, 1);
        }
      }
      // loose blocks drop until they land, and crush what is under them
      for (const b of blocks.slice()) {
        if (b.flash > 0) { b.flash -= dt; if (b.flash <= 0) b.m.scale.setScalar(1); }
        if (!b.fall || b.dead) continue;
        let rest = -60; for (const s of solids) if (s !== b && s.x0 < b.x1 - 0.1 && s.x1 > b.x0 + 0.1 && s.y1 <= b.y0 + 0.05 && s.y1 > rest) rest = s.y1;
        b.vy -= GRAV * dt; let ny = b.y0 + b.vy * dt;
        if (b.vy < -5) {
          for (const a of aliens) if (!a.dead && !a.boss && a.s !== b && a.x > b.x0 - 0.5 && a.x < b.x1 + 0.5 && a.y < b.y0 && a.y + 1.8 > ny) hurt(a, 9999);
          if (P.alive && P.x + P.hw > b.x0 && P.x - P.hw < b.x1 && P.y < b.y0 && P.y + P.h > ny) { hitPlayer(180); breakBlock(b); continue; }
        }
        if (ny <= rest) { ny = rest; b.fall = false; if (b.vy < -8) { Sfx.play('step', 0.6); shake = Math.min(1, shake + 0.15); } b.vy = 0; }
        b.y0 = ny; b.y1 = ny + BS; b.m.position.y = ny + BS / 2; if (ny < -40) breakBlock(b);
      }
      for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; p.m.position.y = p.y + Math.sin(time * 4 + i) * 0.3; if (P.alive && Math.abs(p.x - P.x) < 2.2 && Math.abs(p.y - (P.y + 1.5)) < 3.5) { P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.2); scene.remove(p.m); pickups.splice(i, 1); Sfx.play('beam', 0.6); feed('Repair cell: armor restored', 'ally'); } }
      if (heart.dead) { feed('The hive heart is destroyed', 'ally'); finish(true); }

      // ----- camera, light and HUD -----
      camX += (P.x + P.face * 7 - camX) * Math.min(1, dt * 3);
      const back = 38 / Math.min(1, Math.max(0.72, camera.aspect * 0.8)), cy = Math.max(P.y, -6) + 6;
      camera.position.set(camX + (Math.random() - 0.5) * shake, cy + 3 + (Math.random() - 0.5) * shake, back); camera.lookAt(camX, cy, 0); shake = Math.max(0, shake - dt * 2.5);
      sun.position.set(camX + 40, 110, 60); sun.target.position.set(camX, 0, 0); sun.target.updateMatrixWorld();
      fx.update(dt);
      $('hp-fill').style.transform = 'scaleX(' + P.hp / P.maxHp + ')';
      wpEls.forEach((el, i) => { const w = mech.weapons[i]; el.style.transform = 'scaleX(' + clamp(1 - w.cd / gap(w.def), 0, 1) + ')'; });
      hudT -= dt; if (hudT > 0) return; hudT = 0.12;
      $('hp-text').textContent = Math.ceil(P.hp) + ' / ' + P.maxHp;
      $('score-a').textContent = P.kills; $('score-b').textContent = '♥' + P.lives; const tl = Math.floor(time); $('timer').textContent = Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
      const nearBoss = heart.x - P.x < 75; $('bossbar').hidden = !nearBoss; if (nearBoss) $('boss-fill').style.transform = 'scaleX(' + Math.max(0, heart.hp / heart.maxHp) + ')';
    }
    update(0.001);
    return {
      scene, camera, update, player: { mech, alive: true }, isRunner: true,
      resize() { camera.aspect = engine.w / engine.h; camera.updateProjectionMatrix(); },
      forfeit() { finish(false, true); },
      debug: { P, aliens, shots, solids, blocks, heart, checkpoints, end: () => { heart.hp = 0; hurt(heart, 1); } }
    };
  };
})(window.MG);
