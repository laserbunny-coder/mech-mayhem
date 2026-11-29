// Mech Mayhem: procedural mech parts and assembly
(function (MG) {
  'use strict';
  const T = THREE;
  const PI = Math.PI;

  // ---------- geometry helpers (cached) ----------
  const geo = {};
  function cboxGeo(w, h, d, b) {
    b = Math.min(b, w * 0.3, h * 0.3, d * 0.3);
    const key = 'cb' + [w, h, d, b].map(v => v.toFixed(2)).join('_');
    if (geo[key]) return geo[key];
    const hw = w / 2 - b, hh = h / 2 - b, c = b * 0.8;
    const s = new T.Shape();
    s.moveTo(-hw + c, -hh); s.lineTo(hw - c, -hh); s.lineTo(hw, -hh + c); s.lineTo(hw, hh - c);
    s.lineTo(hw - c, hh); s.lineTo(-hw + c, hh); s.lineTo(-hw, hh - c); s.lineTo(-hw, -hh + c); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -(d - 2 * b) / 2);
    return (geo[key] = g);
  }
  function cylGeo(r1, r2, len, seg) {
    const key = 'cy' + [r1, r2, len, seg].map(v => v.toFixed(2)).join('_');
    return geo[key] || (geo[key] = new T.CylinderGeometry(r1, r2, len, seg));
  }
  function sphGeo(r) { const key = 'sp' + r.toFixed(2); return geo[key] || (geo[key] = new T.SphereGeometry(r, 18, 12)); }

  function place(parent, g, mat, x, y, z) {
    const m = new T.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  const cb = (p, mat, w, h, d, x, y, z, b) => place(p, cboxGeo(w, h, d, b === undefined ? 0.09 : b), mat, x, y, z);
  function cyl(p, mat, r, len, x, y, z, axis, r2, seg) {
    const m = place(p, cylGeo(r, r2 === undefined ? r : r2, len, seg || 14), mat, x, y, z);
    if (axis === 'x') m.rotation.z = PI / 2; else if (axis === 'z') m.rotation.x = PI / 2;
    return m;
  }
  const sph = (p, mat, r, x, y, z) => place(p, sphGeo(r), mat, x, y, z);
  function grp(parent, x, y, z) { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(g); return g; }

  // ---------- materials ----------
  const matCache = { n: 0 };
  function std(color, metal, rough, extra) {
    return new T.MeshStandardMaterial(Object.assign({ color, metalness: metal, roughness: rough }, extra || {}));
  }
  // unique: a private set for one mech, so it can glow with heat without lighting up every mech in the same paint
  // lo: the loadout, used when the paint is the pilot's own mix of colours
  MG.makeMats = function (paintIdx, teamColor, unique, lo) {
    const own = paintIdx === 'custom' && lo;
    const key = unique ? 'u' + (++matCache.n) : (own ? 'c' + lo.paintA + '_' + lo.paintB : paintIdx) + '_' + teamColor;
    if (matCache[key]) return matCache[key];
    const p = own ? { a: lo.paintA === undefined ? 0xc8281e : lo.paintA, b: lo.paintB === undefined ? 0xe8e4dc : lo.paintB } : MG.PAINTS[paintIdx] || MG.PAINTS[0];
    return (matCache[unique ? '_last' : key] = {
      paint: std(p.a, 0.25, 0.48, { envMapIntensity: 0.6 }),
      paint2: std(p.b, 0.25, 0.55, { envMapIntensity: 0.6 }),
      dark: std(0x24272d, 0.75, 0.5),
      steel: std(0x9aa1ab, 0.95, 0.28),
      glow: std(0x050505, 0.2, 0.4, { emissive: teamColor, emissiveIntensity: 2.2 }),
      glass: std(0x0b1622, 0.9, 0.08, { emissive: 0x0a2a44, emissiveIntensity: 0.6 }),
      list: null
    });
  };
  function matList(m) { return m.list || (m.list = [m.paint, m.paint2, m.dark, m.steel, m.glow]); }

  // ---------- legs ----------
  function bipedLegs(p, m) {
    const g = grp(null);
    cb(g, m.dark, p.spread * 2 + 0.5, 0.95, 1.7, 0, 0, 0, 0.16);
    cyl(g, m.steel, 0.42, p.spread * 2 + p.thick + 0.2, 0, 0, 0, 'x');
    cb(g, m.paint, p.spread * 1.3, 0.6, 0.5, 0, 0.05, 0.85, 0.1);
    cb(g, m.glow, p.spread * 0.7, 0.1, 0.06, 0, 0.1, 1.11, 0.02);
    const rig = [];
    [1, -1].forEach(side => {
      const thigh = grp(g, side * p.spread, 0, 0);
      cb(thigh, m.dark, p.thick * 0.8, p.L1, p.thick * 0.95, 0, -p.L1 / 2, 0);
      cb(thigh, m.paint, p.thick * 1.08, p.L1 * 0.72, p.thick * 0.55, side * 0.06, -p.L1 * 0.42, p.thick * (p.rev ? -0.42 : 0.42));
      cb(thigh, m.paint2, p.thick * 0.5, p.L1 * 0.5, p.thick * 1.05, side * p.thick * 0.42, -p.L1 * 0.45, 0, 0.06);
      cyl(thigh, m.steel, p.thick * 0.5, p.thick * 1.25, 0, -p.L1, 0, 'x');
      const shin = grp(thigh, 0, -p.L1, 0);
      cb(shin, m.dark, p.thick * 0.7, p.L2, p.thick * 0.8, 0, -p.L2 / 2, 0);
      cb(shin, m.paint, p.thick * 1.0, p.L2 * 0.62, p.thick * 0.6, 0, -p.L2 * 0.5, p.thick * 0.42);
      cb(shin, m.paint2, p.thick * 0.6, p.L2 * 0.3, p.thick * 0.3, 0, -p.L2 * 0.25, p.thick * 0.75, 0.05);
      cyl(shin, m.steel, 0.12, p.L2 * 0.7, 0, -p.L2 * 0.5, -p.thick * 0.55, 'y');
      const foot = grp(shin, 0, -p.L2, 0);
      cyl(foot, m.steel, p.thick * 0.42, p.thick * 1.0, 0, 0, 0, 'x');
      cb(foot, m.dark, p.thick * 1.35, p.footH, p.footLen, 0, -p.footH / 2, p.footLen * 0.14, 0.12);
      cb(foot, m.paint, p.thick * 1.15, p.footH * 0.55, p.footLen * 0.45, 0, -p.footH * 0.22, p.footLen * 0.42, 0.1);
      rig.push({ thigh, shin, foot });
    });
    function update(phase, amt) {
      let drop = 0;
      rig.forEach((r, i) => {
        const ph = phase + (i ? PI : 0);
        const a = p.a0 - Math.sin(ph) * p.swing * amt;
        const k = p.k0 + Math.max(0, Math.cos(ph)) * p.lift * amt * (p.rev ? -1 : 1);
        r.thigh.rotation.x = a; r.shin.rotation.x = k; r.foot.rotation.x = -(a + k);
        drop = Math.max(drop, p.L1 * Math.cos(a) + p.L2 * Math.cos(a + k) + p.footH);
      });
      return drop;
    }
    return { group: g, update, radius: p.radius || 3 };
  }

  function quadLegs(m) {
    const g = grp(null);
    cyl(g, m.dark, 1.7, 1.0, 0, 0, 0, 'y', 1.9, 8);
    cyl(g, m.paint, 1.3, 0.5, 0, 0.6, 0, 'y', 1.6, 8);
    cyl(g, m.glow, 1.72, 0.08, 0, 0.1, 0, 'y', 1.72, 8);
    const rig = [];
    [PI / 4, 3 * PI / 4, 5 * PI / 4, 7 * PI / 4].forEach((ang, i) => {
      const pivot = grp(g, 0, 0, 0); pivot.rotation.y = ang;
      sph(pivot, m.steel, 0.55, 1.6, 0, 0);
      const upper = grp(pivot, 1.6, 0, 0);
      cb(upper, m.dark, 2.6, 0.6, 0.7, 1.3, 0, 0);
      cb(upper, m.paint, 2.0, 0.34, 0.95, 1.3, 0.3, 0, 0.08);
      const lower = grp(upper, 2.6, 0, 0);
      sph(lower, m.steel, 0.5, 0, 0, 0);
      cb(lower, m.dark, 3.4, 0.55, 0.6, 1.7, 0, 0);
      cb(lower, m.paint, 2.2, 0.75, 0.8, 1.4, 0, 0, 0.1);
      cb(lower, m.paint2, 0.9, 0.9, 1.0, 3.2, 0, 0, 0.14);
      rig.push({ pivot, upper, lower, ang, phase: (i % 2) * PI });
    });
    function update(phase, amt) {
      rig.forEach(r => {
        const ph = phase + r.phase;
        const lift = Math.max(0, Math.cos(ph)) * 0.22 * amt;
        r.pivot.rotation.y = r.ang + Math.sin(ph) * 0.24 * amt;
        r.upper.rotation.z = 0.5 + lift;
        r.lower.rotation.z = -(0.5 + lift) - PI / 2 + 0.12;
      });
      return 2.7;
    }
    return { group: g, update, radius: 3.8 };
  }

  let beltGeo = null;
  function treadLegs(m) {
    const L = 5.0, R = 0.95, W = 1.45, Rc = R + 0.05, N = 30;
    if (!beltGeo) {
      // the belt is a flattened loop (two straights joined by half circles) with a slightly smaller loop cut out of it
      const loop = (o, r, cw) => {
        if (!cw) { o.moveTo(-L / 2, -r); o.lineTo(L / 2, -r); o.absarc(L / 2, 0, r, -PI / 2, PI / 2, false); o.lineTo(-L / 2, r); o.absarc(-L / 2, 0, r, PI / 2, PI * 1.5, false); }
        else { o.moveTo(-L / 2, -r); o.absarc(-L / 2, 0, r, PI * 1.5, PI / 2, true); o.lineTo(L / 2, r); o.absarc(L / 2, 0, r, PI / 2, -PI / 2, true); o.lineTo(-L / 2, -r); }
        return o;
      };
      const sh = loop(new T.Shape(), R, false); sh.holes.push(loop(new T.Path(), R - 0.13, true));
      beltGeo = new T.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 10 });
      beltGeo.translate(0, 0, -W / 2); beltGeo.rotateY(-PI / 2);
    }
    const g = grp(null);
    cyl(g, m.dark, 1.5, 0.8, 0, 0.1, 0, 'y', 1.7, 10);
    cb(g, m.dark, 3.6, 1.0, 4.2, 0, -0.75, 0, 0.15);
    cb(g, m.paint, 2.8, 0.55, 1.3, 0, -0.5, 2.3, 0.12);
    cb(g, m.paint, 2.8, 0.55, 1.0, 0, -0.5, -2.3, 0.12);
    cb(g, m.glow, 1.6, 0.1, 0.06, 0, -0.45, 2.97, 0.02);
    const rubber = m.rubber || (m.rubber = new T.MeshStandardMaterial({ color: 0x17181a, metalness: 0.3, roughness: 0.85 }));
    const wheels = [], cleats = [];
    const cleatGeo = cboxGeo(W + 0.12, 0.13, 0.26, 0.04);
    [1, -1].forEach(side => {
      const pod = grp(g, side * 2.55, -1.15, 0);
      place(pod, beltGeo, rubber, 0, 0, 0);
      // drive sprocket and idler at the ends, road wheels along the ground, return rollers on top
      [L / 2, -L / 2].forEach(z => { wheels.push(cyl(pod, m.steel, R - 0.15, W - 0.2, 0, 0, z, 'x', R - 0.15, 9)); cyl(pod, m.paint, 0.34, W + 0.1, 0, 0, z, 'x', 0.34, 8); });
      [-1.5, -0.5, 0.5, 1.5].forEach(z => { wheels.push(cyl(pod, m.steel, 0.5, W - 0.25, 0, -(R - 0.13 - 0.5), z, 'x', 0.5, 9)); cyl(pod, m.dark, 0.2, W + 0.06, 0, -(R - 0.13 - 0.5), z, 'x', 0.2, 8); });
      [-1.1, 1.1].forEach(z => wheels.push(cyl(pod, m.steel, 0.24, W - 0.3, 0, R - 0.13 - 0.24, z, 'x', 0.24, 8)));
      cb(pod, m.dark, 0.5, 0.5, L - 0.4, -side * 0.3, 0, 0, 0.1);
      // fender over the top and a skirt plate on the outside
      cb(pod, m.paint, W + 0.35, 0.16, L + 1.5, 0, R + 0.28, 0, 0.06);
      cb(pod, m.paint, 0.14, 0.7, L + 0.3, side * (W / 2 + 0.12), R - 0.15, 0, 0.05);
      cb(pod, m.paint2, 0.16, 0.3, 2.2, side * (W / 2 + 0.14), R - 0.1, 0, 0.04);
      for (let i = 0; i < N; i++) { const c = place(pod, cleatGeo, rubber, 0, 0, 0); cleats.push(c); }
    });
    const P = 2 * L + 2 * PI * Rc, gap = P / N, arc = PI * Rc;
    function update(phase) {
      // slide every tread link around the loop; links are identical, so only the offset within one gap matters
      const off = ((phase * 0.85) % gap + gap) % gap;
      for (let k = 0; k < cleats.length; k++) {
        const c = cleats[k]; let s = (k % N) * gap + off, a = 0;
        if (s < L) c.position.set(0, -Rc, L / 2 - s);
        else if ((s -= L) < arc) { a = s / Rc; c.position.set(0, -Rc * Math.cos(a), -L / 2 - Rc * Math.sin(a)); }
        else if ((s -= arc) < L) c.position.set(0, Rc, -L / 2 + s);
        else { a = (s - L) / Rc; c.position.set(0, Rc * Math.cos(a), L / 2 + Rc * Math.sin(a)); }
        c.rotation.x = a;
      }
      wheels.forEach(w => { w.rotation.x = phase * 0.9; });
      return 1.15 + Rc + 0.08;
    }
    return { group: g, update, radius: 3.8 };
  }

  function buildLegs(def, m) {
    switch (def.rig) {
      case 'heavy': return bipedLegs({ L1: 2.2, L2: 2.3, thick: 1.25, spread: 1.55, a0: -0.38, k0: 0.74, swing: 0.42, lift: 0.5, footH: 0.6, footLen: 2.4 }, m);
      case 'reverse': return bipedLegs({ L1: 2.1, L2: 2.9, thick: 0.72, spread: 1.15, a0: 0.62, k0: -1.25, swing: 0.6, lift: 0.5, footH: 0.4, footLen: 2.2, rev: true }, m);
      case 'quad': return quadLegs(m);
      case 'treads': return treadLegs(m);
      default: return bipedLegs({ L1: 2.3, L2: 2.4, thick: 0.9, spread: 1.3, a0: -0.34, k0: 0.66, swing: 0.55, lift: 0.6, footH: 0.45, footLen: 2.0 }, m);
    }
  }

  // ---------- torsos ----------
  // forward is +Z, the mech's left is +X
  function buildTorso(def, m) {
    const g = grp(null);
    let mt; const doors = [];
    // a chest plate that doubles as a missile door: hinged on its outer edge
    const door = (w, h, d, x, y, z, base) => [1, -1].forEach(sd => { const hinge = grp(g, sd * (x + w / 2), y, z); hinge.rotation.y = sd * base; cb(hinge, m.paint2, w, h, d, -sd * w / 2, 0, 0, 0.14); doors.push({ hinge, s: sd, base }); });
    cyl(g, m.steel, 0.95, 0.5, 0, 0.25, 0, 'y', 1.05, 12);
    if (def.rig === 'scout') {
      cb(g, m.paint, 2.5, 1.7, 3.0, 0, 1.45, 0.1, 0.3);
      cb(g, m.paint2, 1.9, 0.5, 1.6, 0, 2.35, -0.3, 0.14);
      const nose = cb(g, m.glass, 1.5, 0.75, 1.3, 0, 1.75, 1.35, 0.25); nose.rotation.x = 0.35;
      cb(g, m.dark, 2.0, 1.3, 1.0, 0, 1.45, -1.6, 0.16);
      cb(g, m.glow, 0.12, 0.7, 0.06, 0.9, 1.3, 1.63, 0.02); cb(g, m.glow, 0.12, 0.7, 0.06, -0.9, 1.3, 1.63, 0.02);
      [1, -1].forEach(s => { cb(g, m.dark, 0.9, 1.0, 1.3, s * 1.65, 1.6, 0, 0.14); cyl(g, m.steel, 0.4, 0.5, s * 2.1, 1.6, 0, 'x'); });
      cyl(g, m.steel, 0.04, 1.6, 0.8, 3.2, -1.0, 'y');
      mt = { armL: [2.75, 1.6, 0], shL: [1.0, 2.75, -0.4], chest: [0, 1.2, 1.65], back: [0, 1.5, -2.15], top: [0, 2.65, -0.3], shield: [3.75, 1.5, 0], hips: [0, 0.3, 1.1], top_y: 2.7, thr: [0.6, 1.4, -2.1], sup: { kind: 'beam', pos: [0, 1.75, 2.05] },
        det: { front: [['glass', 1.5, 0.7, 0, 1.8], ['glow', 0.12, 0.7, 0.9, 1.3], ['glow', 0.12, 0.7, -0.9, 1.3]], back: [['steel', 1.2, 0.1, 0, 1.2], ['steel', 1.2, 0.1, 0, 1.7]] } };
    } else if (def.rig === 'citadel') {
      cb(g, m.dark, 4.6, 1.0, 3.4, 0, 1.0, 0, 0.2);
      cb(g, m.paint, 5.2, 2.6, 3.8, 0, 2.6, 0, 0.3);
      door(2.2, 1.6, 0.6, 1.25, 2.5, 1.95, 0);
      cb(g, m.dark, 4.2, 1.5, 0.12, 0, 2.5, 1.9, 0.03); cyl(g, m.steel, 0.55, 0.5, 0, 2.5, 1.95, 'z', 0.2, 16);
      cb(g, m.glass, 1.5, 0.55, 0.5, 0, 3.6, 1.75, 0.12);
      cb(g, m.dark, 2.2, 0.7, 2.4, 0, 4.15, -0.2, 0.2);
      cb(g, m.dark, 4.2, 2.2, 1.2, 0, 2.6, -2.3, 0.2);
      cb(g, m.glow, 0.16, 1.3, 0.08, 0, 2.5, 2.27, 0.03);
      [1, -1].forEach(s => {
        cb(g, m.paint, 1.6, 1.9, 2.8, s * 3.3, 2.9, 0, 0.26);
        cb(g, m.paint2, 1.3, 0.3, 2.3, s * 3.3, 3.95, 0, 0.1);
        cyl(g, m.steel, 0.6, 0.5, s * 4.2, 2.5, 0, 'x');
        for (let i = 0; i < 3; i++) cb(g, m.steel, 1.4, 0.12, 0.3, s * 1.2, 2.0 + i * 0.5, -2.93, 0.03);
      });
      mt = { armL: [5.05, 2.5, 0], shL: [3.3, 4.3, -0.2], chest: [0, 2.1, 2.3], back: [0, 2.6, -2.95], top: [0, 4.55, -0.2], shield: [6.1, 2.4, 0], hips: [0, 0.6, 1.8], top_y: 4.6, thr: [1.3, 2.4, -2.9], sup: { kind: 'missile', pos: [0, 2.5, 2.3] },
        det: { front: [['glass', 1.5, 0.55, 0, 3.6], ['glow', 0.16, 1.3, 0, 2.5]], back: [1, -1].reduce((a, s) => a.concat([0, 1, 2].map(i => ['steel', 1.4, 0.12, s * 1.2, 2.0 + i * 0.5])), []) } };
    } else {
      cb(g, m.dark, 3.0, 0.9, 2.4, 0, 0.9, 0, 0.18);
      cb(g, m.paint, 3.6, 2.2, 3.0, 0, 2.1, 0, 0.28);
      door(1.5, 1.3, 0.5, 0.85, 2.1, 1.5, 0.16);
      cb(g, m.dark, 3.0, 1.2, 0.1, 0, 2.1, 1.5, 0.03);
      for (let i = 0; i < 8; i++) cyl(g, m.steel, 0.15, 0.2, (i % 4 - 1.5) * 0.62, 2.1 + (i < 4 ? 0.28 : -0.28), 1.58, 'z');
      cb(g, m.glass, 1.3, 0.6, 0.6, 0, 3.0, 1.3, 0.14);
      cb(g, m.paint, 1.7, 0.7, 1.6, 0, 3.4, 0.3, 0.2);
      cb(g, m.dark, 2.8, 1.8, 1.0, 0, 2.1, -1.8, 0.18);
      cb(g, m.glow, 0.14, 1.0, 0.07, 0, 2.05, 1.72, 0.02);
      [1, -1].forEach(s => {
        cb(g, m.paint, 1.2, 1.4, 2.0, s * 2.3, 2.35, 0, 0.2);
        cb(g, m.paint2, 1.0, 0.25, 1.6, s * 2.3, 3.1, 0, 0.08);
        cyl(g, m.steel, 0.5, 0.45, s * 3.0, 2.1, 0, 'x');
        cb(g, m.steel, 1.0, 0.1, 0.3, s * 0.75, 1.8, -2.31, 0.03); cb(g, m.steel, 1.0, 0.1, 0.3, s * 0.75, 2.3, -2.31, 0.03);
      });
      cyl(g, m.steel, 0.04, 1.8, -1.1, 4.2, -1.0, 'y');
      mt = { armL: [3.75, 2.1, 0], shL: [2.3, 3.45, -0.2], chest: [0, 1.9, 1.85], back: [0, 2.1, -2.35], top: [0, 3.8, 0.2], shield: [4.8, 2.0, 0], hips: [0, 0.5, 1.3], top_y: 3.9, thr: [0.9, 1.9, -2.3], sup: { kind: 'rockets', pos: [0, 2.1, 1.75] },
        det: { front: [['glass', 1.3, 0.6, 0, 3.0], ['glow', 0.14, 1.0, 0, 2.05]], back: [['steel', 1.0, 0.1, 0.75, 1.8], ['steel', 1.0, 0.1, 0.75, 2.3], ['steel', 1.0, 0.1, -0.75, 1.8], ['steel', 1.0, 0.1, -0.75, 2.3]] } };
    }
    return { group: g, mt, doors };
  }

  // ---------- weapons ----------
  // origin is the pivot, +Z is the firing direction
  function buildWeapon(def, m, arm) {
    const g = grp(null); const muzzles = [];
    const y = arm ? -0.55 : 0.55;
    if (arm) { sph(g, m.steel, 0.55, 0, 0, 0); cb(g, m.dark, 0.7, 0.9, 0.9, 0, -0.35, 0, 0.12); }
    else { cyl(g, m.dark, 0.45, 0.5, 0, 0.15, 0, 'y', 0.6, 10); }
    let spin = null;
    const mz = (x, yy, z) => muzzles.push(new T.Vector3(x, yy, z));
    switch (def.fire) {
      case 'bullet':
        if (def.gatling) {
          cb(g, m.paint, 1.1, 1.1, 1.9, 0, y, 0.2, 0.14);
          cb(g, m.paint2, 1.2, 0.3, 1.1, 0, y + 0.5, 0.1, 0.08);
          cyl(g, m.dark, 0.62, 0.9, 0.75, y - 0.15, -0.1, 'z');            // ammo drum
          spin = grp(g, 0, y, 1.2);
          cyl(spin, m.dark, 0.36, 0.3, 0, 0, 0.1, 'z'); cyl(spin, m.dark, 0.34, 0.16, 0, 0, 1.5, 'z'); cyl(spin, m.dark, 0.34, 0.16, 0, 0, 2.6, 'z');
          for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; cyl(spin, m.steel, 0.085, 2.8, Math.cos(a) * 0.24, Math.sin(a) * 0.24, 1.4, 'z'); }
          mz(0, y + 0.24, 4.05);
          break;
        }
        cb(g, m.paint, 1.0, 1.0, 2.3, 0, y, 0.5, 0.14);
        cb(g, m.paint2, 1.1, 0.35, 1.2, 0, y + 0.45, 0.3, 0.08);
        cyl(g, m.dark, 0.5, 0.6, 0, y - 0.1, -0.8, 'x');
        [0.24, -0.24].forEach(x => { cyl(g, m.steel, 0.13, 2.2, x, y, 2.6, 'z'); cyl(g, m.dark, 0.18, 0.4, x, y, 3.6, 'z'); mz(x, y, 3.85); });
        break;
      case 'beam':
        cb(g, m.paint, 0.8, 0.85, 2.6, 0, y, 0.6, 0.16);
        cb(g, m.paint2, 0.5, 0.25, 2.0, 0, y + 0.5, 0.6, 0.08);
        cyl(g, m.steel, 0.2, 1.5, 0, y, 2.5, 'z', 0.28);
        cyl(g, m.glow, 0.24, 0.12, 0, y, 3.3, 'z');
        cb(g, m.glow, 0.84, 0.08, 1.4, 0, y - 0.1, 0.6, 0.02);
        mz(0, y, 3.4);
        break;
      case 'rocket': {
        cb(g, m.paint, 1.8, 1.4, 2.0, 0, y + 0.1, 0.4, 0.16);
        cb(g, m.paint2, 1.9, 0.25, 1.4, 0, y + 0.82, 0.3, 0.08);
        const n = def.salvo > 4 ? 3 : 2;
        for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
          const x = (i - (n - 1) / 2) * 0.55, yy = y + 0.1 + (j - 0.5) * 0.55;
          cyl(g, m.dark, 0.21, 0.2, x, yy, 1.36, 'z'); mz(x, yy, 1.5);
        }
        break;
      }
      case 'scatter':
        cb(g, m.paint, 1.2, 1.1, 1.9, 0, y, 0.4, 0.16);
        cb(g, m.dark, 1.3, 1.2, 0.5, 0, y, 1.7, 0.12);
        [[0.28, 0.25], [-0.28, 0.25], [0.28, -0.25], [-0.28, -0.25]].forEach(o => cyl(g, m.steel, 0.2, 1.0, o[0], y + o[1], 2.1, 'z'));
        mz(0, y, 2.7);
        break;
      case 'shell':
        cb(g, m.paint, 1.3, 1.3, 2.6, 0, y, 0.3, 0.18);
        cb(g, m.paint2, 1.4, 0.4, 1.4, 0, y + 0.6, 0.1, 0.1);
        cyl(g, m.steel, 0.3, 3.4, 0, y, 3.2, 'z');
        cyl(g, m.dark, 0.36, 1.0, 0, y, 2.0, 'z');
        cb(g, m.dark, 0.9, 0.5, 0.7, 0, y, 5.0, 0.1);
        mz(0, y, 5.4);
        break;
      case 'plasma':
        cb(g, m.paint, 1.2, 1.2, 1.8, 0, y, 0.2, 0.2);
        sph(g, m.glow, 0.6, 0, y, 1.5);
        cyl(g, m.dark, 0.7, 0.5, 0, y, 1.1, 'z');
        [0, 1, 2].forEach(i => { const a = i * PI * 2 / 3; cb(g, m.steel, 0.18, 0.18, 1.8, Math.cos(a) * 0.55, y + Math.sin(a) * 0.55, 2.0, 0.04); });
        mz(0, y, 2.9);
        break;
      case 'flame':
        cb(g, m.paint, 1.1, 1.0, 2.0, 0, y, 0.3, 0.16);
        cyl(g, m.steel, 0.36, 1.8, 0.42, y + 0.55, -0.2, 'z'); cyl(g, m.steel, 0.36, 1.8, -0.42, y + 0.55, -0.2, 'z');
        cyl(g, m.dark, 0.26, 1.6, 0, y, 2.0, 'z', 0.2);
        cyl(g, m.dark, 0.42, 0.7, 0, y, 3.0, 'z', 0.3);
        cyl(g, m.glow, 0.1, 0.5, 0, y - 0.42, 2.9, 'z');
        cb(g, m.paint2, 1.2, 0.2, 1.0, 0, y - 0.55, 0.3, 0.06);
        mz(0, y, 3.4);
        break;
      case 'grapple': {
        // a cable drum with a three-fingered claw on the front
        cb(g, m.paint, 1.1, 1.1, 2.0, 0, y, 0.3, 0.16);
        cyl(g, m.dark, 0.6, 1.3, 0, y, -0.2, 'x'); cyl(g, m.steel, 0.3, 1.0, 0, y, 1.6, 'z');
        cyl(g, m.dark, 0.45, 0.4, 0, y, 2.2, 'z');
        [0, 1, 2].forEach(i => { const a = i * PI * 2 / 3 + PI / 2, c = cb(g, m.steel, 0.22, 0.22, 1.5, Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, 3.0, 0.05); c.rotation.set(Math.sin(a) * 0.35, -Math.cos(a) * 0.35, 0); cb(g, m.paint2, 0.26, 0.26, 0.4, Math.cos(a) * 0.32, y + Math.sin(a) * 0.32, 3.75, 0.05); });
        mz(0, y, 3.4);
        break;
      }
      case 'fist':
        // a forearm with a big blocky fist
        cb(g, m.paint, 0.9, 0.9, 1.7, 0, y, 0.5, 0.14); cyl(g, m.dark, 0.36, 0.5, 0, y, 1.55, 'z');
        cb(g, m.steel, 1.25, 1.25, 1.1, 0, y, 2.3, 0.22); cb(g, m.paint2, 1.35, 0.3, 0.9, 0, y + 0.5, 2.3, 0.06);
        mz(0, y, 2.9);
        break;
      case 'hammer':
        // a long shaft with a great block of a head
        cb(g, m.paint, 1.0, 1.0, 1.6, 0, y, 0.1, 0.16);
        cyl(g, m.steel, 0.2, 3.4, 0, y, 2.2, 'z'); cyl(g, m.dark, 0.3, 0.5, 0, y, 1.0, 'z');
        cb(g, m.dark, 2.3, 1.3, 1.3, 0, y, 4.1, 0.14); cb(g, m.paint2, 2.5, 0.9, 0.9, 0, y, 4.1, 0.08);
        cb(g, m.steel, 0.2, 1.4, 1.4, 1.2, y, 4.1, 0.03); cb(g, m.steel, 0.2, 1.4, 1.4, -1.2, y, 4.1, 0.03);
        mz(0, y, 4.1);
        break;
      case 'rail':
        cb(g, m.paint, 1.1, 1.2, 2.4, 0, y, -0.2, 0.18);
        cb(g, m.steel, 0.22, 0.9, 5.2, 0.3, y, 3.2, 0.06); cb(g, m.steel, 0.22, 0.9, 5.2, -0.3, y, 3.2, 0.06);
        cb(g, m.glow, 0.2, 0.2, 4.8, 0, y, 3.2, 0.03);
        [1.4, 3.0, 4.6].forEach(z => cb(g, m.dark, 1.0, 1.1, 0.3, 0, y, z, 0.08));
        mz(0, y, 5.9);
        break;
    }
    return { group: g, muzzles, spin };
  }

  // ---------- custom (workshop) parts ----------
  let shapeGeo = null;
  function shapeGeos() {
    if (shapeGeo) return shapeGeo;
    const tri = new T.Shape(); tri.moveTo(-0.5, -0.5); tri.lineTo(0.5, -0.5); tri.lineTo(-0.5, 0.5); tri.closePath();
    const wedge = new T.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }); wedge.translate(0, 0, -0.5); wedge.rotateY(PI / 2);
    const ring = new T.Shape(); ring.absarc(0, 0, 0.5, 0, PI * 2, false);
    const hole = new T.Path(); hole.absarc(0, 0, 0.35, 0, PI * 2, true); ring.holes.push(hole);
    const tube = new T.ExtrudeGeometry(ring, { depth: 1, bevelEnabled: false, curveSegments: 18 }); tube.translate(0, 0, -0.5);
    return (shapeGeo = {
      plate: new T.BoxGeometry(1, 1, 0.15), block: new T.BoxGeometry(1, 1, 1), wedge,
      cyl: new T.CylinderGeometry(0.5, 0.5, 1, 20), tube, hex: new T.CylinderGeometry(0.5, 0.5, 1, 6),
      dome: new T.SphereGeometry(0.5, 20, 10, 0, PI * 2, 0, PI / 2), spike: new T.ConeGeometry(0.5, 1, 16),
      barrel: new T.CylinderGeometry(0.2, 0.26, 1, 12).rotateX(PI / 2)
    });
  }
  MG.buildWeaponModel = buildWeapon;
  MG.buildCustomModel = function (cp, m) {
    const g = grp(null); const sg = shapeGeos(); let ml = matList(m);
    // shapes left in bare metal show what the part is made of: chrome shines, iron is dull and dark, ceramic is pale
    const metal = MG.CATALOG[cp.material];
    if (metal && metal.look) { const k = 'metal_' + metal.id; ml = ml.slice(); ml[3] = matCache[k] || (matCache[k] = std(metal.look[0], metal.look[1], metal.look[2], { envMapIntensity: 1.3 })); }
    const muzzles = [];
    if (cp.type === 'weapon') {
      const core = grp(g); core.userData.core = true;
      cyl(core, m.dark, 0.45, 1.6, 0, 0, 0.2, 'z', 0.5, 12);
      cyl(core, m.steel, 0.17, 1.3, 0, 0, 1.55, 'z');
      cyl(core, m.glow, 0.47, 0.1, 0, 0, 0.5, 'z');
      muzzles.push(new T.Vector3(0, 0, 2.25));
    }
    cp.shapes.forEach((s, i) => {
      const mesh = new T.Mesh(sg[s.s], ml[s.c] || ml[0]);
      mesh.position.fromArray(s.p); mesh.rotation.set(s.r[0], s.r[1], s.r[2]); mesh.scale.fromArray(s.sc);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.shapeIndex = i; g.add(mesh);
      if (s.s === 'barrel' && cp.type === 'weapon') muzzles.push(new T.Vector3(0, 0, 0.5 * s.sc[2]).applyEuler(mesh.rotation).add(mesh.position));
    });
    return { group: g, muzzles };
  };
  const detRay = new T.Raycaster(), detV = new T.Vector3(), detD = new T.Vector3();
  const MOUNT_ROT = { chest: [0, 0, 0], hips: [0, 0, 0], back: [0, PI, 0], top: [-PI / 2, 0, 0], shieldL: [0, PI / 2, 0], shieldR: [0, -PI / 2, 0] };

  // ---------- decals ----------
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const decalGeo = new T.PlaneGeometry(1, 1), decalCache = {};
  MG.DECALS = {
    star: ['Star', g => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? 22 : 54; g.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } g.closePath(); g.fill(); }],
    chevron: ['Chevrons', g => { for (let k = 0; k < 3; k++) { const y = 26 + k * 30; g.beginPath(); g.moveTo(14, y + 22); g.lineTo(64, y - 8); g.lineTo(114, y + 22); g.lineTo(114, y + 38); g.lineTo(64, y + 8); g.lineTo(14, y + 38); g.closePath(); g.fill(); } }],
    bolt: ['Lightning', g => { g.beginPath(); [[78, 6], [30, 70], [58, 70], [44, 122], [100, 50], [70, 50]].forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fill(); }],
    stripes: ['Racing stripes', g => { g.fillRect(34, 4, 22, 120); g.fillRect(72, 4, 22, 120); }],
    target: ['Bullseye', g => { g.lineWidth = 12; [50, 28].forEach(r => { g.beginPath(); g.arc(64, 64, r, 0, 7); g.stroke(); }); g.beginPath(); g.arc(64, 64, 9, 0, 7); g.fill(); }],
    skull: ['Skull', g => { g.beginPath(); g.arc(64, 54, 42, 0, 7); g.fill(); g.fillRect(40, 84, 48, 30); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(46, 56, 12, 0, 7); g.arc(82, 56, 12, 0, 7); g.fill(); g.beginPath(); g.moveTo(64, 70); g.lineTo(56, 86); g.lineTo(72, 86); g.closePath(); g.fill(); [52, 64, 76].forEach(x => g.fillRect(x - 1.5, 96, 3, 18)); g.globalCompositeOperation = 'source-over'; }],
    flame: ['Flame', g => { g.beginPath(); g.moveTo(64, 4); g.bezierCurveTo(118, 50, 112, 122, 64, 122); g.bezierCurveTo(14, 122, 12, 62, 44, 40); g.bezierCurveTo(44, 62, 58, 62, 64, 4); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(64, 96, 16, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }],
    number: ['Number', (g, n) => { g.font = '900 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n === undefined ? 7 : n).padStart(2, '0'), 64, 70, 120); }]
  };
  MG.decalCanvas = function (id, color, num) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = g.strokeStyle = '#' + (color >>> 0).toString(16).padStart(6, '0'); MG.DECALS[id][1](g, num); return c;
  };
  function decalMat(id, color, num) {
    const key = id + color + '_' + (id === 'number' ? num : '');
    if (!decalCache[key]) { const t = new T.CanvasTexture(MG.decalCanvas(id, color, num)); t.encoding = T.sRGBEncoding; decalCache[key] = new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: T.DoubleSide }); }
    return decalCache[key];
  }

  // ---------- full mech ----------
  let flameGeo = null, flameMat = null, lockMat = null;
  MG.buildMech = function (lo, save, opts) {
    opts = opts || {};
    const C = MG.CATALOG;
    const m = MG.makeMats(lo.paint || 0, opts.team === undefined ? 0x35c8ff : opts.team, opts.unique, lo);
    const stats = MG.computeStats(lo, save);
    const root = grp(null);
    const legs = buildLegs(C[lo.legs], m);
    const legsWrap = grp(root); legsWrap.add(legs.group);
    const upper = grp(root);
    const torso = buildTorso(C[lo.torso], m); upper.add(torso.group);
    // super attack: where it comes out of, and the doors that open for it
    const supKind = torso.mt.sup.kind, supNode = grp(upper, torso.mt.sup.pos[0], torso.mt.sup.pos[1], torso.mt.sup.pos[2]);
    let doors = torso.doors;
    let hatchOpen = 0;
    const mt = torso.mt;
    const weapons = [];
    MG.WEAPON_SLOTS.concat('head').forEach(sl => {
      const def = MG.weaponDef(save, lo[sl]); if (!def) return;
      // a giant also carries a fifth gun on top of its head
      const left = sl.endsWith('L'), arm = sl.startsWith('arm'), head = sl === 'head';
      const base = head ? [0, mt.top[1] + 0.15, mt.top[2]] : arm ? mt.armL : mt.shL;
      const pivot = grp(upper, base[0] * (left ? 1 : -1), base[1], base[2]);
      let model;
      if (def.custom) {
        model = MG.buildCustomModel(def.custom, m);
        if (arm) { sph(pivot, m.steel, 0.5, 0, 0, 0); model.group.position.y = -0.5; model.muzzles.forEach(v => { v.y -= 0.5; }); }
        else { cyl(pivot, m.dark, 0.4, 0.5, 0, 0.15, 0, 'y', 0.55, 10); model.group.position.y = 0.7; model.muzzles.forEach(v => { v.y += 0.7; }); }
      } else model = buildWeapon(def, m, arm);
      pivot.add(model.group);
      weapons.push({ slot: sl, group: arm ? 0 : 1, def, pivot, model: model.group, muzzles: model.muzzles, spin: model.spin || null, spinV: 0, cd: 0, salvoLeft: 0, salvoT: 0, mi: 0, kick: 0 });
    });
    Object.keys(lo.mounts || {}).forEach(k => {
      const cp = MG.customById(save, lo.mounts[k]); if (!cp || cp.type !== 'armor') return;
      const side = k === 'shieldR' ? -1 : 1;
      const base = k.startsWith('shield') ? mt.shield : mt[k];
      const holder = grp(upper, base[0] * side, base[1], base[2]);
      const r = MOUNT_ROT[k]; holder.rotation.set(r[0], r[1], r[2]);
      holder.add(MG.buildCustomModel(cp, m).group);
      // armor must not bury the body's details: wherever a plate covers the cockpit glass, lights or vents,
      // the same detail is repeated on the outside of the plate
      const dets = k === 'chest' ? mt.det.front : k === 'back' ? mt.det.back : null;
      if (dets) {
        upper.remove(holder); holder.updateMatrixWorld(true);
        const sgn = k === 'chest' ? 1 : -1;
        dets.forEach(d => {
          let best = null;
          for (const dy of [0, -d[2] * 0.4, d[2] * 0.4]) {
            detRay.set(detV.set(d[3], d[4] + dy, sgn * 14), detD.set(0, 0, -sgn)); const hit = detRay.intersectObject(holder, true)[0];
            if (hit && (best === null || sgn * hit.point.z > sgn * best)) best = hit.point.z;
          }
          if (best !== null) cb(upper, m[d[0]], d[1], d[2], 0.24, d[3], d[4], best + sgn * 0.05, 0.05);
        });
        // chest armor over the launcher: give the plate its own doors, so nothing has to fly through solid armor
        if (k === 'chest') {
          const sp = torso.mt.sup.pos; detRay.set(detV.set(sp[0], sp[1], 14), detD.set(0, 0, -1)); const hit = detRay.intersectObject(holder, true)[0];
          if (hit && hit.point.z > sp[2] - 0.6) {
            supNode.position.z = hit.point.z + 0.12;
            if (supKind !== 'beam') {
              const hs = supKind === 'missile' ? 1.5 : 1, hatch = grp(upper, sp[0], sp[1], hit.point.z + 0.02); hatch.scale.setScalar(hs);
              cb(hatch, m.dark, 1.7, 1.2, 0.08, 0, 0, 0, 0.03);
              if (supKind === 'missile') cyl(hatch, m.steel, 0.36, 0.3, 0, 0, 0.1, 'z', 0.14, 16);
              else for (let i = 0; i < 6; i++) cyl(hatch, m.steel, 0.14, 0.16, (i % 3 - 1) * 0.5, (i < 3 ? 0.27 : -0.27), 0.08, 'z');
              doors = [1, -1].map(sd => { const hinge = grp(hatch, sd * 0.88, 0, 0.1); cb(hinge, m.paint2, 0.88, 1.3, 0.1, -sd * 0.44, 0, 0, 0.04); cb(hinge, m.dark, 0.07, 1.0, 0.12, -sd * 0.8, 0, 0.01, 0.02); return { hinge, s: sd, base: 0 }; });
            }
          }
        }
        upper.add(holder);
      }
    });
    // modules get a small visible unit on the back
    const flames = [], saws = [];
    stats.mods.forEach((id, i) => {
      const x = (i ? -1 : 1) * mt.thr[0];
      if (id === 'booster' || id === 'jumpjets') {
        const noz = cyl(upper, m.steel, 0.3, 0.8, x, mt.thr[1] - (id === 'jumpjets' ? 0.5 : 0), mt.thr[2] - 0.2, id === 'jumpjets' ? 'y' : 'z', 0.45);
        flameGeo = flameGeo || new T.ConeGeometry(0.4, 2.4, 10, 1, true);
        flameMat = flameMat || new T.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
        const f = new T.Mesh(flameGeo, flameMat); f.visible = false;
        if (id === 'jumpjets') { f.position.set(noz.position.x, noz.position.y - 1.6, noz.position.z); f.rotation.x = PI; }
        else { f.position.set(noz.position.x, noz.position.y, noz.position.z - 1.6); f.rotation.x = -PI / 2; }
        upper.add(f); flames.push({ mesh: f, kind: id });
      } else if (id === 'sawarm') {
        // two-jointed arm that rests curled behind the head and swings over it to cut
        const L1 = mt.top_y - mt.thr[1] + 2.3, L2 = L1 + 1.5;
        cyl(upper, m.dark, 0.6, 0.7, x, mt.thr[1] + 0.3, mt.thr[2] - 0.2, 'x');
        const base = grp(upper, x, mt.thr[1] + 0.3, mt.thr[2] - 0.2);
        cb(base, m.paint, 0.5, L1, 0.6, 0, L1 / 2, 0, 0.1); cb(base, m.steel, 0.2, L1 * 0.7, 0.2, 0.3, L1 / 2, 0.25, 0.04);
        const elbow = grp(base, 0, L1, 0); cyl(elbow, m.dark, 0.45, 0.75, 0, 0, 0, 'x');
        cb(elbow, m.paint2, 0.4, L2, 0.5, 0, L2 / 2, 0, 0.1);
        const hold = grp(elbow, 0, L2 + 0.3, 0); hold.rotation.y = 0.55; const blade = grp(hold);   // tilted so the pilot can see the disc
        cyl(blade, m.steel, 1.3, 0.1, 0, 0, 0, 'x', 1.3, 24); cyl(blade, m.dark, 0.4, 0.3, 0, 0, 0, 'x');
        for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2; const t = cb(blade, m.steel, 0.1, 0.3, 0.3, 0, Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0.03); t.rotation.x = a + 0.6; }
        saws.push({ base, elbow, blade, t: 0, ph: i * 1.7 });
      } else if (id === 'targeter') {
        // a housing on the back wearing the lock-on scope in red: an X in a circle, with a small ring and ball at the centre
        const z = mt.thr[2] - 0.25, y = mt.thr[1];
        lockMat = lockMat || new T.MeshStandardMaterial({ color: 0x300000, emissive: 0xff0a00, emissiveIntensity: 1, roughness: 0.5 });
        cyl(upper, m.dark, 0.72, 0.5, x, y, z, 'z', 0.72, 20); cyl(upper, m.steel, 0.07, 0.9, x + 0.45, y + 0.95, z + 0.1, 'y');
        const ring = (r, t) => { const o = new T.Mesh(new T.TorusGeometry(r, t, 6, 28), lockMat); o.position.set(x, y, z - 0.27); upper.add(o); };
        ring(0.6, 0.05); ring(0.2, 0.04);
        [0, 1, 2, 3].forEach(q => { const a = PI / 4 + q * PI / 2, bar = cb(upper, lockMat, 0.38, 0.09, 0.06, x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, z - 0.27, 0.02); bar.rotation.z = a; });
        sph(upper, lockMat, 0.07, x, y, z - 0.28);
      } else if (id === 'repair') {
        cb(upper, m.paint2, 0.9, 0.9, 0.6, x, mt.thr[1], mt.thr[2] - 0.2, 0.1); cb(upper, m.glow, 0.5, 0.14, 0.05, x, mt.thr[1], mt.thr[2] - 0.52, 0.02);
      } else if (id === 'shieldgen') {
        cyl(upper, m.dark, 0.5, 0.5, x, mt.thr[1], mt.thr[2] - 0.2, 'z'); sph(upper, m.glow, 0.32, x, mt.thr[1], mt.thr[2] - 0.5);
      }
    });

    // decal: the pilot's emblem, painted on the roof, the back and both flanks of the body wherever there is hull to take it
    if (lo.decal && MG.DECALS[lo.decal]) {
      const tg = torso.group, par = tg.parent, mat = decalMat(lo.decal, lo.decalColor === undefined ? 0xffffff : lo.decalColor, lo.decalNum);
      par.remove(tg); tg.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(tg), cy = (bb.min.y + bb.max.y) / 2, hgt = bb.max.y - bb.min.y, len = bb.max.z - bb.min.z, sz = clampN(Math.min(hgt, len) * 0.42, 0.8, 1.7);
      const put = (ox, oy, oz, dx, dy, dz, rx, ry, rz, size) => {
        detRay.set(detV.set(ox, oy, oz), detD.set(dx, dy, dz)); const hit = detRay.intersectObject(tg, true)[0]; if (!hit) return;
        const pl = new T.Mesh(decalGeo, mat); pl.position.copy(hit.point).addScaledVector(detD, -0.04); pl.rotation.set(rx, ry, rz); pl.scale.setScalar(size); pl.renderOrder = 1; tg.add(pl);
      };
      put(0, 30, (bb.min.z + bb.max.z) / 2 - len * 0.12, 0, -1, 0, -PI / 2, 0, PI, sz * 1.15);          // roof, reading from behind
      put(0, cy + hgt * 0.18, -20, 0, 0, 1, 0, PI, 0, sz * 0.9);                                         // back
      put(20, cy + hgt * 0.1, (bb.min.z + bb.max.z) / 2, -1, 0, 0, 0, PI / 2, 0, sz); put(-20, cy + hgt * 0.1, (bb.min.z + bb.max.z) / 2, 1, 0, 0, 0, -PI / 2, 0, sz);
      par.add(tg);
    }

    const mech = {
      root, upper, legsWrap, legs, weapons, stats, mats: m, flames, saws, sup: { kind: supKind, node: supNode },
      radius: legs.radius * (opts.giant || 1), scale: opts.giant || 1, phase: Math.random() * 6, hipY: 4.5, topY: 0, moveAmt: 0, legsYaw: 0,
      // amt: 0..1 how hard the legs are working, pitch: aim pitch in radians, legsYaw: legs heading relative to the body
      animate(dt, amt, pitch, legsYaw, fx) {
        this.moveAmt += (amt - this.moveAmt) * Math.min(1, dt * 8);
        this.phase += dt * (2.2 + 5.5 * this.moveAmt) * (this.moveAmt > 0.02 ? 1 : 0);
        const drop = legs.update(this.phase, this.moveAmt);
        this.hipY += (drop - this.hipY) * Math.min(1, dt * 20);
        legs.group.position.y = this.hipY;
        let d = legsYaw - this.legsYaw; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI;
        this.legsYaw += d * Math.min(1, dt * 6);
        legsWrap.rotation.y = this.legsYaw;
        upper.position.y = this.hipY + 0.35 + Math.sin(this.phase * 2) * 0.06 * this.moveAmt;
        upper.rotation.z = Math.sin(this.phase) * 0.025 * this.moveAmt;
        this.topY = (upper.position.y + mt.top_y) * this.scale;
        weapons.forEach(w => {
          w.kick = Math.max(0, w.kick - dt * 6);
          w.pivot.rotation.x = -pitch;
          w.model.position.z = -w.kick * (w.spin ? 0.08 : 0.35);
          if (w.spin) { w.spinV += ((w.kick > 0.3 ? 30 : 0) - w.spinV) * Math.min(1, dt * 5); w.spin.rotation.z += w.spinV * dt; }
        });
        hatchOpen += ((fx && fx.hatch ? 1 : 0) - hatchOpen) * Math.min(1, dt * 9);
        doors.forEach(d => { d.hinge.rotation.y = d.s * (d.base + hatchOpen * 1.9); });
        saws.forEach(sw => {
          sw.t += ((fx && fx.saw ? 1 : 0) - sw.t) * Math.min(1, dt * 7); sw.ph += dt * 9;
          // folded down behind the back at rest, whipped over the head to strike
          sw.base.rotation.x = -0.9 + 1.45 * sw.t - pitch * 0.5 * sw.t;
          sw.elbow.rotation.x = -2.2 + 3.8 * sw.t + Math.sin(sw.ph) * 0.22 * sw.t;
          sw.blade.rotation.x += dt * (5 + 38 * sw.t);
        });
        flames.forEach(f => {
          const on = fx && (f.kind === 'booster' ? fx.boost : fx.jump);
          f.mesh.visible = !!on;
          if (on) f.mesh.scale.set(1, 0.8 + Math.random() * 0.5, 1);
        });
      }
    };
    if (opts.giant) root.scale.setScalar(opts.giant);
    mech.animate(0.016, 0, 0, 0);
    mech.hipY = legs.update(mech.phase, 0); mech.animate(0.016, 0, 0, 0);
    return mech;
  };

  MG.disposeGroup = function (g) { if (g && g.parent) g.parent.remove(g); };
})(window.MG);
