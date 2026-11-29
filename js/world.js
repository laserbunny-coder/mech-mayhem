// Mech Mayhem: renderer, city arena and effects
(function (MG) {
  'use strict';
  const T = THREE;

  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }

  // ---------- engine ----------
  MG.Engine = {
    init(canvas) {
      const touch = matchMedia('(pointer: coarse)').matches;
      this.touch = touch;
      const r = new T.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2));
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.LinearToneMapping; r.toneMappingExposure = 1.0;
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      this.renderer = r;
      this.skyTex = canvasTex(16, 512, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#2f6fc4'); gr.addColorStop(0.35, '#6aa5de'); gr.addColorStop(0.5, '#cfe2ee'); gr.addColorStop(0.53, '#aeb8ba'); gr.addColorStop(1, '#5d6468');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      });
      // reflections for the metal: bake the sky into an environment map
      const pm = new T.PMREMGenerator(r);
      const es = new T.Scene(); es.add(this.makeSky());
      const sunBall = new T.Mesh(new T.SphereGeometry(40, 12, 8), new T.MeshBasicMaterial({ color: 0xfff4d8 })); sunBall.position.set(200, 300, 120); es.add(sunBall);
      this.env = pm.fromScene(es, 0.02).texture; pm.dispose();
      this.resize();
      return r;
    },
    makeSky() {
      return new T.Mesh(new T.SphereGeometry(900, 24, 16), new T.MeshBasicMaterial({ map: this.skyTex, side: T.BackSide, fog: false, depthWrite: false }));
    },
    resize() {
      const c = this.renderer.domElement; const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h, false); this.w = w; this.h = h;
    }
  };

  // ---------- city ----------
  const PITCH = 90, BLOCK = 56, N = 5;
  MG.ARENA = { half: N * PITCH / 2 + 14, pitch: PITCH };

  // Facade textures. Each kind is a different way of putting windows in a wall, so buildings read as different types.
  function facadeTex(kind, pal, seed) {
    const rnd = rng(seed); const wall = pal[0], glass = pal[1], lit = pal[2];
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = wall; g.fillRect(0, 0, w, h);
      const pane = (x, y, pw, ph) => {
        g.globalAlpha = 0.78 + rnd() * 0.22; g.fillStyle = rnd() > 0.87 ? lit : glass; g.fillRect(x, y, pw, ph);
        g.globalAlpha = 0.16; g.fillStyle = '#ffffff'; g.fillRect(x, y, pw, Math.min(5, ph / 4)); g.globalAlpha = 1;
      };
      if (kind === 'grid') { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) pane(x * 64 + 5, y * 64 + 9, 54, 44); }
      else if (kind === 'mirror') {
        // curtain wall: almost all glass, hairline joints
        g.fillStyle = glass; g.fillRect(0, 0, w, h);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { g.globalAlpha = rnd() * 0.16; g.fillStyle = rnd() > 0.5 ? '#ffffff' : '#000000'; g.fillRect(x * 64, y * 32, 64, 32); }
        g.globalAlpha = 0.55; g.fillStyle = wall; for (let i = 0; i < 8; i++) g.fillRect(0, i * 32, w, 2); for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 2, h); g.globalAlpha = 1;
      } else if (kind === 'ribbon') {
        // long strips of window between solid bands
        for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) pane(x * 32 + 1, y * 64 + 14, 30, 30);
        g.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < 4; y++) g.fillRect(0, y * 64 + 46, w, 3);
      } else if (kind === 'punched') {
        // masonry with small separate windows
        g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 1;
        for (let y = 0; y < h; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 8 % 2) * 8; x < w; x += 16) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 8); g.stroke(); } }
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          pane(x * 64 + 20, y * 64 + 14, 24, 34);
          g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x * 64 + 17, y * 64 + 48, 30, 4);
          g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x * 64 + 31, y * 64 + 14, 2, 34);
        }
      } else if (kind === 'fins') {
        // dark glass behind bright vertical fins
        g.fillStyle = glass; g.fillRect(0, 0, w, h);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) if (rnd() > 0.85) { g.globalAlpha = 0.5; g.fillStyle = lit; g.fillRect(x * 32 + 8, y * 64 + 6, 24, 52); g.globalAlpha = 1; }
        g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < 4; y++) g.fillRect(0, y * 64, w, 4);
        g.fillStyle = wall; for (let x = 0; x < 8; x++) g.fillRect(x * 32, 0, 8, h);
      } else {
        // parking deck: open dark levels between concrete rails
        for (let y = 0; y < 4; y++) { g.fillStyle = '#15181b'; g.fillRect(0, y * 64 + 6, w, 34); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y * 64 + 40, w, 4); g.fillStyle = wall; g.fillRect(0, y * 64 + 6, 14, 34); g.fillRect(128, y * 64 + 6, 14, 34); }
      }
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  // Made-up brands for the city's signs.
  const SIGNS = [['NOVA COLA', '#c81e2b', '#ffffff'], ['KITE AIR', '#0d5fd1', '#ffffff'], ['HEXA BANK', '#0f2d24', '#7df0b2'], ['ORBIT NOODLES', '#ffb020', '#1c1300'], ['ZIP MOTORS', '#111418', '#ff5a48'],
    ['LUMEN', '#f4f1e6', '#16181c'], ['PIXEL MART', '#7a2bd0', '#ffe14a'], ['TANUKI TEA', '#1f7a4a', '#fdf3d0'], ['ARC HOTEL', '#16181c', '#ffd27a'], ['VOLT GYM', '#e8e11a', '#101010'], ['HALCYON', '#0e7c86', '#ffffff'], ['BRIGHT 24', '#ff6a1a', '#ffffff']];
  function signTex(i, vertical) {
    const sg = SIGNS[i % SIGNS.length];
    return canvasTex(vertical ? 128 : 512, vertical ? 512 : 128, (g, w, h) => {
      g.fillStyle = sg[1]; g.fillRect(0, 0, w, h);
      g.strokeStyle = sg[2]; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14);
      g.fillStyle = sg[2]; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (vertical) {
        const txt = sg[0].replace(' ', ''), sz = Math.min(84, (h - 40) / txt.length);
        g.font = '900 ' + sz + 'px "Arial Black", Impact, "Segoe UI", sans-serif';
        for (let k = 0; k < txt.length; k++) g.fillText(txt[k], w / 2, 26 + sz * (k + 0.5) + (h - 52 - sz * txt.length) / 2);
      } else {
        let sz = 78; g.font = '900 ' + sz + 'px "Arial Black", Impact, "Segoe UI", sans-serif';
        while (g.measureText(sg[0]).width > w - 50 && sz > 20) { sz -= 4; g.font = '900 ' + sz + 'px "Arial Black", Impact, "Segoe UI", sans-serif'; }
        g.fillText(sg[0], w / 2, h / 2 + 4);
      }
    });
  }
  function boxWorldUV(w, h, d, tile) {
    const g = new T.BoxGeometry(w, h, d); const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * Math.max(1, Math.round(dims[f][0] / tile)), uv.getY(k) * Math.max(1, Math.round(dims[f][1] / tile)));
    }
    return g;
  }

  MG.buildCity = function (scene, engine, map) {
    // three places to fight: the city, the flight deck of an aircraft carrier, and the back of a starship
    const carrier = map === 'carrier', ship = map === 'ship', deck = carrier || ship, halfX = carrier ? 64 : ship ? 78 : MG.ARENA.half;
    const rnd = rng(20261127);
    const colliders = [];
    const half = MG.ARENA.half;
    scene.background = new T.Color(ship ? 0x04060b : 0xbcd4e6);
    scene.fog = ship ? new T.Fog(0x04060b, 500, 2600) : carrier ? new T.Fog(0xc9dcea, 320, 1500) : new T.Fog(0xc3d6e4, 220, 760);
    scene.environment = engine.env;
    const pulses = [];
    if (!ship) scene.add(engine.makeSky());
    else {
      // deep space: stars all round, a ringed planet off the port side and a small moon
      const sp = new Float32Array(2400 * 3);
      for (let i = 0; i < 2400; i++) { const a = rnd() * Math.PI * 2, y = rnd() * 2 - 1, r = Math.sqrt(1 - y * y); sp[i * 3] = Math.cos(a) * r * 1700; sp[i * 3 + 1] = y * 1700; sp[i * 3 + 2] = Math.sin(a) * r * 1700; }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
      scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 3.2, sizeAttenuation: false, fog: false })));
      const planetTex = canvasTex(256, 128, (g, w) => { for (let y = 0; y < 128; y++) { const v = 0.5 + 0.5 * Math.sin(y * 0.19) * Math.sin(y * 0.07 + 1); g.fillStyle = 'rgb(' + Math.round(190 + 50 * v) + ',' + Math.round(130 + 50 * v) + ',' + Math.round(90 + 30 * v) + ')'; g.fillRect(0, y, w, 1); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(120,70,50,0.25)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * 128, 8 + rnd() * 26, 2 + rnd() * 4, 0, 0, 7); g.fill(); } });
      const planet = new T.Mesh(new T.SphereGeometry(420, 40, 24), new T.MeshBasicMaterial({ map: planetTex, fog: false })); planet.position.set(-1150, 260, -700); planet.rotation.z = 0.3; scene.add(planet);
      const ring = new T.Mesh(new T.RingGeometry(520, 760, 64), new T.MeshBasicMaterial({ color: 0xd9c2a0, transparent: true, opacity: 0.45, side: T.DoubleSide, fog: false })); ring.position.copy(planet.position); ring.rotation.set(1.25, 0.2, 0); scene.add(ring);
      const moon = new T.Mesh(new T.SphereGeometry(60, 20, 14), new T.MeshBasicMaterial({ color: 0xaab4c0, fog: false })); moon.position.set(900, 520, 600); scene.add(moon);
    }

    const hemi = new T.HemisphereLight(ship ? 0xb8c8ff : 0xcfe4ff, ship ? 0x3a3f55 : 0x6f6a5e, ship ? 0.75 : 0.6); scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff1d6, 1.35);
    sun.castShadow = true; const sz = engine.touch ? 1024 : 2048; sun.shadow.mapSize.set(sz, sz);
    const sc = sun.shadow.camera; sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 10; sc.far = 520; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
    scene.add(sun); scene.add(sun.target);
    const sunOffset = new T.Vector3(110, 210, 70);

    // ground: one painted texture for roads, pavements, parks and the plaza
    const parks = new Set(['0,3', '3,0', '4,2', '1,4']);
    // the flight deck of the carrier: dark non-slip deck, landing lines, catapult tracks and lift outlines
    const drawDeck = (g, w) => {
      const kx = w / (halfX * 2 + 10), kz = w / (half * 2 + 10), X = x => w / 2 + x * kx, Z = z => w / 2 + z * kz;
      g.fillStyle = '#34383d'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 12000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)'; g.fillRect(rnd() * w, rnd() * w, 5, 2); }
      // tyre marks where aircraft land
      g.strokeStyle = 'rgba(0,0,0,0.22)'; for (let i = 0; i < 70; i++) { const x = X(-22 + (rnd() - 0.5) * 26), z = Z(40 + rnd() * 150); g.lineWidth = 4 + rnd() * 6; g.beginPath(); g.moveTo(x, z); g.lineTo(x + (rnd() - 0.5) * 20, z + 60 + rnd() * 120); g.stroke(); }
      const line = (x0, z0, x1, z1, col, lw, dash) => { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash || []); g.beginPath(); g.moveTo(X(x0), Z(z0)); g.lineTo(X(x1), Z(z1)); g.stroke(); g.setLineDash([]); };
      // deck edge, landing strip and its centre line
      [-1, 1].forEach(sd => line(sd * (halfX - 3), -half, sd * (halfX - 3), half, '#d8b21c', 10));
      line(-46, 235, -30, -40, '#e9e6da', 9); line(2, 235, 18, -40, '#e9e6da', 9); line(-22, 235, -6, -40, '#e9e6da', 6, [50, 36]); line(-22, 235, -6, -40, '#d8b21c', 2);
      // catapult tracks at the bow
      [[-24, -30], [10, -18], [34, -40]].forEach(c => { line(c[0], c[1], c[0] + (c[0] < 0 ? 6 : -4), -232, '#17191c', 12); line(c[0], c[1], c[0] + (c[0] < 0 ? 6 : -4), -232, '#6f747a', 2); });
      // lift outlines
      [[44, 70, 30, 40], [-46, -90, 28, 38], [44, 170, 30, 36]].forEach(e => { g.strokeStyle = '#d8b21c'; g.lineWidth = 6; g.setLineDash([26, 18]); g.strokeRect(X(e[0] - e[2] / 2), Z(e[1] - e[3] / 2), e[2] * kx, e[3] * kz); g.setLineDash([]); });
      // helicopter spot and the ship's number
      g.strokeStyle = '#e9e6da'; g.lineWidth = 7; g.beginPath(); g.ellipse(X(-38), Z(120), 14 * kx, 14 * kz, 0, 0, 7); g.stroke();
      g.save(); g.translate(X(0), Z(150)); g.scale(kx / kz, 1); g.fillStyle = '#e9e6da'; g.font = '700 ' + Math.round(20 * kz) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('88', 0, 0); g.restore();
    };
    const drawCity = (g, w) => {
      const span = N * PITCH + 120, k = w / span, o = w / 2;
      g.fillStyle = '#3c4046'; g.fillRect(0, 0, w, w);
      // speckle so the asphalt is not flat
      for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)'; g.fillRect(rnd() * w, rnd() * w, 3, 3); }
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const cx = (i - 2) * PITCH, cz = (j - 2) * PITCH, s = BLOCK + 8;
        const x = o + (cx - s / 2) * k, y = o + (cz - s / 2) * k, ss = s * k;
        const plaza = i === 2 && j === 2;
        g.fillStyle = plaza ? '#9a9588' : parks.has(i + ',' + j) ? '#5d8f43' : '#8b8d8c';
        g.fillRect(x, y, ss, ss);
        if (plaza) {
          g.strokeStyle = '#c9c2ae'; g.lineWidth = 3;
          for (let r = 20; r < ss / 2; r += 26) { g.beginPath(); g.arc(x + ss / 2, y + ss / 2, r, 0, 7); g.stroke(); }
        } else if (parks.has(i + ',' + j)) {
          g.fillStyle = '#6fa350'; for (let n = 0; n < 60; n++) { g.beginPath(); g.arc(x + rnd() * ss, y + rnd() * ss, 4 + rnd() * 9, 0, 7); g.fill(); }
          g.strokeStyle = '#b9b3a2'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, ss - 6, ss - 6);
        } else {
          g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 1;
          for (let n = 1; n < 8; n++) { g.beginPath(); g.moveTo(x + n * ss / 8, y); g.lineTo(x + n * ss / 8, y + ss); g.moveTo(x, y + n * ss / 8); g.lineTo(x + ss, y + n * ss / 8); g.stroke(); }
        }
      }
      // lane markings along each street
      g.strokeStyle = '#e9e4cf'; g.lineWidth = 2; g.setLineDash([14, 14]);
      for (let i = 0; i <= N; i++) {
        const p = o + (i - N / 2) * PITCH * k;
        g.beginPath(); g.moveTo(p, o - N * PITCH / 2 * k); g.lineTo(p, o + N * PITCH / 2 * k); g.stroke();
        g.beginPath(); g.moveTo(o - N * PITCH / 2 * k, p); g.lineTo(o + N * PITCH / 2 * k, p); g.stroke();
      }
      g.setLineDash([]);
    };
    // the starship's hull: dark plating, panel seams and strips of running lights
    const drawShip = (g, w) => {
      const kx = w / (halfX * 2 + 10), kz = w / (half * 2 + 10), X = x => w / 2 + x * kx, Z = z => w / 2 + z * kz;
      g.fillStyle = '#2a2e36'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)'; g.fillRect(rnd() * w, rnd() * w, 6, 2); }
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3;
      for (let x = -halfX; x <= halfX; x += 13) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), w); g.stroke(); }
      for (let z = -half; z <= half; z += 21) { g.beginPath(); g.moveTo(0, Z(z)); g.lineTo(w, Z(z)); g.stroke(); }
      for (let i = 0; i < 70; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(70,80,96,0.5)' : 'rgba(20,22,28,0.5)'; g.fillRect(X(-halfX + Math.floor(rnd() * 12) * 13), Z(-half + Math.floor(rnd() * 22) * 21), 13 * kx, 21 * kz); }
      // running lights down the three lanes and across at every beacon line
      g.fillStyle = '#39e6ff'; [-40, 0, 40].forEach(x => { for (let z = -half + 8; z < half - 8; z += 14) g.fillRect(X(x) - 3, Z(z), 6, 7 * kz); });
      g.fillStyle = '#ffb428'; [-168, -84, 0, 84, 168].forEach(z => g.fillRect(X(-halfX + 6), Z(z) - 3, (halfX * 2 - 12) * kx, 6));
      g.strokeStyle = '#ffb428'; g.lineWidth = 8; g.strokeRect(X(-halfX) + 6, Z(-half) + 6, halfX * 2 * kx - 12, half * 2 * kz - 12);
    };
    const gt = canvasTex(2048, 2048, carrier ? drawDeck : ship ? drawShip : drawCity);
    gt.anisotropy = engine.renderer.capabilities.getMaxAnisotropy();
    const span = N * PITCH + 120;
    const ground = new T.Mesh(deck ? new T.PlaneGeometry(halfX * 2 + 10, half * 2 + 10) : new T.PlaneGeometry(span, span), new T.MeshStandardMaterial({ map: gt, roughness: ship ? 0.6 : 0.92, metalness: ship ? 0.35 : 0.02 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const outer = new T.Mesh(new T.PlaneGeometry(4000, 4000), carrier ? new T.MeshStandardMaterial({ color: 0x1d5a86, roughness: 0.28, metalness: 0.35, envMapIntensity: 1.4 }) : new T.MeshStandardMaterial({ color: 0x565b5e, roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = carrier ? -24 : -0.15; if (!ship) scene.add(outer);
    if (ship) {
      // the ship itself: a long armoured body, a wedge of a bow and four glowing engines at the stern
      const hullM = new T.MeshStandardMaterial({ color: 0x3b4350, roughness: 0.55, metalness: 0.55 }), glowM = new T.MeshBasicMaterial({ color: 0x59d8ff, fog: false });
      const body = new T.Mesh(new T.BoxGeometry(halfX * 2 + 9.6, 30, half * 2 + 9.6), hullM); body.position.y = -15.05; scene.add(body);
      const belly = new T.Mesh(new T.BoxGeometry(halfX * 1.3, 40, half * 1.7), hullM); belly.position.y = -48; scene.add(belly);
      const bow = new T.Mesh(new T.CylinderGeometry(halfX * 0.98, halfX * 0.98, 30, 3), hullM); bow.rotation.y = Math.PI; bow.scale.z = 2.2; bow.position.set(0, -15.05, -half - halfX * 1.05); scene.add(bow);
      [[-48, -8], [48, -8], [-22, -42], [22, -42]].forEach(e => { const n = new T.Mesh(new T.CylinderGeometry(15, 18, 40, 14), hullM); n.rotation.x = Math.PI / 2; n.position.set(e[0], e[1] - 10, half + 22); scene.add(n); const f = new T.Mesh(new T.CylinderGeometry(12, 3, 70, 14, 1, true), new T.MeshBasicMaterial({ color: 0x59d8ff, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); f.rotation.x = Math.PI / 2; f.position.set(e[0], e[1] - 10, half + 76); scene.add(f); const d = new T.Mesh(new T.CircleGeometry(12, 14), glowM); d.position.set(e[0], e[1] - 10, half + 42.2); scene.add(d); });
    }
    if (carrier) {
      // the ship under the deck
      const hullM = new T.MeshStandardMaterial({ color: 0x5c6369, roughness: 0.7, metalness: 0.3 });
      const hull = new T.Mesh(new T.BoxGeometry(halfX * 2 + 9.6, 5, half * 2 + 9.6), hullM); hull.position.y = -2.55; scene.add(hull);
      const keel = new T.Mesh(new T.BoxGeometry(halfX * 1.5, 22, half * 2 - 20), hullM); keel.position.y = -14; scene.add(keel);
      const bow = new T.Mesh(new T.CylinderGeometry(halfX * 0.75, halfX * 0.55, 22, 3), hullM); bow.rotation.y = Math.PI; bow.scale.z = 1.6; bow.position.set(0, -14, -half - 2); scene.add(bow);
    }

    // ---------- buildings ----------
    const P = {
      steel: ['#2d3f52', '#6fb6d8', '#fff2c4'], slate: ['#3a4046', '#93a9b5', '#ffe9b0'], teal: ['#274a55', '#58c7c2', '#fff6d0'],
      blueGlass: ['#16304f', '#3f86cf', '#e8f4ff'], bronze: ['#3d2c16', '#b98a4a', '#fff0c0'], emerald: ['#0f3a34', '#2f9d8a', '#eafff6'],
      white: ['#dcdcd6', '#2c3f52', '#ffe9b0'], sand: ['#c8b48f', '#2f5560', '#fff2c4'],
      brick: ['#8a4a3a', '#26323c', '#ffd98a'], stone: ['#b9ad94', '#2b3640', '#ffe2a0'], ash: ['#6c6f73', '#1f2a33', '#ffdf9a'], cream: ['#d9c9a8', '#33414c', '#ffe2a0'],
      graphite: ['#c9ced3', '#161c23', '#bfe4ff'], copper: ['#c9763a', '#1a1f26', '#ffe9c0'], deck: ['#a9a69c', '#15181b', '#ffffff']
    };
    let seedN = 5;
    const style = (kind, pal, tile, metal, rough) => ({ kind, tile, mat: new T.MeshStandardMaterial({ map: facadeTex(kind, P[pal], (seedN += 13)), metalness: metal, roughness: rough, envMapIntensity: 1.1 }) });
    const ST = {
      grid: [style('grid', 'steel', 11, 0.55, 0.22), style('grid', 'slate', 11, 0.55, 0.22), style('grid', 'teal', 11, 0.55, 0.22)],
      mirror: [style('mirror', 'blueGlass', 16, 0.9, 0.07), style('mirror', 'bronze', 16, 0.9, 0.09), style('mirror', 'emerald', 16, 0.9, 0.07)],
      ribbon: [style('ribbon', 'white', 13, 0.15, 0.55), style('ribbon', 'sand', 13, 0.15, 0.6)],
      punched: [style('punched', 'brick', 9, 0, 0.9), style('punched', 'stone', 9, 0, 0.85), style('punched', 'ash', 9, 0, 0.85), style('punched', 'cream', 9, 0, 0.85)],
      fins: [style('fins', 'graphite', 10, 0.5, 0.3), style('fins', 'copper', 10, 0.6, 0.3)],
      garage: [style('garage', 'deck', 12, 0, 0.95)]
    };
    const pickOf = arr => arr[Math.floor(rnd() * arr.length)];
    const pickStyle = (...kinds) => pickOf(ST[pickOf(kinds)]);
    const roofMat = new T.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.9 });
    const concrete = new T.MeshStandardMaterial({ color: 0xa8a59c, roughness: 0.85 });
    const slabMat = new T.MeshStandardMaterial({ color: 0x8b8b88, roughness: 0.95 });
    const podium = new T.MeshStandardMaterial({ color: 0x6f7377, roughness: 0.8 });
    const darkMat = new T.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7, metalness: 0.4 });
    const awnings = [0xb3261e, 0x1f6f4a, 0x1d4f9c, 0xd08a12].map(c => new T.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    const mesh = (geo, mat, x, y, z, shadow) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!shadow; m.receiveShadow = true;
      // parts of a building hang off its own group, so the whole thing can lean and fall as one
      if (cur) { m.position.x -= cur.cx; m.position.z -= cur.cz; cur.group.add(m); } else scene.add(m);
      return m;
    };
    let cur = null; const buildings = [];
    function build(fn, cx, cz, w, d) {
      cur = { cx, cz, w, d, group: new T.Group(), cols: [], state: 0, t: 0 }; cur.group.position.set(cx, 0, cz); scene.add(cur.group);
      fn(cx, cz, w, d);
      cur.h = Math.max.apply(null, cur.cols.map(c => c.h)); cur.hp = cur.maxHp = 1500 + cur.h * 10;
      buildings.push(cur); cur = null;
    }
    // one storey-textured box; y0 is where it starts, so tiers can be stacked
    function block(cx, cz, w, d, y0, h, st, collide) {
      mesh(boxWorldUV(w, h, d, st.tile), st.mat, cx, y0 + h / 2, cz, collide);
      mesh(new T.BoxGeometry(w + 1.0, 1.2, d + 1.0), roofMat, cx, y0 + h + 0.6, cz, false);
      // plain concrete footing, so the underside is bare slab when the building tips over
      if (y0 === 0) mesh(new T.BoxGeometry(w + 0.3, 0.6, d + 0.3), slabMat, cx, 0.05, cz, false);
      if (collide) { const c = { minX: cx - w / 2 - 0.8, maxX: cx + w / 2 + 0.8, minZ: cz - d / 2 - 0.8, maxZ: cz + d / 2 + 0.8, h: y0 + h + 1.2, b: cur }; colliders.push(c); if (cur) cur.cols.push(c); }
    }
    function roofClutter(cx, cz, w, d, y, n) {
      for (let i = 0; i < n; i++) { const bw = 2.5 + rnd() * 5, bh = 1.5 + rnd() * 4; mesh(new T.BoxGeometry(bw, bh, bw), roofMat, cx + (rnd() - 0.5) * Math.max(1, w - bw - 3), y + bh / 2, cz + (rnd() - 0.5) * Math.max(1, d - bw - 3), true); }
    }
    // signs
    const signH = [], signV = [];
    for (let i = 0; i < SIGNS.length; i++) { signH.push(new T.MeshBasicMaterial({ map: signTex(i, false) })); signV.push(new T.MeshBasicMaterial({ map: signTex(i, true) })); }
    let signCount = 0;
    const FACE = [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]];
    function billboard(cx, cz, y, w, d) {
      const f = pickOf(FACE), pw = Math.min(16, (f[0] ? d : w) - 3), ph = pw * 0.3, m = signH[signCount++ % signH.length];
      const x = cx + f[0] * (w / 2 - 1.2), z = cz + f[1] * (d / 2 - 1.2);
      const panel = mesh(new T.BoxGeometry(pw, ph, 0.5), [darkMat, darkMat, darkMat, darkMat, m, darkMat], x, y + 2.6 + ph / 2, z, true); panel.rotation.y = f[2];
      for (const sgn of [-1, 1]) { const leg = mesh(new T.BoxGeometry(0.35, 2.8, 0.35), darkMat, x + (f[0] ? 0 : sgn * pw * 0.35), y + 1.4, z + (f[0] ? sgn * pw * 0.35 : 0), false); leg.rotation.y = f[2]; }
    }
    function banner(cx, cz, y, w, d) {
      const f = pickOf(FACE), pw = Math.min(15, (f[0] ? d : w) * 0.6), ph = pw * 0.25;
      const panel = mesh(new T.BoxGeometry(pw, ph, 0.5), [darkMat, darkMat, darkMat, darkMat, signH[signCount++ % signH.length], darkMat], cx + f[0] * (w / 2 + 0.5), y, cz + f[1] * (d / 2 + 0.5), false); panel.rotation.y = f[2];
    }
    function blade(cx, cz, y, w, d, hgt) {
      // vertical sign standing out from a corner of the wall, readable from both directions along the street
      const f = pickOf(FACE), side = rnd() > 0.5 ? 1 : -1, m = signV[signCount++ % signV.length];
      const x = cx + f[0] * (w / 2 + 2.1) + (f[0] ? 0 : side * (w / 2 - 2)), z = cz + f[1] * (d / 2 + 2.1) + (f[1] ? 0 : side * (d / 2 - 2));
      const b = mesh(new T.BoxGeometry(0.5, hgt, hgt * 0.25), [m, m, darkMat, darkMat, darkMat, darkMat], x, y, z, true); b.rotation.y = f[2] + Math.PI / 2;
      const arm = mesh(new T.BoxGeometry(0.3, 0.3, 2.4), darkMat, x - f[0] * 1.2, y + hgt * 0.3, z - f[1] * 1.2, false); arm.rotation.y = f[2];
    }
    // building types
    function skyscraper(cx, cz, w, d) {
      // stepped tower with a spire: three tiers, each narrower than the one below
      const st = pickStyle('mirror', 'fins', 'grid'), H = 115 + rnd() * 65, h1 = H * (0.42 + rnd() * 0.12), h2 = H * 0.3;
      mesh(new T.BoxGeometry(w + 1.6, 3.4, d + 1.6), podium, cx, 1.7, cz, false);
      block(cx, cz, w, d, 0, h1, st, true); block(cx, cz, w * 0.74, d * 0.74, h1, h2, st, true); block(cx, cz, w * 0.48, d * 0.48, h1 + h2, H - h1 - h2, st, true);
      mesh(new T.CylinderGeometry(0.2, 1.2, 26, 6), roofMat, cx, H + 14, cz, false);
      mesh(new T.BoxGeometry(w * 0.3, 3, d * 0.3), roofMat, cx, H + 2.4, cz, false);
      if (rnd() > 0.5) banner(cx, cz, 9, w, d);
    }
    function glassTower(cx, cz, w, d) {
      const st = pickStyle('grid', 'mirror', 'fins', 'grid'), h = 45 + rnd() * 70;
      mesh(new T.BoxGeometry(w + 1.6, 3.4, d + 1.6), podium, cx, 1.7, cz, false);
      block(cx, cz, w, d, 0, h, st, true);
      if (rnd() > 0.55) { block(cx, cz, w * 0.6, d * 0.6, h, 6 + rnd() * 8, st, true); } else roofClutter(cx, cz, w, d, h + 1.2, 1 + Math.floor(rnd() * 3));
      if (rnd() > 0.6) mesh(new T.CylinderGeometry(0.25, 0.4, 16, 6), roofMat, cx + w * 0.2, h + 9, cz - d * 0.2, false);
      const v = rnd(); if (v < 0.3) blade(cx, cz, 22 + rnd() * 10, w, d, 14); else if (v < 0.5) banner(cx, cz, 9, w, d);
    }
    function officeSlab(cx, cz, w, d) {
      const st = pickStyle('ribbon'), h = 26 + rnd() * 42;
      block(cx, cz, w, d, 0, h, st, true); roofClutter(cx, cz, w, d, h + 1.2, 2 + Math.floor(rnd() * 2));
      if (rnd() < 0.45) billboard(cx, cz, h + 1.2, w, d); else if (rnd() < 0.4) banner(cx, cz, 8.5, w, d);
    }
    function apartment(cx, cz, w, d) {
      const st = pickStyle('punched'), h = 22 + rnd() * 36;
      block(cx, cz, w, d, 0, h, st, true);
      mesh(new T.BoxGeometry(w + 2.2, 1.0, d + 2.2), concrete, cx, h - 0.2, cz, false);
      // water tank on stilts
      const tx = cx + (rnd() - 0.5) * (w - 8), tz = cz + (rnd() - 0.5) * (d - 8);
      mesh(new T.CylinderGeometry(1.8, 1.8, 3.4, 10), new T.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.9 }), tx, h + 5.2, tz, true);
      mesh(new T.ConeGeometry(2.0, 1.2, 10), roofMat, tx, h + 7.5, tz, false);
      for (const o of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(new T.BoxGeometry(0.25, 2.4, 0.25), darkMat, tx + o[0] * 1.2, h + 2.4, tz + o[1] * 1.2, false);
      if (rnd() < 0.35) blade(cx, cz, 12 + rnd() * 5, w, d, 9);
    }
    function shop(cx, cz, w, d) {
      // low storefront with an awning and usually a billboard on the roof
      const st = pickStyle('punched', 'ribbon'), h = 9 + rnd() * 8;
      block(cx, cz, w, d, 0, h, st, true);
      mesh(new T.BoxGeometry(w + 3.2, 0.5, d + 3.2), pickOf(awnings), cx, 4.6, cz, false);
      mesh(new T.BoxGeometry(w + 0.6, 4.2, d + 0.6), darkMat, cx, 2.1, cz, false);
      if (rnd() < 0.8) billboard(cx, cz, h + 1.2, w, d); else roofClutter(cx, cz, w, d, h + 1.2, 2);
      if (rnd() < 0.5) banner(cx, cz, 6.6, w, d);
    }
    function garage(cx, cz, w, d) {
      const h = 14 + rnd() * 8; block(cx, cz, w, d, 0, h, ST.garage[0], true);
      mesh(new T.BoxGeometry(4, 3.5, 4), concrete, cx + w / 2 - 3, h + 2.9, cz + d / 2 - 3, true);
      if (rnd() < 0.6) blade(cx, cz, h * 0.6, w, d, 8);
    }
    const treeSpots = [];
    let blockN = 0;
    if (!deck) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const cx = (i - 2) * PITCH, cz = (j - 2) * PITCH;
      if (i === 2 && j === 2) continue;
      if (parks.has(i + ',' + j)) {
        for (let n = 0; n < 16; n++) treeSpots.push([cx + (rnd() - 0.5) * (BLOCK - 4), cz + (rnd() - 0.5) * (BLOCK - 4), 0.8 + rnd() * 0.7]);
        continue;
      }
      const v = rnd(); blockN++;
      if (v < 0.3 || blockN % 6 === 1) {
        const w = BLOCK - 8 - rnd() * 10, d = BLOCK - 8 - rnd() * 10;
        if (rnd() < 0.7 || blockN % 6 === 1) build(skyscraper, cx, cz, w, d); else build(glassTower, cx, cz, w, d);
      } else if (v < 0.62) {
        const horiz = rnd() > 0.5, a = 22 + rnd() * 6;
        for (const sd of [-1, 1]) build(pickOf([glassTower, officeSlab, officeSlab, apartment]), cx + (horiz ? sd * 15 : 0), cz + (horiz ? 0 : sd * 15), horiz ? a : BLOCK - 4, horiz ? BLOCK - 4 : a);
      } else {
        for (const sx of [-1, 1]) for (const sz2 of [-1, 1]) if (rnd() > 0.1) build(pickOf([apartment, apartment, shop, shop, garage, glassTower, officeSlab]), cx + sx * 15, cz + sz2 * 15, 20 + rnd() * 5, 20 + rnd() * 5);
      }
    }
    // far towers reuse the same looks without the extras
    function tower(cx, cz, w, d, h) {
      const st = pickStyle('grid', 'mirror', 'fins', 'ribbon', 'punched');
      mesh(boxWorldUV(w, h, d, st.tile), st.mat, cx, h / 2, cz, false);
      if (rnd() > 0.5) mesh(boxWorldUV(w * 0.6, h * 0.25, d * 0.6, st.tile), st.mat, cx, h * 1.125, cz, false);
    }
    // distant skyline outside the walls, just for depth
    if (!deck) for (let n = 0; n < 46; n++) {
      const a = n / 46 * Math.PI * 2 + rnd() * 0.1, r = half + 70 + rnd() * 200;
      tower(Math.cos(a) * r, Math.sin(a) * r, 30 + rnd() * 30, 30 + rnd() * 30, 50 + rnd() * 170, false);
    }

    // low cover: barriers in the plaza and on the streets
    const barrierMat = new T.MeshStandardMaterial({ color: 0xb9b4a6, roughness: 0.8 });
    const stripe = new T.MeshStandardMaterial({ color: 0xe0a316, roughness: 0.6 });
    function barrier(x, z, w, d, h) {
      const b = new T.Mesh(new T.BoxGeometry(w, h, d), barrierMat); b.position.set(x, h / 2, z); b.castShadow = true; b.receiveShadow = true; scene.add(b);
      const s = new T.Mesh(new T.BoxGeometry(w + 0.1, 0.5, d + 0.1), stripe); s.position.set(x, h - 0.6, z); scene.add(s);
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h });
    }
    if (!deck) {
    [[-16, -14, 12, 3], [16, 14, 12, 3], [-15, 16, 3, 12], [15, -16, 3, 12]].forEach(b => barrier(b[0], b[1], b[2], b[3], 5.5));
    const mon = new T.Mesh(new T.CylinderGeometry(3.2, 4, 3, 8), concrete); mon.position.set(0, 1.5, 0); mon.castShadow = true; scene.add(mon);
    const obelisk = new T.Mesh(new T.CylinderGeometry(0.6, 1.8, 16, 4), new T.MeshStandardMaterial({ color: 0xd8d2c0, metalness: 0.7, roughness: 0.25 })); obelisk.position.set(0, 11, 0); obelisk.castShadow = true; scene.add(obelisk);
    colliders.push({ minX: -3.5, maxX: 3.5, minZ: -3.5, maxZ: 3.5, h: 19 });
    for (let n = 0; n < 10; n++) {
      const i = Math.floor(rnd() * (N + 1)), t = (rnd() - 0.5) * N * PITCH * 0.8, alongX = rnd() > 0.5;
      const line = (i - N / 2) * PITCH, off = (rnd() > 0.5 ? 1 : -1) * 9;
      if (Math.abs(t) < 40 && Math.abs(line) < 60) continue;
      if (alongX) barrier(t, line + off, 10, 2.6, 5); else barrier(line + off, t, 2.6, 10, 5);
    }

    // arena wall
    const wallMat = new T.MeshStandardMaterial({ color: 0x5a6068, metalness: 0.5, roughness: 0.5 });
    [[0, -half - 3, half * 2 + 12, 6], [0, half + 3, half * 2 + 12, 6], [-half - 3, 0, 6, half * 2 + 12], [half + 3, 0, 6, half * 2 + 12]].forEach(w => {
      const m = new T.Mesh(new T.BoxGeometry(w[2], 14, w[3]), wallMat); m.position.set(w[0], 7, w[1]); m.receiveShadow = true; scene.add(m);
    });
    } else if (ship) {
      // ---------- starship ----------
      const shipD = new T.MeshStandardMaterial({ color: 0x2b313b, roughness: 0.5, metalness: 0.6 }), cyan = new T.MeshBasicMaterial({ color: 0x59e6ff }), amber = new T.MeshBasicMaterial({ color: 0xffb428 });
      // towers of the superstructure: shoot them enough and they come down like any building
      function spire(cx, cz, w, d) {
        const st = ST.fins[0], st2 = ST.mirror[0], h = 26 + Math.floor(rnd() * 3) * 9;
        block(cx, cz, w, d, 0, h, st, true); block(cx, cz, w * 0.7, d * 0.7, h, 10, st2, true);
        mesh(new T.CylinderGeometry(0.4, 0.8, 16, 6), shipD, cx, h + 18, cz, false); mesh(new T.SphereGeometry(1.1, 8, 6), cyan, cx, h + 26.5, cz, false);
      }
      function pod(cx, cz, w, d) { block(cx, cz, w, d, 0, 7 + Math.floor(rnd() * 2) * 5, pickOf(ST.grid), true); }
      [[-58, -120, 22, 30], [58, -40, 22, 34], [-58, 50, 22, 34], [58, 130, 22, 30]].forEach(c => build(spire, c[0], c[1], c[2], c[3]));
      [[-60, -205, 14, 12], [22, -130, 13, 16], [-22, -44, 13, 16], [20, 42, 13, 16], [-20, 128, 13, 16], [60, 205, 14, 12], [58, -150, 14, 14], [-58, -30, 14, 14], [58, 40, 14, 14], [-58, 150, 14, 14], [-20, -126, 12, 12], [20, 126, 12, 12]].forEach(c => build(pod, c[0], c[1], c[2], c[3]));
      [[0, -126, 14, 2.6], [0, 126, 14, 2.6], [-40, -168, 2.6, 14], [40, 168, 2.6, 14], [40, -20, 14, 2.6], [-40, 20, 14, 2.6], [0, -42, 2.6, 14], [0, 42, 2.6, 14], [-40, 100, 14, 2.6], [40, -100, 14, 2.6], [0, -212, 16, 2.6], [0, 212, 16, 2.6]].forEach(b => barrier(b[0], b[1], b[2], b[3], 5.5));
      // defence lasers along both rails that fire off into space in turn
      [[-halfX + 5, -190], [halfX - 5, -100], [-halfX + 5, -10], [halfX - 5, 80], [-halfX + 5, 170], [halfX - 5, -200], [-halfX + 5, 100], [halfX - 5, 190]].forEach((t, i) => {
        const sd = t[0] < 0 ? -1 : 1, g = new T.Group(); g.position.set(t[0], 0, t[1]); scene.add(g);
        const base = new T.Mesh(new T.CylinderGeometry(3, 3.8, 5, 10), shipD); base.position.y = 2.5; base.castShadow = true; g.add(base);
        const head = new T.Group(); head.position.y = 6.5; head.rotation.z = -sd * 0.9; g.add(head);
        const brl = new T.Mesh(new T.CylinderGeometry(0.9, 1.3, 13, 8), shipD); brl.position.y = 5; head.add(brl);
        const tip = new T.Mesh(new T.SphereGeometry(1.2, 8, 6), i % 2 ? amber : cyan); tip.position.y = 11.8; head.add(tip);
        const bm = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 1600, 6, 1, true), new T.MeshBasicMaterial({ color: i % 2 ? 0xffb428 : 0x59e6ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false })); bm.position.y = 812; head.add(bm);
        pulses.push({ m: bm.material, ph: i * 1.37 });
        colliders.push({ minX: t[0] - 3.5, maxX: t[0] + 3.5, minZ: t[1] - 3.5, maxZ: t[1] + 3.5, h: 6 });
      });
      const rail = new T.MeshStandardMaterial({ color: 0x59e6ff, emissive: 0x1a6f80, roughness: 0.5 });
      [[0, -half - 4.2, halfX * 2 + 9, 1], [0, half + 4.2, halfX * 2 + 9, 1], [-halfX - 4.2, 0, 1, half * 2 + 9], [halfX + 4.2, 0, 1, half * 2 + 9]].forEach(w => { const m = new T.Mesh(new T.BoxGeometry(w[2], 1.6, w[3]), rail); m.position.set(w[0], 0.8, w[1]); scene.add(m); });
      // two escorts flying alongside
      [[-420, 40, -150], [520, -60, 260]].forEach(e => { const g = new T.Group(); g.position.set(e[0], e[1], e[2]); scene.add(g); const add = (w, h, d, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), shipD); m.position.set(0, y, z); g.add(m); }; add(40, 18, 220, 0, 0); add(22, 12, 70, 14, 20); add(60, 4, 50, 0, 70); const f = new T.Mesh(new T.CircleGeometry(8, 12), cyan); f.position.set(0, 0, 110.5); g.add(f); });
    } else {
      // ---------- aircraft carrier ----------
      const navy = new T.MeshStandardMaterial({ color: 0x8c949b, roughness: 0.55, metalness: 0.45 }), navyD = new T.MeshStandardMaterial({ color: 0x4d545a, roughness: 0.6, metalness: 0.4 });
      const ribTex = col => { const t = canvasTex(64, 64, g => { g.fillStyle = col; g.fillRect(0, 0, 64, 64); for (let x = 0; x < 64; x += 8) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 3, 64); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 4, 0, 2, 64); } g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, 64, 2); }); t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
      const crate = ['#a8452c', '#2f5f8f', '#3c7a4a', '#b08a22', '#6b6f74'].map(c => ({ tile: 6, mat: new T.MeshStandardMaterial({ map: ribTex(c), roughness: 0.75, metalness: 0.2 }) }));
      // the island: bridge tower with a mast and radar. Shoot it enough and it comes down like any building.
      function island(cx, cz, w, d) {
        const st = ST.fins[0], st2 = ST.grid[1];
        block(cx, cz, w, d, 0, 24, st, true); block(cx - w * 0.08, cz, w * 0.8, d * 0.62, 24, 12, st2, true); block(cx - w * 0.1, cz - d * 0.08, w * 0.55, d * 0.3, 36, 9, st2, true);
        mesh(new T.CylinderGeometry(0.5, 0.9, 26, 6), navyD, cx - w * 0.1, 59, cz - d * 0.08, false);
        mesh(new T.BoxGeometry(9, 0.5, 0.5), navyD, cx - w * 0.1, 62, cz - d * 0.08, false); mesh(new T.BoxGeometry(6, 0.4, 0.4), navyD, cx - w * 0.1, 67, cz - d * 0.08, false);
        const dish = mesh(new T.BoxGeometry(8, 3.4, 0.6), navy, cx - w * 0.1, 48.5, cz + d * 0.16, false); dish.rotation.y = 0.5;
        mesh(new T.SphereGeometry(3, 12, 8), new T.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.6 }), cx + w * 0.12, 39.5, cz + d * 0.2, false);
        mesh(new T.CylinderGeometry(2, 2.6, 9, 10), navyD, cx + w * 0.05, 41, cz - d * 0.36, false);
      }
      function stack(cx, cz, w, d) {
        // shipping containers piled two or three high
        const rows = Math.max(1, Math.round(d / 6.2)), hgt = 2 + Math.floor(rnd() * 2), bw = w, bd = d / rows - 0.3;
        for (let r = 0; r < rows; r++) { const z = cz - d / 2 + (r + 0.5) * (d / rows), n = Math.max(1, hgt - (rnd() < 0.3 ? 1 : 0)); for (let k = 0; k < n; k++) block(cx, z, bw, bd, k * 6.6, 5.4, pickOf(crate), true); }
      }
      build(island, 44, -24, 24, 58); build(island, 46, 118, 20, 34);
      [[-44, -150, 13, 19], [-12, -112, 13, 12.5], [16, -178, 13, 19], [-46, -30, 13, 25], [-6, 6, 13, 12.5], [-44, 62, 13, 19], [8, 96, 13, 19], [-18, 168, 13, 25], [30, 196, 13, 12.5], [-48, 204, 13, 12.5], [14, -62, 13, 12.5]].forEach(c => build(stack, c[0], c[1], c[2], c[3]));
      // parked jets: solid cover you can also land on
      const jetM = new T.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.45, metalness: 0.5 }), glassM = new T.MeshStandardMaterial({ color: 0x18242e, roughness: 0.1, metalness: 0.9 });
      function jet(x, z, ry) {
        const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
        const add = (geo, mat, px, py, pz) => { const m = new T.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
        add(new T.BoxGeometry(2.6, 2.3, 13), jetM, 0, 3, 0); const nose = add(new T.ConeGeometry(1.5, 5.5, 8), jetM, 0, 3, 9.2); nose.rotation.x = Math.PI / 2;
        add(new T.BoxGeometry(1.5, 1.1, 4), glassM, 0, 4.4, 3.4);
        [1, -1].forEach(sd => { const w = add(new T.BoxGeometry(7.5, 0.3, 5), jetM, sd * 4.6, 2.9, -1.4); w.rotation.y = -sd * 0.35; const t = add(new T.BoxGeometry(0.3, 3.6, 3), jetM, sd * 1.5, 5.3, -5.4); t.rotation.z = -sd * 0.3; add(new T.BoxGeometry(3.6, 0.25, 2.4), jetM, sd * 2.6, 3, -6); add(new T.CylinderGeometry(0.95, 0.8, 2, 10), navyD, sd * 0.75, 2.9, -7.2).rotation.x = Math.PI / 2; add(new T.CylinderGeometry(0.45, 0.45, 0.4, 8), darkMat, sd * 1.6, 0.45, -1.5).rotation.z = Math.PI / 2; add(new T.BoxGeometry(0.2, 1.6, 0.2), navyD, sd * 1.6, 1.3, -1.5); });
        add(new T.CylinderGeometry(0.4, 0.4, 0.35, 8), darkMat, 0, 0.4, 6).rotation.z = Math.PI / 2; add(new T.BoxGeometry(0.2, 1.7, 0.2), navyD, 0, 1.25, 6);
        const c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry)), hx = 2 * c + 7.5 * sn + 0.6, hz = 7.5 * c + 2 * sn + 0.6;
        colliders.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, h: 4.6 });
      }
      [[-52, -200, 0.5], [-52, -178, 0.5], [50, -120, -0.6], [50, -96, -0.6], [-52, 10, 0.5], [-52, 32, 0.5], [50, 60, -0.6], [-50, 110, 0.5], [50, 176, -0.6], [-16, 215, 0.2], [26, -214, -0.3]].forEach(j => jet(j[0], j[1], j[2]));
      // blast deflectors and deck barriers for cover across the open deck
      [[-18, -68, 16, 2.6], [22, -128, 16, 2.6], [-22, 46, 16, 2.6], [20, 140, 16, 2.6], [-2, -150, 2.6, 14], [-28, 130, 2.6, 14], [24, 22, 2.6, 14], [0, -210, 14, 2.6], [0, 210, 14, 2.6]].forEach(b => barrier(b[0], b[1], b[2], b[3], 5.5));
      // catwalk rail round the deck edge
      const rail = new T.MeshStandardMaterial({ color: 0xd8b21c, roughness: 0.7 });
      [[0, -half - 4.2, halfX * 2 + 9, 1], [0, half + 4.2, halfX * 2 + 9, 1], [-halfX - 4.2, 0, 1, half * 2 + 9], [halfX + 4.2, 0, 1, half * 2 + 9]].forEach(w => { const m = new T.Mesh(new T.BoxGeometry(w[2], 1.6, w[3]), rail); m.position.set(w[0], 0.8, w[1]); scene.add(m); });
      // escort ships on the horizon
      [[-520, -260, 0.2], [610, 180, -0.3], [-380, 640, 1.2], [260, -760, 0.1]].forEach(e => {
        const g = new T.Group(); g.position.set(e[0], -24, e[1]); g.rotation.y = e[2]; scene.add(g);
        const add = (w, h, d, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), navy); m.position.set(0, y, z); g.add(m); };
        add(26, 16, 190, 8, 0); add(18, 14, 60, 23, 10); add(10, 12, 26, 36, 14); add(2, 26, 2, 54, 14); add(8, 6, 8, 19, -60);
      });
    }

    // trees and parked cars (instanced, no collision)
    const dummy = new T.Object3D();
    const trunks = new T.InstancedMesh(new T.CylinderGeometry(0.35, 0.5, 4, 6), new T.MeshStandardMaterial({ color: 0x5b4632, roughness: 1 }), treeSpots.length);
    const crowns = new T.InstancedMesh(new T.IcosahedronGeometry(3.2, 1), new T.MeshStandardMaterial({ color: 0x3f7d3a, roughness: 0.95, flatShading: true }), treeSpots.length);
    treeSpots.forEach((t, i) => {
      dummy.rotation.set(0, rnd() * 6, 0); dummy.scale.setScalar(t[2]);
      dummy.position.set(t[0], 2 * t[2], t[1]); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 5.6 * t[2]; dummy.updateMatrix(); crowns.setMatrixAt(i, dummy.matrix);
    });
    crowns.castShadow = true; scene.add(trunks); scene.add(crowns);
    // traffic: little cars drive the streets and can be crushed or shot, purely for fun
    const carCount = deck ? 0 : engine.touch ? 50 : 110;
    const carMat = new T.MeshStandardMaterial({ metalness: 0.6, roughness: 0.3 });
    const cars = new T.InstancedMesh(new T.BoxGeometry(1.9, 0.9, 4.4), carMat, carCount);
    const cabins = new T.InstancedMesh(new T.BoxGeometry(1.7, 0.7, 2.2), new T.MeshStandardMaterial({ color: 0x1b2430, metalness: 0.8, roughness: 0.15 }), carCount);
    const wheelG = new T.CylinderGeometry(0.44, 0.44, 0.34, 10); wheelG.rotateZ(Math.PI / 2);
    const wheels = new T.InstancedMesh(wheelG, new T.MeshStandardMaterial({ color: 0x101113, roughness: 0.9 }), carCount * 4);
    const hubG = new T.CylinderGeometry(0.22, 0.22, 0.38, 8); hubG.rotateZ(Math.PI / 2);
    const hubs = new T.InstancedMesh(hubG, new T.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.8, roughness: 0.3 }), carCount * 4);
    const headL = new T.InstancedMesh(new T.BoxGeometry(1.7, 0.2, 0.12), new T.MeshBasicMaterial({ color: 0xfff3c4 }), carCount);
    const tailL = new T.InstancedMesh(new T.BoxGeometry(1.7, 0.2, 0.12), new T.MeshBasicMaterial({ color: 0xd21a1a }), carCount);
    const WHEEL = [[0.92, 1.4], [-0.92, 1.4], [0.92, -1.4], [-0.92, -1.4]];
    const carCols = [0xd8d8d8, 0x23262b, 0xa81f1f, 0x1f4f9c, 0xd7b21f, 0x7c8792, 0x2f7d4f], col = new T.Color();
    const reach = N * PITCH / 2, list = [];
    for (let n = 0; n < carCount; n++) {
      const c = { line: (Math.floor(rnd() * (N + 1)) - N / 2) * PITCH, alongX: rnd() > 0.5, t: (rnd() - 0.5) * 2 * reach, dir: rnd() > 0.5 ? 1 : -1, speed: 7 + rnd() * 8, wreck: 0, flat: false, x: 0, z: 0, color: carCols[Math.floor(rnd() * carCols.length)] };
      list.push(c); cars.setColorAt(n, col.setHex(c.color));
    }
    function placeCar(c, n) {
      // keep to the right-hand lane for the direction of travel
      const off = c.dir * 4.6 * (c.alongX ? -1 : 1);
      c.x = c.alongX ? c.t : c.line + off; c.z = c.alongX ? c.line + off : c.t;
      dummy.rotation.set(0, c.alongX ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (c.dir > 0 ? 0 : Math.PI), 0);
      const sy = c.wreck > 0 ? (c.flat ? 0.22 : 0.75) : 1;
      const ry = dummy.rotation.y, sn = Math.sin(ry), cs = Math.cos(ry), dead = c.wreck > 0;
      // wheels, hub caps and lights ride along; a crushed car splays its wheels, a burnt one loses its lights
      for (let k = 0; k < 4; k++) {
        const ox = WHEEL[k][0] * (c.flat && dead ? 1.25 : 1), oz = WHEEL[k][1];
        dummy.scale.set(1, c.flat && dead ? 0.45 : 1, 1); dummy.position.set(c.x + ox * cs + oz * sn, c.flat && dead ? 0.2 : 0.44, c.z - ox * sn + oz * cs); dummy.updateMatrix();
        wheels.setMatrixAt(n * 4 + k, dummy.matrix); hubs.setMatrixAt(n * 4 + k, dummy.matrix);
      }
      dummy.scale.setScalar(dead ? 0.001 : 1);
      dummy.position.set(c.x + sn * 2.18, 0.85, c.z + cs * 2.18); dummy.updateMatrix(); headL.setMatrixAt(n, dummy.matrix);
      dummy.position.set(c.x - sn * 2.18, 0.85, c.z - cs * 2.18); dummy.updateMatrix(); tailL.setMatrixAt(n, dummy.matrix);
      dummy.scale.set(c.flat && c.wreck > 0 ? 1.15 : 1, sy, 1); dummy.position.set(c.x, 0.4 + 0.45 * sy, c.z); dummy.updateMatrix(); cars.setMatrixAt(n, dummy.matrix);
      dummy.position.y = 0.4 + (0.9 + 0.35) * sy; dummy.position.x -= Math.sin(dummy.rotation.y) * 0.3; dummy.position.z -= Math.cos(dummy.rotation.y) * 0.3; dummy.updateMatrix(); cabins.setMatrixAt(n, dummy.matrix);
    }
    function wreckCar(c, n, flat, boom) {
      c.wreck = 14 + Math.random() * 8; c.flat = flat; cars.setColorAt(n, col.setHex(flat ? 0x3a3a3a : 0x141414)); cars.instanceColor.needsUpdate = true;
      placeCar(c, n); carDirty();
      if (boom) boom(c.x, c.z, flat);
    }
    const carDirty = () => { [cars, cabins, wheels, hubs, headL, tailL].forEach(m => { m.instanceMatrix.needsUpdate = true; }); };
    list.forEach(placeCar); dummy.scale.set(1, 1, 1);
    cars.castShadow = true; [cars, cabins, wheels, hubs, headL, tailL].forEach(m => scene.add(m));
    // people on the pavements: they stroll along, and run when a mech stomps close
    const pedCount = deck ? 0 : engine.touch ? 40 : 90, peds = [];
    const pedBody = new T.InstancedMesh(new T.BoxGeometry(0.55, 1.15, 0.36), new T.MeshStandardMaterial({ roughness: 0.9 }), pedCount);
    const pedHead = new T.InstancedMesh(new T.BoxGeometry(0.36, 0.38, 0.36), new T.MeshStandardMaterial({ roughness: 0.9 }), pedCount);
    const pedCols = [0x2d4a7a, 0x7a2d2d, 0x2f6b45, 0xc9c4b8, 0x3a3a40, 0xb8862f, 0x6a3f7a], skin = [0xe8c39e, 0xc68e5e, 0x8a5a3c, 0xf1d3b3];
    for (let n = 0; n < pedCount; n++) {
      peds.push({ line: (Math.floor(rnd() * (N + 1)) - N / 2) * PITCH, alongX: rnd() > 0.5, side: rnd() > 0.5 ? 1 : -1, t: (rnd() - 0.5) * 2 * reach, dir: rnd() > 0.5 ? 1 : -1, speed: 1.4 + rnd() * 1.4, ph: rnd() * 6, run: 0 });
      pedBody.setColorAt(n, col.setHex(pedCols[Math.floor(rnd() * pedCols.length)])); pedHead.setColorAt(n, col.setHex(skin[Math.floor(rnd() * skin.length)]));
    }
    scene.add(pedBody); scene.add(pedHead);
    function updatePeds(dt, units) {
      for (let n = 0; n < pedCount; n++) {
        const q = peds[n], x = q.alongX ? q.t : q.line + q.side * 15, z = q.alongX ? q.line + q.side * 15 : q.t;
        q.run -= dt;
        if (q.run <= 0) for (const u of units) {
          if (!u.alive || u.pos.y > 12) continue; const dx = u.pos.x - x, dz = u.pos.z - z;
          if (dx * dx + dz * dz < 26 * 26) { q.run = 3 + Math.random() * 2; q.dir = (q.alongX ? dx : dz) > 0 ? -1 : 1; break; }
        }
        const sp = q.speed * (q.run > 0 ? 3.4 : 1); q.t += q.dir * sp * dt; if (q.t > reach) q.t = -reach; else if (q.t < -reach) q.t = reach;
        q.ph += dt * sp * 4;
        dummy.rotation.set(0, q.alongX ? (q.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (q.dir > 0 ? 0 : Math.PI), 0); dummy.scale.set(1, 1, 1);
        const bob = Math.abs(Math.sin(q.ph)) * 0.12;
        dummy.position.set(x, 0.72 + bob, z); dummy.updateMatrix(); pedBody.setMatrixAt(n, dummy.matrix);
        dummy.position.y = 1.52 + bob; dummy.updateMatrix(); pedHead.setMatrixAt(n, dummy.matrix);
      }
      pedBody.instanceMatrix.needsUpdate = true; pedHead.instanceMatrix.needsUpdate = true;
    }
    const traffic = {
      wrecked: 0,
      update(dt, units, boom) {
        updatePeds(dt, units);
        for (let n = 0; n < carCount; n++) {
          const c = list[n];
          if (c.wreck > 0) {
            c.wreck -= dt;
            if (c.wreck <= 0) { c.t = -c.dir * reach; cars.setColorAt(n, col.setHex(c.color)); cars.instanceColor.needsUpdate = true; placeCar(c, n); }
            continue;
          }
          c.t += c.dir * c.speed * dt; if (c.t > reach) c.t = -reach; else if (c.t < -reach) c.t = reach;
          placeCar(c, n);
          for (const u of units) {
            if (!u.alive || u.pos.y > 2.5) continue;
            const dx = u.pos.x - c.x, dz = u.pos.z - c.z, r = u.mech.radius + 0.8;
            if (dx * dx + dz * dz < r * r) { this.wrecked++; wreckCar(c, n, true, boom); break; }
          }
        }
        dummy.scale.set(1, 1, 1);
        carDirty();
      },
      // anything exploding or passing within r of a car wrecks it; returns true if a car was hit
      hitPoint(x, y, z, r, boom) {
        if (y > r + 2.2) return false; let hit = false;
        for (let n = 0; n < carCount; n++) {
          const c = list[n]; if (c.wreck > 0) continue;
          const dx = c.x - x, dz = c.z - z; if (dx * dx + dz * dz < r * r) { this.wrecked++; wreckCar(c, n, false, boom); hit = true; }
        }
        dummy.scale.set(1, 1, 1); return hit;
      },
      hitSegment(a, b, boom) {
        const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, len2 = ex * ex + ey * ey + ez * ez || 1;
        for (let n = 0; n < carCount; n++) {
          const c = list[n]; if (c.wreck > 0) continue;
          const k = Math.max(0, Math.min(1, ((c.x - a.x) * ex + (0.8 - a.y) * ey + (c.z - a.z) * ez) / len2));
          const dx = a.x + ex * k - c.x, dy = a.y + ey * k - 0.8, dz = a.z + ez * k - c.z;
          if (dx * dx + dy * dy + dz * dz < 4) { this.wrecked++; wreckCar(c, n, false, boom); }
        }
        dummy.scale.set(1, 1, 1);
      }
    };

    // street intersections double as waypoints for the AI
    const nodes = [];
    if (ship) { for (const x of [-40, 0, 40]) for (let z = -210; z <= 210; z += 42) nodes.push({ x, z }); }
    else if (carrier) { for (const x of [-30, 2, 32]) for (let z = -210; z <= 210; z += 42) nodes.push({ x, z }); }
    else for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) nodes.push({ x: (i - N / 2) * PITCH, z: (j - N / 2) * PITCH });

    // ---------- knocking buildings down ----------
    const rubbleMat = new T.MeshStandardMaterial({ color: 0x4b4a47, roughness: 1 }), unitBox = new T.BoxGeometry(1, 1, 1);
    const debris = [], v3 = new T.Vector3(), v3b = new T.Vector3();
    const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
    // the strip of ground the building comes down on: its own footprint plus a stretch on the side it leans toward
    function crushZone(b) {
      const z = { minX: b.cx - b.w / 2 - 1.5, maxX: b.cx + b.w / 2 + 1.5, minZ: b.cz - b.d / 2 - 1.5, maxZ: b.cz + b.d / 2 + 1.5 };
      if (b.fx > 0) z.maxX += b.reach; else if (b.fx < 0) z.minX -= b.reach; else if (b.fz > 0) z.maxZ += b.reach; else z.minZ -= b.reach;
      return z;
    }
    // battle damage: every hit leaves a blown-out patch of wall where it landed, and heavy hits start fires
    const scarTex = canvasTex(128, 128, g => {
      g.clearRect(0, 0, 128, 128); g.translate(64, 64);
      const blob = (r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * 2, rr = r * (0.62 + rnd() * 0.5); i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); };
      blob(52, 'rgba(40,36,32,0.55)'); blob(40, 'rgba(18,16,15,0.92)'); blob(22, 'rgba(4,4,5,1)');
      g.strokeStyle = 'rgba(20,18,16,0.85)'; g.lineWidth = 2;
      for (let i = 0; i < 9; i++) { const a = rnd() * Math.PI * 2; let r = 26, x = Math.cos(a) * r, y = Math.sin(a) * r; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { r += 9 + rnd() * 6; const a2 = a + (rnd() - 0.5) * 0.5; x = Math.cos(a2) * r; y = Math.sin(a2) * r; g.lineTo(x, y); } g.stroke(); }
      g.fillStyle = 'rgba(190,215,235,0.8)'; for (let i = 0; i < 16; i++) { const a = rnd() * Math.PI * 2, r = 30 + rnd() * 22; g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 2 + rnd() * 3, 2 + rnd() * 3); }
    });
    const scarMat = new T.MeshBasicMaterial({ map: scarTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const scarG = new T.PlaneGeometry(1, 1), MAX_SCARS = engine.touch ? 18 : 36;
    const demolition = {
      buildings, fallen: 0,
      // a hit at world point (x, y, z) on collider box: mark the nearest wall face, throw glass and smoke
      scar(b, box, x, y, z, dmg, fx) {
        if (!b || b.state || !box) return;
        b.scarAcc = (b.scarAcc || 0) + dmg; if (b.scarAcc < 45) return;
        const size = clampN(2.2 + b.scarAcc / 55, 2.4, 8); b.scarAcc = 0;
        // which face of the box was struck
        const dl = Math.abs(x - box.minX), dr = Math.abs(x - box.maxX), dn = Math.abs(z - box.minZ), df = Math.abs(z - box.maxZ), m = Math.min(dl, dr, dn, df);
        let nx = 0, nz = 0; if (m === dl) { nx = -1; x = box.minX; } else if (m === dr) { nx = 1; x = box.maxX; } else if (m === dn) { nz = -1; z = box.minZ; } else { nz = 1; z = box.maxZ; }
        // hold fire on one spot and the damage creeps outward instead of stacking in a single patch
        b.scars = b.scars || [];
        for (let tries = 0, sp = size * 0.9; tries < 4; tries++, sp *= 1.5) {
          const lx = x - b.cx, lz = z - b.cz; if (!b.scars.some(q => Math.abs(q.position.y - y) < size * 0.6 && Math.abs(q.position.x - lx) + Math.abs(q.position.z - lz) < size * 0.6)) break;
          y += (Math.random() - 0.5) * 2 * sp; if (nx) z += (Math.random() - 0.5) * 2 * sp; else x += (Math.random() - 0.5) * 2 * sp;
        }
        y = clampN(y, size * 0.4, box.h - size * 0.4);
        if (nx) z = clampN(z, box.minZ + size * 0.3, box.maxZ - size * 0.3); else x = clampN(x, box.minX + size * 0.3, box.maxX - size * 0.3);
        b.scars = b.scars || []; b.fires = b.fires || [];
        let sc = b.scars.length < MAX_SCARS ? null : b.scars[b.scarI = ((b.scarI || 0) + 1) % MAX_SCARS];
        if (!sc) { sc = new T.Mesh(scarG, scarMat); sc.renderOrder = 2; b.group.add(sc); b.scars.push(sc); }
        sc.position.set(x - b.cx + nx * 0.12, y, z - b.cz + nz * 0.12); sc.rotation.set(0, Math.atan2(nx, nz), Math.random() * Math.PI * 2); sc.scale.set(size, size * (0.8 + Math.random() * 0.4), 1);
        v3.set(x + nx * 0.6, y, z + nz * 0.6);
        // glass and grit burst outward, then a puff of smoke
        for (let i = 0; i < Math.min(8, 3 + size); i++) { v3b.set(nx * (5 + Math.random() * 9) + (Math.random() - 0.5) * 8, Math.random() * 6, nz * (5 + Math.random() * 9) + (Math.random() - 0.5) * 8); fx.spawn(v3, i % 2 ? 0xcfe8ff : 0xfff1d0, 0.5 + Math.random() * 0.5, 0.5 + Math.random() * 0.5, { vel: v3b, gravity: 26 }); }
        fx.smoke(v3, 2.5 + size * 0.7, 0x4a4743); if (size > 4) fx.smoke(v3, 3 + size, 0x2e2c2a);
        // big hits, or a building already in bad shape, catch fire there
        const worn = 1 - b.hp / b.maxHp;
        if (b.fires.length < 7 && Math.random() < 0.1 + size * 0.035 + worn * 0.35) b.fires.push({ x: v3.x, y, z: v3.z, s: 1.4 + size * 0.3 + Math.random(), nx, nz });
      },
      // returns true when this hit is the one that brings it down
      hit(b, dmg, fromX, fromZ, by) {
        if (!b || b.state) return false;
        b.hp -= dmg; if (b.hp > 0) return false;
        // it falls away from whoever shot it and lands full length, so a tower reaches much further than a shop
        const dx = b.cx - fromX, dz = b.cz - fromZ;
        if (Math.abs(dx) > Math.abs(dz)) { b.fx = Math.sign(dx) || 1; b.fz = 0; } else { b.fx = 0; b.fz = Math.sign(dz) || 1; }
        b.reach = b.h; b.fallT = clampN(2.8 + b.h * 0.02, 3.2, 5.5); b.stopTilt = 9; b.hitB = null;
        // another building in the way? it comes down onto that one and breaks up there instead of passing through
        const half = (b.fx ? b.w : b.d) / 2, lane = (b.fx ? b.d : b.w) / 2;
        for (const o of buildings) {
          if (o === b || o.state) continue;
          const gap = (o.cx - b.cx) * b.fx + (o.cz - b.cz) * b.fz - half - (b.fx ? o.w : o.d) / 2;
          const side = Math.abs(b.fx ? o.cz - b.cz : o.cx - b.cx);
          if (gap < 0 || gap >= b.reach || side > lane + (b.fx ? o.d : o.w) / 2 - 1) continue;
          b.reach = gap + 2; b.hitB = o;
          b.stopTilt = b.h >= Math.hypot(gap, o.h) ? Math.atan2(gap, o.h) : Math.asin(Math.min(1, gap / b.h));
        }
        b.state = 1; b.t = 0; b.by = by; b.zone = crushZone(b); this.fallen++;
        // nothing can lean on it any more
        b.cols.forEach(c => { const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1); });
        return true;
      },
      update(dt, fx, onCrush, onRumble) {
        for (const b of buildings) {
          if (b.state === 0) {
            if (b.fires) for (const f of b.fires) {
              if (Math.random() < dt * 14) { v3.set(f.x + (Math.random() - 0.5) * f.s, f.y + (Math.random() - 0.3) * f.s, f.z + (Math.random() - 0.5) * f.s); v3b.set(f.nx * 1.5, 4 + Math.random() * 3, f.nz * 1.5); fx.spawn(v3, Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, f.s * (0.9 + Math.random() * 0.7), 0.35 + Math.random() * 0.25, { vel: v3b, grow: -f.s * 1.2 }); }
              if (Math.random() < dt * 5) { v3.set(f.x, f.y + f.s, f.z); v3b.set(f.nx * 2 + (Math.random() - 0.5) * 2, 5 + Math.random() * 3, f.nz * 2 + (Math.random() - 0.5) * 2); fx.spawn(v3, 0x26241f, f.s * 1.6, 1.6 + Math.random(), { vel: v3b, grow: f.s * 2.2, smoke: true, alpha: 0.6 }); }
            }
            // badly damaged buildings smoke as a warning
            if (b.hp < b.maxHp * 0.5 && Math.random() < dt * (b.hp < b.maxHp * 0.25 ? 5 : 2)) fx.smoke(v3.set(b.cx + (Math.random() - 0.5) * b.w, 4 + Math.random() * Math.min(b.h, 60), b.cz + (Math.random() - 0.5) * b.d), 6, 0x3a3a3a);
          } else if (b.state === 1) {
            if (b.t === 0) { for (let i = 0; i < 4; i++) fx.explosion(v3.set(b.cx + (i % 2 ? 1 : -1) * b.w * 0.4, 3 + Math.random() * 8, b.cz + (i > 1 ? 1 : -1) * b.d * 0.4), 9); onRumble(b, 1); }
            b.t += dt; const k = Math.min(1, b.t / b.fallT), e = k * k;
            // topple like a felled tree: hinge on the bottom edge of the falling side, slow at first, then all the way down flat
            const tilt = Math.pow(k, 2.6) * Math.PI / 2, half = (b.fx ? b.w : b.d) / 2, off = half * (1 - Math.cos(tilt));
            b.group.rotation.z = -b.fx * tilt; b.group.rotation.x = b.fz * tilt; b.group.position.y = half * Math.sin(tilt);
            b.group.position.x = b.cx + b.fx * off; b.group.position.z = b.cz + b.fz * off;
            const left = Math.max(4, b.h * Math.cos(tilt));
            // dust boiling out of the base, fire up the falling side, chunks thrown clear
            for (let i = 0; i < 2; i++) fx.smoke(v3.set(b.cx + (Math.random() - 0.5) * (b.w + 16), 1 + Math.random() * 6, b.cz + (Math.random() - 0.5) * (b.d + 16)), 9 + Math.random() * 8, 0x9a958a);
            if (Math.random() < dt * 22) { v3.set(b.cx + b.fx * (b.w / 2 + Math.random() * b.reach * e) + (b.fx ? 0 : (Math.random() - 0.5) * b.w), Math.random() * left * 0.8, b.cz + b.fz * (b.d / 2 + Math.random() * b.reach * e) + (b.fz ? 0 : (Math.random() - 0.5) * b.d)); fx.spawn(v3, 0xff7a20, 6 + Math.random() * 7, 0.45, { grow: 10, vel: v3b.set(0, 6, 0) }); }
            if (Math.random() < dt * 5) fx.explosion(v3.set(b.cx + (Math.random() - 0.5) * b.w, Math.random() * left * 0.6, b.cz + (Math.random() - 0.5) * b.d), 5 + Math.random() * 5);
            if (debris.length < 70 && Math.random() < dt * 26) {
              const m = new T.Mesh(unitBox, rubbleMat); const sz = 1.5 + Math.random() * 4; m.scale.set(sz, sz * (0.4 + Math.random()), sz * (0.5 + Math.random()));
              m.position.set(b.cx + b.fx * b.w / 2 + (b.fx ? 0 : (Math.random() - 0.5) * b.w), 6 + Math.random() * left, b.cz + b.fz * b.d / 2 + (b.fz ? 0 : (Math.random() - 0.5) * b.d));
              m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.castShadow = true; scene.add(m);
              debris.push({ m, vx: b.fx * (4 + Math.random() * 14) + (Math.random() - 0.5) * 6, vy: Math.random() * 6, vz: b.fz * (4 + Math.random() * 14) + (Math.random() - 0.5) * 6, sp: (Math.random() - 0.5) * 4 });
            }
            if (tilt > Math.min(1.15, b.stopTilt * 0.8)) onCrush(b);
            if (k >= 1 || tilt >= b.stopTilt) {
              b.state = 2; b.burn = 26; b.bricks = Math.round(20 + b.h * 0.4); scene.remove(b.group);
              b.group.traverse(o => { if (o.geometry && o.geometry !== unitBox) o.geometry.dispose(); });
              // what is left: a low mound of broken slabs you can walk over
              b.rubble = new T.Group();
              for (let i = 0, n = 16 + Math.round(b.h / 5); i < n; i++) {
                const m = new T.Mesh(unitBox, rubbleMat); m.scale.set(3 + Math.random() * 7, 0.8 + Math.random() * 2.2, 3 + Math.random() * 7);
                m.position.set(b.cx + (Math.random() - 0.5) * b.w + b.fx * Math.random() * b.reach, m.scale.y * 0.35, b.cz + (Math.random() - 0.5) * b.d + b.fz * Math.random() * b.reach);
                m.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 3, (Math.random() - 0.5) * 0.5); m.castShadow = true; m.receiveShadow = true; b.rubble.add(m);
              }
              scene.add(b.rubble);
              for (let i = 0, n = 6 + Math.round(b.h / 12); i < n; i++) fx.explosion(v3.set(b.cx + (Math.random() - 0.5) * b.w + b.fx * Math.random() * b.reach, 2 + Math.random() * 5, b.cz + (Math.random() - 0.5) * b.d + b.fz * Math.random() * b.reach), 8 + Math.random() * 6);
              for (let i = 0; i < 10 + b.h / 6; i++) fx.smoke(v3.set(b.cx + (Math.random() - 0.5) * (b.w + 10) + b.fx * Math.random() * b.reach, 2 + Math.random() * 8, b.cz + (Math.random() - 0.5) * (b.d + 10) + b.fz * Math.random() * b.reach), 12 + Math.random() * 10, 0x9a958a);
              if (b.hitB) {
                // the top smashes apart against the building it struck
                const o = b.hitB, px = b.cx + b.fx * ((b.fx ? b.w : b.d) / 2 + b.reach), pz = b.cz + b.fz * ((b.fx ? b.w : b.d) / 2 + b.reach), top = Math.min(o.h, b.h);
                if (o.state === 0) o.hp = Math.min(o.hp, o.maxHp * 0.4);
                for (let i = 0; i < 7; i++) fx.explosion(v3.set(px + (b.fx ? 0 : (Math.random() - 0.5) * b.w), 3 + Math.random() * top, pz + (b.fz ? 0 : (Math.random() - 0.5) * b.d)), 8 + Math.random() * 7);
                for (let i = 0; i < 26 && debris.length < 110; i++) {
                  const m = new T.Mesh(unitBox, rubbleMat); const sz = 1.5 + Math.random() * 4; m.scale.set(sz, sz * (0.4 + Math.random()), sz * (0.5 + Math.random()));
                  m.position.set(px - b.fx * 3 + (b.fx ? 0 : (Math.random() - 0.5) * b.w), 4 + Math.random() * top, pz - b.fz * 3 + (b.fz ? 0 : (Math.random() - 0.5) * b.d));
                  m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.castShadow = true; scene.add(m);
                  debris.push({ m, vx: -b.fx * Math.random() * 8 + (Math.random() - 0.5) * 12, vy: Math.random() * 8, vz: -b.fz * Math.random() * 8 + (Math.random() - 0.5) * 12, sp: (Math.random() - 0.5) * 4 });
                }
              }
              // whatever it lands on takes a beating too
              for (const o of buildings) if (o.state === 0 && o.cx > b.zone.minX && o.cx < b.zone.maxX && o.cz > b.zone.minZ && o.cz < b.zone.maxZ) o.hp = Math.min(o.hp, o.maxHp * 0.4);
              onRumble(b, 2);
            }
          } else if (b.burn > 0) {
            b.burn -= dt;
            if (Math.random() < dt * 9) { v3.set(b.cx + (Math.random() - 0.5) * b.w + b.fx * Math.random() * b.reach, 1.5, b.cz + (Math.random() - 0.5) * b.d + b.fz * Math.random() * b.reach); fx.spawn(v3, 0xff8a2a, 4 + Math.random() * 4, 0.5, { grow: 5, vel: v3b.set(0, 7, 0) }); if (Math.random() < 0.5) fx.smoke(v3, 5, 0x2c2c2c); }
          }
        }
        for (let i = debris.length - 1; i >= 0; i--) {
          const d = debris[i]; d.vy -= 28 * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt; d.m.rotation.x += d.sp * dt; d.m.rotation.z += d.sp * 0.7 * dt;
          if (d.m.position.y < 0.6) { fx.smoke(d.m.position, 5, 0x9a958a); scene.remove(d.m); debris.splice(i, 1); }
        }
      }
    };

    return {
      beacons: ship ? [[0, -168], [40, -84], [0, 0], [-40, 84], [0, 168]] : carrier ? [[2, -168], [2, -84], [2, 0], [2, 84], [2, 168]] : [[-135, -135], [135, -135], [45, 0], [-135, 135], [135, 135]],
      colliders, nodes, half, halfX, map: ship ? 'ship' : carrier ? 'carrier' : 'city', spawnX: ship ? [-20, 20, -40, 40, 0] : carrier ? [-22, 22, -44, 8, 0] : [-45, 45, -135, 135, 0], traffic, demolition,
      update(focus) { if (pulses.length) { const t = performance.now() / 1000; for (const p of pulses) { const k = (t * 0.35 + p.ph) % 4; p.m.opacity = k < 0.35 ? 0.85 * (1 - k / 0.35) : 0; } } sun.position.copy(focus).add(sunOffset); sun.target.position.copy(focus); sun.target.updateMatrixWorld(); }
    };
  };

  // ---------- collision queries ----------
  // first hit of a segment against building boxes and the ground; returns t in 0..1 or 1 if clear
  MG.segBoxes = function (cols, ox, oy, oz, dx, dy, dz) {
    let best = 1; MG.lastBox = null;
    if (dy < 0 && oy > 0) { const t = -oy / dy; if (t < best) best = t; }
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i]; if (c.off) continue; let t0 = 0, t1 = best, ok = true;
      const mins = [c.minX, 0, c.minZ], maxs = [c.maxX, c.h, c.maxZ], o = [ox, oy, oz], d = [dx, dy, dz];
      for (let a = 0; a < 3 && ok; a++) {
        if (Math.abs(d[a]) < 1e-8) { if (o[a] < mins[a] || o[a] > maxs[a]) ok = false; }
        else {
          let ta = (mins[a] - o[a]) / d[a], tb = (maxs[a] - o[a]) / d[a];
          if (ta > tb) { const s = ta; ta = tb; tb = s; }
          if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) ok = false;
        }
      }
      if (ok && t0 < best) { best = t0; MG.lastBox = c; }
    }
    return best;
  };
  MG.losClear = function (cols, ax, az, bx, bz, y) { return MG.segBoxes(cols, ax, y, az, bx - ax, 0, bz - az) >= 1; };

  // ---------- effects ----------
  MG.FX = function (scene) {
    const glowTex = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    const smokeTex = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    const MAX = MG.Engine.touch ? 200 : 520;
    const pool = [], live = [];
    for (let i = 0; i < MAX; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      s.visible = false; scene.add(s); pool.push({ s, v: new T.Vector3() });
    }
    function spawn(pos, color, size, life, opt) {
      const p = pool.pop() || live.shift(); if (!p) return;
      opt = opt || {};
      const m = p.s.material;
      m.map = opt.smoke ? smokeTex : glowTex; m.blending = opt.smoke ? T.NormalBlending : T.AdditiveBlending; m.color.setHex(color); m.opacity = opt.alpha || 1; m.needsUpdate = true;
      p.s.position.copy(pos); p.s.scale.setScalar(size); p.s.visible = true;
      p.life = p.max = life; p.size = size; p.grow = opt.grow || 0; p.alpha = opt.alpha || 1; p.g = opt.gravity || 0;
      if (opt.vel) p.v.copy(opt.vel); else p.v.set(0, 0, 0);
      live.push(p);
    }
    const tmp = new T.Vector3();
    // beams and tracers are thin stretched boxes
    const boxG = new T.BoxGeometry(1, 1, 1);
    const beams = [];
    function beam(a, b, color, width, life) {
      const m = new T.Mesh(boxG, new T.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false }));
      const len = a.distanceTo(b); m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.scale.set(width, width, len);
      scene.add(m); beams.push({ m, life, max: life, w: width });
    }
    return {
      spawn, beam,
      muzzle(pos, color, size) { spawn(pos, color, size, 0.07); },
      spark(pos, color, n) {
        for (let i = 0; i < (n || 4); i++) { tmp.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(22); spawn(pos, color, 0.7 + Math.random() * 0.6, 0.25 + Math.random() * 0.2, { vel: tmp, gravity: 30 }); }
      },
      explosion(pos, size) {
        spawn(pos, 0xfff0c0, size * 2.2, 0.16, { grow: size * 8 });
        for (let i = 0; i < 5; i++) { tmp.set(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5).multiplyScalar(size * 3); spawn(pos, 0xff8a2a, size * (0.9 + Math.random()), 0.35 + Math.random() * 0.25, { vel: tmp, grow: size * 2 }); }
        for (let i = 0; i < 4; i++) { tmp.set(Math.random() - 0.5, 0.5 + Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(size * 1.6); spawn(pos, 0x2a2a2a, size * 1.3, 1.1 + Math.random() * 0.7, { vel: tmp, grow: size * 2.2, smoke: true, alpha: 0.7 }); }
      },
      smoke(pos, size, color) { tmp.set((Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2); spawn(pos, color || 0x555555, size, 0.9, { vel: tmp, grow: size * 1.5, smoke: true, alpha: 0.5 }); },
      update(dt) {
        for (let i = live.length - 1; i >= 0; i--) {
          const p = live[i]; p.life -= dt;
          if (p.life <= 0) { p.s.visible = false; live.splice(i, 1); pool.push(p); continue; }
          p.v.y -= p.g * dt; p.s.position.addScaledVector(p.v, dt);
          p.size += p.grow * dt; p.s.scale.setScalar(p.size); p.s.material.opacity = p.alpha * (p.life / p.max);
        }
        for (let i = beams.length - 1; i >= 0; i--) {
          const b = beams[i]; b.life -= dt;
          if (b.life <= 0) { scene.remove(b.m); b.m.material.dispose(); beams.splice(i, 1); continue; }
          const k = b.life / b.max; b.m.material.opacity = k; b.m.scale.x = b.m.scale.y = b.w * (0.4 + 0.6 * k);
        }
      }
    };
  };
})(window.MG);
