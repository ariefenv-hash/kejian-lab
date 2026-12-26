/* =====================================================================
   Q3：三维实物（three.js）。所有器材在局部厘米坐标搭建（y 向上、z 朝观众），group.scale = o.s（默认 Q.S）。
   返回 {group, update(state), ...锚点（局部 cm）}；Q3.wp(group, p) → 逻辑坐标 [x, y, z]
   ===================================================================== */
const Q3 = (() => {
  const Q3 = {}, TAU = Math.PI * 2, C = Q.COL;
  /* ---------- 统一材质（按场景缓存） ---------- */
  function mats(c) {
    if (c._qm) return c._qm;
    const { THREE: T, M } = c, P = o => new T.MeshPhysicalMaterial(Object.assign({ envMapIntensity: 1 }, o)), pl = (col, o = {}) => M.plastic(col, Object.assign({ roughness: .38, clearcoat: .5 }, o));
    const coilTex = M.tex(64, 256, (g, w, h) => { for (let y = 0; y < h; y += 4) { const gr = g.createLinearGradient(0, y, 0, y + 4); gr.addColorStop(0, '#5e2a0a'); gr.addColorStop(.45, '#f3b072'); gr.addColorStop(1, '#6a300c'); g.fillStyle = gr; g.fillRect(0, y, w, 4); } }, [6, 4]);
    const windTex = M.tex(64, 1024, (g, w, h) => { g.fillStyle = '#8c6a46'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(255,225,180,.55)'; g.fillRect(0, y, w, 1); g.fillStyle = 'rgba(40,20,5,.45)'; g.fillRect(0, y + 2, w, 1); } });
    const holes = M.tex(256, 128, (g, w, h) => { g.fillStyle = '#d3d7dc'; g.fillRect(0, 0, w, h); for (let x = 16; x < w; x += 32) [[h * .32, 0], [h * .68, 16]].forEach(([y, o]) => { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x + o + .8, y + .8, 5, 0, 7); g.fill(); g.fillStyle = '#1e2124'; g.beginPath(); g.arc(x + o, y, 4.4, 0, 7); g.fill(); }); });
    holes.wrapS = holes.wrapT = T.RepeatWrapping;
    const knurlTex = M.tex(256, 32, (g, w, h) => { g.fillStyle = '#3d4248'; g.fillRect(0, 0, w, h); g.fillStyle = '#16181b'; for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 3, h); });
    const glowTex = M.tex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,200,110,.55)'); gr.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    c._qm = {
      blue: P({ color: C.blue, metalness: .45, roughness: .32, clearcoat: .85, clearcoatRoughness: .22 }), blueDk: P({ color: C.blueDk, metalness: .45, roughness: .35, clearcoat: .7 }),
      red: P({ color: C.red, metalness: .25, roughness: .35, clearcoat: .7 }), nPole: P({ color: C.nPole, metalness: .3, roughness: .35, clearcoat: .7 }), sPole: P({ color: C.sPole, metalness: .3, roughness: .35, clearcoat: .7 }),
      slate: P({ color: C.slate, metalness: .5, roughness: .38, clearcoat: .5 }), black: pl('#17181b', { roughness: .45 }), bake: M.bakelite,
      case: pl('#24262b', { roughness: .4, clearcoat: .6 }), cream: pl(C.cream, { roughness: .42, clearcoat: .35 }), creamDk: pl(C.creamDk, { roughness: .5 }), panel: pl('#2d3036', { roughness: .4 }),
      enamel: M.enamel, porcelain: pl('#efe9dc', { roughness: .25, clearcoat: .9 }), white: pl('#eef0f2', { roughness: .32, clearcoat: .6 }),
      brass: M.brass, copper: M.copper, chrome: M.chrome, steel: M.steel, brushed: M.brushed, alu: M.alu, iron: M.castIron, wood: M.wood, woodPale: M.woodPale, rubber: M.rubber,
      coil: P({ color: '#ffffff', map: coilTex, metalness: .85, roughness: .28 }), wind: P({ map: windTex, metalness: .55, roughness: .38 }), airHoles: P({ color: '#ffffff', map: holes, metalness: .9, roughness: .35 }),
      knurl: P({ map: knurlTex, roughness: .45, clearcoat: .5, metalness: .1 }),
      carbon: P({ color: '#141416', metalness: .1, roughness: .55, clearcoat: .4 }), felt: P({ color: '#101012', metalness: 0, roughness: .95 }),
      glass: P({ color: '#ffffff', transparent: true, opacity: .14, roughness: .03, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.6, depthWrite: false }),
      sensor: pl('#3f6fb5', { roughness: .35, clearcoat: .7 }), green: pl('#17663b', { roughness: .32, clearcoat: .9 }), gold: pl('#d8b23a', { metalness: .5, roughness: .3 }),
      thread: pl(PAL.dark ? '#d8ccae' : '#b5a37c', { roughness: .85, clearcoat: 0 }),
      cap: { r: pl(C.cap.r, { roughness: .3, clearcoat: .7 }), k: pl(C.cap.k, { roughness: .3, clearcoat: .7 }), y: pl(C.cap.y, { roughness: .3, clearcoat: .7 }), g: pl(C.cap.g, { roughness: .3, clearcoat: .7 }), b: M.brass, bl: pl(C.blue) },
      wire: Object.fromEntries(Object.entries(C.wire).map(([k, v]) => [k, pl(v, { roughness: .42, clearcoat: .55 })])),
      glowTex
    };
    return c._qm;
  }
  Q3.mats = mats;
  const put = (parent, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); parent.add(m); return m; };
  const shadowAll = o => { o.traverse(m => { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  function done(c, G, o, R) { G.scale.setScalar(o.s || Q.S); shadowAll(G); if (o.at) { G.position.set(o.at[0], -o.at[1], o.at[2] || 0); c.root.add(G); } R.group = G; R.s = o.s || Q.S; return R; }
  Q3.wp = (obj, p) => { const T = window.THREE; obj.updateWorldMatrix(true, false); const v = new T.Vector3(p[0], p[1], p[2] || 0).applyMatrix4(obj.matrixWorld); return [v.x, -v.y, v.z]; };
  Q3.put = put;
  /* 动态贴图平面：draw(g, w, h, ...args) 以局部单位作画；mesh.userData.paint(...args) 重绘（只在数值变化时调用） */
  function dynPlane(c, w, h, res, draw, o = {}) {
    const T = c.THREE, cv = document.createElement('canvas'); cv.width = Math.round(w * res); cv.height = Math.round(h * res);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshPhysicalMaterial({ map: tex, transparent: !!o.transparent, roughness: o.rough ?? .5, metalness: o.metal || 0, clearcoat: o.clearcoat || 0, envMapIntensity: o.env ?? .45, color: o.color || '#ffffff', emissive: o.emissive ? '#ffffff' : '#000000', emissiveMap: o.emissive ? tex : null, emissiveIntensity: o.emissive || 0 }));
    m.receiveShadow = true; let last = null;
    m.userData.paint = (...a) => { const k = JSON.stringify(a); if (k === last) return; last = k; const g = cv.getContext('2d'); g.textRendering = 'geometricPrecision'; g.setTransform(res, 0, 0, res, 0, 0); g.clearRect(0, 0, w, h); draw(g, w, h, ...a); tex.needsUpdate = true; };
    m.userData.paint(...(o.args || [])); return m;
  }
  Q3.dynPlane = dynPlane;
  const dec = (c, w, h, draw, o) => c.decal(w, h, (g, ...r) => { g.textRendering = 'geometricPrecision'; draw(g, ...r); }, o);   // 贴图文字按几何精度排版（小字号不变形）

  /* ---------- 接线柱（局部 cm，沿 +y；o.face 为 true 时沿 +z 朝观众） ---------- */
  function post3(c, col = 'k', k = 1) {
    const m = mats(c), G = c.group();
    put(G, c.cyl(.55 * k, .6 * k, .26 * k, m.brass, { seg: 6 }), 0, .13 * k, 0);
    put(G, c.cyl(.16 * k, .16 * k, 1.62 * k, m.brass, { seg: 16 }), 0, .81 * k, 0);
    const capM = m.cap[col] || m.cap.k;
    put(G, c.lathe([[0, 0], [.46 * k, 0], [.52 * k, .1 * k], [.52 * k, .76 * k], [.42 * k, .9 * k], [.16 * k, .92 * k], [0, .92 * k]], capM, 24), 0, .42 * k, 0);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, r = c.box(.06 * k, .56 * k, .09 * k, capM); r.rotation.y = -a; put(G, r, Math.cos(a) * .52 * k, .8 * k, Math.sin(a) * .52 * k); }
    G.userData.top = [0, 1.62 * k, 0]; return G;
  }
  Q3.postMesh = post3;
  Q3.post = (c, o = {}) => { const G = post3(c, o.col || 'k'); if (o.face) G.rotation.x = Math.PI / 2; return done(c, G, o, { top: o.face ? [0, 0, 1.62] : [0, 1.62, 0] }); };

  /* ---------- 软导线：mesh 只建一次，set(pts) 原位改写顶点（pts 为逻辑坐标 [x, y, z]，y 向下） ---------- */
  Q3.cable = (c, o = {}) => {
    const T = c.THREE, m = mats(c), N = o.seg || 96, RS = o.rs || 10, r = o.r ?? 2.2, mat = o.mat || m.wire[o.col || 'r'] || m.wire.r;
    const geo = new T.TubeGeometry(new T.LineCurve3(new T.Vector3(0, 0, 0), new T.Vector3(1, 0, 0)), N, r, RS, false);
    const mesh = new T.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; c.root.add(mesh); mesh.frustumCulled = false;
    const pos = geo.attributes.position, nor = geo.attributes.normal, P = new T.Vector3(), nv = new T.Vector3(); let key = '';
    const set = pts => {
      const k = pts.map(p => p.map(v => Math.round(v * 2)).join(',')).join(';'); if (k === key) return; key = k;
      const curve = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], -p[1], p[2] || 0)), false, 'centripetal'), fr = curve.computeFrenetFrames(N, false);
      let idx = 0;
      for (let i = 0; i <= N; i++) { curve.getPointAt(i / N, P); const Nn = fr.normals[i], B = fr.binormals[i];
        for (let j = 0; j <= RS; j++) { const v = j / RS * TAU, sn = Math.sin(v), cs = -Math.cos(v); nv.set(cs * Nn.x + sn * B.x, cs * Nn.y + sn * B.y, cs * Nn.z + sn * B.z).normalize(); nor.setXYZ(idx, nv.x, nv.y, nv.z); pos.setXYZ(idx, P.x + r * nv.x, P.y + r * nv.y, P.z + r * nv.z); idx++; } }
      pos.needsUpdate = nor.needsUpdate = true; geo.computeBoundingSphere();
    };
    if (o.pts) set(o.pts);
    return { mesh, set, group: mesh };
  };
  /* 两点间的软导线控制点（逻辑坐标）：中间向下垂 droop、向前鼓出 bulge */
  Q3.sag = (a, b, droop = 20, bulge = 16, n = 8, floor) => { const out = []; for (let i = 0; i <= n; i++) { const t = i / n, s = Math.sin(Math.PI * t); let y = a[1] + (b[1] - a[1]) * t + s * droop; if (floor != null) y = Math.min(y, floor); out.push([a[0] + (b[0] - a[0]) * t, y, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t + s * bulge]); } return out; };

  /* ---------- 打点计时器（局部 cm：纸带上表面 y = 0，振针 x = 0，纸带中线 z = 0） ---------- */
  Q3.timer = (c, o = {}) => {
    const m = mats(c), G = c.group(), R = {}, kind = o.kind || 'em';
    const plate = (w, h, res, draw, oo) => dynPlane(c, w, h, res, draw, oo);
    if (kind === 'em') {
      put(G, c.box(19.4, 1.2, 6, m.blue, { r: .25 }), -6, -.7, -1.2);
      put(G, c.box(19.6, .12, 6.2, m.blueDk, { r: .05 }), -6, -1.3, -1.2);
      [[-15, -3.6], [-15, 1.2], [2.8, -3.6], [2.8, 1.2]].forEach(([x, z]) => put(G, c.cyl(.45, .5, .3, m.rubber), x, -1.5, z));
      const np = plate(7.6, .8, 60, (g, W, H) => { g.fillStyle = '#d9dde3'; g.fillRect(0, 0, W, H); g.strokeStyle = '#8a9099'; g.lineWidth = .03; g.strokeRect(.02, .02, W - .04, H - .04); g.fillStyle = '#1e2633'; g.font = `700 ${H * .5}px ${SF}`; g.textBaseline = 'middle'; g.fillText('电磁打点计时器', W * .04, H * .52); g.font = `600 ${H * .38}px ${SF}`; g.textAlign = 'right'; g.fillText('J0203  ~8 V  50 Hz', W * .97, H * .54); }, { metal: .7, rough: .35 });
      put(G, np, -9.5, -.72, 1.81);
      [[-15.2, -3.9], [-15.2, 1.3], [3.1, -3.9], [3.1, 1.3]].forEach(([x, z]) => put(G, c.cyl(.28, .28, .1, m.chrome), x, -.06, z));
      put(G, c.box(19, .1, .25, m.steel), -6, -.06, -1.05); put(G, c.box(19, .1, .25, m.steel), -6, -.06, 1.05);
      const disc = c.cyl(1.8, 1.8, .06, m.carbon, { seg: 64 }); put(G, disc, 0, .09, -1.35);
      put(G, c.cyl(.14, .14, 1.3, m.chrome), 0, .1, -1.35); put(G, c.cyl(.3, .3, .12, m.chrome), 0, .14, -1.35);
      put(G, c.box(1.5, 4.0, 1.6, m.slate, { r: .15 }), -10.9, 2.0, -2.6); put(G, c.box(1.4, .8, 3.0, m.slate, { r: .12 }), -10.9, 3.2, -1.3);
      put(G, c.cyl(.35, .35, .3, m.chrome), -10.9, 3.75, -.2);
      put(G, c.cyl(1.25, 1.25, 4.6, m.coil, { axis: 'x', seg: 48 }), -6.6, 3.2, 0);
      [-8.95, -4.25].forEach(x => put(G, c.box(.24, 3.0, 3.0, m.black, { r: .2 }), x, 3.2, 0));
      put(G, c.box(4.0, 1.0, 1.0, m.black, { r: .1 }), -6.6, 1.45, -1.9); put(G, c.box(1.0, 2.9, 1.0, m.black, { r: .1 }), -6.6, .3, -2.6);
      put(G, c.box(2.0, .9, 3.4, m.nPole, { r: .12 }), -1.8, 4.25, -.6); put(G, c.box(2.0, .9, 3.4, m.slate, { r: .12 }), -1.8, 2.15, -.6);
      put(G, c.box(2.0, 3.0, 1.0, m.slate, { r: .15 }), -1.8, 3.2, -2.7); put(G, c.box(2.0, 1.6, 1.0, m.slate, { r: .1 }), -1.8, .9, -2.7);
      const letter = t => plate(.7, .7, 60, (g, W, H) => { g.fillStyle = '#fff'; g.font = `800 ${H * .8}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, W / 2, H * .55); }, { transparent: true });
      put(G, letter('N'), -1.8, 4.25, 1.13); put(G, letter('S'), -1.8, 2.15, 1.13);
      const reed = c.group(); put(G, reed, -10.9, 3.2, 0);
      put(reed, c.box(11.3, .08, .9, m.steel), 11.3 / 2, 0, 0); put(reed, c.box(.5, .3, .9, m.steel), 10.6, -.1, 0);
      put(reed, c.cyl(.07, .02, 2.75, m.chrome, { seg: 16 }), 10.9, -1.4, 0);
      R.reed = reed;
      const pR = post3(c, 'r', .9), pK = post3(c, 'k', .9); put(G, pR, -14.3, -.1, -3.3); put(G, pK, -12.6, -.1, -3.3);
      R.posts = [[-14.3, 1.36, -3.3], [-12.6, 1.36, -3.3]];
    } else {
      put(G, c.box(19.4, 5.5, 7.2, m.white, { r: .6 }), -6, -2.85, -1.4);
      put(G, c.box(19.2, .5, 7.0, m.black, { r: .2 }), -6, -5.4, -1.4);
      [[-15, -4.4], [-15, 1.6], [2.8, -4.4], [2.8, 1.6]].forEach(([x, z]) => put(G, c.cyl(.45, .5, .3, m.rubber), x, -5.7, z));
      const np = plate(12, 2.4, 50, (g, W, H) => { g.fillStyle = C.blue; g.fillRect(0, H * .72, W, H * .14); g.fillStyle = '#29303a'; g.font = `700 ${H * .3}px ${SF}`; g.textBaseline = 'middle'; g.fillText('电火花计时器', W * .02, H * .3); g.font = `600 ${H * .19}px ${SF}`; g.fillStyle = '#596270'; g.fillText('J0204   ~220 V   50 Hz', W * .02, H * .58); }, { transparent: true });
      put(G, np, -8.6, -2.6, 2.21);
      const ledM = new c.THREE.MeshPhysicalMaterial({ color: '#ff3b30', emissive: '#ff2a1f', emissiveIntensity: 0, roughness: .3 });
      const lamp = c.sphere(.32, ledM); lamp.scale.set(1, 1, .5); put(G, lamp, 1.2, -1.6, 2.2); R.led = ledM;
      put(G, c.box(1.3, .8, .3, m.black, { r: .12 }), 1.2, -3.2, 2.25); put(G, c.box(1.0, .4, .2, m.cap.r, { r: .08 }), 1.2, -3.05, 2.38);
      put(G, c.box(19, .1, 2.6, m.steel), -6, -.06, 0);
      put(G, c.cyl(2.0, 2.0, .28, m.felt, { seg: 64 }), 0, .19, -1.5); put(G, c.cyl(.15, .15, 1.6, m.chrome), 0, .3, -1.5); put(G, c.cyl(.42, .42, .16, m.white), 0, .38, -1.5);
      put(G, c.box(1.2, 3.6, 1.2, m.white, { r: .25 }), -.2, 1.5, -4.2); put(G, c.box(1.0, .9, 4.4, m.white, { r: .25 }), -.2, 3.1, -2.2);
      put(G, c.cyl(.36, .36, 1.1, m.cream), 0, 2.3, 0); put(G, c.cyl(.06, .015, 1.7, m.chrome, { seg: 16 }), 0, 1.25, 0);
      const spM = new c.THREE.MeshPhysicalMaterial({ color: '#fff3c0', emissive: '#ffe28a', emissiveIntensity: 6, roughness: .3, transparent: true });
      const spark = c.sphere(.32, spM); put(G, spark, 0, .42, 0); spark.visible = false; R.sparkM = spark;
      put(G, c.cyl(.5, .6, .9, m.black, { axis: 'x' }), -15.9, -3.4, -2.8);
      R.cord = [-16.4, -3.4, -2.8];
    }
    [-14.9, 3].forEach(x => { put(G, c.box(.16, 1.5, 3.2, m.steel, { r: .05 }), x, .9, 0); put(G, c.box(.6, .25, 3.2, m.steel), x, 1.55, 0); put(G, c.box(.16, .2, .9, m.steel), x, .1, -1.3); put(G, c.box(.16, .2, .9, m.steel), x, .1, 1.3); });
    R.update = (st = {}) => { if (R.reed) { const tip = st.power === false ? 0 : Math.sin(st.ph || 0) * .35; R.reed.rotation.z = Math.atan2(tip, 11.3); }
      if (R.sparkM) { const sp = st.spark || 0; R.sparkM.visible = sp > .05; R.sparkM.scale.setScalar(.6 + sp); R.led.emissiveIntensity = st.power ? 1.2 + sp * 3 : 0; } };
    return done(c, G, o, R);
  };

  /* ---------- 力学小车（局部 cm：车尾下沿在轨道面 y = 0，车头向 +x；尺寸见 Q.SPEC.cart） ---------- */
  Q3.cart = (c, o = {}) => {
    const m = mats(c), G = c.group(), S = Q.SPEC.cart, R = { wheels: [], wts: [] }, top = S.clear + S.H, hy = S.clear + S.H / 2, D = 7;
    put(G, c.box(S.L, S.H - .35, D, m.blue, { r: .45 }), S.L / 2, S.clear + (S.H - .35) / 2, 0);
    put(G, c.box(S.L - .6, .35, D + .2, m.brushed, { r: .12 }), S.L / 2, top - .17, 0);
    [2.5, S.L - 2.5].forEach(x => [-2.3, 2.3].forEach(z => put(G, c.cyl(.28, .28, .1, m.chrome), x, top + .02, z)));
    const np = dynPlane(c, 9, 1.1, 50, (g, W, H) => { g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `700 ${H * .62}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('力学小车  200 g', W / 2, H * .55); }, { transparent: true });
    put(G, np, S.L / 2, hy, D / 2 + .02);
    S.wx.forEach(x => [-1, 1].forEach(sz => { const w = c.group(); put(G, w, x, S.wr, sz * (D / 2 + .5)); put(w, c.cyl(S.wr, S.wr, .8, m.rubber, { axis: 'z', seg: 40 }), 0, 0, 0); put(w, c.cyl(S.wr * .55, S.wr * .55, .86, m.chrome, { axis: 'z', seg: 32 }), 0, 0, 0);
      [0, 1, 2].forEach(i => { const sp = c.box(S.wr * 1.05, .14, .05, m.slate); sp.rotation.z = i * Math.PI / 3; put(w, sp, 0, 0, sz * .45); }); R.wheels.push(w); }));
    S.wx.forEach(x => put(G, c.cyl(.16, .16, D + 1.6, m.steel, { axis: 'z' }), x, S.wr, 0));
    put(G, c.box(.6, .36, .6, m.chrome, { r: .08 }), S.L + .3, hy, 0); const hk = c.torus(.38, .09, m.chrome); hk.rotation.x = Math.PI / 2; put(G, hk, S.L + .9, hy, 0);
    put(G, c.box(.55, 2.0, 2.2, m.bake, { r: .1 }), -.27, top - 1.2 - 1.0 + 0, 0);
    for (let i = 0; i < 3; i++) { const w = c.group(); put(G, w, 2.33 + i * 4.67 + 1.835, top + .835, 0); put(w, c.box(3.67, 1.67, 5.3, m.brass, { r: .18 }), 0, 0, 0); put(w, c.box(.33, .67, 5.32, c.M.metal('#7a5a1c', .5)), 0, .5, 0); R.wts.push(w); }
    R.hook = [S.L + 1.28, hy, 0]; R.tail = [-.27, top - 2.2, 0];
    R.update = (st = {}) => { const n = st.n ?? 0; R.wts.forEach((w, i) => { w.visible = i < n; }); R.wheels.forEach(w => { w.rotation.z = -(st.roll || 0); }); };
    R.update({}); return done(c, G, o, R);
  };

  /* ---------- 长木板（局部 cm：左端上表面前后中线为原点，x 沿板向右；板宽 10 cm） ---------- */
  Q3.board = (c, o = {}) => {
    const m = mats(c), G = c.group(), L = o.len || 100, th = o.th || 2, D = o.width || 10;
    put(G, c.box(L, th, D, m.woodPale, { r: .25 }), L / 2, -th / 2, 0);
    if (o.scale !== false) { const rule = dec(c, L - 2, th - .4, (g, w, h) => { g.fillStyle = '#2a2116'; for (let k = 0; k <= L - 2; k++) { const x = k, big = k % 10 === 0, mid = k % 5 === 0, hh = h * (big ? .62 : mid ? .42 : .26); g.fillRect(x - (big ? .06 : .04), 0, big ? .12 : .08, hh); if (big) { g.font = `700 ${h * .36}px ${SF}`; g.fillText(String(k), x + .15, h * .95); } } }, { transparent: true, res: 24 });
      put(G, rule, L / 2, -th / 2, D / 2 + .03); }
    return done(c, G, o, { P: u => [u, 0, 0], len: L });
  };
  Q3.airTrack = (c, o = {}) => {
    const m = mats(c), G = c.group(), L = o.len || 120;
    put(G, c.box(L, 2.6, 2.4, m.alu, { r: .2 }), L / 2, -1.6, 0);
    [-1, 1].forEach(s => { const p = c.box(L, .25, 3.0, m.airHoles); p.rotation.x = s * .62; m.airHoles.map.repeat.set(L / 8, 1); put(G, p, L / 2, -.55, s * 1.05); });
    [[-.6, 0], [L + .6, 0]].forEach(([x]) => put(G, c.box(1.6, 4.4, 5, m.slate, { r: .3 }), x, -1.0, 0));
    put(G, c.box(1.6, 1.2, 1.6, m.black, { r: .2 }), L + 2.2, -1.8, 0);
    return done(c, G, o, { P: u => [u, 0, 0], len: L });
  };
  Q3.glider = (c, o = {}) => {
    const m = mats(c), G = c.group(), L = o.len || 10, f = o.flag ?? 1, R = {};
    [-1, 1].forEach(s => { const p = c.box(L, .35, 3.4, m.alu, { r: .1 }); p.rotation.x = s * .62; put(G, p, 0, -.2 + 1.5, s * 1.2); });
    put(G, c.box(L, .4, 2.0, m.alu, { r: .1 }), 0, 2.75, 0);
    if (f > 0) { R.flag = put(G, c.box(f, 2.5, .12, m.black), 0, 4.2, 0); }
    return done(c, G, o, R);
  };

  /* ---------- 钩码、槽码、砝码 ---------- */
  Q3.hookWeight = (c, o = {}) => {   // 局部 cm：挂钩顶点为原点，本体在下方（−y）
    const m = mats(c), G = c.group(), r = 1.33;
    put(G, c.lathe([[0, 0], [r - .16, 0], [r, .16], [r, 1.65], [r - .2, 1.85], [.36, 1.85], [.28, 2.05], [0, 2.05]], m.brass, 48), 0, -2.55, 0);
    put(G, c.cyl(r + .01, r + .01, .14, c.M.metal('#a77b2a', .35)), 0, -1.75, 0);
    const hk = c.torus(.28, .07, m.brass, Math.PI * 1.65); hk.rotation.set(0, Math.PI / 2, -Math.PI * .32); put(G, hk, 0, -.3, 0);
    put(G, c.cyl(.07, .07, .3, m.brass), 0, -.55, 0);
    const eye = c.torus(.2, .06, m.brass); eye.rotation.y = Math.PI / 2; put(G, eye, 0, -2.78, 0);
    return done(c, G, o, { next: [0, -2.67, 0] });
  };
  function slotDisc(c, mat) { const R0 = 2, r = .43, w = .27, a0 = Math.asin(w / R0), a1 = Math.asin(w / r), pts = [];
    for (let k = 0; k <= 40; k++) { const a = a0 + (TAU - 2 * a0) * k / 40; pts.push([R0 * Math.cos(a), R0 * Math.sin(a)]); }
    for (let k = 0; k <= 12; k++) { const a = TAU - a1 - (TAU - 2 * a1) * k / 12; pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    const ms = c.extrude(pts, .93, mat, { bevel: .12 }); ms.rotation.x = Math.PI / 2; ms.rotation.z = Math.PI / 2; const g = c.group(); g.add(ms); return g; }
  Q3.slotHanger = (c, o = {}) => {   // 局部 cm：挂钩顶为原点；update({n}) 显示 n 片
    const m = mats(c), G = c.group(), R = { discs: [] }, N = o.max || 12;
    const hook = c.torus(.45, .11, m.chrome, Math.PI * 1.7); hook.rotation.set(0, Math.PI / 2, Math.PI * .65); put(G, hook, 0, -.2, 0);
    R.rod = put(G, c.cyl(.14, .14, 1, m.chrome), 0, -1, 0);
    R.tray = put(G, c.cyl(2.33, 2.33, .53, m.steel), 0, -2, 0);
    const dm = c.M.metal('#c9ced6', .26); for (let i = 0; i < N; i++) { const d = slotDisc(c, dm); d.rotation.y = .5 + i * 1.3; put(G, d, 0, 0, 0); R.discs.push(d); }
    R.update = (st = {}) => { const n = st.n ?? 0, rl = 1.33 + n * 1.333; R.rod.scale.y = rl; R.rod.position.y = -.5 - rl / 2; R.tray.position.y = -(1 + n * 1.333 + .33);
      R.discs.forEach((d, i) => { d.visible = i < n; d.position.y = -(1 + i * 1.333 + .58); }); };
    R.update({ n: o.n || 0 }); return done(c, G, o, R);
  };
  Q3.mass = (c, o = {}) => {   // 局部 cm：底面中心为原点
    const m = mats(c), G = c.group(), gm = o.g || 100, d = 2.27 * Math.cbrt(gm / 100), h = d * 1.1, kd = d * .42, kh = d * .42, r = d / 2;
    put(G, c.lathe([[0, 0], [r - .08, 0], [r, .08], [r, h - .1], [r - .1, h], [kd * .28, h], [kd * .28, h + kh * .45], [kd * .5, h + kh * .6], [kd * .5, h + kh * .85], [kd * .3, h + kh], [0, h + kh]], m.brass, 48), 0, 0, 0);
    return done(c, G, o, { top: [0, h + kh, 0] });
  };

  /* ---------- 滑轮（局部 cm：轮心为原点）；o.mount 'clamp'：夹在桌边（o.edge = {dx, dy, th}：桌面右前沿相对轮心的 cm 偏移与桌厚） ---------- */
  Q3.pulley = (c, o = {}) => {
    const m = mats(c), G = c.group(), r = o.r || 1.83, rg = r - .27, R = {};
    const wheel = c.group(); put(G, wheel, 0, 0, 0); R.wheel = wheel;
    const prof = [[.3, -.53], [r, -.53], [r, -.37], [rg, 0], [r, .37], [r, .53], [.3, .53]];
    const wm = c.lathe(prof, m.brushed, 64); wm.rotation.x = Math.PI / 2; wheel.add(wm);
    const face = dynPlane(c, 2 * r - .6, 2 * r - .6, 60, (g, w, h) => { const cx = w / 2, cy = h / 2; g.fillStyle = 'rgba(40,44,52,.85)'; for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.beginPath(); g.arc(cx + Math.cos(a) * r * .45, cy + Math.sin(a) * r * .45, r * .17, 0, TAU); g.fill(); } g.fillStyle = C.red; g.beginPath(); g.arc(cx + Math.cos(Math.PI / 3) * r * .72, cy + Math.sin(Math.PI / 3) * r * .72, r * .085, 0, TAU); g.fill(); }, { transparent: true });
    face.position.z = .545; wheel.add(face);
    put(G, c.cyl(.24, .24, 2.6, m.chrome, { axis: 'z' }), 0, 0, -.5);
    if (o.mount === 'clamp' && o.edge) {
      const e = o.edge, th = e.th || 4, fx = e.dx + 1.5, iron = m.iron, z = -2;
      R.arm = put(G, c.box(1, .8, .66, iron, { r: .15 }), 0, 0, -1.2); R.armZ = -1.2;
      R.bar = put(G, c.box(1.33, 1, 2.3, iron, { r: .25 }), fx, 0, z);
      R.top = put(G, c.box(fx - e.dx + 2.5, 1, 2.3, iron, { r: .25 }), 0, 0, z);
      R.bot = put(G, c.box(fx - e.dx + 2.9, 1.15, 2.3, iron, { r: .25 }), 0, 0, z);
      R.scr = put(G, c.cyl(.37, .37, 4.3, m.chrome), 0, 0, z); R.pad = put(G, c.cyl(.75, .75, .4, m.steel), 0, 0, z);
      R.tb = put(G, c.cyl(.27, .27, 3.7, m.chrome, { axis: 'z' }), 0, 0, z); R.k1 = put(G, c.sphere(.4, m.bake), 0, 0, z - 1.85); R.k2 = put(G, c.sphere(.4, m.bake), 0, 0, z + 1.85);
      R.setEdge = (dx, dy) => { const fx2 = dx + 1.5, top = -.3, bot = -(dy + th + 1.5);
        R.arm.scale.x = Math.max(.1, fx2); R.arm.position.x = fx2 / 2;
        R.bar.scale.y = Math.max(.1, top - bot); R.bar.position.set(fx2, (top + bot) / 2, z);
        R.top.position.set((fx2 + .65 + dx - 2) / 2, -(dy - .45), z); R.top.scale.x = (fx2 + .65 - (dx - 2)) / (fx - e.dx + 2.5);
        R.bot.position.set((fx2 + .65 + dx - 2.4) / 2, bot + .57, z); R.bot.scale.x = (fx2 + .65 - (dx - 2.4)) / (fx - e.dx + 2.9);
        R.scr.position.set(dx - 1, bot + 1.15 - 1.4, z); R.pad.position.set(dx - 1, -(dy + th) - .2, z);
        R.tb.position.set(dx - 1, bot - 1.2 - .4, z); R.k1.position.set(dx - 1, bot - 1.6, z - 1.85); R.k2.position.set(dx - 1, bot - 1.6, z + 1.85); };
      R.setEdge(e.dx, e.dy);
    }
    R.update = (st = {}) => { if (st.phi != null) wheel.rotation.z = -st.phi; if (st.edge && R.setEdge) R.setEdge(st.edge.dx, st.edge.dy); };
    R.rg = rg; return done(c, G, o, R);
  };

  /* ---------- 铁架台（局部 cm：底座底面中心为原点）与十字夹 ---------- */
  Q3.stand = (c, o = {}) => {
    const m = mats(c), G = c.group(), h = o.h || 50, bw = o.bw || 20, bd = o.bd || 13, rx = o.rod ?? -6, rz = o.rodZ ?? -2;
    put(G, c.box(bw, 1.6, bd, m.iron, { r: .45 }), 0, .8, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => put(G, c.cyl(.6, .7, .3, m.rubber), a * (bw / 2 - 1.2), -.1, b * (bd / 2 - 1.2)));
    put(G, c.cyl(1.2, 1.35, 1.0, m.brass), rx, 2.1, rz);
    put(G, c.cyl(.5, .5, h - 1.6, m.chrome), rx, 1.6 + (h - 1.6) / 2, rz); put(G, c.cyl(.55, .55, .4, m.chrome), rx, h, rz);
    const bp = dynPlane(c, 6.5, .9, 40, (g, w, hh) => { g.fillStyle = '#c9ccd1'; g.fillRect(0, 0, w, hh); g.strokeStyle = '#7d828a'; g.lineWidth = .05; g.strokeRect(.03, .03, w - .06, hh - .06); g.fillStyle = '#23262b'; g.font = `700 ${hh * .58}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('铁架台  J1102', w / 2, hh / 2 + .02); }, { metal: .6, rough: .35, env: .6 });
    put(G, bp, bw / 2 - 4.5, .8, bd / 2 + .02);
    return done(c, G, o, { rod: [rx, 0, rz], top: [rx, h, rz] });
  };
  Q3.boss = (c, o = {}) => {   // 局部 cm：立杆轴线上夹持点为原点；横杆沿 ±x（o.len）
    const m = mats(c), G = c.group(), len = o.len ?? 12, dir = len >= 0 ? 1 : -1;
    put(G, c.box(2.2, 2.5, 2.4, m.iron, { r: .35 }), 0, 0, 0);
    put(G, c.cyl(.42, .42, Math.abs(len), m.chrome, { axis: 'x' }), len / 2, 0, 0); put(G, c.sphere(.44, m.chrome), len, 0, 0);
    put(G, c.cyl(.22, .22, 1.8, m.chrome, { axis: 'z' }), 0, .5, 1.6); put(G, c.cyl(.2, .2, 1.8, m.bake, { axis: 'x' }), 0, .5, 2.5);
    put(G, c.cyl(.22, .22, 1.6, m.chrome, { axis: 'x' }), -dir * 1.9, -.5, 0); put(G, c.cyl(.2, .2, 1.8, m.bake, { axis: 'z' }), -dir * 2.7, -.5, 0);
    let end = [len, 0, 0];
    if (o.jaw) { put(G, c.box(1.2, 2.2, 1.6, m.iron, { r: .3 }), len, 0, 0); [-1, 1].forEach(s => put(G, c.box(2.2, .3, 1.4, m.steel, { r: .08 }), len + dir * 1.6, s * .8, 0)); end = [len + dir * 2.2, 0, 0]; }
    return done(c, G, o, { end });
  };

  /* ---------- 刻度尺（局部 cm：0 刻度在刻度边上为原点；o.dir 'h' 尺身在下方 | 'v' 尺身在右方、数值向下） ---------- */
  Q3.ruler = (c, o = {}) => {
    const m = mats(c), G = c.group(), L = o.len || 30, w = o.w || 3, v = o.dir === 'v', kind = o.kind || 'wood', ink = kind === 'steel' ? '#1e2228' : '#2a2116', sd = v ? 1 : -1, sp = o.s || Q.S, ns = sp >= 18 ? 1 : sp >= 9 ? 2 : sp >= 4 ? 5 : 10;   // 竖直：组转 −90°，尺身在局部 +y（画面右侧）
    const body = c.box(L + 2, w, .5, kind === 'steel' ? m.steel : kind === 'clear' ? c.M.acrylic : m.woodPale, { r: .12 }); put(G, body, L / 2, sd * w / 2, -.25);
    const face = dec(c, L + 2, w, (g, ww, hh) => { g.fillStyle = ink;
      for (let k = 0; k <= L * 10; k++) { const u = 1 + k / 10, big = k % 10 === 0, mid = k % 5 === 0, ht = w * (big ? .38 : mid ? .27 : .16); g.fillRect(u - (big ? .03 : .02), v ? hh - ht : 0, big ? .06 : .04, ht);
        if (big && (k / 10) % ns === 0) { g.save(); g.translate(u, v ? hh - w * .62 : w * .62); if (v) g.rotate(-Math.PI / 2); g.font = `700 ${Math.min(.6, w * .22)}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k / 10 + (o.from || 0)), 0, 0); g.restore(); } }
      g.save(); g.translate(.5, v ? hh * .12 : hh * .88); if (v) g.rotate(-Math.PI / 2); g.font = `600 ${w * .15}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.unit ?? 'cm', 0, 0); g.restore(); }, { transparent: true, res: 40 });
    put(G, face, L / 2, sd * w / 2, .02);
    if (v) G.rotation.z = -Math.PI / 2;
    return done(c, G, o, { P: u => [u - (o.from || 0), 0, 0] });
  };

  /* ---------- 光电门（局部 cm：光束中心为原点；门形支架跨在导轨上，光束沿 z） / 数字计时器 / 秒表 ---------- */
  Q3.gate = (c, o = {}) => {
    const m = mats(c), G = c.group(), R = {};
    [-1, 1].forEach(s => put(G, c.box(1.6, 6.8, 1.2, m.blue, { r: .3 }), 0, 1.0 - 2.2 + 3.4 - 1.1, s * 2.8));
    put(G, c.box(2.4, 1.3, 7.0, m.blueDk, { r: .35 }), 0, 4.7, 0);
    const ledM = new c.THREE.MeshPhysicalMaterial({ color: '#7b2a22', emissive: '#ff3b26', emissiveIntensity: 0, roughness: .3 });
    put(G, c.cyl(.3, .3, .3, ledM, { axis: 'z' }), 0, 0, 2.2); put(G, c.cyl(.3, .3, .3, m.black, { axis: 'z' }), 0, 0, -2.2);
    const lab = dynPlane(c, 4.0, .9, 40, (g, w, h) => { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `700 ${h * .6}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('光电门', w / 2, h / 2); }, { transparent: true });
    lab.rotation.z = Math.PI / 2; put(G, lab, 0, 2.2, 3.41);
    put(G, c.cyl(.25, .25, 2, m.black), 0, 6.2, 0); R.cable = [0, 7.2, 0];
    R.update = (st = {}) => { ledM.emissiveIntensity = st.blocked ? 2.5 : 0; ledM.color.set(st.blocked ? '#ff5340' : '#7b2a22'); };
    return done(c, G, o, R);
  };
  Q3.digiTimer = (c, o = {}) => {   // 局部 cm：底面中心为原点，面板朝 +z
    const m = mats(c), G = c.group(), R = {};
    put(G, c.box(16, 8, 9, m.cream, { r: .6 }), 0, 4, 0);
    const face = dynPlane(c, 14.6, 6.6, 30, (g, w, h, text, on) => { g.fillStyle = '#2c3036'; K.rr(g, 0, 0, w, h, .4); g.fill(); Q.lcd(g, .7, .5, 8.6, 3.0, text, { unit: 'ms', glow: on !== false });
      g.fillStyle = '#e9ecef'; g.font = `700 .55px ${SF}`; g.textAlign = 'center'; g.fillText('数字计时器', 11.9, 1.3); g.fillStyle = '#9aa3ae'; g.font = `500 .42px ${SF}`; g.fillText('J0201', 11.9, 2.0);
      ['开始', '清零', '功能'].forEach((t, i) => { g.fillStyle = '#c9ced6'; g.font = `500 .34px ${SF}`; g.fillText(t, 10.2 + i * 1.2, 3.85); }); g.fillText('Ⅰ', 2.1, 4.6); g.fillText('Ⅱ', 4.7, 4.6); }, { args: [o.text ?? '0.00', true], env: .3, rough: .35 });
    put(G, face, 0, 4.3, 4.52);
    ['#4a4f57', C.red, '#4a4f57'].forEach((col, i) => put(G, c.box(.9, .55, .4, c.M.plastic(col, { roughness: .4 }), { r: .15 }), 2.9 + i * 1.2, 4.45, 4.7));
    const P = [[-5.2, 1.6], [-2.6, 1.6]].map(([x, y]) => { const p = post3(c, 'k', .9); p.rotation.x = Math.PI / 2; put(G, p, x, y, 4.5); return [x, y, 4.5 + 1.46]; });
    R.ports = P; R.update = (st = {}) => face.userData.paint(st.text ?? '0.00', st.on !== false);
    return done(c, G, o, R);
  };
  Q3.stopwatch = (c, o = {}) => {   // 局部 cm：表盘中心为原点，表面朝 +z
    const m = mats(c), G = c.group(), Rr = o.r || 2.7, R = {};
    const cs = c.lathe([[0, -.9], [Rr * 1.05, -.9], [Rr * 1.12, -.5], [Rr * 1.13, .2], [Rr * 1.09, .75], [Rr * 1.01, .9], [Rr * .99, .96], [0, .96]], m.chrome); cs.rotation.x = Math.PI / 2; G.add(cs);
    const face = dec(c, 2 * Rr, 2 * Rr, (g, w, h) => { g.save(); g.beginPath(); g.arc(Rr, Rr, Rr, 0, TAU); g.clip(); Q.watchFace(g, Rr, Rr, Rr); g.restore(); }, { transparent: true, res: 90, rough: .7, env: .2, color: '#e6e3dc' });
    put(G, face, 0, 0, .98);
    const hand = (L, w, mat, tail) => { const hg = c.group(); const b = c.box(w, L * (1 + tail), .08, mat, { r: Math.min(w / 2 - .005, .04) }); b.position.set(0, L * (1 - tail) / 2, 0); hg.add(b); return hg; };
    R.big = put(G, hand(Rr * .9, .07, m.red, .22), 0, 0, 1.12);
    R.small = put(G, hand(Rr * .19, .07, c.M.blackPaint, .15), 0, Rr * .33, 1.05);
    put(G, c.sphere(Rr * .045, m.chrome), 0, 0, 1.18);
    const cr = c.cyl(Rr * .99, Rr * .99, .16, m.glass, { axis: 'z' }); cr.castShadow = false; put(G, cr, 0, 0, 1.3);
    put(G, c.cyl(.3, .3, .7, m.chrome), 0, Rr * 1.13 + .35, 0); put(G, c.cyl(.55, .55, .6, m.chrome), 0, Rr * 1.13 + 1.0, 0);
    const loop = c.torus(.55, .1, m.chrome); put(G, loop, 0, Rr * 1.13 + 1.85, 0);
    [-1, 1].forEach(sg => { const b = c.cyl(.22, .22, .55, m.chrome); b.position.set(Math.sin(sg * .75) * Rr * 1.16, Math.cos(sg * .75) * Rr * 1.16, 0); b.rotation.z = -sg * .75; G.add(b); });
    R.update = (st = {}) => { const t = st.t || 0; R.big.rotation.z = -((t % 30) / 30) * TAU; R.small.rotation.z = -((t / 60) / 15) * TAU; };
    return done(c, G, o, R);
  };

  /* ---------- 弹簧测力计（局部 cm：拉环顶端为原点，挂钩在 −y 方向；o.max 量程 N） ---------- */
  Q3.springScale = (c, o = {}) => {
    const m = mats(c), G = c.group(), R = {}, max = o.max || 5, L = 12, y0 = 3.4;
    const ring = c.torus(.65, .11, m.chrome); put(G, ring, 0, -.8, .3);
    put(G, c.cyl(.14, .14, .6, m.chrome), 0, -1.7, .3);
    put(G, c.box(3.2, 16, .5, m.blue, { r: .35 }), 0, -9.9, 0);
    [-1, 1].forEach(s => put(G, c.box(.35, 15.6, .5, m.blue, { r: .12 }), s * 1.42, -9.9, .45));
    put(G, c.box(2.3, 15, .06, m.enamel), 0, -9.9, .29);
    const face = dec(c, 2.3, 15, (g, w, h) => { g.fillStyle = C.ink; for (let i = 0; i <= max * 10; i++) { const yy = y0 - 2.4 + i / (max * 10) * L, big = i % 10 === 0, mid = i % 5 === 0; g.fillRect(1.0, yy - .02, big ? 1.05 : mid ? .78 : .5, big ? .05 : .035); if (big) { g.font = `700 .55px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i / 10), .55, yy); } } g.font = `700 .5px ${SF}`; g.fillText('N', .55, y0 - 2.4 - .7);
      g.fillStyle = '#c8102e'; g.fillRect(.25, h - 1.2, 1.8, .6); g.fillStyle = '#fff'; g.font = `700 .3px ${SF}`; g.fillText('J2104  0～' + max + ' N', 1.15, h - .9); }, { transparent: true, res: 80 });
    put(G, face, 0, -9.9, .33);
    R.spr = c.helix(.3, .05, 16, 1, m.steel); put(G, R.spr, .62 + 1.15 - 1.15, -2.4, .45);
    R.ptr = put(G, c.box(.9, .45, .25, m.chrome, { r: .05 }), .62, 0, .45);
    R.tip = put(G, c.box(.5, .12, .1, m.red), .1, 0, .62);
    R.rod = put(G, c.cyl(.1, .1, 1, m.chrome), .6, 0, .45);
    R.cover = put(G, c.box(2.9, 15.4, .12, m.glass, { r: .05 }), 0, -9.9, .8); R.cover.castShadow = false;
    put(G, c.box(2.6, .5, .6, m.blueDk, { r: .1 }), 0, -17.85, .2);
    R.hookG = c.group(); put(G, R.hookG, .6, 0, .3); const hk = c.torus(.5, .1, m.chrome, Math.PI * 1.25); hk.rotation.z = Math.PI * .95; put(R.hookG, hk, -.5, -.9, 0); put(R.hookG, c.cyl(.1, .1, .6, m.chrome), 0, -.3, 0);
    R.update = (st = {}) => { const F = K.clamp((st.F || 0) + (st.zero || 0), -.1, max * 1.06), py = y0 + F / max * L, ext = F / max * L;
      R.spr.scale.y = Math.max(.5, py - 2.4 - .25); R.ptr.position.y = -py; R.tip.position.y = -py;
      const r0 = py + .25, r1 = 18.1 + ext; R.rod.scale.y = Math.max(.1, r1 - r0); R.rod.position.y = -(r0 + r1) / 2; R.hookG.position.y = -r1; R.hook = [.1, -(r1 + 1.1), .3]; };
    R.update({ F: o.F || 0 }); return done(c, G, o, R);
  };
  /* 力传感器（局部 cm：测钩尖为原点，机身沿 +x） / 木块（局部 cm：底面中心为原点） */
  Q3.forceSensor = (c, o = {}) => {
    const m = mats(c), G = c.group();
    const hk = c.torus(.45, .1, m.chrome, Math.PI * 1.45); hk.rotation.z = Math.PI * .5; put(G, hk, .45, 0, 0);
    put(G, c.cyl(.15, .15, 1.3, m.chrome, { axis: 'x' }), 1.45, 0, 0); put(G, c.box(.5, 1.4, 1.4, m.steel, { r: .1 }), 2.15, 0, 0);
    put(G, c.box(9, 3.6, 2.8, m.sensor, { r: 1.0 }), 6.8, 0, 0);
    const lb = dynPlane(c, 4.6, 2.4, 50, (g, w, h) => { g.fillStyle = '#e9edf2'; K.rr(g, 0, 0, w, h, .35); g.fill(); g.fillStyle = '#1e2a3b'; g.font = `700 .55px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('力传感器', w / 2, h * .38); g.fillStyle = '#4a5568'; g.font = `500 .42px ${SF}`; g.fillText('±50 N', w / 2, h * .74); }, { rough: .4 });
    put(G, lb, 5.7, 0, 1.42);
    const led = c.sphere(.3, c.M.emissive('#35d06a', 1.5)); put(G, led, 9.5, .6, 1.3);
    put(G, c.cyl(.45, .45, 1.0, m.black, { axis: 'x' }), 11.7, 0, 0);
    return done(c, G, o, { cable: [12.2, 0, 0], hook: [0, 0, 0] });
  };
  Q3.block = (c, o = {}) => {
    const m = mats(c), G = c.group(), w = o.w || 8, h = o.h || 4, d = o.d || 5, hk = o.hooks || 'r';
    put(G, c.box(w, h, d, o.pale ? m.woodPale : m.wood, { r: .2 }), 0, h / 2, 0);
    const eye = s => { const e = c.torus(.3, .07, m.steel); e.rotation.y = Math.PI / 2; put(G, e, s * (w / 2 + .45), h / 2, 0); put(G, c.cyl(.07, .07, .3, m.steel, { axis: 'x' }), s * (w / 2 + .1), h / 2, 0); };
    if (hk === 'r' || hk === 'both') eye(1); if (hk === 'l' || hk === 'both') eye(-1);
    return done(c, G, o, { hookR: [w / 2 + .75, h / 2, 0], hookL: [-w / 2 - .75, h / 2, 0], top: [0, h, 0] });
  };

  /* ---------- 学生电源（局部 cm：底面中心为原点，面板朝 +z） ---------- */
  Q3.psu = (c, o = {}) => {
    const m = mats(c), G = c.group(), W = 24, H = 11, D = 16, R = {};
    put(G, c.box(W, H, D, m.cream, { r: .7 }), 0, H / 2, 0);
    put(G, c.box(W - .6, .45, D - .4, m.creamDk, { r: .15 }), 0, .23, 0);
    const face = dynPlane(c, W - 1.6, H - 1.8, 30, (g, w, h) => { g.fillStyle = '#2d3036'; K.rr(g, 0, 0, w, h, .5); g.fill();
      g.fillStyle = '#eef0f2'; g.font = `700 .8px ${SF}`; g.textBaseline = 'middle'; g.fillText('学生电源', .8, 1.0); g.fillStyle = '#a9b1bb'; g.font = `500 .5px ${SF}`; g.fillText('J1202   0～16 V', .8, 2.1);
      const kx = 4.4, ky = 5.5; g.textAlign = 'center'; for (let v = 2; v <= 16; v += 2) { const b = Math.PI * (.75 + (v - 2) / 14 * 1.5); g.fillStyle = '#c9ced6'; g.beginPath(); g.arc(kx + Math.cos(b) * 2.3, ky + Math.sin(b) * 2.3, .07, 0, TAU); g.fill(); g.fillStyle = '#b8bfc8'; g.font = `500 .42px ${SF}`; g.fillText(String(v), kx + Math.cos(b) * 2.95, ky + Math.sin(b) * 2.95); }
      g.fillText('电压 / V', kx, ky + 2.6); g.fillText('电源', 10.3, 2.8); g.fillStyle = '#e9ecef'; g.font = `500 .45px ${SF}`; g.fillText('交流 ~', 15.7, 4.1); g.fillText('直流', 20.6, 4.1); g.font = `700 .6px ${SF}`; g.fillText('−', 19.5, 6.7); g.fillStyle = '#ff8a80'; g.fillText('+', 21.7, 6.7); }, { env: .3, rough: .4, clearcoat: .4 });
    put(G, face, 0, H / 2 + .1, D / 2 + .02);
    R.knob = c.group(); put(G, R.knob, -W / 2 + 5.2, H - 6.3 + 0, D / 2); const kb = c.lathe([[0, 0], [1.5, 0], [1.6, .3], [1.5, 1.1], [1.2, 1.3], [0, 1.35]], m.knurl, 40); kb.rotation.x = Math.PI / 2; R.knob.add(kb); put(R.knob, c.box(.16, .9, .1, m.white), 0, .7, 1.38);
    put(G, c.box(1.8, 1.0, .4, m.black, { r: .15 }), -.9, H - 2.5, D / 2 + .1); R.rocker = put(G, c.box(.85, .8, .3, m.cap.r, { r: .12 }), -.5, H - 2.5, D / 2 + .35);
    R.led = new c.THREE.MeshPhysicalMaterial({ color: '#5c231e', emissive: '#ff2a1f', emissiveIntensity: 0, roughness: .3 }); put(G, c.sphere(.28, R.led), 1.0, H - 2.5, D / 2 + .1);
    const P = {}; [['acA', 2.6, 'y'], ['acB', 5.6, 'y'], ['dcN', 7.9, 'k'], ['dcP', 10.1, 'r']].forEach(([k, x, col]) => { const p = post3(c, col, .9); p.rotation.x = Math.PI / 2; put(G, p, x, 3.2, D / 2); P[k] = [x, 3.2, D / 2 + 1.46]; });
    R.P = P;
    R.update = (st = {}) => { const V = K.clamp(st.V ?? 6, 2, 16); R.knob.rotation.z = -(Math.PI * (.75 + (V - 2) / 14 * 1.5) + Math.PI / 2); R.led.emissiveIntensity = st.on ? 2.2 : 0; R.led.color.set(st.on ? '#ff5a4a' : '#5c231e'); R.rocker.position.x = st.on ? -1.3 : -.5; };
    R.update(o); return done(c, G, o, R);
  };
  /* ---------- 干电池 / 电池盒（局部 cm：底面中心为原点；电池沿 x，正极 +x） ---------- */
  function cell3(c, G, x, y, z) {
    const m = mats(c), L = 6.1, D = 3.4;
    put(G, c.cyl(D / 2, D / 2, L * .8, m.green, { axis: 'x' }), x - L * .1, y, z);
    put(G, c.cyl(D / 2 + .01, D / 2 + .01, L * .2, m.gold, { axis: 'x' }), x + L * .4, y, z);
    put(G, c.cyl(.55, .55, .25, m.steel, { axis: 'x' }), x + L / 2 + .12, y, z);
    const lb = dynPlane(c, 3.6, .7, 50, (g, w, h) => { g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `700 ${h * .6}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1号  1.5 V', w / 2, h / 2); }, { transparent: true });
    put(G, lb, x - .5, y, z + D / 2 + .01);
  }
  Q3.cell = (c, o = {}) => { const G = c.group(); cell3(c, G, 0, 1.7, 0); if ((o.dir || 1) < 0) G.rotation.y = Math.PI; return done(c, G, o, { pos: [(o.dir || 1) * 3.3, 1.7, 0], neg: [-(o.dir || 1) * 3.05, 1.7, 0] }); };
  Q3.battBox = (c, o = {}) => {
    const m = mats(c), G = c.group(), n = o.n || 2, L = 6.1, w = n * (L + .3) + 2.6, D = 4.2;
    put(G, c.box(w, .6, D, m.black, { r: .2 }), 0, .3, 0);
    [-1, 1].forEach(s => { put(G, c.box(w, 2.4, .35, m.black, { r: .12 }), 0, 1.2, s * (D / 2 - .18)); put(G, c.box(.4, 3.4, D, m.black, { r: .12 }), s * (w / 2 - .2), 1.7, 0); });
    for (let i = 0; i < n; i++) cell3(c, G, -w / 2 + 1.3 + (L + .3) * i + L / 2, 2.1, 0);
    const pn = post3(c, 'k', .9), pp = post3(c, 'r', .9); put(G, pn, -w / 2 + .9, 3.4, 0); put(G, pp, w / 2 - .9, 3.4, 0);
    return done(c, G, o, { neg: [-w / 2 + .9, 3.4 + 1.46, 0], pos: [w / 2 - .9, 3.4 + 1.46, 0], w });
  };

  /* ---------- 闸刀开关（局部 cm：底面中心为原点） ---------- */
  Q3.knife = (c, o = {}) => {
    const m = mats(c), G = c.group(), dbl = o.kind === 'spdt', w = dbl ? 12 : 9, d = 4, R = {};
    put(G, c.box(w, 1.2, d, m.porcelain, { r: .3 }), 0, .6, 0);
    const jaw = x => { [-.35, .35].forEach(dz => put(G, c.box(.9, 1.7, .14, m.copper), x, 2.05, dz)); };
    const piv = dbl ? 0 : -w / 2 + 1.6; put(G, c.box(1.0, 1.7, 1.0, m.brass, { r: .1 }), piv, 2.05, 0);
    if (dbl) { jaw(-w / 2 + 1.6); jaw(w / 2 - 1.6); } else jaw(w / 2 - 1.6);
    R.blade = c.group(); put(G, R.blade, piv, 2.5, 0);
    const L = (dbl ? w / 2 - 1.6 : w - 3.2) + .2;
    put(R.blade, c.box(L, .36, .2, m.copper), L / 2, 0, 0);
    const hd = c.lathe([[0, 0], [.45, 0], [.55, .5], [.5, 1.1], [0, 1.25]], m.bake, 24); hd.rotation.z = -Math.PI / 2; put(R.blade, hd, L, 0, 0);
    put(G, c.cyl(.12, .12, 1.4, m.brass, { axis: 'z' }), piv, 2.5, 0);
    const ps = dbl ? [-w / 2 + .5, 1.25, w / 2 - .5] : [-w / 2 + .5, w / 2 - .5];
    R.posts = ps.map(x => { put(G, post3(c, 'b', .8), x, 1.2, d / 2 - .8); return [x, 1.2 + 1.3, d / 2 - .8]; });
    R.update = (st = {}) => { if (dbl) { const p = st.pos || 0; R.blade.rotation.z = p === 1 ? Math.PI : p === 2 ? 0 : Math.PI / 2; } else R.blade.rotation.z = st.on ? 0 : (st.open ?? .7); };
    R.update(o); return done(c, G, o, R);
  };

  /* ---------- 指针式电表 A / V / G（局部 cm：底面中心为原点，表盘朝 +z） ---------- */
  Q3.meter = (c, o = {}) => {
    const m = mats(c), G = c.group(), kind = o.kind || 'A', S = Q.DIAL[kind] || Q.DIAL.A, w = 10, h = 8.6, D = 6, R = {};
    put(G, c.box(w + .4, 1.5, D + 1.4, m.bake, { r: .3 }), 0, .75, .7);
    put(G, c.box(w, h - 1.4, D, m.case, { r: .55 }), 0, 1.4 + (h - 1.4) / 2, 0);
    put(G, c.box(w - .8, 5.6, .2, m.black, { r: .2 }), 0, h - .4 - 2.8, D / 2 + .02);
    const dw = w - 1.1, dh = 5.3;
    const dial = dynPlane(c, dw, dh, 60, (g, ww, hh, hl) => { const sc = hh / 52; g.scale(sc, sc); Q.dialFace(g, ww / sc, 52, kind, { hl }); }, { args: [o.hl ?? null], rough: .7, env: .18, color: '#dcd7ca' });
    put(G, dial, 0, h - .55 - dh / 2, D / 2 + .14);
    const sc = dh / 52, px = 0, py = h - .55 - dh * .95, Rn = (dh * .7 + 2 * sc);
    R.needle = c.group(); put(G, R.needle, px, py, D / 2 + .22);
    put(R.needle, c.box(.06, Rn, .03, c.M.plastic('#111214', { roughness: .4 })), 0, Rn / 2, 0); put(R.needle, c.cyl(.14, .14, .1, c.M.blackPaint, { axis: 'z' }), 0, 0, 0);
    const gl = new c.THREE.Mesh(new c.THREE.PlaneGeometry(w - .9, 5.4), m.glass); put(G, gl, 0, h - .55 - dh / 2, D / 2 + .32);
    put(G, c.cyl(.32, .32, .15, m.chrome, { axis: 'z' }), 0, 2.1, D / 2 + .05); put(G, c.box(.45, .07, .05, m.black), 0, 2.1, D / 2 + .13);
    const nm = dynPlane(c, 4, .5, 50, (g, ww, hh) => { g.fillStyle = 'rgba(220,222,226,.6)'; g.font = `500 ${hh * .6}px ${SF}`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(S.name, ww, hh / 2); }, { transparent: true });
    put(G, nm, w / 2 - 2.5, 1.75, D / 2 + .02);
    const n = S.posts.length, xs = n === 2 ? [-2.6, 2.6] : [-3.3, 0, 3.3];
    R.posts = S.posts.map(([lab, col], i) => { put(G, post3(c, col, .85), xs[i], 1.5, D / 2 + .7 - .2); return { p: [xs[i], 1.5 + 1.38, D / 2 + .5], lab }; });
    const labs = dynPlane(c, w, .8, 50, (g, ww, hh) => { g.font = `700 ${hh * .7}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; S.posts.forEach(([lab], i) => { g.fillStyle = lab === '−' ? '#d9dce1' : '#ff9a8f'; g.fillText(lab, ww / 2 + xs[i] + .95, hh / 2); }); }, { transparent: true });
    put(G, labs, 0, .7, D / 2 + 1.41);
    R.update = (st = {}) => { R.needle.rotation.z = -Q.dialAngle(kind, st.f || 0); if ('hl' in st) dial.userData.paint(st.hl ?? null); };
    R.update({ f: o.f || 0 }); return done(c, G, o, R);
  };

  /* ---------- 滑动变阻器（局部 cm：底面中心为原点，瓷管沿 x） ---------- */
  Q3.rheostat = (c, o = {}) => {
    const m = mats(c), G = c.group(), L = o.len || 17, hw = L / 2 + .9, R = {};
    put(G, c.box(2 * hw + 3.8, .5, 4.6, m.slate, { r: .15 }), 0, .25, 0);
    [-1, 1].forEach(s => put(G, c.box(.9, 6.6, 4.2, m.slate, { r: .2 }), s * hw, 3.3, 0));
    put(G, c.cyl(1.6, 1.6, L, m.wind, { axis: 'x', seg: 40 }), 0, 3.2, 0);
    [-1, 1].forEach(s => put(G, c.cyl(1.8, 1.8, .5, m.porcelain, { axis: 'x' }), s * (L / 2 + .1), 3.2, 0));
    put(G, c.cyl(.23, .23, 2 * hw + .6, m.chrome, { axis: 'x' }), 0, 6.95, 0);
    R.slider = c.group(); put(G, R.slider, 0, 0, 0);
    put(R.slider, c.box(2.2, 1.6, 1.8, m.brushed, { r: .25 }), 0, 6.8, 0); put(R.slider, c.box(.4, 1.9, .5, m.copper), 0, 5.55, 0);
    put(R.slider, c.cyl(.5, .55, 1.1, m.bake), 0, 8.1, 0);
    const pp = (x, y, z, k) => { put(G, post3(c, 'b', k), x, y, z); return [x, y + 1.62 * k, z]; };
    R.A = pp(-hw - 1.2, .5, 1.2, .8); R.B = pp(hw + 1.2, .5, 1.2, .8); R.C = pp(-hw, 7.1, 0, .6); R.D = pp(hw, 7.1, 0, .6);
    const lb = dynPlane(c, 4, .6, 50, (g, w, h) => { g.fillStyle = 'rgba(240,236,226,.75)'; g.font = `600 ${h * .65}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('20 Ω  2 A', w / 2, h / 2); }, { transparent: true });
    put(G, lb, 0, .25, 2.31);
    R.update = (st = {}) => { const t = K.clamp(st.t ?? .5, 0, 1); R.slider.position.x = -L / 2 + .6 + (L - 1.2) * t; };
    R.update(o); return done(c, G, o, R);
  };
  /* ---------- 电阻箱（局部 cm：底面中心为原点，面板朝 +z）/ 定值电阻 ---------- */
  Q3.resBox = (c, o = {}) => {
    const m = mats(c), G = c.group(), n = o.n || 4, w = n * 4.2 + 5, h = 9.5, D = 9, R = {};
    put(G, c.box(w, h, D, m.wood, { r: .5 }), 0, h / 2, 0);
    const muls = n === 6 ? [10000, 1000, 100, 10, 1, .1] : n === 5 ? [10000, 1000, 100, 10, 1] : [1000, 100, 10, 1];
    const face = dynPlane(c, w - 1.2, h - 2.0, 30, (g, ww, hh) => { g.fillStyle = C.bake; K.rr(g, 0, 0, ww, hh, .3); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle';
      muls.forEach((mm, i) => { const kx = 1.9 + 4.2 * i + .1, ky = 3.6; g.fillStyle = 'rgba(235,235,230,.8)'; g.font = `600 .42px ${SF}`; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k / 10 * TAU; g.fillText(String(k), kx + Math.cos(a) * 1.95, ky + Math.sin(a) * 1.95); } g.fillStyle = '#e9ecef'; g.font = `600 .48px ${SF}`; g.fillText('×' + (mm < 1 ? '0.1' : mm), kx, ky + 2.75); });
      g.fillStyle = 'rgba(235,235,230,.6)'; g.textAlign = 'right'; g.font = `500 .42px ${SF}`; g.fillText('ZX21  电阻箱', ww - .4, .45); }, { env: .3, rough: .4 });
    put(G, face, 0, h - .6 - (h - 2.0) / 2, D / 2 + .02);
    R.knobs = muls.map((mm, i) => { const kg = c.group(); put(G, kg, -w / 2 + 2.5 + 4.2 * i + .1, h - 4.2, D / 2); const k = c.lathe([[0, 0], [1.3, 0], [1.3, .7], [1.05, .95], [0, .95]], m.knurl, 32); k.rotation.x = Math.PI / 2; kg.add(k); put(kg, c.box(.18, .8, .1, m.white), 0, .5, .98); return kg; });
    R.posts = [-1, 1].map(s => { const p = post3(c, 'b', .9); p.rotation.x = Math.PI / 2; put(G, p, s * (w / 2 - 2), .75, D / 2); return [s * (w / 2 - 2), .75, D / 2 + 1.46]; });
    R.update = (st = {}) => { const Rv = Math.round((st.R || 0) * 10) / 10; R.knobs.forEach((k, i) => { const d = Math.floor(Rv / muls[i] + 1e-6) % 10; k.rotation.z = -d / 10 * TAU; }); };
    R.update(o); return done(c, G, o, R);
  };
  Q3.resistor = (c, o = {}) => {
    const m = mats(c), G = c.group(), w = 8, R = {};
    put(G, c.box(w, 1.0, 3, m.porcelain, { r: .25 }), 0, .5, 0);
    [-1, 1].forEach(s => { const lead = c.tube([[s * (w / 2 - .9), -1.6, 0], [s * (w / 2 - .9), -2.6, 0], [s * 1.9, -2.6, 0]].map(p => new c.THREE.Vector3(p[0], -p[1], p[2])), .05, m.steel, { seg: 16 }); G.add(lead); });
    const tex = dynPlane(c, 1.4, 4.4, 60, (g, ww, hh, Rv) => { const gr = g.createLinearGradient(0, 0, ww, 0); gr.addColorStop(0, '#cdb27c'); gr.addColorStop(.5, '#ecd8a8'); gr.addColorStop(1, '#cdb27c'); g.fillStyle = gr; g.fillRect(0, 0, ww, hh); Q.bands(Rv).forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i < 3 ? .75 + i * .65 : 3.15, ww, .32); }); }, { args: [o.R || 10] });
    const pts = []; for (let i = 0; i <= 24; i++) { const y = -2.1 + 4.2 * i / 24, t = Math.abs(y) / 2.1; pts.push([i === 0 || i === 24 ? 0 : (t > .8 ? .7 - (t - .8) / .2 * .3 : .6), y]); }
    const body = c.lathe(pts, new c.THREE.MeshPhysicalMaterial({ map: tex.material.map, roughness: .45, clearcoat: .6 }), 32); body.rotation.z = Math.PI / 2; put(G, body, 0, 2.6, 0); R.tex = tex;
    R.posts = [-1, 1].map(s => { put(G, post3(c, 'b', .7), s * (w / 2 - .9), 1.0, 0); return [s * (w / 2 - .9), 1.0 + 1.13, 0]; });
    R.update = (st = {}) => { if (st.R) tex.userData.paint(st.R); };
    return done(c, G, o, R);
  };

  /* ---------- 小灯泡与灯座（局部 cm：底面中心为原点） ---------- */
  Q3.bulb = (c, o = {}) => {
    const m = mats(c), G = c.group(), T = c.THREE, w = 7.5, cy = 6.1, R0 = 1.55, R = {};
    put(G, c.box(w, 1.0, 4, m.wood, { r: .25 }), 0, .5, 0);
    put(G, c.box(3.2, 1.6, 2.6, m.bake, { r: .3 }), 0, 1.8, 0);
    put(G, c.cyl(.85, .85, 1.55, m.brass, { seg: 32 }), 0, 3.35, 0);
    R.glass = new T.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .24, roughness: .03, clearcoat: 1, envMapIntensity: 1.5, emissive: '#ffcf7a', emissiveIntensity: 0, depthWrite: false });
    const pts = [[0, 0], [.62, 0], [.62, .35]]; const a0 = -Math.acos(.62 / R0); for (let i = 0; i <= 24; i++) { const a = a0 + (Math.PI / 2 - a0) * i / 24; pts.push([Math.max(0, R0 * Math.cos(a)), (cy - 4.1) + R0 * Math.sin(a)]); }
    const gb = c.lathe(pts, R.glass, 40); gb.castShadow = false; put(G, gb, 0, 4.1, 0);
    R.fil = new T.MeshPhysicalMaterial({ color: '#555b62', emissive: '#ffd27a', emissiveIntensity: 0, roughness: .5 });
    const fil = c.tube([[-.45, 5.95, 0], [-.22, 6.25, 0], [0, 5.95, 0], [.22, 6.25, 0], [.45, 5.95, 0]].map(p => new T.Vector3(...p)), .05, R.fil, { seg: 30 }); G.add(fil); R.filMesh = fil;
    [-1, 1].forEach(s => G.add(c.tube([new T.Vector3(s * .3, 4.1, 0), new T.Vector3(s * .45, 5.95, 0)], .03, m.steel, { seg: 6 })));
    R.glow = new T.Sprite(new T.SpriteMaterial({ map: m.glowTex, color: '#ffffff', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); put(G, R.glow, 0, cy, .6);
    [-1, 1].forEach(s => G.add(c.tube([[s * (w / 2 - .9), 1.5, .3], [s * (w / 2 - .9), 1.9, .3], [s * 1.6, 1.9, .3]].map(p => new T.Vector3(...p)), .06, m.steel, { seg: 12 })));
    R.posts = [-1, 1].map(s => { put(G, post3(c, 'b', .7), s * (w / 2 - .9), 1.0, .3); return [s * (w / 2 - .9), 2.13, .3]; });
    R.center = [0, cy, 0];
    R.update = (st = {}) => { const k = st.burnt ? 0 : K.clamp(st.glow || 0, 0, 1.6), e = k < .04 ? 0 : k; R.fil.emissiveIntensity = e * 4; R.glass.emissiveIntensity = e * .35; R.glass.opacity = .24 + Math.min(.3, e * .2); R.glow.material.opacity = Math.min(.6, e * .45); const sc = 2.4 + 5.2 * Math.min(1.6, e); R.glow.scale.set(sc, sc, 1); R.filMesh.visible = !st.burnt; R.glass.color.set(st.burnt ? '#9a958c' : '#ffffff'); };
    R.update(o); return done(c, G, o, R);
  };

  /* ---------- 验电器（局部 cm：底面中心为原点；外壳圆筒轴沿 z） ---------- */
  Q3.electroscope = (c, o = {}) => {
    const m = mats(c), G = c.group(), Rc = 5.6, cy = 7.4, R = {};
    put(G, c.box(8.4, 1.3, 6, m.iron, { r: .4 }), 0, .65, 0); put(G, c.cyl(.5, .5, .8, m.brass), 0, 1.6, 0);
    const ring = c.cyl(Rc, Rc, 4, m.iron, { axis: 'z', open: true, seg: 48 }); ring.material = m.iron; put(G, ring, 0, cy, 0);
    put(G, c.torus(Rc * .93, .25, m.slate), 0, cy, 2); put(G, c.torus(Rc * .93, .25, m.slate), 0, cy, -2);
    const back = c.cyl(Rc * .95, Rc * .95, .1, c.M.plastic(PAL.dark ? '#2a2e34' : '#e9e5da', { roughness: .8 }), { axis: 'z' }); put(G, back, 0, cy, -1.95);
    const gl = c.cyl(Rc * .93, Rc * .93, .08, m.glass, { axis: 'z' }); gl.castShadow = false; put(G, gl, 0, cy, 2.05);
    put(G, c.cyl(.75, .75, 1.3, c.M.plastic('#e8e2d2', { roughness: .5 })), 0, cy + Rc + .2, 0);
    put(G, c.cyl(.17, .17, 15.2 - cy, m.brass), 0, cy + (15.2 - cy) / 2, 0);
    put(G, c.sphere(1.1, m.brass), 0, 15.6, 0);
    const lm = c.M.metal('#e8c368', .3); R.leaves = [-1, 1].map(s => { const lg = c.group(); put(G, lg, 0, cy - .2, 0); put(lg, c.box(.5, 3.6, .02, lm), 0, -1.8, 0); return lg; });
    R.ball = [0, 15.6, 0];
    R.update = (st = {}) => { const a = K.clamp(st.spread || 0, 0, 1.4); R.leaves[0].rotation.z = -a / 2; R.leaves[1].rotation.z = a / 2; };
    R.update(o); return done(c, G, o, R);
  };

  /* ---------- 条形磁铁（局部 cm：中心为原点，N 极 +x）/ 蹄形磁铁（局部 cm：两极端面中点为原点，开口朝 +y） ---------- */
  function letter(c, t, size) { return dynPlane(c, size, size, 60, (g, w, h) => { g.fillStyle = '#fff'; g.font = `800 ${h * .8}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h * .55); }, { transparent: true }); }
  Q3.barMagnet = (c, o = {}) => {
    const m = mats(c), G = c.group(), L = o.len || 10, w = o.w || 2, d = o.d || 1.2;
    put(G, c.box(L / 2, w, d, m.nPole, { r: .12 }), L / 4, 0, 0); put(G, c.box(L / 2, w, d, m.sPole, { r: .12 }), -L / 4, 0, 0);
    put(G, letter(c, 'N', w * .7), L / 2 - w * .45, 0, d / 2 + .01); put(G, letter(c, 'S', w * .7), -L / 2 + w * .45, 0, d / 2 + .01);
    put(G, letter(c, 'N', w * .7), L / 2 - w * .45, w / 2 + .01, 0).rotation.x = -Math.PI / 2; put(G, letter(c, 'S', w * .7), -L / 2 + w * .45, w / 2 + .01, 0).rotation.x = -Math.PI / 2;
    return done(c, G, o, { N: [L / 2, 0, 0], S: [-L / 2, 0, 0] });
  };
  Q3.uMagnet = (c, o = {}) => {   // 局部 cm：两极端面中点为原点，开口朝 +y，弯头在下方
    const m = mats(c), G = c.group(), gap = o.gap || 3, t = o.w || 1.6, L = o.len || 7, ro = gap / 2 + t, ri = gap / 2, rm = ri + t / 2, d = o.d || 1.6, steel = c.M.metal('#b9c0c8', .3), yb = L - ro;
    const shp = [];   // 逻辑坐标（y 向下）：弯头圆心在 (0, yb)
    for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; shp.push([Math.cos(a) * ro, yb + Math.sin(a) * ro]); }
    for (let i = 24; i >= 0; i--) { const a = Math.PI * i / 24; shp.push([Math.cos(a) * ri, yb + Math.sin(a) * ri]); }
    put(G, c.extrude(shp, d, steel, { bevel: .08 }), 0, 0, 0);
    const nL = o.nFirst === false ? 1 : -1, pl = L * .4;
    [[nL, m.nPole, 'N'], [-nL, m.sPole, 'S']].forEach(([sx, mat, t2]) => { put(G, c.box(t, pl, d + .02, mat, { r: .08 }), sx * rm, -pl / 2, 0); put(G, c.box(t, yb - pl + .05, d, steel), sx * rm, -(pl + (yb - pl) / 2), 0); put(G, letter(c, t2, t * .7), sx * rm, -L * .18, d / 2 + .09); });
    return done(c, G, o, { N: [nL * rm, 0, 0], S: [-nL * rm, 0, 0] });
  };
  /* ---------- 小磁针（局部 cm：转轴底座中心为原点，磁针水平转动；update({ang}) 中 ang 为俯视画面方向角） ---------- */
  Q3.compass = (c, o = {}) => {
    const m = mats(c), G = c.group(), r = o.r || 1.6, R = {};
    put(G, c.cyl(.9, 1.1, .4, m.wood), 0, .2, 0); put(G, c.cyl(.06, .06, 1.6, m.brass), 0, 1.2, 0);
    R.needle = c.group(); put(G, R.needle, 0, 2.05, 0);
    const half = (col, s) => { const sh = [[0, -r * .2], [s * r, 0], [0, r * .2]]; const ms = c.extrude(sh, .08, col, { bevel: .02 }); ms.rotation.x = -Math.PI / 2; R.needle.add(ms); };
    half(m.nPole, 1); half(m.sPole, -1); put(R.needle, c.cyl(.14, .1, .2, m.brass), 0, .05, 0);
    R.update = (st = {}) => { const a = st.ang ?? -Math.PI / 2; R.needle.rotation.y = -a; };
    R.update(o); return done(c, G, o, R);
  };
  /* ---------- 线圈 / 螺线管（局部 cm：线圈中心为原点，轴沿 x；o.base 带木底座与接线柱，底座底面在 y = −(r + 1.8)） ---------- */
  Q3.coil = (c, o = {}) => {
    const m = mats(c), G = c.group(), L = o.len || 8, r = o.r || 2.2, n = o.n || 14, R = {};
    put(G, c.cyl(r - .25, r - .25, L + .4, m.bake, { axis: 'x', seg: 40 }), 0, 0, 0);
    [-1, 1].forEach(s => put(G, c.cyl(r + .5, r + .5, .35, m.bake, { axis: 'x', seg: 40 }), s * (L / 2 + .2), 0, 0));
    const hx = c.helix(r, Math.min(.13, L / n * .4), n, L, m.copper); hx.rotation.z = Math.PI / 2; put(G, hx, -L / 2, 0, 0);
    if (o.core) put(G, c.cyl(r * .45, r * .45, L + 2.8, m.iron, { axis: 'x' }), 0, 0, 0);
    if (o.base) { put(G, c.box(L + 6, 1.2, 6, m.wood, { r: .25 }), 0, -(r + 1.2), 0); put(G, c.box(L + 1.2, .6, 3, m.bake, { r: .1 }), 0, -(r + .35), 0);
      R.posts = [-1, 1].map(s => { put(G, post3(c, 'b', .7), s * (L / 2 + 2), -(r + .6), 1.5); return [s * (L / 2 + 2), -(r + .6) + 1.13, 1.5]; });
      [-1, 1].forEach(s => G.add(c.tube([[s * (L / 2 - .1), -r * .6, .5], [s * (L / 2 + 1.2), -r * .5, 1.2], [s * (L / 2 + 2), -(r + .6) + 1.1, 1.5]].map(p => new c.THREE.Vector3(...p)), .07, m.copper, { seg: 16 }))); }
    R.ends = [[-L / 2 - .2, -r * .9, 0], [L / 2 + .2, -r * .9, 0]];
    return done(c, G, o, R);
  };

  /* ---------- 多用电表 MF47（几何 Q.MF47.geom，逻辑像素单位；前面板 z = 0） / 表笔 / 香蕉插头 ---------- */
  const glass3 = c => c.M.__glass || (c.M.__glass = new c.THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .12, roughness: .03, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.7, depthWrite: false }));
  const L3 = (ob, x, y, z = 0) => { ob.position.set(x, -y, z); return ob; };
  const tame = (ms, col, env = .5) => { ms.material.color.set(col); ms.material.envMapIntensity = env; return ms; };
  Q3.multimeter = (c, G) => {
    const { THREE: T, M } = c, MF = Q.MF47, POS = MF.POS, u = G.u, W = G.W, H = G.Hb, D = G.D, grp = c.group(), add = (ms, x, y, z) => { L3(ms, x, y, z); grp.add(ms); return ms; };
    const shellM = M.plastic('#202227', { roughness: .42, clearcoat: .35, clearcoatRoughness: .45 });
    add(c.box(W, H, D, shellM, { r: 20 * u }), W / 2, H / 2, -D / 2);
    const pl = dec(c, W - 16 * u, H - 16 * u, (g, w, h) => {
      g.clearRect(0, 0, w, h); const ox = -8 * u, oy = -8 * u, X = v => v + ox, Y = v => v + oy;
      g.fillStyle = 'rgba(255,255,255,.035)'; K.rr(g, X(12 * u), Y(270 * u), W - 24 * u, H - 282 * u, 20 * u); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.stroke();
      g.font = `italic 800 ${22 * u}px ${SF}`; g.fillStyle = '#e53935'; g.textBaseline = 'middle'; g.fillText('MF47', X(26 * u), Y(296 * u));
      K.M.engrave(g, 'N    hFE    P', X(129 * u), Y(314 * u), { size: 8 * u, col: 'rgba(230,232,236,.7)' });
      K.M.engrave(g, '0 Ω ADJ', X(G.zx - G.x), Y(G.zy - G.y - 32 * u), { size: 10 * u, col: '#9be7a5', bold: true });
      const cx = X(G.cx - G.x), cy = Y(G.cy - G.y);
      g.fillStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.arc(cx, cy, 116 * u, 0, Math.PI * 2); g.fill();
      const band = (a0, a1, col) => { g.save(); g.strokeStyle = col; g.lineWidth = 3 * u; g.globalAlpha = .8; g.beginPath(); g.arc(cx, cy, 108 * u, (a0 - 90) * Math.PI / 180, (a1 - 90) * Math.PI / 180); g.stroke(); g.restore(); };
      band(-84, -16, '#e9ecef'); band(-140, -100, '#e9ecef'); band(16, 70, '#ff8a80'); band(100, 154, '#9be7a5');
      POS.forEach(p => { const a = p.a * Math.PI / 180, col = p.k === 'acv' ? '#ff8a80' : p.k === 'ohm' ? '#9be7a5' : '#eef0f2';
        K.text(g, p.k === 'off' ? 'OFF' : `$${p.t}$`, cx + 92 * u * Math.sin(a), cy - 92 * u * Math.cos(a), { size: 12.5 * u, align: 'center', color: col, noObs: true, bold: p.k === 'off' });
        g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.arc(cx + 72 * u * Math.sin(a), cy - 72 * u * Math.cos(a), 1.7 * u, 0, Math.PI * 2); g.fill(); });
      const gl = (t, a, r, col) => { const XX = cx + r * u * Math.sin(a * Math.PI / 180), YY = cy - r * u * Math.cos(a * Math.PI / 180); K.text(g, t, XX, YY, { size: 14 * u, align: 'center', color: col, bold: true, noObs: true }); return [XX, YY]; };
      const [dx, dy] = gl('$@r{V}$', -50, 132, '#eef0f2'); MF.dcSym(g, dx + 8 * u, dy - 3 * u, 14 * u, '#eef0f2');
      const [mx, my] = gl('$@r{mA}$', -120, 134, '#eef0f2'); MF.dcSym(g, mx + 14 * u, my - 3 * u, 14 * u, '#eef0f2');
      gl('$@r{V}$～', 43, 132, '#ff8a80'); gl('$Ω$', 127, 132, '#9be7a5');
      G.jacks.forEach(j => { if (j.sign) K.text(g, `$${j.sign}$`, X(j.x - G.x - 28 * u), Y(j.y - G.y), { size: 17 * u, align: 'center', color: '#eef0f2', noObs: true }); if (j.lab) K.M.engrave(g, j.lab, X(j.x - G.x), Y(j.y - G.y - 24 * u), { size: 9 * u, col: 'rgba(235,238,242,.75)' }); });
    }, { transparent: true, res: 4 });
    add(pl, W / 2, H / 2, .4);
    const sh = new T.Shape(), rr = (s, x0, y0, w, h, r) => { s.moveTo(x0 + r, -y0); s.lineTo(x0 + w - r, -y0); s.quadraticCurveTo(x0 + w, -y0, x0 + w, -(y0 + r)); s.lineTo(x0 + w, -(y0 + h - r)); s.quadraticCurveTo(x0 + w, -(y0 + h), x0 + w - r, -(y0 + h)); s.lineTo(x0 + r, -(y0 + h)); s.quadraticCurveTo(x0, -(y0 + h), x0, -(y0 + h - r)); s.lineTo(x0, -(y0 + r)); s.quadraticCurveTo(x0, -y0, x0 + r, -y0); };
    rr(sh, 11 * u, 11 * u, 350 * u, 254 * u, 18 * u); const hole = new T.Path(); rr(hole, 22 * u, 22 * u, 328 * u, 232 * u, 12 * u); sh.holes.push(hole);
    const bz = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 5 * u, bevelEnabled: true, bevelSize: 1.2 * u, bevelThickness: 1.2 * u, bevelSegments: 3, curveSegments: 16 }), M.plastic('#0e0f11', { roughness: .25, clearcoat: .9 }));
    bz.castShadow = true; bz.receiveShadow = true; grp.add(bz);
    const face = dec(c, 328 * u, 232 * u, (g) => MF.face(g, 0, 0, u, { real: true }), { res: 4, rough: .7 }); tame(face, '#dedbd3'); add(face, 186 * u, 138 * u, .6);
    const nv = new T.Group(); L3(nv, G.dial.px - G.x, G.dial.py - G.y, 2.4 * u); grp.add(nv);
    const ns = new T.Shape([new T.Vector2(-1.7 * u, -9 * u), new T.Vector2(1.7 * u, -9 * u), new T.Vector2(.7 * u, 150 * u), new T.Vector2(.25 * u, 197 * u), new T.Vector2(-.25 * u, 197 * u), new T.Vector2(-.7 * u, 150 * u)]);
    const nm = new T.Mesh(new T.ExtrudeGeometry(ns, { depth: .7 * u, bevelEnabled: false }), M.plastic('#0b0c0e', { roughness: .4 })); nm.castShadow = true; nv.add(nm);
    const hub = c.cyl(7.5 * u, 7.5 * u, 3 * u, M.plastic('#15161a', { roughness: .3, clearcoat: .8 }), { axis: 'z' }); hub.position.z = .8 * u; nv.add(hub);
    const cw = c.box(9 * u, 7 * u, 1.2 * u, M.plastic('#15161a')); cw.position.set(0, -12 * u, 0); nv.add(cw);
    const gls = new T.Mesh(new T.PlaneGeometry(330 * u, 234 * u), glass3(c)); gls.material.opacity = .06; L3(gls, 186 * u, 138 * u, 5.5 * u); grp.add(gls);
    const scr = new T.Group(); L3(scr, G.sx - G.x, G.sy - G.y, 0); grp.add(scr);
    scr.add(c.cyl(12 * u, 12 * u, 2 * u, M.plastic('#2a2d33', { roughness: .4 }), { axis: 'z' }));
    const sh2 = c.cyl(9.5 * u, 10 * u, 3.2 * u, M.plastic('#d8dbe0', { roughness: .35 }), { axis: 'z' }); sh2.position.z = 2.2 * u; scr.add(sh2);
    const slot = c.box(15 * u, 2.4 * u, 1.2 * u, M.plastic('#1a1b1e')); slot.position.z = 3.6 * u; scr.add(slot);
    add(c.box(62 * u, 20 * u, 3 * u, M.plastic('#33373d', { roughness: .5 }), { r: 1.5 * u }), 129 * u, 292 * u, 1.5 * u);
    for (let i = 0; i < 6; i++) add(c.cyl(2.2 * u, 2.2 * u, .6, M.plastic('#050506'), { axis: 'z' }), (105 + i * 9.6) * u, 292 * u, 3.2 * u);
    const zkG = new T.Group(); L3(zkG, G.zx - G.x, G.zy - G.y, 0); grp.add(zkG);
    const zkB = c.lathe([[0, 0], [20 * u, 0], [20 * u, 9 * u], [18.5 * u, 11.5 * u], [0, 11.5 * u]], mats(c).knurl); zkB.rotation.x = Math.PI / 2; zkG.add(zkB);
    const zkL = c.box(2.4 * u, 13 * u, 1, M.plastic('#f2f3f5')); zkL.position.set(0, 7 * u, 11.8 * u); zkG.add(zkL);
    const sel = new T.Group(); L3(sel, G.cx - G.x, G.cy - G.y, 0); grp.add(sel);
    const disk = c.lathe([[0, 0], [58 * u, 0], [58 * u, 5 * u], [55 * u, 8 * u], [0, 8 * u]], M.plastic('#1b1d21', { roughness: .3, clearcoat: .7 })); disk.rotation.x = Math.PI / 2; sel.add(disk);
    const bar = c.box(26 * u, 128 * u, 10 * u, M.plastic('#2c3036', { roughness: .35, clearcoat: .6 }), { r: 4.5 * u }); bar.position.z = 11 * u; sel.add(bar);
    const barT = dec(c, 22 * u, 124 * u, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = .8; for (let yy = 30 * u; yy < h - 22 * u; yy += 6 * u) { g.beginPath(); g.moveTo(3 * u, yy); g.lineTo(w - 3 * u, yy); g.stroke(); } g.fillStyle = '#f8f9fa'; g.beginPath(); g.moveTo(w / 2, 3 * u); g.lineTo(w / 2 - 6 * u, 19 * u); g.lineTo(w / 2 + 6 * u, 19 * u); g.closePath(); g.fill(); }, { transparent: true, res: 6 });
    barT.position.z = 16.2 * u; sel.add(barT);
    G.jacks.forEach(j => { add(c.cyl(15 * u, 15 * u, 3 * u, M.plastic(j.col, { roughness: .3, clearcoat: .7 }), { axis: 'z' }), j.x - G.x, j.y - G.y, 1.5 * u);
      add(c.cyl(9 * u, 9 * u, 1.6 * u, M.chrome, { axis: 'z' }), j.x - G.x, j.y - G.y, 3.6 * u); add(c.cyl(4.6 * u, 4.6 * u, .5, M.plastic('#050506'), { axis: 'z' }), j.x - G.x, j.y - G.y, 4.5 * u); });
    [[22, H / u - 22], [W / u - 22, H / u - 22], [22, 22], [W / u - 22, 22]].forEach(([a, b]) => { add(c.cyl(4.5 * u, 4.5 * u, 1.2, M.chrome, { axis: 'z' }), a * u, b * u, .8); });
    [[30 * u, -D * .2], [W - 30 * u, -D * .2], [30 * u, -D * .8], [W - 30 * u, -D * .8]].forEach(([a, z]) => add(c.cyl(7 * u, 8 * u, 4, M.rubber), a, H - 2, z));
    L3(grp, G.x, G.y, 0); c.add(grp);
    const R = { grp, group: grp, needle: nv, sel, zk: zkG, screw: scr };
    R.update = (st = {}) => { if (st.f != null) nv.rotation.z = -MF.dialA(st.f); if (st.pos != null) sel.rotation.z = -POS[st.pos].a * Math.PI / 180; if (st.zk != null) zkG.rotation.z = -((st.zk ?? 1) - 1) * 8; if (st.mz != null) scr.rotation.z = -(st.mz || 0) * 60; };
    return R;
  };
  Q3.probe = (c, col) => {   // 表笔：沿 +Y，笔尖在原点；尾端 y = 131（逻辑像素）
    const M = c.M, g = c.group(), pm = M.plastic(col, { roughness: .32, clearcoat: .7 });
    g.add(c.lathe([[0, 0], [.5, 1.5], [1.15, 4], [1.15, 27], [0, 27]], M.chrome, 24));
    g.add(c.lathe([[0, 26], [3.3, 26], [4.4, 30], [4.7, 36], [4.7, 63], [9, 65], [9.2, 69], [5.4, 71], [5.6, 112], [4.6, 122], [3.1, 131], [0, 131]], pm, 32));
    for (let i = 0; i < 6; i++) { const r = c.torus(5.5, .55, pm); r.rotation.x = Math.PI / 2; r.position.y = 78 + i * 5.5; g.add(r); }
    return g;
  };
  Q3.plug = (c, col) => {    // 香蕉插头：沿 +Z（逻辑像素）
    const g = c.group(), ms = c.lathe([[0, 0], [7.4, 0], [7.6, 22], [6.4, 27], [3.6, 34], [0, 34]], c.M.plastic(col, { roughness: .35, clearcoat: .6 }), 32); ms.rotation.x = Math.PI / 2; g.add(ms);
    for (let i = 0; i < 4; i++) { const r = c.torus(7.6, .5, c.M.plastic(K.mix(col, -.2), { roughness: .5 })); r.position.z = 5 + i * 4.5; g.add(r); }
    return g;
  };
  return Q3;
})();
