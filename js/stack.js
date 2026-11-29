// Mech Mayhem: Armory stack, the third arcade game. Weapon-shaped pieces drop into a crate; pack a full row and it
// ships out. One level: pack enough rows and you win. Every weapon is picked completely at random, with nothing
// done to help, and you never see which one comes next.
// It drives the same HUD and controls as a battle.
(function (MG) {
  'use strict';
  const T = THREE, PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $ = id => document.getElementById(id);
  const W = 9, H = 15, GOAL = 20;
  MG.STACK_COST = 100; MG.STACK_PRIZE = 1000;
  // each piece is a weapon: its cells, colour, a trim colour, how often it turns up, and what is drawn on its face
  const PIECES = [
    { name: 'Autocannon', c: 0xf2b541, t: 0x3a3020, n: 3, deco: 'dot', cells: [[0, 0], [1, 0]] },
    { name: 'Laser', c: 0x4fe0a0, t: 0xd8fff0, n: 3, deco: 'bar', cells: [[0, 0], [1, 0], [2, 0]] },
    { name: 'Scattergun', c: 0xf07a3c, t: 0x40200e, n: 3, deco: 'dot', cells: [[0, 0], [1, 0], [0, 1]] },
    { name: 'Rail gun', c: 0x7fc8ff, t: 0xf0fbff, n: 1, deco: 'bar', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
    { name: 'Hammer', c: 0x8d96a3, t: 0x2a2e36, n: 2, deco: 'plate', cells: [[0, 0], [1, 0], [2, -1], [2, 0], [2, 1]] },
    { name: 'Grapple claw', c: 0xc77dff, t: 0x2c1840, n: 2, deco: 'plate', cells: [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1]] },
    { name: 'Rocket pod', c: 0xe8e8e8, t: 0xd03a3a, n: 2, deco: 'dot', cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
    { name: 'Plasma cannon', c: 0x38d6d6, t: 0xe0ffff, n: 2, deco: 'dot', cells: [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]] },
    { name: 'Scrap', c: 0x565d68, t: 0x30353d, n: 0, deco: 'plate', cells: [] }
  ];
  const SCRAP = PIECES.length - 1;
  const BAG = []; PIECES.forEach((p, i) => { for (let n = 0; n < p.n; n++) BAG.push(i); });

  MG.Stack = function (engine, save, onEnd) {
    const input = MG.input, Sfx = MG.Sfx;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, engine.w / engine.h, 0.5, 300);
    scene.background = new T.Color(0x0b0f14); scene.environment = engine.env;
    scene.add(new T.HemisphereLight(0xdfe8ff, 0x20242c, 0.9)); const sun = new T.DirectionalLight(0xffffff, 0.9); sun.position.set(6, 14, 20); scene.add(sun);
    const fx = MG.FX(scene), tv = new T.Vector3();
    // the crate: a back panel with a faint grid, two walls and a floor
    const frameM = new T.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.6, metalness: 0.5 }), backM = new T.MeshStandardMaterial({ color: 0x121821, roughness: 1, envMapIntensity: 0.1 }), lineM = new T.MeshBasicMaterial({ color: 0x1c2532 }), glowM = new T.MeshBasicMaterial({ color: 0xffb428 });
    const box = (w, h, d, m, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); scene.add(o); return o; };
    box(W, H, 0.3, backM, W / 2, H / 2, -0.7); box(0.5, H + 0.5, 1.6, frameM, -0.25, H / 2 - 0.25, 0); box(0.5, H + 0.5, 1.6, frameM, W + 0.25, H / 2 - 0.25, 0); box(W + 1, 0.5, 1.6, frameM, W / 2, -0.25, 0); box(W + 1, 0.08, 0.1, glowM, W / 2, H + 0.02, 0.6);
    for (let i = 1; i < W; i++) box(0.04, H, 0.05, lineM, i, H / 2, -0.52); for (let j = 1; j < H; j++) box(W, 0.04, 0.05, lineM, W / 2, j, -0.52);
    // a pool of cells: a body block and one face detail each
    const bodyG = new T.BoxGeometry(0.92, 0.92, 0.9), G = { dot: new T.CylinderGeometry(0.2, 0.2, 0.12, 14), bar: new T.BoxGeometry(0.94, 0.16, 0.1), plate: new T.BoxGeometry(0.56, 0.56, 0.1), saw: new T.CylinderGeometry(0.4, 0.4, 0.1, 10) }; G.dot.rotateX(PI / 2); G.saw.rotateX(PI / 2);
    const mats = PIECES.map(p => ({ body: new T.MeshStandardMaterial({ color: p.c, roughness: 0.45, metalness: 0.35 }), trim: new T.MeshStandardMaterial({ color: p.t, roughness: 0.5, metalness: 0.3, emissive: p.deco === 'bar' ? p.t : 0x000000, emissiveIntensity: 0.6 }) }));
    const ghostM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13 });
    function cell() { const g = new T.Group(), b = new T.Mesh(bodyG, mats[0].body), d = new T.Mesh(G.dot, mats[0].trim); d.position.z = 0.48; g.add(b); g.add(d); g.visible = false; scene.add(g); return { g, b, d }; }
    function paint(c, k, x, y, ghost) { c.g.visible = true; c.g.position.set(x + 0.5, y + 0.5, 0); c.b.material = ghost ? ghostM : mats[k].body; c.d.visible = !ghost; c.d.geometry = G[PIECES[k].deco]; c.d.material = mats[k].trim; if (PIECES[k].saw) c.d.rotation.z += 0.3; }
    const gridCells = [], liveCells = [], ghostCells = [], nextCells = [];
    for (let i = 0; i < W * H; i++) gridCells.push(cell()); for (let i = 0; i < 6; i++) { liveCells.push(cell()); ghostCells.push(cell()); }

    // ---------- the game ----------
    const grid = []; for (let y = 0; y < H + 4; y++) grid.push(new Array(W).fill(-1));
    let cur = null, next = Math.floor(Math.random() * SCRAP), total = 0, placed = 0, fallT = 0, time = 0, over = false, flash = 0;
    const hold = { mx: 0, t: 0, rot: false, drop: false };
    const fits = (cells, px, py) => cells.every(c => { const x = px + c[0], y = py + c[1]; return x >= 0 && x < W && y >= 0 && (y >= H + 4 || grid[y][x] < 0); });
    // no bag, no weights, no mercy: every weapon is as likely as any other
    const pickNext = () => Math.floor(Math.random() * SCRAP);
    function spawn() {
      const k = next; next = pickNext(); const cells = PIECES[k].cells.map(c => c.slice()), minY = Math.min.apply(null, cells.map(c => c[1])), maxX = Math.max.apply(null, cells.map(c => c[0]));
      cur = { k, cells, x: Math.floor((W - maxX - 1) / 2), y: H - 1 - Math.max.apply(null, cells.map(c => c[1])) }; fallT = 0;
      if (!fits(cur.cells, cur.x, cur.y)) { cur = null; finish(false); }
    }
    function turn() {
      if (!cur || cur.cells.length === 1) return;
      // a quarter turn about the middle of the piece, nudged sideways if a wall is in the way
      const cx = Math.round(cur.cells.reduce((a, c) => a + c[0], 0) / cur.cells.length), cy = Math.round(cur.cells.reduce((a, c) => a + c[1], 0) / cur.cells.length);
      const r = cur.cells.map(c => [cx + (c[1] - cy), cy - (c[0] - cx)]);
      for (const dx of [0, -1, 1, -2, 2]) for (const dy of [0, 1]) if (fits(r, cur.x + dx, cur.y + dy)) { cur.cells = r; cur.x += dx; cur.y += dy; Sfx.play('tick', 0.5); return; }
    }
    function shift(dx) { if (cur && fits(cur.cells, cur.x + dx, cur.y)) { cur.x += dx; Sfx.play('tick', 0.3); } }
    function clearRow(y) { for (let x = 0; x < W; x++) { tv.set(x + 0.5, y + 0.5, 0.6); fx.spark(tv, 0xffe0a0, 1); } grid.splice(y, 1); grid.push(new Array(W).fill(-1)); }
    function lock() {
      const p = PIECES[cur.k]; cur.cells.forEach(c => { grid[cur.y + c[1]][cur.x + c[0]] = cur.k; }); placed++;
      let got = 0;
      if (p.saw) { const y = cur.y; if (grid[y].filter(v => v >= 0).length > 1) { clearRow(y); got++; Sfx.play('grind', 0.9); feed('The saw cut a row away', 'ally'); } else grid[y][cur.x] = -1; }
      for (let y = H + 3; y >= 0; y--) if (grid[y].every(v => v >= 0)) { clearRow(y); got++; }
      cur = null;
      if (got) { total += got; flash = 0.25; if (!p.saw) Sfx.play('hit', 0.9); if (got >= 2) feed(got + ' rows at once', 'ally'); if (total >= GOAL) { draw(); finish(true); return; } }
      else Sfx.play('step', 0.6);
      spawn();
    }
    function step() { if (!cur) return; if (fits(cur.cells, cur.x, cur.y - 1)) cur.y--; else lock(); }
    function drop() { if (!cur) return; while (fits(cur.cells, cur.x, cur.y - 1)) cur.y--; lock(); }

    // ---------- HUD ----------
    const hud = $('hud'); hud.classList.add('runmode', 'stackmode');
    $('weapons').innerHTML = '<div class="wp"><span class="wp-key">NEXT</span><span class="wp-name">Nobody knows</span></div>';
    $('feed').innerHTML = ''; $('beacons').hidden = true; $('respawn').hidden = true;
    ['btn-boost', 'btn-alt', 'btn-saw', 'btn-lock', 'btn-super', 'btn-attach', 'trow-build', 'ring'].forEach(id => { $(id).hidden = true; }); $('btn-jump').hidden = false; $('btn-fire').textContent = 'TURN'; $('btn-jump').textContent = 'DROP';
    $('bossbar').hidden = false; $('bossbar').className = '';
    function feed(text, cls) { const f = $('feed'), d = document.createElement('div'); d.textContent = text; d.className = cls || ''; f.prepend(d); while (f.children.length > 3) f.lastChild.remove(); setTimeout(() => d.remove(), 5000); }
    feed(engine.touch ? 'Left thumb slides the piece and pulls it down. TURN turns it, DROP drops it.' : 'A and D slide, W or click turns, S pulls down, Space drops.', 'ally');

    function finish(win, forfeit) {
      if (over) return; over = true;
      onEnd({ mode: 'stack', stage: 0, goal: GOAL, win, draw: false, forfeit: !!forfeit, credits: win ? MG.STACK_PRIZE : 0, rows: total, placed, kills: 0, deaths: 0, dmg: 0, score: [total, 0], time: Math.round(time), streak: 0, stuns: 0, grabs: 0, map: 'crate', difficulty: 'normal', bossTeam: -1, level: null });
    }
    function draw() {
      let n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = gridCells[n++], k = grid[y][x]; if (k < 0) c.g.visible = false; else paint(c, k, x, y); }
      let gy = cur ? cur.y : 0; if (cur) while (fits(cur.cells, cur.x, gy - 1)) gy--;
      for (let i = 0; i < 6; i++) {
        const c = cur && cur.cells[i]; if (c && cur.y + c[1] < H) paint(liveCells[i], cur.k, cur.x + c[0], cur.y + c[1]); else liveCells[i].g.visible = false;
        if (c && gy !== cur.y && gy + c[1] < H) paint(ghostCells[i], cur.k, cur.x + c[0], gy + c[1], true); else ghostCells[i].g.visible = false;
      }
    }
    function update(dt) {
      if (over) { fx.update(dt); return; }
      dt = Math.min(dt, 0.05); time += dt; input.lookX = 0; input.lookY = 0;
      // sideways: one step on a press, then steady repeats while held
      const mx = input.mx > 0.5 ? 1 : input.mx < -0.5 ? -1 : 0;
      if (mx !== hold.mx) { hold.mx = mx; hold.t = 0.2; if (mx) shift(mx); } else if (mx) { hold.t -= dt; if (hold.t <= 0) { hold.t = 0.07; shift(mx); } }
      const rot = input.fire1 || input.mz > 0.5; if (rot && !hold.rot) turn(); hold.rot = rot;
      const dr = input.jump; if (dr && !hold.drop) drop(); hold.drop = dr;
      if (over) return;
      fallT += dt * (input.mz < -0.5 ? 12 : 1); const gap = Math.max(0.26, 0.55 - time / 300);
      while (fallT >= gap && !over) { fallT -= gap; step(); }
      flash = Math.max(0, flash - dt);
      draw(); fx.update(dt);
      // camera: fit the crate and the next-piece box on any screen
      const a = camera.aspect, dist = Math.max((H + (engine.touch ? (a < 1 ? 8 : 7) : 4)) / 0.728, (W + 2.5) / (0.728 * a));
      camera.position.set(W / 2, H / 2 + (engine.touch ? (a < 1 ? -1 : 2.4) : 1), dist); camera.lookAt(camera.position.x, camera.position.y, 0);
      glowM.color.setHex(flash > 0 ? 0xffffff : 0xffb428);
      $('score-a').textContent = total; $('score-b').textContent = GOAL; const tl = Math.floor(time); $('timer').textContent = Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
      $('score-goal').textContent = 'Pack ' + GOAL + ' full rows to win'; $('boss-name').textContent = total + ' of ' + GOAL + ' rows'; $('boss-fill').style.transform = 'scaleX(' + Math.min(1, total / GOAL) + ')';
    }
    spawn(); update(0.001);
    return {
      scene, camera, update, player: { mech: { weapons: [] }, alive: true }, isRunner: true,
      resize() { camera.aspect = engine.w / engine.h; camera.updateProjectionMatrix(); },
      forfeit() { finish(false, true); },
      debug: { grid, W, H, get cur() { return cur; }, get total() { return total; }, shift, turn, drop, fits }
    };
  };
})(window.MG);
