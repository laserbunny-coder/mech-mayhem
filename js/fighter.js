// Mech Mayhem: Mech Fighter, a one-on-one melee arcade game seen from the side. No guns. Every mech can jab,
// and a hammer, a grapple claw or a saw arm fitted in the hangar each add a special move.
// It drives the same HUD and controls as a battle.
(function (MG) {
  'use strict';
  const T = THREE, PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $ = id => document.getElementById(id);
  const SCALE = 0.45, GRAV = 46, JUMP = 20, HALF = 23, ROUND = 60;
  MG.FIGHT_COST = 100; MG.FIGHT_PRIZE = 1000;
  // hp and hit are how tough and how hard-hitting a rival is; quick is seconds between its decisions; bold and guard are chances
  MG.FIGHT_RIVALS = [
    { name: 'Rivet', desc: 'A rookie with nothing but jabs.', lo: { legs: 'strider', torso: 'scout', armL: 'fist', armR: 'fist', paint: 5 }, hp: 950, hit: 0.6, quick: 0.5, bold: 0.45, guard: 0.1, glow: 0xffb347 },
    { name: 'Buzz', desc: 'Carries a saw arm and loves to get close.', lo: { legs: 'bulwark', torso: 'vanguard', armL: 'fist', armR: 'fist', mod1: 'sawarm', paint: 2 }, hp: 1150, hit: 0.7, quick: 0.42, bold: 0.6, guard: 0.2, glow: 0xff5a4a },
    { name: 'Hook', desc: 'Fast, and drags you in with a grapple claw.', lo: { legs: 'raptor', torso: 'scout', armL: 'fist', armR: 'grapple', mod1: 'booster', paint: 0 }, hp: 1300, hit: 0.8, quick: 0.34, bold: 0.7, guard: 0.3, glow: 0x7dffb0 },
    { name: 'Maul', desc: 'Slow and heavy with a hammer in each hand.', lo: { legs: 'bulwark', torso: 'citadel', armL: 'hammer', armR: 'hammer', mod1: 'jumpjets', paint: 5 }, hp: 1600, hit: 0.9, quick: 0.3, bold: 0.75, guard: 0.4, glow: 0xb48cff },
    { name: 'The Champion', desc: 'Hammer, claw and saw, and knows how to use them.', lo: { legs: 'raptor', torso: 'citadel', armL: 'hammer', armR: 'grapple', mod1: 'sawarm', mod2: 'booster', paint: 2 }, hp: 1900, hit: 1, quick: 0.26, bold: 0.9, guard: 0.55, glow: 0xffe066 }
  ];
  // what each arm does: jab is the move every arm has
  const MOVES = {
    jab: { name: 'Jab', wind: 0.12, hitAt: 0.2, len: 0.4, cd: 0.42, dmg: 50, reach: 2.1, push: 7 },
    hammer: { name: 'Hammer', wind: 0.38, hitAt: 0.5, len: 0.9, cd: 1.5, dmg: 150, reach: 3.4, push: 12, stun: 1.3 },
    grapple: { name: 'Claw', wind: 0.28, hitAt: 0.4, len: 0.7, cd: 4, dmg: 0, reach: 20 }
  };
  // moves every mech has, picked with a direction and either arm button
  const SP = {
    air: { hitAt: 0.08, len: 0.62, dmg: 75, reach: 2.3, push: 10, cd: 0.7 },
    rush: { hitAt: 0.1, len: 0.62, dmg: 34, reach: 2.4, push: 2, cd: 1.3, hits: [0.1, 0.26, 0.42] },
    slam: { hitAt: 0, len: 9, dmg: 110, reach: 4.2, push: 15, cd: 1.6 }
  };
  MG.fightKit = function (save) { const k = save.fightKit || (save.fightKit = { L: 'hammer', R: 'grapple', saw: true }); ['L', 'R'].forEach(a => { if (!['fist', 'hammer', 'grapple'].includes(k[a])) k[a] = 'fist'; }); return k; };

  MG.Fighter = function (engine, save, onEnd, opts) {
    const stage = clamp((opts && opts.stage) || 0, 0, MG.FIGHT_RIVALS.length - 1), RV = MG.FIGHT_RIVALS[stage];
    const input = MG.input, Sfx = MG.Sfx;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, engine.w / engine.h, 0.5, 600);
    scene.background = new T.Color(0x0d0f1c); scene.fog = new T.Fog(0x0d0f1c, 70, 220); scene.environment = engine.env;
    scene.add(new T.HemisphereLight(0xcfd8ff, 0x1a1420, 0.6));
    const sun = new T.DirectionalLight(0xfff1dc, 1.25); sun.position.set(18, 60, 50); sun.castShadow = true; sun.shadow.mapSize.set(engine.touch ? 1024 : 2048, engine.touch ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -10; sc.near = 5; sc.far = 160; sun.shadow.bias = -0.0008; scene.add(sun);
    const fx = MG.FX(scene);
    const tv = new T.Vector3(), tv2 = new T.Vector3(), muz = new T.Vector3();

    // ---------- the ring ----------
    const floorM = new T.MeshStandardMaterial({ color: 0x1b1f2b, roughness: 0.8, metalness: 0.2, envMapIntensity: 0.25 }), edgeM = new T.MeshBasicMaterial({ color: RV.glow }), darkM = new T.MeshStandardMaterial({ color: 0x10121b, roughness: 1, envMapIntensity: 0.1 });
    const box = (w, h, d, m, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); scene.add(o); return o; };
    box(HALF * 2 + 6, 3, 20, floorM, 0, -1.5, 0).receiveShadow = true;
    box(HALF * 2 + 6.4, 0.12, 0.25, edgeM, 0, -0.05, 9.8); box(HALF * 2 + 6.4, 0.3, 0.4, edgeM, 0, 0.05, -10);
    [-1, 1].forEach(s => { box(1.6, 15, 1.6, darkM, s * (HALF + 2.4), 6, -9).castShadow = true; box(1.6, 15, 1.6, darkM, s * (HALF + 2.4), 6, 9); box(0.5, 13, 0.5, edgeM, s * (HALF + 1.4), 6.5, -9); for (let i = 0; i < 3; i++) box(0.25, 0.25, 18, edgeM, s * (HALF + 2.4), 3 + i * 4, 0); });
    box(400, 60, 2, darkM, 0, 12, -70);
    // the stands: rows of little lights that flicker like a crowd
    const crowd = [], crowdG = new T.BoxGeometry(0.7, 1, 0.5), cols = [0xffd27a, 0x7fd4ff, 0xff7a8a, 0xffffff, RV.glow];
    for (let r = 0; r < 5; r++) { box(190, 3, 9, darkM, 0, -4 + r * 3.2, -22 - r * 9); for (let i = 0; i < 46; i++) { const m = new T.Mesh(crowdG, new T.MeshBasicMaterial({ color: new T.Color(cols[(i * 7 + r * 3) % cols.length]).multiplyScalar(0.55) })); m.position.set(-90 + i * 4 + (r % 2) * 2, -1.6 + r * 3.2, -20 - r * 9); m.userData.y = m.position.y; m.userData.p = (i * 1.7 + r) % 6.28; scene.add(m); crowd.push(m); } }
    const sign = box(44, 3, 1, edgeM, 0, 27, -66); sign.material = new T.MeshBasicMaterial({ color: RV.glow, transparent: true, opacity: 0.8 });
    [-1, 1].forEach(s => { const l = new T.SpotLight(RV.glow, 0.9, 140, 0.5, 0.6); l.position.set(s * 34, 46, 26); l.target.position.set(s * 6, 0, 0); scene.add(l); scene.add(l.target); });

    // ---------- the two fighters ----------
    function makeFighter(lo, team, own, isPlayer) {
      const mech = MG.buildMech(lo, own, { team, unique: true, giant: SCALE }); scene.add(mech.root);
      mech.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); mech.root.rotation.order = 'YXZ';
      const st = mech.stats, arms = {};
      mech.weapons.forEach(w => { arms[w.slot] = w; });
      const kind = sl => { const w = arms[sl]; return w && (w.def.fire === 'hammer' || w.def.fire === 'grapple') ? w.def.fire : 'jab'; };
      return {
        mech, isPlayer, x: isPlayer ? -11 : 11, y: 0, vx: 0, vy: 0, on: true, face: isPlayer ? 1 : -1, hw: 1.3, h: Math.max(3.4, mech.topY),
        speed: clamp(8 + st.speed * 0.45, 9, 15) * 0.8, maxJumps: st.mods.includes('jumpjets') ? 2 : 1, hasDash: st.mods.includes('booster'), hasSaw: mech.saws.length > 0,
        arm: [{ kind: kind('armL'), w: arms.armL, cd: 0 }, { kind: kind('armR'), w: arms.armR, cd: 0 }],
        hp: 1, maxHp: 1, hit: 1, atk: null, stunT: 0, stunFree: 0, hurtT: 0, guard: false, sawOn: false, sawFuel: 2.2, sawLock: 0, held: 0, holder: null, grab: null,
        jumps: 0, jumpHeld: false, spCd: 0, lean: 0, dashT: 0, dashCd: 0, lunge: 0, knock: 0, wins: 0, dealt: 0, took: 0, stepN: 0, pitch: [0, 0],
        c: { mx: 0, up: false, down: false, jump: false, dash: false, a: [false, false], saw: false, guard: false }, prev: [false, false], ai: { t: 0.6, mx: 0, saw: 0, guard: 0, jump: false, dash: false, a: [false, false] }
      };
    }
    // the pilot's own frame, with the melee kit picked in the arcade instead of guns
    const kit = MG.fightKit(save), pl = Object.assign({}, save.loadout, { armL: kit.L, armR: kit.R, shL: null, shR: null, head: null });
    if (pl.mod1 === 'sawarm') pl.mod1 = null; if (pl.mod2 === 'sawarm') pl.mod2 = null;
    if (kit.saw) { if (!pl.mod1) pl.mod1 = 'sawarm'; else pl.mod2 = 'sawarm'; }
    const P = makeFighter(pl, 0x35c8ff, save, true);
    const rl = Object.assign({ armL: 'fist', armR: 'fist', shL: null, shR: null, mod1: null, mod2: null, mounts: {} }, RV.lo);
    const E = makeFighter(rl, 0xff5a4a, { custom: [] }, false);
    // a fair fight: armor still counts for the player, but only a little, so no build walks through all five
    P.maxHp = Math.round(clamp(900 + P.mech.stats.hp * 0.12, 1000, 1700)); E.maxHp = RV.hp; E.hit = RV.hit;
    const F = [P, E]; P.foe = E; E.foe = P;

    // ---------- HUD ----------
    const hud = $('hud'); hud.classList.add('runmode', 'fightmode');
    const wpBox = $('weapons'); wpBox.innerHTML = '';
    const slots = [[engine.touch ? 'FIRE' : 'LEFT', MOVES[P.arm[0].kind].name], [engine.touch ? 'ALT' : 'RIGHT', MOVES[P.arm[1].kind].name]]; if (P.hasSaw) slots.push([engine.touch ? 'SAW' : 'E', 'Saw']);
    const wpEls = slots.map(s => { const d = document.createElement('div'); d.className = 'wp'; d.innerHTML = '<span class="wp-key">' + s[0] + '</span><span class="wp-name"></span><span class="wp-bar"><i></i></span>'; d.querySelector('.wp-name').textContent = s[1]; wpBox.appendChild(d); return d.querySelector('i'); });
    $('feed').innerHTML = ''; $('score-goal').textContent = 'Fight ' + (stage + 1) + ' of ' + MG.FIGHT_RIVALS.length + ': first to win two rounds'; $('beacons').hidden = true; $('respawn').hidden = true;
    $('btn-jump').hidden = false; $('btn-boost').hidden = !P.hasDash; $('btn-alt').hidden = false; $('btn-saw').hidden = !P.hasSaw; $('btn-lock').hidden = true; $('btn-super').hidden = true; $('btn-attach').hidden = true; $('trow-build').hidden = true; $('ring').hidden = true;
    $('bossbar').hidden = false; $('boss-name').textContent = RV.name; $('bossbar').className = '';
    function feed(text, cls) { const f = $('feed'), d = document.createElement('div'); d.textContent = text; d.className = cls || ''; f.prepend(d); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => d.remove(), 6000); }
    feed(engine.touch ? 'FIRE and ALT are your arms. Push toward the rival and hit for a rush, up for a jump attack, down for a slam, away to block.' : 'Click to hit. Hold toward the rival and click for a rush, W for a jump attack, S for a slam, away to block.', 'ally');

    // ---------- hitting ----------
    const hamG = new T.BoxGeometry(1.2, 0.8, 0.8), hamM = new T.MeshStandardMaterial({ color: 0x555a60, roughness: 0.5, metalness: 0.5 }), shots = [];
    let time = 0, over = false, hudT = 0, shake = 0, round = 1, clock = ROUND, phase = 'intro', phaseT = 1.6, camX = 0, camD = 30, flawless = false;
    const chest = f => f.y + f.h * 0.55;
    function strike(a, b, dmg, o) {
      // returns true when the hit landed clean (not guarded)
      o = o || {}; if (phase !== 'fight') return false;
      const blocked = b.guard && !o.grab; dmg *= a.hit * (blocked ? 0.25 : 1);
      b.hp = Math.max(0, b.hp - dmg); a.dealt += dmg; b.took += dmg;
      if (!o.quiet) {
        tv.set((a.x + b.x) / 2 + (o.at ? o.at - (a.x + b.x) / 2 : 0), chest(b), 2); fx.spark(tv, blocked ? 0x9fd0ff : 0xffe0a0, blocked ? 3 : 7); Sfx.play(blocked ? 'tick' : 'hit', blocked ? 0.6 : 0.9);
        b.hurtT = 0.15; b.knock = (o.push || 0) * Math.sign(b.x - a.x || 1) * (blocked ? 0.4 : 1); shake = Math.min(1, shake + dmg / 260);
        if (!blocked) { if (b.atk && b.atk.sp !== 'slam' && (b.atk.sp === 'rush' || b.atk.t < b.atk.m.hitAt) && (b.atk.sp || b.arm[b.atk.i].kind !== 'hammer')) b.atk = null; b.sawLock = 0.4; if (!b.isPlayer && Math.random() < RV.guard * 0.9) b.ai.guard = 0.5; }
        // a blocked hit bounces off and leaves the attacker open for a moment
        else { a.arm.forEach(s => { s.cd = Math.max(s.cd, 0.6); }); a.knock = -9 * a.face; if (a.atk && a.atk.sp === 'rush') a.atk = null; if (!b.isPlayer) { b.ai.guard = 0.12; b.ai.t = 0.12; b.ai.counter = true; } }
      }
      if (!blocked && o.stun && b.stunFree <= 0) { b.stunT = o.stun; b.stunFree = o.stun + 1.6; b.atk = null; feed(b.isPlayer ? 'You are stunned' : RV.name + ' is stunned', b.isPlayer ? 'enemy' : 'ally'); }
      return !blocked;
    }
    function release(a) { const b = a.grab; if (!b) return; a.grab = null; b.held = 0; b.holder = null; b.knock = 9 * a.face; }
    function startMove(f, i) {
      const s = f.arm[i], m = MOVES[s.kind], d = Math.abs(f.foe.x - f.x);
      // a hammer swung from too far away is thrown instead
      const thrown = s.kind === 'hammer' && d > 7.5;
      f.atk = { i, m, t: 0, done: false, thrown }; s.cd = thrown ? 2.4 : m.cd;
      if (s.kind !== 'jab') Sfx.play('scatter', 0.5);
    }
    function special(f, i, k) {
      const m = SP[k]; f.atk = { i, m, t: 0, done: false, sp: k, n: 0, leap: false }; f.spCd = m.cd;
      if (k === 'air' && f.on) { f.vy = JUMP * 0.8; f.on = false; f.jumps = 1; f.atk.leap = true; Sfx.play('step', 0.5); }
      if (k === 'slam') { if (f.on) { f.vy = 15; f.on = false; f.jumps = 1; } else f.vy = Math.min(f.vy, -30); }
    }
    // one punch or kick at whatever is right in front; true when it reached the rival
    function hitFront(f, m, push) {
      const b = f.foe, gap = Math.abs(b.x - f.x) - f.hw - b.hw;
      if ((b.x - f.x) * f.face < -0.5 || gap > m.reach || Math.abs(chest(b) - chest(f)) > f.h * 0.9) return false;
      strike(f, b, m.dmg, { push }); return true;
    }
    function shock(f, m) {
      const b = f.foe, gap = Math.abs(b.x - f.x) - f.hw - b.hw, ham = f.arm[f.atk.i].kind === 'hammer';
      for (let n = -3; n <= 3; n++) { tv.set(f.x + n * 1.3, 0.3, 1); fx.spark(tv, 0xd8d0c0, 2); } tv.set(f.x, 0.4, 0); fx.explosion(tv, 1.6); Sfx.play('shell', 0.7); shake = Math.min(1, shake + 0.5);
      // the shock runs along the floor, so a rival in the air is safe
      if (gap < m.reach && b.y < 0.6) strike(f, b, m.dmg, { push: m.push, stun: ham ? 0.9 : 0 });
      f.arm.forEach(s => { s.cd = Math.max(s.cd, 0.45); });
    }
    function land(f) {
      const a = f.atk, s = f.arm[a.i], m = a.m, b = f.foe, gap = Math.abs(b.x - f.x) - f.hw - b.hw, ahead = (b.x - f.x) * f.face > -0.5;
      if (s.w) { muz.copy(s.w.muzzles[0]); s.w.pivot.localToWorld(muz); } else muz.set(f.x + f.face * f.hw, chest(f), 0);
      if (a.thrown) {
        const mesh = new T.Mesh(hamG, hamM); mesh.position.set(muz.x, muz.y, 0); scene.add(mesh);
        const d = clamp(Math.abs(b.x - f.x), 8, 44), vx = 26; shots.push({ m: mesh, f, x: muz.x, y: muz.y, vx: vx * f.face, vy: clamp(GRAV * d / vx / 2 - (muz.y - chest(b)) * vx / d, 4, 26), life: 3 });
        return;
      }
      if (s.kind === 'grapple') {
        const hit = ahead && gap < m.reach && Math.abs(chest(b) - chest(f)) < 3.2 && !b.held;
        tv.set(hit ? b.x : f.x + f.face * m.reach, chest(f), 0); muz.z = 0; fx.beam(muz, tv, 0xc8d2dc, 0.2, 0.2);
        if (hit) { strike(f, b, 40, { grab: true, quiet: false }); if (b.grab) release(b); f.grab = b; b.held = 1.1; b.holder = f; b.atk = null; b.guard = false; b.sawOn = false; feed(f.isPlayer ? 'Got them. The claw is crushing' : RV.name + ' has you in the claw', f.isPlayer ? 'ally' : 'enemy'); }
        return;
      }
      if (ahead && gap < m.reach && Math.abs(b.y - f.y) < f.h) strike(f, b, m.dmg, { push: m.push, stun: m.stun });
      else if (s.kind === 'hammer') { tv.set(f.x + f.face * 3, 0.3, 0); fx.spark(tv, 0xcccccc, 5); Sfx.play('shell', 0.4); shake = Math.min(1, shake + 0.25); }
    }

    // ---------- the rival's brain ----------
    function think(f, dt) {
      const ai = f.ai, b = f.foe, c = f.c, d = Math.abs(b.x - f.x) - f.hw - b.hw, toward = Math.sign(b.x - f.x) || 1;
      ai.t -= dt; ai.saw -= dt; ai.guard -= dt;
      // a quick look for an incoming swing between decisions, so better rivals guard in time
      if (b.atk && b.atk.t < b.atk.m.hitAt && !ai.seen && d < 5 && b.arm[b.atk.i].kind !== 'grapple') { ai.seen = true; if (Math.random() < RV.guard) ai.guard = 0.55; }
      if (!b.atk) ai.seen = false;
      if (ai.t <= 0) {
        ai.t = RV.quick * (0.7 + Math.random() * 0.6); ai.a = [false, false]; f.prev[0] = f.prev[1] = false; ai.jump = false; ai.dash = false; ai.mx = 0;
        ai.up = ai.down = false;
        const ready = k => f.arm.findIndex(s => s.kind === k && s.cd <= 0), bold = ai.counter || Math.random() < RV.bold, spOk = f.spCd <= 0 && stage > 0, r = Math.random(); ai.counter = false;
        const gr = ready('grapple'), hm = ready('hammer'), jb = ready('jab');
        // an arm's own move wants no direction held; the shared moves want one
        const arm = i => { ai.a[i] = true; ai.mx = 0; }, sp = k => { ai.a[0] = true; ai.mx = k === 'rush' ? toward : 0; ai.up = k === 'air'; ai.down = k === 'slam'; };
        if (b.stunT > 0.3 || b.held > 0.3) { if (d > 2) ai.mx = toward; else if (f.hasSaw && f.sawFuel > 0.6) ai.saw = 0.8; else if (hm >= 0) arm(hm); else if (spOk) sp('rush'); else if (jb >= 0) arm(jb); }
        else if (d > 6) {
          ai.mx = toward;
          if (bold && gr >= 0 && d < 17 && b.on) arm(gr);
          else if (bold && hm >= 0 && d > 8 && r < 0.4) arm(hm);
          else if (f.hasDash && d > 12 && r < 0.4) ai.dash = true;
          else if (r < 0.08) ai.jump = true;
        } else if (d > 2.4) {
          ai.mx = bold ? toward : r < 0.5 ? 0 : -toward;
          if (bold && gr >= 0 && b.guard) arm(gr);
          else if (bold && spOk && !b.on && r < 0.5) sp('air');
          else if (bold && spOk && r < 0.3) sp('rush');
          else if (bold && spOk && r < 0.42 && d < 5) sp('air');
          else if (bold && spOk && r < 0.55 && d < 4 && b.on) sp('slam');
          else if (bold && hm >= 0 && r < 0.75) arm(hm);
        } else if (bold) {
          if (b.guard && gr >= 0) arm(gr);
          else if (f.hasSaw && f.sawFuel > 1.2 && f.sawLock <= 0 && r < 0.4) ai.saw = 0.7 + Math.random() * 0.7;
          else if (spOk && r < 0.55) sp(b.on && r < 0.48 ? (r < 0.44 ? 'rush' : 'slam') : 'air');
          else if (hm >= 0 && r < 0.8) arm(hm);
          else if (jb >= 0) arm(jb); else if (hm >= 0) arm(hm); else if (spOk) sp('rush'); else ai.mx = -toward;
        } else { if (r < 0.4) ai.mx = -toward; else if (r < 0.55) ai.jump = true; else if (r < 0.75) ai.guard = 0.4; }
      }
      c.mx = ai.guard > 0 ? 0 : ai.mx; c.guard = ai.guard > 0; c.saw = ai.saw > 0; c.up = ai.up; c.down = ai.down; c.jump = ai.jump; c.dash = ai.dash; c.a = ai.a;
    }

    function finish(win, forfeit) {
      if (over) return; over = true;
      const credits = win && stage === MG.FIGHT_RIVALS.length - 1 ? MG.FIGHT_PRIZE : 0;
      onEnd({ mode: 'fight', stage, win, draw: false, forfeit: !!forfeit, credits, rival: RV.name, rounds: [P.wins, E.wins], flawless, kills: 0, deaths: 0, dmg: Math.round(P.dealt), score: [P.wins, E.wins], time: Math.round(time), streak: 0, stuns: 0, grabs: 0, map: 'ring', difficulty: 'normal', bossTeam: -1, level: null });
    }
    function newRound() {
      F.forEach(f => { f.x = f.isPlayer ? -11 : 11; f.y = 0; f.vx = f.vy = 0; f.face = f.isPlayer ? 1 : -1; f.hp = f.maxHp; f.atk = null; f.stunT = f.stunFree = f.held = f.knock = 0; f.grab = f.holder = null; f.sawFuel = 2.2; f.sawOn = false; f.guard = false; f.took = 0; f.spCd = 0; f.arm.forEach(s => { s.cd = 0; }); f.mech.root.rotation.z = 0; f.ai.t = 0.5; });
      shots.forEach(s => scene.remove(s.m)); shots.length = 0; clock = ROUND; phase = 'intro'; phaseT = 1.5;
      feed('Round ' + round + (P.wins === 1 && E.wins === 1 ? ': the decider' : ''), '');
    }
    function endRound(w) {
      phase = 'ko'; phaseT = 2.4; w.wins++; const l = w.foe; if (w.grab) release(w); if (l.grab) release(l);
      if (w.isPlayer && P.took === 0) flawless = true;
      if (l.hp <= 0) { tv.set(l.x, chest(l), 0); fx.explosion(tv, 4); Sfx.play('boom', 0.9); shake = 1; }
      feed(l.hp <= 0 ? (w.isPlayer ? 'Knockout. You win round ' + round : RV.name + ' knocks you out') : (w.isPlayer ? 'Time. You win round ' + round + ' on armor' : 'Time. ' + RV.name + ' wins round ' + round + ' on armor'), w.isPlayer ? 'ally' : 'enemy');
    }

    function step(f, dt) {
      const c = f.c, b = f.foe, live = phase === 'fight';
      f.arm.forEach(s => { s.cd -= dt; }); f.spCd -= dt; f.stunFree -= dt; f.hurtT -= dt; f.sawLock -= dt; f.dashCd -= dt; f.dashT -= dt;
      const helpless = f.stunT > 0 || f.held > 0 || !live;
      if (f.stunT > 0) f.stunT -= dt;
      if (f.held > 0) {
        // clamped in a claw: dragged in front of the holder and crushed until it lets go
        const h = f.holder; f.held -= dt; const tx = h.x + h.face * (h.hw + f.hw + 0.6); f.x += (tx - f.x) * Math.min(1, dt * 12); f.vy = Math.min(f.vy, 0);
        strike(h, f, 130 * dt, { grab: true, quiet: true }); if (Math.random() < dt * 14) { tv.set(f.x, chest(f), 2); fx.spark(tv, 0xffe0a0, 1); }
        if (f.held <= 0 || h.stunT > 0) release(h);
      }
      f.guard = !helpless && c.guard && f.on && !f.atk; f.sawOn = false;
      let mx = helpless || f.guard ? 0 : clamp(c.mx, -1, 1);
      if (!helpless) {
        if (!f.atk && !f.grab && Math.abs(b.x - f.x) > 0.6) f.face = b.x > f.x ? 1 : -1;
        if (f.hasDash && c.dash && f.dashCd <= 0 && !f.guard) { f.dashT = 0.18; f.dashCd = 1.6; f.dashDir = Math.abs(mx) > 0.2 ? Math.sign(mx) : f.face; Sfx.play('scatter', 0.4); }
        if (c.jump && !f.jumpHeld && !f.guard && !f.grab && (f.on || f.jumps < f.maxJumps)) { f.vy = JUMP; f.jumps = f.on ? 1 : f.jumps + 1; f.on = false; Sfx.play('step', 0.5); }
        // the saw: hold it to grind, until it overheats
        if (f.hasSaw && c.saw && !f.atk && !f.guard && f.sawLock <= 0 && f.sawFuel > 0) {
          f.sawOn = true; f.sawFuel -= dt; if (f.sawFuel <= 0) f.sawLock = 1.2; mx *= 0.5;
          const gap = Math.abs(b.x - f.x) - f.hw - b.hw, cut = (b.x - f.x) * f.face > 0 && gap < 2.6 && b.y < f.y + f.h + 1;
          if (cut) { const clean = strike(f, b, 190 * dt, { quiet: true }); b.knock += f.face * 5 * dt; if (Math.random() < dt * 30) { tv.set(b.x - f.face * b.hw, chest(b) + 0.8, 2); fx.spark(tv, clean ? 0xffc060 : 0x9fd0ff, 2); } shake = Math.min(0.4, shake + dt * 1.5); }
          Sfx.play(cut ? 'grind' : 'saw', 0.5);
        } else if (!c.saw || !f.hasSaw) f.sawFuel = Math.min(2.2, f.sawFuel + dt * 0.55);
        // arms: a press, not a hold, starts a move
        // a direction picks the move: toward the rival is a rush, up a jump attack, down a slam, and nothing the arm's own move
        if (!f.atk && !f.guard && !f.sawOn && !f.grab) for (let i = 0; i < 2; i++) if (c.a[i] && !f.prev[i]) {
          const sp = f.spCd > 0 ? null : !f.on ? (c.down ? 'slam' : 'air') : c.down ? 'slam' : c.up ? 'air' : c.mx * f.face > 0.5 ? 'rush' : null;
          if (sp) special(f, i, sp); else if (f.on && f.arm[i].cd <= 0) startMove(f, i);
          break;
        }
      } else f.sawFuel = Math.min(2.2, f.sawFuel + dt * 0.55);
      f.jumpHeld = c.jump; f.prev[0] = c.a[0]; f.prev[1] = c.a[1];
      if (f.atk) {
        const a = f.atk; a.t += dt;
        if (a.sp === 'rush') { mx = f.face * 0.85; while (f.atk && a.n < 3 && a.t >= a.m.hits[a.n]) { a.n++; hitFront(f, a.m, a.n === 3 ? 10 : a.m.push); Sfx.play('step', 0.4); } if (f.atk && a.t >= a.m.len) f.atk = null; }
        else if (a.sp === 'air') { if (a.leap) mx = f.face * 0.9; if (!a.done && a.t >= a.m.hitAt && hitFront(f, a.m, a.m.push)) a.done = true; if (f.atk && (a.t >= a.m.len || (f.on && a.t > 0.1))) f.atk = null; }
        else if (a.sp === 'slam') { mx = 0; if (!a.done && f.vy < 3) { a.done = true; f.vy = -38; } if (f.on && a.t > 0.05) { shock(f, a.m); f.atk = null; } }
        else { mx *= 0.25; if (!a.done && a.t >= a.m.hitAt) { a.done = true; land(f); } if (f.atk && a.t >= a.m.len) f.atk = null; }
      }
      f.vx = f.dashT > 0 ? f.dashDir * f.speed * 3 : mx * f.speed * (f.grab ? 0 : 1);
      f.knock *= Math.max(0, 1 - dt * 7); f.vy -= GRAV * dt;
      f.x = clamp(f.x + (f.vx + f.knock) * dt, -HALF, HALF); f.y += f.vy * dt;
      if (f.y <= 0) { f.y = 0; f.vy = 0; f.on = true; f.jumps = 0; } else f.on = false;
    }

    function pose(f, dt) {
      const m = f.mech, a = f.atk; let lunge = 0;
      if (a && a.sp) lunge = a.sp === 'rush' ? 0.8 * Math.abs(Math.sin(a.t * 20)) : 0;
      else if (a && !a.thrown) { const k = a.t < a.m.hitAt ? -0.35 * (a.t / a.m.hitAt) : Math.max(0, 1 - (a.t - a.m.hitAt) / (a.m.len - a.m.hitAt)); lunge = k * (f.arm[a.i].kind === 'jab' ? 1.5 : 0.9); }
      f.lunge += (lunge - f.lunge) * Math.min(1, dt * 30);
      m.root.position.set(f.x + f.face * f.lunge + (f.stunT > 0 ? Math.sin(time * 40) * 0.08 : 0), f.y - (f.guard ? 0.35 : 0), f.isPlayer ? 0.6 : -0.6);
      const turn = f.face > 0 ? PI / 2 : -PI / 2; m.root.rotation.y += (turn - m.root.rotation.y) * Math.min(1, dt * 16);
      const lean = a && a.sp === 'air' ? 0.4 : a && a.sp === 'slam' ? (a.done ? 0.55 : -0.3) : a && a.sp === 'rush' ? 0.16 : f.guard ? -0.12 : 0; f.lean += (lean - f.lean) * Math.min(1, dt * 18); m.root.rotation.x = f.lean;
      m.root.rotation.z = f.stunT > 0 ? Math.sin(time * 9) * 0.1 : f.hurtT > 0 ? 0.08 * f.face : 0;
      m.animate(dt, f.on ? Math.min(1, Math.abs(f.vx) / f.speed) : 0, 0, 0, { jump: !f.on && f.vy > 0, boost: f.dashT > 0, saw: f.sawOn });
      if (f.on && Math.abs(f.vx) > 2) { const n = Math.floor(m.phase / PI); if (n !== f.stepN) { f.stepN = n; Sfx.play('step', 0.3); } }
      // arms: a jab punches the weapon forward, a hammer goes up and comes down, the claw points at the rival
      f.arm.forEach((s, i) => {
        if (!s.w) return; let p = f.guard ? 0.9 : 0, z = 0;
        if (a && a.sp) { if (a.sp === 'rush') z = 0.9 * Math.max(0, Math.sin(a.t * 20 + i * PI)); else if (a.sp === 'air') { p = -0.5; z = 0.6; } else p = a.done ? -0.9 : 1.2; }
        else if (a && a.i === i) { const u = a.t / a.m.hitAt; if (s.kind === 'hammer') p = u < 1 ? 1.35 * u : Math.max(-0.7, 1.35 - (a.t - a.m.hitAt) * 26); else if (s.kind === 'jab') z = u < 1 ? -0.3 * u : 0.9 * Math.max(0, 1 - (a.t - a.m.hitAt) / 0.2); if (a.thrown && a.done) s.w.model.visible = false; }
        else if (s.cd <= 0.6) s.w.model.visible = true;
        if (f.grab && s.kind === 'grapple') { muz.copy(s.w.muzzles[0]); s.w.pivot.localToWorld(muz); tv.set(f.grab.x, chest(f.grab), muz.z); fx.beam(muz, tv, 0xc8d2dc, 0.2, 0.05); }
        f.pitch[i] += (p - f.pitch[i]) * Math.min(1, dt * 28); s.w.pivot.rotation.x = -f.pitch[i]; s.w.model.position.z = z;
      });
      m.root.updateMatrixWorld(true);
    }

    function update(dt) {
      if (over) { fx.update(dt); return; }
      dt = Math.min(dt, 0.05); time += dt;
      // the pilot's controls; pulling down or holding S guards
      const c = P.c; c.mx = input.mx; c.jump = input.jump; c.dash = input.boost; c.a[0] = input.fire1; c.a[1] = input.fire2; c.saw = input.saw; c.up = input.mz > 0.5; c.down = input.mz < -0.5; c.guard = input.mx * P.face < -0.5 && (input.fire1 || input.fire2); input.lookX = 0; input.lookY = 0;
      think(E, dt);
      if (phase !== 'fight') {
        phaseT -= dt;
        if (phaseT <= 0) {
          if (phase === 'intro') { phase = 'fight'; feed('Fight', ''); Sfx.play('tick', 0.9); }
          else if (P.wins >= 2 || E.wins >= 2) { finish(P.wins >= 2); return; }
          else { round++; newRound(); }
        }
      } else {
        clock -= dt;
        if (P.hp <= 0 || E.hp <= 0) endRound(P.hp <= 0 ? E : P);
        else if (clock <= 0) endRound(P.hp / P.maxHp >= E.hp / E.maxHp ? P : E);
      }
      step(P, dt); step(E, dt);
      // two mechs cannot stand in the same spot
      const min = P.hw + E.hw, dx = E.x - P.x;
      if (Math.abs(dx) < min && Math.abs(P.y - E.y) < Math.min(P.h, E.h) * 0.8) { const push = (min - Math.abs(dx)) / 2, s = dx >= 0 ? 1 : -1; P.x = clamp(P.x - s * push, -HALF, HALF); E.x = clamp(E.x + s * push, -HALF, HALF); if (Math.abs(E.x - P.x) < min) { if (Math.abs(P.x) >= HALF) E.x = P.x + s * min; else P.x = E.x - s * min; } }
      pose(P, dt); pose(E, dt);
      // thrown hammers
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i], b = s.f.foe; s.life -= dt; s.vy -= GRAV * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.m.position.set(s.x, s.y, 0); s.m.rotation.z -= dt * 14 * Math.sign(s.vx);
        let gone = s.life <= 0 || s.y < 0 || Math.abs(s.x) > HALF + 6;
        if (!gone && Math.abs(s.x - b.x) < b.hw + 0.6 && s.y > b.y && s.y < b.y + b.h) { gone = true; strike(s.f, b, 90, { push: 8, stun: 1.3, at: s.x }); }
        else if (gone && s.y < 0) { tv.set(s.x, 0.2, 0); fx.spark(tv, 0xcccccc, 4); Sfx.play('shell', 0.3); }
        if (gone) { scene.remove(s.m); shots.splice(i, 1); }
      }
      // the crowd bobs, and jumps when someone is hurt
      const cheer = phase === 'ko' ? 1 : Math.min(1, shake * 2);
      for (let i = 0; i < crowd.length; i += engine.touch ? 2 : 1) { const m = crowd[i]; m.position.y = m.userData.y + Math.abs(Math.sin(time * (3 + cheer * 6) + m.userData.p)) * (0.15 + cheer * 0.8); }
      // camera: keep both fighters in view
      const mid = (P.x + E.x) / 2, span = Math.abs(P.x - E.x);
      camX += (mid - camX) * Math.min(1, dt * 5); const want = clamp(20 + span * 0.75, 24, 56) / Math.min(1, Math.max(0.6, camera.aspect * 0.75)); camD += (want - camD) * Math.min(1, dt * 4);
      const cy = 4 + Math.max(P.y, E.y) * 0.3;
      camera.position.set(camX + (Math.random() - 0.5) * shake, cy + 2 + (Math.random() - 0.5) * shake, camD); camera.lookAt(camX, cy, 0); shake = Math.max(0, shake - dt * 2.5);
      fx.update(dt);
      $('hp-fill').style.transform = 'scaleX(' + P.hp / P.maxHp + ')'; $('boss-fill').style.transform = 'scaleX(' + E.hp / E.maxHp + ')';
      wpEls.forEach((el, i) => { const v = i < 2 ? 1 - P.arm[i].cd / (MOVES[P.arm[i].kind].cd) : P.sawLock > 0 ? 0 : P.sawFuel / 2.2; el.style.transform = 'scaleX(' + clamp(v, 0, 1) + ')'; });
      hudT -= dt; if (hudT > 0) return; hudT = 0.12;
      $('hp-text').textContent = Math.ceil(P.hp) + ' / ' + P.maxHp;
      $('score-a').textContent = P.wins; $('score-b').textContent = E.wins; $('timer').textContent = '0:' + String(Math.max(0, Math.ceil(clock))).padStart(2, '0');
    }
    newRound(); update(0.001);
    return {
      scene, camera, update, player: { mech: P.mech, alive: true }, isRunner: true,
      resize() { camera.aspect = engine.w / engine.h; camera.updateProjectionMatrix(); },
      forfeit() { finish(false, true); },
      debug: { P, E, shots, get phase() { return phase; }, get round() { return round; }, ko: who => { (who || E).hp = 0; } }
    };
  };
})(window.MG);
