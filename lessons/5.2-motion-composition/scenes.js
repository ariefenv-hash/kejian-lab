/* 运动的合成与分解（必修第二册 第五章 第2节 · 常考模型）
   环节：① 蜡块：合运动与分运动 ② 小船渡河 ③ 绳拉船与关联速度 ④ 杆端关联速度 ⑤ 分层练习
   逻辑画布 960 × 640。绳过定滑轮：绳与轮槽相切、在轮上包一段圆弧（按切点计算），滑轮按 ω = v / r 转动。 */
(() => {
  const LW = 960, LH = 640, SZ = [LW, LH], UV = '@r{m/s}', D2R = Math.PI / 180;
  const nf = (x, d = 2) => { let s = K.fmt(x, d); if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, ''); return s === '−0' ? '0' : s; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const one = a => a[Math.floor(Math.random() * a.length)];
  const BAG = {}; const bag = (k, arr) => { if (!BAG[k] || !BAG[k].length) BAG[k] = shuffle(arr.slice()); return BAG[k].pop(); };
  const hl = s => `<span class="hl">${s}</span>`;

  /* ================= 通用助手 ================= */
  function critUI(sl, min, max, pick) {
    const bar = K.el('div', 'critbar'), pills = K.el('div', 'critpills'); sl.el.appendChild(bar); sl.el.appendChild(pills);
    return list => {
      list = list.filter(c => c.v >= min - 1e-9 && c.v <= max + 1e-9);
      bar.innerHTML = list.map(c => `<i style="left:calc(8px + (100% - 16px) * ${((c.v - min) / (max - min)).toFixed(4)})" title="${c.tip || ''}"></i>`).join('');
      pills.innerHTML = ''; list.forEach(c => { const b = K.el('button', 'cpill', K.r('▲ ' + c.lab)); b.type = 'button'; b.title = c.tip || ''; b.onclick = () => pick(c.v); pills.appendChild(b); });
    };
  }
  const tag = (g, s, x, y, o = {}) => K.text(g, s, x, y, Object.assign({ size: 17, bold: true, noObs: true }, o));
  /* 题图中的已知速度：揭晓前只写成黄色条件标签（写明方向），揭晓后才画箭头 */
  const dirWord = (dx, dy) => Math.abs(dx) > Math.abs(dy) * 3 ? (dx > 0 ? '水平向右' : '水平向左') : Math.abs(dy) > Math.abs(dx) * 3 ? (dy > 0 ? '竖直向下' : '竖直向上') : '';
  function given(g, x, y, dx, dy, lab, rev, o = {}) { if (rev) { vec(g, x, y, dx, dy, lab, o); return; } const w = dirWord(dx, dy); keyTag(g, lab + (w ? '，' + w : ''), x + dx * .5, y + dy * .5, [dy ? 1 : 0, dy ? 0 : -1]); }
  const note = (g, s, x, y, o = {}) => K.text(g, s, x, y, Object.assign({ size: 12.5, color: PAL.muted, noObs: true }, o));
  const keyTag = (g, s, x, y, dir) => K.label(g, s, x, y, { col: PAL.dark ? '#ffd76a' : '#6b4300', size: 16, dir: dir || [0, -1], prio: 3, plateCol: PAL.dark ? 'rgba(120,90,0,.78)' : 'rgba(255,205,40,.88)' });
  function panel(g, x, y, w, h, title) {
    g.save(); g.fillStyle = PAL.dark ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.022)'; g.strokeStyle = PAL.line; g.lineWidth = 1; K.rr(g, x, y, w, h, 12); g.fill(); g.stroke(); g.restore();
    if (title) K.text(g, title, x + 14, y + 18, { size: 14, bold: true, color: PAL.muted, noObs: true });
  }
  /* 速度矢量：实线为合速度，虚线为分速度（同为青色）；标签走布局引擎 */
  function vec(g, x, y, dx, dy, lab, o = {}) {
    const L = Math.hypot(dx, dy); if (L < 3) return;
    const col = o.col || PAL.cyan;
    g.save(); if (o.dash) g.globalAlpha = .9;
    K.arrow(g, x, y, x + dx, y + dy, col, { w: o.dash ? 2.6 : 3.6, head: o.dash ? 12 : 15, dash: o.dash ? [7, 5] : null });
    g.restore();
    if (lab) K.label(g, lab, x + dx, y + dy, { col, size: o.size || 18, dir: [dx, dy], prio: o.prio || 0 });
  }
  const para = (g, x, y, a, b) => { K.line(g, [[x + a[0], y + a[1]], [x + a[0] + b[0], y + a[1] + b[1]]], PAL.faint, 1.2, [3, 4]); K.line(g, [[x + b[0], y + b[1]], [x + a[0] + b[0], y + a[1] + b[1]]], PAL.faint, 1.2, [3, 4]); };
  function dim(g, x1, y1, x2, y2, label, col, o = {}) {
    const L = Math.hypot(x2 - x1, y2 - y1); if (L < 3) return;
    K.line(g, [[x1, y1], [x2, y2]], col, 1.4);
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, h = Math.min(8, L / 3);
    g.save(); g.fillStyle = col; [[x1, y1, 1], [x2, y2, -1]].forEach(([x, y, d]) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * ux * h - uy * h * .45, y + d * uy * h + ux * h * .45); g.lineTo(x + d * ux * h + uy * h * .45, y + d * uy * h - ux * h * .45); g.closePath(); g.fill(); }); g.restore();
    if (label) K.label(g, label, (x1 + x2) / 2, (y1 + y2) / 2, { col, size: o.size || 16, dir: o.dir || [-uy, ux], prio: 1 });
  }
  function angleMark(g, cx, cy, a0, a1, r, col, lab) {   // 数学角（y 向上为正），标签走布局引擎
    g.save(); g.fillStyle = K.alpha(col, .18); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, -a0, -a1, a1 > a0); g.closePath(); g.fill();
    g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.arc(cx, cy, r, -a0, -a1, a1 > a0); g.stroke(); g.restore();
    if (lab) { const am = (a0 + a1) / 2; K.label(g, lab, cx + Math.cos(am) * r, cy - Math.sin(am) * r, { col, size: 16, dir: [Math.cos(am), -Math.sin(am)], prio: 1 }); }
  }

  /* ---------- 滑轮与绳：切点、包角、转动 ---------- */
  // 从外点 P 作圆 (C, r) 的两条切线，返回两个切点
  function tangents(P, C, r) {
    const dx = P[0] - C[0], dy = P[1] - C[1], d = Math.hypot(dx, dy); if (d <= r) return [[C[0] + r, C[1]], [C[0] - r, C[1]]];
    const b = Math.atan2(dy, dx), a = Math.acos(r / d);
    return [[C[0] + r * Math.cos(b + a), C[1] + r * Math.sin(b + a)], [C[0] + r * Math.cos(b - a), C[1] + r * Math.sin(b - a)]];
  }
  // 绳：P → 切点 T1 → 沿轮槽（屏幕顺时针，经过滑轮上方）→ T2 → Q；T1、T2 取靠上的切点
  function ropeOver(P, C, r, Q, o = {}) {
    const up = pts => pts[0][1] < pts[1][1] ? pts[0] : pts[1];
    const T1 = o.T1 || up(tangents(P, C, r)), T2 = o.T2 || up(tangents(Q, C, r));
    let a1 = Math.atan2(T1[1] - C[1], T1[0] - C[0]), a2 = Math.atan2(T2[1] - C[1], T2[0] - C[0]);
    while (a2 < a1) a2 += Math.PI * 2;
    const pts = [P, T1], n = Math.max(3, Math.ceil((a2 - a1) / .1));
    for (let i = 1; i < n; i++) { const a = a1 + (a2 - a1) * i / n; pts.push([C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]); }
    pts.push(T2, Q);
    return { pts, T1, T2, wrap: a2 - a1, Ls: Math.hypot(T1[0] - P[0], T1[1] - P[1]) };
  }
  /* 统一器材库滑轮 Q.pulley：r 为绳槽半径（器材库槽半径 1.56 cm ↔ r），phi 为转角 */
  function pulleyWheel(g, cx, cy, r, phi) { Q.pulley(g, cx, cy, { s: r / 1.56, phi }); }
  const steel = () => PAL.dark ? '#8d97a6' : '#7d8796', steelD = () => PAL.dark ? '#5b6472' : '#4c5562';
  // 叉形支架（两块侧板夹住轮轴）：从 (x0, y0) 的支撑点连到轮轴 (cx, cy)
  function fork(g, cx, cy, r) { K.box(g, cx - r * .5, cy - r - 6, r, r + 8, steelD(), 3, { noObs: true }); }
  function bolt(g, cx, cy) { K.dot(g, cx, cy, steel(), 4.2); K.dot(g, cx, cy, steelD(), 1.8); }

  /* =====================================================================
     环节 1：蜡块：合运动与分运动
     ===================================================================== */
  const L1 = { mode: 'uu', vy: 10, vx: 6, ax: 3, H: 60, P: null, D: null, st: null, last: '', drag: false, hov: false, rev: false };
  const T1f = () => L1.H / L1.vy;
  const pos1 = t => L1.mode === 'uu' ? [L1.vx * t, L1.vy * t] : [.5 * L1.ax * t * t, L1.vy * t];
  const vel1 = t => L1.mode === 'uu' ? [L1.vx, L1.vy] : [L1.ax * t, L1.vy];
  const geo1 = () => { const xmax = Math.max(pos1(T1f())[0], 20), ox = 90, oy = LH - 64, sc = Math.min((oy - 90) / (L1.H + 4), (600 - ox) / (xmax + 8)); return { ox, oy, sc, xmax, X: x => ox + x * sc, Y: y => oy - y * sc }; };
  function s1Status() {
    if (!L1.st) return;
    const t = L1.P ? L1.P.t : 0, [x, y] = pos1(t), [vx, vy] = vel1(t), D = L1.D || {}, end = t >= T1f() - 1e-6, hide = D.pred && !end && !L1.rev;
    let h, k = '';
    if (L1.drag) h = '正在拖动蜡块：它只能沿实际轨迹移动。';
    else if (t <= 1e-9) h = `红蜡块在注满清水的玻璃管中以 $v_y = ${L1.vy} @r{cm/s}$ 匀速上升，同时玻璃管${L1.mode === 'uu' ? `以 $v_x = ${L1.vx} @r{cm/s}$ 水平向右匀速移动` : `由静止开始以 $a_x = ${L1.ax} @r{cm/s^2}$ 水平向右匀加速`}。` + (D.pred ? '<b>先预测</b>：蜡块的轨迹是直线还是曲线？' : '点“播放”（频闪间隔 $1 @r{s}$）。');
    else h = `$t = ${nf(t)} @r{s}$：竖直 $y = v_y t = ${nf(y, 1)} @r{cm}$，水平 $x = ${L1.mode === 'uu' ? 'v_x t' : '@f{1}{2}a_x t^2'} = ${nf(x, 1)} @r{cm}$；合速度 $v = @s{v_x^2 + v_y^2} = ${nf(Math.hypot(vx, vy))} @r{cm/s}$。`;
    if (!hide && t > 1e-9) k = L1.mode === 'uu' ? '两个匀速直线运动的合运动：速度大小、方向都不变——轨迹是直线' : '合速度方向不断改变，合加速度（水平向右）与合速度不共线——轨迹是曲线（抛物线）';
    const sig = h + k; if (sig !== L1.last) { L1.st(h, k); L1.last = sig; }
    if (L1.sx) { L1.sx.el.style.display = L1.mode === 'uu' ? '' : 'none'; L1.sa.el.style.display = L1.mode === 'ua' ? '' : 'none'; }
  }
  const s1 = {
    id: 'lazhu', name: '蜡块：合运动与分运动', size: SZ,
    setup(side) {
      L1.last = ''; L1.rev = false;
      const c = K.card(side, '实验情景');
      K.seg(c, { label: '玻璃管水平方向', opts: [['uu', '匀速移动'], ['ua', '由静止匀加速']], value: L1.mode, on: v => { L1.mode = v; L1.P.reset(); L1.P.ticks(); L1.last = ''; } });
      K.slider(c, { label: '蜡块上升 $v_y$', min: 5, max: 15, step: 1, value: L1.vy, unit: '@r{cm/s}', on: v => { L1.vy = v; L1.P.reset(); L1.P.ticks(); L1.last = ''; } });
      L1.sx = K.slider(c, { label: '管右移 $v_x$', min: 2, max: 15, step: 1, value: L1.vx, unit: '@r{cm/s}', on: v => { L1.vx = v; L1.P.reset(); L1.last = ''; } });
      L1.sa = K.slider(c, { label: '管的加速度 $a_x$', min: 1, max: 6, step: .5, value: L1.ax, dec: 1, unit: '@r{cm/s^2}', on: v => { L1.ax = v; L1.P.reset(); L1.last = ''; } });
      L1.D = K.disp(c, [['strobe', '频闪位置', true], ['proj', '分运动', true], ['vec', '速度合成', false], ['num', '数值', false], ['pred', '先预测', false]], { on: () => { L1.last = ''; } });
      L1.st = K.status(side);
      L1.P = K.player(c, { T: T1f, stages: () => Array.from({ length: Math.floor(T1f() - 1e-6) }, (_, i) => i + 1), speed: 1 });
      const f = K.fold(side, '本节要点');
      K.list(f, ['“单步”每次前进一个频闪间隔；也可以拖动蜡块沿轨迹回放。', '<b>等时性</b>：合运动与各分运动经历的时间相同。', '<b>独立性</b>：竖直方向的上升不受水平移动影响，到达顶端的时间只由 $v_y$ 决定。', '<b>矢量性</b>：位移、速度、加速度都按平行四边形定则合成。', '两个匀速直线运动的合运动是匀速直线运动；匀速 + 匀加速（不共线）的合运动是<b>匀变速曲线运动</b>。'], true);
      s1Status();
    },
    step(dt) { if (!L1.drag) L1.P && L1.P.tick(dt); s1Status(); },
    draw(g) {
      const Pl = PAL, t = L1.P ? L1.P.t : 0, T = T1f(), D = L1.D || {}, G1 = geo1(), { X, Y, sc, xmax } = G1, [x, y] = pos1(t), [vx, vy] = vel1(t), end = t >= T - 1e-6, hide = D.pred && !end;
      // 坐标纸与坐标轴
      const step = sc * 5 > 18 ? 5 : 10;
      g.save(); g.strokeStyle = Pl.grid; g.lineWidth = 1; for (let xx = 0; xx <= xmax + 8; xx += step) { g.beginPath(); g.moveTo(X(xx), Y(0)); g.lineTo(X(xx), Y(L1.H + 4)); g.stroke(); } for (let yy = 0; yy <= L1.H + 4; yy += step) { g.beginPath(); g.moveTo(X(0), Y(yy)); g.lineTo(X(xmax + 8), Y(yy)); g.stroke(); } g.restore();
      K.axes(g, { x: X(0), y: Y(L1.H + 4), w: (xmax + 8) * sc, h: (L1.H + 4) * sc, x1: xmax + 8, y1: L1.H + 4, xt: step * 2, yt: step * 2, xl: '$x/@r{cm}$', yl: '$y/@r{cm}$', grid: false });
      // 已走轨迹
      const N = 160, pts = []; for (let i = 0; i <= N; i++) { const tt = T * i / N; if (tt > t) break; const p = pos1(tt); pts.push([X(p[0]), Y(p[1])]); } pts.push([X(x), Y(y)]);
      if (!hide) K.line(g, pts, Pl.red, 2.8);
      // 玻璃管（随管移动）
      const tw = Math.max(26, 4.2 * sc), tx = X(x);
      g.save(); g.fillStyle = Pl.glass; g.fillRect(tx - tw / 2, Y(L1.H + 2), tw, (L1.H + 2) * sc); g.strokeStyle = Pl.dark ? 'rgba(180,215,255,.6)' : 'rgba(60,110,170,.6)'; g.lineWidth = 2; g.strokeRect(tx - tw / 2, Y(L1.H + 2), tw, (L1.H + 2) * sc);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(tx - tw / 2 + 4, Y(L1.H + 2), 4, (L1.H + 2) * sc); g.restore();
      K.box(g, tx - tw / 2 - 3, Y(L1.H + 2) - 9, tw + 6, 10, Pl.metal, 3, { noObs: true }); K.box(g, tx - tw / 2 - 3, Y(0) - 2, tw + 6, 8, Pl.metal, 2, { noObs: true });
      // 频闪
      if (D.strobe) for (let k = 1; k <= Math.floor(t + 1e-9); k++) { const p = pos1(k); K.dot(g, X(p[0]), Y(p[1]), Pl.red, 4.5, Pl.surface); if (D.proj) { K.dot(g, X(p[0]), Y(0), Pl.orange, 4); K.dot(g, X(0), Y(p[1]), Pl.purple, 4); } }
      // 分运动（投影）
      if (D.proj) {
        K.line(g, [[X(x), Y(y)], [X(x), Y(0)]], Pl.orange, 1.3, [3, 4]); K.line(g, [[X(x), Y(y)], [X(0), Y(y)]], Pl.purple, 1.3, [3, 4]);
        K.dot(g, X(x), Y(0), Pl.orange, 6.5, Pl.surface); K.dot(g, X(0), Y(y), Pl.purple, 6.5, Pl.surface);
        K.label(g, L1.mode === 'uu' ? '水平：匀速' : '水平：匀加速', X(x), Y(0), { col: Pl.orange, size: 15, dir: [0, 1] });
        K.label(g, '竖直：匀速', X(0), Y(y), { col: Pl.purple, size: 15, dir: [1, -1] });
      }
      // 蜡块
      K.box(g, X(x) - tw / 2 + 4, Y(y) - 8, tw - 8, 14, Pl.red, 3);
      if (L1.hov || L1.drag) K.text(g, '拖动蜡块', X(x) + tw / 2 + 50, Y(y), { size: 13.5, noObs: true });
      // 速度合成（从蜡块画出）
      if (D.vec) {
        const k = 90 / Math.max(15, Math.hypot(...vel1(T))), cx = X(x), cy = Y(y);
        para(g, cx, cy, [vx * k, 0], [0, -vy * k]);
        vec(g, cx, cy, vx * k, 0, D.num ? `$v_x = ${nf(vx)} @r{cm/s}$` : '$v_x$', { dash: true });
        vec(g, cx, cy, 0, -vy * k, D.num ? `$v_y = ${nf(vy)} @r{cm/s}$` : '$v_y$', { dash: true });
        vec(g, cx, cy, vx * k, -vy * k, D.num ? `$v = ${nf(Math.hypot(vx, vy))} @r{cm/s}$` : '$v$');
        if (L1.mode === 'ua' && t > .2) { K.force(g, cx + tw / 2, cy + 18, 40, 0, '$a_x$', 'a'); }
      }
      // 右侧：方程与结论
      const px = 640, pw = LW - px - 14; panel(g, px, 30, pw, 300, L1.mode === 'uu' ? '两个匀速直线运动的合成' : '匀速 + 匀加速的合成');
      if (L1.mode === 'uu') {
        K.text(g, '$x = v_x t$，$y = v_y t$', px + 20, 76, { size: 18, noObs: true });
        K.text(g, '消去 $t$：$y = @f{v_y}{v_x}x$', px + 20, 124, { size: 18, noObs: true });
        K.text(g, hide ? '轨迹：<b>？</b>' : '轨迹：<b>直线</b>', px + 20, 176, { size: 19, color: hide ? Pl.orange : Pl.red, noObs: true });
        if (!hide) K.text(g, `$@r{tan} θ = @f{v_y}{v_x} = ${nf(L1.vy / L1.vx)}$（不变）`, px + 20, 222, { size: 16, color: Pl.muted, noObs: true });
      } else {
        K.text(g, '$x = @f{1}{2}a_x t^2$，$y = v_y t$', px + 20, 80, { size: 18, noObs: true });
        K.text(g, '消去 $t$：$x = @f{a_x}{2v_y^2}y^2$', px + 20, 134, { size: 18, noObs: true });
        K.text(g, hide ? '轨迹：<b>？</b>' : '轨迹：<b>抛物线</b>（曲线）', px + 20, 186, { size: 19, color: hide ? Pl.orange : Pl.red, noObs: true });
        if (!hide) K.text(g, '合加速度水平向右，指向轨迹凹侧', px + 20, 228, { size: 15, color: Pl.muted, noObs: true });
      }
      if (!hide) K.text(g, '时间 $t = @f{H}{v_y}$ 与水平运动无关', px + 20, 280, { size: 15, color: Pl.muted, noObs: true });
      K.text(g, `$t = ${K.fmt(t, 2)} @r{s}$`, LW - 20, 360, { size: 18, bold: true, align: 'right', noObs: true });
      note(g, '频闪间隔 $1 @r{s}$　● 蜡块　● 水平投影　● 竖直投影', LW - 20, 392, { align: 'right', size: 13 });
    },
    nearT(p) { const G1 = geo1(), T = T1f(); let best = 0, bd = 1e9; for (let i = 0; i <= 300; i++) { const t = T * i / 300, q = pos1(t), d = Math.hypot(G1.X(q[0]) - p.x, G1.Y(q[1]) - p.y); if (d < bd) { bd = d; best = t; } } return [best, bd]; },
    hit(p) { const G1 = geo1(), [x, y] = pos1(L1.P ? L1.P.t : 0); return Math.hypot(G1.X(x) - p.x, G1.Y(y) - p.y) < 22; },
    down(p) { if (!this.hit(p)) return false; L1.drag = true; L1.P.pause(); return true; },
    move(p) { if (L1.drag) { const [t, d] = this.nearT(p); if (d < 120) L1.P.seek(t); } },
    up() { L1.drag = false; L1.last = ''; },
    hover(p) { L1.hov = this.hit(p); return L1.hov; },
    leave() { L1.hov = false; L1.drag = false; }
  };

  /* =====================================================================
     环节 2：小船渡河（最短时间 · 最短位移 · 拖动船头方向）
     ===================================================================== */
  const R = { d: 120, vw: 3, vb: 5, th: 90, P: null, D: null, st: null, last: '', drag: null, hov: '' };   // th：船头与上游河岸的夹角（°）
  const al = o => 180 - o.th;                                                                                 // 船头与下游方向的夹角
  const velR = o => { const a = al(o) * D2R; return [o.vw + o.vb * Math.cos(a), o.vb * Math.sin(a)]; };
  const crossT = o => o.d / (o.vb * Math.sin(o.th * D2R));
  const bestTh = (o, kind) => kind === 'time' ? 90 : (o.vb > o.vw ? Math.acos(o.vw / o.vb) / D2R : Math.acos(o.vb / o.vw) / D2R);
  const TA2 = 4;                                                                                              // 画面播放时长（压缩）
  function s2Status() {
    if (!R.st) return;
    const Tc = crossT(R), t = (R.P ? R.P.t : 0) / TA2 * Tc, [vx, vy] = velR(R), drift = vx * Tc, D = R.D || {}, end = R.P && R.P.t >= TA2 - 1e-6;
    let h, k = '';
    if (R.drag) h = `正在改变船头方向：$θ = ${nf(R.th, 0)}°$（船头与上游河岸的夹角）。渡河时间只由垂直河岸的分速度 $v_{船}@r{sin} θ$ 决定。`;
    else if (t <= 1e-9) h = `河宽 $d = ${R.d} @r{m}$，水速 $v_{水} = ${nf(R.vw)} ${UV}$，船在静水中的速度 $v_{船} = ${nf(R.vb)} ${UV}$，船头与上游河岸成 $θ = ${nf(R.th, 0)}°$。` + (D.pred ? '<b>先预测</b>：船在对岸的什么位置靠岸？' : '点“播放”开船。');
    else h = `已航行 $t = ${nf(t, 1)} @r{s}$：垂直河岸 $y = v_{船}@r{sin} θ · t = ${nf(vy * t, 1)} @r{m}$，沿河岸 $x = (v_{水} − v_{船}@r{cos} θ)t = ${nf(vx * t, 1)} @r{m}$。`;
    if (!(D.pred && !end)) {
      if (Math.abs(R.th - 90) < .5) k = `船头垂直河岸：渡河时间最短 $t_{@r{min}} = @f{d}{v_{船}} = ${nf(R.d / R.vb, 1)} @r{s}$，与水速无关；靠岸点在下游 $${nf(Math.abs(drift), 1)} @r{m}$ 处`;
      else if (R.vb > R.vw && Math.abs(R.th - bestTh(R, 'pos')) < .5) k = `合速度垂直河岸：位移最短，等于河宽 $${R.d} @r{m}$，$@r{cos} θ = @f{v_{水}}{v_{船}}$，用时 $${nf(Tc, 1)} @r{s}$`;
      else if (R.vb < R.vw && Math.abs(R.th - bestTh(R, 'pos')) < .5) k = `$v_{船} < v_{水}$：$v_{合}$ 沿圆的切线、$v_{船} ⊥ v_{合}$ 时位移最短 $s = @f{v_{水}}{v_{船}}d = ${nf(R.d * R.vw / R.vb, 1)} @r{m}$`;
      else if (t > 1e-9) k = `渡河时间 $t = @f{d}{v_{船}@r{sin} θ} = ${nf(Tc, 1)} @r{s}$，靠岸点在${Math.abs(drift) < .05 ? '正对岸' : drift > 0 ? `下游 $${nf(drift, 1)} @r{m}$ 处` : `上游 $${nf(-drift, 1)} @r{m}$ 处`}`;
    }
    const sig = h + k; if (sig !== R.last) { R.st(h, k); R.last = sig; }
  }
  function geo2() {
    const o = R, [vx] = velR(o), Tc = crossT(o), drift = vx * Tc, bx = { x: 0, y: 40, w: 610, h: LH - 60 };
    const rh = 340, sc = Math.min(rh / o.d, (bx.w - 140) / (Math.abs(drift) + o.d * .35 + 1e-9));
    const x0 = drift >= 0 ? bx.x + 70 + Math.max(0, (bx.w - 140 - drift * sc) * .25) : bx.x + bx.w - 70 - Math.max(0, (bx.w - 140 + drift * sc) * .25);
    const yb = bx.y + 110 + o.d * sc + Math.max(0, (rh - o.d * sc) / 2), X = x => x0 + x * sc, Y = y => yb - y * sc;
    return { bx, sc, X, Y, yb, yt: Y(o.d), drift, Tc };
  }
  const INS = { x: 630, y: 40, w: 316, h: 270 };
  function geoIns() { const o = R, k = Math.min((INS.w - 40) / (o.vw + o.vb + Math.max(0, o.vb - o.vw)), (INS.h - 70) / o.vb), Ox = INS.x + 20 + k * Math.max(0, o.vb - o.vw), Oy = INS.y + INS.h - 34; return { k, Ox, Oy, cx: Ox + o.vw * k }; }
  function s2Reset(keep) { R.P && R.P.reset(); R.last = ''; if (R.crit) R.crit([{ v: 90, lab: '$θ = 90°$ 时间最短', tip: '船头垂直河岸' }, ...(R.vb !== R.vw ? [{ v: Math.round(bestTh(R, 'pos') * 10) / 10, lab: `$θ = ${nf(bestTh(R, 'pos'), 1)}°$ 位移最短`, tip: R.vb > R.vw ? '合速度垂直河岸' : 'v船 ⊥ v合' }] : [])]); }
  const s2 = {
    id: 'dujiang', name: '小船渡河', size: SZ,
    setup(side) {
      R.last = '';
      const c = K.card(side, '典型情景');
      const pre = [['t', '船头垂直河岸：时间最短', { vw: 3, vb: 5, th: 90 }], ['x1', '合速度垂直河岸：位移最短', { vw: 3, vb: 5, th: 53.1 }], ['up', '船头偏上游：靠岸偏下游', { vw: 3, vb: 5, th: 70 }], ['dn', '船头偏下游：时间变长', { vw: 3, vb: 5, th: 120 }], ['x2', '$v_{船} < v_{水}$：最短位移', { vw: 5, vb: 3, th: 53.1 }]];
      const seg = K.seg(c, { opts: pre.map(p => [p[0], p[1]]), value: null, on: v => { const p = pre.find(x => x[0] === v)[2]; Object.assign(R, p); if (v === 'x1' || v === 'x2') R.th = Math.round(bestTh(R, 'pos') * 10) / 10; sw.set(R.vw); sb.set(R.vb); sth.set(R.th); s2Reset(); } });
      seg.el.querySelector('.seg').classList.add('wrap');
      const sw = K.slider(c, { label: '水速 $v_{水}$', min: 1, max: 6, step: .5, value: R.vw, dec: 1, unit: UV, on: v => { R.vw = v; s2Reset(); } });
      const sb = K.slider(c, { label: '船在静水中 $v_{船}$', min: 1, max: 6, step: .5, value: R.vb, dec: 1, unit: UV, on: v => { R.vb = v; s2Reset(); } });
      const sth = K.slider(c, { label: '船头与上游河岸夹角 $θ$', min: 20, max: 160, step: .1, value: R.th, dec: 1, unit: '°', on: v => { R.th = v; s2Reset(); } });
      R.sth = sth; R.crit = critUI(sth, 20, 160, v => { R.th = v; sth.set(v); s2Reset(); });
      R.D = K.disp(c, [['vec', '速度合成', false], ['ins', '矢量图', false], ['split', '分位移', false], ['path', '预示航线', false], ['num', '数值', false], ['pred', '先预测', false]], { on: () => { R.last = ''; } });
      R.st = K.status(side);
      R.P = K.player(c, { T: () => TA2, stages: () => [], speed: 1 });
      const f = K.fold(side, '本节要点');
      K.list(f, ['打开“速度合成”或“矢量图”后，可拖动 $v_{船}$ 的箭尖或矢量图中圆上的点改变船头方向（吸附到 $1°$）；播放时间已压缩。', '渡河时间只由<b>垂直河岸</b>的分速度决定：$t = @f{d}{v_{船}@r{sin} θ}$。', '<b>最短时间</b>：船头垂直河岸，$t_{@r{min}} = @f{d}{v_{船}}$，与水速无关。', '<b>最短位移</b>：$v_{船} > v_{水}$ 时合速度垂直河岸，位移等于河宽；$v_{船} < v_{水}$ 时作圆的切线，$v_{船} ⊥ v_{合}$，$s_{@r{min}} = @f{v_{水}}{v_{船}}d$。'], true);
      s2Reset(); s2Status();
    },
    step(dt) { if (!R.drag) R.P && R.P.tick(dt); s2Status(); },
    draw(g) {
      const Pl = PAL, o = R, D = R.D || {}, G2 = this.g2 = geo2(), { bx, X, Y, yb, yt, drift, Tc, sc } = G2, t = (R.P ? R.P.t : 0) / TA2 * Tc, [vx, vy] = velR(o), end = R.P && R.P.t >= TA2 - 1e-6, hide = D.pred && !end;
      g.save(); g.beginPath(); g.rect(bx.x, 0, bx.w, LH); g.clip();
      // 河水、流线、河岸
      const gr = g.createLinearGradient(0, yt, 0, yb); gr.addColorStop(0, K.alpha(Pl.blue, Pl.dark ? .2 : .13)); gr.addColorStop(1, K.alpha(Pl.blue, Pl.dark ? .3 : .22)); g.fillStyle = gr; g.fillRect(bx.x, yt, bx.w, yb - yt);
      g.save(); g.strokeStyle = K.alpha(Pl.blue, .45); g.lineWidth = 1.6; g.lineCap = 'round'; const sp = 70, off = (K.t * o.vw * 14) % sp;
      for (let j = 1; j < 6; j++) { const yy = yt + (yb - yt) * j / 6; for (let xx = bx.x - sp + off + (j % 2) * sp / 2; xx < bx.x + bx.w; xx += sp) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 22, yy); g.stroke(); } } g.restore();
      [[yt - 26, yt], [yb, yb + 26]].forEach(([a, b]) => { g.fillStyle = Pl.dark ? '#5b4d38' : '#d4bd94'; g.fillRect(bx.x, a, bx.w, b - a); });
      K.line(g, [[bx.x, yt], [bx.x + bx.w, yt]], Pl.fg, 2); K.line(g, [[bx.x, yb], [bx.x + bx.w, yb]], Pl.fg, 2);
      g.restore();
      // 水速
      if (D.vec) { const wx = drift >= 0 ? bx.x + bx.w - 150 : bx.x + 40, wy = yb - 28; vec(g, wx, wy, Math.min(90, o.vw * 18), 0, D.num ? `$v_{水} = ${nf(o.vw)} ${UV}$` : '$v_{水}$'); }
      K.dot(g, X(0), Y(0), Pl.fg, 5); K.label(g, '$A$', X(0), Y(0), { col: Pl.fg, size: 17, dir: [-1, 1] });
      K.line(g, [[X(0), Y(0)], [X(0), yt]], Pl.faint, 1.2, [4, 5]); note(g, '正对岸', X(0), yt - 36, { align: 'center', size: 13 });
      dim(g, X(0) - 40, Y(0), X(0) - 40, yt, `$d = ${o.d} @r{m}$`, Pl.fg, { dir: [-1, 0] });
      if (D.path && !hide) K.line(g, [[X(0), Y(0)], [X(drift), yt]], K.alpha(Pl.red, .45), 1.8, [6, 5]);
      const tt = Math.min(t, Tc), bxp = X(vx * tt), byp = Y(vy * tt);
      K.line(g, [[X(0), Y(0)], [bxp, byp]], Pl.red, 2.8);
      if (end || (!hide && D.path)) { K.dot(g, X(drift), yt, Pl.red, 5); K.label(g, '$B$', X(drift), yt, { col: Pl.red, size: 17, dir: [1, -1] }); }
      if (end && Math.abs(drift) * sc > 26) dim(g, X(0), yt - 14, X(drift), yt - 14, D.num ? `$x = ${nf(Math.abs(drift), 1)} @r{m}$` : '$x$', Pl.red, { dir: [0, -1] });
      if (D.split && t > 0) { dim(g, X(0), Y(0) + 18, bxp, Y(0) + 18, D.num ? `$${nf(vx * tt, 1)} @r{m}$` : '沿河岸', Pl.orange, { dir: [0, 1] }); }
      // 船
      const ang = -al(o) * D2R, Lb = 46;
      g.save(); g.translate(bxp, byp); g.rotate(ang); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
      const bg = g.createLinearGradient(0, -Lb * .2, 0, Lb * .2); bg.addColorStop(0, K.mix(Pl.orange, .25)); bg.addColorStop(1, K.mix(Pl.orange, -.25)); g.fillStyle = bg;
      g.beginPath(); g.moveTo(Lb * .55, 0); g.quadraticCurveTo(Lb * .25, -Lb * .2, -Lb * .45, -Lb * .17); g.lineTo(-Lb * .45, Lb * .17); g.quadraticCurveTo(Lb * .25, Lb * .2, Lb * .55, 0); g.closePath(); g.fill();
      g.shadowColor = 'transparent'; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-Lb * .25, -Lb * .07, Lb * .32, Lb * .14); g.restore();
      K.obsRect(g, bxp - 24, byp - 24, 48, 48, .8);
      // 速度合成（从船画出）
      const kv = 92 / Math.max(o.vb, o.vw), a = [o.vb * Math.cos(al(o) * D2R) * kv, -o.vb * Math.sin(al(o) * D2R) * kv], b = [o.vw * kv, 0];
      this.tip = [bxp + a[0], byp + a[1]];
      if (D.vec) {
        para(g, bxp, byp, a, b);
        vec(g, bxp, byp, b[0], b[1], D.num ? `$v_{水} = ${nf(o.vw)} ${UV}$` : '$v_{水}$', { dash: true });
        vec(g, bxp, byp, a[0], a[1], D.num ? `$v_{船} = ${nf(o.vb)} ${UV}$` : '$v_{船}$', { dash: true, prio: 1 });
        if (!hide || t > 0) vec(g, bxp, byp, a[0] + b[0], a[1] + b[1], D.num ? `$v_{合} = ${nf(Math.hypot(vx, vy))} ${UV}$` : '$v_{合}$');
        angleMark(g, bxp, byp, al(o) * D2R, Math.PI, 26, Pl.purple, D.num ? `$θ = ${nf(o.th, 0)}°$` : '$θ$');
      }
      if (R.hov === 'tip' || R.drag === 'tip') { g.save(); g.strokeStyle = Pl.cyan; g.fillStyle = K.alpha(Pl.cyan, .15); g.lineWidth = 1.6; g.beginPath(); g.arc(this.tip[0], this.tip[1], 15, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); }
      // 右侧：矢量图（圆）+ 读数
      if (D.ins) {
        const I = this.ins = geoIns(); panel(g, INS.x, INS.y, INS.w, INS.h, '矢量图（拖动圆上的点）');
        K.line(g, [[INS.x + 10, I.Oy], [INS.x + INS.w - 10, I.Oy]], Pl.faint, 1.2);
        g.save(); g.setLineDash([5, 5]); g.strokeStyle = K.alpha(Pl.cyan, .6); g.lineWidth = 1.6; g.beginPath(); g.arc(I.cx, I.Oy, o.vb * I.k, Math.PI, 2 * Math.PI); g.stroke(); g.restore();
        const px = I.cx + o.vb * I.k * Math.cos(al(o) * D2R), py = I.Oy - o.vb * I.k * Math.sin(al(o) * D2R); this.ip = [px, py];
        if (o.vb < o.vw) { const am = Math.asin(o.vb / o.vw), Lt = o.vw * Math.cos(am) * I.k * 1.2; K.line(g, [[I.Ox, I.Oy], [I.Ox + Lt * Math.cos(am), I.Oy - Lt * Math.sin(am)]], Pl.gold, 1.4, [6, 4]); note(g, '虚线：圆的切线（合速度最“陡”）', INS.x + 14, INS.y + 40, { color: Pl.gold }); }
        else K.line(g, [[I.Ox, I.Oy], [I.Ox, I.Oy - o.vb * I.k * 1.05]], Pl.faint, 1.2, [4, 4]);
        vec(g, I.Ox, I.Oy, o.vw * I.k, 0, '$v_{水}$', { size: 16 });
        vec(g, I.cx, I.Oy, px - I.cx, py - I.Oy, '$v_{船}$', { dash: true, size: 16 });
        vec(g, I.Ox, I.Oy, px - I.Ox, py - I.Oy, '$v_{合}$', { size: 16 });
        K.dot(g, px, py, Pl.fg, 6.5, Pl.surface);
        if (R.hov === 'ins' || R.drag === 'ins') { g.save(); g.strokeStyle = Pl.fg; g.lineWidth = 1.4; g.beginPath(); g.arc(px, py, 14, 0, Math.PI * 2); g.stroke(); g.restore(); }
      }
      const ty = D.ins ? INS.y + INS.h + 40 : 80;
      K.text(g, `$θ = ${nf(o.th, 1)}°$（船头与上游河岸）`, INS.x + 6, ty, { size: 16, noObs: true });
      K.text(g, `$t = @f{d}{v_{船}@r{sin} θ} = ${nf(Tc, 1)} @r{s}$`, INS.x + 6, ty + 44, { size: 17, noObs: true });
      if (!hide) K.text(g, `靠岸点：${Math.abs(drift) < .05 ? '正对岸' : drift > 0 ? `下游 $${nf(drift, 1)} @r{m}$` : `上游 $${nf(-drift, 1)} @r{m}$`}`, INS.x + 6, ty + 92, { size: 16, noObs: true });
      note(g, `时间已压缩：画面 $1 @r{s}$ 表示 $${nf(Tc / TA2, 1)} @r{s}$`, INS.x + 6, ty + 130, { size: 13 });
      tag(g, `$t = ${nf(t, 1)} @r{s}$`, 16, 24);
    },
    setTh(th) { R.th = K.clamp(Math.round(th), 20, 160); R.sth && R.sth.set(R.th); R.P.reset(); R.last = ''; },
    hitW(p) { if (R.D && R.D.vec && this.tip && Math.hypot(p.x - this.tip[0], p.y - this.tip[1]) < 20) return 'tip'; if (R.D && R.D.ins && this.ip && Math.hypot(p.x - this.ip[0], p.y - this.ip[1]) < 20) return 'ins'; return ''; },
    down(p) { const h = this.hitW(p); if (!h) return false; R.drag = h; R.P.pause(); return true; },
    move(p) {
      if (R.drag === 'tip') { const G2 = this.g2, [vx, vy] = velR(R), t = (R.P.t / TA2) * crossT(R), bx = G2.X(vx * t), by = G2.Y(vy * t); const a = Math.atan2(by - p.y, p.x - bx) / D2R; if (a > 0) this.setTh(180 - a); }
      else if (R.drag === 'ins') { const I = geoIns(), a = Math.atan2(I.Oy - p.y, p.x - I.cx) / D2R; if (a > 0) this.setTh(180 - a); }
    },
    up() { R.drag = null; R.last = ''; s2Reset(); },
    hover(p) { R.hov = this.hitW(p); return !!R.hov; },
    leave() { R.hov = ''; R.drag = null; }
  };

  /* =====================================================================
     环节 3：绳拉船与关联速度（绳过定滑轮：相切、包角、转动）
     ===================================================================== */
  const S3 = { mode: 'boat', v: 1, P: null, D: null, st: null, last: '', drag: false, hov: false, rev: false };
  const PXM3 = 60;                                                    // 像素/米
  // 拉船：滑轮在岸边立柱顶端，卷扬机收绳；船头系绳点高度固定
  const B3 = { C: [652, 262], r: 16, by: 450, wy: 470, bank: 330, bankX: 620, x0: 250, xmin: 540, drum: [868, 302], R: 26 };
  // 提物：滑轮在高架上，小车拉绳向右，物块竖直上升
  const C3 = { C: [292, 150], r: 18, gy: 586, hookY: 548, x0: 400, x1: 880, bw: 56, bh: 50 };
  function boatRope(x) { const hand = [B3.C[0] + 120, B3.C[1] - B3.r]; return ropeOver([x, B3.by], B3.C, B3.r, hand, { T2: [B3.C[0], B3.C[1] - B3.r] }); }
  const Lboat = x => { const rp = boatRope(x); return rp.Ls + B3.r * rp.wrap; };
  function stBoat(t) {
    const L0 = Lboat(B3.x0), Lt = L0 - S3.v * PXM3 * t, Lmin = Lboat(B3.xmin);
    let x;
    if (Lt <= Lmin) x = B3.xmin; else { let lo = B3.x0, hi = B3.xmin; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (Lboat(m) > Lt) lo = m; else hi = m; } x = (lo + hi) / 2; }
    const rp = boatRope(x), th = Math.atan2(B3.by - rp.T1[1], rp.T1[0] - x);
    return { x, rp, th, vb: S3.v / Math.cos(th), phi: (L0 - Math.max(Lt, Lmin)) / B3.r };
  }
  const tEndBoat = () => (Lboat(B3.x0) - Lboat(B3.xmin)) / (S3.v * PXM3);
  function carRope(xc) { const P = [C3.C[0] - C3.r, C3.C[1] + 40], Q = [xc, C3.hookY]; return ropeOver(P, C3.C, C3.r, Q, { T1: [C3.C[0] - C3.r, C3.C[1]] }); }
  const Lcar = xc => { const rp = carRope(xc); return Math.hypot(rp.T2[0] - xc, rp.T2[1] - C3.hookY) + C3.r * (rp.wrap - Math.PI / 2 * 0); };
  function stCar(t) {
    const xc = Math.min(C3.x1, C3.x0 + S3.v * PXM3 * t), rp = carRope(xc), rise = Lcar(xc) - Lcar(C3.x0), th = Math.atan2(C3.hookY - rp.T2[1], xc - rp.T2[0]);
    return { xc, rp, th, rise, vb: S3.v * Math.cos(th), phi: rise / C3.r };
  }
  const tEndCar = () => (C3.x1 - C3.x0) / (S3.v * PXM3);
  const st3 = t => S3.mode === 'boat' ? stBoat(t) : stCar(t);
  const tEnd3 = () => S3.mode === 'boat' ? tEndBoat() : tEndCar();
  function s3Status() {
    if (!S3.st) return;
    const t = S3.P ? S3.P.t : 0, s = st3(t), D = S3.D || {}, hide = D.pred && !S3.rev && t <= 1e-9, deg = s.th / D2R;
    let h, k = '';
    if (S3.drag) h = `正在拖动${S3.mode === 'boat' ? '船' : '小车'}：它只能沿${S3.mode === 'boat' ? '水面' : '地面'}水平移动。绳与水平方向的夹角 $θ = ${nf(deg, 1)}°$。`;
    else if (S3.mode === 'boat') h = hide ? `岸上的卷扬机以 $v = ${nf(S3.v)} ${UV}$ 匀速收绳，绳跨过岸边的定滑轮拉船。<b>先预测</b>：船速比 $v$ 大还是小？靠岸过程中船加速还是减速？` : `绳与水平方向的夹角 $θ = ${nf(deg, 1)}°$。船的实际速度 $v_{船}$ 水平，是<b>合速度</b>；它沿绳的分量等于收绳速度：$v_{船}@r{cos} θ = v$，$v_{船} = @f{v}{@r{cos} θ} = ${nf(s.vb)} ${UV}$。`;
    else h = hide ? `小车以 $v = ${nf(S3.v)} ${UV}$ 向右匀速运动，绳跨过定滑轮提升物块。<b>先预测</b>：物块的速度比 $v$ 大还是小？物块加速还是减速？` : `绳与水平方向的夹角 $θ = ${nf(deg, 1)}°$。小车的实际速度 $v$ 水平，是<b>合速度</b>；沿绳的分量等于物块上升的速度：$v_{物} = v@r{cos} θ = ${nf(s.vb)} ${UV}$。`;
    if (!hide) k = S3.mode === 'boat' ? '靠岸时 $θ$ 增大，$@r{cos} θ$ 减小 ⇒ 船速越来越大（加速靠岸），且 $v_{船} > v$' : '小车右移 $θ$ 减小，$@r{cos} θ$ 增大 ⇒ 物块加速上升（超重），绳的拉力 $F_{@r{T}} > mg$';
    const sig = h + k; if (sig !== S3.last) { S3.st(h, k); S3.last = sig; }
    if (S3.btnRev) S3.btnRev.hidden = !D.pred;
  }
  function drawBoat3(g, s, D, hide) {
    const Pl = PAL, { C, r, by, wy, bank, bankX } = B3;
    // 水、岸
    g.save(); const gw = g.createLinearGradient(0, wy, 0, LH); gw.addColorStop(0, K.alpha(Pl.blue, Pl.dark ? .3 : .22)); gw.addColorStop(1, K.alpha(Pl.blue, Pl.dark ? .16 : .1)); g.fillStyle = gw; g.fillRect(0, wy, bankX, LH - wy); g.restore();
    g.save(); g.strokeStyle = K.alpha(Pl.blue, .5); g.lineWidth = 1.4; for (let i = 0; i < 6; i++) { const yy = wy + 18 + i * 24, ph = (K.t * 30 + i * 37) % 80; for (let xx = -80 + ph; xx < bankX - 20; xx += 80) { g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + 10, yy - 3, xx + 20, yy); g.stroke(); } } g.restore();
    K.line(g, [[0, wy], [bankX, wy]], K.alpha(Pl.blue, .8), 2);
    g.save(); g.fillStyle = Pl.dark ? '#5b4d38' : '#cdb48a'; g.fillRect(bankX, bank, LW - bankX, LH - bank); g.restore();
    K.line(g, [[bankX, bank], [LW, bank]], Pl.fg, 2.2); K.line(g, [[bankX, bank], [bankX, LH]], Pl.fg, 2.2);
    K.obsRect(g, bankX, bank, LW - bankX, LH - bank, .3);
    // 立柱 + 叉形支架 + 底座
    K.box(g, C[0] - 6, C[1] + 4, 12, bank - C[1] - 4, steel(), 2, { noObs: true }); K.box(g, C[0] - 22, bank - 8, 44, 8, steelD(), 2, { noObs: true });
    fork(g, C[0], C[1], r);
    // 卷扬机：底座、电机、卷筒（随收绳转动）
    const [dx, dy] = B3.drum, Rr = B3.R, drumTop = dy - Rr;
    K.box(g, dx - 48, bank - 12, 120, 12, steelD(), 3, { noObs: true }); K.box(g, dx + 30, dy - 26, 44, 52, Pl.dark ? '#3f6aa8' : '#2f5ea6', 6, { noObs: true }); note(g, '电动机', dx + 52, dy + 38, { align: 'center', size: 12 });
    K.box(g, dx - 40, dy - 4, 8, bank - dy - 8, steelD(), 2, { noObs: true }); K.box(g, dx + 20, dy - 4, 8, bank - dy - 8, steelD(), 2, { noObs: true });
    g.save(); const dg = g.createLinearGradient(0, dy - Rr, 0, dy + Rr); dg.addColorStop(0, K.mix(steel(), .4)); dg.addColorStop(.5, steel()); dg.addColorStop(1, K.mix(steel(), -.35)); g.fillStyle = dg; K.rr(g, dx - 34, dy - Rr, 56, 2 * Rr, 6); g.fill();
    g.strokeStyle = Pl.dark ? '#d9cfb8' : '#7a6849'; g.lineWidth = 1.4; for (let i = 0; i < 9; i++) { const yy = dy - Rr + 4 + i * 5.2; g.beginPath(); g.moveTo(dx - 32, yy); g.lineTo(dx + 20, yy + 2); g.stroke(); } g.restore();
    const ang = s.phi * B3.r / Rr; g.save(); g.fillStyle = Pl.red; const mk = dy + Math.sin(-ang) * Rr * .8; if (Math.cos(ang) > 0) { g.beginPath(); g.arc(dx - 6, mk, 2.5, 0, Math.PI * 2); g.fill(); } g.restore();
    K.obsRect(g, dx - 48, dy - Rr - 4, 124, bank - dy + Rr + 4, .6);
    // 船（船头系绳点）
    const x = s.x, L = 170, deck = by - 2;
    g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; g.shadowOffsetY = 3; const hg = g.createLinearGradient(0, deck, 0, wy + 16); hg.addColorStop(0, K.mix(Pl.orange, .2)); hg.addColorStop(1, K.mix(Pl.orange, -.35)); g.fillStyle = hg;
    g.beginPath(); g.moveTo(x + 8, deck); g.lineTo(x - L, deck); g.lineTo(x - L + 26, wy + 16); g.lineTo(x - 18, wy + 16); g.closePath(); g.fill(); g.restore();
    K.box(g, x - L + 30, deck - 26, 70, 26, Pl.dark ? '#c9cfd8' : '#eef1f4', 4, { noObs: true }); K.dot(g, x, by, Pl.fg, 4);
    K.obsRect(g, x - L, deck - 26, L + 10, wy + 16 - deck + 26, .5);
    // 绳：船头 → 切点 → 绕轮 → 顶点 → 卷筒顶部
    const ropePts = s.rp.pts.slice(0, -1).concat([[dx - 6, drumTop]]);
    pulleyWheel(g, C[0], C[1], r, s.phi);
    K.rope(g, ropePts, { w: 2.4 }); bolt(g, C[0], C[1]);
    return { x, y: by };
  }
  function drawCar3(g, s, D) {
    const Pl = PAL, { C, r, gy, hookY, bw, bh } = C3;
    K.ground(g, 0, LW, gy);
    // 高架：立柱 + 横梁 + 叉形吊架
    K.box(g, C[0] - 120, C[1] - 70, 12, gy - C[1] + 70, steel(), 2, { noObs: true }); K.box(g, C[0] - 120, C[1] - 74, 136, 12, steel(), 3, { noObs: true });
    K.box(g, C[0] - 140, gy - 10, 52, 10, steelD(), 2, { noObs: true }); K.line(g, [[C[0] - 108, C[1] - 40], [C[0] - 70, C[1] - 62]], steel(), 5);
    K.box(g, C[0] - 4, C[1] - 64, 8, 48, steelD(), 2, { noObs: true }); fork(g, C[0], C[1], r);
    // 物块（离地上升）
    const yb = gy - bh - s.rise, bxL = C[0] - r - bw / 2;
    Q.block(g, bxL + bw / 2, yb + bh, { s: bw / 8, w: 8, h: bh / (bw / 8), hooks: 'none' }); K.text(g, '$m$', bxL + bw / 2, yb + bh / 2, { size: 17, align: 'center', color: '#3b2a14', bold: true, noObs: true });   // 统一器材库木块
    // 小车
    const xc = s.xc, cw = 110, ch = 44;
    K.box(g, xc, gy - 18 - ch, cw, ch, Pl.orange, 7);
    [xc + 24, xc + cw - 24].forEach(x => { K.ball(g, x, gy - 14, 14, '#2b2f35', { flat: true }); K.dot(g, x, gy - 14, Pl.metal, 4.5); });
    K.dot(g, xc, hookY, Pl.fg, 3.5);
    // 绳：物块 → 左切点 → 绕轮 → 右切点 → 车钩
    const pts = [[C[0] - r, yb]].concat(s.rp.pts.slice(1));
    pulleyWheel(g, C[0], C[1], r, s.phi);
    K.rope(g, pts, { w: 2.4 }); bolt(g, C[0], C[1]);
    return { xc, yb, bxL };
  }
  const s3 = {
    id: 'shengla', name: '绳拉船与关联速度', size: SZ,
    setup(side) {
      S3.last = ''; S3.rev = false;
      const c = K.card(side, '情景');
      K.seg(c, { opts: [['boat', '卷扬机匀速收绳拉船'], ['car', '小车匀速拉绳提物']], value: S3.mode, on: v => { S3.mode = v; S3.P.reset(); S3.P.ticks(); S3.last = ''; S3.rev = false; } }).el.querySelector('.seg').classList.add('wrap');
      K.slider(c, { label: '匀速运动的速度 $v$', min: .5, max: 2, step: .5, value: S3.v, dec: 1, unit: UV, on: v => { S3.v = v; S3.P.reset(); S3.P.ticks(); S3.last = ''; } });
      S3.D = K.disp(c, [['dec', '速度分解', false], ['wrong', '典型错误', false], ['vt', '$v$–$t$ 图', false], ['num', '数值', false], ['pred', '先预测', false]], { on: () => { S3.last = ''; S3.rev = false; } });
      S3.btnRev = K.btns(c, [['揭晓', () => { S3.rev = true; S3.last = ''; }, { primary: true }]])[0]; S3.btnRev.hidden = true;
      K.html(c, '<p class="note">也可以左右拖动船（或小车）。滑轮按 $ω = @f{v_{绳}}{r}$ 转动，看轮上的红点。</p>');
      S3.st = K.status(side);
      S3.P = K.player(c, { T: tEnd3, stages: () => [], speed: 1 });
      const f = K.fold(side, '方法');
      K.list(f, ['找<b>实际运动</b>的速度——它就是合速度（船、车的速度沿水平方向）。', '把合速度分解为<b>沿绳</b>和<b>垂直于绳</b>两个分速度。', '同一根绳上各点沿绳方向的分速度大小相等（绳不可伸长）。', '<span class="key">常见错误</span>：把绳速当作合速度去分解，得出 $v_{船} = v@r{cos} θ$。'], true);
      s3Status();
    },
    step(dt) { if (!S3.drag) S3.P && S3.P.tick(dt); s3Status(); },
    draw(g) {
      const Pl = PAL, t = S3.P ? S3.P.t : 0, s = st3(t), D = S3.D || {}, hide = D.pred && !S3.rev && t <= 1e-9, deg = s.th / D2R;
      const k = 60;                                                                                     // 像素 / (m/s)
      if (S3.mode === 'boat') {
        const p = drawBoat3(g, s, D, hide), u = [Math.cos(s.th), -Math.sin(s.th)], n = [-Math.sin(s.th), -Math.cos(s.th)];
        K.line(g, [[p.x, p.y], [p.x + 90, p.y]], Pl.faint, 1, [3, 4]); angleMark(g, p.x, p.y, 0, s.th, 40, Pl.purple, D.num ? `$θ = ${nf(deg, 1)}°$` : '$θ$');
        const [dx, dy] = B3.drum; if (D.dec) vec(g, (B3.C[0] + dx) / 2 - 40, B3.C[1] - B3.r - 26, 60, 0, D.num ? `$v = ${nf(S3.v)} ${UV}$` : '$v$');
        if (D.dec && !hide) {
          const V = s.vb * k, al = s.vb * Math.cos(s.th) * k, pe = s.vb * Math.sin(s.th) * k;
          para(g, p.x, p.y, [u[0] * al, u[1] * al], [-n[0] * pe, -n[1] * pe]);
          vec(g, p.x, p.y, u[0] * al, u[1] * al, D.num ? `$v_{绳} = ${nf(S3.v)} ${UV}$` : '$v_{绳}$', { dash: true });
          vec(g, p.x, p.y, -n[0] * pe, -n[1] * pe, '$v_{⊥}$', { dash: true });
          vec(g, p.x, p.y, V, 0, D.num ? `$v_{船} = ${nf(s.vb)} ${UV}$` : '$v_{船}$', { prio: 1 });
        }
        if (D.wrong) wrongBox(g, p.x, p.y, s, k, 'boat');
        if (S3.hov || S3.drag) K.text(g, '⇆ 拖动船', p.x - 85, B3.by - 50, { size: 13.5, align: 'center', noObs: true });
      } else {
        const p = drawCar3(g, s, D), hk = [p.xc, C3.hookY], u = [-Math.cos(s.th), -Math.sin(s.th)], n = [Math.sin(s.th), -Math.cos(s.th)];
        K.line(g, [hk, [hk[0] - 90, hk[1]]], Pl.faint, 1, [3, 4]); angleMark(g, hk[0], hk[1], Math.PI - s.th, Math.PI, 40, Pl.purple, D.num ? `$θ = ${nf(deg, 1)}°$` : '$θ$');
        if (D.dec && !hide) {
          const V = S3.v * k, al = S3.v * Math.cos(s.th) * k, pe = S3.v * Math.sin(s.th) * k;
          para(g, hk[0], hk[1], [-u[0] * al, -u[1] * al], [n[0] * pe, n[1] * pe]);
          vec(g, hk[0], hk[1], -u[0] * al, -u[1] * al, D.num ? `$v_{绳} = ${nf(s.vb)} ${UV}$` : '$v_{绳}$', { dash: true });
          vec(g, hk[0], hk[1], n[0] * pe, n[1] * pe, '$v_{⊥}$', { dash: true });
          vec(g, hk[0] + 110, hk[1] - 22, V, 0, D.num ? `$v = ${nf(S3.v)} ${UV}$` : '$v$', { prio: 1 });
          vec(g, p.bxL - 30, p.yb + C3.bh, 0, -s.vb * k, D.num ? `$v_{物} = ${nf(s.vb)} ${UV}$` : '$v_{物}$', { prio: 1 });
        }
        if (D.wrong) wrongBox(g, hk[0], hk[1], s, k, 'car');
        if (S3.hov || S3.drag) K.text(g, '⇆ 拖动小车', p.xc + 55, C3.gy - 90, { size: 13.5, align: 'center', noObs: true });
      }
      // 公式与图像
      const fx = S3.mode === 'boat' ? 20 : 470, fy = 64;
      if (!hide) K.text(g, S3.mode === 'boat' ? `$v_{船} = @f{v}{@r{cos} θ}${D.num ? ` = @f{${nf(S3.v)}}{${nf(Math.cos(s.th), 3)}} ${UV} = ${nf(s.vb)} ${UV}` : ''}$` : `$v_{物} = v@r{cos} θ${D.num ? ` = ${nf(S3.v)} × ${nf(Math.cos(s.th), 3)} ${UV} = ${nf(s.vb)} ${UV}` : ''}$`, fx, fy, { size: 20, noObs: true });
      tag(g, S3.mode === 'boat' ? '卷扬机匀速收绳拉船' : '小车匀速拉绳提物', 16, 24);
      if (D.vt) {
        const bx = S3.mode === 'boat' ? { x: 20, y: 90, w: 380, h: 200 } : { x: 560, y: D.wrong ? 316 : 100, w: 384, h: 200 }; panel(g, bx.x, bx.y, bx.w, bx.h);
        const T = tEnd3(), vmax = S3.mode === 'boat' ? stBoat(T).vb * 1.12 : S3.v * 1.15;
        const ax = K.axes(g, { x: bx.x + 50, y: bx.y + 26, w: bx.w - 80, h: bx.h - 60, x1: T, y1: vmax, xl: '$t/@r{s}$', yl: S3.mode === 'boat' ? '$v_{船}/(@r{m·s^{−1}})$' : '$v_{物}/(@r{m·s^{−1}})$' });
        const pts = []; for (let i = 0; i <= 120; i++) { const tt = T * i / 120; if (tt > t) break; pts.push([ax.X(tt), ax.Y(st3(tt).vb)]); } pts.push([ax.X(t), ax.Y(s.vb)]);
        K.line(g, [[ax.X(0), ax.Y(S3.v)], [ax.X(T), ax.Y(S3.v)]], Pl.faint, 1.3, [5, 4]); K.label(g, '$v$', ax.X(T), ax.Y(S3.v), { col: Pl.muted, size: 14, dir: [1, 0] });
        K.line(g, pts, Pl.cyan, 3); K.dot(g, ax.X(t), ax.Y(s.vb), Pl.cyan, 5, Pl.surface);
      }
    },
    hitObj(p) { const s = st3(S3.P ? S3.P.t : 0); if (S3.mode === 'boat') return p.x > s.x - 170 && p.x < s.x + 10 && p.y > B3.by - 30 && p.y < B3.wy + 18; return p.x > s.xc && p.x < s.xc + 110 && p.y > C3.gy - 64 && p.y < C3.gy; },
    down(p) { if (!this.hitObj(p)) return false; const s = st3(S3.P.t); S3.drag = { dx: p.x - (S3.mode === 'boat' ? s.x : s.xc) }; S3.P.pause(); S3.rev = true; return true; },
    move(p) {
      if (!S3.drag) return; const x = p.x - S3.drag.dx;
      if (S3.mode === 'boat') { const xx = K.clamp(x, B3.x0, B3.xmin); S3.P.seek((Lboat(B3.x0) - Lboat(xx)) / (S3.v * PXM3)); }
      else { const xx = K.clamp(x, C3.x0, C3.x1); S3.P.seek((xx - C3.x0) / (S3.v * PXM3)); }
    },
    up() { S3.drag = false; S3.last = ''; },
    hover(p) { S3.hov = this.hitObj(p); return S3.hov; },
    leave() { S3.hov = false; S3.drag = false; }
  };
  /* 典型错误：把绳速当作合速度去分解（打叉） */
  function wrongBox(g, x, y, s, k, mode) {
    const Pl = PAL, bx = mode === 'boat' ? { x: 20, y: 300, w: 360, h: 128 } : { x: 560, y: 178, w: 384, h: 128 };
    panel(g, bx.x, bx.y, bx.w, bx.h, '典型错误 ✗');
    const th = s.th, sgn = mode === 'boat' ? 1 : -1, ox = mode === 'boat' ? bx.x + 40 : bx.x + 120, oy = bx.y + 104;
    const V = (mode === 'boat' ? S3.v : S3.v / Math.cos(th)) * k * .8;                 // 被当成“合速度”的绳速
    K.arrow(g, ox, oy, ox + sgn * Math.cos(th) * V, oy - Math.sin(th) * V, Pl.red, { w: 2.8, head: 12, noObs: true });
    K.arrow(g, ox, oy, ox + sgn * Math.cos(th) * Math.cos(th) * V, oy, Pl.red, { w: 2.2, head: 10, dash: [6, 4], noObs: true });
    const tx = mode === 'boat' ? bx.x + 130 : bx.x + 150;
    K.text(g, mode === 'boat' ? '把绳速 $v$ 当合速度分解 ⇒ $v_{船} = v@r{cos} θ$' : '把绳速当合速度分解 ⇒ $v = v_{绳}@r{cos} θ$', tx, bx.y + 54, { size: 15, color: Pl.red, noObs: true });
    K.text(g, '错：实际运动（水平）才是合速度', tx, bx.y + 92, { size: 15, bold: true, noObs: true });
    K.text(g, '✗', mode === 'boat' ? bx.x + 92 : bx.x + 40, bx.y + 50, { size: 28, color: Pl.red, bold: true, noObs: true });
  }

  /* =====================================================================
     环节 4：杆端关联速度
     ===================================================================== */
  const S4 = { th: 60, vB: 1, L: 5, P: null, D: null, st: null, last: '', drag: false, hov: false, th0: 60 };
  const TH4MIN = 15, TH4MAX = 75;
  const thAt = t => { const x = S4.L * Math.cos(S4.th0 * D2R) + S4.vB * t; return Math.acos(Math.min(Math.cos(TH4MIN * D2R), x / S4.L)) / D2R; };
  const tEnd4 = () => (S4.L * Math.cos(TH4MIN * D2R) - S4.L * Math.cos(S4.th0 * D2R)) / S4.vB;
  function geo4(th) { const sc = 70, O = [170, 520], t = th * D2R; return { sc, O, A: [O[0], O[1] - S4.L * Math.sin(t) * sc], B: [O[0] + S4.L * Math.cos(t) * sc, O[1]] }; }
  function s4Status() {
    if (!S4.st) return;
    const th = S4.cur, t = th * D2R, vA = S4.vB / Math.tan(t), D = S4.D || {}, hide = D.pred && !S4.rev;
    let h = S4.drag ? `正在拖动 $B$ 端：它只能沿地面水平移动，$θ = ${nf(th, 0)}°$。` : `杆与地面夹角 $θ = ${nf(th, 1)}°$，$B$ 端以 $v_B = ${nf(S4.vB)} ${UV}$ 向右滑动。`, k = '';
    if (hide) h += '<b>先判断</b>：$A$ 端下滑的速度比 $v_B$ 大还是小？之后怎样变？';
    else { h += `杆不可伸长，两端沿杆方向的分速度相等：$v_A@r{sin} θ = v_B@r{cos} θ$，$v_A = @f{v_B}{@r{tan} θ} = ${nf(vA)} ${UV}$。`; k = th > 45 ? '$θ > 45°$：$v_A < v_B$；$B$ 端匀速右滑时 $θ$ 减小，$v_A$ 增大' : th < 45 ? '$θ < 45°$：$v_A > v_B$；$θ → 0$ 时 $v_A$ 越来越大' : '$θ = 45°$：$v_A = v_B$'; }
    const sig = h + k; if (sig !== S4.last) { S4.st(h, k); S4.last = sig; }
    if (S4.btnRev) S4.btnRev.hidden = !D.pred;
  }
  const s4 = {
    id: 'ganduan', name: '杆端关联速度', size: SZ,
    setup(side) {
      S4.last = ''; S4.rev = false;
      const c = K.card(side, '情景');
      K.html(c, '<p>长为 $L$ 的轻杆 $AB$，$A$ 端靠在竖直墙上，$B$ 端在水平地面上，$B$ 端以 $v_B$ 向右匀速滑动。</p>');
      S4.sl = K.slider(c, { label: '初始夹角 $θ_0$', min: 30, max: 75, step: 1, value: S4.th0, unit: '°', on: v => { S4.th0 = v; S4.P.reset(); S4.P.ticks(); S4.last = ''; } });
      critUI(S4.sl, 30, 75, v => { S4.th0 = v; S4.sl.set(v); S4.P.reset(); S4.P.ticks(); S4.last = ''; })([{ v: 45, lab: '$θ = 45°$ $v_A = v_B$', tip: '大于 45°：v_A < v_B；小于：v_A > v_B' }]);
      K.slider(c, { label: '$B$ 端速度 $v_B$', min: .5, max: 2, step: .5, value: S4.vB, dec: 1, unit: UV, on: v => { S4.vB = v; S4.P.reset(); S4.P.ticks(); S4.last = ''; } });
      S4.D = K.disp(c, [['v', '速度 $v_A$、$v_B$', false], ['dec', '速度分解', false], ['ic', '瞬时转动中心（拓展）', false], ['num', '数值', false], ['pred', '先判断', false]], { on: () => { S4.last = ''; S4.rev = false; } });
      S4.btnRev = K.btns(c, [['揭晓', () => { S4.rev = true; S4.last = ''; }, { primary: true }]])[0]; S4.btnRev.hidden = true;
      S4.st = K.status(side);
      S4.P = K.player(c, { T: tEnd4, stages: () => { const t45 = (S4.L * Math.cos(45 * D2R) - S4.L * Math.cos(S4.th0 * D2R)) / S4.vB; return t45 > 0 ? [t45] : []; }, speed: .5 });
      const f = K.fold(side, '本节要点');
      K.list(f, ['可以左右拖动 $B$ 端（吸附到 $1°$）；播放时 $B$ 端匀速右滑。', '杆端的实际速度（沿墙、沿地面）是合速度。', '杆不可伸长：两端<b>沿杆方向</b>的分速度相等。', '$v_A@r{sin} θ = v_B@r{cos} θ$ ⇒ $v_A = @f{v_B}{@r{tan} θ}$。', '垂直于杆的分速度使杆转动（拓展：两端速度的垂线交点是瞬时转动中心）。'], true);
      S4.cur = S4.th0; s4Status();
    },
    step(dt) { if (!S4.drag) S4.P && S4.P.tick(dt); S4.cur = S4.drag ? S4.cur : thAt(S4.P ? S4.P.t : 0); s4Status(); },
    draw(g) {
      const Pl = PAL, th = S4.cur, t = th * D2R, D = S4.D || {}, hide = D.pred && !S4.rev, G4 = this.g4 = geo4(th), { O, A, B, sc } = G4;
      K.ground(g, O[0] - 6, 900, O[1]);
      g.save(); g.fillStyle = Pl.dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)'; g.fillRect(O[0] - 26, 60, 26, O[1] - 60); g.restore();
      K.line(g, [[O[0], 60], [O[0], O[1]]], Pl.fg, 2.6);
      g.save(); g.strokeStyle = K.alpha(Pl.fg, .35); g.lineWidth = 1; for (let y = 70; y < O[1]; y += 12) { g.beginPath(); g.moveTo(O[0] - 24, y + 10); g.lineTo(O[0] - 2, y); g.stroke(); } g.restore();
      // 杆（木质）与两端滑块
      g.save(); g.lineCap = 'round'; g.strokeStyle = K.mix(Pl.wood, -.3); g.lineWidth = 11; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); g.strokeStyle = Pl.wood; g.lineWidth = 8; g.stroke(); g.restore();
      K.obsSeg(g, A[0], A[1], B[0], B[1], 10);
      K.ball(g, A[0] + 9, A[1], 10, Pl.orange); K.ball(g, B[0], B[1] - 10, 10, Pl.orange);
      K.label(g, '$A$', A[0] + 9, A[1], { col: Pl.fg, size: 19, dir: [1, -1] }); K.label(g, '$B$', B[0], B[1] - 10, { col: Pl.fg, size: 19, dir: [1, -1] });
      angleMark(g, B[0], B[1], Math.PI - t, Math.PI, 44, Pl.purple, D.num ? `$θ = ${nf(th, 0)}°$` : '$θ$');
      const vA = S4.vB / Math.tan(t), k = 90 / S4.vB, cap = Math.min(1, 230 / Math.max(1, vA * k));
      const e = [(A[0] - B[0]) / (S4.L * sc), (A[1] - B[1]) / (S4.L * sc)];
      if (D.v && !hide) {
        vec(g, B[0], B[1] - 10, S4.vB * k, 0, D.num ? `$v_B = ${nf(S4.vB)} ${UV}$` : '$v_B$', { prio: 1 });
        vec(g, A[0] + 9, A[1], 0, vA * k * cap, D.num ? `$v_A = ${nf(vA)} ${UV}$` : '$v_A$', { prio: 1 });
        if (cap < 1) note(g, '$v_A$ 箭头已按比例缩短', A[0] + 30, A[1] + vA * k * cap + 14, { size: 12.5 });
      } else if (D.v) vec(g, B[0], B[1] - 10, S4.vB * k, 0, '$v_B$', { prio: 1 });
      if (D.dec && !hide) {
        const bAl = S4.vB * Math.cos(t) * k, bPe = S4.vB * Math.sin(t) * k, eB = [Math.cos(t), Math.sin(t)], nB = [Math.sin(t), -Math.cos(t)];
        para(g, B[0], B[1] - 10, [eB[0] * bAl, eB[1] * bAl], [nB[0] * bPe, nB[1] * bPe]);
        vec(g, B[0], B[1] - 10, eB[0] * bAl, eB[1] * bAl, '$v_{B∥}$', { dash: true });
        vec(g, B[0], B[1] - 10, nB[0] * bPe, nB[1] * bPe, '$v_{B⊥}$', { dash: true });
        const aAl = vA * Math.sin(t) * k * cap, aPe = vA * Math.cos(t) * k * cap, nA = [-Math.sin(t), Math.cos(t)];
        para(g, A[0] + 9, A[1], [eB[0] * aAl, eB[1] * aAl], [nA[0] * aPe, nA[1] * aPe]);
        vec(g, A[0] + 9, A[1], eB[0] * aAl, eB[1] * aAl, '$v_{A∥}$', { dash: true });
        vec(g, A[0] + 9, A[1], nA[0] * aPe, nA[1] * aPe, '$v_{A⊥}$', { dash: true });
        K.text(g, '沿杆分速度相等：$v_A@r{sin} θ = v_B@r{cos} θ$', 560, 110, { size: 19, bold: true, noObs: true });
        K.text(g, `$v_A = @f{v_B}{@r{tan} θ}${D.num ? ` = ${nf(vA)} ${UV}` : ''}$`, 560, 160, { size: 19, noObs: true });
      }
      if (D.ic && !hide) { const I = [B[0], A[1]]; K.line(g, [[A[0], A[1]], I], Pl.gold, 1.4, [5, 4]); K.line(g, [[B[0], B[1]], I], Pl.gold, 1.4, [5, 4]); K.dot(g, I[0], I[1], Pl.gold, 5.5, Pl.surface); K.label(g, '瞬时转动中心 $P$', I[0], I[1], { col: Pl.gold, size: 15, dir: [1, -1] }); note(g, '$v_A = ω · PA$，$v_B = ω · PB$ ⇒ $@f{v_A}{v_B} = @f{PA}{PB} = @f{1}{@r{tan} θ}$', 560, 210, { size: 15 }); }
      tag(g, `$θ = ${nf(th, 1)}°$`, 16, 24);
      if (S4.P && S4.P.speed < 1) note(g, `慢放：播放速度 $${S4.P.speed}×$`, LW - 16, 24, { align: 'right', size: 13 });
      if (S4.hov || S4.drag) K.text(g, '⇆ 拖动 $B$ 端', B[0], B[1] + 34, { size: 13.5, align: 'center', noObs: true });
    },
    hit(p) { const G4 = this.g4; return G4 && Math.hypot(p.x - G4.B[0], p.y - (G4.B[1] - 10)) < 24; },
    down(p) { if (!this.hit(p)) return false; S4.drag = true; S4.P.pause(); return true; },
    move(p) { if (!S4.drag) return; const G4 = this.g4, x = (p.x - G4.O[0]) / G4.sc; S4.cur = K.clamp(Math.round(Math.acos(K.clamp(x / S4.L, -1, 1)) / D2R), TH4MIN, TH4MAX); },
    up() { S4.drag = false; S4.last = ''; },
    hover(p) { S4.hov = this.hit(p); return S4.hov; },
    leave() { S4.hov = false; S4.drag = false; }
  };

  /* =====================================================================
     环节 5：分层练习
     ===================================================================== */
  function choice(q, items) { const it = shuffle(items.slice()); return { q, kind: 'choice', opts: it.map(x => x[0]), a: it.findIndex(x => x[1]), why: it.map(x => x[2]) }; }
  const ANG = { 30: ['@f{1}{2}', '@f{@s{3}}{2}', .5, Math.sqrt(3) / 2], 37: ['0.6', '0.8', .6, .8], 45: ['@f{@s{2}}{2}', '@f{@s{2}}{2}', Math.SQRT1_2, Math.SQRT1_2], 53: ['0.8', '0.6', .8, .6], 60: ['@f{@s{3}}{2}', '@f{1}{2}', Math.sqrt(3) / 2, .5] };
  const trig = th => th === 37 || th === 53 ? `（$@r{sin} ${th}° = ${ANG[th][0]}$，$@r{cos} ${th}° = ${ANG[th][1]}$）` : '';
  // —— 基础 ——
  function qMinT() {
    let d, vb, vw; for (let k = 0; k < 100; k++) { vb = one([2, 3, 4, 5]); vw = one([1, 2, 3, 4, 5].filter(x => x !== vb)); d = one([60, 80, 90, 100, 120, 150, 180, 200]); if (Number.isInteger(d / vb)) break; }
    const t = d / vb, x = vw * t, o = { d, vw, vb, th: 90 };
    return { tag: '基础 · 最短时间渡河', stem: `河宽 ${hl(`$d = ${d} @r{m}$`)}，水流速度 ${hl(`$v_{水} = ${vw} ${UV}$`)}，船在静水中的速度 ${hl(`$v_{船} = ${vb} ${UV}$`)}。要使船以<b>最短时间</b>渡河：`,
      parts: [choice('船头应', [['垂直河岸', true, '垂直河岸的分速度最大，时间最短。'], ['偏向上游，使合速度垂直河岸', false, '那是位移最短的方案，时间不是最短。'], ['偏向下游', false, '垂直河岸的分速度变小，时间变长。']]), { q: '最短时间 =', kind: 'num', a: t, tol: .02, unit: '$@r{s}$' }, { q: '到达对岸时偏离正对岸（沿河岸）的距离 =', kind: 'num', a: x, tol: .02, unit: '$@r{m}$' }],
      hints: ['分运动独立：渡河时间只由垂直河岸的分速度决定。', '沿河岸方向只有水速：$x = v_{水}t$。'], sol: [`$t_{@r{min}} = @f{d}{v_{船}} = @f{${d}}{${vb}} @r{s} = @k{${nf(t)} @r{s}}$，与水速无关。`, `$x = v_{水}t = @k{${nf(x)} @r{m}}$（向下游）。`], data: { fig: 'river', o } };
  }
  function qConcept() {
    const bank = [
      ['船头始终垂直河岸渡河，若行至河中央时水流速度突然增大，则渡河时间', ['不变', '变长', '变短', '无法确定'], '分运动具有独立性，渡河时间只由垂直河岸的分速度和河宽决定。', ['水速只影响沿河岸方向的运动。', '水速增大只会使靠岸点更偏下游。', '水速与渡河时间无关。']],
      ['两个互成角度的匀速直线运动的合运动', ['一定是匀速直线运动', '一定是曲线运动', '可能是曲线运动', '一定是匀变速直线运动'], '合加速度为零，合运动是匀速直线运动。', ['合加速度为零，不可能做曲线运动。', '合加速度为零，不可能做曲线运动。', '加速度为零，不是匀变速运动。']],
      ['一个匀速直线运动与一个初速度为零的匀加速直线运动（二者不共线）的合运动', ['一定是匀变速曲线运动', '一定是匀速直线运动', '可能是直线运动', '一定是变加速曲线运动'], '合加速度恒定且与合初速度不共线：匀变速曲线运动（如蜡块实验、平抛运动）。', ['合加速度不为零。', '合初速度与合加速度不共线，不可能是直线。', '合加速度恒定，是匀变速运动。']],
      ['两个初速度都为零的匀加速直线运动（互成角度）的合运动', ['一定是匀加速直线运动', '一定是曲线运动', '可能是曲线运动', '一定是匀速直线运动'], '初速度为零，沿恒定的合加速度方向做匀加速直线运动。', ['初速度为零时沿合加速度方向运动，是直线。', '初速度为零、合加速度恒定，不可能是曲线。', '合加速度不为零。']],
      ['关于合运动与分运动，下列说法正确的是', ['合运动与分运动经历的时间相等', '合速度一定大于分速度', '合运动的方向就是物体实际运动的方向，分运动不是实际运动', '两个分运动相互影响'], '等时性：合运动与分运动同时开始、同时结束。', ['合速度可以小于分速度（夹角大于 $90°$ 时）。', '物体实际运动是合运动，但每个分运动同样“在进行”，它们都是真实效果的分解。', '分运动具有独立性，互不影响。']]];
    const [s, op, ex, whys] = bag('cc', bank);
    return { tag: '基础 · 合运动的性质', stem: hl(s), parts: [choice('', op.map((t, i) => [t, i === 0, i === 0 ? ex : whys[i - 1]]))], hints: ['看合加速度与合初速度是否共线；分运动等时、独立。'], sol: [ex], data: { fig: 'text', s, ans: op[0] } };
  }
  function qWax() {
    const [vx, vy, v] = one([[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 6, 10], [9, 12, 15], [4, 3, 5]]), H = one([60, 80, 90, 100, 120].filter(h => Number.isInteger(h / vy * 10)));
    const t = H / vy, x = vx * t;
    return { tag: '基础 · 蜡块的合运动', stem: `玻璃管中的红蜡块以 ${hl(`$v_y = ${vy} @r{cm/s}$`)} 匀速上升，同时玻璃管以 ${hl(`$v_x = ${vx} @r{cm/s}$`)} 水平向右匀速移动，管长 ${hl(`$H = ${H} @r{cm}$`)}。`,
      parts: [{ q: '蜡块合速度的大小 =', kind: 'num', a: v, tol: .02, unit: '$@r{cm/s}$' }, { q: '蜡块从管底到管顶，玻璃管水平移动的距离 =', kind: 'num', a: x, tol: .02, unit: '$@r{cm}$' }, choice('蜡块的轨迹是', [['直线', true, '两个匀速直线运动的合运动是匀速直线运动。'], ['抛物线', false, '水平方向匀速，没有加速度，不是抛物线。'], ['圆弧', false, '合速度方向不变，不是曲线。']])],
      hints: ['$v = @s{v_x^2 + v_y^2}$。', '等时性：$t = @f{H}{v_y}$，$x = v_x t$。'], sol: [`$v = @s{${vx}^2 + ${vy}^2} @r{cm/s} = @k{${v} @r{cm/s}}$`, `$t = @f{H}{v_y} = ${nf(t)} @r{s}$，$x = v_x t = @k{${nf(x)} @r{cm}}$；轨迹是直线。`], data: { fig: 'wax', vx, vy, H } };
  }
  function qAnyHead() {
    for (let k = 0; k < 400; k++) {
      const th = one([37, 53, 60, 30]), vb = one([2, 4, 5, 10]), vw = one([1, 2, 3, 4]), d = one([60, 80, 100, 120, 150, 200]);
      const s = ANG[th][2], c = ANG[th][3], t = d / (vb * s), x = (vw - vb * c) * t;
      if (!Number.isInteger(t * 10) || Math.abs(x * 10 - Math.round(x * 10)) > 1e-6 || t > 200) continue;
      const o = { d, vw, vb, th: Math.atan2(s, c) / D2R };
      return { tag: '基础 · 船头斜向渡河', stem: `河宽 ${hl(`$d = ${d} @r{m}$`)}，水速 ${hl(`$v_{水} = ${vw} ${UV}$`)}，船在静水中的速度 ${hl(`$v_{船} = ${vb} ${UV}$`)}，船头指向上游、与河岸成 ${hl(`$θ = ${th}°$`)}。${trig(th)}`,
        parts: [{ q: '渡河时间 =', kind: 'num', a: t, tol: .02, unit: '$@r{s}$' }, choice('船靠岸的位置在', [[Math.abs(x) < 1e-9 ? '正对岸' : x > 0 ? '正对岸的下游' : '正对岸的上游', true, `沿河岸的分速度 $v_{水} − v_{船}@r{cos} θ = ${nf(vw - vb * c)} ${UV}$。`], [x > 0 ? '正对岸的上游' : '正对岸的下游', false, '比较 $v_{水}$ 与 $v_{船}@r{cos} θ$ 的大小。'], [Math.abs(x) < 1e-9 ? '正对岸的下游' : '正对岸', false, '沿河岸的分速度不为零。']])],
        hints: ['垂直河岸：$v_{船}@r{sin} θ$；沿河岸：$v_{水} − v_{船}@r{cos} θ$。'], sol: [`$t = @f{d}{v_{船}@r{sin} θ} = @k{${nf(t)} @r{s}}$`, `沿河岸位移 $x = (v_{水} − v_{船}@r{cos} θ)t = ${nf(x)} @r{m}$。`], data: { fig: 'river', o } };
    }
  }
  // —— 提高 ——
  function qMinX1() {
    const [vw, vb] = one([[3, 5], [1.5, 2.5], [6, 10], [4, 5], [2.4, 4], [8, 10], [1.2, 2]]), vh = Math.sqrt(vb * vb - vw * vw);
    let d = one([60, 80, 120, 160, 240]); for (const dd of [60, 80, 120, 160, 240, 90, 100, 200]) if (Number.isInteger(dd / vh * 10 + 1e-9) || Math.abs(dd / vh * 10 - Math.round(dd / vh * 10)) < 1e-6) { d = dd; break; }
    const th = Math.acos(vw / vb) / D2R, t = d / vh, o = { d, vw, vb, th };
    const hint = Math.abs(vw / vb - .6) < 1e-9 || Math.abs(vw / vb - .8) < 1e-9 ? '（$@r{sin} 37° = 0.6$，$@r{cos} 37° = 0.8$）' : '';
    return { tag: '提高 · 最短位移（$v_{船} > v_{水}$）', stem: `河宽 ${hl(`$d = ${d} @r{m}$`)}，水速 ${hl(`$v_{水} = ${nf(vw)} ${UV}$`)}，船在静水中的速度 ${hl(`$v_{船} = ${nf(vb)} ${UV}$`)}。要使船<b>渡河位移最短</b>：${hint}`,
      parts: [{ q: '船头与上游河岸的夹角 $θ$ =', kind: 'num', a: th, tol: .01, dec: 1, unit: '$°$' }, { q: '渡河时间 =', kind: 'num', a: t, tol: .02, unit: '$@r{s}$' }],
      hints: ['$v_{船} > v_{水}$：能到达正对岸，合速度垂直河岸。', '矢量三角形：$@r{cos} θ = @f{v_{水}}{v_{船}}$，$v_{合} = @s{v_{船}^2 − v_{水}^2}$。'],
      sol: [`$@r{cos} θ = @f{v_{水}}{v_{船}} = ${nf(vw / vb)}$，$θ = @k{${nf(th, 1)}°}$`, `$v_{合} = @s{v_{船}^2 − v_{水}^2} = ${nf(vh)} ${UV}$，$t = @f{d}{v_{合}} = @k{${nf(t)} @r{s}}$`], data: { fig: 'river', o } };
  }
  function qRope() {
    const th = one([37, 53, 60, 37, 53, 30, 45]), v = one([1, 2, 3, 4, 5, 6]), c = ANG[th][3], ans = v / c;
    return { tag: '提高 · 绳拉船的关联速度', stem: `如图，岸上的卷扬机以 ${hl(`$v = ${v} ${UV}$`)} 匀速收绳，绳跨过岸边的定滑轮拉船。当绳与水平方向的夹角 ${hl(`$θ = ${th}°$`)} 时：${trig(th)}`,
      parts: [{ q: '船的速度大小 =', kind: 'num', a: ans, tol: .02, unit: `$${UV}$` }, choice('船靠岸的过程中', [['船做加速运动', true, '$θ$ 增大，$@r{cos} θ$ 减小，$v_{船} = @f{v}{@r{cos} θ}$ 增大。'], ['船做匀速运动', false, '$@r{cos} θ$ 在变，船速在变。'], ['船做减速运动', false, '误用了 $v_{船} = v@r{cos} θ$。']])],
      hints: ['船的实际速度（水平）是合速度。', '分解为沿绳和垂直于绳：$v_{船}@r{cos} θ = v$。'], sol: [`$v_{船} = @f{v}{@r{cos} ${th}°} = @k{${nf(ans)} ${UV}}$。不能写成 $v@r{cos} θ$（那是把绳速当合速度分解了）。`], data: { fig: 'rope', mode: 'boat', th, v } };
  }
  function qCarLift() {
    const th = one([37, 53, 60, 30, 45]), v = one([1, 2, 3, 4, 5]), c = ANG[th][3], ans = v * c;
    return { tag: '提高 · 小车拉绳提物', stem: `如图，小车以 ${hl(`$v = ${v} ${UV}$`)} 向右匀速运动，通过跨过定滑轮的绳提升物块。当车处的绳与水平方向夹角 ${hl(`$θ = ${th}°$`)} 时：${trig(th)}`,
      parts: [{ q: '物块上升的速度 =', kind: 'num', a: ans, tol: .02, unit: `$${UV}$` }, choice('此过程中绳对物块的拉力', [['大于物块的重力', true, '$v_{物} = v@r{cos} θ$，$θ$ 减小，物块加速上升，加速度向上（超重）。'], ['等于物块的重力', false, '物块不是匀速。'], ['小于物块的重力', false, '物块加速度向上。']])],
      hints: ['小车的实际速度（水平）是合速度。', '沿绳分速度 $v@r{cos} θ$ = 物块速度。'], sol: [`$v_{物} = v@r{cos} ${th}° = @k{${nf(ans)} ${UV}}$；$θ$ 减小 ⇒ 物块加速上升 ⇒ $F_{@r{T}} > mg$。`], data: { fig: 'rope', mode: 'car', th, v } };
  }
  function qRod() {
    const th = one([37, 53, 60, 30, 45]), ask = bag('rd', ['A', 'B']), v = one([1, 2, 3, 4, 6]), tn = ANG[th][2] / ANG[th][3], ans = ask === 'A' ? v / tn : v * tn;
    return { tag: '提高 · 杆端关联速度', stem: `如图，轻杆 $AB$ 的 $A$ 端靠在光滑竖直墙上，$B$ 端在光滑水平地面上。当杆与地面的夹角 ${hl(`$θ = ${th}°$`)} 时，${ask === 'A' ? `$B$ 端的速度 ${hl(`$v_B = ${v} ${UV}$`)}，求 $A$ 端的速度大小` : `$A$ 端下滑的速度 ${hl(`$v_A = ${v} ${UV}$`)}，求 $B$ 端的速度大小`}。${trig(th)}`,
      parts: [{ q: `$v_${ask === 'A' ? 'A' : 'B'}$ =`, kind: 'num', a: ans, tol: .02, unit: `$${UV}$` }],
      hints: ['杆不可伸长：两端沿杆方向的分速度相等。', '$v_A@r{sin} θ = v_B@r{cos} θ$。'], sol: [ask === 'A' ? `$v_A = @f{v_B}{@r{tan} ${th}°} = @k{${nf(ans)} ${UV}}$` : `$v_B = v_A@r{tan} ${th}° = @k{${nf(ans)} ${UV}}$`], data: { fig: 'rod', th, ask, v, ans } };
  }
  // —— 拓展 ——
  function qMinX2() {
    let [vb, vw] = one([[3, 5], [4, 5], [3, 6], [2, 4], [1.5, 2.5], [1, 2], [6, 10]]); const d = one([60, 90, 120, 150, 180]);
    const s = d * vw / vb, th = Math.acos(vb / vw) / D2R, o = { d, vw, vb, th };
    return { tag: '拓展 · 最短位移（$v_{船} < v_{水}$）', stem: `河宽 ${hl(`$d = ${d} @r{m}$`)}，水速 ${hl(`$v_{水} = ${nf(vw)} ${UV}$`)}，船在静水中的速度只有 ${hl(`$v_{船} = ${nf(vb)} ${UV}$`)}。`,
      parts: [choice('船能否到达正对岸？', [['不能', true, '$v_{船} < v_{水}$，合速度不可能垂直河岸。'], ['能，船头偏向上游即可', false, '$v_{船}$ 的沿岸分量小于 $v_{水}$，抵消不了水速。'], ['能，船头垂直河岸即可', false, '垂直河岸时会被冲向下游。']]), { q: '最短位移 =', kind: 'num', a: s, tol: .02, unit: '$@r{m}$' }],
      hints: ['以 $v_{水}$ 末端为圆心、$v_{船}$ 为半径作圆，从起点作圆的切线。', '切线方向的合速度与河岸夹角最大，此时 $v_{船} ⊥ v_{合}$：$@r{cos} θ = @f{v_{船}}{v_{水}}$。'],
      sol: [`$@r{cos} θ = @f{v_{船}}{v_{水}} = ${nf(vb / vw)}$；$s_{@r{min}} = @f{d}{@r{cos} θ} = @f{v_{水}}{v_{船}}d = @k{${nf(s, 1)} @r{m}}$`], data: { fig: 'river', o } };
  }
  function qRing() {
    const th = one([37, 53, 60, 30]), v = one([1, 2, 3, 4, 5]), c = ANG[th][3], ans = v * c;
    return { tag: '拓展 · 套在竖直杆上的物体', stem: `如图，物体 $A$ 套在光滑竖直杆上，通过跨过定滑轮的轻绳与物体 $B$ 相连。$A$ 以 ${hl(`$v_A = ${v} ${UV}$`)} 沿杆下滑，当绳与竖直杆的夹角 ${hl(`$θ = ${th}°$`)} 时：${trig(th)}`,
      parts: [{ q: '$B$ 的速度大小 =', kind: 'num', a: ans, tol: .02, unit: `$${UV}$` }, choice('$A$ 的速度分解应', [['把 $v_A$（竖直）分解为沿绳与垂直于绳', true, '$A$ 的实际速度沿杆竖直向下，是合速度。'], ['把 $B$ 的速度当成合速度', false, '$B$ 的速度等于沿绳分速度。'], ['把 $v_A$ 分解为水平与竖直', false, '要分解到沿绳方向才能与 $B$ 联系。']])],
      hints: ['$A$ 的实际速度（竖直）是合速度。', '沿绳分速度 $v_A@r{cos} θ$ = $v_B$。'], sol: [`$v_B = v_A@r{cos} ${th}° = @k{${nf(ans)} ${UV}}$`], data: { fig: 'ring', th, v } };
  }
  function qDanger() {
    for (let k = 0; k < 400; k++) {
      const [d, x] = one([[30, 40], [60, 80], [40, 30], [80, 60], [50, 120], [120, 50], [90, 120]]), vw = one([2, 3, 4, 5, 6]), vmin = vw * d / Math.hypot(d, x);
      if (Math.abs(vmin * 100 - Math.round(vmin * 100)) > 1e-6) continue;
      return { tag: '拓展 · 避开危险区的最小船速', stem: `河宽 ${hl(`$d = ${d} @r{m}$`)}，水速 ${hl(`$v_{水} = ${vw} ${UV}$`)}。船从 $A$ 点出发，$A$ 点${hl(`下游 $${x} @r{m}$`)}处开始为危险区（瀑布）。要使船恰好不进入危险区而到达对岸，船在静水中的速度至少为`,
        parts: [{ q: '$v_{船}$ 的最小值 =', kind: 'num', a: vmin, tol: .02, unit: `$${UV}$` }],
        hints: ['合速度方向最多指向危险区边缘的对岸点：与河岸夹角 $@r{tan} α = @f{d}{x}$。', '$v_{水}$ 一定，$v_{船}$ 最小时 $v_{船} ⊥ v_{合}$：$v_{船} = v_{水}@r{sin} α$。'],
        sol: [`$@r{sin} α = @f{d}{@s{d^2 + x^2}} = ${nf(d / Math.hypot(d, x))}$，$v_{船min} = v_{水}@r{sin} α = @k{${nf(vmin)} ${UV}}$`], data: { fig: 'danger', d, x, vw, vmin } };
    }
  }
  function qConstBoat() {
    return { tag: '拓展 · 船匀速靠岸', stem: `用绳跨过岸边的定滑轮拉船，要使船${hl('匀速')}靠岸，收绳的速度应`,
      parts: [choice('', [['逐渐减小', true, '$v = v_{船}@r{cos} θ$，$v_{船}$ 不变、$θ$ 增大，$v$ 减小。'], ['逐渐增大', false, '那样船会加速。'], ['保持不变', false, '收绳速度不变时船会加速。'], ['先增大后减小', false, '$θ$ 单调增大，$@r{cos} θ$ 单调减小。']])],
      hints: ['仍是 $v_{船}@r{cos} θ = v_{绳}$，只是这次 $v_{船}$ 不变。'], sol: ['$v_{绳} = v_{船}@r{cos} θ$，靠岸时 $θ$ 增大 ⇒ 收绳速度<b>逐渐减小</b>。'], data: { fig: 'rope', mode: 'boat', th: 37, v: 1, constBoat: true } };
  }
  /* —— 题图 —— */
  const DR = { q: null, rev: false, t: 0 };
  function figRiver(g, d, rev) {
    const keep = Object.assign({}, R), o = d.o; Object.assign(R, o);
    const G2 = geo2(), Tc = crossT(R), t = rev ? Math.min(Tc, DR.t / 3 * Tc) : 0, [vx, vy] = velR(R), { X, Y, yb, yt, drift, bx } = G2;
    g.save();
    g.fillStyle = K.alpha(PAL.blue, PAL.dark ? .24 : .16); g.fillRect(0, yt, LW, yb - yt);
    [[yt - 26, yt], [yb, yb + 26]].forEach(([a, b]) => { g.fillStyle = PAL.dark ? '#5b4d38' : '#d4bd94'; g.fillRect(0, a, LW, b - a); });
    K.line(g, [[0, yt], [LW, yt]], PAL.fg, 2); K.line(g, [[0, yb], [LW, yb]], PAL.fg, 2); g.restore();
    given(g, bx.w - 150, yb - 28, Math.min(90, o.vw * 18), 0, `$v_{水} = ${o.vw} ${UV}$`, rev);
    keyTag(g, `$v_{水} = ${nf(o.vw)} ${UV}$`, bx.w - 100, yb - 28, [0, -1]);
    K.dot(g, X(0), Y(0), PAL.fg, 5); K.label(g, '$A$', X(0), Y(0), { col: PAL.fg, size: 17, dir: [-1, 1] });
    dim(g, X(0) - 40, Y(0), X(0) - 40, yt, `$d = ${o.d} @r{m}$`, PAL.fg, { dir: [-1, 0] });
    keyTag(g, `$v_{船} = ${nf(o.vb)} ${UV}$`, X(0) + 70, Y(0) - 50, [1, -1]);
    if (rev) {
      K.line(g, [[X(0), Y(0)], [X(vx * t), Y(vy * t)]], PAL.red, 2.8);
      const kv = 92 / Math.max(o.vb, o.vw), a = [o.vb * Math.cos(al(o) * D2R) * kv, -o.vb * Math.sin(al(o) * D2R) * kv], b = [o.vw * kv, 0], px = X(vx * t), py = Y(vy * t);
      K.ball(g, px, py, 9, PAL.orange); para(g, px, py, a, b); vec(g, px, py, b[0], b[1], '$v_{水}$', { dash: true }); vec(g, px, py, a[0], a[1], '$v_{船}$', { dash: true }); vec(g, px, py, a[0] + b[0], a[1] + b[1], '$v_{合}$');
      if (t >= Tc - 1e-6) { K.dot(g, X(drift), yt, PAL.red, 5); K.label(g, `$B$（偏离 $${nf(Math.abs(drift), 1)} @r{m}$）`, X(drift), yt, { col: PAL.red, size: 16, dir: [1, -1] }); }
      K.text(g, `船头与上游河岸 $θ = ${nf(o.th, 1)}°$，$t = ${nf(Tc, 1)} @r{s}$`, 640, 66, { size: 17, noObs: true });
    } else K.text(g, '船头方向待定', 640, 66, { size: 17, color: PAL.orange, bold: true, noObs: true });
    Object.assign(R, keep);
  }
  function figRope(g, d, rev) {
    const keep = { mode: S3.mode, v: S3.v }; S3.mode = d.mode; S3.v = d.v; const Pl = PAL, k = Math.min(60, 150 / (d.mode === 'boat' ? d.v / Math.cos(d.th * D2R) : d.v));
    if (d.mode === 'boat') {
      // 由 θ 反求船的位置
      let lo = B3.x0 - 200, hi = B3.xmin; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, rp = boatRope(m), th = Math.atan2(B3.by - rp.T1[1], rp.T1[0] - m); if (th < d.th * D2R) lo = m; else hi = m; }
      const x = (lo + hi) / 2, rp = boatRope(x), s = { x, rp, th: d.th * D2R, phi: 0, vb: d.v / Math.cos(d.th * D2R) };
      const p = drawBoat3(g, s, {}, false); angleMark(g, p.x, p.y, 0, s.th, 40, Pl.purple, `$θ = ${d.th}°$`); K.line(g, [[p.x, p.y], [p.x + 90, p.y]], Pl.faint, 1, [3, 4]);
      given(g, (B3.C[0] + B3.drum[0]) / 2 - 40, B3.C[1] - B3.r - 26, 60, 0, d.constBoat ? '收绳速度 $v_{绳}$ ?' : `收绳 $v = ${d.v} ${UV}$`, rev);
      if (rev) { const u = [Math.cos(s.th), -Math.sin(s.th)], n = [-Math.sin(s.th), -Math.cos(s.th)], V = s.vb * k, a = s.vb * Math.cos(s.th) * k, pe = s.vb * Math.sin(s.th) * k; para(g, p.x, p.y, [u[0] * a, u[1] * a], [-n[0] * pe, -n[1] * pe]); vec(g, p.x, p.y, u[0] * a, u[1] * a, '$v_{绳}$', { dash: true }); vec(g, p.x, p.y, -n[0] * pe, -n[1] * pe, '$v_{⊥}$', { dash: true }); vec(g, p.x, p.y, V, 0, d.constBoat ? '$v_{船}$（不变）' : `$v_{船} = ${nf(s.vb)} ${UV}$`); }
    } else {
      let lo = C3.x0, hi = 2000; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, rp = carRope(m), th = Math.atan2(C3.hookY - rp.T2[1], m - rp.T2[0]); if (th > d.th * D2R) lo = m; else hi = m; }
      const xc = (lo + hi) / 2, rp = carRope(xc), s = { xc, rp, th: d.th * D2R, rise: Math.min(220, Math.max(0, Lcar(xc) - Lcar(C3.x0)) * .5), phi: 0, vb: d.v * Math.cos(d.th * D2R) };
      const sh = Math.max(0, xc + 260 - LW); g.save(); g.translate(-sh, 0);
      const p = drawCar3(g, s, {}), hk = [xc, C3.hookY]; angleMark(g, hk[0], hk[1], Math.PI - s.th, Math.PI, 40, Pl.purple, `$θ = ${d.th}°$`); K.line(g, [hk, [hk[0] - 90, hk[1]]], Pl.faint, 1, [3, 4]);
      given(g, hk[0] + 110, hk[1] - 22, d.v * k, 0, `$v = ${d.v} ${UV}$`, rev);
      if (rev) { const u = [-Math.cos(s.th), -Math.sin(s.th)], n = [Math.sin(s.th), -Math.cos(s.th)], a = d.v * Math.cos(s.th) * k, pe = d.v * Math.sin(s.th) * k; para(g, hk[0], hk[1], [-u[0] * a, -u[1] * a], [n[0] * pe, n[1] * pe]); vec(g, hk[0], hk[1], -u[0] * a, -u[1] * a, '$v_{绳}$', { dash: true }); vec(g, hk[0], hk[1], n[0] * pe, n[1] * pe, '$v_{⊥}$', { dash: true }); vec(g, p.bxL - 30, p.yb + C3.bh, 0, -s.vb * k, `$v_{物} = ${nf(s.vb)} ${UV}$`); }
      g.restore();
    }
    S3.mode = keep.mode; S3.v = keep.v;
  }
  function figRod(g, d, rev) {
    const keep = { L: S4.L }, th = d.th, t = th * D2R, G4 = geo4(th), { O, A, B } = G4, Pl = PAL;
    K.ground(g, O[0] - 6, 900, O[1]); K.line(g, [[O[0], 60], [O[0], O[1]]], Pl.fg, 2.6);
    g.save(); g.lineCap = 'round'; g.strokeStyle = Pl.wood; g.lineWidth = 9; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); g.restore(); K.obsSeg(g, A[0], A[1], B[0], B[1], 10);
    K.ball(g, A[0] + 9, A[1], 10, Pl.orange); K.ball(g, B[0], B[1] - 10, 10, Pl.orange);
    K.label(g, '$A$', A[0] + 9, A[1], { col: Pl.fg, size: 19, dir: [1, -1] }); K.label(g, '$B$', B[0], B[1] - 10, { col: Pl.fg, size: 19, dir: [1, -1] });
    angleMark(g, B[0], B[1], Math.PI - t, Math.PI, 44, Pl.purple, `$θ = ${th}°$`);
    const vB = d.ask === 'A' ? d.v : d.ans, vA = d.ask === 'A' ? d.ans : d.v, k = 80 / Math.max(vA, vB);
    if (d.ask === 'A' || rev) given(g, B[0], B[1] - 10, vB * k, 0, `$v_B${d.ask === 'A' ? ` = ${d.v} ${UV}` : ` = ${nf(vB)} ${UV}`}$`, rev);
    if (d.ask === 'B' || rev) given(g, A[0] + 9, A[1], 0, vA * k, `$v_A${d.ask === 'B' ? ` = ${d.v} ${UV}` : ` = ${nf(vA)} ${UV}`}$`, rev);
    if (rev) K.text(g, '$v_A@r{sin} θ = v_B@r{cos} θ$', 560, 120, { size: 20, bold: true, noObs: true });
    S4.L = keep.L;
  }
  function figRing(g, d, rev) {
    const Pl = PAL, rodX = 260, C = [640, 140], r = 18, th = d.th * D2R, T1 = [C[0] - r * Math.cos(th), C[1] - r * Math.sin(th)], Ay = T1[1] + (T1[0] - rodX) / Math.tan(th), A = [rodX, Ay];
    K.line(g, [[rodX, 60], [rodX, 600]], Pl.metal, 6); K.box(g, rodX - 16, Ay - 14, 32, 28, Pl.orange, 5);
    K.box(g, C[0] - 4, 50, 8, C[1] - 50, steel(), 2, { noObs: true }); K.box(g, C[0] - 60, 40, 120, 12, steelD(), 3, { noObs: true }); fork(g, C[0], C[1], r);
    const Bpos = [C[0] + r, 420]; const rp = ropeOver(A, C, r, Bpos, { T1, T2: [C[0] + r, C[1]] });
    pulleyWheel(g, C[0], C[1], r, 0); K.rope(g, rp.pts, { w: 2.4 }); bolt(g, C[0], C[1]);
    K.box(g, Bpos[0] - 26, 420, 52, 46, Pl.dark ? '#7f8ea3' : '#8a97ab', 5); K.text(g, '$B$', Bpos[0], 443, { size: 17, align: 'center', bold: true, color: '#fff', noObs: true });
    K.label(g, '$A$', rodX - 16, Ay, { col: Pl.fg, size: 18, dir: [-1, 0] });
    K.line(g, [[rodX, Ay], [rodX, Ay - 90]], Pl.faint, 1, [3, 4]); angleMark(g, rodX, Ay, Math.PI / 2 - th, Math.PI / 2, 44, Pl.purple, `$θ = ${d.th}°$`);
    const k = 70 / d.v; given(g, rodX, Ay, 0, d.v * k, `$v_A = ${d.v} ${UV}$`, rev);
    if (rev) { const u = [Math.sin(th), -Math.cos(th)], a = d.v * Math.cos(th) * k; vec(g, rodX, Ay, -u[0] * a, -u[1] * a, '$v_{绳}$', { dash: true }); const n = [Math.cos(th), Math.sin(th)], pe = d.v * Math.sin(th) * k; vec(g, rodX, Ay, n[0] * pe, n[1] * pe, '$v_{⊥}$', { dash: true }); vec(g, Bpos[0] + 50, 466, 0, -d.v * Math.cos(th) * k, `$v_B = ${nf(d.v * Math.cos(th))} ${UV}$`); }
  }
  function figWax(g, d, rev) {
    const keep = Object.assign({}, L1); Object.assign(L1, { mode: 'uu', vx: d.vx, vy: d.vy, H: d.H });
    const G1 = geo1(), { X, Y } = G1, T = d.H / d.vy, t = rev ? Math.min(T, DR.t / 3 * T) : 0;
    K.axes(g, { x: X(0), y: Y(d.H + 4), w: (G1.xmax + 8) * G1.sc, h: (d.H + 4) * G1.sc, x1: G1.xmax + 8, y1: d.H + 4, xl: '$x/@r{cm}$', yl: '$y/@r{cm}$' });
    const p = pos1(t), tw = 28; g.save(); g.fillStyle = PAL.glass; g.fillRect(X(p[0]) - tw / 2, Y(d.H), tw, d.H * G1.sc); g.restore();
    K.box(g, X(p[0]) - 10, Y(p[1]) - 8, 20, 14, PAL.red, 3);
    if (rev) K.line(g, [[X(0), Y(0)], [X(p[0]), Y(p[1])]], PAL.red, 2.6);
    keyTag(g, `$v_y = ${d.vy} @r{cm/s}$`, X(p[0]), Y(d.H * .6), [-1, 0]); keyTag(g, `$v_x = ${d.vx} @r{cm/s}$`, X(p[0]) + 40, Y(0) - 20, [1, -1]); keyTag(g, `$H = ${d.H} @r{cm}$`, X(p[0]), Y(d.H), [1, -1]);
    Object.assign(L1, keep);
  }
  function figDanger(g, d, rev) {
    const Pl = PAL, sc = Math.min(360 / d.d, 520 / d.x), x0 = 150, yb = 520, yt = yb - d.d * sc, X = x => x0 + x * sc;
    g.fillStyle = K.alpha(Pl.blue, Pl.dark ? .24 : .16); g.fillRect(0, yt, LW, yb - yt);
    K.line(g, [[0, yt], [LW, yt]], Pl.fg, 2); K.line(g, [[0, yb], [LW, yb]], Pl.fg, 2);
    g.save(); g.fillStyle = K.alpha(Pl.red, .18); g.fillRect(X(d.x), yt, LW - X(d.x), yb - yt); g.restore(); K.label(g, '危险区', X(d.x) + 60, (yt + yb) / 2, { col: Pl.red, size: 17, dir: [1, 0] });
    K.dot(g, X(0), yb, Pl.fg, 5); K.label(g, '$A$', X(0), yb, { col: Pl.fg, size: 17, dir: [-1, 1] });
    dim(g, X(0), yb + 26, X(d.x), yb + 26, `$${d.x} @r{m}$`, Pl.fg, { dir: [0, 1] }); dim(g, X(0) - 40, yb, X(0) - 40, yt, `$d = ${d.d} @r{m}$`, Pl.fg, { dir: [-1, 0] });
    given(g, 600, yb - 40, 80, 0, `$v_{水} = ${d.vw} ${UV}$`, rev);
    if (rev) { K.line(g, [[X(0), yb], [X(d.x), yt]], Pl.red, 2.2, [6, 4]); const al = Math.atan2(d.d, d.x), k = 46, vw = [d.vw * k, 0], vm = d.vmin * k; vec(g, X(0), yb, vw[0], 0, '$v_{水}$', { dash: true }); const tip = [X(0) + vw[0], yb]; const bv = [-Math.sin(al) * vm, -Math.cos(al) * vm]; vec(g, tip[0], tip[1], bv[0], bv[1], '$v_{船min}$', { dash: true }); vec(g, X(0), yb, vw[0] + bv[0], bv[1], '$v_{合}$'); }
  }
  function figText(g, d, rev) {
    K.text(g, d.s, LW / 2, 200, { size: Math.min(21, 1500 / d.s.length), bold: true, align: 'center', noObs: true });
    K.text(g, rev ? `答案：${d.ans}` : '？', LW / 2, 320, { size: rev ? 22 : 56, bold: true, align: 'center', color: rev ? PAL.red : PAL.faint, plate: rev, noObs: true });
  }
  function drawDrill(g) {
    const q = DR.q; if (!q) return; const d = q.data || {};
    ({ river: figRiver, rope: figRope, rod: figRod, ring: figRing, wax: figWax, danger: figDanger, text: figText })[d.fig](g, d, DR.rev);
    tag(g, q.tag.replace(/^[^·]+· /, ''), 18, 24);
  }
  const s5 = {
    id: 'lianxi', name: '分层练习', size: SZ,
    setup(side) {
      const c = K.card(side, '随机练习（基础 · 提高 · 拓展）');
      K.drill(c, { tiers: [[qMinT, qConcept, qWax, qAnyHead], [qMinX1, qRope, qCarLift, qRod], [qMinX2, qRing, qDanger, qConstBoat]], onChange: q => { DR.q = q; DR.rev = false; DR.t = 0; K.ink && K.ink.clear(true); }, onReveal: () => { DR.rev = true; DR.t = 0; } });
      const f = K.fold(side, '解题要点');
      K.list(f, ['合运动是物体的<b>实际运动</b>；分运动等时、独立，按平行四边形定则合成。', '渡河：$t = @f{d}{v_{船}@r{sin} θ}$；最短时间船头垂直河岸；最短位移看 $v_{船}$、$v_{水}$ 谁大。', '两个匀速直线运动的合运动是匀速直线运动；匀速与匀加速（不共线）的合运动是曲线运动。'], true);
    },
    step(dt) { DR.t += dt; },
    draw(g) { drawDrill(g); }
  };

  Object.defineProperty(window, '__dbg', { value: Object.freeze({ L1, R, S3, S4, DR, pos1, vel1, velR, crossT, bestTh, stBoat, stCar, Lboat, Lcar, boatRope, carRope, tangents, ropeOver, thAt, gens: { qMinT, qConcept, qWax, qAnyHead, qMinX1, qRope, qCarLift, qRod, qMinX2, qRing, qDanger, qConstBoat } }), configurable: true });
  K.run({ title: '运动的合成与分解', sub: '必修第二册 · 第五章 第2节 运动的合成与分解 · 常考模型', sections: [s1, s2, s3, s4, s5] });
})();
