// Mech Mayhem: hangar, store, workshop list, controls and the main loop
(function (MG) {
  'use strict';
  const T = THREE;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const C = MG.CATALOG;
  const canvas = $('view');
  const engine = MG.Engine;
  try { engine.init(canvas); } catch (err) {
    $('panel-body').innerHTML = '<p class="hint">This device or browser could not start 3D graphics (WebGL), so the game cannot run here. Try a current version of Chrome, Edge, Safari or Firefox.</p>';
    return;
  }
  if (engine.touch) document.body.classList.add('touch');
  const save = MG.load();
  let mode = 'hangar', tab = 'hangar', openSlot = null, battle = null, editor = null, paused = false, hangarMech = null, locked = false;

  let toastT = 0;
  MG.toast = function (msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); };

  // ---------- hangar scene ----------
  const hangar = new T.Scene();
  hangar.background = new T.Color(0x0b0f14); hangar.fog = new T.Fog(0x0b0f14, 38, 95); hangar.environment = engine.env;
  hangar.add(new T.HemisphereLight(0xcfe0ff, 0x2a2622, 0.3));
  const keyL = new T.DirectionalLight(0xfff2dc, 1.5); keyL.position.set(9, 18, 12); keyL.castShadow = true; keyL.shadow.mapSize.set(2048, 2048);
  Object.assign(keyL.shadow.camera, { left: -14, right: 14, top: 16, bottom: -6, near: 1, far: 60 }); keyL.shadow.bias = -0.0005; keyL.shadow.normalBias = 0.04; hangar.add(keyL);
  const rim = new T.DirectionalLight(0x58b6ff, 0.7); rim.position.set(-12, 8, -10); hangar.add(rim);
  (function () {
    const floor = new T.Mesh(new T.CircleGeometry(60, 48), new T.MeshLambertMaterial({ color: 0x2a333d })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; hangar.add(floor);
    const pad = new T.Mesh(new T.CylinderGeometry(11, 11.6, 0.5, 48), new T.MeshLambertMaterial({ color: 0x46535f })); pad.position.y = 0.25; pad.receiveShadow = true; hangar.add(pad);
    const ring = new T.Mesh(new T.TorusGeometry(11.3, 0.09, 6, 64), new T.MeshBasicMaterial({ color: 0xffb020 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.52; hangar.add(ring);
    const gridH = new T.GridHelper(120, 60, 0x24303b, 0x18212a); gridH.position.y = 0.02; hangar.add(gridH);
    const pillar = new T.MeshStandardMaterial({ color: 0x1a222b, metalness: 0.7, roughness: 0.5 }), strip = new T.MeshBasicMaterial({ color: 0x9fd4ff });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.62 + i * 0.22), x = Math.sin(a) * 30, z = Math.cos(a) * 30;
      const p = new T.Mesh(new T.BoxGeometry(3, 34, 3), pillar); p.position.set(x, 17, z); p.lookAt(0, 17, 0); hangar.add(p);
      const s = new T.Mesh(new T.BoxGeometry(0.35, 20, 0.2), strip); s.position.set(Math.sin(a) * 28.4, 13, Math.cos(a) * 28.4); s.lookAt(0, 13, 0); hangar.add(s);
    }
  })();
  const turntable = new T.Group(); turntable.position.y = 0.5; hangar.add(turntable);
  const hCam = new T.PerspectiveCamera(38, engine.w / engine.h, 0.5, 300);
  const hOrbit = { yaw: 0.55, pitch: 0.1, dist: 27, spin: true };

  const iconCache = {};
  function decalIcon(k) { return iconCache[k] || (iconCache[k] = MG.decalCanvas(k, 0xe8ecf0, 7).toDataURL()); }
  // colour pickers and the decal number: repaint the mech while the picker is still open, save when it closes
  function painterInput(e, done) {
    const el = e.target, k = el.dataset && el.dataset.pc; if (!k) return; const L = save.loadout;
    if (k === 'decalNum') L.decalNum = Math.max(0, Math.min(99, parseInt(el.value, 10) || 0));
    else {
      const v = parseInt(el.value.slice(1), 16);
      if ((k === 'paintA' || k === 'paintB') && L.paint !== 'custom') { const p = MG.PAINTS[L.paint] || MG.PAINTS[0]; L.paintA = p.a; L.paintB = p.b; L.paint = 'custom'; }
      L[k] = v;
    }
    rebuildHangarMech(); if (done) { MG.persist(save); if (k !== 'decalNum') render(); }
  }
  function rebuildHangarMech() {
    if (hangarMech) turntable.remove(hangarMech.root);
    hangarMech = MG.buildMech(save.loadout, save, { team: 0x35c8ff });
    turntable.add(hangarMech.root);
  }
  function setOffsets() {
    engine.resize();
    const w = engine.w, h = engine.h, narrow = w <= 760;
    hOrbit.dist = narrow ? 44 : 27; if (editor) editor.orbit.dist = narrow ? 21 : 13;
    [hCam, editor && editor.camera].forEach(cam => {
      if (!cam) return; cam.aspect = w / h;
      if (narrow) cam.setViewOffset(w, h, 0, h * 0.25, w, h); else cam.setViewOffset(w, h, -Math.min(400, w * 0.4) / 2, 0, w, h);
      cam.updateProjectionMatrix();
    });
    if (battle) battle.resize();
  }

  // ---------- panel rendering ----------
  const body = $('panel-body');
  function fmtW(w) { return w.toFixed(1) + ' t'; }
  function weaponLine(w) {
    const d = Math.round(MG.dpsOf(w));
    return d + ' dmg/s · ' + w.range + ' m · ' + fmtW(w.weight);
  }
  function partLine(p) {
    if (p.kind === 'legs') return 'Carries ' + p.load + ' t · ' + Math.round(p.speed * 3.6) + ' km/h · +' + p.hp + ' armor · ' + fmtW(p.weight);
    if (p.kind === 'torso') return '+' + p.hp + ' armor · ' + fmtW(p.weight);
    if (p.kind === 'weapon' || p.kind === 'core') return weaponLine(p);
    if (p.kind === 'module') return fmtW(p.weight) + (p.shield ? ' · ' + p.shield + ' shield' : '');
    if (p.kind === 'armor') { const st = MG.customStats(p); return '+' + st.hp + ' armor · ' + fmtW(st.weight); }
    if (p.kind === 'build') return p.bricks + ' bricks to build';
    if (p.kind === 'material') return MG.metalLine(p);
    return '';
  }
  function statsHtml() {
    const st = MG.computeStats(save.loadout, save);
    const pct = Math.round(st.ratio * 100), cls = st.ratio > 1 ? 'over' : st.ratio > 0.75 ? 'warn' : '';
    const cell = (k, v, u) => '<div class="stat"><dt>' + k + '</dt><dd class="num">' + v + (u ? '<small>' + u + '</small>' : '') + '</dd></div>';
    return '<dl class="stats">' + cell('Speed', Math.round(st.speed * 3.6), 'km/h') + cell('Armor', st.hp + (st.shield ? '+' + st.shield : '')) + cell('Firepower', Math.round(st.dps), '/s') +
      cell('Weight', st.weight.toFixed(1), 't') + cell('Turning', Math.round(st.turn * 57.3), '°/s') + cell('Weapons', st.weapons.length) + '</dl>' +
      '<div class="load"><div class="load-top"><span>Load on legs</span><span class="num">' + st.carried.toFixed(1) + ' of ' + st.load + ' t (' + pct + '%)</span></div>' +
      '<div class="meter ' + cls + '"><i style="transform:scaleX(' + Math.min(1, st.ratio / 1.4) + ')"></i></div>' +
      '<p class="hint">' + (st.ratio > 1 ? 'Overloaded. The legs can still move it, but slowly. Strip weight or fit stronger legs.' : st.ratio > 0.75 ? 'Heavy build. You are trading speed for armor and guns.' : 'Light on its feet. There is room for more armor or guns.') + '</p></div>';
  }
  function slotOptions(slot) {
    let opts = [];
    if (slot === 'legs' || slot === 'torso') opts = save.owned.map(id => C[id]).filter(p => p.kind === slot).map(p => ({ id: p.id, n: p.name, d: partLine(p) }));
    else if (MG.WEAPON_SLOTS.includes(slot)) {
      opts = [{ id: null, n: 'Empty', d: 'No weapon, no weight' }].concat(save.owned.map(id => C[id]).filter(p => p.kind === 'weapon').map(p => ({ id: p.id, n: p.name, d: weaponLine(p) })))
        .concat(save.custom.filter(c => c.type === 'weapon').map(c => { const w = MG.weaponDef(save, c.id); return { id: c.id, n: c.name + ' (yours)', d: weaponLine(w) + ' · ' + w.barrels + (w.barrels > 1 ? ' barrels' : ' barrel') }; }));
    } else if (slot === 'mod1' || slot === 'mod2') {
      opts = [{ id: null, n: 'Empty', d: 'No module' }].concat(save.owned.map(id => C[id]).filter(p => p.kind === 'module').map(p => ({ id: p.id, n: p.name, d: p.desc + ' ' + fmtW(p.weight) })));
    } else {
      opts = [{ id: null, n: 'Empty', d: 'Nothing bolted on' }].concat(save.owned.map(id => C[id]).filter(p => p.kind === 'armor').map(p => ({ id: p.id, n: p.name, d: partLine(p) })))
        .concat(save.custom.filter(c => c.type === 'armor').map(c => { const st = MG.customStats(c); return { id: c.id, n: c.name + ' (yours)', d: '+' + st.hp + ' armor · ' + fmtW(st.weight) }; }));
    }
    return opts;
  }
  function slotHtml(slot, label, isMount) {
    const cur = isMount ? save.loadout.mounts[slot] : save.loadout[slot];
    const def = cur ? (C[cur] || MG.customById(save, cur)) : null;
    let wt = '';
    if (def) wt = fmtW(def.shapes ? MG.customStats(def).weight : def.weight);
    const key = (isMount ? 'm:' : 's:') + slot, open = openSlot === key;
    let h = '<div class="slot' + (open ? ' open' : '') + '"><button type="button" data-slot="' + key + '" aria-expanded="' + open + '"><span class="k">' + label + '</span><span class="v' + (def ? '' : ' empty') + '">' + (def ? esc(def.name) : 'Empty') + '</span><span class="w num">' + wt + '</span></button>';
    if (open) {
      h += '<div class="options">' + slotOptions(slot).map(o => '<button type="button" class="opt" data-pick="' + key + '" data-id="' + (o.id || '') + '" aria-pressed="' + ((o.id || null) === (cur || null)) + '"><span class="n">' + esc(o.n) + '</span><span class="d">' + esc(o.d) + '</span></button>').join('') + '</div>';
      if (isMount && slotOptions(slot).length < 2) h += '<p class="hint" style="padding:8px 10px">Buy ready-made armor in the Store tab, or build your own in the Workshop tab, then bolt it on here.</p>';
    }
    return h + '</div>';
  }
  function renderHangar() {
    let h = statsHtml();
    h += '<div class="stack"><div class="group-title">Frame and weapons</div>' + Object.keys(MG.SLOT_NAMES).map(s => slotHtml(s, MG.SLOT_NAMES[s], false)).join('') + '</div>';
    h += '<p class="hint">Two module slots. Fit two different modules, or the same one twice to double its effect.</p>';
    h += '<div class="stack"><div class="group-title">Armor mounts</div>' + Object.keys(MG.MOUNTS).map(s => slotHtml(s, MG.MOUNTS[s], true)).join('') + '</div>';
    { const r = MG.computeStats(save.loadout, save).resist, pc = v => Math.round(Math.min(0.6, v) * 100) + '%';
      h += '<p class="hint">Armor also blocks part of each hit from the side it covers. Right now: front ' + pc(r.front) + ', back ' + pc(r.back) + ', left ' + pc(r.left) + ', right ' + pc(r.right) + '.</p>'; }
    h += '<div class="stack"><div class="group-title">Paint</div><div class="swatches">' + MG.PAINTS.map((p, i) => '<button type="button" class="swatch" data-paint="' + i + '" aria-pressed="' + (save.loadout.paint === i) + '" title="' + p.name + '" aria-label="' + p.name + '" style="background:linear-gradient(135deg,#' + p.a.toString(16).padStart(6, '0') + ' 0 62%,#' + p.b.toString(16).padStart(6, '0') + ' 62%)"></button>').join('') + '</div>';
    { const L = save.loadout, hex = v => '#' + (v >>> 0).toString(16).padStart(6, '0'), cur = L.paint === 'custom' ? { a: L.paintA, b: L.paintB } : MG.PAINTS[L.paint] || MG.PAINTS[0];
      h += '<div class="painter"><span class="k">Mix your own</span><label>Main <input type="color" data-pc="paintA" value="' + hex(cur.a) + '"></label><label>Trim <input type="color" data-pc="paintB" value="' + hex(cur.b) + '"></label></div></div>';
      h += '<div class="stack"><div class="group-title">Decal</div><div class="swatches"><button type="button" class="swatch dec" data-decal="" aria-pressed="' + !L.decal + '" title="No decal">None</button>' + Object.keys(MG.DECALS).map(k => '<button type="button" class="swatch dec" data-decal="' + k + '" aria-pressed="' + (L.decal === k) + '" title="' + MG.DECALS[k][0] + '" aria-label="' + MG.DECALS[k][0] + '"><img alt="" src="' + decalIcon(k) + '"></button>').join('') + '</div>';
      h += '<div class="painter"><label>Decal colour <input type="color" data-pc="decalColor" value="' + hex(L.decalColor === undefined ? 0xffffff : L.decalColor) + '"></label>' + (L.decal === 'number' ? '<label>Number <input type="number" min="0" max="99" data-pc="decalNum" value="' + (L.decalNum === undefined ? 7 : L.decalNum) + '"></label>' : '') + '</div><p class="hint">Your decal goes on the roof, back and sides of the body.</p></div>'; }
    h += '<p class="hint">Battles won: ' + save.wins + ' of ' + save.battles + '. Opponents bring better parts as you win.</p>';
    body.innerHTML = h;
  }
  function renderStore() {
    const groups = [['legs', 'Legs'], ['torso', 'Bodies'], ['weapon', 'Weapons'], ['module', 'Modules'], ['armor', 'Ready-made armor'], ['build', 'Things to build in battle with bricks'], ['core', 'Weapon cores for the workshop'], ['material', 'Workshop metals']];
    let h = '<p class="hint">Win battles to earn credits. Anything you buy is yours to fit as many times as you like.</p>';
    groups.forEach(g => {
      const items = MG.byKind(g[0]).filter(p => p.price > 0); if (!items.length) return;
      h += '<div class="stack"><div class="group-title">' + g[1] + '</div>' + items.map(p => {
        const own = save.owned.includes(p.id);
        return '<div class="card"><div class="info"><span class="n">' + esc(p.name) + '</span><span class="d">' + esc(p.desc) + '</span><span class="s num">' + partLine(p) + '</span></div>' +
          (own ? '<span class="owned">Owned</span>' : '<button type="button" class="num" data-buy="' + p.id + '"' + (save.credits < p.price ? ' disabled title="Not enough credits"' : '') + '>' + p.price + ' cr</button>') + '</div>';
      }).join('') + '</div>';
    });
    body.innerHTML = h;
  }
  let delArmed = null;
  function renderWorkshop() {
    let h = '<p class="hint">Join basic metal shapes into your own armor plates, shields and guns. Everything you add has weight, so a mech wearing a lot of it moves slower.</p>';
    h += '<div class="row"><button type="button" class="primary" data-new="armor">New armor piece</button><button type="button" class="primary" data-new="weapon">New weapon</button></div>';
    [['armor', 'Your armor and shields'], ['weapon', 'Your weapons']].forEach(g => {
      const items = save.custom.filter(c => c.type === g[0]);
      h += '<div class="stack"><div class="group-title">' + g[1] + '</div>';
      if (!items.length) h += '<p class="hint">' + (g[0] === 'armor' ? 'Nothing built yet. Armor pieces bolt onto the chest, back, top, hips or either side as a shield.' : 'Nothing built yet. A custom weapon is a core you own with your own housing built around it.') + '</p>';
      h += items.map(c => {
        const st = MG.customStats(c), w = g[0] === 'weapon' ? MG.weaponDef(save, c.id) : null;
        return '<div class="card"><div class="info"><span class="n">' + esc(c.name) + '</span><span class="s num">' + (w ? weaponLine(w) : '+' + st.hp + ' armor · ' + fmtW(st.weight)) + ' · ' + c.shapes.length + ' shapes</span></div>' +
          '<button type="button" data-edit="' + c.id + '">Edit</button><button type="button" class="danger" data-del="' + c.id + '">' + (delArmed === c.id ? 'Really delete?' : 'Delete') + '</button></div>';
      }).join('') + '</div>';
    });
    body.innerHTML = h;
  }
  function render() {
    $('credits').textContent = save.credits.toLocaleString('en-US');
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    if (mode === 'editor') return;
    const top = body.scrollTop;
    if (tab === 'hangar') renderHangar(); else if (tab === 'store') renderStore(); else renderWorkshop();
    body.scrollTop = top;
  }
  function commit(rebuild) { MG.persist(save); if (rebuild) rebuildHangarMech(); render(); }

  // ---------- panel events ----------
  document.querySelector('.tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || mode === 'editor') { if (b) MG.toast('Save or cancel the part you are building first.'); return; }
    tab = b.dataset.tab; openSlot = null; delArmed = null; render(); body.scrollTop = 0;
  });
  body.addEventListener('input', e => painterInput(e, false));
  body.addEventListener('change', e => painterInput(e, true));
  body.addEventListener('click', e => {
    if (mode === 'editor') return;
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.slot) { openSlot = openSlot === d.slot ? null : d.slot; render(); }
    else if (d.pick) {
      const slot = d.pick.slice(2), id = d.id || null;
      if (d.pick[0] === 'm') {
        // a piece you built exists once, so it can only be bolted to one place; store armor can be fitted anywhere
        if (id && !C[id]) Object.keys(save.loadout.mounts).forEach(k => { if (save.loadout.mounts[k] === id) delete save.loadout.mounts[k]; });
        if (id) save.loadout.mounts[slot] = id; else delete save.loadout.mounts[slot];
      } else save.loadout[slot] = id;
      openSlot = null; commit(true);
    }
    else if (d.paint !== undefined) { save.loadout.paint = +d.paint; commit(true); }
    else if (d.decal !== undefined) { save.loadout.decal = d.decal || null; commit(true); }
    else if (d.buy) {
      const p = C[d.buy]; if (save.credits < p.price || save.owned.includes(p.id)) return;
      save.credits -= p.price; save.owned.push(p.id); commit(false); MG.toast('Bought ' + p.name + '. ' + (p.kind === 'core' || p.kind === 'material' ? 'Use it in the Workshop tab.' : 'Fit it in the Hangar tab.'));
    }
    else if (d.new) openEditor(MG.newCustom(save, d.new), true);
    else if (d.edit) openEditor(MG.customById(save, d.edit), false);
    else if (d.del) {
      if (delArmed !== d.del) { delArmed = d.del; render(); return; }
      save.custom = save.custom.filter(c => c.id !== d.del);
      Object.keys(save.loadout.mounts).forEach(k => { if (save.loadout.mounts[k] === d.del) delete save.loadout.mounts[k]; });
      MG.WEAPON_SLOTS.forEach(s => { if (save.loadout[s] === d.del) save.loadout[s] = null; });
      delArmed = null; commit(true);
    }
  });
  function openEditor(cp, isNew) {
    editor = MG.Editor(engine, save, cp, result => {
      editor.unmount(); editor = null; mode = 'hangar';
      if (result) {
        const i = save.custom.findIndex(c => c.id === result.id);
        if (i >= 0) save.custom[i] = result; else save.custom.push(result);
        MG.toast(isNew ? 'Saved. Fit it to your mech in the Hangar tab.' : 'Saved.');
      }
      commit(true);
    });
    mode = 'editor'; setOffsets(); body.scrollTop = 0; editor.mount(body);
  }

  // ---------- overlays ----------
  function dialog(html) { $('dialog').classList.remove('wide'); $('dialog').innerHTML = html; $('overlay').hidden = false; }
  function pauseDialog() { dialog('<h2>Paused</h2><p>The battle is on hold.</p><div class="row"><button type="button" data-act="leave">Leave battle</button><button type="button" data-act="full">Full screen</button><button type="button" data-act="controls">Controls</button><button type="button" class="primary" data-act="resume">Resume</button></div>'); }
  function closeDialog() { $('overlay').hidden = true; }
  // How to play: every control, for controller, computer and phone
  function showControls(fromPause) {
    const rows = a => '<dl class="keys">' + a.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl>';
    const pad = [['Left stick', 'Walk'], ['Right stick', 'Look and aim'], ['RT', 'Fire arm weapons'], ['LT', 'Fire shoulder weapons'], ['A', 'Jump jets, if fitted'], ['B, LB or RB', 'Dash, if a booster is fitted'], ['X', 'Hold to use the saw arm, if fitted'], ['Y or right stick click', 'Let go of a lock, if a targeter is fitted. It locks on by itself'], ['D-pad up or left stick click', 'Super attack. You carry two per battle'], ['D-pad down', 'Hold to open the build ring, point the right stick at what you want and let go. A quick tap builds your last pick again'], ['D-pad left', 'Next to a wall: put your guns through it. Press again to step back'], ['Start', 'Pause']];
    const pc = [['W A S D', 'Walk'], ['Mouse', 'Look and aim'], ['Left click', 'Fire arm weapons'], ['Right click or F', 'Fire shoulder weapons'], ['Space', 'Jump jets, if fitted'], ['Shift', 'Dash, if a booster is fitted'], ['E', 'Hold to use the saw arm, if fitted'], ['Q', 'Let go of a lock, if a targeter is fitted. It locks on by itself, and a hard pull on the mouse also breaks it'], ['R', 'Super attack. You carry two per battle'], ['B', 'Hold to open the build ring, point the mouse at what you want and let go. A quick tap builds your last pick again'], ['G', 'Next to a wall: put your guns through it. Press again to step back'], ['Esc or P', 'Pause']];
    const mob = [['Left thumb', 'Drag anywhere on the left side to walk'], ['Right thumb', 'Drag anywhere else to look and aim'], ['FIRE', 'Fire arm weapons. Keep dragging on it to aim while firing'], ['ALT', 'Fire shoulder weapons'], ['JUMP', 'Jump jets, if fitted'], ['DASH', 'Dash, if a booster is fitted'], ['SAW', 'Hold to use the saw arm. Shows when one is fitted'], ['LOCK', 'Let go of a lock. Shows while your targeter is locked on'], ['SUPER', 'Super attack. Shows when it is ready. You carry two per battle'], ['BUILD', 'Opens the build ring. Tap the picture of what you want. Shows once you have enough bricks'], ['GUNS', 'Appears next to a wall. Puts your guns through it. Tap again to step back'], ['Pause', 'Top right corner of the screen']];
    const tips = [['Winning', 'Five minutes on the clock. The team that has destroyed the most mechs when it runs out wins. Your squad is blue'], ['Scope', 'Green is far, yellow is closer and hits harder, red is close and hits twice as hard'], ['Kill streak', 'Three kills without being destroyed earns one more super attack'], ['Mines', 'The dot shows the team. Your own team can walk over them. Shooting one sets it off, and the ones beside it'], ['Bricks', 'Knock a building down, then walk over its rubble to pick up bricks for building'], ['Weight', 'Everything you fit adds weight. A heavier mech walks and turns slower']];
    dialog('<h2>How to play</h2><h3>Controller</h3>' + rows(pad) + '<h3>Computer</h3>' + rows(pc) + '<h3>Phone and tablet</h3>' + rows(mob) + '<h3>Good to know</h3>' + rows(tips) + '<h3>Arcade: Alien run</h3>' + rows([['Run', 'A and D, the left stick, or your left thumb'], ['Aim up and down', 'W and S or the mouse, the right stick, or your right thumb'], ['Jump', 'Space, A on a controller, or JUMP. Jump jets give a second jump in the air'], ['Shoot', 'Left click fires the left arm and right click the right arm. RT and LT on a controller. FIRE on a phone fires both'], ['Dash', 'Shift, B on a controller, or DASH, if a booster is fitted']]) + '<h3>Arcade: Mech Fighter</h3>' + rows([['Move', 'A and D, the left stick, or your left thumb'], ['Hit', 'Left click and right click are your two arms. RT and LT on a controller. FIRE and ALT on a phone'], ['Rush', 'Hold toward the rival and hit: three fast punches'], ['Jump attack', 'Hold up (W) and hit, or hit while in the air'], ['Slam', 'Hold down (S) and hit. It shakes the floor, so jump to dodge one'], ['Block', 'Hold away from the rival and hold a hit button. Stops most of a hit and all stuns, but not the claw'], ['Hammer', 'Smashes and stuns up close. It is never thrown in the ring'], ['Grapple claw', 'Drags the rival to you and crushes them'], ['Saw', 'Hold E, X on a controller, or SAW, until it overheats'], ['Jump and dash', 'Space and Shift, A and B on a controller, or JUMP and DASH']]) + '<h3>Arcade: Armory stack</h3>' + rows([['Slide', 'A and D, the left stick, or your left thumb'], ['Turn', 'W or left click, RT on a controller, or TURN'], ['Pull down', 'Hold S, or pull the stick or your thumb down'], ['Drop', 'Space, A on a controller, or DROP']]) + '<div class="row"><button type="button" class="primary" data-act="' + (fromPause ? 'pauseback' : 'close') + '">Back</button></div>');
    $('dialog').classList.add('wide'); $('dialog').scrollTop = 0;
  }
  $('btn-controls').addEventListener('click', () => showControls(false));
  const DIFFS = [['easy', 'Easy', 'Weaker enemies that hit softer. Pays less.'], ['normal', 'Normal', 'A fair fight.'], ['hard', 'Hard', 'Better armed enemies that hit harder. Pays more.']];
  const MAPS = [['city', 'City', 'Streets and towers. Knock buildings down for bricks.'], ['carrier', 'Aircraft carrier', 'A long open flight deck at sea. Cover is jets, containers and the bridge tower.'], ['ship', 'Starship', 'The back of a warship in deep space, with defence lasers firing from the rails. Cover is towers, cargo pods and barriers.']];
  function mapRow() {
    const cur = MAPS.some(m => m[0] === save.map) ? save.map : 'city';
    return '<div class="diff">' + MAPS.map(d => '<button type="button" data-act="map" data-d="' + d[0] + '"' + (d[0] === cur ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + d[1] + '</button>').join('') + '</div><p class="diffnote">' + MAPS.find(d => d[0] === cur)[2] + '</p>';
  }
  function diffRow() {
    const cur = save.difficulty || 'normal';
    return '<div class="diff">' + DIFFS.map(d => '<button type="button" data-act="diff" data-d="' + d[0] + '"' + (d[0] === cur ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + d[1] + '</button>').join('') + '</div><p class="diffnote">' + DIFFS.find(d => d[0] === cur)[2] + '</p>';
  }
  // ---------- medals and records ----------
  // each medal: id, name, how to earn it, and a test against this battle's result (r) and the running records (R)
  const MEDALS = [
    ['first', 'First victory', 'Win any battle.', (r, R) => r.win],
    ['vet', 'Veteran', 'Win 10 battles.', (r, R) => R.wins >= 10],
    ['legend', 'Legend', 'Win 50 battles.', (r, R) => R.wins >= 50],
    ['ace', 'Ace', 'Destroy 10 mechs in one battle.', (r, R) => r.kills >= 10],
    ['streak', 'On a roll', 'Destroy 6 mechs in a row without being destroyed.', (r, R) => r.streak >= 6],
    ['clean', 'Untouchable', 'Win a battle without being destroyed once.', (r, R) => r.win && r.deaths === 0],
    ['hard', 'Hard as nails', 'Win a Free battle on Hard.', (r, R) => r.win && r.mode === 'free' && r.difficulty === 'hard'],
    ['slayer', 'Giant slayer', 'Help bring down the giant in a Giant hunt.', (r, R) => r.win && r.mode === 'boss' && r.bossTeam === 1],
    ['quick', 'Quick work', 'Bring down the giant in under two minutes.', (r, R) => r.win && r.mode === 'boss' && r.bossTeam === 1 && r.time < 120],
    ['giant', 'Last one standing', 'Win a Giant hunt as the giant.', (r, R) => r.win && r.mode === 'boss' && r.bossTeam === 0],
    ['keeper', 'Beacon keeper', 'Win a Capture battle.', (r, R) => r.win && r.mode === 'capture'],
    ['sweep', 'Clean sweep', 'Win Capture with the red team under 25 points.', (r, R) => r.win && r.mode === 'capture' && r.score[1] < 25],
    ['warden', 'Warden down', 'Beat campaign level 5.', (r, R) => (save.campaign || 0) >= 5],
    ['colossus', 'Colossus down', 'Finish the campaign.', (r, R) => (save.campaign || 0) >= MG.CAMPAIGN.length],
    ['stars', 'Star pilot', 'Earn all 30 campaign stars.', (r, R) => starTotal() >= MG.CAMPAIGN.length * 3],
    ['space', 'Spacewalker', 'Win a battle on the Starship.', (r, R) => r.win && r.map === 'ship'],
    ['stun', 'Hammer time', 'Stun 10 enemies with a thrown hammer.', (r, R) => R.stuns >= 10],
    ['reel', 'Reel them in', 'Grab 10 enemies with the grapple claw.', (r, R) => R.grabs >= 10],
    ['bug', 'Bug hunter', 'Destroy 100 aliens in the arcade.', (r, R) => (R.aliens || 0) >= 100],
    ['hive', 'Exterminator', 'Beat Alien run in the arcade.', (r, R) => r.mode === 'run' && r.win && r.stage === MG.RUN_STAGES.length - 1],
    ['flawless', 'Not a scratch', 'Win a Mech Fighter round without taking any damage.', (r, R) => r.mode === 'fight' && r.flawless],
    ['champ', 'Ring champion', 'Beat all five rivals in Mech Fighter.', (r, R) => r.mode === 'fight' && r.win && r.stage === MG.FIGHT_RIVALS.length - 1],
    ['packer', 'Quartermaster', 'Beat Armory stack in the arcade.', (r, R) => r.mode === 'stack' && r.win]
  ];
  const MEDAL_PAY = 150;
  function recs() { const R = save.records || (save.records = {}); ['battles', 'wins', 'kills', 'bestKills', 'bestDmg', 'bestStreak', 'stuns', 'grabs', 'bestCapture'].forEach(k => { R[k] = R[k] || 0; }); R.stars = R.stars || {}; R.medals = R.medals || []; return R; }
  function starTotal() { const s = recs().stars; return Object.keys(s).reduce((a, k) => a + s[k], 0); }
  // folds one finished battle into the records and returns the names of any medals it earned
  function recordBattle(r) {
    const R = recs();
    if (r.mode === 'run' || r.mode === 'fight' || r.mode === 'stack') { if (r.mode === 'run') R.aliens = (R.aliens || 0) + r.aliens; const got = []; MEDALS.forEach(m => { if (['bug', 'hive', 'flawless', 'champ', 'packer'].includes(m[0]) && !R.medals.includes(m[0]) && m[3](r, R)) { R.medals.push(m[0]); got.push(m[1]); } }); save.credits += got.length * MEDAL_PAY; return got; }
    if (r.forfeit) return [];
    R.battles++; if (r.win) R.wins++; R.kills += r.kills; R.stuns += r.stuns; R.grabs += r.grabs;
    R.bestKills = Math.max(R.bestKills, r.kills); R.bestDmg = Math.max(R.bestDmg, r.dmg); R.bestStreak = Math.max(R.bestStreak, r.streak);
    if (r.win && r.mode === 'boss' && r.bossTeam === 1 && (!R.fastGiant || r.time < R.fastGiant)) R.fastGiant = r.time;
    if (r.win && r.mode === 'capture') R.bestCapture = Math.max(R.bestCapture, r.score[0] - r.score[1]);
    // campaign stars: one for winning, two for winning with at most two losses, three for never being destroyed
    if (r.win && r.level) { const st = r.deaths === 0 ? 3 : r.deaths <= 2 ? 2 : 1; R.stars[r.level.n] = Math.max(R.stars[r.level.n] || 0, st); r.stars = st; }
    const got = [];
    MEDALS.forEach(m => { if (!R.medals.includes(m[0]) && m[3](r, R)) { R.medals.push(m[0]); got.push(m[1]); } });
    save.credits += got.length * MEDAL_PAY;
    return got;
  }
  function showMedals() {
    const R = recs(), cell = (k, v) => '<div class="stat"><dt>' + k + '</dt><dd class="num">' + v + '</dd></div>', mmss = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    dialog('<h2>Medals and records</h2><p>' + R.medals.length + ' of ' + MEDALS.length + ' medals earned. Each new medal pays ' + MEDAL_PAY + ' credits.</p><ul class="medals">' +
      MEDALS.map(m => '<li class="' + (R.medals.includes(m[0]) ? 'got' : '') + '"><b>' + m[1] + '</b>' + m[2] + (R.medals.includes(m[0]) ? '<span class="sr"> Earned.</span>' : '') + '</li>').join('') + '</ul>' +
      '<h3>Records</h3><dl class="stats">' + cell('Battles won', R.wins + ' of ' + R.battles) + cell('Mechs destroyed', R.kills) + cell('Most in one battle', R.bestKills) + cell('Longest streak', R.bestStreak) + cell('Most damage', R.bestDmg.toLocaleString('en-US')) +
      cell('Fastest giant kill', R.fastGiant ? mmss(R.fastGiant) : 'None yet') + cell('Best capture win', R.bestCapture ? 'by ' + R.bestCapture : 'None yet') + cell('Campaign stars', starTotal() + ' of ' + MG.CAMPAIGN.length * 3) + '</dl>' +
      '<div class="row"><button type="button" class="primary" data-act="close">Back</button></div>');
    $('dialog').classList.add('wide');
  }
  $('btn-medals').addEventListener('click', showMedals);

  // ---------- save: progress is kept in this browser by itself; a code moves it anywhere else ----------
  let pendingSave = null;
  function saveDialog(msg) {
    if (mode === 'editor') { MG.toast('Save or cancel the part you are building first.'); return; }
    MG.persist(save); pendingSave = null; let ok = false; try { ok = !!localStorage.getItem('ironwright-save-v1'); } catch (e) { ok = false; }
    const R = recs(), cell = (k, v) => '<div class="stat"><dt>' + k + '</dt><dd class="num">' + v + '</dd></div>';
    dialog('<h2>Save</h2>' + (msg ? '<p class="newmedal">' + msg + '</p>' : '') +
      '<p>' + (ok ? '<b>Your progress is saved.</b> The game saves by itself on this device, in this browser, every time something changes. No account is needed. Come back to this same page and it will all be here.' : '<b>This browser is blocking saves</b>, so progress will be lost when you close the page. Private windows often do this. Use the save code below to keep it.') + '</p>' +
      '<dl class="stats">' + cell('Credits', save.credits.toLocaleString('en-US')) + cell('Parts owned', save.owned.length + save.custom.length) + cell('Battles won', R.wins) + cell('Medals', R.medals.length + ' of ' + MEDALS.length) + '</dl>' +
      '<h3>Take your save somewhere else</h3><p>To play on another phone, computer or browser, copy this save code, open the game there, and load it. Keep a copy somewhere safe as a backup too.</p>' +
      '<textarea id="save-code" class="code" readonly rows="3" aria-label="Your save code"></textarea>' +
      '<div class="row"><button type="button" data-act="savecopy">Copy code</button><button type="button" data-act="savefile">Download as a file</button></div>' +
      '<h3>Load a save</h3><p>Paste a save code here, or pick a save file. It replaces the progress on this device.</p>' +
      '<textarea id="load-code" class="code" rows="3" placeholder="Paste a save code" aria-label="Save code to load"></textarea>' +
      '<div class="row"><button type="button" data-act="savepick">Pick a file</button><button type="button" data-act="saveload">Load this save</button></div><input id="load-file" type="file" accept=".txt,text/plain" hidden>' +
      '<div class="row"><button type="button" class="primary" data-act="close">Done</button></div>');
    $('dialog').classList.add('wide'); $('save-code').value = MG.saveCode(save);
    $('load-file').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { $('load-code').value = String(rd.result); }; rd.readAsText(f); });
  }
  function saveAction(a) {
    if (a === 'savecopy') { const t = $('save-code'); t.focus(); t.select(); const done = () => MG.toast('Save code copied.'), manual = () => { let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } MG.toast(ok ? 'Save code copied.' : 'The code is selected. Copy it with Ctrl C or a long press.'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, manual); else manual(); }
    else if (a === 'savefile') { try { const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob([$('save-code').value], { type: 'text/plain' })); el.download = 'mech-mayhem-save.txt'; document.body.appendChild(el); el.click(); el.remove(); MG.toast('Save file downloaded.'); } catch (e) { MG.toast('This page cannot download files. Copy the code instead.'); } }
    else if (a === 'savepick') $('load-file').click();
    else if (a === 'saveload') {
      const s = MG.readCode($('load-code').value); if (!s) { MG.toast('That is not a Mech Mayhem save code.'); return; }
      pendingSave = s; const m = (s.records && s.records.medals || []).length;
      dialog('<h2>Load this save?</h2><p>It has <b>' + s.credits.toLocaleString('en-US') + ' credits</b>, ' + (s.owned.length + (s.custom || []).length) + ' parts and ' + m + ' medals.</p><p>It will replace the progress on this device, which has ' + save.credits.toLocaleString('en-US') + ' credits. This cannot be undone, so copy your current save code first if you want to keep it.</p><div class="row"><button type="button" data-act="savedlg">Go back</button><button type="button" class="primary" data-act="saveyes">Replace my progress</button></div>');
    }
    else if (a === 'savedlg') saveDialog();
    else if (a === 'saveyes' && pendingSave) {
      if (!MG.storeRaw(pendingSave)) { saveDialog('This browser is blocking saves, so the save could not be loaded.'); return; }
      location.reload();
    }
  }
  $('btn-save').addEventListener('click', () => saveDialog());
  if (innerWidth < 520) $('btn-guide').textContent = 'Guide';

  // ---------- arcade: Alien run ----------
  // Pay to play, three stages on three lives, and the prize only for beating the last one.
  function arcadeDialog() {
    if (mode === 'editor') { MG.toast('Save or cancel the part you are building first.'); return; }
    const rk = MG.runKit(save), arms = [rk.L, rk.R].filter(Boolean).length, rich = save.credits >= MG.RUN_COST;
    const guns = [['', 'Empty']].concat(save.owned.map(id => MG.CATALOG[id]).filter(p => p && p.kind === 'weapon').map(p => [p.id, p.name])).concat((save.custom || []).filter(c => c.type === 'weapon').map(c => [c.id, c.name + ' (yours)']));
    const mods = [['', 'Nothing']].concat(MG.RUN_MODS.filter(id => save.owned.includes(id)).map(id => [id, id === 'jumpjets' ? 'Jump jets: double jump' : 'Dash booster: dash']));
    const pick = (label, key, list) => '<label class="field"><span>' + label + '</span><select data-run="' + key + '">' + list.map(o => '<option value="' + o[0] + '"' + ((rk[key] || '') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
    const kit = MG.fightKit(save), arm = [['fist', 'Fist'], ['hammer', 'Hammer'], ['grapple', 'Grapple claw']];
    dialog('<h2>Arcade</h2><p>Three games on the side. Each costs <b>' + MG.RUN_COST + ' credits</b> a go and pays <b>' + MG.RUN_PRIZE.toLocaleString('en-US') + ' credits</b>, but only if you beat the whole game. Lose, and the ' + MG.RUN_COST + ' are gone.</p>' +
      (rich ? '' : '<p class="newmedal">You need ' + MG.RUN_COST + ' credits to play.</p>') +
      '<h3>Alien run</h3><p>Your mech is shrunk down and dropped on an alien world, seen from the side. Run, jump and shoot through three stages, with three fresh lives on each one, and destroy the hive heart at the end of each. Aliens perch on block towers that you can shoot apart, and there is no time limit.</p>' +
      '<p>Pick the two arm guns and the modules for the run from what you own. This does not change your mech in the hangar.</p><div class="runkit">' + pick('Left arm', 'L', guns) + pick('Right arm', 'R', guns) + pick('Module 1', 'm1', mods) + pick('Module 2', 'm2', mods) + '</div>' +
      (mods.length < 2 ? '<p class="diffnote">Jump jets and the dash booster are in the store.</p>' : '') +
      (arms ? '' : '<p class="newmedal">Pick a gun for at least one arm.</p>') +
      '<div class="row"><button type="button" class="primary" data-act="runstart"' + (rich && arms ? '' : ' disabled') + '>Play Alien run for ' + MG.RUN_COST + '</button></div>' +
      '<h3>Mech Fighter</h3><p>One on one in the ring, no guns. Beat five rivals in a row, each one first to two rounds. Pick your melee weapons here. They are free in the ring.</p>' +
      '<p class="diffnote" style="margin-top:0 !important"><b>Left arm</b></p>' + optRow(arm, kit.L, 'fkL') + '<p class="diffnote" style="margin-top:0 !important"><b>Right arm</b></p>' + optRow(arm, kit.R, 'fkR') + '<p class="diffnote" style="margin-top:0 !important"><b>Back</b></p>' + optRow([['on', 'Saw arm'], ['off', 'Nothing']], kit.saw ? 'on' : 'off', 'fkS') +
      '<p>A fist jabs. A hammer smashes and stuns. Nothing is thrown or fired in the ring. The claw drags the rival in and crushes them, even through a block. The saw grinds up close.</p>' +
      '<p>Every mech also has four moves, done with a direction and either arm button: <b>toward the rival</b> is a rush of three punches, <b>up</b> is a jump attack, <b>down</b> is a slam, and <b>away</b> is a block.</p>' +
      '<div class="row"><button type="button" class="primary" data-act="fightstart"' + (rich ? '' : ' disabled') + '>Play Mech Fighter for ' + MG.FIGHT_COST + '</button></div>' +
      '<h3>Armory stack</h3><p>Weapons drop into a crate one at a time, each with its own shape. Slide and turn them so they pack tight. A full row ships out. It is one level: pack 20 rows and you win. It is not easy. The weapons are all different sizes, each one is picked completely at random, and you never see which one is coming next. If the crate fills to the top, it is over.</p>' +
      '<div class="row"><button type="button" data-act="close">Back</button><button type="button" class="primary" data-act="stackstart"' + (rich ? '' : ' disabled') + '>Play Armory stack for ' + MG.STACK_COST + '</button></div>');
    $('dialog').classList.add('wide');
  }
  $('btn-arcade').addEventListener('click', arcadeDialog);
  $('dialog').addEventListener('change', e => { const el = e.target.closest('select[data-run]'); if (!el) return; const top = $('dialog').scrollTop; MG.runKit(save)[el.dataset.run] = el.value || null; MG.persist(save); arcadeDialog(); $('dialog').scrollTop = top; });
  function startRun(stage, lives) {
    if (stage === 0) { if (save.credits < MG.RUN_COST) return; save.credits -= MG.RUN_COST; MG.persist(save); }
    startBattle(false, { mode: 'run', stage, lives });
  }
  function startFight(stage) {
    if (stage === 0) { if (save.credits < MG.FIGHT_COST) return; save.credits -= MG.FIGHT_COST; MG.persist(save); }
    startBattle(false, { mode: 'fight', stage });
  }
  function onFightEnd(r) {
    save.credits += r.credits; const newMedals = recordBattle(r); MG.persist(save);
    const n = MG.FIGHT_RIVALS.length, last = r.stage === n - 1, cell = (k, v) => '<div class="stat"><dt>' + k + '</dt><dd class="num">' + v + '</dd></div>';
    const title = r.forfeit ? 'Walked away' : r.win ? (last ? 'Ring champion' : r.rival + ' is beaten') : 'Knocked out';
    const next = MG.FIGHT_RIVALS[r.stage + 1];
    const note = r.win ? (last ? 'You beat all five rivals. The prize is yours.' : 'Fight ' + (r.stage + 2) + ' of ' + n + ' is next: ' + next.name + '. ' + next.desc) : (r.forfeit ? '' : r.rival + ' won the fight. ') + 'The ' + MG.FIGHT_COST + ' credits you paid are gone.';
    const btns = r.win && !last ? '<button type="button" data-act="hangar">Give up</button><button type="button" class="primary" data-act="fightnext" data-d="' + (r.stage + 1) + '">Next fight</button>'
      : '<button type="button" data-act="hangar"' + (r.win ? ' class="primary"' : '') + '>Back to hangar</button>' + (r.win ? '' : '<button type="button" class="primary" data-act="fightagain"' + (save.credits >= MG.FIGHT_COST ? '' : ' disabled') + '>Play again for ' + MG.FIGHT_COST + '</button>');
    dialog('<h2>' + title + '</h2>' + newMedals.map(m => '<p class="newmedal">New medal: ' + m + '. +' + MEDAL_PAY + ' credits</p>').join('') + '<p>' + note + '</p><dl class="stats">' + cell('Rounds', r.rounds[0] + ' to ' + r.rounds[1]) + cell('Damage dealt', r.dmg.toLocaleString('en-US')) + cell('Rivals beaten', (r.stage + (r.win ? 1 : 0)) + ' of ' + n) + cell('Credits won', '+' + r.credits) + '</dl><div class="row">' + btns + '</div>');
  }
  function startStack() { if (save.credits < MG.STACK_COST) return; save.credits -= MG.STACK_COST; MG.persist(save); startBattle(false, { mode: 'stack' }); }
  function onStackEnd(r) {
    save.credits += r.credits; const newMedals = recordBattle(r); MG.persist(save);
    const cell = (k, v) => '<div class="stat"><dt>' + k + '</dt><dd class="num">' + v + '</dd></div>';
    dialog('<h2>' + (r.forfeit ? 'Walked away' : r.win ? 'Crate packed' : 'The crate is full') + '</h2>' + newMedals.map(m => '<p class="newmedal">New medal: ' + m + '. +' + MEDAL_PAY + ' credits</p>').join('') +
      '<p>' + (r.win ? 'You packed all ' + r.goal + ' rows. The prize is yours.' : 'You packed ' + r.rows + ' of ' + r.goal + ' rows. The ' + MG.STACK_COST + ' credits you paid are gone.') + '</p><dl class="stats">' + cell('Rows packed', r.rows) + cell('Weapons placed', r.placed) + cell('Time', Math.floor(r.time / 60) + ':' + String(r.time % 60).padStart(2, '0')) + cell('Credits won', '+' + r.credits) + '</dl><div class="row">' +
      '<button type="button" data-act="hangar"' + (r.win ? ' class="primary"' : '') + '>Back to hangar</button>' + (r.win ? '' : '<button type="button" class="primary" data-act="stackagain"' + (save.credits >= MG.STACK_COST ? '' : ' disabled') + '>Play again for ' + MG.STACK_COST + '</button>') + '</div>');
  }
  function onRunEnd(r) {
    save.credits += r.credits; const newMedals = recordBattle(r); MG.persist(save);
    const last = r.stage === MG.RUN_STAGES.length - 1, cell = (k, v) => '<div class="stat"><dt>' + k + '</dt><dd class="num">' + v + '</dd></div>';
    const title = r.forfeit ? 'Walked away' : r.win ? (last ? 'Arcade beaten' : 'Stage ' + (r.stage + 1) + ' cleared') : 'Game over';
    const note = r.win ? (last ? 'You destroyed the last hive heart. The prize is yours.' : 'Stage ' + (r.stage + 2) + ' is next: ' + MG.RUN_STAGES[r.stage + 1].name + '. You get all three lives back and your armor is repaired.') : 'The ' + MG.RUN_COST + ' credits you paid are gone.';
    const btns = r.win && !last ? '<button type="button" data-act="hangar">Give up</button><button type="button" class="primary" data-act="runnext" data-d="' + (r.stage + 1) + '" data-l="' + r.lives + '">Next stage</button>'
      : '<button type="button" data-act="hangar"' + (r.win ? ' class="primary"' : '') + '>Back to hangar</button>' + (r.win ? '' : '<button type="button" class="primary" data-act="runagain"' + (save.credits >= MG.RUN_COST ? '' : ' disabled') + '>Play again for ' + MG.RUN_COST + '</button>');
    dialog('<h2>' + title + '</h2>' + newMedals.map(n => '<p class="newmedal">New medal: ' + n + '. +' + MEDAL_PAY + ' credits</p>').join('') + '<p>' + note + '</p><dl class="stats">' + cell('Aliens destroyed', r.aliens) + cell('Lives left', r.lives) + cell('Time', Math.floor(r.time / 60) + ':' + String(r.time % 60).padStart(2, '0')) + cell('Credits won', '+' + r.credits) + '</dl><div class="row">' + btns + '</div>');
  }

  // ---------- game modes ----------
  const MODES = [['free', 'Free battle', 'Team battle. Your squad is blue. Five minutes on the clock, and the team that has destroyed the most mechs when it runs out wins.'],
    ['boss', 'Giant hunt', 'Six pilots. A wheel picks one to become a giant mech with a huge amount of armor and five guns: one on the head, two on the shoulders and two on the hands. The other five team up to bring it down. The giant wins if it is still standing after five minutes.'],
    ['capture', 'Capture', 'Five beacons are spread across the map. Stand in a beacon\'s circle until the ring ticks round to blue and it is yours. The red team is doing the same. Holding three or more scores points, and the first team to 100 wins.'],
    ['campaign', 'Campaign', 'Ten levels that get harder as you go, with a giant boss at level 5 and level 10. Win a level to open the next one.']];
  let campLevel = -1, bossPick = null;
  function optRow(list, cur, act) {
    return '<div class="diff">' + list.map(d => '<button type="button" data-act="' + act + '" data-d="' + d[0] + '"' + (d[0] === cur ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + d[1] + '</button>').join('') + '</div>';
  }
  function deployDialog() {
    const st = MG.computeStats(save.loadout, save), gm = MODES.some(m => m[0] === save.mode) ? save.mode : 'free';
    const done = Math.min(save.campaign || 0, MG.CAMPAIGN.length);
    let body = '<p>' + MODES.find(m => m[0] === gm)[2] + (st.overloaded ? ' Your mech is overloaded and will be slow.' : '') + '</p>', go = 'Start battle';
    if (gm === 'campaign') {
      if (campLevel < 0 || campLevel > done) campLevel = Math.min(done, MG.CAMPAIGN.length - 1);
      const lv = MG.CAMPAIGN[campLevel];
      body += '<div class="levels">' + MG.CAMPAIGN.map((l, n) => '<button type="button" data-act="level" data-d="' + n + '"' + (n > done ? ' disabled' : '') + ' class="' + (n === campLevel ? 'on ' : '') + (l.boss ? 'bosslv ' : '') + (n < done ? 'won' : '') + '" aria-pressed="' + (n === campLevel) + '" aria-label="Level ' + (n + 1) + (n < done ? ', won' : n > done ? ', locked' : '') + '">' + (n + 1) + '</button>').join('') + '</div>' +
        '<p class="diffnote"><b>Level ' + (campLevel + 1) + ': ' + lv.name + '.</b> ' + lv.desc + ' Pays ' + lv.pay + ' credits.' + (recs().stars[campLevel] ? ' Your best: <span class="stars" aria-label="' + recs().stars[campLevel] + ' of 3 stars">' + '\u2605'.repeat(recs().stars[campLevel]) + '\u2606'.repeat(3 - recs().stars[campLevel]) + '</span>.' : '') + (done >= MG.CAMPAIGN.length ? ' You have beaten the campaign. Replay any level you like.' : '') + '</p>';
      go = 'Start level ' + (campLevel + 1);
    } else {
      body += mapRow() + diffRow(); if (gm === 'boss') go = 'Spin the wheel';
    }
    dialog('<h2>Deploy</h2>' + optRow(MODES, gm, 'mode') + body + '<p>Not sure of the buttons? Press Controls in the hangar or on the pause screen.' + (engine.touch ? ' Turning your phone sideways gives you a bigger view.' : '') + '</p><div class="row"><button type="button" data-act="full">Full screen</button><button type="button" data-act="sound">' + (MG.Sfx.on ? 'Sound on' : 'Sound off') + '</button><button type="button" data-act="close">Back</button><button type="button" class="primary" data-act="start">' + go + '</button></div>');
  }
  $('btn-deploy').addEventListener('click', () => {
    if (mode === 'editor') { MG.toast('Save or cancel the part you are building first.'); return; }
    const st = MG.computeStats(save.loadout, save);
    if (!st.weapons.length) { MG.toast('Fit at least one weapon before deploying.'); return; }
    if (bossPick && bossPick.done) pickedDialog(); else deployDialog();
  });
  function startChosen() {
    const gm = save.mode || 'free';
    if (gm === 'boss') wheelDialog();
    else if (gm === 'capture') startBattle(false, { mode: 'capture' });
    else if (gm === 'campaign') startBattle(false, { mode: 'campaign', level: Object.assign({ n: campLevel }, MG.CAMPAIGN[campLevel]) });
    else startBattle();
  }
  // the wheel: six names, one becomes the giant
  let wheelRaf = 0;
  function drawWheel(cv, names, rot) {
    const g = cv.getContext('2d'), R = cv.width / 2, cols = ['#1f6f9c', '#8a3a2c', '#2f7d52', '#7a5a1c', '#5a3f8a', '#3a4654'];
    g.clearRect(0, 0, R * 2, R * 2); g.save(); g.translate(R, R); g.rotate(rot);
    names.forEach((n, i) => {
      const a0 = i * Math.PI / 3, a1 = a0 + Math.PI / 3;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R - 8, a0, a1); g.closePath(); g.fillStyle = cols[i]; g.fill(); g.strokeStyle = '#0b1016'; g.lineWidth = 3; g.stroke();
      g.save(); g.rotate(a0 + Math.PI / 6); g.fillStyle = '#fff'; g.font = '700 ' + Math.round(R * 0.15) + 'px system-ui, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(n, R - 22, 0); g.restore();
    });
    g.restore();
    g.beginPath(); g.arc(R, R, R * 0.13, 0, 7); g.fillStyle = '#0b1016'; g.fill(); g.strokeStyle = '#ffb428'; g.lineWidth = 3; g.stroke();
    // pointer at the top
    g.beginPath(); g.moveTo(R - 13, 0); g.lineTo(R + 13, 0); g.lineTo(R, 26); g.closePath(); g.fillStyle = '#ffb428'; g.fill(); g.strokeStyle = '#0b1016'; g.lineWidth = 2; g.stroke();
  }
  function wheelDialog(force) {
    const pool = MG.CALLSIGNS.slice().sort(() => Math.random() - 0.5).slice(0, 5), names = ['You'].concat(pool).sort(() => Math.random() - 0.5);
    const win = force === undefined ? Math.floor(Math.random() * 6) : names.indexOf(force === true ? 'You' : pool[0]);
    bossPick = { names, win, playerBoss: names[win] === 'You', bossName: names[win], done: false };
    dialog('<h2>Giant hunt</h2><p id="wheel-say" role="status">Spinning. One of these six becomes the giant.</p><canvas id="wheel" width="520" height="520" aria-hidden="true"></canvas><div class="row" id="wheel-row"><button type="button" data-act="skipwheel">Skip</button></div>');
    const cv = $('wheel'), T0 = performance.now(), DUR = 4200;
    // land with the winner's slice under the pointer, after a few full turns
    const end = -Math.PI / 2 - (win + 0.5) * Math.PI / 3 + (Math.random() - 0.5) * 0.6 - Math.PI * 2 * 5;
    let lastTick = 0;
    cancelAnimationFrame(wheelRaf);
    (function spin() {
      if (!bossPick || bossPick.done || !document.body.contains(cv)) return;
      const k = Math.min(1, (performance.now() - T0) / DUR), e = 1 - Math.pow(1 - k, 3), rot = end * e;
      drawWheel(cv, names, rot);
      const tk = Math.floor(-rot / (Math.PI / 3)); if (tk !== lastTick) { lastTick = tk; MG.Sfx.play('tick', 0.5); }
      if (k < 1) wheelRaf = requestAnimationFrame(spin); else { bossPick.rot = rot; setTimeout(() => { if (bossPick && !bossPick.done) pickedDialog(); }, 700); }
    })();
    MG.Sfx.init();
  }
  function giantSlots() {
    const lo = save.loadout, g = save.giant || {}, ok = id => !!MG.weaponDef(save, id) && (MG.CATALOG[id] ? save.owned.includes(id) : true);
    const first = ['armL', 'armR', 'shL', 'shR'].map(k => lo[k]).find(ok) || 'hornet';
    const out = {}; ['head', 'shL', 'shR', 'armL', 'armR'].forEach(k => { out[k] = ok(g[k]) ? g[k] : ok(lo[k]) ? lo[k] : first; }); return out;
  }
  function pickedDialog() {
    const bp = bossPick; bp.done = true; cancelAnimationFrame(wheelRaf);
    let body;
    if (bp.playerBoss) {
      const cur = giantSlots(); save.giant = cur;
      const wl = save.owned.map(id => MG.CATALOG[id]).filter(p => p && p.kind === 'weapon').map(p => [p.id, p.name]).concat((save.custom || []).filter(c => c.type === 'weapon').map(c => [c.id, c.name]));
      const names = { head: 'Head', shL: 'Left shoulder', shR: 'Right shoulder', armL: 'Left hand', armR: 'Right hand' };
      body = '<p><b>The wheel picked you.</b> You grow into a giant with many times your armor. Choose a gun for each of your five places, then face the other five alone. Survive five minutes to win.</p><div class="gslots">' +
        Object.keys(names).map(k => '<label>' + names[k] + '<select data-gslot="' + k + '">' + wl.map(w => '<option value="' + w[0] + '"' + (w[0] === cur[k] ? ' selected' : '') + '>' + w[1].replace(/</g, '&lt;') + '</option>').join('') + '</select></label>').join('') + '</div>';
    } else body = '<p><b>The wheel picked ' + bp.bossName + '.</b> ' + bp.bossName + ' grows into a giant with five guns. You and the other four are on the same team. Bring the giant down before the five minutes run out. Get your mech ready, then head out.</p>';
    dialog('<h2>Giant hunt</h2>' + body + '<div class="row"><button type="button" data-act="unpick">Cancel</button><button type="button" data-act="tune">Change my mech</button><button type="button" class="primary" data-act="gostart">' + (bp.playerBoss ? 'Start as the giant' : 'Start the hunt') + '</button></div>');
  }
  $('overlay').addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.gslot; if (k) { save.giant = Object.assign(giantSlots(), { [k]: e.target.value }); MG.persist(save); } });
  function startBoss() {
    const bp = bossPick; bossPick = null;
    const o = { mode: 'boss', playerBoss: bp.playerBoss, bossName: bp.bossName };
    if (bp.playerBoss) o.giantLoadout = Object.assign({}, save.loadout, giantSlots());
    startBattle(false, o);
  }
  $('overlay').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'close') { closeDialog(); $('btn-arcade').classList.remove('gpulse'); }
    else if (a === 'arcade') { $('btn-arcade').classList.remove('gpulse'); arcadeDialog(); }
    else if (a === 'controls') showControls(true);
    else if (a === 'full') goFull();
    else if (a === 'map') { save.map = b.dataset.d; MG.persist(save); const box = b.parentNode, note = box.nextElementSibling; box.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); note.textContent = MAPS.find(d => d[0] === save.map)[2]; }
    else if (a === 'diff') { save.difficulty = b.dataset.d; MG.persist(save); const box = b.parentNode, note = box.nextElementSibling; box.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); note.textContent = DIFFS.find(d => d[0] === save.difficulty)[2]; }
    else if (a === 'pauseback') pauseDialog();
    else if (a === 'sound') { $('btn-sound').click(); b.textContent = MG.Sfx.on ? 'Sound on' : 'Sound off'; }
    else if (a === 'start') startChosen();
    else if (a === 'mode') { save.mode = b.dataset.d; MG.persist(save); deployDialog(); }
    else if (a === 'level') { campLevel = +b.dataset.d; deployDialog(); }
    else if (a === 'skipwheel') pickedDialog();
    else if (a === 'unpick') { bossPick = null; closeDialog(); }
    else if (a === 'tune') { closeDialog(); MG.toast('Change your mech, then press Deploy to go on.'); }
    else if (a === 'gostart') startBoss();
    else if (a === 'nextlevel') { closeDialog(); endBattle(); campLevel = +b.dataset.d; save.mode = 'campaign'; deployDialog(); }
    else if (a === 'resume') { paused = false; closeDialog(); grab(); }
    else if (a === 'leave') { closeDialog(); battle.forfeit(); }
    else if (a === 'hangar') { closeDialog(); endBattle(); }
    else if (a.startsWith('save')) saveAction(a);
    else if (a === 'runstart') startRun(0, 3);
    else if (a === 'fightstart') startFight(0);
    else if (a === 'stackstart') startStack();
    else if (a === 'stackagain') { closeDialog(); endBattle(); startStack(); }
    else if (a === 'fkL' || a === 'fkR' || a === 'fkS') { const k = MG.fightKit(save), top = $('dialog').scrollTop; if (a === 'fkS') k.saw = b.dataset.d === 'on'; else k[a === 'fkL' ? 'L' : 'R'] = b.dataset.d; MG.persist(save); arcadeDialog(); $('dialog').scrollTop = top; }
    else if (a === 'fightnext') { const st = +b.dataset.d; closeDialog(); endBattle(); startFight(st); }
    else if (a === 'fightagain') { closeDialog(); endBattle(); startFight(0); }
    else if (a === 'runnext') { const st = +b.dataset.d; closeDialog(); endBattle(); startRun(st, 3); }
    else if (a === 'runagain') { closeDialog(); endBattle(); startRun(0, 3); }
  });
  $('btn-sound').addEventListener('click', () => { MG.Sfx.on = !MG.Sfx.on; $('btn-sound').textContent = MG.Sfx.on ? 'Sound on' : 'Sound off'; $('btn-sound').setAttribute('aria-pressed', String(MG.Sfx.on)); });

  function grab() {
    if (engine.touch || !canvas.requestPointerLock) return;
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { /* optional */ }
    canvas.focus();
  }
  function startBattle(withGuide, opts) {
    closeDialog(); MG.Sfx.init(); if (MG.Sfx.ctx && MG.Sfx.ctx.state === 'suspended') MG.Sfx.ctx.resume();
    Object.assign(MG.input, { mx: 0, mz: 0, lookX: 0, lookY: 0, fire1: false, fire2: false, boost: false, jump: false, saw: false, lock: false, super: false, build: false, buildNext: false, attach: false, build: false, buildNext: false, attach: false });
    keys.clear();
    $('hud').classList.remove('runmode', 'fightmode', 'stackmode'); $('btn-fire').textContent = 'FIRE'; $('btn-jump').textContent = 'JUMP';
    battle = opts && opts.mode === 'run' ? MG.Runner(engine, save, onBattleEnd, opts) : opts && opts.mode === 'fight' ? MG.Fighter(engine, save, onBattleEnd, opts) : opts && opts.mode === 'stack' ? MG.Stack(engine, save, onBattleEnd, opts) : MG.Battle(engine, save, onBattleEnd, opts);
    mode = 'battle'; paused = false; $('menu').hidden = true; $('hud').hidden = false; setOffsets(); grab();
    MG.Sfx.startMusic(!/carrier|ship/.test((opts && opts.level && opts.level.map) || save.map));
    practice = false;
    if (withGuide === true || (!save.guided && !opts)) { startGuide(); practice = true; $('score-goal').textContent = 'Practice round: nothing is won or lost'; } else stopGuide(false);
  }

  // ---------- battle guide ----------
  // Walks a new pilot through a practice round one step at a time and points at the part of the screen it is talking about.
  // It runs by itself on the first deploy, and again whenever Refresher is pressed. A practice round is not a real match:
  // nothing is won, lost or recorded, and when the guide ends the pilot is sent back to the hangar with a tip about the Arcade.
  let guide = null, practice = false;
  function practiceEnd() {
    if (!practice) return; practice = false;
    setTimeout(() => {
      stopGuide(true); MG.Sfx.stopMusic(); if (document.pointerLockElement) document.exitPointerLock();
      if (mode === 'battle') { closeDialog(); endBattle(); }
      $('btn-arcade').classList.add('gpulse');
      dialog('<h2>Practice over</h2><p>That was a practice round, so nothing was won or lost. You are back in the hangar. Press <b>Deploy</b> when you want a real battle.</p>' +
        '<h3>Need more credits?</h3><p>Try the <b>Arcade</b> button on the right. It has three mini games. Each one costs <b>' + MG.RUN_COST + ' credits</b> to play, and if you beat it you win <b>' + MG.RUN_PRIZE.toLocaleString('en-US') + ' credits</b>.</p>' +
        '<div class="row"><button type="button" data-act="arcade">Open the Arcade</button><button type="button" class="primary" data-act="close">Got it</button></div>');
    }, 0);
  }
  function startGuide() {
    const p = battle.player, shoulders = p.mech.weapons.some(w => w.group === 1);
    const S = [];   // each step: [title, {k: keyboard, p: controller, t: touch} or one text for all, ids to point at, seconds at most, done test]
    S.push(['Walk', { k: 'Use W A S D to walk.', p: 'Push the left stick to walk.', t: 'Drag your left thumb on the left side of the screen to walk.' }, [], 20, g => g.moved > 12]);
    S.push(['Look and aim', { k: 'Move the mouse to look around and aim.', p: 'Use the right stick to look around and aim.', t: 'Drag your right thumb anywhere else to look around and aim.' }, ['crosshair'], 20, g => g.looked > 1.2]);
    S.push(['Fire', { k: 'Hold the left mouse button to fire your arm weapons.', p: 'Hold RT to fire your arm weapons.', t: 'Hold FIRE to shoot your arm weapons. Keep dragging on it to aim.' }, ['btn-fire', 'weapons'], 20, g => g.did.fire1]);
    if (shoulders) S.push(['Shoulder weapons', { k: 'Right click or F fires your shoulder weapons.', p: 'Hold LT to fire your shoulder weapons.', t: 'Hold ALT to fire your shoulder weapons.' }, ['btn-alt', 'weapons'], 16, g => g.did.fire2]);
    S.push(['The scope', 'The ring is your scope. On an enemy it turns green when far, yellow when closer and red up close. The closer you are, the harder you hit.', ['crosshair'], 9]);
    S.push(['Radar', 'Red dots are enemies and blue dots are your squad. Up on the radar is the way you are looking.', ['radar'], 8]);
    S.push(['Armor', 'This is your armor. At zero your mech is destroyed and you are sent back in after five seconds.', ['vitals'], 8]);
    S.push(['How to win', 'Blue score on the left, red on the right. The team with the most kills when the clock runs out wins.', ['scorebar'], 8]);
    if (p.hasBoost) S.push(['Dash', { k: 'Press Shift for a quick dash.', p: 'Press B or a bumper for a quick dash.', t: 'Tap DASH for a quick dash.' }, ['btn-boost', 'boost-row'], 12, g => g.did.boost]);
    if (p.hasJump) S.push(['Jump jets', { k: 'Hold Space to fly up with your jump jets. They can lift you onto rooftops.', p: 'Hold A to fly up with your jump jets. They can lift you onto rooftops.', t: 'Hold JUMP to fly up with your jump jets. They can lift you onto rooftops.' }, ['btn-jump', 'fuel-row'], 12, g => g.did.jump]);
    if (p.hasSaw) S.push(['Saw arm', { k: 'Hold E to swing the saw. It cuts buildings down fast.', p: 'Hold X to swing the saw. It cuts buildings down fast.', t: 'Hold SAW to swing the saw. It cuts buildings down fast.' }, ['btn-saw'], 12, g => g.did.saw]);
    if (p.hasLock) S.push(['Lock-on', { k: 'Your targeter locks on by itself when an enemy is near the scope. Press Q to let go.', p: 'Your targeter locks on by itself when an enemy is near the scope. Press Y to let go.', t: 'Your targeter locks on by itself when an enemy is near the scope. Tap LOCK to let go.' }, ['crosshair'], 9]);
    S.push(['Super attack', { k: 'Press R for your super attack. You carry two, and three kills in a row earns another.', p: 'Press D-pad up for your super attack. You carry two, and three kills in a row earns another.', t: 'Tap SUPER for your super attack. You carry two, and three kills in a row earns another.' }, ['super-row', 'btn-super'], 14, g => g.did.super]);
    S.push(['Bricks', 'Shoot a building enough and it falls over. Walk over the rubble to pick up bricks.', ['build-row'], 10]);
    S.push(['Building', { k: 'With enough bricks, press B to build. Once you own more builds from the store, hold B and point at the one you want.', p: 'With enough bricks, press D-pad down to build. Once you own more builds, hold it and point the right stick at the one you want.', t: 'With enough bricks, a BUILD button appears. Tap it, then tap the picture of what you want.' }, ['build-row', 'trow-build'], 12, g => g.did.build]);
    S.push(['Guns through a wall', { k: 'Stand at any wall and press G to put your guns through it. You can shoot out while the wall takes the hits.', p: 'Stand at any wall and press D-pad left to put your guns through it.', t: 'Stand at any wall and tap GUNS to put your guns through it.' }, ['btn-attach'], 10, g => g.did.attach]);
    S.push(['Practice over', 'That is everything. The Controls button in the hangar lists every button again. Heading back to the hangar now.', [], 6]);
    guide = { S, i: -1, t: 0, moved: 0, looked: 0, did: {}, last: p.pos.clone(), dev: '' };
    $('guide').hidden = false; guideNext();
  }
  function guideDev() { return engine.touch ? 't' : pad.used ? 'p' : 'k'; }
  function guideShow() {
    const st = guide.S[guide.i], dev = guideDev(); guide.dev = dev;
    $('guide-step').textContent = 'Guide ' + (guide.i + 1) + ' of ' + guide.S.length + ' · ' + st[0];
    $('guide-text').textContent = typeof st[1] === 'string' ? st[1] : st[1][dev];
    $('guide-skip').textContent = dev === 'k' ? 'Skip guide (Enter)' : dev === 'p' ? 'Skip guide (Back)' : 'Skip guide';
  }
  function guideNext() {
    document.querySelectorAll('.gpulse').forEach(e => e.classList.remove('gpulse'));
    guide.i++; guide.t = 0; guide.moved = 0; guide.looked = 0; guide.did = {};
    if (guide.i >= guide.S.length) { if (practice) { guide.i = guide.S.length - 1; practiceEnd(); } else stopGuide(true); return; }
    guide.S[guide.i][2].forEach(id => { const e = $(id) || document.querySelector('.' + id); if (e) e.classList.add('gpulse'); });
    guideShow();
  }
  function stopGuide(done) {
    document.querySelectorAll('.gpulse').forEach(e => e.classList.remove('gpulse'));
    $('guide').hidden = true; if (guide || done) { save.guided = true; MG.persist(save); } guide = null;
  }
  function updateGuide(dt) {
    const g = guide, st = g.S[g.i], p = battle.player, i = MG.input;
    g.t += dt; g.moved += Math.min(5, p.pos.distanceTo(g.last)); g.last.copy(p.pos); g.looked += Math.abs(i.lookX) + Math.abs(i.lookY);
    ['fire1', 'fire2', 'boost', 'jump', 'saw', 'super', 'build', 'attach'].forEach(k => { if (i[k]) g.did[k] = true; });
    if (guideDev() !== g.dev) guideShow();
    // a step ends a moment after you do the thing, or by itself after a while so nobody gets stuck
    if (st[4] && st[4](g) && !g.doneT) g.doneT = g.t + 1.2;
    if ((g.doneT && g.t >= g.doneT) || g.t >= st[3]) { g.doneT = 0; guideNext(); }
  }
  $('guide-skip').addEventListener('click', () => { if (practice) practiceEnd(); else stopGuide(true); });
  $('btn-guide').addEventListener('click', () => {
    if (mode === 'editor') { MG.toast('Save or cancel the part you are building first.'); return; }
    if (!MG.computeStats(save.loadout, save).weapons.length) { MG.toast('Fit at least one weapon first.'); return; }
    startBattle(true);
  });
  // full screen, and sideways on phones that allow it
  function goFull() {
    const d = document, el = d.documentElement, on = d.fullscreenElement || d.webkitFullscreenElement;
    try {
      if (on) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
      const req = el.requestFullscreen || el.webkitRequestFullscreen; if (!req) throw new Error('none');
      const r = req.call(el); const turn = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (e) { /* not on this device */ } };
      if (r && r.then) r.then(turn).catch(() => MG.toast('Full screen is not allowed here. Turn your device sideways for a bigger view.')); else turn();
    } catch (e) { MG.toast('Full screen is not available here. Turn your device sideways for a bigger view.'); }
  }
  function pause() {
    if (mode !== 'battle' || paused || !$('overlay').hidden) return;
    paused = true; if (document.pointerLockElement) document.exitPointerLock();
    pauseDialog();
  }
  $('btn-leave').addEventListener('click', pause);
  function onBattleEnd(r) {
    if (practice) { practiceEnd(); return; }
    if (guide) stopGuide(false); MG.Sfx.stopMusic();
    if (document.pointerLockElement) document.exitPointerLock();
    if (r.mode === 'run') { onRunEnd(r); return; }
    if (r.mode === 'fight') { onFightEnd(r); return; }
    if (r.mode === 'stack') { onStackEnd(r); return; }
    save.credits += r.credits; save.battles++; if (r.win && r.mode !== 'campaign') save.wins++;
    const L = r.level, last = L && L.n === MG.CAMPAIGN.length - 1, firstClear = L && r.win && (save.campaign || 0) <= L.n;
    if (firstClear) save.campaign = L.n + 1;
    const newMedals = recordBattle(r);
    MG.persist(save);
    let title = r.forfeit ? 'Withdrawn' : r.win ? 'Victory' : r.draw ? 'Draw' : 'Defeat', note = '', extra = '';
    if (r.mode === 'boss' && !r.forfeit) note = r.bossTeam === 0 ? (r.win ? 'You were still standing when the clock ran out. The giant wins.' : 'The five of them brought you down.') : (r.win ? 'Your team brought the giant down.' : 'The giant was still standing when the clock ran out.');
    if (L && !r.forfeit) {
      title = r.win ? (last ? 'Campaign complete' : 'Level ' + (L.n + 1) + ' cleared') : 'Level ' + (L.n + 1) + ' failed';
      note = r.win ? (last ? 'You beat the Colossus and finished the campaign. Every level is open to replay.' : firstClear ? 'Level ' + (L.n + 2) + ' is now open.' : '') : (L.boss ? 'The boss was still standing when the clock ran out.' : 'You need more kills than the red team to clear the level.');
      if (r.win && !last) extra = '<button type="button" class="primary" data-act="nextlevel" data-d="' + (L.n + 1) + '">Next level</button>';
      else if (!r.win) extra = '<button type="button" class="primary" data-act="nextlevel" data-d="' + L.n + '">Try again</button>';
    }
    const cell = (k, v) => '<div class="stat"><dt>' + k + '</dt><dd class="num">' + v + '</dd></div>';
    if (r.stars) note += (note ? ' ' : '') + 'Stars: <span class="stars" aria-label="' + r.stars + ' of 3 stars">' + '\u2605'.repeat(r.stars) + '\u2606'.repeat(3 - r.stars) + '</span>.';
    const medalHtml = newMedals.map(n => '<p class="newmedal">New medal: ' + n + '. +' + MEDAL_PAY + ' credits</p>').join('');
    dialog('<h2>' + title + '</h2>' + medalHtml + '<p>' + (note ? note + ' ' : '') + 'Final score ' + r.score[0] + ' to ' + r.score[1] + '.</p><dl class="stats">' + cell('Mechs destroyed', r.kills) + cell('Times destroyed', r.deaths) + cell('Damage dealt', r.dmg.toLocaleString('en-US')) + cell('Credits earned', '+' + r.credits) + '</dl><div class="row"><button type="button"' + (extra ? '' : ' class="primary"') + ' data-act="hangar">Back to hangar</button>' + extra + '</div>');
  }
  function endBattle() {
    if (battle) battle.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); } });
    battle = null; mode = 'hangar'; $('hud').hidden = true; $('menu').hidden = false; setOffsets(); rebuildHangarMech(); render();
  }

  // ---------- controls ----------
  const keys = new Set();
  function readKeys() {
    const i = MG.input;
    i.mz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    i.mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    i.boost = keys.has('ShiftLeft') || keys.has('ShiftRight'); i.jump = keys.has('Space'); i.fire2 = keys.has('KeyF') || mouse2;
    i.saw = keys.has('KeyE'); i.lock = keys.has('KeyQ'); i.super = keys.has('KeyR'); i.build = keys.has('KeyB'); i.buildNext = keys.has('KeyV'); i.attach = keys.has('KeyG');
    if (keys.has('ArrowLeft')) i.lookX -= 0.03; if (keys.has('ArrowRight')) i.lookX += 0.03;
  }
  let mouse2 = false;
  window.addEventListener('keydown', e => {
    if (mode !== 'battle') return;
    if (e.code === 'Escape' || e.code === 'KeyP') { pause(); return; }
    if (e.code === 'Enter' && guide) { if (practice) practiceEnd(); else stopGuide(true); return; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); MG.input.fire1 = false; mouse2 = false; });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas; lockAt = performance.now();
    if (!locked && mode === 'battle' && !paused && $('overlay').hidden && wasLocked) pause();
    wasLocked = locked;
  });
  let wasLocked = false, lockAt = 0;
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // one pointer handler for the 3D view: orbit in the hangar, aim in battle
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    if (mode === 'battle') {
      if (engine.touch || e.pointerType === 'touch') return;
      if (!locked) grab();
      if (e.button === 0) MG.input.fire1 = true; else if (e.button === 2) mouse2 = true;
      return;
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0 };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    hOrbit.spin = false;
  });
  canvas.addEventListener('pointermove', e => {
    if (mode === 'battle') {
      if (e.pointerType === 'touch') return;
      // browsers can report one huge jump right as the pointer locks, so drop outliers
      const mx = e.movementX || 0, my = e.movementY || 0;
      if (performance.now() - lockAt < 200 || Math.abs(mx) > 250 || Math.abs(my) > 250) return;
      MG.input.lookX += mx * 0.0023; MG.input.lookY += my * 0.0019; return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'editor') editor.drag(dx, dy);
    else { hOrbit.yaw -= dx * 0.008; hOrbit.pitch = Math.max(-0.1, Math.min(0.9, hOrbit.pitch + dy * 0.005)); }
  });
  function endDrag(e) {
    if (mode === 'battle') { if (e.button === 0) MG.input.fire1 = false; else if (e.button === 2) mouse2 = false; return; }
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.moved < 8 && mode === 'editor') { const r = canvas.getBoundingClientRect(); editor.tap(e.clientX - r.left, e.clientY - r.top); }
    drag = null;
  }
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', e => {
    if (mode === 'editor') editor.zoom(e.deltaY); else if (mode === 'hangar') hOrbit.dist = Math.max(16, Math.min(40, hOrbit.dist * (e.deltaY > 0 ? 1.08 : 0.92)));
    e.preventDefault();
  }, { passive: false });

  // touch battle controls: left side is a floating stick, anything else is look
  (function () {
    const layer = $('touch'), stick = $('stick'), knob = stick.firstElementChild;
    let sp = null; const looks = new Map();
    const btn = { 'btn-fire': 'fire1', 'btn-alt': 'fire2', 'btn-jump': 'jump', 'btn-boost': 'boost', 'btn-saw': 'saw', 'btn-lock': 'lock', 'btn-super': 'super', 'btn-build': 'build', 'btn-next': 'buildNext', 'btn-attach': 'attach' };
    layer.style.pointerEvents = 'auto';
    layer.addEventListener('pointerdown', e => {
      if (mode !== 'battle') return; e.preventDefault();
      try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
      const b = e.target.closest('.tbtn');
      if (b) { MG.input[btn[b.id]] = true; b.classList.add('on'); looks.set(e.pointerId, { x: e.clientX, y: e.clientY, key: btn[b.id], el: b }); return; }
      if (!sp && e.clientX < window.innerWidth * 0.45) {
        sp = { id: e.pointerId, x: e.clientX, y: e.clientY }; stick.hidden = false; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; knob.style.transform = '';
      } else looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    layer.addEventListener('pointermove', e => {
      if (sp && sp.id === e.pointerId) {
        let dx = e.clientX - sp.x, dy = e.clientY - sp.y; const l = Math.hypot(dx, dy), max = 50; if (l > max) { dx *= max / l; dy *= max / l; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; MG.input.mx = dx / max; MG.input.mz = -dy / max; return;
      }
      const lk = looks.get(e.pointerId); if (!lk) return;
      MG.input.lookX += (e.clientX - lk.x) * 0.0055; MG.input.lookY += (e.clientY - lk.y) * 0.004; lk.x = e.clientX; lk.y = e.clientY;
    });
    function up(e) {
      if (sp && sp.id === e.pointerId) { sp = null; stick.hidden = true; MG.input.mx = 0; MG.input.mz = 0; return; }
      const lk = looks.get(e.pointerId); if (lk && lk.key) { MG.input[lk.key] = false; lk.el.classList.remove('on'); }
      looks.delete(e.pointerId);
    }
    layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', up);
  })();


  // ---------- controller ----------
  // Standard layout: left stick walks, right stick aims, RT arms, LT shoulders, A jump, B or bumpers dash, Start pause.
  const pad = { fire1: false, fire2: false, jump: false, boost: false, saw: false, lock: false, super: false, moving: false, start: false, a: false, seen: false };
  function readPad(dt) {
    let gp = null;
    try { const list = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of list) if (g && g.connected && g.axes.length >= 2) { gp = g; break; } } catch (e) { gp = null; }
    if (!gp) return;
    if (gp.buttons.some(b => b && b.pressed) || Math.abs(gp.axes[0]) > 0.5 || Math.abs(gp.axes[2] || 0) > 0.5) pad.used = true;
    if (!pad.seen) { pad.seen = true; MG.toast('Controller connected. Press Start to deploy.'); }
    const ax = n => { const v = gp.axes[n] || 0, a = Math.abs(v); return a < 0.16 ? 0 : Math.sign(v) * (a - 0.16) / 0.84; };
    const bt = n => !!(gp.buttons[n] && (gp.buttons[n].pressed || gp.buttons[n].value > 0.35));
    const start = bt(9), a = bt(0), startHit = start && !pad.start, aHit = a && !pad.a; pad.start = start; pad.a = a;
    if (!$('overlay').hidden) {
      // A confirms the highlighted choice, Start does the same so pause and resume share a button
      if (aHit || startHit) { const b = document.querySelector('#dialog .primary'); if (b) b.click(); }
      return;
    }
    if (mode !== 'battle') { if (startHit && mode === 'hangar') $('btn-deploy').click(); return; }
    if (startHit) { pause(); return; }
    if (bt(8) && guide) { if (practice) practiceEnd(); else stopGuide(true); }
    const i = MG.input, lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
    if (lx || ly) { i.mx = lx; i.mz = -ly; pad.moving = true; } else if (pad.moving) { pad.moving = false; i.mx = 0; i.mz = 0; }
    // a little curve on the aim stick: fine control near the centre, fast turns at the edge
    i.lookX += rx * Math.abs(rx) * 2.9 * dt + rx * 0.5 * dt; i.lookY += ry * Math.abs(ry) * 1.7 * dt + ry * 0.3 * dt;
    const now = { fire1: bt(7), fire2: bt(6), jump: a, boost: bt(1) || bt(4) || bt(5), saw: bt(2), lock: bt(3) || bt(11), super: bt(12) || bt(10), build: bt(13), buildNext: bt(15), attach: bt(14) };
    for (const k in now) {
      if (now[k]) i[k] = true; else if (pad[k]) i[k] = false;
      pad[k] = now[k];
    }
  }

  // ---------- main loop ----------
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    MG.Sfx.tick(mode === 'battle' && !paused && $('overlay').hidden);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'battle' && battle && !engine.touch) readKeys();
    readPad(dt);
    if (mode === 'battle' && battle) {
      if (!paused) { if (guide) updateGuide(dt); battle.update(dt); }
      engine.renderer.render(battle.scene, battle.camera);
    } else if (mode === 'editor' && editor) {
      editor.update(dt); engine.renderer.render(editor.scene, editor.camera);
    } else {
      if (hOrbit.spin) hOrbit.yaw += dt * 0.25;
      const cy = Math.cos(hOrbit.pitch), ty = 5.2;
      hCam.position.set(Math.sin(hOrbit.yaw) * cy * hOrbit.dist, ty + Math.sin(hOrbit.pitch) * hOrbit.dist, Math.cos(hOrbit.yaw) * cy * hOrbit.dist);
      hCam.lookAt(0, ty, 0);
      if (hangarMech) hangarMech.animate(dt, 0, 0, 0);
      engine.renderer.render(hangar, hCam);
    }
  }
  window.addEventListener('resize', setOffsets);
  rebuildHangarMech(); setOffsets(); render(); requestAnimationFrame(frame);
  MG.app = { save, saveDialog, wheelDialog, startRun, startFight, startStack, arcadeDialog, get bossPick() { return bossPick; }, get battle() { return battle; }, get mode() { return mode; }, startBattle, render, commit };
})(window.MG);
