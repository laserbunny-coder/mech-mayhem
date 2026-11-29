// Mech Mayhem: the workshop editor, where plates and weapons are built from basic metal shapes
(function (MG) {
  'use strict';
  const T = THREE;
  const DEG = Math.PI / 180;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  MG.newCustom = function (save, type) {
    const n = save.custom.filter(c => c.type === type).length + 1;
    const cp = { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 999), type, name: (type === 'weapon' ? 'Custom gun ' : 'Custom plate ') + n, material: 'steel', shapes: [] };
    if (type === 'weapon') {
      cp.core = save.owned.find(id => MG.CATALOG[id].kind === 'core');
      cp.shapes.push({ s: 'block', p: [0, 0, 0.1], r: [0, 0, 0], sc: [1.1, 1.1, 1.8], c: 0 }, { s: 'tube', p: [0, 0, 1.6], r: [0, 0, 0], sc: [0.7, 0.7, 1.2], c: 3 });
    } else {
      cp.shapes.push({ s: 'plate', p: [0, 0, 0.2], r: [0, 0, 0], sc: [2.4, 2.2, 1.6], c: 0 }, { s: 'wedge', p: [0, 1.35, 0.2], r: [0, 0, 0], sc: [2.4, 0.5, 0.5], c: 1 });
    }
    return cp;
  };

  MG.Editor = function (engine, save, source, onDone) {
    const cp = JSON.parse(JSON.stringify(source));
    const isWeapon = cp.type === 'weapon';
    const scene = new T.Scene();
    scene.background = new T.Color(0x0d1319); scene.fog = new T.Fog(0x0d1319, 30, 70); scene.environment = engine.env;
    scene.add(new T.HemisphereLight(0xdfeaff, 0x30343a, 0.35));
    const key = new T.DirectionalLight(0xffffff, 1.3); key.position.set(6, 12, 9); scene.add(key);
    const grid = new T.GridHelper(20, 20, 0x3b4b5a, 0x1c2630); scene.add(grid);
    const holder = new T.Group(); holder.position.y = 3; scene.add(holder);
    // reference geometry so the builder knows which way is "out" from the mech
    const refMat = new T.MeshStandardMaterial({ color: 0x1a222b, metalness: 0.6, roughness: 0.6 });
    if (isWeapon) {
      const arrow = new T.Mesh(new T.ConeGeometry(0.5, 1.4, 4), new T.MeshBasicMaterial({ color: 0xffb020 })); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.05, 5.4); scene.add(arrow);
      const shaft = new T.Mesh(new T.BoxGeometry(0.16, 0.02, 4), new T.MeshBasicMaterial({ color: 0xffb020 })); shaft.position.set(0, 0.05, 2.8); scene.add(shaft);
    } else {
      const slab = new T.Mesh(new T.BoxGeometry(5.4, 5.4, 0.5), refMat); slab.position.set(0, 0, -0.26); holder.add(slab);
    }
    const camera = new T.PerspectiveCamera(42, engine.w / engine.h, 0.1, 200);
    const orbit = { yaw: 0.75, pitch: 0.3, dist: 13 };
    const mats = MG.makeMats(save.loadout.paint, 0x35c8ff, false, save.loadout);
    let model = null, sel = cp.shapes.length ? 0 : -1, helper = null, body = null, armed = false;

    function rebuild() {
      if (model) holder.remove(model);
      if (helper) { scene.remove(helper); helper = null; }
      model = MG.buildCustomModel(cp, mats).group; holder.add(model);
      const mesh = model.children.find(m => m.userData.shapeIndex === sel);
      if (mesh) { holder.updateMatrixWorld(true); helper = new T.BoxHelper(mesh, 0xffb020); scene.add(helper); }
    }
    function matNote() { const m = MG.CATALOG[cp.material] || MG.CATALOG.steel; return '<b>' + esc(m.name) + ':</b> ' + esc(m.desc) + ' ' + MG.metalLine(m) + '.' + (isWeapon && (m.beam || m.fire || m.blast) ? ' Its special protection only counts on armor plates, not on guns.' : ''); }
    function statsHtml() {
      const st = MG.customStats(cp);
      if (isWeapon) {
        const w = MG.weaponDef({ custom: [cp] }, cp.id);
        return '<div class="stat"><dt>Weight</dt><dd class="num">' + st.weight.toFixed(1) + '<small>t</small></dd></div>' +
          '<div class="stat"><dt>Firepower</dt><dd class="num">' + Math.round(MG.dpsOf(w)) + '<small>/s</small></dd></div>' +
          '<div class="stat"><dt>Barrels</dt><dd class="num">' + st.barrels + '<small>/ ' + MG.MAX_BARRELS + '</small></dd></div>';
      }
      return '<div class="stat"><dt>Weight</dt><dd class="num">' + st.weight.toFixed(1) + '<small>t</small></dd></div>' +
        '<div class="stat"><dt>Armor</dt><dd class="num">+' + st.hp + '</dd></div>' +
        '<div class="stat"><dt>Shapes</dt><dd class="num">' + cp.shapes.length + '<small>/ ' + MG.MAX_SHAPES + '</small></dd></div>';
    }
    const SL = [
      ['Pos X', 'p', 0, -4, 4, 0.05, 1], ['Pos Y', 'p', 1, -4, 4, 0.05, 1], ['Pos Z', 'p', 2, -1, 3.5, 0.05, 1],
      ['Size X', 'sc', 0, 0.2, 4, 0.05, 1], ['Size Y', 'sc', 1, 0.2, 4, 0.05, 1], ['Size Z', 'sc', 2, 0.2, 4, 0.05, 1],
      ['Turn X', 'r', 0, -180, 180, 15, DEG], ['Turn Y', 'r', 1, -180, 180, 15, DEG], ['Turn Z', 'r', 2, -180, 180, 15, DEG]
    ];
    function render() {
      if (!body) return;
      const s = cp.shapes[sel];
      const owned = kind => save.owned.map(id => MG.CATALOG[id]).filter(p => p.kind === kind);
      let h = '<div class="row"><button type="button" id="ed-cancel">Cancel</button><button type="button" class="primary" id="ed-save">Save part</button></div>';
      h += '<label class="field">Name<input type="text" id="ed-name" maxlength="24" value="' + esc(cp.name) + '"></label>';
      h += '<div class="row">';
      if (isWeapon) h += '<label class="field">Weapon core<select id="ed-core">' + owned('core').map(c => '<option value="' + c.id + '"' + (c.id === cp.core ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>';
      h += '<label class="field">Metal<select id="ed-mat">' + owned('material').map(c => '<option value="' + c.id + '"' + (c.id === cp.material ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label></div>';
      h += '<p class="hint" id="ed-matnote">' + matNote() + '</p>';
      h += '<dl class="stats" id="ed-stats">' + statsHtml() + '</dl>';
      h += '<p class="hint">' + (isWeapon ? 'The arrow on the floor shows the firing direction. The core in the middle does the shooting. Add barrels to fire more at once: more rockets per salvo, faster gunfire, a stronger beam or flame, or extra shells. Each barrel adds weight.' : 'The dark slab is the mech. Build outward from it. Bigger and thicker shapes protect more and weigh more.') + ' Drag the view to turn it, and tap a shape to select it.</p>';
      h += '<div class="stack"><div class="group-title">Copy the whole build</div><div class="row"><button type="button" data-copy="top">On top</button><button type="button" data-copy="left">To the left</button><button type="button" data-copy="right">To the right</button></div></div>';
      h += '<div class="stack"><div class="group-title">Add a shape</div><div class="shape-grid">' + Object.keys(MG.SHAPES).filter(k => isWeapon || !MG.SHAPES[k].weaponOnly).map(k => '<button type="button" data-add="' + k + '">' + MG.SHAPES[k].name + '</button>').join('') + '</div></div>';
      if (s) {
        h += '<div class="stack"><div class="group-title">Selected: ' + MG.SHAPES[s.s].name + '</div><div class="sliders">';
        SL.forEach((d, i) => {
          const v = s[d[1]][d[2]] / d[6];
          h += '<label for="ed-s' + i + '">' + d[0] + '</label><input type="range" id="ed-s' + i + '" data-sl="' + i + '" min="' + d[3] + '" max="' + d[4] + '" step="' + d[5] + '" value="' + v + '"><output id="ed-o' + i + '" class="num">' + (d[6] === 1 ? v.toFixed(2) : Math.round(v) + '°') + '</output>';
        });
        h += '</div><div class="seg">' + MG.SHAPE_COLORS.map((c, i) => '<button type="button" data-col="' + i + '" aria-pressed="' + (s.c === i) + '">' + c + '</button>').join('') + '</div>';
        h += '<div class="row"><button type="button" id="ed-dup">Duplicate</button><button type="button" id="ed-mir">Mirror copy</button><button type="button" class="danger" id="ed-del">Remove</button></div></div>';
      } else h += '<p class="hint">No shape selected.</p>';
      body.innerHTML = h;
    }
    function addShape(kind) {
      if (cp.shapes.length >= MG.MAX_SHAPES) { MG.toast('A part can hold up to ' + MG.MAX_SHAPES + ' shapes.'); return; }
      if (kind === 'barrel') {
        const n = cp.shapes.filter(s => s.s === 'barrel').length;
        if (n + 1 >= MG.MAX_BARRELS) { MG.toast('A weapon can have up to ' + MG.MAX_BARRELS + ' barrels, counting the one in the core.'); return; }
        const spot = [[0.55, 0, 1.5], [-0.55, 0, 1.5], [0, 0.55, 1.5]][n];
        cp.shapes.push({ s: 'barrel', p: spot, r: [0, 0, 0], sc: [1, 1, 1.6], c: 3 });
      } else cp.shapes.push({ s: kind, p: [0, 0, isWeapon ? 0 : 0.6], r: [0, 0, 0], sc: [1, 1, 1], c: 0 });
      sel = cp.shapes.length - 1; rebuild(); render();
    }
    // Duplicate everything built so far and set the copy beside or above it, so a multi-barrel gun is a neat stack of identical guns.
    function copyBuild(where) {
      const src = cp.shapes.map(s => JSON.parse(JSON.stringify(s)));
      // the core's own body and barrel are not shapes, so the copy gets stand-ins that look the same and fire too
      if (isWeapon) src.push({ s: 'cyl', p: [0, 0, 0.2], r: [Math.PI / 2, 0, 0], sc: [0.95, 1.6, 0.95], c: 2 }, { s: 'barrel', p: [0, 0, 1.55], r: [0, 0, 0], sc: [0.85, 0.85, 1.3], c: 3 });
      if (!src.length) { MG.toast('Add a shape first, then copy it.'); return; }
      if (cp.shapes.length + src.length > MG.MAX_SHAPES) { MG.toast('That copy would go over the limit of ' + MG.MAX_SHAPES + ' shapes.'); return; }
      const barrels = cp.shapes.filter(s => s.s === 'barrel').length + 1;
      if (isWeapon && barrels * 2 > MG.MAX_BARRELS) { MG.toast('A weapon can have up to ' + MG.MAX_BARRELS + ' barrels, so this build cannot be doubled again.'); return; }
      holder.updateMatrixWorld(true);
      const size = new T.Box3().setFromObject(model).getSize(new T.Vector3());
      const axis = where === 'top' ? 1 : 0, step = (axis ? size.y : size.x) * (where === 'right' ? -1 : 1);
      src.forEach(s => { s.p[axis] += step; cp.shapes.push(s); });
      sel = -1; rebuild(); render();
      MG.toast('Copied. The build is now ' + (cp.shapes.length) + ' shapes.');
    }
    function onInput(e) {
      const t = e.target;
      if (t.dataset.sl !== undefined) {
        const i = +t.dataset.sl, d = SL[i], s = cp.shapes[sel]; if (!s) return;
        s[d[1]][d[2]] = parseFloat(t.value) * d[6];
        document.getElementById('ed-o' + i).textContent = d[6] === 1 ? parseFloat(t.value).toFixed(2) : Math.round(t.value) + '°';
        rebuild(); document.getElementById('ed-stats').innerHTML = statsHtml();
      } else if (t.id === 'ed-name') cp.name = t.value;
      else if (t.id === 'ed-core') { cp.core = t.value; document.getElementById('ed-stats').innerHTML = statsHtml(); }
      else if (t.id === 'ed-mat') { cp.material = t.value; document.getElementById('ed-stats').innerHTML = statsHtml(); document.getElementById('ed-matnote').innerHTML = matNote(); rebuild(); }
    }
    function onClick(e) {
      const t = e.target.closest('button'); if (!t) return;
      const s = cp.shapes[sel];
      if (t.dataset.add) addShape(t.dataset.add);
      else if (t.dataset.copy) copyBuild(t.dataset.copy);
      else if (t.dataset.col !== undefined && s) { s.c = +t.dataset.col; rebuild(); render(); }
      else if (t.id === 'ed-dup' || t.id === 'ed-mir') {
        if (!s) return; if (cp.shapes.length >= MG.MAX_SHAPES) { MG.toast('A part can hold up to ' + MG.MAX_SHAPES + ' shapes.'); return; }
        if (s.s === 'barrel' && cp.shapes.filter(x => x.s === 'barrel').length + 1 >= MG.MAX_BARRELS) { MG.toast('A weapon can have up to ' + MG.MAX_BARRELS + ' barrels, counting the one in the core.'); return; }
        const n = JSON.parse(JSON.stringify(s));
        if (t.id === 'ed-mir') { n.p[0] = -n.p[0]; n.r[1] = -n.r[1]; n.r[2] = -n.r[2]; if (Math.abs(n.p[0]) < 0.05) n.p[0] = 0.6; }
        else n.p[1] = Math.min(2.5, n.p[1] + 0.4);
        cp.shapes.push(n); sel = cp.shapes.length - 1; rebuild(); render();
      } else if (t.id === 'ed-del' && s) { cp.shapes.splice(sel, 1); sel = Math.min(sel, cp.shapes.length - 1); rebuild(); render(); }
      else if (t.id === 'ed-cancel') {
        if (!armed) { armed = true; t.textContent = 'Discard changes?'; return; }
        onDone(null);
      } else if (t.id === 'ed-save') {
        if (!cp.shapes.length) { MG.toast('Add at least one shape before saving.'); return; }
        cp.name = (cp.name || '').trim() || (isWeapon ? 'Custom gun' : 'Custom plate');
        onDone(cp);
      }
    }
    rebuild();
    const ray = new T.Raycaster(), v2 = new T.Vector2();
    return {
      scene, camera, orbit,
      mount(el) { body = el; body.addEventListener('input', onInput); body.addEventListener('click', onClick); render(); },
      unmount() { if (body) { body.removeEventListener('input', onInput); body.removeEventListener('click', onClick); } },
      drag(dx, dy) { orbit.yaw -= dx * 0.008; orbit.pitch = Math.max(-0.3, Math.min(1.3, orbit.pitch + dy * 0.006)); },
      zoom(d) { orbit.dist = Math.max(6, Math.min(24, orbit.dist * (d > 0 ? 1.1 : 0.9))); },
      tap(x, y) {
        v2.set(x / engine.w * 2 - 1, -(y / engine.h) * 2 + 1); ray.setFromCamera(v2, camera);
        const hit = ray.intersectObjects(model.children, false).find(h => h.object.userData.shapeIndex !== undefined);
        const n = hit ? hit.object.userData.shapeIndex : -1;
        if (n !== sel) { sel = n; rebuild(); render(); }
      },
      update() {
        const cy = Math.cos(orbit.pitch);
        camera.position.set(Math.sin(orbit.yaw) * cy * orbit.dist, 3 + Math.sin(orbit.pitch) * orbit.dist, 0.8 + Math.cos(orbit.yaw) * cy * orbit.dist);
        camera.lookAt(0, 3, 0.8);
        if (helper) helper.update();
      }
    };
  };
})(window.MG);
