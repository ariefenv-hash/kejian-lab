/* ===== K3：实物模式的三维渲染（three.js PBR） =====
   用法（在环节对象上）：
     build3(c)  —— 进入实物模式时调用一次，用 c 的工具搭建场景（坐标沿用 2D 逻辑坐标，单位：逻辑像素）
     update3(c, dt) —— 每帧调用，按模型状态更新物体位置/旋转
     real3: { table: 桌面 y（逻辑坐标，可省）, elev: 相机抬高（逻辑像素，默认 0.32H）, depth: 桌面纵深 }
   2D 的 draw 在实物模式下仍然调用：K.real3 为真时跳过 2D 的器材绘制，只画受力、标注、图表等叠加层。
   坐标：c.P(x, y, z) 把 2D 逻辑坐标 (x, y) 与深度 z（朝向观众为正）换成三维点；c.at(obj, x, y, z) 放置物体。 */
const K3 = (() => {
  const K3 = { ready: !!window.THREE };
  window.addEventListener('three-ready', () => { K3.ready = true; });
  let R = null, canvas = null, envTex = null, matCache = null, matTheme = null;
  const scenes = new Map();
  function T() { return window.THREE; }
  function init(box, before) {
    const THREE = T();
    canvas = document.createElement('canvas'); canvas.className = 'cv3'; box.insertBefore(canvas, before);
    R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(R); envTex = pm.fromScene(new window.__RE(), 0.04).texture;
  }
  /* ---------- 材质库 ---------- */
  function canvasTex(w, h, draw, rep) { const THREE = T(), c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
  function noiseTex(seed, kind) {
    return canvasTex(512, 512, (g, w, h) => {
      let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      if (kind === 'wood') {
        g.fillStyle = '#b07a45'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) { const y = rnd() * h, a = 2 + rnd() * 6, f = .004 + rnd() * .012, ph = rnd() * 7; g.strokeStyle = `rgba(${rnd() < .55 ? '70,38,14' : '235,190,130'},${.08 + rnd() * .16})`; g.lineWidth = .6 + rnd() * 1.8; g.beginPath(); for (let x = 0; x <= w; x += 6) { const yy = y + Math.sin(x * f + ph) * a + Math.sin(x * f * 3.1 + ph) * a * .3; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
      } else if (kind === 'brush') {
        g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 2200; i++) { const y = rnd() * h, l = 40 + rnd() * 300, x = rnd() * w, v = Math.round(110 + rnd() * 40); g.strokeStyle = `rgba(${v},${v},${v},.5)`; g.lineWidth = .5 + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke(); }
      } else if (kind === 'cast') {
        const id = g.createImageData(w, h); for (let i = 0; i < id.data.length; i += 4) { const v = 118 + rnd() * 40; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } g.putImageData(id, 0, 0);
      } else if (kind === 'paper') {
        g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * .04})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
      } else if (kind === 'bench') {
        g.fillStyle = '#5d6168'; g.fillRect(0, 0, w, h); for (let i = 0; i < 16000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * .06})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
      }
    });
  }
  function mats() {
    const THREE = T(), dark = PAL.dark;
    if (matCache && matTheme === dark) return matCache;
    /* 透射（transmission）每帧要多渲染一遍场景，开销很大：统一换成半透明 + 清漆反射，观感接近、流畅得多 */
    const Std = (o) => { o = Object.assign({ envMapIntensity: 1 }, o); if (o.transmission) { const k = o.transmission; delete o.transmission; delete o.thickness; delete o.ior; o.transparent = true; o.opacity = o.opacity ?? Math.max(.14, 1 - .82 * k); o.clearcoat = Math.max(o.clearcoat || 0, .8); o.depthWrite = false; } return new THREE.MeshPhysicalMaterial(o); };
    const benchWood = noiseTex(41, 'wood'); benchWood.wrapS = benchWood.wrapT = THREE.RepeatWrapping; benchWood.repeat.set(24, 1.2);
    const brush = noiseTex(7, 'brush'), cast = noiseTex(11, 'cast'), wood = noiseTex(23, 'wood'), paper = noiseTex(5, 'paper'), bench = noiseTex(31, 'bench');
    brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
    matCache = {
      chrome: Std({ color: '#f2f4f7', metalness: 1, roughness: .06 }),
      steel: Std({ color: '#d6dbe1', metalness: 1, roughness: .28, roughnessMap: brush }),
      brushed: Std({ color: '#c9ced5', metalness: 1, roughness: .34, roughnessMap: brush, anisotropy: .6 }),
      alu: Std({ color: '#d9dce0', metalness: 1, roughness: .38, roughnessMap: brush }),
      anodBlue: Std({ color: '#2f6fc2', metalness: .85, roughness: .32 }),
      anodRed: Std({ color: '#c0392b', metalness: .85, roughness: .32 }),
      brass: Std({ color: '#d8ae55', metalness: 1, roughness: .22 }),
      copper: Std({ color: '#d0794a', metalness: 1, roughness: .25 }),
      castIron: Std({ color: '#3a3e44', metalness: .7, roughness: .62, roughnessMap: cast, bumpMap: cast, bumpScale: 1.2 }),
      blackPaint: Std({ color: '#1c1e22', metalness: .3, roughness: .4, clearcoat: .5, clearcoatRoughness: .3 }),
      bakelite: Std({ color: '#141518', metalness: 0, roughness: .28, clearcoat: .8, clearcoatRoughness: .15 }),
      rubber: Std({ color: '#191a1c', metalness: 0, roughness: .92 }),
      white: Std({ color: '#f1f1ee', metalness: 0, roughness: .45, clearcoat: .3 }),
      enamel: Std({ color: '#f4f4f0', metalness: 0, roughness: .2, clearcoat: 1 }),
      paper: Std({ color: '#ffffff', map: paper, metalness: 0, roughness: .95 }),
      wood: Std({ color: '#ffffff', map: wood, metalness: 0, roughness: .55, clearcoat: .35, clearcoatRoughness: .4 }),
      woodPale: Std({ color: '#f3dcb4', map: wood, metalness: 0, roughness: .6, clearcoat: .3 }),
      glass: Std({ color: '#ffffff', metalness: 0, roughness: .03, transmission: 1, thickness: 20, ior: 1.5, transparent: true }),
      acrylic: Std({ color: '#ffffff', metalness: 0, roughness: .05, transmission: .96, thickness: 6, ior: 1.49, transparent: true }),
      plastic: (col, o = {}) => Std(Object.assign({ color: col, metalness: 0, roughness: .38, clearcoat: .4, clearcoatRoughness: .3 }, o)),
      metal: (col, rough = .3) => Std({ color: col, metalness: 1, roughness: rough }),
      emissive: (col, k = 2) => Std({ color: col, emissive: col, emissiveIntensity: k, metalness: 0, roughness: .4 }),
      wall: Std({ color: dark ? '#2a2420' : '#efe7dc', metalness: 0, roughness: .95, envMapIntensity: dark ? .3 : .9 }),
      bench: Std({ color: dark ? '#8a6a4c' : '#e9c9a0', map: benchWood, metalness: 0, roughness: .5, clearcoat: .35, clearcoatRoughness: .45, envMapIntensity: dark ? .55 : .9 }),
      benchEdge: Std({ color: dark ? '#4a3626' : '#9c7550', metalness: 0, roughness: .5, clearcoat: .3 }),
      tex: canvasTex
    };
    matTheme = dark; return matCache;
  }
  /* ---------- 场景工具 ---------- */
  function makeCtx(sec) {
    const THREE = T(), scene = new THREE.Scene(), root = new THREE.Group(); scene.add(root); scene.environment = envTex;
    const M = mats();
    const sh = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
    const c = {
      THREE, scene, root, M, sec,
      P: (x, y, z = 0) => new THREE.Vector3(x, -y, z),
      at: (o, x, y, z = 0) => { o.position.set(x, -y, z); return o; },
      add: (o, x, y, z = 0, parent) => { if (x != null) o.position.set(x, -y, z); (parent || root).add(sh(o)); return o; },
      group: () => new THREE.Group(),
      box: (w, h, d, mat, o = {}) => { const geo = o.r ? new window.__RBG(w, h, d, 4, Math.min(o.r, w / 2 - .01, h / 2 - .01, d / 2 - .01)) : new THREE.BoxGeometry(w, h, d); return sh(new THREE.Mesh(geo, mat)); },
      cyl: (r1, r2, h, mat, o = {}) => { const m = sh(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2 ?? r1, h, o.seg || 48, 1, !!o.open), mat)); if (o.axis === 'x') m.rotation.z = Math.PI / 2; if (o.axis === 'z') m.rotation.x = Math.PI / 2; return m; },
      sphere: (r, mat) => sh(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), mat)),
      torus: (R0, r, mat, arc = Math.PI * 2) => sh(new THREE.Mesh(new THREE.TorusGeometry(R0, r, 16, 64, arc), mat)),
      lathe: (pts, mat, seg = 64) => sh(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat)),
      tube: (pts, r, mat, o = {}) => { const curve = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : new THREE.Vector3(p[0], -p[1], p[2] || 0)), !!o.closed, 'centripetal'); return sh(new THREE.Mesh(new THREE.TubeGeometry(curve, o.seg || Math.max(16, pts.length * 8), r, o.rs || 12, !!o.closed), mat)); },
      /* 螺旋弹簧：轴线沿 -Y（从顶端向下），返回 mesh；更新长度请调用 c.helixGeo(mesh, len) */
      helix: (R0, wire, turns, len, mat) => { const m = sh(new THREE.Mesh(helixGeo(R0, wire, turns, len), mat)); m.userData.h = { R0, wire, turns, len }; return m; },
      setHelix: (m, len) => { const h = m.userData.h; if (Math.abs(h.len - len) < .05) return; h.len = len; m.geometry.dispose(); m.geometry = helixGeo(h.R0, h.wire, h.turns, len); },
      extrude: (shapePts, depth, mat, o = {}) => { const s = new THREE.Shape(shapePts.map(([x, y]) => new THREE.Vector2(x, -y))); const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: o.bevel !== false, bevelSize: o.bevel ?? 1, bevelThickness: o.bevel ?? 1, bevelSegments: 3, curveSegments: 24 }); geo.translate(0, 0, -depth / 2); return sh(new THREE.Mesh(geo, mat)); },
      /* 贴图平面（刻度尺面、表盘、铭牌等）：draw(g, w, h) 在画布上绘制，res 为像素/逻辑像素 */
      decal: (w, h, draw, o = {}) => { const res = o.res || 3, tex = canvasTex(Math.round(w * res), Math.round(h * res), (g, W, H) => { g.scale(res, res); draw(g, w, h); }); const mat = new THREE.MeshPhysicalMaterial({ map: tex, transparent: !!o.transparent, metalness: o.metal || 0, roughness: o.rough ?? .5, clearcoat: o.clearcoat || 0, color: o.color || '#ffffff', envMapIntensity: o.env ?? 1 }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.receiveShadow = true; return m; },
      line3: (pts, r, mat) => c.tube(pts, r, mat, { seg: pts.length * 2 }),
      light: null
    };
    // 环境：墙、桌面、灯光
    const r3 = sec.real3 || {}; c.r3 = r3;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(20000, 8000), M.wall); wall.position.set(0, 0, -(r3.wallZ ?? 420)); wall.receiveShadow = false; scene.add(wall);
    if (r3.table !== false) {
      const ty = r3.table ?? (sec.size ? sec.size[1] * .86 : 600), dep = r3.depth ?? 520;
      const top = new THREE.Mesh(new THREE.BoxGeometry(20000, 30, dep), M.bench); top.position.set(0, -ty - 15, dep / 2 - (r3.back ?? 230)); top.receiveShadow = true; scene.add(top);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(20000, 8, 6), M.benchEdge); edge.position.set(0, -ty - 4, dep - (r3.back ?? 230) + 2); scene.add(edge);
      c.tableY = ty; c.setTable = y => { top.position.y = -y - 15; edge.position.y = -y - 4; c.tableY = y; };
    } else c.setTable = () => {};
    const hemi = new THREE.HemisphereLight(0xfff3e2, 0x5a4636, PAL.dark ? .42 : .6); scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe9cf, PAL.dark ? 1.7 : 2.0); key.position.set(-400, 900, 900); key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536); const S = 1600; Object.assign(key.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 4000 }); key.shadow.bias = -.0004; key.shadow.normalBias = 1.5; key.shadow.radius = 6;
    scene.add(key); scene.add(key.target); c.key = key;
    const fill = new THREE.DirectionalLight(0xfff6ea, .4); fill.position.set(700, 300, 600); scene.add(fill);
    scene.background = new THREE.Color(PAL.dark ? '#26211d' : '#f1ebe3');
    return c;
  }
  function helixGeo(R0, wire, turns, len) {
    const THREE = T(); const lead = Math.min(6, len * .06);
    class H extends THREE.Curve { getPoint(t, v = new THREE.Vector3()) { if (t < .04) { const k = t / .04; return v.set(R0 * k, -lead * k, 0); } if (t > .96) { const k = (t - .96) / .04; return v.set(R0 * (1 - k) * Math.cos(turns * Math.PI * 2), -(len - lead) - lead * k, R0 * (1 - k) * Math.sin(turns * Math.PI * 2)); } const u = (t - .04) / .92, a = u * turns * Math.PI * 2; return v.set(R0 * Math.cos(a), -lead - u * (len - 2 * lead), R0 * Math.sin(a)); } }
    return new THREE.TubeGeometry(new H(), Math.max(64, Math.round(turns * 40)), wire, 10, false);
  }
  /* ---------- 每帧渲染 ---------- */
  K3.frame = (box, before, sec, view, W, H, dt) => {
    if (!K3.ready || !sec || !sec.build3) return false;
    const THREE = T(); if (!R) init(box, before);
    let c = scenes.get(sec);
    if (!c || c.theme !== PAL.dark) { if (c) disposeScene(c); c = makeCtx(sec); c.theme = PAL.dark; sec.build3(c); scenes.set(sec, c); }
    if (sec.update3) sec.update3(c, dt);
    /* 自适应清晰度：帧时间偏长就降低渲染像素比，保证运行流畅 */
    const ft = K3._ft = (K3._ft ?? 16) * .9 + (dt * 1000) * .1; K3._q = K3._q ?? 1;
    if (ft > 30 && K3._q > .55) { K3._q = Math.max(.55, K3._q - .08); K3._ft = 20; } else if (ft < 18 && K3._q < 1) K3._q = Math.min(1, K3._q + .01);
    const dpr = Math.round(Math.min(1.5, window.devicePixelRatio || 1) * K3._q * 20) / 20; if (Math.abs(R.getPixelRatio() - dpr) > .01) R.setPixelRatio(dpr);
    const sz = R.getSize(new THREE.Vector2()); if (Math.abs(sz.x - W) > .5 || Math.abs(sz.y - H) > .5) R.setSize(W, H, true);
    // 离轴透视：保证 z = 0 平面与 2D 逻辑坐标严格对齐，同时略微俯视看到顶面
    const x0 = -view.ox / view.sc, x1 = (W - view.ox) / view.sc, y0 = -view.oy / view.sc, y1 = (H - view.oy) / view.sc;
    /* 更立体：相机抬高并向右侧偏移（离轴投影保证 z = 0 平面仍与 2D 逻辑坐标严格对齐，拖动命中不变），能看到器材的顶面和侧面 */
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, D = c.r3.dist ?? Math.max(x1 - x0, y1 - y0) * 1.75, elev = c.r3.elev ?? (y1 - y0) * .5, camX = cx + (c.r3.yaw ?? .26) * (x1 - x0);
    const cam = c.cam || (c.cam = new THREE.PerspectiveCamera()); const camY = -cy + elev, near = 20, far = D * 4;
    cam.position.set(camX, camY, D); cam.rotation.set(0, 0, 0); cam.updateMatrixWorld();
    cam.projectionMatrix.makePerspective((x0 - camX) * near / D, (x1 - camX) * near / D, (-y0 - camY) * near / D, (-y1 - camY) * near / D, near, far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    c.key.target.position.set(cx, -cy, 0);
    K3.cam = cam; K3.view = view;
    R.render(c.scene, cam);
    canvas.style.display = 'block';
    return true;
  };
  /* 三维点 → 2D 逻辑坐标（与 draw 中的坐标一致） */
  K3.project = (x, y, z = 0) => { const THREE = T(); if (!K3.cam) return { x, y }; const v = new THREE.Vector3(x, -y, z).project(K3.cam), vw = K3.view; return { x: ((v.x + 1) / 2 * K.W - vw.ox) / vw.sc, y: ((1 - v.y) / 2 * K.H - vw.oy) / vw.sc }; };
  K3.hide = () => { if (canvas) canvas.style.display = 'none'; };
  function disposeScene(c) { c.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  K3.invalidate = sec => { const c = scenes.get(sec); if (c) { disposeScene(c); scenes.delete(sec); } };
  return K3;
})();
