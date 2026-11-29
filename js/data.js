// Mech Mayhem: catalog, save data and stat rules
window.MG = window.MG || {};
(function (MG) {
  'use strict';

  // ---------- catalog ----------
  const C = {};
  function add(kind, id, o) { o.id = id; o.kind = kind; o.price = o.price || 0; C[id] = o; }

  // legs: load = how much they carry comfortably, speed in m/s, turn in rad/s
  add('legs', 'strider', { name: 'Strider', desc: 'Light two-legged frame. Quick, modest carrying power.', weight: 9, hp: 350, load: 46, speed: 17, turn: 2.6, rig: 'biped' });
  add('legs', 'bulwark', { name: 'Bulwark', desc: 'Thick two-legged frame built to carry real armor.', weight: 18, hp: 750, load: 85, speed: 11.5, turn: 1.9, rig: 'heavy' });
  add('legs', 'raptor', { name: 'Raptor', desc: 'Reverse-joint sprinter. Fastest legs, weakest back.', weight: 7, hp: 260, load: 34, speed: 22, turn: 3.2, rig: 'reverse', price: 900 });
  add('legs', 'arachnid', { name: 'Arachnid', desc: 'Four legs spread the load and spin on the spot. It always turns fast, however much you bolt on.', weight: 22, hp: 900, load: 112, speed: 10, turn: 3.6, fixedTurn: 3.6, rig: 'quad', price: 1500 });
  add('legs', 'crawler', { name: 'Crawler', desc: 'Twin tracks. Slow, but carries almost anything.', weight: 30, hp: 1300, load: 155, speed: 8, turn: 1.5, rig: 'treads', price: 1800 });

  add('torso', 'scout', { name: 'Scout core', desc: 'Small angular cockpit. Light and thinly armored. Super attack: Mega laser, a giant beam fired out of the cockpit window that burns everything in its path.', weight: 7, hp: 450, rig: 'scout' });
  add('torso', 'vanguard', { name: 'Vanguard core', desc: 'Balanced main body with solid chest plating. Super attack: Missile storm, the chest plates swing open and 24 seeking missiles fly out.', weight: 14, hp: 850, rig: 'vanguard' });
  add('torso', 'citadel', { name: 'Citadel core', desc: 'Massive reactor block. Enormous armor, enormous weight. Super attack: Warhead, one huge missile with a blast that flattens a whole street.', weight: 26, hp: 1500, rig: 'citadel', price: 1400 });

  // weapons. fire: bullet | shell | beam | rocket | rail | plasma | scatter
  add('weapon', 'hornet', { name: 'Hornet autocannon', desc: 'Twin rapid-fire barrels. Reliable at any range.', weight: 4, fire: 'bullet', dmg: 14, interval: 0.09, speed: 280, spread: 0.012, range: 340 });
  add('weapon', 'vulcan', { name: 'Vulcan machine gun', desc: 'Spinning barrels that spit a storm of small bullets. Weak hits, medium range, insane fire rate.', weight: 5, fire: 'bullet', gatling: true, dmg: 5, interval: 0.028, speed: 300, spread: 0.017, range: 170, price: 650 });
  add('weapon', 'lance', { name: 'Lance pulse laser', desc: 'Instant-hit beam. Light, accurate, short reach.', weight: 3.5, fire: 'beam', dmg: 10, interval: 0.07, range: 260 });
  add('weapon', 'swarm', { name: 'Swarm rocket pod', desc: 'Six seeking rockets that chase the enemy you aim near.', weight: 6, fire: 'rocket', dmg: 48, splash: 6, interval: 3.2, salvo: 6, salvoGap: 0.11, speed: 85, spread: 0.03, range: 380 });
  add('weapon', 'scatter', { name: 'Scatter flak gun', desc: 'Eight pellets a shot. Brutal up close.', weight: 5, fire: 'scatter', dmg: 15, pellets: 8, interval: 0.85, speed: 240, spread: 0.055, range: 150, price: 600 });
  add('weapon', 'inferno', { name: 'Inferno flamethrower', desc: 'Short-range stream of fire. Heats the target until its armor melts away smoothly.', weight: 5, fire: 'flame', dmg: 240, interval: 0.05, range: 75, price: 900 });
  add('weapon', 'maul', { name: 'Maul 120 cannon', desc: 'Slow heavy shell that explodes on impact.', weight: 9, fire: 'shell', dmg: 165, splash: 7.5, interval: 1.6, speed: 170, spread: 0.004, range: 460, price: 700 });
  add('weapon', 'nova', { name: 'Nova plasma thrower', desc: 'Slow glowing orbs that hit very hard.', weight: 8, fire: 'plasma', dmg: 200, splash: 5, interval: 1.25, speed: 80, spread: 0.006, range: 300, price: 1300 });
  add('weapon', 'grapple', { name: 'Grapple claw', desc: 'Fires a claw on a cable. Grab an enemy up to 110 m away, drag it right up to you and crush it for as long as the claw holds on.', weight: 6, fire: 'grapple', dmg: 110, interval: 5, hold: 3.5, pull: 38, range: 110, price: 1100 });
  add('fist', 'fist', { name: 'Fist', desc: 'A plain metal fist for the Mech Fighter ring.', weight: 0, fire: 'fist', dmg: 0, interval: 1, range: 0, spread: 0 });
  add('weapon', 'hammer', { name: 'Hammer arm', desc: 'Up close it smashes, and it knocks buildings down far faster than guns do. At range it is thrown in a high arc, and a hit stuns the enemy so it cannot fire for three seconds.', weight: 8, fire: 'hammer', dmg: 200, bld: 6, stun: 3, interval: 2.2, speed: 75, g: 40, range: 130, price: 1200 });
  add('weapon', 'javelin', { name: 'Javelin railgun', desc: 'One instant shot across the whole arena. Long recharge.', weight: 11, fire: 'rail', dmg: 400, interval: 3.4, range: 650, price: 1600 });

  add('module', 'booster', { name: 'Dash booster', desc: 'Short burst of speed to dodge or close in. Fit two for double the burst.', weight: 3, price: 500 });
  add('module', 'jumpjets', { name: 'Jump jets', desc: 'Hold to lift off. Land on rooftops. Fit two for double the lift.', weight: 4, price: 800 });
  add('module', 'repair', { name: 'Field repair unit', desc: 'Slowly restores armor when you avoid damage. Fit two to repair twice as fast.', weight: 5, price: 900 });
  add('module', 'shieldgen', { name: 'Energy shield', desc: 'Recharging shield that absorbs hits first. Fit two for double the shield.', weight: 6, shield: 500, price: 1100 });

  add('module', 'sawarm', { name: 'Saw arm', desc: 'A jointed arm on your back with a spinning saw. Hold it down to swing over your head, carve up mechs at arm\'s length and cut buildings down fast. Fit two for double the cutting.', weight: 6, price: 1200 });
  add('module', 'targeter', { name: 'Lock-on targeter', desc: 'Locks on by itself when an enemy comes near your scope. Your view, body and guns follow the target and aim ahead of it, so you only have to fire. One gives a loose lock that misses now and then. Fit two for a tight lock and double the lock range.', weight: 2, price: 2000 });

  // things you can put up in a battle with bricks collected from fallen buildings
  add('build', 'b_wall', { name: 'Defensive wall', desc: 'A thick brick wall. Walk up to any wall and put your guns through it to shoot from behind cover. It stops shots until it is knocked down.', bricks: 30 });
  add('build', 'b_turret', { name: 'Gun turret', desc: 'A sentry gun that shoots any enemy it can see. It stands until the other team shoots it down.', bricks: 60, price: 900 });
  add('build', 'b_drone', { name: 'Escort drone', desc: 'A small armed drone that flies with you by itself and shoots at nearby enemies until it is shot down.', bricks: 50, price: 1200 });

  add('build', 'b_repair', { name: 'Repair post', desc: 'Mends you and any teammate standing near it until the other team destroys it.', bricks: 40, price: 700 });
  add('build', 'b_mines', { name: 'Mine field', desc: 'Lays five mines across the street. They stay all battle. The dot shows the team: your own team can walk over them, an enemy sets one off, and shooting one makes it blow up and set off the mines beside it.', bricks: 35, price: 800 });
  add('build', 'b_buggy', { name: 'Gun buggy', desc: 'A fast little car with a machine gun. It drives the streets by itself hunting enemy mechs until it is destroyed.', bricks: 45, price: 1000 });
  add('build', 'b_tank', { name: 'Battle tank', desc: 'A slow, tough tank with a cannon that fires explosive shells. It hunts enemy mechs by itself until it is destroyed.', bricks: 90, price: 1800 });

  // cores power weapons you build yourself in the workshop
  add('core', 'core_ballistic', { name: 'Ballistic core', desc: 'Powers a custom rapid-fire gun.', weight: 2.5, fire: 'bullet', dmg: 16, interval: 0.1, speed: 280, spread: 0.014, range: 340 });
  add('core', 'core_rotary', { name: 'Rotary core', desc: 'Powers a custom machine gun.', weight: 3, fire: 'bullet', gatling: true, dmg: 5.5, interval: 0.03, speed: 300, spread: 0.018, range: 170, price: 550 });
  add('core', 'core_beam', { name: 'Beam core', desc: 'Powers a custom laser.', weight: 2.5, fire: 'beam', dmg: 11, interval: 0.07, range: 270, price: 500 });
  add('core', 'core_launcher', { name: 'Launcher core', desc: 'Powers a custom launcher firing four seeking rockets.', weight: 4, fire: 'rocket', dmg: 50, splash: 6, interval: 2.6, salvo: 4, salvoGap: 0.12, speed: 85, spread: 0.03, range: 380, price: 600 });
  add('core', 'core_flame', { name: 'Flame core', desc: 'Powers a custom flamethrower.', weight: 3.5, fire: 'flame', dmg: 250, interval: 0.05, range: 75, price: 800 });
  add('core', 'core_heavy', { name: 'Heavy core', desc: 'Powers a custom explosive cannon.', weight: 6, fire: 'shell', dmg: 175, splash: 7.5, interval: 1.6, speed: 170, spread: 0.004, range: 460, price: 1200 });

  // workshop metals: density in tonnes per cubic metre, armor per cubic metre
  // Workshop metals. density is weight against steel, armor is protection per cubic metre. A metal can also have a trait:
  // beam, fire or blast is the share of that kind of damage one armor plate of it takes off (two plates double it, up to 60%).
  add('material', 'steel', { name: 'Steel', desc: 'The plain one. No strengths, no weaknesses.', density: 1.0, armor: 85 });
  add('material', 'iron', { name: 'Cast iron', desc: 'Cheap and thick. More protection than steel, but a lot heavier.', density: 1.3, armor: 105, price: 300, look: [0x3a3d42, 0.55, 0.75] });
  add('material', 'aluminium', { name: 'Aluminium', desc: 'Feather light, so you stay fast. It only stops about half of what steel does.', density: 0.4, armor: 45, price: 500, look: [0xd5dbe0, 0.55, 0.35] });
  add('material', 'composite', { name: 'Composite alloy', desc: 'Nearly the same protection as steel at 60% of the weight.', density: 0.6, armor: 78, price: 1000, look: [0x55606b, 0.35, 0.6] });
  add('material', 'chrome', { name: 'Mirror chrome', desc: 'Polished so lasers and railguns bounce off: each armor plate takes 25% off beam damage. A little weaker than steel against everything else.', density: 0.95, armor: 70, beam: 0.25, price: 1400, look: [0xf2f6fa, 0.65, 0.12] });
  add('material', 'ceramic', { name: 'Blast ceramic', desc: 'Tiles that soak up explosions: each armor plate takes 20% off rocket, shell and plasma blasts. Brittle against bullets, so less armor overall.', density: 0.85, armor: 62, blast: 0.2, price: 1400, look: [0xe6dcc8, 0.05, 0.85] });
  add('material', 'tungsten', { name: 'Tungsten', desc: 'The toughest metal there is, and it shrugs off heat: each armor plate takes 30% off flamethrower damage. Extremely heavy.', density: 1.7, armor: 150, fire: 0.3, price: 1600, look: [0x6d6a66, 0.6, 0.4] });
  add('material', 'titanium', { name: 'Titanium', desc: 'Stronger than steel and a quarter lighter. The only catch is the price.', density: 0.75, armor: 105, price: 2400, look: [0x9fb0c4, 0.6, 0.28] });

  // ready-made armor: the same shape recipes the workshop uses, sold finished
  const sh = (s, p, sc, c, r) => ({ s, p, r: r || [0, 0, 0], sc, c: c || 0 });
  const armor = (id, name, desc, price, shapes) => add('armor', id, { name, desc, price, type: 'armor', material: 'steel', shapes });
  armor('ar_guard', 'Guard plate', 'Light all-round plate. A cheap first layer.', 200, [
    sh('plate', [0, 0, 0.18], [2.6, 2.0, 1.6]), sh('wedge', [0, 1.2, 0.2], [2.6, 0.45, 0.5], 1), sh('plate', [0, -0.2, 0.42], [1.2, 0.9, 0.8], 1)]);
  armor('ar_crest', 'Crest fin', 'Raked fin with a little protection. Looks best on top or on the back.', 300, [
    sh('wedge', [0, 0, 0.9], [0.35, 2.4, 1.8], 0, [Math.PI / 2, 0, 0]), sh('plate', [0, 0, 0.12], [1.6, 2.4, 1.2], 1), sh('block', [0, -1.0, 0.5], [0.5, 0.4, 0.6], 4)]);
  armor('ar_skirt', 'Battle skirt', 'Three angled plates that hang well from the hips.', 350, [
    sh('plate', [0, -0.5, 0.35], [1.7, 2.0, 1.8]), sh('plate', [-1.45, -0.5, 0.15], [1.4, 1.8, 1.6], 1, [0, -0.5, 0]), sh('plate', [1.45, -0.5, 0.15], [1.4, 1.8, 1.6], 1, [0, 0.5, 0]), sh('block', [0, 0.6, 0.3], [3.4, 0.35, 0.5], 2)]);
  armor('ar_ram', 'Ram spikes', 'Reinforced plate with three steel spikes.', 400, [
    sh('plate', [0, 0, 0.2], [2.8, 1.8, 2.0], 2), sh('spike', [0, 0, 1.0], [0.7, 1.4, 0.7], 3, [Math.PI / 2, 0, 0]), sh('spike', [-0.95, 0, 0.9], [0.55, 1.1, 0.55], 3, [Math.PI / 2, 0, 0]), sh('spike', [0.95, 0, 0.9], [0.55, 1.1, 0.55], 3, [Math.PI / 2, 0, 0]), sh('block', [0, 0.95, 0.3], [2.8, 0.25, 0.5])]);
  armor('ar_tower', 'Tower shield', 'Tall shield made for the left or right shield mount.', 550, [
    sh('plate', [0, -0.3, 0.25], [2.3, 4.2, 2.0]), sh('plate', [0, -0.3, 0.5], [1.5, 3.2, 1.0], 1), sh('dome', [0, 0.2, 0.55], [1.1, 1.1, 1.1], 3, [Math.PI / 2, 0, 0]), sh('wedge', [0, 1.95, 0.25], [2.3, 0.5, 0.5], 2), sh('block', [0, -2.3, 0.25], [2.3, 0.3, 0.45], 4)]);
  armor('ar_bulwark', 'Bulwark slab', 'Thick ribbed slab. The most armor you can buy, and it weighs like it.', 800, [
    sh('block', [0, 0, 0.3], [3.0, 2.5, 0.55]), sh('block', [-0.9, 0, 0.7], [0.4, 2.5, 0.35], 2), sh('block', [0.9, 0, 0.7], [0.4, 2.5, 0.35], 2), sh('block', [0, 0, 0.7], [0.4, 2.5, 0.35], 1), sh('wedge', [0, 1.5, 0.3], [3.0, 0.5, 0.55], 1), sh('block', [0, -1.35, 0.5], [3.0, 0.25, 0.7], 3)]);

  MG.CATALOG = C;
  MG.byKind = kind => Object.values(C).filter(p => p.kind === kind);

  // ---------- workshop shapes ----------
  MG.SHAPES = {
    plate: { name: 'Plate', vol: 0.15 },
    block: { name: 'Block', vol: 1 },
    wedge: { name: 'Wedge', vol: 0.5 },
    cyl: { name: 'Cylinder', vol: 0.785 },
    tube: { name: 'Tube', vol: 0.4 },
    hex: { name: 'Hex bar', vol: 0.65 },
    dome: { name: 'Dome', vol: 0.262 },
    spike: { name: 'Spike', vol: 0.262 },
    barrel: { name: 'Barrel', vol: 0.1, weaponOnly: true }
  };
  MG.MAX_BARRELS = 4; // counting the one built into the core
  MG.SHAPE_COLORS = ['Paint', 'Trim', 'Dark', 'Bare metal', 'Glow'];
  MG.MOUNTS = { chest: 'Chest', back: 'Back', top: 'Top', shieldL: 'Left shield', shieldR: 'Right shield', hips: 'Hip skirt' };
  MG.MAX_SHAPES = 48;

  MG.PAINTS = [
    { name: 'Signal red', a: 0xc8281e, b: 0xe8e4dc },
    { name: 'Cobalt', a: 0x1f4fb4, b: 0xe6e9ee },
    { name: 'Hazard', a: 0xe0a316, b: 0x2b2d31 },
    { name: 'Arctic', a: 0xdfe5ea, b: 0x2e6fb5 },
    { name: 'Olive', a: 0x5c6b3a, b: 0xc9c2a6 },
    { name: 'Graphite', a: 0x3a3f47, b: 0xd9541e },
    { name: 'Violet', a: 0x6a35b0, b: 0xe7e2f0 },
    { name: 'Teal', a: 0x13857f, b: 0xf0ead8 }
  ];

  // ---------- save ----------
  const KEY = 'ironwright-save-v1';
  function fresh() {
    return {
      credits: 600, wins: 0, battles: 0,
      owned: ['strider', 'bulwark', 'scout', 'vanguard', 'hornet', 'lance', 'swarm', 'core_ballistic', 'steel', 'b_wall'],
      custom: [],
      loadout: { legs: 'strider', torso: 'vanguard', armL: 'hornet', armR: 'hornet', shL: 'swarm', shR: null, mod1: null, mod2: null, paint: 0, mounts: {} }
    };
  }
  MG.fresh = fresh;
  MG.load = function () {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    const f = fresh();
    if (!s || !s.loadout || !Array.isArray(s.owned)) return f;
    s.custom = s.custom || []; s.loadout.mounts = s.loadout.mounts || {};
    f.owned.forEach(id => { if (!s.owned.includes(id)) s.owned.push(id); });
    return s;
  };
  // a save as a block of text that can be copied to another device or browser, and read back
  MG.saveCode = function (s) { return 'MECH1-' + btoa(unescape(encodeURIComponent(JSON.stringify(s)))); };
  MG.readCode = function (code) {
    try { const t = String(code).trim().replace(/\s+/g, ''); if (!t.startsWith('MECH1-')) return null; const s = JSON.parse(decodeURIComponent(escape(atob(t.slice(6))))); return s && s.loadout && Array.isArray(s.owned) && typeof s.credits === 'number' ? s : null; } catch (e) { return null; }
  };
  MG.storeRaw = function (s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } };
  MG.persist = function (s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage may be blocked */ } };

  // one line that compares a metal with steel
  MG.metalLine = function (p) {
    const pc = (v, base) => { const d = Math.round((v / base - 1) * 100); return d === 0 ? 'same as steel' : (d > 0 ? d + '% more' : -d + '% less'); };
    const w = pc(p.density, C.steel.density), ar = pc(p.armor, C.steel.armor);
    return 'Weight: ' + w + ' · Armor: ' + ar + (p.beam ? ' · Lasers −' + Math.round(p.beam * 100) + '% per plate' : '') + (p.fire ? ' · Fire −' + Math.round(p.fire * 100) + '% per plate' : '') + (p.blast ? ' · Explosions −' + Math.round(p.blast * 100) + '% per plate' : '');
  };

  // ---------- custom parts ----------
  MG.customById = (save, id) => (save.custom || []).find(c => c.id === id) || (C[id] && C[id].kind === 'armor' ? C[id] : null);
  MG.customStats = function (cp) {
    const mat = C[cp.material] || C.steel;
    let vol = 0;
    cp.shapes.forEach(s => { vol += MG.SHAPES[s.s].vol * Math.abs(s.sc[0] * s.sc[1] * s.sc[2]); });
    const core = cp.type === 'weapon' ? C[cp.core] : null;
    // every extra barrel fires too, and adds most of a core's weight in machinery
    const barrels = core ? 1 + cp.shapes.filter(s => s.s === 'barrel').length : 0;
    return {
      volume: vol, barrels,
      weight: vol * mat.density + (core ? core.weight * (1 + 0.8 * (barrels - 1)) : 0),
      hp: Math.round(vol * mat.armor * (cp.type === 'weapon' ? 0.5 : 1)),
      core
    };
  };

  // a weapon slot holds a catalog id or a custom weapon id
  MG.weaponDef = function (save, id) {
    if (!id) return null;
    if (C[id]) return C[id];
    const cp = MG.customById(save, id);
    if (!cp || cp.type !== 'weapon') return null;
    const st = MG.customStats(cp);
    const w = Object.assign({}, st.core, { id: cp.id, name: cp.name, weight: st.weight, hp: st.hp, custom: cp, kind: 'weapon', barrels: st.barrels });
    // more barrels: more rockets per salvo, faster gunfire, a stronger beam or flame, or several shells at once
    const n = st.barrels;
    if (w.fire === 'rocket') { w.salvo *= n; w.volley = n; } else if (w.fire === 'bullet' && !w.gatling) w.interval /= n; else if (w.gatling) w.dmg *= n; else if (w.fire === 'beam' || w.fire === 'flame') w.dmg *= n; else w.burst = n;
    return w;
  };

  MG.WEAPON_SLOTS = ['armL', 'armR', 'shL', 'shR'];
  MG.SLOT_NAMES = { legs: 'Legs', torso: 'Body', armL: 'Left arm', armR: 'Right arm', shL: 'Left shoulder', shR: 'Right shoulder', mod1: 'Module 1', mod2: 'Module 2' };

  MG.dpsOf = function (w) {
    if (!w) return 0;
    if (w.fire === 'rocket') return w.dmg * w.salvo / (w.interval + w.salvo / (w.volley || 1) * w.salvoGap);
    if (w.fire === 'scatter') return w.dmg * w.pellets / w.interval;
    if (w.fire === 'flame') return w.dmg;
    if (w.fire === 'grapple') return w.dmg * w.hold / (w.hold + w.interval); // already damage per second at full heat
    return w.dmg * (w.burst || 1) / w.interval;
  };

  // The core rule: everything bolted on has weight, and weight costs speed.
  MG.computeStats = function (lo, save) {
    const legs = C[lo.legs], torso = C[lo.torso];
    let carried = torso.weight, hp = legs.hp + torso.hp, dps = 0, shield = 0;
    const weapons = [];
    MG.WEAPON_SLOTS.concat('head').forEach(sl => {
      const w = MG.weaponDef(save, lo[sl]);
      if (w) { carried += w.weight; hp += w.hp || 0; dps += MG.dpsOf(w); weapons.push({ slot: sl, def: w }); }
    });
    const mods = [];
    ['mod1', 'mod2'].forEach(sl => {
      const m = C[lo[sl]];
      if (m) { carried += m.weight; mods.push(m.id); shield += m.shield || 0; }
    });
    let armorWeight = 0;
    const traits = { beam: 0, fire: 0, blast: 0 };
    // armor also soaks up part of every hit that comes from the side it covers
    const resist = { front: 0, back: 0, left: 0, right: 0 }, SIDE = { chest: ['front'], back: ['back'], shieldL: ['left'], shieldR: ['right'] };
    Object.keys(lo.mounts || {}).forEach(mt => {
      const cp = MG.customById(save, lo.mounts[mt]);
      if (cp && cp.type === 'armor') {
        const st = MG.customStats(cp); carried += st.weight; armorWeight += st.weight; hp += st.hp;
        const mat = C[cp.material]; if (mat) for (const k in traits) traits[k] = Math.min(0.6, traits[k] + (mat[k] || 0));
        // a top plate or hip skirt gives a little cover all round; the others cover one side properly
        if (SIDE[mt]) SIDE[mt].forEach(k => { resist[k] += Math.min(0.5, 0.12 + st.hp / 2500); }); else for (const k in resist) resist[k] += Math.min(0.12, 0.03 + st.hp / 8000);
      }
    });
    const ratio = carried / legs.load;
    const sf = Math.max(0.28, Math.min(1.3, 1.45 - 0.85 * ratio));
    const tf = Math.max(0.4, Math.min(1.2, 1.3 - 0.6 * ratio));
    return {
      weight: carried + legs.weight, carried, load: legs.load, ratio,
      speed: legs.speed * sf, turn: legs.fixedTurn || legs.turn * tf, hp: Math.round(hp), shield, dps, weapons, mods, resist, traits,
      overloaded: ratio > 1
    };
  };

  // ---------- AI builds ----------
  MG.randomLoadout = function (tier, rnd) {
    rnd = rnd || Math.random;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const lvl = Math.min(3, tier);
    const legs = [['strider', 'bulwark'], ['strider', 'bulwark', 'raptor'], ['strider', 'bulwark', 'raptor', 'arachnid'], ['bulwark', 'raptor', 'arachnid', 'crawler', 'strider']][lvl];
    const torso = [['scout', 'vanguard'], ['scout', 'vanguard'], ['scout', 'vanguard', 'citadel'], ['vanguard', 'citadel', 'scout']][lvl];
    const wp = [['hornet', 'lance'], ['hornet', 'lance', 'swarm', 'scatter', 'vulcan'], ['hornet', 'lance', 'swarm', 'scatter', 'maul', 'nova', 'inferno', 'vulcan', 'hammer'], ['hornet', 'swarm', 'scatter', 'maul', 'nova', 'javelin', 'lance', 'inferno', 'vulcan', 'grapple', 'hammer']][lvl];
    const lo = { legs: pick(legs), torso: pick(torso), armL: pick(wp), armR: pick(wp), shL: null, shR: null, mod1: null, mod2: null, paint: 0, mounts: {} };
    if (lvl >= 1 && rnd() < 0.7) lo.shL = pick(wp);
    if (lvl >= 2 && rnd() < 0.5) lo.shR = pick(wp);
    // some pilots bring movement modules, and a few double up on one
    const mv = rnd();
    if (mv < 0.3) lo.mod1 = 'booster'; else if (mv < 0.55) lo.mod1 = 'jumpjets'; else if (lvl >= 2 && mv < 0.75) lo.mod1 = pick(['repair', 'shieldgen', 'sawarm']);
    if (lo.mod1 && rnd() < 0.2 + lvl * 0.12) lo.mod2 = rnd() < 0.5 ? lo.mod1 : pick(['booster', 'jumpjets']);
    // tougher opponents bolt on store armor
    const plates = ['ar_guard', 'ar_ram', 'ar_bulwark'];
    if (lvl >= 1 && rnd() < 0.3 + lvl * 0.15) lo.mounts.chest = pick(plates);
    if (lvl >= 2 && rnd() < 0.4) { lo.mounts[rnd() < 0.5 ? 'shieldL' : 'shieldR'] = 'ar_tower'; }
    if (lvl >= 2 && rnd() < 0.3) lo.mounts.top = 'ar_crest';
    // keep AI builds from being hopelessly overloaded
    const order = ['shR', 'mod2', 'shL'];
    while (MG.computeStats(lo, { custom: [] }).ratio > 1.05 && (order.length || Object.keys(lo.mounts).length)) {
      const mk = Object.keys(lo.mounts); if (mk.length) delete lo.mounts[mk[0]]; else lo[order.shift()] = null;
    }
    return lo;
  };

  // Campaign: ten fights that get harder. allies and foes are computer pilots, tier is how well armed the red team is,
  // skill and dmg make them sharper and harder hitting, and a boss level adds a giant that has to be destroyed in time.
  MG.CAMPAIGN = [
    { name: 'First patrol', desc: 'A quiet street and three raw recruits on the red team. Most kills in three minutes wins.', map: 'city', allies: 3, foes: 3, tier: 0, skill: -0.25, dmg: 0.6, time: 180, pay: 300 },
    { name: 'Street fight', desc: 'Four of them, four of you.', map: 'city', allies: 3, foes: 4, tier: 0, skill: -0.1, dmg: 0.8, time: 180, pay: 400 },
    { name: 'Deck sweep', desc: 'Clear the flight deck of the carrier. The red team has better guns now.', map: 'carrier', allies: 3, foes: 4, tier: 1, skill: 0, dmg: 0.9, time: 200, pay: 500 },
    { name: 'Outnumbered', desc: 'Two wingmen against four red mechs.', map: 'city', allies: 2, foes: 4, tier: 1, skill: 0.05, dmg: 1, time: 200, pay: 650 },
    { name: 'The Warden', desc: 'Boss. A giant guards the city with two escorts. Destroy the Warden in five minutes.', map: 'city', allies: 3, foes: 2, tier: 1, skill: 0, dmg: 0.9, time: 300, pay: 1200, boss: { name: 'The Warden', hp: 5 } },
    { name: 'Among the stars', desc: 'Heavier red mechs hold a starship in deep space.', map: 'ship', allies: 3, foes: 4, tier: 2, skill: 0.1, dmg: 1.1, time: 200, pay: 800 },
    { name: 'Hard rain', desc: 'Two wingmen, four well armed enemies, and they hit harder.', map: 'city', allies: 2, foes: 4, tier: 2, skill: 0.15, dmg: 1.2, time: 220, pay: 950 },
    { name: 'Boarding party', desc: 'Five against your three on the back of a starship.', map: 'ship', allies: 2, foes: 5, tier: 3, skill: 0.15, dmg: 1.2, time: 220, pay: 1100 },
    { name: 'Iron wall', desc: 'The best pilots the red team has, five of them.', map: 'city', allies: 3, foes: 5, tier: 3, skill: 0.22, dmg: 1.3, time: 240, pay: 1300 },
    { name: 'The Colossus', desc: 'Final boss. The biggest giant of all, with three escorts. Destroy it in five minutes to finish the campaign.', map: 'city', allies: 3, foes: 3, tier: 3, skill: 0.15, dmg: 1.15, time: 300, pay: 3000, boss: { name: 'The Colossus', hp: 8 } }
  ];

  MG.CALLSIGNS = ['Anvil', 'Kestrel', 'Brick', 'Juno', 'Tallow', 'Viper', 'Mako', 'Dozer', 'Flint', 'Quill', 'Rook', 'Sable', 'Onyx', 'Piston', 'Halo', 'Grit'];
})(window.MG);
