/* ===== 统一器材库（qicai.js）：同一种实验器材在所有模型里画风、质感一致 =====
   构建时拼在 k3.js 之后，提供两个全局对象：
     Q  —— 2D 示意画法：Q.<器材>(g, x, y, o)，(x, y) 为该器材的“锚点”（逻辑坐标），返回接线柱、挂钩等关键点的逻辑坐标
     Q3 —— 3D 实物构建：Q3.<器材>(c, o) 返回 {group, update(state), ...局部锚点}；update 只改位置/旋转/缩放/贴图，不新建几何体
   统一尺寸：器材都按真实尺寸（单位 cm）设计，o.s = 每厘米多少逻辑像素（默认 Q.S = 6），同一画面里尽量用同一个 s；
             2D 在局部厘米坐标里绘制（y 向下），3D 在局部厘米坐标里搭建（y 向上、z 朝观众），group.scale = s。
   统一配色：Q.COL（暖色真实教具：木材、黄铜接线柱、黑色电木、奶白搪瓷表盘、镀铬件、实验室蓝烤漆、彩色导线）。
   通用参数：o.s 比例（px/cm）、o.ang 旋转（弧度，画布方向，顺时针为正）、o.flip 水平镜像、o.noObs 不登记标签障碍、o.alpha 透明度。
   3D 通用：Q3.<器材>(c, {s, at:[x, y, z]})：给出 at 时直接放进场景（逻辑坐标，y 向下），否则只返回 group 由调用方放置；
            Q3.wp(obj, [x, y, z]) 把器材局部点（cm，y 向上）换成逻辑坐标 [x, y, z]（y 向下），用于连导线、画标注（再用 K3.project 投影）。
   器材清单与接口见 /home/claude/labs/QICAI.md。 */
const Q = (() => {
  const Q = { S: 6 };
  const TAU = Math.PI * 2;
  /* ---------- 统一色板（器材本身的颜色，深浅主题相同；描边、阴影随主题） ---------- */
  const C = Q.COL = {
    blue: '#2b5aa3', blueDk: '#1d3d72', red: '#c4352b', redDk: '#8e2219', slate: '#3a414c',
    bake: '#1d1e22', black: '#25272c', cream: '#e8e0cf', creamDk: '#cfc3aa', enamel: '#f6f2e7', dial: '#fbf7ec',
    wood: '#c58f55', woodPale: '#e2c495', woodDk: '#8e5b33', brass: '#d3a64a', copper: '#c67645', steel: '#b3bbc6', chrome: '#dfe4ea',
    alu: '#cfd4da', iron: '#3c4148', rubber: '#1f2023', green: '#1f7048', paper: '#f4efe2', ink: '#1b2026', felt: '#141416',
    nPole: '#cf3a30', sPole: '#2f63b0',
    wire: { r: '#d0392e', k: '#2a2c31', y: '#e2b021', g: '#2f9152', b: '#2f6fd0', w: '#ece8de' },
    cap: { r: '#c4352b', k: '#232428', y: '#e0ad1f', g: '#2f8f4e', b: '#d3a64a', bl: '#2b5aa3' }
  };
  /* ---------- 颜色工具 ---------- */
  const RGB = c => { if (Array.isArray(c)) return c; if (c[0] === '#') { const n = parseInt(c.length === 4 ? c.slice(1).split('').map(x => x + x).join('') : c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; } const m = c.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2]] : [128, 128, 128]; };
  const mix = Q.mix = (c, k) => { const [r, g, b] = RGB(c), t = k > 0 ? 255 : 0, a = Math.abs(k); return `rgb(${Math.round(r + (t - r) * a)},${Math.round(g + (t - g) * a)},${Math.round(b + (t - b) * a)})`; };
  const rgba = Q.rgba = (c, a) => { const [r, g, b] = RGB(c); return `rgba(${r},${g},${b},${a})`; };
  const TONE = { steel: ['#eef1f5', '#aeb6c2', '#6f7987', '#c9cfd8'], chrome: ['#ffffff', '#c3cad4', '#59616d', '#e3e7ec'], alu: ['#f3f4f6', '#c7ccd3', '#8b929c', '#dde0e5'],
    brass: ['#fff1b8', '#d9ad4a', '#8a6115', '#f0cc72'], copper: ['#ffd0b0', '#cf7a45', '#7a3a17', '#e79a68'], iron: ['#6e757f', '#454b53', '#24282d', '#5a616a'], black: ['#5d636c', '#2b2f35', '#0f1114', '#3b4048'] };
  Q.TONE = TONE;

  /* ---------- 局部坐标系：平移到锚点、旋转、镜像、按 s 缩放（之后都用 cm 画） ---------- */
  let S2 = 6, FLIP = false;
  const PX = v => v / S2;                                          // 像素 → 当前局部单位（cm）
  function begin(g, x, y, o = {}) {
    const s = o.s || Q.S; g.save(); g.translate(x, y); if (o.ang) g.rotate(o.ang); if (o.flip) g.scale(-1, 1); g.scale(s, s);
    if (o.alpha != null) g.globalAlpha *= o.alpha;
    const prev = [S2, FLIP]; S2 = s; FLIP = !!o.flip;
    const ca = Math.cos(o.ang || 0), sa = Math.sin(o.ang || 0), fx = o.flip ? -1 : 1;
    const W = (lx, ly) => [x + s * (ca * lx * fx - sa * ly), y + s * (sa * lx * fx + ca * ly)];
    W.end = () => { g.restore(); S2 = prev[0]; FLIP = prev[1]; };
    return W;
  }
  Q.frame = (x, y, o = {}) => { const s = o.s || Q.S, ca = Math.cos(o.ang || 0), sa = Math.sin(o.ang || 0), fx = o.flip ? -1 : 1; return (lx, ly) => [x + s * (ca * lx * fx - sa * ly), y + s * (sa * lx * fx + ca * ly)]; };
  const obs = (g, o, x, y, w, h, wt = .8) => { if (!o.noObs) K.obsRect(g, x, y, w, h, wt); };

  /* ---------- 2D 基本画法（局部 cm 单位） ---------- */
  function shadow(g, k = 1) { g.shadowColor = PAL.dark ? 'rgba(0,0,0,.55)' : 'rgba(70,45,20,.24)'; g.shadowBlur = 6 * k; g.shadowOffsetX = .8 * k; g.shadowOffsetY = 2.6 * k; }
  function unshadow(g) { g.shadowColor = 'rgba(0,0,0,0)'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0; }
  const rr = (g, x, y, w, h, r) => K.rr(g, x, y, w, h, Math.max(0, r));
  /* 实心件：竖直渐变（o.dir='h' 为水平渐变），细描边 + 顶部高光 */
  function solid(g, x, y, w, h, r, col, o = {}) {
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    g.save(); if (o.shadow !== false) shadow(g, o.sk || 1);
    let gr;
    if (o.dir === 'h') { gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, mix(col, -.2)); gr.addColorStop(.32, mix(col, .18)); gr.addColorStop(.6, col); gr.addColorStop(1, mix(col, -.3)); }
    else { gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, mix(col, o.hi ?? .2)); gr.addColorStop(.45, col); gr.addColorStop(1, mix(col, o.lo ?? -.24)); }
    g.fillStyle = gr; rr(g, x, y, w, h, r); g.fill(); g.restore();
    if (o.line !== false) { g.save(); g.lineWidth = PX(1); g.strokeStyle = rgba(RGB(mix(col, -.55)), .75); rr(g, x + PX(.5), y + PX(.5), w - PX(1), h - PX(1), r); g.stroke();
      if (o.shine !== false && h > PX(4)) { g.strokeStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.moveTo(x + r + PX(1), y + PX(1.4)); g.lineTo(x + w - r - PX(1), y + PX(1.4)); g.stroke(); } g.restore(); }
  }
  /* 金属件（色调 tone）：dir 'v' 为竖直杆（水平渐变） */
  function metal(g, x, y, w, h, r, tone = 'steel', o = {}) {
    const T = TONE[tone] || TONE.steel; if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    g.save(); if (o.shadow !== false) shadow(g, o.sk || .8);
    const v = o.dir === 'v', gr = v ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, T[2]); gr.addColorStop(.22, T[0]); gr.addColorStop(.42, T[3]); gr.addColorStop(.78, T[1]); gr.addColorStop(1, mix(T[2], -.25));
    g.fillStyle = gr; rr(g, x, y, w, h, r); g.fill(); g.restore();
    if (o.line !== false) { g.save(); g.lineWidth = PX(.8); g.strokeStyle = 'rgba(0,0,0,.35)'; rr(g, x + PX(.4), y + PX(.4), w - PX(.8), h - PX(.8), r); g.stroke(); g.restore(); }
  }
  /* 圆盘/小球（径向高光） */
  function ball(g, x, y, r, col, o = {}) {
    g.save(); if (o.shadow !== false) shadow(g, o.sk || .7);
    const gr = g.createRadialGradient(x - r * .35, y - r * .4, r * .05, x, y, r); gr.addColorStop(0, mix(col, .6)); gr.addColorStop(.35, mix(col, .12)); gr.addColorStop(.8, col); gr.addColorStop(1, mix(col, -.42));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore();
    if (o.line !== false) { g.save(); g.lineWidth = PX(.8); g.strokeStyle = rgba(RGB(mix(col, -.55)), .6); g.beginPath(); g.arc(x, y, r - PX(.4), 0, TAU); g.stroke(); g.restore(); }
  }
  function polyFill(g, pts, col, o = {}) {
    let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9; pts.forEach(([a, b]) => { y0 = Math.min(y0, b); y1 = Math.max(y1, b); x0 = Math.min(x0, a); x1 = Math.max(x1, a); });
    g.save(); if (o.shadow !== false) shadow(g, o.sk || 1);
    const gr = o.dir === 'h' ? g.createLinearGradient(x0, 0, x1, 0) : g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, mix(col, .2)); gr.addColorStop(.5, col); gr.addColorStop(1, mix(col, -.25));
    g.fillStyle = gr; g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fill(); g.restore();
    if (o.line !== false) { g.save(); g.lineWidth = PX(.9); g.lineJoin = 'round'; g.strokeStyle = rgba(RGB(mix(col, -.55)), .75); g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.stroke(); g.restore(); }
  }
  function stroke(g, pts, col, wpx, o = {}) { g.save(); g.strokeStyle = col; g.lineWidth = o.cm ? wpx : PX(wpx); g.lineCap = o.cap || 'round'; g.lineJoin = 'round'; if (o.dash) g.setLineDash(o.dash.map(PX)); g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); if (o.close) g.closePath(); g.stroke(); g.restore(); }
  /* 刻字（局部单位字号 size cm；镜像时文字不反） */
  function txt(g, s, x, y, size, col, o = {}) {
    g.save(); g.translate(x, y); if (FLIP) g.scale(-1, 1); if (o.rot) g.rotate(o.rot); g.scale(1 / S2, 1 / S2); size *= S2;   // 以像素字号排版，避免亚像素字号的字距失真
    g.font = `${o.w || (o.bold ? 700 : 600)} ${size}px ${o.font || SF}`; g.textAlign = o.align || 'center'; g.textBaseline = o.base || 'middle';
    if (o.emb) { g.fillStyle = o.emb; g.fillText(s, 0, size * .06); } g.fillStyle = col; g.fillText(s, 0, 0); g.restore();
  }
  function screw(g, x, y, r, a = .7) { g.save(); const gr = g.createRadialGradient(x - r * .4, y - r * .4, 0, x, y, r); gr.addColorStop(0, '#f5f7f9'); gr.addColorStop(1, '#6f7680'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = PX(.7); g.stroke(); g.lineWidth = r * .28; g.beginPath(); g.moveTo(x - Math.cos(a) * r * .75, y - Math.sin(a) * r * .75); g.lineTo(x + Math.cos(a) * r * .75, y + Math.sin(a) * r * .75); g.stroke(); g.restore(); }
  /* 滚花胶木旋钮（正视：圆面） */
  function knob(g, x, y, r, ang = -Math.PI / 2, col = C.bake) {
    g.save(); shadow(g, .7); g.fillStyle = mix(col, -.1); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore();
    g.save(); g.lineWidth = r * .1; for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; g.strokeStyle = i % 2 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .84, y + Math.sin(a) * r * .84); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
    const gr = g.createRadialGradient(x - r * .3, y - r * .35, 0, x, y, r * .82); gr.addColorStop(0, mix(col, .32)); gr.addColorStop(1, mix(col, -.1)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * .8, 0, TAU); g.fill();
    g.strokeStyle = '#f4f1ea'; g.lineWidth = r * .13; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + Math.cos(ang) * r * .22, y + Math.sin(ang) * r * .22); g.lineTo(x + Math.cos(ang) * r * .7, y + Math.sin(ang) * r * .7); g.stroke(); g.restore();
  }
  /* 木纹（确定性，按尺寸缓存路径） */
  const GRAIN = new Map();
  function grain(g, x, y, w, h, o = {}) {
    const key = [w, h, o.v ? 1 : 0].map(v => Math.round(v * 10)).join(',');
    let p = GRAIN.get(key);
    if (!p) { p = new Path2D(); let sd = Math.round(w * 131 + h * 71) || 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const n = Math.max(3, Math.round((o.v ? w : h) / .45));
      for (let i = 0; i < n; i++) { const t = (i + rnd()) / n, amp = .05 + rnd() * .18, f = .3 + rnd() * .9, ph = rnd() * 6;
        if (o.v) { const bx = t * w; p.moveTo(bx, 0); for (let yy = .4; yy <= h + .01; yy += .4) p.lineTo(bx + Math.sin(yy * f + ph) * amp, yy); }
        else { const by = t * h; p.moveTo(0, by); for (let xx = .5; xx <= w + .01; xx += .5) p.lineTo(xx, by + Math.sin(xx * f + ph) * amp); } }
      if (GRAIN.size > 120) GRAIN.delete(GRAIN.keys().next().value); GRAIN.set(key, p); }
    g.save(); rr(g, x, y, w, h, o.r || 0); g.clip(); g.translate(x, y); g.lineWidth = PX(.8); g.strokeStyle = o.col || 'rgba(95,52,18,.2)'; g.stroke(p); g.restore();
  }
  function woodBlock(g, x, y, w, h, r, col = C.wood, o = {}) { solid(g, x, y, w, h, r, col, Object.assign({ hi: .14, lo: -.2 }, o)); grain(g, x, y, w, h, { r, v: o.v }); }
  Q._ = { begin, solid, metal, ball, polyFill, stroke, txt, screw, knob, grain, woodBlock, shadow, unshadow, PX: v => v / S2, mix, rgba };

  /* =====================================================================
     接线柱（黄铜螺杆 + 滚花胶木帽）。锚点：底面中心。o.col: 'r' 红 | 'k' 黑 | 'y' 黄 | 'g' 绿 | 'b' 黄铜；o.view: 'side'（默认，侧视）| 'top'（俯视/正视面板上）
     返回 {top}：导线连接点
     ===================================================================== */
  function post2(g, x, y, col = 'k', view = 'side', k = 1) {
    const cap = C.cap[col] || col;
    if (view === 'top') {
      ball(g, x, y, .62 * k, C.brass, { sk: .5 });
      g.save(); const gr = g.createRadialGradient(x - .15 * k, y - .2 * k, .02, x, y, .48 * k); gr.addColorStop(0, mix(cap, .45)); gr.addColorStop(.7, cap); gr.addColorStop(1, mix(cap, -.4)); g.fillStyle = gr;
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; g.lineTo(x + Math.cos(a) * .47 * k, y + Math.sin(a) * .47 * k); } g.closePath(); g.fill(); g.restore();
      g.save(); g.fillStyle = '#6b4a10'; g.beginPath(); g.arc(x, y, .15 * k, 0, TAU); g.fill(); g.restore();
      return [x, y];
    }
    metal(g, x - .55 * k, y - .26 * k, 1.1 * k, .26 * k, .06 * k, 'brass', { sk: .5 });           // 底座法兰
    metal(g, x - .16 * k, y - 1.62 * k, .32 * k, 1.4 * k, .05 * k, 'brass', { dir: 'v', shadow: false });   // 螺杆
    solid(g, x - .5 * k, y - 1.32 * k, 1.0 * k, .9 * k, .14 * k, cap, { dir: 'h', sk: .5 });          // 滚花帽
    g.save(); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = PX(.7); for (let i = 1; i < 6; i++) { const xx = x - .5 * k + i * k / 6; g.beginPath(); g.moveTo(xx, y - 1.24 * k); g.lineTo(xx, y - .5 * k); g.stroke(); } g.restore();
    metal(g, x - .3 * k, y - .52 * k, .6 * k, .14 * k, .04 * k, 'brass', { shadow: false, line: false });
    return [x, y - 1.62 * k];
  }
  Q.post = (g, x, y, o = {}) => { const W = begin(g, x, y, o); const p = post2(g, 0, 0, o.col || 'k', o.view || 'side'); obs(g, o, -.6, -1.7, 1.2, 1.7); W.end(); return { top: W(p[0], p[1]) }; };
  Q._.post2 = post2;

  /* =====================================================================
     导线（彩色软导线）：pts 为逻辑坐标折线，自动画成光滑曲线；o.col 'r'|'k'|'y'|'g'|'b' 或颜色；o.w 线宽（px，默认 3.2）；o.plug [起, 终] 是否画插头
     Q.sag(a, b, droop, n)：两点之间自然下垂的软导线控制点（droop 下垂量，px）
     ===================================================================== */
  function smooth(pts, n = 8) {
    if (pts.length < 3) return pts; const out = [];
    for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(j => .5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); } }
    out.push(pts[pts.length - 1]); return out;
  }
  Q.smooth = smooth;
  Q.sag = (a, b, droop = 30, n = 12) => { const out = []; for (let i = 0; i <= n; i++) { const t = i / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(Math.PI * t) * droop]); } return out; };
  Q.wire = (g, pts, o = {}) => {
    const col = C.wire[o.col] || o.col || C.wire.r, w = o.w || 3.2, P = pts.length > 2 && o.smooth !== false ? smooth(pts) : pts;
    const line = (c, lw, dx = 0, dy = 0) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)); g.stroke(); };
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; if (o.alpha != null) g.globalAlpha *= o.alpha;
    line(PAL.dark ? 'rgba(0,0,0,.5)' : 'rgba(60,40,20,.22)', w + 1.6, .8, 1.8);
    line(mix(col, -.38), w + 1); line(col, w * .78); line('rgba(255,255,255,.42)', Math.max(.7, w * .22), -.35, -w * .2);
    g.restore();
    if (!o.noObs && w >= 1.4) K.obsPoly(g, P, w + 2);
    const plug = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (p[0] - q[0]) / L, uy = (p[1] - q[1]) / L; g.save(); g.lineCap = 'round'; g.strokeStyle = mix(col, -.3); g.lineWidth = w * 2.3; g.beginPath(); g.moveTo(p[0] - ux * w * 3.4, p[1] - uy * w * 3.4); g.lineTo(p[0] - ux * w * 1.1, p[1] - uy * w * 1.1); g.stroke(); g.strokeStyle = mix(col, .15); g.lineWidth = w * 1.5; g.stroke(); g.restore(); };
    if (o.plug) { if (o.plug[0]) plug(P[0], P[Math.min(3, P.length - 1)]); if (o.plug[1]) plug(P[P.length - 1], P[Math.max(0, P.length - 4)]); }
    return P;
  };
  /* 细绳（棉线） */
  Q.thread = (g, pts, o = {}) => { g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; const line = (c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }; line(PAL.dark ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.8)', (o.w || 1.8) + 1.8); line(o.col || (PAL.dark ? '#e3d6b6' : '#8a7348'), o.w || 1.8); g.restore(); if (!o.noObs) K.obsPoly(g, pts, (o.w || 1.8) + 1); };

  /* =====================================================================
     打点计时器。锚点：振针（放电针）正下方的纸带上表面；局部 x 向右（纸带向右出、接小车），机身在振针左侧 15.7 cm。
     o.kind: 'em' 电磁打点计时器（默认）| 'spark' 电火花计时器；o.ph 振片相位（rad）；o.spark 放电亮度 0～1；o.power 是否通电（指示灯）
     返回 {needle, posts:[红, 黑]（电磁）| cord（电火花电源线出口）, holes:[左, 右] 限位孔, x0, x1 机身两端}
     ===================================================================== */
  Q.timer = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), kind = o.kind || 'em', R = { needle: W(0, 0) };
    if (kind === 'em') {
      // 振片支座、线圈、永磁体（在纸带后方）
      solid(g, -11.65, -4.0, 1.5, 4.0, .15, C.slate);
      solid(g, -11.7, -3.65, 1.6, .9, .12, C.slate, { shadow: false });
      const coil = g.createLinearGradient(0, -4.45, 0, -1.95); coil.addColorStop(0, '#7a3a14'); coil.addColorStop(.3, '#f0ad6c'); coil.addColorStop(.55, '#c8763d'); coil.addColorStop(1, '#5e2a0a');
      g.save(); shadow(g, .6); g.fillStyle = coil; rr(g, -8.9, -4.45, 4.6, 2.5, .15); g.fill(); g.restore();
      g.save(); g.strokeStyle = 'rgba(70,30,6,.45)'; g.lineWidth = PX(.7); for (let xx = -8.75; xx < -4.35; xx += .22) { g.beginPath(); g.moveTo(xx, -4.45); g.lineTo(xx + .1, -1.95); g.stroke(); } g.restore();
      solid(g, -9.15, -4.7, .3, 3.0, .08, C.bake, { shadow: false }); solid(g, -4.45, -4.7, .3, 3.0, .08, C.bake, { shadow: false });
      solid(g, -2.8, -4.7, 2.0, .9, .12, C.nPole); solid(g, -2.8, -2.6, 2.0, .9, .12, C.slate);
      solid(g, -3.3, -4.7, .55, 3.0, .1, C.slate, { shadow: false });
      txt(g, 'N', -1.8, -4.25, .66, '#fff', { bold: true }); txt(g, 'S', -1.8, -2.15, .66, '#fff', { bold: true });
      // 振片 + 振针（随相位摆动）
      const tip = Math.sin(o.ph || 0) * .35, a = Math.atan2(tip, 10.9);
      stroke(g, [[-10.9, -3.2], [-10.9 + 10.9 * Math.cos(a), -3.2 - 10.9 * Math.sin(a)]], '#8d97a4', .16, { cm: true });
      stroke(g, [[-10.9, -3.24], [-10.9 + 10.9 * Math.cos(a), -3.24 - 10.9 * Math.sin(a)]], '#eef2f6', .05, { cm: true });
      metal(g, -.25, -3.35 - tip, .5, .32, .05, 'steel', { shadow: false });
      stroke(g, [[0, -3.1 - tip], [0, -.45 - tip]], '#6f7987', .12, { cm: true }); stroke(g, [[-.02, -3.1 - tip], [-.02, -.5 - tip]], '#f4f6f8', .04, { cm: true });
      // 复写纸圆片（侧视为薄片）
      solid(g, -1.8, -.16, 3.6, .1, .03, '#141416', { shadow: false, line: false });
      // 接线柱（后方，红黑）
      R.posts = [post2(g, -14.3, -.1, 'r', 'side', .9), post2(g, -12.6, -.1, 'k', 'side', .9)].map(p => W(p[0], p[1]));
      // 底座（蓝色烤漆铸件）+ 铭牌
      solid(g, -15.7, .1, 19.4, 1.2, .25, C.blue);
      solid(g, -12.9, .38, 7.4, .66, .08, '#d9dde3', { shadow: false, hi: .1 });
      txt(g, '电磁打点计时器', -9.2, .72, .42, '#1e2633', { bold: true });
      [-15.2, 3.1].forEach(xx => screw(g, xx, .7, .2));
    } else {
      // 电火花计时器：白色机身在纸带下方
      solid(g, -15.7, .08, 19.4, 5.5, .6, '#eef0f2');
      g.save(); g.fillStyle = C.blue; g.fillRect(-15.3, 4.15, 18.6, .3); g.restore();
      txt(g, '电火花计时器', -8.5, 1.9, .62, '#29303a', { bold: true }); txt(g, '~220 V  50 Hz', -8.5, 2.9, .42, '#596270');
      const on = o.power; g.save(); g.fillStyle = on ? '#ff5a4a' : '#7b2a26'; if (on) { g.shadowColor = '#ff4a3a'; g.shadowBlur = 8; } g.beginPath(); g.arc(1.2, 1.6, .3, 0, TAU); g.fill(); g.restore();
      solid(g, .55, 2.8, 1.3, .8, .12, C.black); solid(g, .7, 2.9, 1.0, .35, .08, C.red, { shadow: false });
      solid(g, -2, -.3, 4, .28, .05, C.felt, { shadow: false, line: false });                    // 墨粉纸盘
      solid(g, -.8, -4.6, 1.2, 4.4, .25, '#e7e9ec'); solid(g, -.7, -3.6, 1.0, .9, .2, '#e7e2d6');  // 放电针支架
      stroke(g, [[0, -2.8], [0, -.45]], '#6f7987', .1, { cm: true });
      if (o.spark > 0) { g.save(); g.globalAlpha *= Math.min(1, o.spark * 1.5); const sg = g.createRadialGradient(0, -.3, 0, 0, -.3, .9); sg.addColorStop(0, 'rgba(255,245,200,1)'); sg.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = sg; g.beginPath(); g.arc(0, -.3, .9, 0, TAU); g.fill(); stroke(g, [[0, -.45], [-.15, -.35], [.12, -.25], [0, -.15]], '#fff3b0', 2); g.restore(); }
      R.cord = W(-15.7, 3.4); metal(g, -16.4, 3.0, .8, .8, .2, 'black');
    }
    // 限位孔（两端：带缝的钢片）
    [-14.9, 3].forEach(xx => { metal(g, xx - .1, -1.55, .2, 1.45, .04, 'steel', { dir: 'v', sk: .4 }); metal(g, xx - .3, -1.7, .6, .2, .05, 'steel', { shadow: false }); });
    R.holes = [W(-14.9, -.05), W(3, -.05)]; R.x0 = W(-15.7, 0); R.x1 = W(3.7, 0);
    obs(g, o, -15.7, kind === 'em' ? -4.8 : -4.7, 19.4, kind === 'em' ? 6.1 : 10.3);
    W.end(); return R;
  };

  /* =====================================================================
     力学小车。锚点：车尾下沿在轨道面上的点（车轮着地线）；局部 x 指向车头。
     o.n 车上砝码条数（0～3）；o.roll 车轮转角（rad）；o.hook 是否画前拉钩（默认 true）
     尺寸 Q.SPEC.cart：长 18 cm，车身离地 2.33 cm、高 4.33 cm，车轮半径 1.33 cm（轮心 x = 3、15）
     返回 {hook 前拉钩, tail 尾部纸带夹, cg 车身中心, deck 车顶面中点}
     ===================================================================== */
  Q.SPEC = { cart: { L: 18, clear: 2.33, H: 4.33, wr: 1.33, wx: [3, 15] } };
  Q.cart = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), S = Q.SPEC.cart, top = -(S.clear + S.H), hy = -(S.clear + S.H / 2);
    // 车上砝码（黄铜条）
    for (let i = 0; i < (o.n || 0); i++) { const bx = 2.33 + i * 4.67; solid(g, bx, top - 1.67, 3.67, 1.67, .2, C.brass, { sk: .6 }); g.save(); g.fillStyle = 'rgba(90,60,10,.35)'; g.fillRect(bx + 1.67, top - 1.67, .33, .67); g.restore(); }
    // 车身（实验室蓝阳极氧化）+ 铝顶板 + 侧面铭牌
    solid(g, 0, top, S.L, S.H, .5, C.blue);
    metal(g, .3, top - .3, S.L - .6, .42, .12, 'alu', { shadow: false });
    g.save(); g.fillStyle = 'rgba(255,255,255,.12)'; rr(g, .8, top + .8, S.L - 1.6, S.H - 1.6, .3); g.fill(); g.restore();
    txt(g, '力学小车', S.L / 2, hy + .15, .7, 'rgba(255,255,255,.9)', { bold: true });
    // 车轮（橡胶轮胎 + 镀铬轮毂 + 三根辐条）
    S.wx.forEach(wx => { ball(g, wx, -S.wr, S.wr, C.rubber, { sk: .5 }); ball(g, wx, -S.wr, S.wr * .55, '#c9d0d8', { shadow: false });
      g.save(); g.strokeStyle = '#4a515c'; g.lineWidth = PX(1.3); for (let k = 0; k < 3; k++) { const a = (o.roll || 0) + k * TAU / 3; g.beginPath(); g.moveTo(wx, -S.wr); g.lineTo(wx + Math.cos(a) * S.wr * .52, -S.wr + Math.sin(a) * S.wr * .52); g.stroke(); } g.restore();
      ball(g, wx, -S.wr, .2, '#7d858f', { shadow: false, line: false }); });
    // 尾部纸带夹、前拉钩
    solid(g, -.55, top + 1.2, .6, 2.0, .1, C.bake, { sk: .4 });
    if (o.hook !== false) { metal(g, S.L, hy - .18, .55, .36, .08, 'chrome', { shadow: false }); g.save(); g.strokeStyle = '#8b939e'; g.lineWidth = .14; g.beginPath(); g.arc(S.L + .9, hy, .38, -Math.PI * .5, Math.PI * .5); g.stroke(); g.restore(); }
    obs(g, o, -.5, top - (o.n ? 1.7 : 0), S.L + 1.4, -top + (o.n ? 1.7 : 0), 1.2);
    const R = { hook: W(S.L + .9 + .38, hy), tail: W(-.25, top + 2.2), cg: W(S.L / 2, hy), deck: W(S.L / 2, top - .3) }; W.end(); return R;
  };

  /* =====================================================================
     长木板（带刻度尺条）。锚点：木板左端上表面；局部 x 沿板向右。o.len 长度 cm（默认 100）；o.th 厚 cm（默认 2）；o.scale 是否画刻度（默认 true）
     返回 {P(u)：距左端 u cm 处的板面点, end：右端上表面}
     气垫导轨 Q.airTrack(g, x, y, o)：锚点为导轨左端顶面，o.len（默认 120 cm）；返回 {P(u)}
     ===================================================================== */
  Q.board = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), L = o.len || 100, th = o.th || 2;
    woodBlock(g, 0, 0, L, th, .25, C.woodPale, { sk: 1 });
    if (o.scale !== false) { const s = S2, y0 = th * .18; g.save(); g.fillStyle = 'rgba(42,33,22,.85)'; g.strokeStyle = 'rgba(42,33,22,.85)';
      for (let k = 0; k <= L - 2; k++) { const xx = 1 + k, big = k % 10 === 0, mid = k % 5 === 0, hh = th * (big ? .5 : mid ? .36 : .22); if (!big && !mid && s < 3) continue; g.fillRect(xx - PX(.4), y0, PX(big ? 1 : .8), hh); if (big && s * 10 > 26) txt(g, String(k), xx + .3, th * .78, Math.min(.9, th * .42), 'rgba(42,33,22,.9)', { align: 'left' }); } g.restore(); }
    obs(g, o, 0, 0, L, th, .4);
    const R = { P: u => W(u, 0), end: W(L, 0), len: L }; W.end(); return R;
  };
  Q.airTrack = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), L = o.len || 120;
    metal(g, 0, 0, L, 1.6, .2, 'alu', { sk: 1 });                                   // 导轨顶面（截面为三角，侧视为带孔铝型材）
    g.save(); g.fillStyle = 'rgba(20,24,30,.75)'; for (let u = 3; u < L - 2; u += 2.5) { g.beginPath(); g.arc(u, .55, .14, 0, TAU); g.fill(); } g.restore();
    metal(g, .5, 1.6, L - 1, 1.4, .1, 'alu', { shadow: false });
    solid(g, -1.4, -1.2, 1.6, 4.4, .2, C.slate); solid(g, L - .2, -1.2, 1.6, 4.4, .2, C.slate);   // 两端端盖（带缓冲弹簧）
    metal(g, L + 1.4, 1.2, 1.6, 1.2, .2, 'black'); txt(g, '气垫导轨', 6, 2.3, .7, '#3a414c', { bold: true });
    obs(g, o, -1.4, -1.2, L + 4.4, 4.4, .4);
    const R = { P: u => W(u, 0), len: L }; W.end(); return R;
  };
  /* 滑块（气垫导轨用）+ 遮光片。锚点：滑块底面中点（导轨顶面）；o.len 滑块长 cm（默认 10）；o.flag 遮光片宽 cm（0 不画）。返回 {flag:[x 中, y 顶]} */
  Q.glider = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), L = o.len || 10, f = o.flag ?? 1;
    polyFill(g, [[-L / 2, 0], [-L / 2 + .4, -2.6], [L / 2 - .4, -2.6], [L / 2, 0]], '#c2c8cf');
    metal(g, -L / 2 + .3, -2.9, L - .6, .4, .1, 'alu', { shadow: false });
    if (f > 0) { solid(g, -f / 2, -5.4, f, 2.5, .05, '#141518', { sk: .4 }); }
    obs(g, o, -L / 2, -5.4, L, 5.4, 1);
    const R = { flag: W(0, -5.4), top: W(0, -2.9) }; W.end(); return R;
  };

  /* =====================================================================
     钩码（50 g，黄铜圆柱）。锚点：上挂钩顶点（挂点）；局部 y 向下。o.label 刻字（默认 '50g'）
     返回 {next：下一个钩码的挂点（叠挂节距 2.67 cm）, bottom：下环最低点, body:[上, 下]}
     ===================================================================== */
  Q.hookWeight = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), r = 1.33;
    g.save(); g.strokeStyle = '#a77f2c'; g.lineWidth = .16; g.lineCap = 'round'; g.beginPath(); g.arc(0, .3, .28, Math.PI * .95, Math.PI * 2.55); g.stroke(); g.beginPath(); g.moveTo(0, .58); g.lineTo(0, .55 + .02); g.stroke(); g.restore();
    metal(g, -.1, .5, .2, .12, .02, 'brass', { shadow: false, line: false });
    metal(g, -.35, .55, .7, .2, .05, 'brass', { shadow: false });
    metal(g, -r, .7, 2 * r, 1.85, .22, 'brass', { dir: 'v', sk: .7 });
    g.save(); g.fillStyle = 'rgba(110,75,15,.28)'; g.fillRect(-r, 1.72, 2 * r, .14); g.restore();
    if (o.label !== false) txt(g, o.label || '50g', 0, 1.35, .42, 'rgba(90,60,10,.75)', { bold: true });
    g.save(); g.strokeStyle = '#a77f2c'; g.lineWidth = .14; g.beginPath(); g.arc(0, 2.78, .22, 0, TAU); g.stroke(); g.restore();
    obs(g, o, -r, 0, 2 * r, 3, 1);
    const R = { next: W(0, 2.67), bottom: W(0, 3.0), body: [W(0, .7), W(0, 2.55)] }; W.end(); return R;
  };
  /* 槽码 + 挂钩托盘。锚点：挂钩顶（细绳连接点）；n 片槽码（每片 1.17 cm 厚、节距 1.33 cm）。返回 {bottom 托盘底, top 第一片顶} */
  Q.slotHanger = (g, x, y, n, o = {}) => {
    const W = begin(g, x, y, o);
    g.save(); g.strokeStyle = '#8b939e'; g.lineWidth = .12; g.beginPath(); g.arc(0, .28, .26, Math.PI * 1.05, Math.PI * 2.7); g.stroke(); g.restore();
    metal(g, -.14, .5, .28, 1.0 + n * 1.333 + .2, .05, 'chrome', { dir: 'v', shadow: false });
    for (let i = 0; i < n; i++) { const yy = 1 + i * 1.333; metal(g, -2, yy, 4, 1.17, .15, 'steel', { sk: .5 }); g.save(); g.fillStyle = 'rgba(20,24,30,.5)'; g.fillRect(-.2, yy, .4, .7); g.restore(); }
    metal(g, -2.33, 1 + n * 1.333, 4.67, .67, .15, 'steel', { sk: .6 });
    obs(g, o, -2.4, 0, 4.8, 1.8 + n * 1.333, 1.2);
    const R = { bottom: W(0, 1.67 + n * 1.333), top: W(0, 1) }; W.end(); return R;
  };
  /* 单片槽码 Q.slotDisc / 小车砝码条 Q.carWeight（托盘、拖动中的“器材”图标）：锚点为中心 */
  Q.slotDisc = (g, x, y, o = {}) => { const W = begin(g, x, y, o); metal(g, -2, -.58, 4, 1.17, .15, 'steel', { sk: .5 }); g.save(); g.fillStyle = 'rgba(20,24,30,.5)'; g.fillRect(-.2, -.58, .4, .7); g.restore(); W.end(); };
  Q.carWeight = (g, x, y, o = {}) => { const W = begin(g, x, y, o); solid(g, -1.83, -.83, 3.67, 1.67, .2, C.brass, { sk: .6 }); g.save(); g.fillStyle = 'rgba(90,60,10,.35)'; g.fillRect(-.17, -.83, .33, .67); g.restore(); W.end(); };
  /* 砝码（黄铜，带提钮）。锚点：底面中心。o.g 质量（g，默认 100），尺寸按黄铜密度换算。返回 {top 提钮顶, h 高度 px} */
  Q.mass = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), m = o.g || 100, d = 2.27 * Math.cbrt(m / 100), h = d * 1.1, kd = d * .42, kh = d * .42;
    metal(g, -d / 2, -h, d, h, d * .08, 'brass', { dir: 'v', sk: .8 });
    metal(g, -d / 2 - .04, -h * .2, d + .08, h * .06, .02, 'brass', { shadow: false, line: false });
    metal(g, -kd * .28, -h - kh * .45, kd * .56, kh * .5, .05, 'brass', { dir: 'v', shadow: false });
    g.save(); g.translate(0, -h - kh * .78); const gr = g.createRadialGradient(-kd * .15, -kd * .15, 0, 0, 0, kd * .5); gr.addColorStop(0, '#fff1b8'); gr.addColorStop(1, '#a87b22'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, kd / 2, kh * .36, 0, 0, TAU); g.fill(); g.restore();
    txt(g, m >= 1000 ? m / 1000 + 'kg' : m + 'g', 0, -h * .55, Math.min(.5, d * .2), 'rgba(90,60,10,.8)', { bold: true });
    obs(g, o, -d / 2, -h - kh, d, h + kh, 1);
    const R = { top: W(0, -h - kh * 1.1), h: (h + kh) * S2 }; W.end(); return R;
  };

  /* =====================================================================
     滑轮（铝合金 V 槽轮，三个减重孔 + 红色标记点）。锚点：轮心。o.r 外半径 cm（默认 1.83）；o.phi 转角（rad，绳动时 φ = s / r_槽）
     o.mount：'clamp' 夹在桌边（需 o.edge = {x, y, th} 桌面右前沿的逻辑坐标与桌面厚 cm）| 'hang' 上方吊架（o.len 吊杆长 cm）| 无
     返回 {rg 绳槽半径（px）, r 外半径（px）}
     Q.wrap(a, c, rg, b, dir)：绳从 a 点绕过圆心 c、半径 rg 的轮槽到 b 点（dir = 1 顺时针、−1 逆时针，画布方向），返回相切的折线点列
     ===================================================================== */
  Q.pulley = (g, cx, cy, o = {}) => {
    const s = o.s || Q.S, r = o.r || 1.83, rg = r - .27;
    if (o.mount === 'clamp' && o.edge) {   // 桌边 C 形夹：竖杆从轮轴下来，夹住桌面
      const e = o.edge, th = (o.edge.th || 4) * s, fx = e.x + 1.5 * s, top = cy + .3 * s, bot = e.y + th + 1.5 * s;
      g.save(); const ss = S2; S2 = 1;
      metal(g, cx - .4 * s, cy - .4 * s, fx - cx + .8 * s, .8 * s, .3 * s, 'iron', { line: false });
      metal(g, fx - .5 * s, top, 1.0 * s, bot - top, .3 * s, 'iron', { dir: 'v' });
      metal(g, e.x - 2 * s, e.y - .9 * s, fx - e.x + 2.5 * s, .9 * s, .25 * s, 'iron');
      metal(g, e.x - 2.4 * s, bot - 1.1 * s, fx - e.x + 2.9 * s, 1.1 * s, .25 * s, 'iron');
      metal(g, e.x - 1.2 * s, e.y + th - .2 * s, .5 * s, bot - (e.y + th) - .9 * s, .1 * s, 'chrome', { dir: 'v', shadow: false });
      metal(g, e.x - 1.9 * s, e.y + th - .5 * s, 1.9 * s, .45 * s, .15 * s, 'steel', { shadow: false });
      metal(g, e.x - 1.2 * s, bot + .1 * s, .5 * s, 2.4 * s, .1 * s, 'chrome', { dir: 'v' });
      metal(g, e.x - 2.6 * s, bot + 2.2 * s, 3.4 * s, .45 * s, .2 * s, 'chrome'); ball(g, e.x - 2.75 * s, bot + 2.42 * s, .38 * s, C.bake); ball(g, e.x + .95 * s, bot + 2.42 * s, .38 * s, C.bake);
      S2 = ss; g.restore();
      if (!o.noObs) K.obsRect(g, e.x - 2.6 * s, cy - .5 * s, fx - e.x + 3.5 * s, bot + 3 * s - cy, .6);
    } else if (o.mount === 'hang') {
      const L = (o.len || 4) * s; g.save(); const ss = S2; S2 = 1;
      metal(g, cx - .25 * s, cy - L, .5 * s, L - .2 * s, .1 * s, 'chrome', { dir: 'v' });
      polyFill(g, [[cx - (r + .5) * s, cy - .2 * s], [cx - (r + .5) * s, cy - (r + .7) * s], [cx + (r + .5) * s, cy - (r + .7) * s], [cx + (r + .5) * s, cy - .2 * s], [cx + (r + .15) * s, cy - .2 * s], [cx + (r + .15) * s, cy - (r + .35) * s], [cx - (r + .15) * s, cy - (r + .35) * s], [cx - (r + .15) * s, cy - .2 * s]], C.iron, { sk: .6 });
      ball(g, cx, cy - L - .3 * s, .45 * s, C.chrome); S2 = ss; g.restore();
    }
    const W = begin(g, cx, cy, Object.assign({}, o, { ang: 0, flip: false }));
    g.save(); shadow(g, .6); const gr = g.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r); gr.addColorStop(0, '#f3f5f8'); gr.addColorStop(.6, '#c9ced5'); gr.addColorStop(1, '#7c848f'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore();
    g.save(); g.strokeStyle = 'rgba(40,46,56,.55)'; g.lineWidth = PX(1.1); g.beginPath(); g.arc(0, 0, r - PX(.6), 0, TAU); g.stroke(); g.strokeStyle = 'rgba(40,46,56,.35)'; g.beginPath(); g.arc(0, 0, rg, 0, TAU); g.stroke(); g.restore();
    const ph = o.phi || 0;
    g.save(); g.fillStyle = 'rgba(40,44,52,.72)'; for (let i = 0; i < 3; i++) { const a = ph + i * TAU / 3; g.beginPath(); g.arc(Math.cos(a) * r * .45, Math.sin(a) * r * .45, r * .17, 0, TAU); g.fill(); } g.restore();
    g.save(); g.fillStyle = C.red; g.beginPath(); g.arc(Math.cos(ph + Math.PI / 3) * r * .72, Math.sin(ph + Math.PI / 3) * r * .72, r * .085, 0, TAU); g.fill(); g.restore();
    ball(g, 0, 0, r * .2, C.chrome, { shadow: false });
    if (!o.noObs) K.obsRect(g, -r, -r, 2 * r, 2 * r, 1);
    W.end(); return { rg: rg * (o.s || Q.S), r: r * (o.s || Q.S) };
  };
  Q.wrap = (a, c, rg, b, dir = 1) => {
    const tan = (p, inbound) => { const dx = p[0] - c[0], dy = p[1] - c[1], d = Math.hypot(dx, dy); if (d <= rg + 1e-6) return Math.atan2(dy, dx); const base = Math.atan2(dy, dx), al = Math.acos(rg / d);
      for (const th of [base + al, base - al]) { const tx = Math.cos(th), ty = Math.sin(th), vx = -ty * dir, vy = tx * dir, P = [c[0] + tx * rg, c[1] + ty * rg]; const dot = inbound ? (P[0] - p[0]) * vx + (P[1] - p[1]) * vy : (p[0] - P[0]) * vx + (p[1] - P[1]) * vy; if (dot > 0) return th; } return base; };
    const t1 = tan(a, true), t2 = tan(b, false); let d = (t2 - t1) * dir; while (d < 0) d += TAU; while (d >= TAU) d -= TAU;
    const n = Math.max(2, Math.ceil(d / .12)), out = [a]; for (let i = 0; i <= n; i++) { const t = t1 + dir * d * i / n; out.push([c[0] + Math.cos(t) * rg, c[1] + Math.sin(t) * rg]); } out.push(b); return out;
  };

  /* =====================================================================
     铁架台（铸铁底座 + 镀铬立杆）。锚点：底座底面中心（桌面上）。o.h 立杆高 cm（默认 50）；o.rod 立杆相对底座中心的 x（cm，默认 −6）；o.bw 底座宽（默认 20）
     返回 {rx 立杆中心 x, top 立杆顶 y, base 底座顶 y}
     Q.boss(g, rx, y, o)：十字夹 + 横杆。(rx, y) 为立杆上夹的位置；o.len 横杆长 cm（正为向右）；o.jaw 横杆末端画铁夹（夹试管/弹簧等）
     返回 {end 横杆末端}
     ===================================================================== */
  Q.stand = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), h = o.h || 50, bw = o.bw || 20, rx = o.rod ?? -6;
    metal(g, rx - .5, -h, 1.0, h - 1.5, .3, 'chrome', { dir: 'v' });
    ball(g, rx, -h, .5, C.chrome, { shadow: false, line: false });
    polyFill(g, [[-bw / 2, 0], [-bw / 2 + .5, -1.6], [bw / 2 - .5, -1.6], [bw / 2, 0]], C.iron, { sk: 1.2 });
    g.save(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = PX(1); g.beginPath(); g.moveTo(-bw / 2 + .6, -1.5); g.lineTo(bw / 2 - .6, -1.5); g.stroke(); g.restore();
    metal(g, rx - 1.1, -2.4, 2.2, .9, .2, 'brass', { sk: .5 });
    txt(g, '铁架台', bw / 2 - 3.4, -.75, .55, 'rgba(230,232,236,.5)', { bold: true });
    obs(g, o, -bw / 2, -1.6, bw, 1.6, .6); obs(g, o, rx - .5, -h, 1, h, .4);
    const R = { rx: W(rx, 0)[0], top: W(rx, -h)[1], base: W(0, -1.6)[1], rod: [W(rx, -h), W(rx, -1.6)] }; W.end(); return R;
  };
  Q.boss = (g, rx, y, o = {}) => {
    const len = o.len ?? 12, dir = len >= 0 ? 1 : -1, W = begin(g, rx, y, Object.assign({}, o, { ang: 0 }));
    metal(g, Math.min(0, len), -.42, Math.abs(len), .84, .4, 'chrome');
    solid(g, -1.1, -1.25, 2.2, 2.5, .35, C.iron, { sk: .8 });
    screw(g, 0, 0, .35, .4);
    metal(g, -dir * 1.1 - (dir > 0 ? 1.3 : 0), -.25, 1.3, .5, .1, 'chrome', { shadow: false }); ball(g, -dir * 2.7, 0, .55, C.bake);
    let end = [len, 0];
    if (o.jaw) { const ex = len; solid(g, ex - dir * .2 - (dir > 0 ? 0 : 1.2), -1.1, 1.2, 2.2, .3, C.iron, { sk: .6 }); metal(g, ex + dir * 1.0 - (dir > 0 ? 0 : 2.2), -.95, 2.2, .3, .1, 'steel', { shadow: false }); metal(g, ex + dir * 1.0 - (dir > 0 ? 0 : 2.2), .65, 2.2, .3, .1, 'steel', { shadow: false }); end = [ex + dir * 2.2, 0]; }
    if (!o.noObs) K.obsRect(g, Math.min(-1.1, len), -1.25, Math.abs(len) + 2.2, 2.5, .6);
    const R = { end: W(end[0], end[1]) }; W.end(); return R;
  };

  /* =====================================================================
     刻度尺。锚点：“0”刻度线与刻度边的交点。o.len 量程 cm（默认 30）；o.dir 'h' 水平（刻度边在上，数值向右增大）| 'v' 竖直（刻度边在左，数值向下增大）
     o.kind 'wood' 木尺（默认）| 'steel' 钢直尺 | 'clear' 透明；o.w 尺宽 cm（默认 3）；o.from 起始读数（默认 0）；o.unit 尺头单位字样（默认 'cm'）
     返回 {P(v)：读数 v cm 处刻度边上的点}
     ===================================================================== */
  Q.ruler = (g, x, y, o = {}) => {
    const v = o.dir === 'v', W = begin(g, x, y, Object.assign({}, o, { ang: (o.ang || 0) + (v ? Math.PI / 2 : 0) })), sd = v ? -1 : 1;   // 竖直时尺身在刻度边右侧（局部 −y）
    const L = o.len || 30, w = o.w || 3, kind = o.kind || 'wood', s = S2, by = v ? -w : 0;
    if (kind === 'steel') metal(g, -1, by, L + 2, w, .12, 'steel', { sk: .6 }); else if (kind === 'clear') { g.save(); g.fillStyle = 'rgba(220,235,245,.55)'; rr(g, -1, by, L + 2, w, .15); g.fill(); g.strokeStyle = 'rgba(120,150,170,.7)'; g.lineWidth = PX(1); g.stroke(); g.restore(); } else woodBlock(g, -1, by, L + 2, w, .15, C.woodPale, { sk: .6 });
    const ink = kind === 'steel' ? '#1e2228' : '#2a2116', step = s * .1 >= 1.6 ? .1 : s * .5 >= 1.6 ? .5 : 1, nstep = s >= 18 ? 1 : s >= 9 ? 2 : s >= 4 ? 5 : 10;
    const fs = Math.min(w * .26, Math.max(.32, 11 / s)), rot = v ? -Math.PI / 2 : 0;
    g.save(); g.fillStyle = ink;
    for (let k = 0; k <= Math.round(L / step); k++) { const u = k * step, m = Math.round(u * 10), big = m % 10 === 0, mid = m % 5 === 0, hh = w * (big ? .38 : mid ? .27 : .16); g.fillRect(u - PX(big ? .55 : .4), v ? -hh : 0, PX(big ? 1.1 : .8), hh);
      if (big && (Math.round(u) % nstep === 0)) txt(g, String(Math.round(u + (o.from || 0))), u + (v ? 0 : 0), sd * (w * .38 + fs * (v ? .9 : .75)), fs, ink, { bold: true, rot }); }
    g.restore();
    txt(g, o.unit ?? 'cm', -.5, sd * w * .82, Math.min(w * .18, .6), rgba(RGB(ink), .7), { rot });
    obs(g, o, -1, by, L + 2, w, .5);
    const R = { P: u => W(u - (o.from || 0), 0) }; W.end(); return R;
  };

  /* =====================================================================
     光电门。锚点：光束中心。o.view 'side'（默认，侧视：只见一臂，红色发光窗）| 'front'（沿导轨方向看：门形支架）；o.blocked 挡光（发光管亮）
     返回 {cable 信号线出口}
     数字计时器 Q.digiTimer(g, x, y, o)：锚点为底面中心；o.text 显示读数（默认 '0.00'），o.unit（默认 'ms'），o.on。返回 {ports:[Ⅰ, Ⅱ]}
     秒表 Q.stopwatch(g, x, y, o)：锚点为表盘中心；o.t 读数（s），o.r 表盘半径 cm（默认 2.7）。返回 {crown}
     ===================================================================== */
  Q.gate = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), lit = !!o.blocked;
    if (o.view === 'front') {
      polyFill(g, [[-3.4, 2.2], [-3.4, -4.6], [3.4, -4.6], [3.4, 2.2], [2.2, 2.2], [2.2, -3.4], [-2.2, -3.4], [-2.2, 2.2]], C.blue, { sk: 1 });
      [-2.2, 2.2].forEach((xx, i) => { g.save(); g.fillStyle = i ? (lit ? '#ff5340' : '#7b2a22') : '#2a2d33'; if (lit && i) { g.shadowColor = '#ff4030'; g.shadowBlur = 8; } g.beginPath(); g.arc(xx, 0, .28, 0, TAU); g.fill(); g.restore(); });
      stroke(g, [[-2.2, 0], [2.2, 0]], lit ? 'rgba(255,80,60,.0)' : 'rgba(255,80,60,.55)', 1.2, { dash: [3, 3] });
    } else {
      solid(g, -.9, -4.6, 1.8, 6.8, .3, C.blue, { sk: 1 });
      solid(g, -1.2, -5.6, 2.4, 1.3, .3, C.blueDk);
      g.save(); g.fillStyle = '#10151c'; g.beginPath(); g.arc(0, 0, .42, 0, TAU); g.fill(); g.fillStyle = lit ? '#ff5340' : '#5c231e'; if (lit) { g.shadowColor = '#ff4030'; g.shadowBlur = 10; } g.beginPath(); g.arc(0, 0, .26, 0, TAU); g.fill(); g.restore();
      txt(g, '光电门', 0, -2.4, .45, 'rgba(255,255,255,.8)', { rot: -Math.PI / 2 });
    }
    obs(g, o, -3.4, -5.6, 6.8, 7.8, .8);
    const R = { cable: W(0, -5.6) }; W.end(); return R;
  };
  /* 七段数码管：txt 为数字串（可含小数点），右对齐于 xr，字高 h */
  function seg7(g, txt7, xr, yc, h, col, ghost) {
    const SEG = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '' };
    const w = h * .52, t = h * .12, gap = h * .2, chars = []; for (const ch of String(txt7)) { if (ch === '.') { if (chars.length) chars[chars.length - 1].dp = true; } else chars.push({ ch, dp: false }); }
    let x = xr - chars.length * (w + gap) + gap;
    const segPath = (x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy * t / 2, ny = ux * t / 2; g.beginPath(); g.moveTo(x0 + ux * t * .1, y0 + uy * t * .1); g.lineTo(x0 + ux * t * .6 + nx, y0 + uy * t * .6 + ny); g.lineTo(x1 - ux * t * .6 + nx, y1 - uy * t * .6 + ny); g.lineTo(x1 - ux * t * .1, y1 - uy * t * .1); g.lineTo(x1 - ux * t * .6 - nx, y1 - uy * t * .6 - ny); g.lineTo(x0 + ux * t * .6 - nx, y0 + uy * t * .6 - ny); g.closePath(); };
    chars.forEach(({ ch, dp }) => {
      const sk = h * .08, P = (a, b) => [x + a * w + (1 - b) * sk, yc - h / 2 + b * h], pts = { a: [P(0, 0), P(1, 0)], b: [P(1, 0), P(1, .5)], c: [P(1, .5), P(1, 1)], d: [P(0, 1), P(1, 1)], e: [P(0, .5), P(0, 1)], f: [P(0, 0), P(0, .5)], g: [P(0, .5), P(1, .5)] };
      Object.keys(pts).forEach(k => { const on = (SEG[ch] || '').includes(k); if (!on && !ghost) return; g.fillStyle = on ? col : ghost; segPath(...pts[k][0], ...pts[k][1]); g.fill(); });
      if (dp) { g.fillStyle = col; g.beginPath(); g.arc(x + w + gap * .5, yc + h / 2 - t * .4, t * .55, 0, TAU); g.fill(); }
      x += w + gap;
    });
  }
  Q.seg7 = seg7;
  /* 数码屏面板（2D、3D 贴图共用）：在 (x, y, w, h) 画深色屏 + 绿色数码 */
  Q.lcd = (g, x, y, w, h, text, o = {}) => {
    g.save(); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#16231a'); gr.addColorStop(1, '#0c150f'); g.fillStyle = gr; rr(g, x, y, w, h, Math.min(w, h) * .08); g.fill();
    const col = o.col || '#7dff9a'; if (o.glow !== false) { g.shadowColor = col; g.shadowBlur = h * .25; }
    seg7(g, text, x + w - h * (o.unit ? .9 : .18), y + h * .5, h * .62, col, 'rgba(125,255,154,.07)');
    g.shadowBlur = 0; if (o.unit) { g.fillStyle = rgba(RGB(col), .85); g.font = `600 ${h * .26}px ${SF}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(o.unit, x + w - h * .1, y + h * .82); }
    g.restore();
  };
  Q.digiTimer = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o);
    solid(g, -8, -8, 16, 8, .6, C.cream, { sk: 1.2 });
    solid(g, -7.3, -7.3, 14.6, 6.6, .4, '#2c3036', { shadow: false });
    Q.lcd(g, -6.6, -6.8, 8.6, 3.0, o.text ?? '0.00', { unit: o.unit ?? 'ms', glow: o.on !== false });
    txt(g, '数字计时器', 4.6, -6.2, .55, '#e9ecef', { bold: true }); txt(g, 'J0201', 4.6, -5.4, .42, '#9aa3ae');
    ['开始', '清零', '功能'].forEach((t, i) => { solid(g, 2.9 + i * 1.2 - .45, -4.4, .9, .55, .15, i === 1 ? C.red : '#4a4f57', { sk: .3 }); txt(g, t, 2.9 + i * 1.2, -3.55, .34, '#c9ced6'); });
    const P = [post2(g, -5.2, -1.6, 'k', 'top'), post2(g, -2.6, -1.6, 'k', 'top')]; txt(g, 'Ⅰ', -5.2, -2.6, .45, '#c9ced6'); txt(g, 'Ⅱ', -2.6, -2.6, .45, '#c9ced6');
    g.save(); g.fillStyle = o.on === false ? '#5c231e' : '#ff5340'; g.beginPath(); g.arc(6.4, -1.6, .25, 0, TAU); g.fill(); g.restore();
    obs(g, o, -8, -8, 16, 8, 1);
    const R = { ports: P.map(p => W(p[0], p[1])) }; W.end(); return R;
  };
  /* 机械秒表表盘（2D、3D 贴图共用）：在半径 R 的圆内画（圆心 (cx, cy)） */
  Q.watchFace = (g, cx, cy, R) => {
    g.save(); const gr = g.createRadialGradient(cx - R * .2, cy - R * .25, R * .1, cx, cy, R); gr.addColorStop(0, '#fffdf7'); gr.addColorStop(1, '#ebe5d6'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    g.strokeStyle = C.ink; g.fillStyle = C.ink; g.lineCap = 'butt';
    for (let i = 0; i < 300; i++) { const a = i / 300 * TAU - Math.PI / 2, big = i % 10 === 0, mid = i % 5 === 0; if (!mid && R < 30) continue; const L = R * (big ? .11 : mid ? .075 : .045); g.lineWidth = R * (big ? .016 : .008); g.beginPath(); g.moveTo(cx + Math.cos(a) * R * .95, cy + Math.sin(a) * R * .95); g.lineTo(cx + Math.cos(a) * (R * .95 - L), cy + Math.sin(a) * (R * .95 - L)); g.stroke(); }
    g.font = `700 ${R * .13}px ${SF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 1; k <= 6; k++) { const a = k * 5 / 30 * TAU - Math.PI / 2; g.fillText(String(k * 5), cx + Math.cos(a) * R * .7, cy + Math.sin(a) * R * .7); }
    const sx = cx, sy = cy - R * .33, sr = R * .22; g.lineWidth = R * .008; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.stroke();
    for (let i = 0; i < 15; i++) { const a = i / 15 * TAU - Math.PI / 2; g.beginPath(); g.moveTo(sx + Math.cos(a) * sr, sy + Math.sin(a) * sr); g.lineTo(sx + Math.cos(a) * sr * (i % 5 ? .85 : .75), sy + Math.sin(a) * sr * (i % 5 ? .85 : .75)); g.stroke(); }
    g.font = `600 ${R * .075}px ${SF}`; [5, 10, 15].forEach(k => { const a = k / 15 * TAU - Math.PI / 2; g.fillText(String(k), sx + Math.cos(a) * sr * .55, sy + Math.sin(a) * sr * .55); });
    g.font = `600 ${R * .07}px ${SF}`; g.fillStyle = '#6b6152'; g.fillText('1/10 s', cx, cy + R * .38);
    g.restore();
  };
  Q.stopwatch = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), R = o.r || 2.7, t = o.t || 0;
    metal(g, -.3, -R - 1.15, .6, .7, .1, 'chrome', { dir: 'v' }); metal(g, -.55, -R - 1.7, 1.1, .6, .2, 'chrome', { dir: 'v' });
    g.save(); g.strokeStyle = '#a9b1bb'; g.lineWidth = .16; g.beginPath(); g.arc(0, -R - 2.3, .55, 0, TAU); g.stroke(); g.restore();
    [-1, 1].forEach(sg => { g.save(); g.translate(Math.sin(sg * .75) * R * 1.08, -Math.cos(sg * .75) * R * 1.08); g.rotate(sg * .75); metal(g, -.22, -.45, .44, .55, .1, 'chrome', { dir: 'v', shadow: false }); g.restore(); });
    g.save(); shadow(g, 1); const cg = g.createLinearGradient(-R, -R, R, R); cg.addColorStop(0, '#ffffff'); cg.addColorStop(.45, '#bfc6cf'); cg.addColorStop(1, '#6b737e'); g.fillStyle = cg; g.beginPath(); g.arc(0, 0, R * 1.12, 0, TAU); g.fill(); g.restore();
    Q.watchFace(g, 0, 0, R);
    const hand = (a, L, tail, w, col) => { g.save(); g.rotate(a); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, L * tail); g.lineTo(0, -L); g.stroke(); g.restore(); };
    g.save(); g.translate(0, -R * .33); hand((t / 60) / 15 * TAU, R * .19, .15, R * .03, C.ink); g.restore();
    hand((t % 30) / 30 * TAU, R * .9, .2, R * .028, C.red); ball(g, 0, 0, R * .05, C.chrome, { shadow: false, line: false });
    g.save(); const gl = g.createLinearGradient(-R, -R, R * .2, R * .2); gl.addColorStop(0, 'rgba(255,255,255,.35)'); gl.addColorStop(.5, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.restore();
    obs(g, o, -R * 1.12, -R - 2.8, R * 2.24, R * 2.24 + 2.8, 1);
    const Rr = { crown: W(0, -R - 1.7) }; W.end(); return Rr;
  };

  /* =====================================================================
     弹簧测力计（板式，蓝色框架 + 透明罩）。锚点：拉环顶端；局部 y 由拉环指向挂钩（o.ang 旋转，0 为竖直向下悬挂）。
     o.F 示数（N），o.max 量程（默认 5 N），分度值 0.1 N；o.zero 零点误差（N）
     返回 {hook 挂钩最低点（受力点）, pointer 指针尖, ring 拉环中心}
     ===================================================================== */
  Q.springScale = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), max = o.max || 5, L = 12, F = K.clamp((o.F || 0) + (o.zero || 0), -.1, max * 1.06), y0 = 3.4, py = y0 + F / max * L, ext = F / max * L;
    g.save(); g.strokeStyle = '#a9b1bb'; g.lineWidth = .22; g.beginPath(); g.arc(0, .8, .65, 0, TAU); g.stroke(); g.restore();
    metal(g, -.14, 1.4, .28, .6, .05, 'chrome', { dir: 'v', shadow: false });
    solid(g, -1.6, 1.9, 3.2, 16, .45, C.blue, { sk: 1 });                                // 蓝色框架
    solid(g, -1.15, 2.4, 2.3, 15.0, .2, '#f7f6f1', { shadow: false, hi: .05, lo: -.06 });  // 刻度板
    g.save(); g.fillStyle = C.ink; for (let i = 0; i <= max * 10; i++) { const yy = y0 + i / (max * 10) * L, big = i % 10 === 0, mid = i % 5 === 0; g.fillRect(-.15, yy - PX(.4), big ? 1.05 : mid ? .78 : .5, PX(big ? 1 : .8)); if (big) txt(g, String(i / 10), -.6, yy, .55, C.ink, { bold: true }); } g.restore();
    txt(g, 'N', -.6, y0 - .7, .5, C.ink, { bold: true });
    // 弹簧（在刻度板右侧槽内）与指针
    g.save(); g.strokeStyle = '#7d8794'; g.lineWidth = .09; g.beginPath(); const n = 16, sx = .62; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8), yy = 2.4 + t * (py - 2.4 - .2), xx = sx + Math.sin(t * n * TAU) * .32; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); g.restore();
    metal(g, .2, py - .25, .85, .5, .08, 'chrome', { shadow: false });
    g.save(); g.fillStyle = C.red; g.beginPath(); g.moveTo(-.2, py); g.lineTo(.3, py - .16); g.lineTo(.3, py + .16); g.closePath(); g.fill(); g.restore();
    metal(g, .5, py + .2, .2, 17.9 - py + ext - .3, .05, 'chrome', { dir: 'v', shadow: false });   // 拉杆（随挂钩伸出）
    solid(g, -1.3, 17.6, 2.6, .5, .15, C.blueDk, { shadow: false });
    g.save(); const gl = g.createLinearGradient(-1.6, 0, 1.6, 0); gl.addColorStop(0, 'rgba(255,255,255,.28)'); gl.addColorStop(.3, 'rgba(255,255,255,.05)'); gl.addColorStop(.32, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(-1.15, 2.4, 2.3, 15); g.restore();
    // 挂钩
    const hy = 18.1 + ext; metal(g, .5, 17.9, .2, ext + .45, .05, 'chrome', { dir: 'v', shadow: false });
    g.save(); g.strokeStyle = '#9aa3ae'; g.lineWidth = .2; g.lineCap = 'round'; g.beginPath(); g.moveTo(.6, hy + .2); g.lineTo(.6, hy + .6); g.arc(.1, hy + .6, .5, 0, Math.PI * .9); g.stroke(); g.restore();
    obs(g, o, -1.6, 0, 3.2, hy + 1.2, 1.2);
    const R = { hook: W(.1, hy + 1.1), pointer: W(-.2, py), ring: W(0, .8) }; W.end(); return R;
  };

  /* =====================================================================
     力传感器（DIS，手持式）。锚点：测钩尖端；局部 +x 由测钩指向机身（o.ang 旋转）。返回 {cable 数据线出口}
     木块 Q.block(g, x, y, o)：锚点为底面中点；o.w × o.h（cm，默认 8 × 4）；o.hooks 'r' | 'l' | 'both' | 'none'（默认 'r'）。返回 {hookR, hookL, cg, top}
     ===================================================================== */
  Q.forceSensor = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o);
    g.save(); g.strokeStyle = '#9aa3ae'; g.lineWidth = .18; g.lineCap = 'round'; g.beginPath(); g.arc(.45, .0, .45, Math.PI * .5, Math.PI * 1.95); g.stroke(); g.restore();
    metal(g, .8, -.15, 1.3, .3, .08, 'chrome', { shadow: false });
    metal(g, 1.9, -.7, .5, 1.4, .1, 'steel', { dir: 'v' });
    solid(g, 2.3, -1.8, 9, 3.6, 1.1, '#3f6fb5', { sk: 1 });
    solid(g, 3.4, -1.2, 4.6, 2.4, .4, '#e9edf2', { shadow: false });
    txt(g, '力传感器', 5.7, -.45, .55, '#1e2a3b', { bold: true }); txt(g, '±50 N', 5.7, .45, .42, '#4a5568');
    ball(g, 9.5, -.6, .3, '#35d06a', { shadow: false }); solid(g, 8.9, .1, 1.3, .7, .2, '#2a2e35', { shadow: false });
    metal(g, 11.2, -.45, 1.0, .9, .3, 'black');
    obs(g, o, 0, -1.8, 12.2, 3.6, 1);
    const R = { cable: W(12.2, 0), hook: W(0, 0) }; W.end(); return R;
  };
  Q.block = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), w = o.w || 8, h = o.h || 4, hk = o.hooks || 'r';
    woodBlock(g, -w / 2, -h, w, h, .2, o.col || C.wood, { sk: 1 });
    const eye = sx => { g.save(); g.strokeStyle = '#9aa3ae'; g.lineWidth = .14; g.beginPath(); g.arc(sx * (w / 2 + .45), -h / 2, .3, 0, TAU); g.stroke(); g.restore(); metal(g, sx > 0 ? w / 2 : -w / 2 - .18, -h / 2 - .07, .18, .14, .03, 'steel', { shadow: false, line: false }); };
    if (hk === 'r' || hk === 'both') eye(1); if (hk === 'l' || hk === 'both') eye(-1);
    obs(g, o, -w / 2, -h, w, h, 1.2);
    const R = { hookR: W(w / 2 + .75, -h / 2), hookL: W(-w / 2 - .75, -h / 2), cg: W(0, -h / 2), top: W(0, -h) }; W.end(); return R;
  };

  /* =====================================================================
     学生电源（奶白机箱 + 深色面板）。锚点：底面中心（正视）。o.V 旋钮所指电压（2～16 V）；o.on 通电；o.mode 'ac' | 'dc' 高亮输出
     返回 {acA, acB, dcN, dcP} 四个输出接线柱（面板上，俯视画法）
     ===================================================================== */
  Q.psu = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), w = 24, h = 11;
    solid(g, -w / 2, -h, w, h, .7, C.cream, { sk: 1.3 });
    solid(g, -w / 2 + .3, -.45, w - .6, .45, .1, C.creamDk, { shadow: false, line: false });
    solid(g, -w / 2 + .8, -h + .8, w - 1.6, h - 1.8, .5, '#2d3036', { shadow: false, hi: .1 });
    txt(g, '学生电源', -w / 2 + 1.6, -h + 1.8, .8, '#eef0f2', { bold: true, align: 'left' }); txt(g, 'J1202   0～16 V', -w / 2 + 1.6, -h + 2.9, .5, '#a9b1bb', { align: 'left' });
    // 电压旋钮与刻度
    const kx = -w / 2 + 5.2, ky = -h + 6.3, V = K.clamp(o.V ?? 6, 2, 16), a = Math.PI * (.75 + (V - 2) / 14 * 1.5);
    g.save(); g.fillStyle = '#c9ced6'; for (let v = 2; v <= 16; v += 2) { const b = Math.PI * (.75 + (v - 2) / 14 * 1.5); g.beginPath(); g.arc(kx + Math.cos(b) * 2.3, ky + Math.sin(b) * 2.3, .07, 0, TAU); g.fill(); txt(g, String(v), kx + Math.cos(b) * 2.95, ky + Math.sin(b) * 2.95, .42, '#b8bfc8'); } g.restore();
    knob(g, kx, ky, 1.6, a);
    txt(g, '电压 / V', kx, ky + 2.6, .42, '#b8bfc8');
    // 电源开关 + 指示灯
    solid(g, -1.8, -h + 2.0, 1.8, 1.0, .15, '#151619', { shadow: false }); solid(g, o.on ? -1.7 : -.95, -h + 2.1, .85, .8, .12, C.red, { shadow: false });
    g.save(); g.fillStyle = o.on ? '#ff5a4a' : '#5c231e'; if (o.on) { g.shadowColor = '#ff4030'; g.shadowBlur = 8; } g.beginPath(); g.arc(1.0, -h + 2.5, .28, 0, TAU); g.fill(); g.restore();
    txt(g, '电源', -.9, -h + 3.6, .38, '#b8bfc8');
    // 输出接线柱
    const P = {}, py = -3.2, hi = (k, x0, x1) => { if (o.mode === k) { g.save(); g.strokeStyle = 'rgba(255,200,80,.7)'; g.lineWidth = PX(1.6); rr(g, x0, py - 2.3, x1 - x0, 3.6, .4); g.stroke(); g.restore(); } };
    hi('ac', 1.6, 6.6); hi('dc', 7.0, 11.0);
    [['acA', 2.6, 'y'], ['acB', 5.6, 'y'], ['dcN', 7.9, 'k'], ['dcP', 10.1, 'r']].forEach(([k, xx, col]) => { P[k] = W(...post2(g, xx, py, col, 'top')); });
    txt(g, '交流 ~', 4.1, py - 1.6, .45, '#e9ecef'); txt(g, '直流', 9.0, py - 1.6, .45, '#e9ecef'); txt(g, '−', 7.9, py + 1.0, .6, '#e9ecef', { bold: true }); txt(g, '+', 10.1, py + 1.0, .6, '#ff8a80', { bold: true });
    obs(g, o, -w / 2, -h, w, h, 1);
    W.end(); return P;
  };

  /* =====================================================================
     干电池（1 号，横放）Q.cell：锚点为底面中心；o.dir 1 正极向右（默认）| −1。返回 {pos, neg} 两极端点
     电池盒 Q.battBox：锚点为底面中心；o.n 节数（默认 2，串联）；返回 {pos 红接线柱顶, neg 黑接线柱顶}
     ===================================================================== */
  function cellBody(g, cx, cy, L, D, dir) {
    const x0 = cx - L / 2;
    g.save(); const gr = g.createLinearGradient(0, cy - D / 2, 0, cy + D / 2); gr.addColorStop(0, '#0f4a2c'); gr.addColorStop(.25, '#3fae76'); gr.addColorStop(.45, C.green); gr.addColorStop(1, '#0b3a22'); g.fillStyle = gr; rr(g, x0, cy - D / 2, L, D, D * .12); g.fill(); g.restore();
    const bx = dir > 0 ? cx + L / 2 - L * .2 : x0; g.save(); const gb = g.createLinearGradient(0, cy - D / 2, 0, cy + D / 2); gb.addColorStop(0, '#8a6115'); gb.addColorStop(.3, '#f6d27a'); gb.addColorStop(1, '#7a5510'); g.fillStyle = gb; g.fillRect(bx, cy - D / 2, L * .2, D); g.restore();
    metal(g, dir > 0 ? cx + L / 2 : x0 - .25, cy - D * .16, .25, D * .32, .06, 'steel', { shadow: false });
    txt(g, '1号  1.5 V', cx - dir * L * .08, cy, D * .2, 'rgba(255,255,255,.85)', { bold: true });
    g.save(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = PX(.8); rr(g, x0, cy - D / 2, L, D, D * .12); g.stroke(); g.restore();
  }
  Q.cell = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), L = 6.1, D = 3.4, dir = o.dir || 1;
    g.save(); shadow(g, 1); g.fillStyle = 'rgba(0,0,0,.01)'; g.fillRect(-L / 2, -D, L, D); g.restore(); cellBody(g, 0, -D / 2, L, D, dir);
    obs(g, o, -L / 2, -D, L, D, 1);
    const R = { pos: W(dir * (L / 2 + .25), -D / 2), neg: W(-dir * L / 2, -D / 2) }; W.end(); return R;
  };
  Q.battBox = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), n = o.n || 2, L = 6.1, D = 3.4, w = n * (L + .3) + 2.6;
    solid(g, -w / 2, -2.4, w, 2.4, .3, C.black, { sk: 1.2 });
    for (let i = 0; i < n; i++) cellBody(g, -w / 2 + 1.3 + (L + .3) * i + L / 2, -2.4 - D / 2 + 1.2, L, D, 1);
    solid(g, -w / 2, -2.4, w, 1.1, .2, C.black, { shadow: false });
    metal(g, -w / 2 + .3, -3.6, .35, 2.2, .05, 'steel', { shadow: false }); metal(g, w / 2 - .65, -3.6, .35, 2.2, .05, 'steel', { shadow: false });
    const neg = post2(g, -w / 2 + .9, -2.4, 'k'), pos = post2(g, w / 2 - .9, -2.4, 'r');
    txt(g, '−', -w / 2 + 2.1, -1.0, .7, '#e9ecef', { bold: true }); txt(g, '+', w / 2 - 2.1, -1.0, .7, '#ff8a80', { bold: true });
    obs(g, o, -w / 2, -4.6, w, 4.6, 1);
    const R = { pos: W(...pos), neg: W(...neg), w: w * S2 }; W.end(); return R;
  };

  /* =====================================================================
     闸刀开关（搪瓷底座 + 紫铜刀片 + 胶木手柄），侧视。锚点：底面中心。
     o.kind 'spst' 单刀单掷（默认）| 'spdt' 单刀双掷；o.on 闭合（spst）或 o.pos 0 / 1 / 2（spdt：刀片在中间 / 左 / 右）；o.open 张开角（rad，默认 0.7）
     返回 {posts:[...]（spst：[刀座, 刀夹]；spdt：[左夹, 刀座, 右夹]）, handle 手柄位置（拖动命中）}
     ===================================================================== */
  Q.knife = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), dbl = o.kind === 'spdt', w = dbl ? 12 : 9;
    solid(g, -w / 2, -1.2, w, 1.2, .25, C.enamel, { sk: 1 });
    const jaw = xx => { metal(g, xx - .45, -2.9, .9, 1.7, .08, 'copper', { dir: 'v', sk: .4 }); g.save(); g.fillStyle = 'rgba(60,25,8,.45)'; g.fillRect(xx - .08, -2.9, .16, 1.2); g.restore(); };
    let posts, hx, hy, pv;
    const blade = (px, py, ang, L) => { const ex = px + Math.cos(ang) * L, ey = py + Math.sin(ang) * L; g.save(); g.lineCap = 'round'; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = .42; g.beginPath(); g.moveTo(px + .08, py + .15); g.lineTo(ex + .08, ey + .15); g.stroke(); g.strokeStyle = '#b8652f'; g.lineWidth = .36; g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey); g.stroke(); g.strokeStyle = '#f2b98a'; g.lineWidth = .1; g.beginPath(); g.moveTo(px, py - .1); g.lineTo(ex, ey - .1); g.stroke(); g.restore();
      const hx2 = ex + Math.cos(ang) * 1.0, hy2 = ey + Math.sin(ang) * 1.0; g.save(); g.lineCap = 'round'; g.strokeStyle = C.bake; g.lineWidth = .9; g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx2, hy2); g.stroke(); g.restore(); ball(g, hx2, hy2, .55, C.bake, { sk: .5 }); return [hx2, hy2]; };
    if (!dbl) {
      const px = -w / 2 + 1.6, jx = w / 2 - 1.6; metal(g, px - .5, -2.9, 1.0, 1.7, .1, 'brass', { dir: 'v', sk: .4 }); jaw(jx);
      const ang = o.on ? 0 : -(o.open ?? .7), L = jx - px + .2;
      [hx, hy] = blade(px, -2.5, ang, L); ball(g, px, -2.5, .25, C.brass, { shadow: false });
      posts = [post2(g, -w / 2 + .5, -1.2, 'b', 'side', .8), post2(g, w / 2 - .5, -1.2, 'b', 'side', .8)];
    } else {
      const px = 0, jl = -w / 2 + 1.6, jr = w / 2 - 1.6; metal(g, px - .5, -2.9, 1.0, 1.7, .1, 'brass', { dir: 'v', sk: .4 }); jaw(jl); jaw(jr);
      const p = o.pos || 0, L = jr - px + .2, ang = p === 1 ? Math.PI : p === 2 ? 0 : -Math.PI / 2;
      [hx, hy] = blade(px, -2.5, ang, L); ball(g, px, -2.5, .25, C.brass, { shadow: false });
      posts = [post2(g, -w / 2 + .5, -1.2, 'b', 'side', .8), post2(g, 1.25, -1.2, 'b', 'side', .7), post2(g, w / 2 - .5, -1.2, 'b', 'side', .8)];
    }
    obs(g, o, -w / 2, -3, w, 3, 1);
    const R = { posts: posts.map(p => W(p[0], p[1])), handle: W(hx, hy) }; W.end(); return R;
  };

  /* =====================================================================
     指针式电表（电流表 J0407 / 电压表 J0408 / 灵敏电流计 J0409），黑色电木外壳 + 奶白搪瓷表盘 + 玻璃表蒙。锚点：底面中心（正视）。
     o.kind 'A' | 'V' | 'G'；o.f 指针位置（A、V：0～1 满偏；G：−1～1，0 在中央）；o.hl 高亮量程（A：0.6 | 3；V：3 | 15）
     表盘印刷统一由 Q.dialFace(g, w, h, kind, o) 生成（2D 与 3D 贴图共用），Q.dialAngle(kind, f) 给出指针转角
     返回 {posts:[{p:[x,y], lab}], dial:{x,y,w,h}}；接线柱在下沿台阶上（侧视）
     放大表盘 Q.dialZoom(g, x, y, w, kind, f, o)：左上角 (x, y)、宽 w 的表盘特写（黑色表框 + 表蒙反光），用于“放大表盘”叠加层
     ===================================================================== */
  const DIALSPEC = {
    A: { a0: -.86, a1: .86, n: 30, big: ['0', '1', '2', '3'], sm: ['0', '0.2', '0.4', '0.6'], hb: 3, hs: .6, unit: 'A', posts: [['−', 'k'], ['0.6', 'r'], ['3', 'r']], name: 'J0407  电流表' },
    V: { a0: -.86, a1: .86, n: 30, big: ['0', '5', '10', '15'], sm: ['0', '1', '2', '3'], hb: 15, hs: 3, unit: 'V', posts: [['−', 'k'], ['3', 'r'], ['15', 'r']], name: 'J0408  电压表' },
    G: { a0: -.86, a1: .86, n: 30, big: ['3', '2', '1', '0', '1', '2', '3'], unit: 'G', zero: true, posts: [['−', 'k'], ['+', 'r']], name: 'J0409  灵敏电流计' }
  };
  Q.DIAL = DIALSPEC;
  Q.dialAngle = (kind, f) => { const S = DIALSPEC[kind] || DIALSPEC.A; const u = S.zero ? (K.clamp(f, -1.06, 1.06) + 1) / 2 : K.clamp(f, -.03, 1.04); return S.a0 + (S.a1 - S.a0) * u; };
  Q.dialFace = (g, w, h, kind, o = {}) => {
    const S = DIALSPEC[kind] || DIALSPEC.A, px = w / 2, py = h * .95, R = h * .7, u = h / 52, P = (a, r) => [px + r * Math.sin(a), py - r * Math.cos(a)], MFont = '"Times New Roman",Times,serif';
    g.save(); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fffdf6'); gr.addColorStop(1, '#ece6d7'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const dc = '#1e2328'; g.strokeStyle = dc; g.lineWidth = .7 * u; g.beginPath(); g.arc(px, py, R, -Math.PI / 2 + S.a0, -Math.PI / 2 + S.a1); g.stroke();
    // 镜面弧带（读数时消除视差）
    const mg = g.createLinearGradient(px - R, 0, px + R, 0); mg.addColorStop(0, '#9aa3ad'); mg.addColorStop(.35, '#eef2f6'); mg.addColorStop(.6, '#a9b2bc'); mg.addColorStop(1, '#8d96a1');
    g.strokeStyle = mg; g.lineWidth = 2.6 * u; g.beginPath(); g.arc(px, py, R - 3.2 * u, -Math.PI / 2 + S.a0 + .02, -Math.PI / 2 + S.a1 - .02); g.stroke();
    g.strokeStyle = dc; const N = S.zero ? 30 : S.n;
    for (let i = 0; i <= N; i++) { const a = S.a0 + (S.a1 - S.a0) * i / N, L = (i % (S.zero ? 5 : 10) === 0 ? 5 : i % 5 === 0 ? 3.6 : 2.2) * u, [x1, y1] = P(a, R), [x2, y2] = P(a, R + L); g.lineWidth = (i % 5 ? .45 : .8) * u; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (S.zero) { S.big.forEach((t, i) => { const a = S.a0 + (S.a1 - S.a0) * i / 6, [x, y] = P(a, R + 9.5 * u); g.font = `600 ${6 * u}px ${MFont}`; g.fillStyle = dc; g.fillText(t, x, y); }); g.font = `700 ${6.4 * u}px ${MFont}`; g.fillStyle = '#4a5058'; g.fillText('−', px - R * .62, py - R * .32); g.fillStyle = C.red; g.fillText('+', px + R * .62, py - R * .32); }
    else { const hb = o.hl === S.hb, hs = o.hl === S.hs; for (let i = 0; i <= 3; i++) { const a = S.a0 + (S.a1 - S.a0) * i / 3; let [x, y] = P(a, R + 9.5 * u); g.font = `${hb ? 700 : 500} ${6.4 * u}px ${MFont}`; g.fillStyle = hb ? C.red : dc; g.fillText(S.big[i], x, y); [x, y] = P(a, R - 7.5 * u); g.font = `${hs ? 700 : 500} ${5.2 * u}px ${MFont}`; g.fillStyle = hs ? C.red : '#4a5058'; g.fillText(S.sm[i], x, y); } }
    g.font = `italic 600 ${11 * u}px ${MFont}`; g.fillStyle = dc; g.fillText(S.unit, px, py - R * .48);
    g.strokeStyle = dc; g.lineWidth = .6 * u; const dx = w - 13 * u, dy = h - 6 * u; g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx + 8 * u, dy); g.stroke(); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(dx + i * 3 * u, dy + 2 * u); g.lineTo(dx + i * 3 * u + 2 * u, dy + 2 * u); g.stroke(); }
    g.font = `500 ${3.4 * u}px ${SF}`; g.fillStyle = '#6b6152'; g.textAlign = 'left'; g.fillText('2.5', 4 * u, h - 6 * u);
    g.restore(); return { px, py, R };
  };
  function needle(g, px, py, R, a, u) {
    const tx = px + R * Math.sin(a), ty = py - R * Math.cos(a);
    g.save(); g.lineCap = 'round'; g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.1 * u; g.beginPath(); g.moveTo(px + 1.2 * u, py + 1.5 * u); g.lineTo(tx + 1.2 * u, ty + 1.5 * u); g.stroke();
    g.strokeStyle = '#121417'; g.lineWidth = .9 * u; g.beginPath(); g.moveTo(px, py); g.lineTo(tx, ty); g.stroke(); g.fillStyle = '#121417'; g.beginPath(); g.arc(px, py, 2.4 * u, 0, TAU); g.fill(); g.restore();
  }
  Q.meter = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), kind = o.kind || 'A', S = DIALSPEC[kind] || DIALSPEC.A, w = 10, h = 8.6;
    solid(g, -w / 2 - .2, -1.5, w + .4, 1.5, .3, C.bake, { sk: 1.2 });                          // 下沿台阶（接线柱座）
    solid(g, -w / 2, -h, w, h - 1.4, .55, '#2a2c31', { sk: 1 });                                 // 电木外壳
    solid(g, -w / 2 + .4, -h + .4, w - .8, 5.6, .25, '#0b0c0e', { shadow: false, line: false });   // 表窗框
    const dx = -w / 2 + .55, dy = -h + .55, dw = w - 1.1, dh = 5.3;
    g.save(); g.translate(dx, dy); const sc = dh / 52; g.scale(sc, sc); const d = Q.dialFace(g, dw / sc, 52, kind, o); needle(g, d.px, d.py, d.R + 2, Q.dialAngle(kind, o.f || 0), 1); g.restore();
    g.save(); const gl = g.createLinearGradient(dx, dy, dx + dw * .6, dy + dh); gl.addColorStop(0, 'rgba(255,255,255,.32)'); gl.addColorStop(.45, 'rgba(255,255,255,.04)'); gl.addColorStop(.47, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(dx, dy, dw, dh); g.restore();
    screw(g, 0, -2.1, .32, 0);                                                                    // 机械调零螺丝
    txt(g, S.name, w / 2 - .5, -1.75, .3, 'rgba(220,222,226,.5)', { align: 'right' });
    const n = S.posts.length, xs = n === 2 ? [-2.6, 2.6] : [-3.3, 0, 3.3];
    const posts = S.posts.map(([lab, col], i) => { const p = post2(g, xs[i], -1.5, col, 'side', .85); txt(g, lab, xs[i] + .95, -.68, .55, lab === '−' ? '#d9dce1' : '#ff9a8f', { bold: true }); return { p: W(p[0], p[1]), lab }; });
    obs(g, o, -w / 2 - .2, -h, w + .4, h, 1.2);
    const R = { posts, dial: { p: W(dx, dy), w: dw * S2, h: dh * S2 } }; W.end(); return R;
  };
  Q.dialZoom = (g, x, y, w, kind, f, o = {}) => {
    const h = w * 52 / 86, b = w * .045;
    g.save(); g.shadowColor = PAL.dark ? 'rgba(0,0,0,.6)' : 'rgba(60,40,20,.3)'; g.shadowBlur = 14; g.shadowOffsetY = 5; const fg = g.createLinearGradient(0, y - b, 0, y + h + b * 5); fg.addColorStop(0, '#3a3d43'); fg.addColorStop(.5, '#202226'); fg.addColorStop(1, '#111215'); g.fillStyle = fg; rr(g, x - b, y - b, w + 2 * b, h + 2 * b, b * 1.6); g.fill(); g.restore();
    g.save(); g.translate(x, y); const sc = h / 52; g.scale(sc, sc); const d = Q.dialFace(g, w / sc, 52, kind, o); needle(g, d.px, d.py, d.R + 2, Q.dialAngle(kind, f || 0), 1); g.restore();
    g.save(); const gl = g.createLinearGradient(x, y, x + w * .55, y + h); gl.addColorStop(0, 'rgba(255,255,255,.26)'); gl.addColorStop(.38, 'rgba(255,255,255,.04)'); gl.addColorStop(.4, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(x, y, w, h); g.restore();
    if (!o.noObs) K.obsRect(g, x - b, y - b, w + 2 * b, h + 2 * b, 2);
    return { w, h };
  };

  /* =====================================================================
     滑动变阻器（瓷管 + 电阻丝 + 金属杆 + 滑片），侧视。锚点：底面中心。o.t 滑片位置 0～1（0 在 A 端左侧）；o.len 瓷管绕线长 cm（默认 17）
     返回 {A, B（下方两端接线柱）, C, D（金属杆两端接线柱）, slider 滑片手柄（拖动命中）, x0, x1 滑片可动范围（逻辑 x，0～1 对应）}
     ===================================================================== */
  Q.rheostat = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), L = o.len || 17, hw = L / 2 + .9, t = K.clamp(o.t ?? .5, 0, 1);
    [-1, 1].forEach(sg => { solid(g, sg * hw - .45, -6.6, .9, 6.6, .2, C.slate, { sk: .8 }); solid(g, sg * (hw + .45) - .9 + (sg < 0 ? 0 : .9) - (sg < 0 ? 0 : 0), -.5, 1.8 * 1, .5, .1, C.slate, { shadow: false }); });
    // 瓷管 + 绕线
    g.save(); const pg = g.createLinearGradient(0, -4.8, 0, -1.6); pg.addColorStop(0, '#7a5638'); pg.addColorStop(.3, '#d9b48a'); pg.addColorStop(.55, '#a77b52'); pg.addColorStop(1, '#5a3c22'); g.fillStyle = pg; rr(g, -L / 2, -4.8, L, 3.2, .3); g.fill();
    g.strokeStyle = 'rgba(255,230,190,.45)'; g.lineWidth = PX(.6); g.beginPath(); for (let xx = -L / 2 + .1; xx < L / 2; xx += .14) { g.moveTo(xx, -4.75); g.lineTo(xx + .05, -1.65); } g.stroke(); g.restore();
    [-1, 1].forEach(sg => solid(g, sg * (L / 2 + .1) - .25, -5.0, .5, 3.6, .2, C.enamel, { shadow: false }));
    // 金属杆 + 滑片
    metal(g, -hw - .3, -6.95, 2 * hw + .6, .45, .2, 'chrome');
    const sx = -L / 2 + .6 + (L - 1.2) * t;
    metal(g, sx - .2, -6.5, .4, 1.9, .05, 'copper', { dir: 'v', shadow: false });
    metal(g, sx - 1.1, -7.6, 2.2, 1.6, .3, 'steel', { sk: .7 });
    solid(g, sx - .5, -8.6, 1.0, 1.1, .3, C.bake, { sk: .5 });
    const A = post2(g, -hw - 1.2, -.5, 'b', 'side', .8), B = post2(g, hw + 1.2, -.5, 'b', 'side', .8);
    const Cc = post2(g, -hw + 0, -6.95 - .15, 'b', 'side', .6), D = post2(g, hw, -6.95 - .15, 'b', 'side', .6);
    txt(g, 'A', -hw - 1.2, .55, .6, PAL.dark ? '#d9dce1' : '#3b2306', { font: '"Times New Roman",serif', w: 'italic 600' }); txt(g, 'B', hw + 1.2, .55, .6, PAL.dark ? '#d9dce1' : '#3b2306', { font: '"Times New Roman",serif', w: 'italic 600' });
    txt(g, '20 Ω  2 A', 0, -.8, .42, 'rgba(240,236,226,.7)');
    solid(g, -hw - 1.9, -.5, 2 * hw + 3.8, .5, .1, C.slate, { shadow: false });
    obs(g, o, -hw - 1.9, -8.7, 2 * hw + 3.8, 8.7, .8);
    const R = { A: W(...A), B: W(...B), C: W(...Cc), D: W(...D), slider: W(sx, -8.0), x0: W(-L / 2 + .6, 0)[0], x1: W(L / 2 - .6, 0)[0] }; W.end(); return R;
  };

  /* =====================================================================
     电阻箱（木箱 + 黑色电木面板 + 十进制旋钮），正视面板。锚点：底面中心。o.R 阻值（Ω）；o.n 旋钮个数（默认 4：×1000 ×100 ×10 ×1；6：×10000 … ×0.1）
     返回 {posts:[左, 右], knobs:[[x, y]...]（从高位到低位）}
     定值电阻 Q.resistor：锚点为底面中心；o.R 阻值（Ω，色环自动生成）。返回 {posts:[左, 右]}
     Q.bands(R)：四色环颜色
     ===================================================================== */
  const BANDC = ['#141414', '#7b3f00', '#d32f2f', '#f57c00', '#fbc02d', '#2e7d32', '#1565c0', '#6a1b9a', '#808080', '#f5f5f5'];
  Q.bands = R => { const GOLD = '#c9a227'; if (R < 10) { const d1 = Math.floor(R), d2 = Math.round((R - d1) * 10) % 10; return [BANDC[d1], BANDC[d2], GOLD, GOLD]; } const e = Math.floor(Math.log10(R) + 1e-9) - 1, d1 = Math.floor(R / 10 ** (e + 1) + 1e-9), d2 = Math.round(R / 10 ** e) % 10; return [BANDC[d1], BANDC[d2], BANDC[Math.max(0, e)], GOLD]; };
  Q.resBox = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), n = o.n || 4, w = n * 4.2 + 5, h = 9.5, R = Math.round((o.R || 0) * 10) / 10;
    woodBlock(g, -w / 2, -h, w, h, .5, C.wood, { sk: 1.3 });
    solid(g, -w / 2 + .6, -h + .6, w - 1.2, h - 2.0, .3, C.bake, { shadow: false, hi: .08 });
    const muls = n === 6 ? [10000, 1000, 100, 10, 1, .1] : n === 5 ? [10000, 1000, 100, 10, 1] : [1000, 100, 10, 1], knobs = [];
    muls.forEach((m, i) => { const kx = -w / 2 + 2.5 + 4.2 * i + .1, ky = -h + 4.2, d = Math.floor(R / m + 1e-6) % 10;
      g.save(); g.fillStyle = 'rgba(235,235,230,.75)'; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k / 10 * TAU; txt(g, String(k), kx + Math.cos(a) * 1.95, ky + Math.sin(a) * 1.95, .42, k === d ? '#ffd76a' : 'rgba(235,235,230,.7)', { bold: k === d }); } g.restore();
      knob(g, kx, ky, 1.3, -Math.PI / 2 + d / 10 * TAU); txt(g, '×' + (m < 1 ? '0.1' : m), kx, ky + 2.75, .48, '#e9ecef'); knobs.push(W(kx, ky)); });
    txt(g, 'ZX21  电阻箱', w / 2 - 1, -h + 1.05, .42, 'rgba(235,235,230,.6)', { align: 'right' });
    const P = [post2(g, -w / 2 + 2, -.75, 'b', 'top'), post2(g, w / 2 - 2, -.75, 'b', 'top')];
    txt(g, '0', -w / 2 + 3.3, -.75, .5, '#3b2306', { bold: true }); txt(g, '99999.9 Ω', w / 2 - 4.6, -.75, .45, '#3b2306');
    obs(g, o, -w / 2, -h, w, h, 1);
    const Rr = { posts: P.map(p => W(...p)), knobs }; W.end(); return Rr;
  };
  Q.resistor = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), w = 8;
    solid(g, -w / 2, -1.0, w, 1.0, .25, C.enamel, { sk: 1 });
    stroke(g, [[-w / 2 + .9, -1.6], [-w / 2 + .9, -2.6], [-1.9, -2.6]], '#9aa3ae', 1.4); stroke(g, [[w / 2 - .9, -1.6], [w / 2 - .9, -2.6], [1.9, -2.6]], '#9aa3ae', 1.4);
    g.save(); shadow(g, .5); const gr = g.createLinearGradient(0, -3.3, 0, -1.9); gr.addColorStop(0, '#b89a62'); gr.addColorStop(.35, '#ecd8a8'); gr.addColorStop(1, '#a58650'); g.fillStyle = gr; rr(g, -2.1, -3.3, 4.2, 1.4, .6); g.fill(); g.restore();
    Q.bands(o.R || 10).forEach((col, i) => { g.save(); g.fillStyle = col; g.globalAlpha *= .92; g.fillRect(i < 3 ? -1.35 + i * .65 : 1.05, -3.3, .32, 1.4); g.restore(); });
    const P = [post2(g, -w / 2 + .9, -1, 'b', 'side', .7), post2(g, w / 2 - .9, -1, 'b', 'side', .7)];
    if (o.label !== false) txt(g, o.label || (o.R >= 1000 ? K.fmt(o.R / 1000, 1).replace(/\.0$/, '') + ' kΩ' : (o.R || 10) + ' Ω'), 0, -.5, .5, '#5b4a33');
    obs(g, o, -w / 2, -3.4, w, 3.4, 1);
    const R = { posts: P.map(p => W(...p)) }; W.end(); return R;
  };

  /* =====================================================================
     小灯泡与灯座（螺口灯座 + 木底座 + 两接线柱），侧视。锚点：底面中心。o.glow 亮度 0～1.5；o.burnt 灯丝烧断；o.label 额定值（默认 '2.5 V 0.3 A'）
     返回 {posts:[左, 右], center 灯泡中心（发光中心）}
     ===================================================================== */
  Q.bulb = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), w = 7.5, k = o.burnt ? 0 : K.clamp(o.glow || 0, 0, 1.6), cy = -6.1, R0 = 1.55;
    woodBlock(g, -w / 2, -1.0, w, 1.0, .25, C.wood, { sk: 1 });
    solid(g, -1.6, -2.6, 3.2, 1.6, .3, C.bake, { sk: .6 });
    metal(g, -.85, -4.1, 1.7, 1.55, .15, 'brass', { dir: 'v', shadow: false }); g.save(); g.strokeStyle = 'rgba(90,60,10,.45)'; g.lineWidth = PX(.8); for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-.85, -3.9 + i * .36); g.lineTo(.85, -3.75 + i * .36); g.stroke(); } g.restore();
    if (k > .04) { g.save(); const hg = g.createRadialGradient(0, cy, 0, 0, cy, R0 * (2.4 + k * 1.6)); hg.addColorStop(0, `rgba(255,236,170,${.5 * Math.min(1, k)})`); hg.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = hg; g.beginPath(); g.arc(0, cy, R0 * (2.4 + k * 1.6), 0, TAU); g.fill(); g.restore(); }
    g.save(); const gl = g.createRadialGradient(-.5, cy - .6, .1, 0, cy, R0 * 1.05); gl.addColorStop(0, k > .04 ? `rgba(255,252,232,${.55 + .4 * Math.min(k, 1)})` : 'rgba(255,255,255,.6)'); gl.addColorStop(.6, k > .04 ? `rgba(255,214,120,${.3 + .45 * Math.min(k, 1)})` : (o.burnt ? 'rgba(150,150,140,.3)' : 'rgba(205,222,235,.28)')); gl.addColorStop(1, o.burnt ? 'rgba(90,90,85,.45)' : 'rgba(165,188,205,.5)');
    g.fillStyle = gl; g.beginPath(); g.arc(0, cy, R0, Math.PI * .7, Math.PI * 2.3); g.lineTo(.62, -4.1); g.lineTo(-.62, -4.1); g.closePath(); g.fill(); g.strokeStyle = 'rgba(120,140,155,.75)'; g.lineWidth = PX(1); g.stroke(); g.restore();
    stroke(g, [[-.3, -4.1], [-.45, cy + .15]], '#7a7f86', .9); stroke(g, [[.3, -4.1], [.45, cy + .15]], '#7a7f86', .9);
    g.save(); g.strokeStyle = k > .04 ? '#fff4c4' : '#4b4f55'; g.lineWidth = PX(k > .04 ? 1.8 : 1.1); g.beginPath();
    if (o.burnt) { g.moveTo(-.45, cy + .15); g.lineTo(-.2, cy - .2); g.moveTo(.45, cy + .15); g.lineTo(.15, cy - .25); } else { g.moveTo(-.45, cy + .15); for (let i = 0; i <= 6; i++) g.lineTo(-.45 + i * .15, cy + .15 + (i % 2 ? -.3 : 0)); }
    g.stroke(); g.restore();
    g.save(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-.65, cy - .7, .3, .17, -.7, 0, TAU); g.fill(); g.restore();
    stroke(g, [[-w / 2 + .9, -1.4], [-w / 2 + .9, -1.9], [-1.6, -1.9]], '#9aa3ae', 1.2); stroke(g, [[w / 2 - .9, -1.4], [w / 2 - .9, -1.9], [1.6, -1.9]], '#9aa3ae', 1.2);
    const P = [post2(g, -w / 2 + .9, -1, 'b', 'side', .7), post2(g, w / 2 - .9, -1, 'b', 'side', .7)];
    if (o.label !== false) txt(g, o.label || '2.5 V  0.3 A', 0, -.5, .42, '#4a2f12');
    obs(g, o, -w / 2, cy - R0, w, -cy + R0, 1);
    const R = { posts: P.map(p => W(...p)), center: W(0, cy) }; W.end(); return R;
  };

  /* =====================================================================
     验电器（金属外壳 + 玻璃窗 + 金属杆 + 金属球 + 两片金箔），侧视。锚点：底面中心。o.spread 两金箔张角（rad）；o.charge '+' | '−' | 0 在箔片上画少量电荷符号
     返回 {ball 金属球心, pivot 金箔悬点}
     ===================================================================== */
  Q.electroscope = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), R = 5.6, cy = -7.4, a = K.clamp(o.spread || 0, 0, 1.4);
    polyFill(g, [[-4.2, 0], [-3.4, -1.3], [3.4, -1.3], [4.2, 0]], C.iron, { sk: 1 });
    metal(g, -.5, -2.0, 1.0, .8, .1, 'brass', { dir: 'v', shadow: false });
    g.save(); shadow(g, 1); const cg = g.createRadialGradient(-R * .3, cy - R * .3, R * .2, 0, cy, R); cg.addColorStop(0, '#8a929d'); cg.addColorStop(.7, '#4d545e'); cg.addColorStop(1, '#2a2e34'); g.fillStyle = cg; g.beginPath(); g.arc(0, cy, R, 0, TAU); g.fill(); g.restore();
    g.save(); g.fillStyle = PAL.dark ? '#1c2026' : '#f3f1ea'; g.beginPath(); g.arc(0, cy, R * .82, 0, TAU); g.fill(); g.restore();
    // 金属杆、金箔
    metal(g, -.17, -15.2, .34, 15.2 + cy + .1, .05, 'brass', { dir: 'v', shadow: false });
    const fl = 3.6, leaf = sg => { const ang = sg * a / 2; g.save(); g.translate(0, cy + .2); g.rotate(-ang); const gr = g.createLinearGradient(-.3, 0, .3, 0); gr.addColorStop(0, '#b8862a'); gr.addColorStop(.5, '#ffe7a0'); gr.addColorStop(1, '#c79a3a'); g.fillStyle = gr; g.beginPath(); g.moveTo(-.28, 0); g.lineTo(.28, 0); g.lineTo(.22, fl); g.lineTo(-.22, fl); g.closePath(); g.fill();
      if (o.charge) { txt(g, o.charge === '−' ? '−' : '+', 0, fl * .6, .55, o.charge === '−' ? C.sPole : C.nPole, { bold: true }); } g.restore(); };
    leaf(-1); leaf(1);
    // 玻璃反光、外壳圈、绝缘塞
    g.save(); const gl = g.createLinearGradient(-R, cy - R, R * .3, cy + R * .3); gl.addColorStop(0, 'rgba(255,255,255,.4)'); gl.addColorStop(.45, 'rgba(255,255,255,.04)'); gl.addColorStop(.5, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, cy, R * .82, 0, TAU); g.fill(); g.restore();
    g.save(); g.strokeStyle = '#3a4048'; g.lineWidth = .35; g.beginPath(); g.arc(0, cy, R * .86, 0, TAU); g.stroke(); g.restore();
    solid(g, -.75, cy - R - .9, 1.5, 1.3, .3, '#e8e2d2', { sk: .4 });
    ball(g, 0, -15.6, 1.1, C.brass, { sk: .8 });
    obs(g, o, -R, -16.8, 2 * R, 16.8, 1);
    const Rr = { ball: W(0, -15.6), pivot: W(0, cy + .2) }; W.end(); return Rr;
  };

  /* =====================================================================
     条形磁铁 Q.barMagnet(g, cx, cy, o)：锚点为中心；o.len（默认 10 cm）、o.w（默认 2）；o.ang 为 N 极所指方向（默认 0：N 在右）。返回 {N, S} 两极端面中点
     蹄形磁铁 Q.uMagnet(g, cx, cy, o)：锚点为两极端面连线中点；o.ang 开口方向（默认 −π/2：开口向上）；o.gap 两极间距（默认 3）；o.nFirst N 极在开口方向的左侧。返回 {N, S}
     ===================================================================== */
  Q.barMagnet = (g, cx, cy, o = {}) => {
    const W = begin(g, cx, cy, o), L = o.len || 10, w = o.w || 2;
    solid(g, 0, -w / 2, L / 2, w, .15, C.nPole, { sk: 1 }); solid(g, -L / 2, -w / 2, L / 2, w, .15, C.sPole, { sk: 1 });
    txt(g, 'N', L / 2 - w * .45, 0, w * .55, '#fff', { bold: true, rot: -(o.ang || 0) }); txt(g, 'S', -L / 2 + w * .45, 0, w * .55, '#fff', { bold: true, rot: -(o.ang || 0) });
    obs(g, o, -L / 2, -w / 2, L, w, 1);
    const R = { N: W(L / 2, 0), S: W(-L / 2, 0) }; W.end(); return R;
  };
  Q.uMagnet = (g, cx, cy, o = {}) => {
    const W = begin(g, cx, cy, Object.assign({}, o, { ang: (o.ang ?? -Math.PI / 2) + Math.PI / 2 })), gap = o.gap || 3, t = o.w || 1.6, L = o.len || 7, ro = gap / 2 + t, ri = gap / 2;
    // 局部：开口朝 −y（上），两极在 y = 0
    const path = () => { g.beginPath(); g.moveTo(-ro, 0); g.lineTo(-ro, L - ro); g.arc(0, L - ro, ro, Math.PI, 0, true); g.lineTo(ro, 0); g.lineTo(ri, 0); g.lineTo(ri, L - ro); g.arc(0, L - ro, ri, 0, Math.PI, false); g.lineTo(-ri, 0); g.closePath(); };
    g.save(); shadow(g, 1); g.fillStyle = '#9aa1aa'; path(); g.fill(); g.restore();
    g.save(); path(); g.clip(); const gr = g.createLinearGradient(-ro, 0, ro, 0); gr.addColorStop(0, '#6f7782'); gr.addColorStop(.3, '#d9dee4'); gr.addColorStop(.7, '#a7afb9'); gr.addColorStop(1, '#5d6570'); g.fillStyle = gr; g.fillRect(-ro, 0, 2 * ro, L + 1);
    const nL = o.nFirst === false ? 1 : -1;
    g.fillStyle = C.nPole; g.fillRect(nL < 0 ? -ro : ri, 0, t, L * .4); g.fillStyle = C.sPole; g.fillRect(nL < 0 ? ri : -ro, 0, t, L * .4); g.restore();
    txt(g, 'N', nL * (ri + t / 2), L * .2, t * .62, '#fff', { bold: true, rot: -((o.ang ?? -Math.PI / 2) + Math.PI / 2) }); txt(g, 'S', -nL * (ri + t / 2), L * .2, t * .62, '#fff', { bold: true, rot: -((o.ang ?? -Math.PI / 2) + Math.PI / 2) });
    obs(g, o, -ro, 0, 2 * ro, L, 1);
    const R = { N: W(nL * (ri + t / 2), 0), S: W(-nL * (ri + t / 2), 0) }; W.end(); return R;
  };

  /* =====================================================================
     小磁针（俯视）。锚点：转轴。o.ang N 极所指方向（rad，画布方向；默认 −π/2 指向画面上方即“北”）；o.r 半长 cm（默认 1.6）；o.case 画透明圆壳
     返回 {N 磁针 N 端}
     ===================================================================== */
  Q.compass = (g, x, y, o = {}) => {
    const W = begin(g, x, y, Object.assign({}, o, { ang: 0 })), r = o.r || 1.6, a = o.ang ?? -Math.PI / 2;
    if (o.case) { g.save(); shadow(g, .8); g.fillStyle = PAL.dark ? 'rgba(60,66,76,.55)' : 'rgba(250,248,242,.9)'; g.beginPath(); g.arc(0, 0, r * 1.25, 0, TAU); g.fill(); g.restore(); g.save(); g.strokeStyle = '#a9b1bb'; g.lineWidth = r * .08; g.beginPath(); g.arc(0, 0, r * 1.25, 0, TAU); g.stroke(); g.restore(); }
    g.save(); g.rotate(a); if (!o.case) shadow(g, .6);
    const hw = r * .2; g.fillStyle = C.nPole; g.beginPath(); g.moveTo(r, 0); g.lineTo(0, -hw); g.lineTo(0, hw); g.closePath(); g.fill();
    g.fillStyle = '#2f63b0'; g.beginPath(); g.moveTo(-r, 0); g.lineTo(0, -hw); g.lineTo(0, hw); g.closePath(); g.fill(); unshadow(g);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(r, 0); g.lineTo(0, -hw); g.lineTo(-r, 0); g.closePath(); g.fill(); g.restore();
    ball(g, 0, 0, r * .12, C.brass, { shadow: false, line: false });
    if (!o.noObs) K.obsRect(g, -r, -r, 2 * r, 2 * r, .8);
    const R = { N: W(Math.cos(a) * r, Math.sin(a) * r) }; W.end(); return R;
  };

  /* =====================================================================
     线圈 / 螺线管（漆包线绕在胶木骨架上），侧视。锚点：线圈中心；o.len 绕线长 cm（默认 8）、o.r 半径（默认 2.2）、o.n 匝数（默认 14）；o.ang 轴线方向（默认 0：水平）
     o.base 画木底座与两接线柱（只在水平放置时）；o.core 'iron' 画铁芯
     返回 {ends:[左引线端, 右引线端], posts（有底座时）}
     ===================================================================== */
  Q.coil = (g, x, y, o = {}) => {
    const W = begin(g, x, y, o), L = o.len || 8, r = o.r || 2.2, n = o.n || 14, ry = r * .32;
    if (o.base) { woodBlock(g, -L / 2 - 3, r + .6, L + 6, 1.2, .25, C.wood, { sk: 1 }); solid(g, -L / 2 - .6, r + .1, L + 1.2, .6, .1, C.bake, { shadow: false }); }
    if (o.core) metal(g, -L / 2 - 1.4, -r * .45, L + 2.8, r * .9, .2, 'iron', { shadow: false });
    // 骨架（两端法兰）
    [-1, 1].forEach(sg => solid(g, sg * (L / 2 + .15) - .2, -r - .4, .4, 2 * r + .8, .15, C.bake, { sk: .6 }));
    const turn = (u, front) => { const xx = -L / 2 + (u + .5) / n * L; g.beginPath(); if (front) g.ellipse(xx, 0, ry, r, 0, -Math.PI / 2, Math.PI / 2); else g.ellipse(xx, 0, ry, r, 0, Math.PI / 2, Math.PI * 1.5); g.stroke(); };
    g.save(); g.lineCap = 'round'; g.strokeStyle = '#7a3c16'; g.lineWidth = Math.min(.26, L / n * .7); for (let i = 0; i < n; i++) turn(i, false); g.restore();
    g.save(); g.lineCap = 'round'; for (let i = 0; i < n; i++) { g.strokeStyle = '#6e320f'; g.lineWidth = Math.min(.3, L / n * .8); turn(i, true); g.strokeStyle = '#e39a5d'; g.lineWidth = Math.min(.16, L / n * .42); turn(i, true); } g.restore();
    const e0 = [-L / 2 - .2, r * .9], e1 = [L / 2 + .2, r * .9]; let posts = null;
    if (o.base) { const p0 = post2(g, -L / 2 - 2, r + .6, 'b', 'side', .7), p1 = post2(g, L / 2 + 2, r + .6, 'b', 'side', .7); stroke(g, [[-L / 2 + .1, r * .6], [-L / 2 - 1.2, r * .4], p0], '#b8652f', 1.4); stroke(g, [[L / 2 - .1, r * .6], [L / 2 + 1.2, r * .4], p1], '#b8652f', 1.4); posts = [W(...p0), W(...p1)]; }
    obs(g, o, -L / 2 - .4, -r - .4, L + .8, 2 * r + .8, 1);
    const R = { ends: [W(...e0), W(...e1)], posts }; W.end(); return R;
  };

  /* =====================================================================
     多用电表（MF47 指针式）。整机几何 Q.MF47.geom(x, y, Hb)（左上角 (x, y)、机身高 Hb 逻辑像素）；挡位表 Q.MF47.POS；
     Q.multimeter(g, G, {f, pos, zk, mz}) 画整机（2D）；Q.MF47.face(g, x, y, u, o) 表盘印刷（2D/3D 共用）；Q.MF47.zoom(g, x, y, u, f, o) 放大表盘
     ===================================================================== */
  {
    const INK = '#1b2026', RM = 15;
    const OHM_T = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 150, 200, 300, 500, 1000];
    const OHM_L = [0, 5, 10, 15, 20, 30, 50, 100];
    const fOhm = Rv => RM / (RM + Rv);
    const POS = [
      { id: 'off', k: 'off', t: 'OFF', a: 0 },
      { id: 'v2.5', k: 'dcv', full: 2.5, t: '2.5', a: -22 }, { id: 'v10', k: 'dcv', full: 10, t: '10', a: -36 }, { id: 'v50', k: 'dcv', full: 50, t: '50', a: -50 }, { id: 'v250', k: 'dcv', full: 250, t: '250', a: -64 }, { id: 'v500', k: 'dcv', full: 500, t: '500', a: -78 },
      { id: 'ma1', k: 'ma', full: 1, t: '1', a: -106 }, { id: 'ma10', k: 'ma', full: 10, t: '10', a: -120 }, { id: 'ma100', k: 'ma', full: 100, t: '100', a: -134 },
      { id: 'ac500', k: 'acv', full: 500, t: '500', a: 22 }, { id: 'ac250', k: 'acv', full: 250, t: '250', a: 36 }, { id: 'ac50', k: 'acv', full: 50, t: '50', a: 50 }, { id: 'ac10', k: 'acv', full: 10, t: '10', a: 64 },
      { id: 'x1k', k: 'ohm', mul: 1000, t: '×1k', a: 106 }, { id: 'x100', k: 'ohm', mul: 100, t: '×100', a: 120 }, { id: 'x10', k: 'ohm', mul: 10, t: '×10', a: 134 }, { id: 'x1', k: 'ohm', mul: 1, t: '×1', a: 148 }
    ];
    const seg = (g, x1, y1, x2, y2, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    const dcSym = (g, x, y, w, col) => { seg(g, x, y, x + w, y, col, 1.4); for (let i = 0; i < 3; i++) seg(g, x + i * w / 3 + 1, y + 4, x + i * w / 3 + w / 3 - 2, y + 4, col, 1.4); };
    function geom(x, y, Hb) {
      const u = Hb / 600, Wd = 372 * u, dx = x + 22 * u, dy = y + 22 * u;
      const G = { x, y, Hb, u, W: Wd, D: 150 * u, dial: { x: dx, y: dy, w: 328 * u, h: 232 * u, px: dx + 164 * u, py: dy + 218 * u },
        sx: x + 186 * u, sy: y + 280 * u, zx: x + 318 * u, zy: y + 300 * u, cx: x + 186 * u, cy: y + 430 * u,
        jacks: [{ x: x + 46 * u, y: y + 566 * u, col: '#c0392b', lab: '2500 V' }, { x: x + 130 * u, y: y + 566 * u, col: '#1c1d20', sign: '−', lab: 'COM' }, { x: x + 242 * u, y: y + 566 * u, col: '#c0392b', sign: '+' }, { x: x + 326 * u, y: y + 566 * u, col: '#c0392b', lab: '5 A' }] };
      G.posXY = i => { const a = POS[i].a * Math.PI / 180; return [G.cx + 92 * u * Math.sin(a), G.cy - 92 * u * Math.cos(a)]; };
      G.jB = G.jacks[1]; G.jR = G.jacks[2];
      return G;
    }
    function face(g, x, y, u, o = {}) {
      const w = 328 * u, h = 232 * u, px = x + 164 * u, py = y + 218 * u, A = fr => (-46 + 92 * fr) * Math.PI / 180;
      const P = (fr, r) => [px + r * u * Math.sin(A(fr)), py - r * u * Math.cos(A(fr))], T = (s, X, Y, oo) => K.text(g, s, X, Y, Object.assign({ noObs: true, align: 'center' }, oo));
      g.save(); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#fffdf6'); gr.addColorStop(1, o.real ? '#e9e4d6' : '#efede6'); g.fillStyle = gr; K.rr(g, x, y, w, h, 12 * u); g.fill(); g.restore();
      const fs = Math.max(10.5, Math.min(12.5 * u, 24)), lw = Math.max(.6, .9 * u), RED = '#c62828', GRN = '#2e7d32', HL = '#d0021b';
      const arc = (r, col, wd) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.arc(px, py, r * u, -Math.PI / 2 + A(0), -Math.PI / 2 + A(1)); g.stroke(); };
      const hlO = o.hl === 'ohm';
      g.save();
      if (o.hl && o.hl !== 'none') { const rr2 = hlO ? 188 : o.hl === 'r250' ? 132 : o.hl === 'r50' ? 116 : 100; g.strokeStyle = 'rgba(255,196,0,.35)'; g.lineWidth = (hlO ? 24 : 15) * u; g.beginPath(); g.arc(px, py, rr2 * u, -Math.PI / 2 + A(-.02), -Math.PI / 2 + A(1.02)); g.stroke(); }
      arc(176, INK, lw * 1.2);
      OHM_T.forEach(Rv => { const fr = fOhm(Rv), lab = OHM_L.includes(Rv), L = lab ? 9 : Rv % 5 === 0 || Rv > 50 ? 6.5 : 4.5; const [a1, b1] = P(fr, 176), [a2, b2] = P(fr, 176 + L); seg(g, a1, b1, a2, b2, INK, lab ? lw * 1.5 : lw); if (lab) { const [lx, ly] = P(fr, 176 + L + 8); T(`$${Rv}$`, lx, ly, { size: fs, color: hlO ? HL : INK, bold: hlO }); } });
      { const [a1, b1] = P(0, 176), [a2, b2] = P(0, 185); seg(g, a1, b1, a2, b2, INK, lw * 1.5); const [lx, ly] = P(0, 193); T('$∞$', lx, ly, { size: fs * 1.1, color: hlO ? HL : INK }); }
      { const [lx, ly] = P(-.075, 176); T('$Ω$', lx, ly, { size: fs * 1.2, color: hlO ? HL : INK }); }
      const mg = g.createLinearGradient(px - 162 * u, 0, px + 162 * u, 0); mg.addColorStop(0, '#8d97a3'); mg.addColorStop(.3, '#eef2f6'); mg.addColorStop(.45, '#9ea8b4'); mg.addColorStop(.7, '#e6ebf0'); mg.addColorStop(1, '#848e9a');
      g.strokeStyle = mg; g.lineWidth = 6 * u; g.beginPath(); g.arc(px, py, 162 * u, -Math.PI / 2 + A(0), -Math.PI / 2 + A(1)); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = .7; [159, 165].forEach(r => { g.beginPath(); g.arc(px, py, r * u, -Math.PI / 2 + A(0), -Math.PI / 2 + A(1)); g.stroke(); });
      arc(146, INK, lw * 1.2);
      for (let i = 0; i <= 50; i++) { const fr = i / 50, L = i % 10 === 0 ? 9 : i % 5 === 0 ? 7 : 4.5; const [a1, b1] = P(fr, 146), [a2, b2] = P(fr, 146 + L); seg(g, a1, b1, a2, b2, INK, i % 5 ? lw : lw * 1.4); }
      [[250, 132], [50, 116], [10, 100]].forEach(([top, r]) => { const on = o.hl === 'r' + top; for (let i = 0; i <= 5; i++) { const [lx, ly] = P(i / 5, r); T(`$${top / 5 * i}$`, lx, ly, { size: fs * .88, color: on ? HL : INK, bold: on }); } });
      const acf = v => Math.pow(v / 10, 1.08);
      if (u > .5) {
        arc(86, RED, lw);
        for (let i = 0; i <= 50; i++) { const fr = acf(i / 5), L = i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : 3; const [a1, b1] = P(fr, 86), [a2, b2] = P(fr, 86 + L); seg(g, a1, b1, a2, b2, RED, lw * (i % 5 ? .8 : 1.2)); }
        for (let v = 0; v <= 10; v += 2) { const [lx, ly] = P(acf(v), 76); T(`$${v}$`, lx, ly, { size: fs * .72, color: RED }); }
        { const [lx, ly] = P(-.1, 84); T('$@r{AC} 10 @r{V}$', lx - 8 * u, ly, { size: fs * .62, color: RED }); }
        arc(60, GRN, lw);
        for (let i = 0; i <= 10; i++) { const [a1, b1] = P(i / 10, 60), [a2, b2] = P(i / 10, 60 + (i % 5 ? 3.5 : 6)); seg(g, a1, b1, a2, b2, GRN, lw); }
        [0, 500, 1000].forEach((v, i) => { const [lx, ly] = P(i / 2, 51); T(`$${v}$`, lx, ly, { size: fs * .62, color: GRN }); });
        { const [lx, ly] = P(-.13, 58); T('$h_{@r{FE}}$', lx - 4 * u, ly, { size: fs * .66, color: GRN }); }
        g.save(); g.font = `italic 800 ${Math.max(10, 13 * u)}px ${SF}`; g.fillStyle = '#b71c1c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('MF47', x + 16 * u, y + h - 22 * u); g.restore();
        T('直流 $20000 @r{Ω/V}$　交流 $4000 @r{Ω/V}$', x + 16 * u, y + h - 9 * u, { size: Math.max(7, 7.5 * u), color: '#555b63', align: 'left' });
      }
      T('$@r{V}$', x + w - 46 * u, y + h - 40 * u, { size: fs, color: INK }); T('$@r{mA}$', x + w - 22 * u, y + h - 40 * u, { size: fs, color: INK });
      dcSym(g, x + w - 44 * u, y + h - 26 * u, 24 * u, INK);
      g.restore();
      g.save(); K.rr(g, x, y, w, h, 12 * u); g.clip(); const ish = g.createLinearGradient(0, y, 0, y + 16 * u); ish.addColorStop(0, 'rgba(0,0,0,.22)'); ish.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ish; g.fillRect(x, y, w, 16 * u); g.restore();
    }
    const dialA = fr => (-46 + 92 * K.clamp(fr, -.035, 1.045)) * Math.PI / 180;
    const RC = new Map();
    function cached(g, key, x, y, w, h, fn, pad = 4) {
      const m = g.getTransform(), d = Math.hypot(m.a, m.b) || 1, X0 = Math.floor(x - pad), Y0 = Math.floor(y - pad), cw = Math.ceil(w + 2 * pad + 2), ch = Math.ceil(h + 2 * pad + 2);
      const k = `${key}|${d.toFixed(2)}|${X0},${Y0},${cw},${ch}`;
      let c = RC.get(k);
      if (!c) { c = document.createElement('canvas'); c.width = Math.ceil(cw * d); c.height = Math.ceil(ch * d); const cg = c.getContext('2d'); cg.setTransform(d, 0, 0, d, -X0 * d, -Y0 * d); fn(cg); if (RC.size > 30) RC.delete(RC.keys().next().value); RC.set(k, c); }
      g.drawImage(c, X0, Y0, cw, ch);
    }
    function needle2(g, px, py, u, f) {
      const a = dialA(f), ux = Math.sin(a), uy = -Math.cos(a), nx = -uy, ny = ux, tx = px + 196 * u * ux, ty = py + 196 * u * uy, bx = px - 9 * u * ux, by = py - 9 * u * uy, hw = Math.max(1.3, 1.9 * u);
      const nd = (ox, oy) => { g.beginPath(); g.moveTo(bx + nx * hw + ox, by + ny * hw + oy); g.lineTo(tx + ox, ty + oy); g.lineTo(bx - nx * hw + ox, by - ny * hw + oy); g.closePath(); };
      g.save(); g.fillStyle = 'rgba(0,0,0,.2)'; nd(3 * u, 4 * u); g.fill(); g.fillStyle = '#121417'; nd(0, 0); g.fill();
      const cg = g.createRadialGradient(px - 2 * u, py - 2 * u, 0, px, py, 8 * u); cg.addColorStop(0, '#6b717a'); cg.addColorStop(1, '#1b1d21'); g.fillStyle = cg; g.beginPath(); g.arc(px, py, 8 * u, 0, Math.PI * 2); g.fill(); g.restore();
    }
    function zoom(g, x, y, u, f, o = {}) {
      const w = 328 * u, h = 232 * u, b = 10 * u;
      g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 5; const fg = g.createLinearGradient(0, y - b, 0, y + h + b); fg.addColorStop(0, '#3a3e45'); fg.addColorStop(.5, '#1c1e22'); fg.addColorStop(1, '#0d0e10'); g.fillStyle = fg; K.rr(g, x - b, y - b, w + 2 * b, h + 2 * b, 18 * u); g.fill(); g.restore();
      cached(g, 'face' + u.toFixed(3) + (o.hl || ''), x, y, w, h, cg => face(cg, x, y, u, { real: true, hl: o.hl }));
      needle2(g, x + 164 * u, y + 218 * u, u, f);
      g.save(); K.rr(g, x, y, w, h, 12 * u); g.clip(); const gl = g.createLinearGradient(x, y, x + w * .55, y + h); gl.addColorStop(0, 'rgba(255,255,255,.26)'); gl.addColorStop(.38, 'rgba(255,255,255,.04)'); gl.addColorStop(.4, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(x, y, w, h); g.restore();
      if (!o.noObs) K.obsRect(g, x - b, y - b, w + 2 * b, h + 2 * b, 2);
      return { w, h };
    }
    function body(g, G, o = {}) {
      const u = G.u, x = G.x, y = G.y, Wd = G.W, Hb = G.Hb;
      g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
      const gr = g.createLinearGradient(x, y, x + Wd, y + Hb); gr.addColorStop(0, '#3a3f47'); gr.addColorStop(1, '#22252b'); g.fillStyle = gr; K.rr(g, x, y, Wd, Hb, 28 * u); g.fill(); g.restore();
      g.save(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; K.rr(g, x + 4 * u, y + 4 * u, Wd - 8 * u, Hb - 8 * u, 24 * u); g.stroke(); g.restore();
      const d = G.dial; cached(g, 'face2' + u.toFixed(3), d.x, d.y, d.w, d.h, cg => face(cg, d.x, d.y, u, {}));
      needle2(g, d.px, d.py, u, o.f ?? 0);
      const lab = (t, X, Y, sz, col) => K.text(g, t, X, Y, { size: Math.max(11, sz * u), align: 'center', color: col || '#e9ecef', noObs: true });
      K.ball(g, G.sx, G.sy, 11 * u, '#9aa3ad', { flat: true, noObs: true }); g.save(); g.translate(G.sx, G.sy); g.rotate((o.mz || 0) * 60); seg(g, -7 * u, 0, 7 * u, 0, '#333', 2 * u); g.restore();
      const za = ((o.zk ?? 1) - 1) * 8; K.ball(g, G.zx, G.zy, 20 * u, '#5a6068', { flat: true, noObs: true });
      g.save(); g.strokeStyle = '#f1f3f5'; g.lineWidth = 2.5 * u; g.beginPath(); g.moveTo(G.zx, G.zy); g.lineTo(G.zx + 15 * u * Math.sin(za), G.zy - 15 * u * Math.cos(za)); g.stroke(); g.restore();
      lab('$Ω$ 调零', G.zx, G.zy - 32 * u, 13);
      const sel = POS[o.pos ?? 0];
      g.save(); g.fillStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.arc(G.cx, G.cy, 116 * u, 0, Math.PI * 2); g.fill(); g.restore();
      POS.forEach((p, i) => { const [X, Y] = G.posXY(i), on = i === (o.pos ?? 0);
        if (on) { g.save(); g.fillStyle = PAL.gold; g.globalAlpha = .9; K.rr(g, X - 18 * u, Y - 11 * u, 36 * u, 22 * u, 6 * u); g.fill(); g.restore(); }
        const col = on ? '#1b1b1b' : p.k === 'acv' ? '#ff8a80' : p.k === 'ohm' ? '#9be7a5' : '#e9ecef';
        K.text(g, p.k === 'off' ? 'OFF' : `$${p.t}$`, X, Y, { size: Math.max(11, 12.5 * u), align: 'center', color: col, bold: on, noObs: true }); });
      const gl = (t, a, r, col) => { const X = G.cx + r * u * Math.sin(a * Math.PI / 180), Y = G.cy - r * u * Math.cos(a * Math.PI / 180); K.text(g, t, X, Y, { size: Math.max(12, 14 * u), align: 'center', color: col, bold: true, noObs: true }); return [X, Y]; };
      const [dx, dy] = gl('$@r{V}$', -50, 132, '#e9ecef'); dcSym(g, dx + 8 * u, dy - 3 * u, 14 * u, '#e9ecef');
      const [mx, my] = gl('$@r{mA}$', -120, 134, '#e9ecef'); dcSym(g, mx + 14 * u, my - 3 * u, 14 * u, '#e9ecef');
      gl('$@r{V}$～', 43, 132, '#ff8a80'); gl('$Ω$', 127, 132, '#9be7a5');
      const ka = sel.a * Math.PI / 180;
      g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; const kg = g.createRadialGradient(G.cx - 18 * u, G.cy - 18 * u, 6 * u, G.cx, G.cy, 60 * u); kg.addColorStop(0, '#6b717a'); kg.addColorStop(1, '#2b2f35'); g.fillStyle = kg; g.beginPath(); g.arc(G.cx, G.cy, 56 * u, 0, Math.PI * 2); g.fill(); g.restore();
      g.save(); g.translate(G.cx, G.cy); g.rotate(ka); g.fillStyle = '#4a4f57'; K.rr(g, -12 * u, -62 * u, 24 * u, 124 * u, 10 * u); g.fill();
      g.fillStyle = '#f8f9fa'; g.beginPath(); g.moveTo(0, -60 * u); g.lineTo(-6 * u, -44 * u); g.lineTo(6 * u, -44 * u); g.closePath(); g.fill(); g.restore();
      G.jacks.forEach(j => { g.save(); g.fillStyle = j.col; g.beginPath(); g.arc(j.x, j.y, 14 * u, 0, Math.PI * 2); g.fill(); g.fillStyle = '#0b0b0b'; g.beginPath(); g.arc(j.x, j.y, 6 * u, 0, Math.PI * 2); g.fill(); g.restore(); if (j.sign) lab(`$${j.sign}$`, j.x - 26 * u, j.y, 17); if (j.lab) lab(j.lab, j.x, j.y - 24 * u, 10); });
    }
    Q.MF47 = { POS, OHM_T, OHM_L, RM, geom, face, zoom, needle: needle2, dialA, dcSym, cached };
    Q.multimeter = (g, G, o = {}) => { body(g, G, o); if (!o.noObs) K.obsRect(g, G.x, G.y, G.W, G.Hb, .25); return G; };
  }
  return Q;
})();
