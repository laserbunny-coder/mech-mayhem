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
    { name: 'Hornet autocannon', id: 'hornet', view: 'side', c: 0xf2b541, cells: [[0, 0], [1, 0]] },
    { name: 'Lance laser', id: 'lance', view: 'side', c: 0x4fe0a0, cells: [[0, 0], [1, 0], [2, 0]] },
    { name: 'Scatter flak gun', id: 'scatter', view: 'side', arm: true, c: 0xf07a3c, cells: [[0, 0], [1, 0], [0, 1]] },
    { name: 'Javelin railgun', id: 'javelin', view: 'side', c: 0x7fc8ff, cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
    { name: 'Hammer arm', id: 'hammer', view: 'top', c: 0x8d96a3, cells: [[0, 0], [1, 0], [2, -1], [2, 0], [2, 1]] },
    { name: 'Grapple claw', id: 'grapple', view: 'side', c: 0xc77dff, cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2]] },
    { name: 'Swarm rocket pod', id: 'swarm', view: 'front', c: 0xe86a5a, cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
    { name: 'Nova plasma thrower', id: 'nova', view: 'side', c: 0x38d6d6, cells: [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]] },
    { name: 'Scrap', c: 0x565d68, cells: [] }
  ];
  PIECES.forEach(p => { const xs = p.cells.map(c => c[0]), ys = p.cells.map(c => c[1]); p.x0 = Math.min.apply(null, xs); p.y0 = Math.min.apply(null, ys); p.bw = Math.max.apply(null, xs) - p.x0 + 1; p.bh = Math.max.apply(null, ys) - p.y0 + 1; });
  const SCRAP = PIECES.length - 1;
  // a picture of each real weapon model, stretched over its piece, so every block shows its slice of the gun
  function bake(engine, save) {
    const key = (save.loadout.paint || 0) + ':' + JSON.stringify(save.loadout.colors || ''); if (MG._stackTex && MG._stackTex.key === key) return MG._stackTex.tex;
    const r = engine.renderer, sc = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100), box = new T.Box3(), v = new T.Vector3(), ctr = new T.Vector3();
    sc.environment = engine.env; sc.add(new T.HemisphereLight(0xffffff, 0x555c66, 1.1)); const sun = new T.DirectionalLight(0xffffff, 1); sc.add(sun);
    const mats = MG.makeMats(save.loadout.paint || 0, 0x35c8ff, true, save.loadout), tex = [];
    const oldT = r.getRenderTarget(), oldC = new T.Color(); r.getClearColor(oldC); const oldA = r.getClearAlpha();
    PIECES.forEach((p, i) => {
      if (!p.id) return; const g = MG.buildWeaponModel(MG.CATALOG[p.id], mats, !!p.arm).group; sc.add(g); g.updateMatrixWorld(true); box.setFromObject(g); box.getCenter(ctr);
      const dir = p.view === 'top' ? [0, 1, 0] : p.view === 'front' ? [0, 0, 1] : [-1, 0, 0]; cam.up.set(p.view === 'top' ? 1 : 0, p.view === 'top' ? 0 : 1, 0);
      cam.position.set(ctr.x + dir[0] * 30, ctr.y + dir[1] * 30, ctr.z + dir[2] * 30); cam.lookAt(ctr); cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      let l = 1e9, rr = -1e9, b = 1e9, t = -1e9; for (let n = 0; n < 8; n++) { v.set(n & 1 ? box.max.x : box.min.x, n & 2 ? box.max.y : box.min.y, n & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse); l = Math.min(l, v.x); rr = Math.max(rr, v.x); b = Math.min(b, v.y); t = Math.max(t, v.y); }
      const px = (rr - l) * 0.03, py = (t - b) * 0.03; cam.left = l - px; cam.right = rr + px; cam.bottom = b - py; cam.top = t + py; cam.updateProjectionMatrix();
      sun.position.copy(cam.position).add(v.set(6, 12, 4));
      const rt = new T.WebGLRenderTarget(p.bw * 128, p.bh * 128); r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(sc, cam); sc.remove(g); tex[i] = rt.texture;
    });
    r.setRenderTarget(oldT); r.setClearColor(oldC, oldA); MG._stackTex = { key, tex }; return tex;
  }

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
    const bodyG = new T.BoxGeometry(0.97, 0.97, 0.9), tex = bake(engine, save);
    const mats = PIECES.map((p, i) => ({ body: new T.MeshStandardMaterial({ color: new T.Color(p.c).multiplyScalar(0.42), roughness: 0.6, metalness: 0.3 }), face: tex[i] ? new T.MeshBasicMaterial({ map: tex[i], transparent: true }) : null }));
    const ghostM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13 });
    function cell() { const g = new T.Group(), b = new T.Mesh(bodyG, mats[0].body), d = new T.Mesh(new T.PlaneGeometry(1, 1), mats[0].face); d.position.z = 0.47; g.add(b); g.add(d); g.visible = false; scene.add(g); return { g, b, d, sig: -1 }; }
    // v packs the weapon, which slice of its picture this block shows, and how far the piece was turned
    const pack = (k, sx, sy, rot) => k | (sx << 4) | (sy << 8) | (rot << 12);
    function paint(c, v, x, y, ghost) {
      const k = v & 15, p = PIECES[k]; c.g.visible = true; c.g.position.set(x + 0.5, y + 0.5, 0); c.b.material = ghost ? ghostM : mats[k].body; c.d.visible = !ghost && !!mats[k].face; if (!c.d.visible || c.sig === v) return;
      const sx = (v >> 4) & 15, sy = (v >> 8) & 15, u0 = sx / p.bw, u1 = (sx + 1) / p.bw, v0 = sy / p.bh, v1 = (sy + 1) / p.bh, uv = c.d.geometry.attributes.uv;
      uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); uv.needsUpdate = true; c.d.material = mats[k].face; c.d.rotation.z = -((v >> 12) & 3) * PI / 2; c.sig = v;
    }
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
      const k = next; next = pickNext(); const cells = PIECES[k].cells.map(c => c.slice()), src = PIECES[k].cells.map(c => [c[0] - PIECES[k].x0, c[1] - PIECES[k].y0]), minY = Math.min.apply(null, cells.map(c => c[1])), maxX = Math.max.apply(null, cells.map(c => c[0]));
      cur = { k, cells, src, rot: 0, x: Math.floor((W - maxX - 1) / 2), y: H - 1 - Math.max.apply(null, cells.map(c => c[1])) }; fallT = 0;
      if (!fits(cur.cells, cur.x, cur.y)) { cur = null; finish(false); }
    }
    function turn() {
      if (!cur || cur.cells.length === 1) return;
      // a quarter turn about the middle of the piece, nudged sideways if a wall is in the way
      const cx = Math.round(cur.cells.reduce((a, c) => a + c[0], 0) / cur.cells.length), cy = Math.round(cur.cells.reduce((a, c) => a + c[1], 0) / cur.cells.length);
      const r = cur.cells.map(c => [cx + (c[1] - cy), cy - (c[0] - cx)]);
      for (const dx of [0, -1, 1, -2, 2]) for (const dy of [0, 1]) if (fits(r, cur.x + dx, cur.y + dy)) { cur.cells = r; cur.rot = (cur.rot + 1) & 3; cur.x += dx; cur.y += dy; Sfx.play('tick', 0.5); return; }
    }
    function shift(dx) { if (cur && fits(cur.cells, cur.x + dx, cur.y)) { cur.x += dx; Sfx.play('tick', 0.3); } }
    function clearRow(y) { for (let x = 0; x < W; x++) { tv.set(x + 0.5, y + 0.5, 0.6); fx.spark(tv, 0xffe0a0, 1); } grid.splice(y, 1); grid.push(new Array(W).fill(-1)); }
    function lock() {
      const p = PIECES[cur.k]; cur.cells.forEach((c, i) => { grid[cur.y + c[1]][cur.x + c[0]] = pack(cur.k, cur.src[i][0], cur.src[i][1], cur.rot); }); placed++;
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
        const c = cur && cur.cells[i]; if (c && cur.y + c[1] < H) paint(liveCells[i], pack(cur.k, cur.src[i][0], cur.src[i][1], cur.rot), cur.x + c[0], cur.y + c[1]); else liveCells[i].g.visible = false;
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
      debug: { grid, W, H, force: k => { next = k; }, get cur() { return cur; }, get total() { return total; }, shift, turn, drop, fits }
    };
  };
})(window.MG);
