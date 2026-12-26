const OPS = '=+−<>≤≥≈×÷:→·';
function parseMath(s) {
  let i = 0;
  function item() {
    const c = s[i];
    if (c === '{') { i++; return { t: 'grp', ch: seq('}') }; }
    if (c === '@') {
      const k = s[i + 1]; i += 2;
      if (k === 'f') { const n = item(), d = item(); return { t: 'frac', n, d }; }
      if (k === 's') return { t: 'sqrt', b: item() };
      if (k === 'o') return { t: 'over', b: item() };
      if (k === 'r') { const g = item(); return { t: 'grp', ch: [g], roman: true }; }
      if (k === 'k') return { t: 'key', b: item() };
      return { t: 'ch', c: '@' };
    }
    i++; return { t: 'ch', c };
  }
  function seq(end) {
    const out = [];
    while (i < s.length) {
      const c = s[i];
      if (c === end) { i++; break; }
      if (c === '_' || c === '^') {
        i++;
        const arg = item();
        let b = out.pop();
        if (!b) b = { t: 'grp', ch: [] };
        if (b.t !== 'scr' || (c === '_' ? b.sub : b.sup)) {
          if (b.t === 'scr') { out.push(b); b = { t: 'grp', ch: [] }; }
          b = { t: 'scr', base: b, sub: null, sup: null };
        }
        if (c === '_') b.sub = arg; else b.sup = arg;
        out.push(b); continue;
      }
      out.push(item());
    }
    return out;
  }
  return { t: 'grp', ch: seq(null) };
}
function classify(g, roman) {
  const ro = roman || g.roman, res = [];
  let prev = null;
  for (const n of g.ch) {
    if (n.t !== 'ch') { const it = { n, k: 'node' }; res.push(it); prev = it; continue; }
    const c = n.c; let k;
    if (c === ' ') k = 'sp';
    else if (OPS.includes(c)) {
      const unary = (c === '−' || c === '+') && (!prev || prev.k === 'op' || (prev.n.t === 'ch' && '([{'.includes(prev.n.c)));
      k = unary ? 'r' : 'op';
    } else if (/[一-鿿]/.test(c)) k = 'cjk';
    else if (!ro && (/[A-Za-z]/.test(c) || (/[α-ω]/.test(c) && c !== 'π') || c === 'Φ')) k = 'i';
    else k = 'r';
    const it = { n, k }; res.push(it); if (k !== 'sp') prev = it;
  }
  return res.filter((it, j) => !(it.k === 'sp' && (j === 0 || j === res.length - 1 ||
    (res[j - 1] && res[j - 1].k === 'op') || (res[j + 1] && res[j + 1].k === 'op'))));
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function mh(n, ro) {
  switch (n.t) {
    case 'ch': return mh({ t: 'grp', ch: [n] }, ro);
    case 'grp': {
      const r = ro || n.roman;
      return classify(n, ro).map(it => it.k === 'node' ? mh(it.n, r) : chh(it)).join('');
    }
    case 'scr': {
      const b = mh(n.base, ro), sp = n.sup ? mh(n.sup, ro) : '', sb = n.sub ? mh(n.sub, ro) : '';
      if (n.sup && n.sub) return `${b}<span class="mst"><span>${sp}</span><span>${sb}</span></span>`;
      return b + (n.sup ? `<sup>${sp}</sup>` : `<sub>${sb}</sub>`);
    }
    case 'frac': return `<span class="mf"><span class="mfn">${mh(n.n, ro)}</span><span class="mfd">${mh(n.d, ro)}</span></span>`;
    case 'sqrt': return `<span class="mq"><svg class="mqs" viewBox="0 0 10 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0.6 12.6 L2.8 11 L5.3 19.3 L9.4 0.7 L10 0.7"/></svg><span class="mqb">${mh(n.b, ro)}</span></span>`;
    case 'over': return `<span class="mov">${mh(n.b, ro)}</span>`;
    case 'key': return `<span class="mk">${mh(n.b, ro)}</span>`;
  }
  return '';
}
function chh(it) {
  const c = esc(it.n.c);
  switch (it.k) {
    case 'sp': return '<span class="msp"></span>';
    case 'op': return `<span class="mo${it.n.c === '·' ? ' mdot' : ''}">${c}</span>`;
    case 'i': return `<i>${c}</i>`;
    case 'cjk': return `<span class="mc">${c}</span>`;
    default: return c;
  }
}
const PCACHE = new Map();
function pm(s) { if (!PCACHE.has(s)) PCACHE.set(s, parseMath(s)); return PCACHE.get(s); }
function rich(str) {
  return String(str).split('$').map((p, k) => k % 2 ? `<span class="m">${mh(pm(p))}</span>` : esc(p).replace(/&lt;(\/?)b&gt;/g, '<$1b>')).join('');
}


const MF = '"STIX Two Text","Times New Roman","Songti SC","SimSun",serif';
const SF = '"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
function hbox(bx) {
  let w = 0, a = 0, d = 0;
  for (const b of bx) { w += b.w; a = Math.max(a, b.a); d = Math.max(d, b.d); }
  return { w, a, d, dr: (g, x, y) => { let cx = x; for (const b of bx) { b.dr(g, cx, y); cx += b.w; } } };
}
function fontFor(k, s, bold) {
  const w = bold ? '700 ' : '';
  if (k === 'i') return `italic ${w}${s}px ${MF}`;
  if (k === 'cjk') return `${w}${(s * 0.9).toFixed(2)}px ${SF}`;
  return `${w}${s}px ${MF}`;
}
function lay(g, n, s, o) {
  switch (n.t) {
    case 'ch': return lay(g, { t: 'grp', ch: [n] }, s, o);
    case 'txt': {
      const f = `${o.bold ? '700' : '500'} ${(s * 0.9).toFixed(2)}px ${SF}`; g.font = f;
      const w = g.measureText(n.c).width;
      return { w, a: s * 0.76, d: s * 0.24, dr: (c, x, y) => { c.font = f; c.fillText(n.c, x, y); } };
    }
    case 'grp': {
      const ro = o.ro || n.roman;
      return hbox(classify(n, o.ro).map(it => {
        if (it.k === 'node') return lay(g, it.n, s, Object.assign({}, o, { ro }));
        if (it.k === 'sp') return { w: s * 0.24, a: 0, d: 0, dr: () => {} };
        const f = fontFor(it.k, s, o.bold); g.font = f;
        const c = it.n.c, cw = g.measureText(c).width;
        const pad = it.k === 'op' ? (c === '·' ? 0.08 : 0.24) * s : 0, ex = it.k === 'i' ? 0.05 * s : 0;
        return { w: cw + 2 * pad + ex, a: s * 0.74, d: s * 0.24, dr: (gg, x, y) => { gg.font = f; gg.fillText(c, x + pad, y); } };
      }));
    }
    case 'scr': {
      const b = lay(g, n.base, s, o), s2 = s * 0.7;
      const up = n.sup ? lay(g, n.sup, s2, o) : null, dn = n.sub ? lay(g, n.sub, s2, o) : null;
      const shU = Math.max(s * 0.42, b.a - s * 0.3), shD = Math.max(s * 0.2, b.d - s * 0.08);
      const w = b.w + Math.max(up ? up.w : 0, dn ? dn.w : 0) + s * 0.04;
      return { w, a: Math.max(b.a, up ? shU + up.a : 0), d: Math.max(b.d, dn ? shD + dn.d : 0),
        dr: (gg, x, y) => { b.dr(gg, x, y); if (up) up.dr(gg, x + b.w, y - shU); if (dn) dn.dr(gg, x + b.w, y + shD); } };
    }
    case 'frac': {
      const s2 = s * 0.9, nb = lay(g, n.n, s2, o), db = lay(g, n.d, s2, o);
      const ax = s * 0.28, gap = s * 0.12, w = Math.max(nb.w, db.w) + s * 0.3, lw = Math.max(1, s * 0.06);
      return { w, a: ax + gap + nb.d + nb.a, d: -ax + gap + db.a + db.d,
        dr: (gg, x, y) => { gg.fillRect(x + s * 0.08, y - ax - lw / 2, w - s * 0.16, lw); nb.dr(gg, x + (w - nb.w) / 2, y - ax - gap - nb.d); db.dr(gg, x + (w - db.w) / 2, y - ax + gap + db.a); } };
    }
    case 'sqrt': {
      const bb = lay(g, n.b, s, o), hw = s * 0.6, top = bb.a + s * 0.12, bot = bb.d, w = hw + bb.w + s * 0.12;
      return { w, a: top + s * 0.05, d: bot + s * 0.02, dr: (gg, x, y) => {
        gg.save(); gg.strokeStyle = gg.fillStyle; gg.lineWidth = s * 0.065; gg.lineJoin = 'round';
        gg.beginPath(); gg.moveTo(x + s * 0.04, y - s * 0.28); gg.lineTo(x + s * 0.17, y - s * 0.36); gg.lineTo(x + s * 0.34, y + bot);
        gg.lineTo(x + hw, y - top); gg.lineTo(x + w, y - top); gg.stroke(); gg.restore(); bb.dr(gg, x + hw + s * 0.04, y); } };
    }
    case 'key': {
      const bb = lay(g, n.b, s, Object.assign({}, o, { bold: true }));
      return { w: bb.w, a: bb.a, d: bb.d, dr: (gg, x, y) => { const f = gg.fillStyle; gg.fillStyle = KEYCOL; bb.dr(gg, x, y); gg.fillStyle = f; } };
    }
    case 'over': {
      const bb = lay(g, n.b, s, o);
      return { w: bb.w, a: bb.a + s * 0.14, d: bb.d, dr: (gg, x, y) => { gg.fillRect(x + s * 0.12, y - bb.a - s * 0.08, bb.w - s * 0.1, Math.max(1, s * 0.06)); bb.dr(gg, x, y); } };
    }
  }
  return { w: 0, a: 0, d: 0, dr: () => {} };
}
function layRich(g, str, s, bold) {
  return hbox(String(str).replace(/<\/?b>/g, '').split('$').map((p, k) => k % 2 ? lay(g, pm(p), s, { bold }) : (p ? lay(g, { t: 'txt', c: p }, s, { bold }) : null)).filter(Boolean));
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/* 在 (x, y) 处绘制；y 为垂直中线；align: left | center | right */
function drawRich(g, str, x, y, o = {}) {
  const s = o.size || 15, b = layRich(g, str, s, o.bold);
  let x0 = o.align === 'center' ? x - b.w / 2 : o.align === 'right' ? x - b.w : x;
  const base = y + (b.a - b.d) / 2;
  if (o.plate) {
    const px = o.padX ?? 5, py = o.padY ?? 3;
    g.save(); g.shadowColor = 'rgba(15,23,35,.18)'; g.shadowBlur = o.dark ? 4 : 2;
    g.fillStyle = o.plate; rrect(g, x0 - px, base - b.a - py, b.w + 2 * px, b.a + b.d + 2 * py, 5); g.fill(); g.restore();
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = 1; rrect(g, x0 - px + 0.5, base - b.a - py + 0.5, b.w + 2 * px - 1, b.a + b.d + 2 * py - 1, 5); g.stroke(); }
  }
  g.fillStyle = o.color || PAL.ink; g.textBaseline = 'alphabetic';
  b.dr(g, x0, base);
  return { x: x0, w: b.w, a: b.a, d: b.d };
}

/* ===== 实验模型通用内核：环节切换 · 画布循环 · 画笔 · 全屏 · 昼夜 · 控件 ===== */
const PAL = {};
let KEYCOL = '#e03131';
const K = (() => {
  const $ = id => document.getElementById(id);
  const K = { P: PAL, sec: null, W: 0, H: 0, t: 0 };

  /* ---------- 主题 ---------- */
  (function () {
    try { const t = new URLSearchParams(location.search).get('theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {}
  })();
  function readPal() {
    const cs = getComputedStyle(document.documentElement);
    ['bg', 'surface', 'raise', 'sunk', 'line', 'line2', 'fg', 'muted', 'faint', 'red', 'gold', 'cyan', 'green', 'purple', 'orange', 'blue'].forEach(k => PAL[k] = cs.getPropertyValue('--' + k).trim());
    PAL.ink = PAL.fg; PAL.dark = document.documentElement.getAttribute('data-theme') !== 'light';
    PAL.plate = PAL.dark ? 'rgba(20,21,24,.86)' : 'rgba(255,255,255,.92)';
    PAL.grid = PAL.dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)';
    PAL.grid2 = PAL.dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)';
    PAL.wood = PAL.dark ? '#a9814f' : '#c69c63'; PAL.metal = PAL.dark ? '#8d97a6' : '#9aa5b4';
    PAL.glass = PAL.dark ? 'rgba(120,190,255,.16)' : 'rgba(80,150,220,.14)';
    KEYCOL = PAL.red;
  }
  K.readPal = readPal;

  /* ---------- 公式 ---------- */
  K.r = str => String(str).split('$').map((p, k) => k % 2 ? `<span class="m">${mh(pm(p))}</span>` : p).join('');
  K.text = (g, str, x, y, o = {}) => {
    if (o.avoid) { K.label(g, str, x, y, { col: o.color, size: o.size || 15, dir: o.dir, plate: o.plate !== false, bold: !!o.bold, fixed: false }); return { x, w: 0 }; }
    const oo = Object.assign({}, o);
    if (oo.plate === true) { oo.plate = null; oo._halo = true; }
    if (!oo.color) oo.color = PAL.fg;
    if (oo._halo && K.HALO) { const L0 = layRich(g, str, oo.size || 15, oo.bold); const cx = oo.align === 'center' ? x : oo.align === 'right' ? x - L0.w / 2 : x + L0.w / 2; K.halo(g, str, cx, y, oo.size || 15, oo.bold); }
    const res = drawRich(g, str, x, y, oo);
    if (!o.noObs) K.obsRect(g, res.x - 2, y - (res.a + res.d) / 2 - 2, res.w + 4, res.a + res.d + 4, 1.2);
    return res;
  };
  K.tw = (g, str, size, bold) => layRich(g, str, size || 15, bold).w;

  /* ---------- 数值 ---------- */
  K.fmt = (n, d = 2) => { if (!isFinite(n)) return '—'; let v = Math.round(n * 10 ** d) / 10 ** d; if (Math.abs(v) < 1e-12) v = 0; return v.toFixed(d).replace('-', '−'); };
  K.sig = (n, s = 3) => { if (!isFinite(n)) return '—'; if (n === 0) return '0'; const d = Math.max(0, s - 1 - Math.floor(Math.log10(Math.abs(n)))); return K.fmt(n, Math.min(d, 6)); };
  K.sci = (n, s = 3) => { if (!isFinite(n) || n === 0) return K.sig(n, s); const e = Math.floor(Math.log10(Math.abs(n))); const m = n / 10 ** e; return `${K.fmt(m, s - 1)} × 10^{${String(e).replace('-', '−')}}`; };
  K.rnd = (a, b) => a + Math.random() * (b - a);
  K.gauss = (sd = 1) => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  K.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  K.lerp = (a, b, t) => a + (b - a) * t;
  K.fit = pts => { const n = pts.length; if (n < 2) return null; let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0; pts.forEach(([x, y]) => { sx += x; sy += y; sxx += x * x; sxy += x * y; syy += y * y; }); const d = n * sxx - sx * sx; if (!d) return null; const k = (n * sxy - sx * sy) / d, b = (sy - k * sx) / n; const r2 = ((n * sxy - sx * sy) ** 2) / (d * (n * syy - sy * sy) || 1); return { k, b, r2 }; };
  K.fit0 = pts => { let sxx = 0, sxy = 0; pts.forEach(([x, y]) => { sxx += x * x; sxy += x * y; }); return sxx ? { k: sxy / sxx, b: 0 } : null; };
  K.nice = span => { const raw = span / 5, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
  K.mix = (hex, amt) => { if (!hex || hex[0] !== '#') return hex; const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const t = amt > 0 ? 255 : 0, k = Math.abs(amt); r = Math.round(r + (t - r) * k); g = Math.round(g + (t - g) * k); b = Math.round(b + (t - b) * k); return `rgb(${r},${g},${b})`; };
  K.alpha = (hex, a) => { if (!hex || hex[0] !== '#') return hex; const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  /* ---------- 绘图 ---------- */
  K.rr = (g, x, y, w, h, r) => rrect(g, x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  /* ---------- 质感：实心块 · 小球 · 地面 · 斜面 · 绳 · 滑轮 · 弹簧 ---------- */
  K.box = (g, x, y, w, h, col, r = 4, o = {}) => {
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    if (!o.noObs) K.obsRect(g, x, y, w, h, .5);
    g.save();
    if (!o.flat) { g.shadowColor = PAL.dark ? 'rgba(0,0,0,.45)' : 'rgba(30,40,60,.26)'; g.shadowBlur = 10; g.shadowOffsetY = 4; }
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, K.mix(col, .30)); gr.addColorStop(.45, col); gr.addColorStop(1, K.mix(col, -.28));
    g.fillStyle = gr; K.rr(g, x, y, w, h, r); g.fill(); g.restore();
    g.save(); K.rr(g, x, y, w, h, r); g.clip();
    const sg = g.createLinearGradient(x, 0, x + w, 0); sg.addColorStop(0, 'rgba(0,0,0,.10)'); sg.addColorStop(.18, 'rgba(0,0,0,0)'); sg.addColorStop(.82, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.12)');
    g.fillStyle = sg; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,.38)'; g.fillRect(x, y, w, Math.min(1.6, h));
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + h - Math.min(1.4, h), w, Math.min(1.4, h));
    g.restore();
    g.save(); g.strokeStyle = o.stroke || K.mix(col, -.42); g.globalAlpha = o.stroke ? 1 : .55; g.lineWidth = 1; K.rr(g, x + .5, y + .5, w - 1, h - 1, r); g.stroke(); g.restore();
  };
  K.ball = (g, x, y, r, col, o = {}) => {
    if (!o.noObs) K.obsRect(g, x - r, y - r, 2 * r, 2 * r, .5);
    g.save();
    if (!o.flat) { const sh = g.createRadialGradient(x + r * .15, y + r * 1.05, 0, x + r * .15, y + r * 1.05, r); sh.addColorStop(0, 'rgba(0,0,0,.32)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.beginPath(); g.ellipse(x + r * .15, y + r * 1.05, r * .95, r * .26, 0, 0, Math.PI * 2); g.fill(); }
    const gr = g.createRadialGradient(x - r * .38, y - r * .42, r * .05, x, y, r * 1.02); gr.addColorStop(0, K.mix(col, .72)); gr.addColorStop(.3, K.mix(col, .12)); gr.addColorStop(.75, col); gr.addColorStop(1, K.mix(col, -.45));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = K.mix(col, -.5); g.globalAlpha = .45; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * .36, y - r * .42, r * .22, r * .13, -.6, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  K.line = (g, pts, col, w = 1.5, dash) => { if (w >= 1.4 && pts.length < 2000) K.obsPoly(g, pts, w); g.save(); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; if (dash) g.setLineDash(dash); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.restore(); };
  K.dot = (g, x, y, col, r = 4, ring) => { g.save(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); if (ring) { g.strokeStyle = ring; g.lineWidth = 1.5; g.stroke(); } g.restore(); };
  /* 箭头：描边 + 燕尾箭头；o.w 线宽，o.head 箭头长，o.dash 虚线，o.thin 细（坐标轴等） */
  K.arrow = (g, x1, y1, x2, y2, col, o = {}) => {
    const w = o.w || 3.2, L = Math.hypot(x2 - x1, y2 - y1); if (L < 1) return;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, hl = Math.min(o.head || (o.thin ? 9 : 14), L * .6), hw = hl * (o.thin ? .45 : .5), notch = o.thin ? 0 : hl * .22;
    const bx = x2 - ux * hl, by = y2 - uy * hl, nx = bx + ux * notch, ny = by + uy * notch;
    const halo = PAL.dark ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.85)';
    const head = () => { g.beginPath(); g.moveTo(x2, y2); g.lineTo(bx - uy * hw, by + ux * hw); g.lineTo(nx, ny); g.lineTo(bx + uy * hw, by - ux * hw); g.closePath(); };
    g.save(); g.lineCap = o.dash ? 'butt' : 'round'; g.lineJoin = 'round';
    if (!o.thin) { g.strokeStyle = halo; g.lineWidth = w + 3.2; if (o.dash) g.setLineDash(o.dash); g.beginPath(); g.moveTo(x1, y1); g.lineTo(nx, ny); g.stroke(); g.setLineDash([]); head(); g.lineWidth = 3; g.stroke(); }
    g.strokeStyle = col; g.lineWidth = w; if (o.dash) g.setLineDash(o.dash); g.beginPath(); g.moveTo(x1, y1); g.lineTo(nx + ux, ny + uy); g.stroke(); g.setLineDash([]);
    head(); g.fillStyle = col; g.fill(); g.restore();
    if (!o.thin && !o.noObs) K.obsSeg(g, x1, y1, x2, y2, w + 3);
    if (o.label && o.queue !== false) { K.label(g, o.label, x2, y2, { col, size: o.size || 18, dir: [ux, uy] }); } else if (o.label) { const off = o.off || 16; const lx = o.lx ?? (x2 + ux * 6 - uy * off), ly = o.ly ?? (y2 + uy * 6 + ux * off); K.text(g, o.label, lx, ly, { size: o.size || 15, bold: true, align: 'center', color: col, plate: true }); }
  };
  K.angle = (g, cx, cy, a0, a1, r, col, label) => { // 角度：填充扇形 + 粗弧 + 标签（a 为数学角，y 向上为正）
    g.save(); g.fillStyle = K.alpha(col, .18); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, -a0, -a1, a1 > a0); g.closePath(); g.fill();
    g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); g.arc(cx, cy, r, -a0, -a1, a1 > a0); g.stroke(); g.restore();
    if (label) { const am = (a0 + a1) / 2; K.text(g, label, cx + Math.cos(am) * (r + 14), cy - Math.sin(am) * (r + 14), { size: 14, align: 'center', color: col, plate: true }); }
  };
  K.ground = (g, x0, x1, y, o = {}) => {
    g.save(); const soil = PAL.dark ? '#8a7a5c' : '#b39670';
    const gr = g.createLinearGradient(0, y, 0, y + 24); gr.addColorStop(0, K.alpha(soil, .5)); gr.addColorStop(1, K.alpha(soil, 0));
    g.fillStyle = gr; g.fillRect(x0, y, x1 - x0, 24);
    g.beginPath(); g.rect(x0, y, x1 - x0, 14); g.clip(); g.strokeStyle = K.alpha(PAL.fg, .45); g.lineWidth = 1;
    for (let x = x0 - 14; x < x1; x += 9) { g.beginPath(); g.moveTo(x, y + 13); g.lineTo(x + 11, y + 2); g.stroke(); }
    g.restore(); g.save(); g.strokeStyle = PAL.fg; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.restore();
  };
  /* 斜面：底边左端 (x, y)，宽 w、高 h（向右升高；o.left 为向左升高）。返回 {ang, P(s), up}，P(s) 为沿斜面距底端 s 处的点 */
  K.incline = (g, x, y, w, h, o = {}) => {
    const left = !!o.left, xa = left ? x + w : x, xb = left ? x : x + w;
    const col = o.col || (PAL.dark ? '#7e8794' : '#a9b2bf');
    g.save(); g.shadowColor = PAL.dark ? 'rgba(0,0,0,.45)' : 'rgba(30,40,60,.22)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
    const gr = g.createLinearGradient(0, y - h, 0, y); gr.addColorStop(0, K.mix(col, .25)); gr.addColorStop(1, K.mix(col, -.2));
    g.fillStyle = gr; g.beginPath(); g.moveTo(xa, y); g.lineTo(xb, y); g.lineTo(xb, y - h); g.closePath(); g.fill(); g.restore();
    g.save(); g.strokeStyle = K.mix(col, -.45); g.lineWidth = 1; g.beginPath(); g.moveTo(xa, y); g.lineTo(xb, y); g.lineTo(xb, y - h); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(xa, y - 1); g.lineTo(xb, y - h + 1); g.stroke(); g.restore();
    const L = Math.hypot(w, h), ang = Math.atan2(h, w), ux = (xb - xa) / L, uy = -h / L;
    if (o.mark !== false) K.angle(g, xa, y, left ? Math.PI - ang : 0, left ? Math.PI : ang, 30, PAL.gold, o.label || '$θ$');
    return { ang, L, P: s => ({ x: xa + ux * s, y: y + uy * s }), up: { x: ux, y: uy }, n: left ? { x: -uy, y: ux } : { x: uy, y: -ux }, base: { x: xa, y } };
  };
  K.rope = (g, pts, o = {}) => { K.line(g, pts, PAL.dark ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.7)', (o.w || 2) + 2); K.line(g, pts, o.col || (PAL.dark ? '#d9cfb8' : '#6b5b3e'), o.w || 2, o.dash); };
  K.pulley = (g, x, y, r, o = {}) => {
    g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
    const gr = g.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r); gr.addColorStop(0, K.mix(PAL.metal, .5)); gr.addColorStop(1, K.mix(PAL.metal, -.35));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore();
    g.save(); g.strokeStyle = K.mix(PAL.metal, -.5); g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(x, y, r * .72, 0, Math.PI * 2); g.stroke();
    g.fillStyle = K.mix(PAL.metal, -.55); g.beginPath(); g.arc(x, y, Math.max(2, r * .18), 0, Math.PI * 2); g.fill(); g.restore();
  };
  K.spring = (g, x1, y1, x2, y2, o = {}) => {
    const n = o.coils || 12, R = o.r || 8, L = Math.hypot(x2 - x1, y2 - y1); if (L < 2) return;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux, lead = Math.min(8, L * .1);
    const pts = [[x1, y1], [x1 + ux * lead, y1 + uy * lead]];
    for (let i = 0; i <= n * 2; i++) { const t = lead + (L - 2 * lead) * (i + .5) / (n * 2 + 1), s = i % 2 ? 1 : -1; pts.push([x1 + ux * t + px * R * s, y1 + uy * t + py * R * s]); }
    pts.push([x2 - ux * lead, y2 - uy * lead], [x2, y2]);
    K.line(g, pts, PAL.dark ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.7)', (o.w || 2) + 2.2); K.line(g, pts, o.col || (PAL.dark ? '#c9d2df' : '#56606e'), o.w || 2);
  };
  K.cg = (g, x, y, r = 3.4) => { g.save(); g.fillStyle = PAL.dark ? '#0d0e10' : '#1d2026'; g.strokeStyle = PAL.dark ? 'rgba(255,255,255,.85)' : '#fff'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); };

  /* ---------- 实物材质（“实物”模式用）：K.M.* ----------
     木材 wood · 金属 metal（拉丝/电镀/黄铜/紫铜/黑漆/铝）· 圆杆 rod · 塑料 plastic · 玻璃 glass · 螺钉 screw · 旋钮 knob
     液晶 lcd · 导线 cable · 接触阴影 shadow · 实验桌 bench · 铁架台 stand · 十字夹 clamp · 刻字 engrave */
  const M = K.M = {};
  const hash = (...a) => { let h = 2166136261; a.forEach(v => { h ^= Math.round(v * 100); h = Math.imul(h, 16777619); }); return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; };
  M.TONES = { steel: ['#eef1f5', '#aeb6c2', '#6f7987', '#c9cfd8'], chrome: ['#ffffff', '#c3cad4', '#59616d', '#e3e7ec'], alu: ['#f3f4f6', '#c7ccd3', '#8b929c', '#dde0e5'],
    brass: ['#fff1b8', '#d9ad4a', '#8a6115', '#f0cc72'], copper: ['#ffd0b0', '#cf7a45', '#7a3a17', '#e79a68'], black: ['#5d636c', '#2b2f35', '#0f1114', '#3b4048'], iron: ['#7d848e', '#4c535c', '#262a30', '#636a74'] };
  M.wood = (g, x, y, w, h, o = {}) => {
    const r = o.r ?? 3, base = o.col || (o.tone === 'dark' ? '#7a4f2c' : o.tone === 'pale' ? '#e4c99c' : '#c08a52'), rnd = hash(x, y, w, h), vert = o.dir === 'v';
    g.save(); if (!o.flat) { g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10; g.shadowOffsetY = 4; }
    const gr = vert ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, K.mix(base, .18)); gr.addColorStop(.5, base); gr.addColorStop(1, K.mix(base, -.22)); g.fillStyle = gr; K.rr(g, x, y, w, h, r); g.fill(); g.restore();
    g.save(); K.rr(g, x, y, w, h, r); g.clip(); g.lineWidth = 1;
    const n = Math.max(6, Math.round((vert ? w : h) / 3.2));
    for (let i = 0; i < n; i++) { const t = (i + rnd()) / n, amp = 1 + rnd() * 3, f = .004 + rnd() * .01, ph = rnd() * 6; g.strokeStyle = `rgba(${rnd() < .5 ? '60,30,10' : '255,230,190'},${.08 + rnd() * .12})`; g.beginPath();
      if (vert) { const bx = x + t * w; for (let yy = y; yy <= y + h; yy += 4) { const xx = bx + Math.sin(yy * f * 6 + ph) * amp; yy === y ? g.moveTo(xx, yy) : g.lineTo(xx, yy); } }
      else { const by = y + t * h; for (let xx = x; xx <= x + w; xx += 4) { const yy = by + Math.sin(xx * f * 6 + ph) * amp; xx === x ? g.moveTo(xx, yy) : g.lineTo(xx, yy); } } g.stroke(); }
    if (o.knots !== false && w * h > 4000) for (let k = 0; k < 2; k++) { const kx = x + rnd() * w, ky = y + rnd() * h; g.strokeStyle = 'rgba(60,30,10,.18)'; for (let q = 1; q < 4; q++) { g.beginPath(); g.ellipse(kx, ky, q * 5, q * 2, 0, 0, Math.PI * 2); g.stroke(); } }
    const hl = g.createLinearGradient(0, y, 0, y + h); hl.addColorStop(0, 'rgba(255,255,255,.22)'); hl.addColorStop(.25, 'rgba(255,255,255,0)'); g.fillStyle = hl; g.fillRect(x, y, w, h);
    g.restore(); g.save(); g.strokeStyle = K.mix(base, -.45); g.globalAlpha = .6; g.lineWidth = 1; K.rr(g, x + .5, y + .5, w - 1, h - 1, r); g.stroke(); g.restore();
  };
  M.metal = (g, x, y, w, h, o = {}) => {
    const T = M.TONES[o.tone || 'steel'], r = o.r ?? 3, vert = o.dir === 'v', rnd = hash(x, y, w, h);
    g.save(); if (!o.flat) { g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 9; g.shadowOffsetY = 3; }
    const gr = vert ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, T[3]); gr.addColorStop(.18, T[0]); gr.addColorStop(.45, T[1]); gr.addColorStop(.8, T[2]); gr.addColorStop(1, K.mix(T[2], -.25));
    g.fillStyle = gr; K.rr(g, x, y, w, h, r); g.fill(); g.restore();
    if (o.brushed !== false) { g.save(); K.rr(g, x, y, w, h, r); g.clip(); g.lineWidth = .6; const n = Math.round((vert ? w : h) * .9);
      for (let i = 0; i < n; i++) { g.strokeStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${.03 + rnd() * .05})`; g.beginPath(); if (vert) { const xx = x + rnd() * w; g.moveTo(xx, y); g.lineTo(xx, y + h); } else { const yy = y + rnd() * h; g.moveTo(x, yy); g.lineTo(x + w, yy); } g.stroke(); } g.restore(); }
    g.save(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; K.rr(g, x + .5, y + .5, w - 1, h - 1, r); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.45)'; g.beginPath(); if (vert) { g.moveTo(x + 1.5, y + r); g.lineTo(x + 1.5, y + h - r); } else { g.moveTo(x + r, y + 1.5); g.lineTo(x + w - r, y + 1.5); } g.stroke(); g.restore();
  };
  M.rod = (g, x1, y1, x2, y2, rad, tone = 'chrome') => {
    const T = M.TONES[tone], L = Math.hypot(x2 - x1, y2 - y1); if (L < 1) return; const nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
    const gr = g.createLinearGradient(x1 + nx * rad, y1 + ny * rad, x1 - nx * rad, y1 - ny * rad);
    gr.addColorStop(0, T[2]); gr.addColorStop(.3, T[0]); gr.addColorStop(.45, T[3]); gr.addColorStop(.75, T[1]); gr.addColorStop(1, K.mix(T[2], -.3));
    g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 6; g.shadowOffsetX = 2; g.shadowOffsetY = 2; g.strokeStyle = gr; g.lineWidth = rad * 2; g.lineCap = o_cap(tone); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.restore();
  };
  const o_cap = () => 'butt';
  M.plastic = (g, x, y, w, h, col, o = {}) => {
    const r = o.r ?? 6; g.save(); if (!o.flat) { g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12; g.shadowOffsetY = 5; }
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, K.mix(col, .25)); gr.addColorStop(.12, K.mix(col, .08)); gr.addColorStop(.85, col); gr.addColorStop(1, K.mix(col, -.3));
    g.fillStyle = gr; K.rr(g, x, y, w, h, r); g.fill(); g.restore();
    g.save(); K.rr(g, x, y, w, h, r); g.clip(); const gl = g.createLinearGradient(x, y, x + w * .6, y + h * .6); gl.addColorStop(0, 'rgba(255,255,255,.22)'); gl.addColorStop(.4, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(x, y, w, h); g.restore();
    g.save(); g.strokeStyle = K.mix(col, -.5); g.globalAlpha = .7; g.lineWidth = 1; K.rr(g, x + .5, y + .5, w - 1, h - 1, r); g.stroke(); g.restore();
  };
  M.glass = (g, path, o = {}) => {
    g.save(); path(g); g.fillStyle = o.fill || 'rgba(190,225,255,.16)'; g.fill(); g.clip();
    const b = o.box || { x: 0, y: 0, w: K.W, h: K.H }; const gl = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); gl.addColorStop(0, 'rgba(255,255,255,.28)'); gl.addColorStop(.18, 'rgba(255,255,255,.04)'); gl.addColorStop(.55, 'rgba(255,255,255,0)'); gl.addColorStop(.62, 'rgba(255,255,255,.14)'); gl.addColorStop(.7, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(b.x, b.y, b.w, b.h);
    g.restore(); g.save(); path(g); g.strokeStyle = o.edge || 'rgba(170,210,240,.85)'; g.lineWidth = o.lw || 1.6; g.stroke(); g.restore();
  };
  M.screw = (g, x, y, r = 4, ang = .6) => { g.save(); const gr = g.createRadialGradient(x - r * .4, y - r * .4, 0, x, y, r); gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(1, '#6d747e'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = .8; g.stroke(); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - Math.cos(ang) * r * .8, y - Math.sin(ang) * r * .8); g.lineTo(x + Math.cos(ang) * r * .8, y + Math.sin(ang) * r * .8); g.stroke(); g.restore(); };
  M.knob = (g, x, y, r, col = '#2b2f35', ang = -Math.PI / 2) => {
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = K.mix(col, -.2); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore();
    g.save(); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; g.strokeStyle = i % 2 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.3)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .82, y + Math.sin(a) * r * .82); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
    const gr = g.createRadialGradient(x - r * .3, y - r * .35, 0, x, y, r * .8); gr.addColorStop(0, K.mix(col, .35)); gr.addColorStop(1, K.mix(col, -.15)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * .78, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.6, r * .1); g.lineCap = 'round'; g.beginPath(); g.moveTo(x + Math.cos(ang) * r * .25, y + Math.sin(ang) * r * .25); g.lineTo(x + Math.cos(ang) * r * .7, y + Math.sin(ang) * r * .7); g.stroke(); g.restore();
  };
  M.lcd = (g, x, y, w, h, text, o = {}) => {
    g.save(); M.plastic(g, x - 4, y - 4, w + 8, h + 8, '#2a2e34', { r: 5 });
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, o.bg2 || '#1d2a1f'); gr.addColorStop(1, o.bg || '#0f1a12'); g.fillStyle = gr; K.rr(g, x, y, w, h, 3); g.fill();
    const col = o.col || '#7dff9a', fs = o.size || h * .62; g.font = `700 ${fs}px "DSEG7 Classic","Consolas","Menlo",monospace`; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillStyle = K.alpha('#7dff9a', .07); if (o.ghost !== false) g.fillText(String(text).replace(/[0-9]/g, '8'), x + w - 7, y + h / 2 + 1);
    g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = col; g.fillText(text, x + w - 7, y + h / 2 + 1);
    if (o.unit) { g.shadowBlur = 0; g.font = `600 ${fs * .42}px ${SF}`; g.textAlign = 'left'; g.fillStyle = K.alpha(col, .8); g.fillText(o.unit, x + 6, y + h - fs * .32); }
    g.restore();
  };
  M.cable = (g, pts, col = '#d63a2f', w = 4) => { K.line(g, pts, 'rgba(0,0,0,.35)', w + 2); K.line(g, pts, K.mix(col, -.25), w); K.line(g, pts, K.mix(col, .1), w * .6); K.line(g, pts.map(([a, b]) => [a - .6, b - w * .22]), 'rgba(255,255,255,.35)', Math.max(.8, w * .22)); };
  M.shadow = (g, cx, y, w, h = 8, a = .35) => { g.save(); const gr = g.createRadialGradient(cx, y, 0, cx, y, w / 2); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, y, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); g.restore(); };
  /* 实验桌：桌面顶边 y（默认画布下部 82%），返回桌面 y */
  M.bench = (g, W, H, o = {}) => {
    const y = o.y ?? Math.round(H * .82), dark = PAL.dark;
    const wall = g.createLinearGradient(0, 0, 0, y); wall.addColorStop(0, dark ? '#1c1f24' : '#eef1f4'); wall.addColorStop(1, dark ? '#262a30' : '#dfe4ea'); g.fillStyle = wall; g.fillRect(0, 0, W, y);
    const vg = g.createRadialGradient(W * .45, y * .35, 0, W * .45, y * .35, Math.max(W, H) * .8); vg.addColorStop(0, dark ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.55)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = vg; g.fillRect(0, 0, W, y);
    const top = g.createLinearGradient(0, y, 0, H); top.addColorStop(0, dark ? '#3a3f46' : '#c9cfd6'); top.addColorStop(.25, dark ? '#2c3036' : '#b7bec7'); top.addColorStop(1, dark ? '#202328' : '#a5adb7'); g.fillStyle = top; g.fillRect(0, y, W, H - y);
    g.fillStyle = dark ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.6)'; g.fillRect(0, y, W, 1.5);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y + 1.5, W, 1);
    const fe = g.createLinearGradient(0, H - 14, 0, H); fe.addColorStop(0, 'rgba(0,0,0,0)'); fe.addColorStop(1, dark ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.12)'); g.fillStyle = fe; g.fillRect(0, H - 14, W, 14);
    if (o.sheen !== false) { const sh = g.createLinearGradient(0, y, W, H); sh.addColorStop(.3, 'rgba(255,255,255,0)'); sh.addColorStop(.5, dark ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.25)'); sh.addColorStop(.7, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(0, y, W, H - y); }
    return y;
  };
  /* 铁架台：底座中心 (x, y) 为桌面接触点，杆高 h；返回 {rx, top} 立杆中心 x 与顶端 y */
  M.stand = (g, x, y, h, o = {}) => {
    const bw = o.bw || 150, rx = x + (o.rodOff ?? -bw * .32);
    M.shadow(g, x, y + 2, bw * 1.15, 12, .4);
    M.slab(g, x, y, bw, 14, 16, 'iron');
    M.rod(g, rx, y - 14, rx, y - 14 - h, o.rad || 4.5, 'chrome');
    M.metal(g, rx - 7, y - 22, 14, 8, { tone: 'iron', r: 2, brushed: false });
    return { rx, top: y - 14 - h };
  };
  /* 十字夹 + 横杆：夹在立杆 (rx, cy) 处，横杆长 len（向右为正） */
  M.clamp = (g, rx, cy, len, o = {}) => {
    const dir = len >= 0 ? 1 : -1; M.rod(g, rx, cy, rx + len, cy, o.rad || 3.4, 'chrome');
    M.metal(g, rx - 9, cy - 10, 18, 20, { tone: 'iron', r: 3, brushed: false }); M.screw(g, rx - dir * 13, cy, 4.5); M.knob(g, rx - dir * 17, cy, 5.5, '#2b2f35', 0);
  };
  /* 竖直圆柱（带透视椭圆顶面）：底面中心 (cx, y)，宽 w、高 h；tone 为金属色名，或传 o.col 用塑料色 */
  M.cylinder = (g, cx, y, w, h, tone = 'brass', o = {}) => {
    const T = o.col ? [K.mix(o.col, .45), o.col, K.mix(o.col, -.4), K.mix(o.col, .2)] : M.TONES[tone], ry = o.ry ?? w * .16, x = cx - w / 2, top = y - h;
    if (!o.noShadow) M.shadow(g, cx + 2, y + 1, w * 1.25, ry * 2.2, .35);
    const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, T[2]); gr.addColorStop(.22, T[1]); gr.addColorStop(.38, T[0]); gr.addColorStop(.55, T[3]); gr.addColorStop(.85, T[2]); gr.addColorStop(1, K.mix(T[2], -.3));
    g.save(); g.fillStyle = gr; g.beginPath(); g.moveTo(x, top); g.lineTo(x, y); g.ellipse(cx, y, w / 2, ry, 0, Math.PI, 0, true); g.lineTo(x + w, top); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = .8; g.stroke();
    const tg = g.createLinearGradient(x, top - ry, x + w, top + ry); tg.addColorStop(0, T[0]); tg.addColorStop(1, T[1]); g.fillStyle = tg; g.beginPath(); g.ellipse(cx, top, w / 2, ry, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    if (o.slot) { g.fillStyle = 'rgba(40,25,5,.55)'; g.beginPath(); g.moveTo(cx - 1.6, top); g.lineTo(cx + 1.6, top); g.lineTo(cx + 1.6, top + h * .55); g.lineTo(cx - 1.6, top + h * .55); g.fill(); }
    g.restore();
  };
  /* 立体螺旋弹簧：轴线从 (x1,y1) 到 (x2,y2)，半径 R、圈数 n；后半圈暗、前半圈亮 */
  M.helix = (g, x1, y1, x2, y2, R, n, o = {}) => {
    const L = Math.hypot(x2 - x1, y2 - y1); if (L < 2) return; const ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux, tilt = o.tilt ?? .32;
    const tone = M.TONES[o.tone || 'steel'], lead = Math.min(6, L * .08), body = L - 2 * lead, steps = n * 24;
    const pt = t => { const a = t * n * Math.PI * 2, along = lead + body * t + Math.sin(a) * R * tilt; return [x1 + ux * along + px * R * Math.cos(a), y1 + uy * along + py * R * Math.cos(a), Math.sin(a)]; };
    const w = o.w || 2.4;
    for (const pass of [0, 1]) { for (let i = 0; i < steps; i++) { const a = pt(i / steps), b = pt((i + 1) / steps), z = (a[2] + b[2]) / 2, front = z > 0; if (front !== (pass === 1)) continue;
      g.lineCap = 'round';
      if (front) { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = w + 1.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        const ang = (i / steps) * n * Math.PI * 2, hi = Math.max(0, Math.cos(ang - Math.PI * .5 + .6)); g.strokeStyle = K.mix(tone[2], .15 + .75 * hi); g.lineWidth = w; }
      else { g.strokeStyle = K.mix(tone[2], -.25); g.lineWidth = w * .8; }
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } }
    const s0 = pt(0), s1 = pt(1); g.save(); g.strokeStyle = tone[1]; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(s0[0], s0[1]); g.moveTo(s1[0], s1[1]); g.lineTo(x2, y2); g.stroke(); g.restore();
  };
  /* 立体平台（铸铁底座、木块等）：前面 + 透视顶面；底面前沿中心 (cx, y) */
  M.slab = (g, cx, y, w, h, d, kind = 'iron', o = {}) => {
    const x = cx - w / 2, T = M.TONES[kind] || null; M.shadow(g, cx + 3, y + 2, w * 1.1, 12, .4);
    g.save(); g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + d, y - h - d * .5); g.lineTo(x + w + d, y - h - d * .5); g.lineTo(x + w, y - h); g.closePath();
    g.fillStyle = T ? T[1] : K.mix(o.col || '#c08a52', .15); g.fill(); g.restore();
    g.save(); g.beginPath(); g.moveTo(x + w, y - h); g.lineTo(x + w + d, y - h - d * .5); g.lineTo(x + w + d, y - d * .5); g.lineTo(x + w, y); g.closePath(); g.fillStyle = T ? T[2] : K.mix(o.col || '#c08a52', -.35); g.fill(); g.restore();
    if (T) M.metal(g, x, y - h, w, h, { tone: kind, r: 1.5, brushed: kind !== 'iron', flat: true }); else M.wood(g, x, y - h, w, h, { col: o.col, r: 1, flat: true });
  };
  M.engrave = (g, text, x, y, o = {}) => { g.save(); g.font = `${o.bold ? 700 : 600} ${o.size || 10}px ${SF}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillText(text, x, y + .8); g.fillStyle = o.col || 'rgba(20,22,26,.85)'; g.fillText(text, x, y); g.restore(); };

  /* ---------- 标签布局引擎：所有标签在一帧最后统一摆放，避开箭头、曲线、物体与其他标签 ----------
     坐标统一换算到 CSS 像素（经 g.getTransform），因此在任何平移/旋转/缩放下都正确。
     K.label(g, str, ax, ay, {col, size, dir:[ux,uy], plate, lead}) 把标签排进队列；K.obstacle* 登记障碍。 */
  K.obs = []; K.lq = [];
  const DPR = () => window.devicePixelRatio || 1;
  const toCss = (g, x, y) => { const m = g.getTransform(), d = DPR(); return [(m.a * x + m.c * y + m.e) / d, (m.b * x + m.d * y + m.f) / d]; };
  const scaleOf = g => { const m = g.getTransform(); return Math.hypot(m.a, m.b) / DPR(); };
  K.obsSeg = (g, x1, y1, x2, y2, w = 3) => { const a = toCss(g, x1, y1), b = toCss(g, x2, y2); K.obs.push({ t: 's', x1: a[0], y1: a[1], x2: b[0], y2: b[1], w: w * scaleOf(g) / 2 + 3 }); };
  K.obsRect = (g, x, y, w, h, wt = .6) => { const a = toCss(g, x, y), b = toCss(g, x + w, y + h), c = toCss(g, x + w, y), d = toCss(g, x, y + h); const xs = [a[0], b[0], c[0], d[0]], ys = [a[1], b[1], c[1], d[1]]; K.obs.push({ t: 'r', x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), wt }); };
  /* 长曲线只按约 48 段登记障碍（标签避让足够准确，又不拖慢每帧排版） */
  K.obsPoly = (g, pts, w = 2) => { const n = pts.length, st = Math.max(1, Math.ceil((n - 1) / 48)); let j = 0; for (let i = st; i < n + st - 1; i += st) { const k = Math.min(i, n - 1); K.obsSeg(g, pts[j][0], pts[j][1], pts[k][0], pts[k][1], w); j = k; if (k === n - 1) break; } };
  K.label = (g, str, ax, ay, o = {}) => { const a = toCss(g, ax, ay), sc = scaleOf(g); K.lq.push({ str, ax: a[0], ay: a[1], col: o.col || PAL.fg, size: (o.size || 18) * sc, dir: o.dir ? (() => { const m = g.getTransform(), dx = m.a * o.dir[0] + m.c * o.dir[1], dy = m.b * o.dir[0] + m.d * o.dir[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; })() : null, plate: o.plate !== false, lead: o.lead !== false, bold: o.bold !== false, gap: (o.gap ?? 8) * sc, fixed: !!o.fixed, prio: o.prio || 0, pcol: o.plateCol || null }); };
  function segRectDist(s, r) { // 线段与矩形是否相交（含线宽）
    const cx = Math.max(r.x - s.w, Math.min((s.x1 + s.x2) / 2, r.x + r.w + s.w));
    const ex = r.x - s.w, ey = r.y - s.w, ew = r.w + 2 * s.w, eh = r.h + 2 * s.w;
    const inside = (x, y) => x >= ex && x <= ex + ew && y >= ey && y <= ey + eh; if (inside(s.x1, s.y1) || inside(s.x2, s.y2)) return true;
    const edges = [[ex, ey, ex + ew, ey], [ex + ew, ey, ex + ew, ey + eh], [ex + ew, ey + eh, ex, ey + eh], [ex, ey + eh, ex, ey]];
    const cross = (a, b, c, d) => { const d1 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d2 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]), d3 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d4 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); return d1 * d2 < 0 && d3 * d4 < 0; };
    return edges.some(e => cross([s.x1, s.y1], [s.x2, s.y2], [e[0], e[1]], [e[2], e[3]]));
  }
  const ovl = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const LMEM = new Map(); let LSEC = null;
  /* 文字描边光晕：用背景色勾一圈细边，不加底色块，不遮挡箭头和物体 */
  K.halo = (g, str, x, y, size, bold) => { const c = PAL.dark ? 'rgba(20,21,24,.92)' : 'rgba(255,255,255,.95)', r = Math.max(1.4, size * .09); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; drawRich(g, str, x + Math.cos(a) * r, y + Math.sin(a) * r, { size, bold, align: 'center', color: c }); } };
  K.flushLabels = g => {
    if (LSEC !== K.sec) { LMEM.clear(); LSEC = K.sec; }
    const d = DPR(); g.save(); g.setTransform(d, 0, 0, d, 0, 0);
    const placed = [], Wc = K.W, Hc = K.H, seen = {};
    K.lq.sort((a, b) => b.prio - a.prio);
    for (const L of K.lq) {
      const tw = layRich(g, L.str, L.size, L.bold).w + (L.plate ? 12 : 4), th = L.size * 1.18 + (L.plate ? 6 : 0);
      let best = null;
      const base = L.dir ? Math.atan2(L.dir[1], L.dir[0]) : -Math.PI / 4;
      const tryAt = (cx, cy, pen0) => {
        const r = { x: cx - tw / 2, y: cy - th / 2, w: tw, h: th }; let pen = pen0;
        if (r.x < 2 || r.y < 2 || r.x + r.w > Wc - 2 || r.y + r.h > Hc - 2) pen += 4000;
        placed.forEach(p => { pen += ovl(r, p) * 40; });
        K.obs.forEach(o => { if (o.t === 's') { if (segRectDist(o, r)) pen += 2600; } else pen += ovl(r, o) * o.wt * 5; });
        if (prev && !L.fixed) pen += Math.min(260, Math.hypot(cx - L.ax - prev[0], cy - L.ay - prev[1]) * 3);
        if (!best || pen < best.pen) best = { r, pen, cx, cy };
      };
      /* 位置记忆：有方向的标签按“沿箭头/垂直箭头”记，箭头转动时标签跟着转；每帧仍检查遮挡，被挡住才换位置 */
      const k0 = L.str + '|' + L.col, kn = (seen[k0] = (seen[k0] || 0) + 1), key = k0 + '|' + kn, mem = LMEM.get(key), ux = L.dir ? L.dir[0] : 1, uy = L.dir ? L.dir[1] : 0;
      const prev = mem ? [mem[0] * ux - mem[1] * uy, mem[0] * uy + mem[1] * ux] : null;
      if (L.fixed) tryAt(L.ax, L.ay, 0);
      else {
        if (prev) tryAt(L.ax + prev[0], L.ay + prev[1], -200);
        const rad0 = L.gap + Math.hypot(tw, th) / 2 * .62;
        [1, 1.45, 2.1, 3].forEach((k, ri) => { for (let i = 0; i < 16; i++) { const off = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 8, a = base + off; tryAt(L.ax + Math.cos(a) * rad0 * k, L.ay + Math.sin(a) * rad0 * k, Math.abs(off) * 22 + ri * 70); } });
      }
      placed.push(best.r); { const dx = best.cx - L.ax, dy = best.cy - L.ay; LMEM.set(key, [dx * ux + dy * uy, -dx * uy + dy * ux]); }
      const far = Math.hypot(best.cx - L.ax, best.cy - L.ay) > L.gap + Math.hypot(tw, th) * .7;
      if (L.lead && far) { g.save(); g.strokeStyle = K.alpha(L.col[0] === '#' ? L.col : '#888888', .55); g.lineWidth = 1.2; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(L.ax, L.ay); g.lineTo(best.cx, best.cy); g.stroke(); g.restore(); }
      if (L.pcol) drawRich(g, L.str, best.cx, best.cy, { size: L.size, bold: L.bold, align: 'center', color: L.col, plate: L.pcol, padX: 6, padY: 3 });
      else drawRich(g, L.str, best.cx, best.cy, { size: L.size, bold: L.bold, align: 'center', color: L.col });
    }
    g.restore(); K.lq = []; K.obs = [];
  };

  /* ---------- 受力分析（统一规范） ----------
     kind：f 力（红）· net 合力（金，加粗）· comp 分力（红虚线、细）· v 速度（青）· a 加速度（绿）· cent 向心力（紫）
     K.force(g, x, y, dx, dy, label, kind, o)：从作用点 (x, y) 画到 (x+dx, y+dy)（屏幕像素）
     K.fbd(g, cx, cy, list, o)：受力图。list 项 {fx, fy}（牛，y 向上为正）或 {dx, dy}（像素），加 label、kind；
        o.scale 像素/牛，o.min 最短 26，o.max 最长；默认在作用点画重心点；标签自动避让。 */
  const KSTYLE = { f: { c: 'red', w: 3.4 }, net: { c: 'gold', w: 4.2 }, comp: { c: 'red', w: 2.2, dash: [6, 4], head: 11, a: .8 }, v: { c: 'cyan', w: 3.4 }, a: { c: 'green', w: 3.4 }, cent: { c: 'purple', w: 3.6 } };
  K.kindColor = kind => PAL[(KSTYLE[kind] || KSTYLE.f).c];
  K.force = (g, x, y, dx, dy, label, kind = 'f', o = {}) => {
    const st = KSTYLE[kind] || KSTYLE.f, col = o.col || PAL[st.c];
    g.save(); if (st.a) g.globalAlpha = st.a;
    K.arrow(g, x, y, x + dx, y + dy, col, { w: o.w || st.w, dash: st.dash, head: st.head || 15 });
    g.restore();
    if (label) K.label(g, label, x + dx, y + dy, { col, size: o.size || 18, dir: [dx, dy] });
    return { x: x + dx, y: y + dy };
  };
  function placeLabel(g, x, y, dx, dy, label, col, taken, size) {
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux, sz = size || 15.5;
    const tw = K.tw(g, label, sz, true) + 10, th = sz + 8;
    const cands = [[x + dx + ux * (tw / 2 + 6), y + dy + uy * (th / 2 + 4)], [x + dx * .78 + px * (th * .5 + tw * .5 * Math.abs(py) + 8), y + dy * .78 + py * (th * .5 + 8)], [x + dx * .78 - px * (th * .5 + tw * .5 * Math.abs(py) + 8), y + dy * .78 - py * (th * .5 + 8)], [x + dx + ux * (tw / 2 + 6) + px * th, y + dy + uy * (th / 2 + 4) + py * th], [x + dx + ux * (tw / 2 + 6) - px * th, y + dy + uy * (th / 2 + 4) - py * th], [x + dx * .5 + px * (th * .5 + tw * .5 + 10), y + dy * .5 + py * (th * .5 + 10)], [x + dx * .5 - px * (th * .5 + tw * .5 + 10), y + dy * .5 - py * (th * .5 + 10)]];
    const hit = (cx, cy) => taken.some(r => Math.abs(cx - r.x) < (tw + r.w) / 2 && Math.abs(cy - r.y) < (th + r.h) / 2);
    let c = cands.find(([cx, cy]) => !hit(cx, cy)) || cands[0];
    taken.push({ x: c[0], y: c[1], w: tw, h: th });
    K.text(g, label, c[0], c[1], { size: sz, bold: true, align: 'center', color: col, plate: true });
  }
  K.fbd = (g, cx, cy, list, o = {}) => {
    const sc = o.scale || 6, mn = o.min ?? 26, mx = o.max ?? 170, taken = o.taken || [];
    const vec = it => { let dx, dy; if (it.dx != null) { dx = it.dx; dy = it.dy; } else { dx = it.fx * sc; dy = -it.fy * sc; } const L = Math.hypot(dx, dy); if (L < .5) return null; if (Math.abs(dx) < L * .012) dx = 0; if (Math.abs(dy) < L * .012) dy = 0; const Lc = K.clamp(L, mn, mx); return [dx / L * Lc, dy / L * Lc]; };
    const order = { comp: 0, f: 1, cent: 2, a: 3, v: 3, net: 4 };
    const items = list.map(it => Object.assign({}, it, { kind: it.kind || 'f' })).sort((a, b) => order[a.kind] - order[b.kind]);
    const vs = items.map(it => [it, vec(it)]).filter(p => p[1]);
    const enlarged = [];
    items.forEach(it => { let L; if (it.dx != null) L = Math.hypot(it.dx, it.dy); else L = Math.hypot(it.fx, it.fy) * sc; if (L > .5 && L < mn && it.label) enlarged.push(it.label); });
    // 同向共线的力不错开（受力图标准：共点、不偏移）：先画长的，再画短的，两个箭头都看得见
    vs.sort((p, q) => (order[p[0].kind] - order[q[0].kind]) || (Math.hypot(...q[1]) - Math.hypot(...p[1])));
    vs.forEach(([it, [dx, dy]]) => { const st = KSTYLE[it.kind] || KSTYLE.f, col = it.col || PAL[st.c]; g.save(); if (st.a) g.globalAlpha = st.a; K.arrow(g, it.x ?? cx, it.y ?? cy, (it.x ?? cx) + dx, (it.y ?? cy) + dy, col, { w: st.w, dash: st.dash, head: st.head || 15 }); g.restore(); });
    if (o.dot !== false) K.cg(g, cx, cy);
    vs.forEach(([it, [dx, dy]]) => { if (it.label) K.label(g, it.label, (it.x ?? cx) + dx, (it.y ?? cy) + dy, { col: it.col || K.kindColor(it.kind), size: o.size || 18, dir: [dx, dy] }); });
    taken.enlarged = enlarged;
    return taken;
  };

  /* 坐标系：返回 {X, Y, ix, iy}；xl/yl 用“物理量/单位”写法 */
  K.axes = (g, o) => {
    const { x, y, w, h } = o, x0 = o.x0 ?? 0, x1 = o.x1, y0 = o.y0 ?? 0, y1 = o.y1;
    const X = v => x + (v - x0) / (x1 - x0) * w, Y = v => y + h - (v - y0) / (y1 - y0) * h;
    const xs = o.xt || K.nice(x1 - x0), ys = o.yt || K.nice(y1 - y0);
    g.save(); g.lineWidth = 1;
    if (o.grid !== false) {
      g.strokeStyle = PAL.grid;
      for (let v = Math.ceil(x0 / xs * 2) * xs / 2; v <= x1 + 1e-9; v += xs / 2) { g.beginPath(); g.moveTo(X(v), y); g.lineTo(X(v), y + h); g.stroke(); }
      for (let v = Math.ceil(y0 / ys * 2) * ys / 2; v <= y1 + 1e-9; v += ys / 2) { g.beginPath(); g.moveTo(x, Y(v)); g.lineTo(x + w, Y(v)); g.stroke(); }
    }
    const ax = Y(Math.max(y0, Math.min(y1, 0))), ay = X(Math.max(x0, Math.min(x1, 0)));
    K.arrow(g, x - 4, ax, x + w + 14, ax, PAL.fg, { w: 1.5, head: 9, thin: true });
    K.arrow(g, ay, y + h + 4, ay, y - 14, PAL.fg, { w: 1.5, head: 9, thin: true });
    const dec = v => { v = Math.abs(v); for (let d = 0; d < 5; d++) { if (Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6) return d; } return 4; };
    for (let v = Math.ceil(x0 / xs) * xs; v <= x1 + 1e-9; v += xs) { if (Math.abs(v) < 1e-12 && o.noZero) continue; g.strokeStyle = PAL.fg; g.beginPath(); g.moveTo(X(v), ax); g.lineTo(X(v), ax + 4); g.stroke(); K.text(g, '$' + K.fmt(v, dec(xs)) + '$', X(v), ax + 15, { size: 12.5, align: 'center', color: PAL.muted }); }
    for (let v = Math.ceil(y0 / ys) * ys; v <= y1 + 1e-9; v += ys) { if (Math.abs(v) < 1e-12) continue; g.strokeStyle = PAL.fg; g.beginPath(); g.moveTo(ay - 4, Y(v)); g.lineTo(ay, Y(v)); g.stroke(); K.text(g, '$' + K.fmt(v, dec(ys)) + '$', ay - 7, Y(v), { size: 12.5, align: 'right', color: PAL.muted }); }
    if (o.xl) K.text(g, o.xl, x + w + 12, ax + 33, { size: 14, align: 'right', color: PAL.fg });
    if (o.yl) K.text(g, o.yl, ay + 8, y - 10, { size: 14, color: PAL.fg });
    g.restore();
    return { X, Y, ix: px => x0 + (px - x) / w * (x1 - x0), iy: py => y0 + (y + h - py) / h * (y1 - y0), x0, x1, y0, y1, box: o };
  };
  K.fitLine = (g, ax, f, col, o = {}) => { if (!f) return; const xa = o.from ?? ax.x0, xb = o.to ?? ax.x1; K.line(g, [[ax.X(xa), ax.Y(f.k * xa + f.b)], [ax.X(xb), ax.Y(f.k * xb + f.b)]], col, o.w || 2, o.dash); };
  K.hit = (p, x, y, r = 16) => p && Math.hypot(p.x - x, p.y - y) <= r;

  /* ---------- 侧栏控件 ---------- */
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  K.el = el;
  K.fold = (parent, title, open = false) => { const c = el('details', 'card'); if (open) c.open = true; c.appendChild(el('summary', '', K.r(title))); parent.appendChild(c); return c; };
  K.card = (parent, title) => { const c = el('section', 'card'); if (title) c.appendChild(el('h3', '', K.r(title))); parent.appendChild(c); return c; };
  K.html = (parent, html, cls) => { const d = el('div', cls || '', K.r(html)); parent.appendChild(d); return d; };
  K.slider = (parent, o) => {
    const w = el('div', 'ctl'); const id = 'k' + Math.random().toString(36).slice(2, 8);
    w.innerHTML = `<label for="${id}">${K.r(o.label)}</label><input id="${id}" type="range" min="${o.min}" max="${o.max}" step="${o.step || 1}" value="${o.value}"><output></output>`;
    parent.appendChild(w); const inp = w.querySelector('input'), out = w.querySelector('output');
    const show = () => { out.innerHTML = K.r('$' + K.fmt(+inp.value, o.dec ?? 0) + (o.unit ? (/^[°′″%]/.test(o.unit) ? '' : ' ') + o.unit : '') + '$'); };
    inp.addEventListener('input', () => { show(); o.on && o.on(+inp.value); }); show();
    return { el: w, get: () => +inp.value, set: v => { inp.value = v; show(); }, input: inp };
  };
  K.seg = (parent, o) => {
    const w = el('div', 'row2'); if (o.label) w.appendChild(el('span', 'seglab', K.r(o.label)));
    const s = el('div', 'seg'); w.appendChild(s); parent.appendChild(w); let val = o.value;
    o.opts.forEach(([v, l]) => { const b = el('button', '', K.r(l)); b.type = 'button'; b.dataset.v = v; b.onclick = () => { set(v); o.on && o.on(v); }; s.appendChild(b); });
    function set(v) { val = v; s.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v == String(v))); }
    set(val); return { el: w, get: () => val, set };
  };
  K.btns = (parent, list) => { const w = el('div', 'row2'); parent.appendChild(w); return list.map(([l, fn, o = {}]) => { const b = el('button', 'btn' + (o.primary ? ' primary' : ''), K.r(l)); b.type = 'button'; b.onclick = fn; w.appendChild(b); return b; }); };
  K.check = (parent, label, val, on) => { const w = el('label', 'row2 tip'); w.style.cursor = 'pointer'; w.innerHTML = `<input type="checkbox" ${val ? 'checked' : ''}><span>${K.r(label)}</span>`; parent.appendChild(w); const i = w.querySelector('input'); i.onchange = () => on && on(i.checked); return { get: () => i.checked, set: v => i.checked = v }; };
  K.read = (parent, rows) => { const w = el('div', 'read'); const map = {}; rows.forEach(([l, id]) => { w.appendChild(el('span', '', K.r(l))); const b = el('b'); map[id] = b; w.appendChild(b); }); parent.appendChild(w); return (id, v) => { if (map[id]) map[id].innerHTML = K.r(v); }; };
  K.table = (parent, heads) => { const t = el('table', 'tbl'); t.innerHTML = '<thead><tr>' + heads.map(h => `<th>${K.r(h)}</th>`).join('') + '</tr></thead><tbody></tbody>'; parent.appendChild(t); const tb = t.querySelector('tbody'); return { el: t, set: (rows, hl) => { tb.innerHTML = rows.length ? rows.map((r, i) => `<tr class="${i === hl ? 'hl' : ''}">` + r.map(c => `<td>${K.r(c)}</td>`).join('') + '</tr>').join('') : `<tr><td colspan="${heads.length}" class="tip" style="font-family:var(--f-body)">暂无数据</td></tr>`; } }; };
  K.steps = (parent, items) => { const ol = el('ol', 'steps'); ol.innerHTML = items.map(s => `<li>${K.r(s)}</li>`).join(''); parent.appendChild(ol); const lis = [...ol.children]; const set = i => lis.forEach((li, j) => { li.classList.toggle('done', j < i); li.classList.toggle('now', j === i); }); set(0); return set; };
  K.list = (parent, items, ordered) => { const l = el(ordered ? 'ol' : 'ul'); l.innerHTML = items.map(s => `<li>${K.r(s)}</li>`).join(''); parent.appendChild(l); return l; };
  /* 单选小测：qs = [{q, opts:[...], a, ex}] */
  K.quiz = (parent, qs) => {
    const w = el('div', 'qz'); parent.appendChild(w);
    qs.forEach((Q, qi) => {
      const d = el('div', 'q'); d.innerHTML = `<div class="stem">${qi + 1}. ${K.r(Q.q)}</div><div class="opts"></div><div class="ex" hidden></div>`;
      const box = d.querySelector('.opts'), ex = d.querySelector('.ex');
      Q.opts.forEach((o, i) => { const b = el('button', 'opt', K.r(String.fromCharCode(65 + i) + '. ' + o)); b.type = 'button'; b.onclick = () => { box.querySelectorAll('.opt').forEach((x, j) => { x.classList.toggle('ok', j === Q.a); x.classList.toggle('no', j === i && i !== Q.a); }); ex.hidden = false; ex.innerHTML = K.r((i === Q.a ? '<b>正确。</b>' : `<b>正确答案是 ${String.fromCharCode(65 + Q.a)}。</b>`) + Q.ex); }; box.appendChild(b); });
      w.appendChild(d);
    });
    return w;
  };

  /* ---------- 显示选项（按需显示物理量） ----------
     const D = K.disp(card, [['v','速度 $v$',true],['a','加速度 $a$',false],...], {label:'显示', on})；在 draw 中用 D.v 判断 */
  K.disp = (parent, defs, o = {}) => {
    const w = el('div', 'chips'); if (o.label !== false) w.appendChild(el('span', 'seglab', o.label || '显示'));
    const st = {}; parent.appendChild(w);
    /* 用户要求：受力、速度、加速度等矢量一律默认不显示，由老师点开 */
    /* 用户要求：受力、速度、加速度、各种坐标图像一律默认不显示，由老师点开 */
    const VEC = /受力|[合分拉压支摩弹重引浮安洛电磁]力|力的|速度|加速度|动量|冲量|矢量|分解|\$\s*(@[a-z]\{)?\s*[vaFGfpI]|\b[vaF]\b/, KEEP = /轨迹|网格|刻度|名称|标尺/, GRAPH = /图|曲线/, NOTG = /示意图|电路图|实物图|受力图/;
    const HARD = /受力|矢量|力的图示|分解|合力/;
    defs.forEach(d => { if (d[2] && !o.keep && !(o.keepKeys || []).includes(d[0]) && (HARD.test(d[1]) || (GRAPH.test(d[1]) && !NOTG.test(d[1])) || (VEC.test(d[1]) && !KEEP.test(d[1])))) d[2] = false; });
    defs.forEach(([k, l, v]) => { st[k] = !!v; const b = el('button', 'chip2', K.r(l)); b.type = 'button'; b.setAttribute('aria-pressed', st[k]); b.onclick = () => { st[k] = !st[k]; b.setAttribute('aria-pressed', st[k]); o.on && o.on(k, st[k]); }; w.appendChild(b); st['_b_' + k] = b; });
    Object.defineProperty(st, 'set', { value: (k, v) => { st[k] = !!v; st['_b_' + k] && st['_b_' + k].setAttribute('aria-pressed', !!v); } });
    Object.defineProperty(st, 'all', { value: v => defs.forEach(([k]) => st.set(k, v)) });
    return st;
  };
  /* ---------- 状态框：描述“此刻正在发生什么”，关键时刻加一行红字 ---------- */
  K.status = parent => { const d = el('div', 'status'); parent.appendChild(d); return (html, key) => { d.innerHTML = K.r(html || '') + (key ? `<div class="key">${K.r(key)}</div>` : ''); }; };
  /* ---------- 播放控制：进入时停在 t = 0，不自动播放 ----------
     const P = K.player(card, {T: () => 总时长, stages: () => [t1, t2], speeds: [.25,.5,1,2], speed: 1, onSeek});
     在 step(dt) 中调用 P.tick(dt)；P.t 为当前时间。 */
  K.player = (parent, o = {}) => {
    const P = { t: 0, playing: false, speed: o.speed || 1, done: false };
    /* 播放器固定在画面下方的工具条里（一屏可见，不用下滑）；同一环节第二个播放器仍放在侧栏 */
    const dock = document.getElementById('dock'), w = el('div', 'player'); w._card = parent;
    if (dock && !o.inSide) { const old = dock.querySelector('.player.docked'); if (old && old._card && !old._card.isConnected) old.remove(); }
    if (dock && !dock.querySelector('.player') && !o.inSide) { dock.innerHTML = ''; w.classList.add('docked'); dock.appendChild(w); } else parent.appendChild(w);
    w.innerHTML = `<div class="row2"><button type="button" class="btn primary" data-a="play">▶ 播放</button><button type="button" class="btn" data-a="step">单步</button><button type="button" class="btn" data-a="reset">回到开始</button></div>
      <div class="tl"><input type="range" min="0" max="1000" value="0" aria-label="时间"><div class="ticks"></div></div><div class="row2 spd"><span class="seglab">倍速</span><div class="seg"></div></div>`;
    const bp = w.querySelector('[data-a=play]'), rng = w.querySelector('input'), ticks = w.querySelector('.ticks'), seg = w.querySelector('.seg');
    (o.speeds || [.25, .5, 1, 2]).forEach(v => { const b = el('button', '', K.r(`$${v}×$`)); b.type = 'button'; b.dataset.v = v; b.onclick = () => { P.speed = v; seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.v === v)); }; seg.appendChild(b); });
    seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.v === P.speed));
    const T = () => Math.max(1e-6, o.T ? o.T() : 1);
    const label = () => { bp.textContent = P.playing ? '❚❚ 暂停' : (P.t >= T() - 1e-9 && P.t > 0 ? '↻ 重播' : '▶ 播放'); };
    const sync = () => { rng.value = Math.round(P.t / T() * 1000); label(); };
    P.play = () => { if (P.t >= T() - 1e-9) P.t = 0; P.playing = true; label(); o.onPlay && o.onPlay(); };
    P.pause = () => { P.playing = false; label(); };
    P.reset = () => { P.playing = false; P.t = 0; sync(); o.onSeek && o.onSeek(0); };
    P.seek = t => { P.t = K.clamp(t, 0, T()); sync(); o.onSeek && o.onSeek(P.t); };
    P.tick = dt => { if (!P.playing) return; P.t += dt * P.speed; if (P.t >= T()) { P.t = T(); P.playing = false; o.onEnd && o.onEnd(); } sync(); };
    P.stepOnce = () => { P.pause(); const st = (o.stages ? o.stages() : []).filter(x => x > P.t + 1e-6).sort((a, b) => a - b); P.seek(st.length ? st[0] : Math.min(T(), P.t + (o.dt || T() / 20))); };
    P.ticks = () => { ticks.innerHTML = (o.stages ? o.stages() : []).map(x => `<i style="left:${x / T() * 100}%"></i>`).join(''); };
    bp.onclick = () => P.playing ? P.pause() : P.play();
    w.querySelector('[data-a=step]').onclick = P.stepOnce; w.querySelector('[data-a=reset]').onclick = P.reset;
    rng.oninput = () => { P.pause(); P.seek(rng.value / 1000 * T()); };
    P.el = w; P.ticks(); sync(); return P;
  };
  /* ---------- 分层练习（基础 · 提高 · 拓展） ----------
     K.drill(parent, { tiers: [[gen...],[gen...],[gen...]], onChange(q), onReveal(q) })
     gen() 返回 q = { tag:'题型名', stem:'题干（关键条件用 <span class="hl">…</span>）', parts:[
        {q:'小题', kind:'choice', opts:['…'], a: 0, why:['选项解析…']}  或  {q:'小题', kind:'num', a: 数值, tol: 相对误差(默认 .02), unit:'$@r{m/s}$'} ],
        hints:['第一步…','第二步…'], sol:['完整解析…'], data:{ 供画布使用 } }
     画布用 drill.q、drill.revealed、drill.hint 绘制题图与演示。 */
  K.drill = (parent, o) => {
    K._drillTiers = o.tiers;
    /* 按节拆分时只保留本节的题型（按生成题目的 tag 匹配）；某一层为空时借用其他层的同节题型 */
    if (window.__PART && window.__PART.tags) {
      const re = new RegExp(window.__PART.tags), ok = g => { for (let i = 0; i < 4; i++) { try { const q = g(); if (q && re.test(q.tag || '')) return true; } catch (e) {} } return false; };
      const ft = o.tiers.map(t => t.filter(ok)), all = [].concat(...ft);
      if (all.length) o = Object.assign({}, o, { tiers: ft.map(t => t.length ? t : all) });
    }
    const D = { q: null, revealed: false, hint: 0, tier: 0, auto: true, score: [0, 0], streak: 0 };
    const bags = o.tiers.map(() => []);
    const draw = t => { if (!bags[t].length) bags[t] = o.tiers[t].map((_, i) => i).sort(() => Math.random() - .5); return o.tiers[t][bags[t].pop()]; };
    const w = el('div', 'drill'); parent.appendChild(w);
    w.innerHTML = `<div class="row2"><div class="seg tiers"></div><span class="score"></span></div><div class="dq"></div>
      <div class="row2 dbtns"><button type="button" class="btn" data-a="hint">提示一步</button><button type="button" class="btn" data-a="sol">显示答案并演示</button><button type="button" class="btn primary" data-a="next">下一题</button></div><div class="dhint"></div><div class="dsol" hidden></div>`;
    const tiers = w.querySelector('.tiers'), dq = w.querySelector('.dq'), dh = w.querySelector('.dhint'), ds = w.querySelector('.dsol'), sc = w.querySelector('.score');
    [['a', '自动'], [0, '基础'], [1, '提高'], [2, '拓展']].forEach(([v, l]) => { const b = el('button', '', l); b.type = 'button'; b.dataset.v = v; b.onclick = () => { D.auto = v === 'a'; if (!D.auto) D.tier = v; syncT(); next(); }; tiers.appendChild(b); });
    const syncT = () => tiers.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', D.auto ? b.dataset.v === 'a' : b.dataset.v == D.tier));
    const upd = () => { sc.innerHTML = `${['基础', '提高', '拓展'][D.tier]} · 答对 ${D.score[0]} / ${D.score[1]}`; };
    function render() {
      const q = D.q; dh.innerHTML = ''; ds.hidden = true; ds.innerHTML = '';
      dq.innerHTML = `<div class="tag">${K.r(q.tag || '')}</div><div class="stem">${K.r(q.stem)}</div>` + q.parts.map((p, i) => `<div class="part" data-i="${i}"><div class="pq">${q.parts.length > 1 ? `（${i + 1}）` : ''}${K.r(p.q || '')}</div>` +
        (p.kind === 'num' ? `<div class="row2"><input class="numin" type="text" inputmode="decimal" placeholder="填数值"><span>${K.r(p.unit || '')}</span><button type="button" class="btn" data-ok>提交</button></div>`
          : `<div class="opts">${p.opts.map((t, j) => `<button type="button" class="opt" data-j="${j}">${String.fromCharCode(65 + j)}. ${K.r(t)}</button>`).join('')}</div>`) + `<div class="fb"></div></div>`).join('');
      q.parts.forEach((p, i) => {
        const pe = dq.querySelector(`.part[data-i="${i}"]`), fb = pe.querySelector('.fb');
        const done = ok => { if (p.done) return; p.done = true; p.ok = ok; D.score[1]++; if (ok) D.score[0]++; upd(); if (q.parts.every(x => x.done)) finish(); };
        if (p.kind === 'num') { const inp = pe.querySelector('input'), go = () => { const v = parseFloat(inp.value.replace('−', '-')); if (!isFinite(v)) return; const ok = Math.abs(v - p.a) <= Math.abs(p.a) * (p.tol ?? .02) + 1e-9; fb.innerHTML = K.r(ok ? '<b class="ok">正确。</b>' : `<b class="no">不对。</b>正确答案 $@k{${(p.dec != null ? K.fmt(p.a, p.dec) : K.sig(p.a, 3))}} ${(p.unit || '').replace(/\$/g, '')}$`); inp.disabled = true; done(ok); }; pe.querySelector('[data-ok]').onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); }; }
        else pe.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (p.done) return; const j = +b.dataset.j, ok = j === p.a; pe.querySelectorAll('.opt').forEach((x, k) => { x.classList.toggle('ok', k === p.a); x.classList.toggle('no', k === j && !ok); }); fb.innerHTML = K.r((ok ? '<b class="ok">正确。</b>' : `<b class="no">不对，</b>正确答案是 ${String.fromCharCode(65 + p.a)}。`) + (p.why ? (p.why[j] || '') + (ok ? '' : ' ' + (p.why[p.a] || '')) : '')); done(ok); });
      });
      upd();
    }
    function finish() { const ok = D.q.parts.every(p => p.ok); D.streak = ok ? D.streak + 1 : 0; if (D.auto) { if (D.streak >= 3 && D.tier < 2) { D.tier++; D.streak = 0; } else if (!ok && D.tier > 0 && Math.random() < .35) D.tier--; } reveal(); }
    function reveal() { D.revealed = true; ds.hidden = false; ds.innerHTML = K.r((D.q.sol || []).map(x => `<p>${x}</p>`).join('')); o.onReveal && o.onReveal(D.q); }
    function next() { D.revealed = false; D.hint = 0; let q, n = 0; do { q = draw(D.tier)(); } while (!q && ++n < 20); D.q = q; render(); o.onChange && o.onChange(q); }
    w.querySelector('[data-a=hint]').onclick = () => { const hs = D.q.hints || []; if (D.hint < hs.length) { D.hint++; dh.innerHTML = hs.slice(0, D.hint).map((h, i) => `<p><b>第 ${i + 1} 步</b> ${K.r(h)}</p>`).join(''); o.onHint && o.onHint(D.q, D.hint); } };
    w.querySelector('[data-a=sol]').onclick = () => { D.q.parts.forEach((p, i) => { if (!p.done) { p.done = true; p.ok = false; const pe = dq.querySelector(`.part[data-i="${i}"]`); if (p.kind !== 'num') pe.querySelectorAll('.opt').forEach((x, k) => x.classList.toggle('ok', k === p.a)); pe.querySelector('.fb').innerHTML = K.r(p.kind === 'num' ? `正确答案 $@k{${(p.dec != null ? K.fmt(p.a, p.dec) : K.sig(p.a, 3))}} ${(p.unit || '').replace(/\$/g, '')}$` : (p.why ? p.why[p.a] || '' : '')); } }); reveal(); };
    w.querySelector('[data-a=next]').onclick = next;
    D.next = next; syncT(); next(); return D;
  };

  /* ---------- 外壳 ---------- */
  K.run = cfg => {
    /* 按节拆分：同一份源码通过 window.__PART = {title, sub, ids:[环节 id], tags:'练习题型正则'} 生成只含本节环节的模型 */
    const PT = window.__PART;
    if (PT) { const ss = cfg.sections.filter(x => PT.ids.includes(x.id)); cfg = Object.assign({}, cfg, { title: PT.title || cfg.title, sub: PT.sub || cfg.sub, sections: ss.length ? ss : cfg.sections }); }
    K._secs = cfg.sections;
    readPal();
    document.title = cfg.title;
    document.body.innerHTML = `<div class="app" id="app">
      <header class="top"><div class="brand"><h1>${K.r(cfg.title)}</h1><small>${K.r(cfg.sub || '')}</small></div>
        <nav class="tabs" id="tabs" role="tablist"></nav>
        <div class="row2">${cfg.real ? '<div class="seg realseg" id="realSeg" role="group" aria-label="显示方式"><button type="button" data-r="0">示意</button><button type="button" data-r="1">实物</button></div>' : ''}<button class="btn" id="fsBtn" type="button" title="也可按 F 键或双击画面">全屏投影</button></div></header>
      <main class="main"><section class="stagebox" id="stagebox"><canvas id="cv"></canvas></section><aside class="side" id="side"></aside></main>
      <div class="penrow" id="penrow"><div class="dock" id="dock"><p class="keys">双击画面或按 <kbd>F</kbd> 全屏　<kbd>P</kbd> 画笔　<kbd>E</kbd> 橡皮　<kbd>V</kbd> 指针　<kbd>Ctrl</kbd>+<kbd>Z</kbd> 撤销　停顿半秒自动拉直</p></div><div class="penbar" id="penbar" role="toolbar" aria-label="画笔工具"></div></div>
      <canvas class="ink" id="ink" aria-hidden="true"></canvas></div>`;
    const app = $('app'), cv = $('cv'), g = cv.getContext('2d'), box = $('stagebox'), side = $('side');
    K.app = app; K.cv = cv; K.g = g;
    const secs = cfg.sections;
    $('tabs').innerHTML = secs.map((s, i) => `<button class="tab" role="tab" data-i="${i}" aria-selected="false"><span class="n">${i + 1}</span>${K.r(s.name)}</button>`).join('');
    $('tabs').onclick = e => { const b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i); };
    K.viewFor = s => { if (!s || !s.size) return { sc: 1, ox: 0, oy: 0, W: K.W, H: K.H }; const [LW, LH] = s.size, sc = Math.min(K.W / LW, K.H / LH); return { sc, ox: (K.W - LW * sc) / 2, oy: (K.H - LH * sc) / 2, W: LW, H: LH }; };
    function size() { const r = box.getBoundingClientRect(), d = window.devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); g.setTransform(d, 0, 0, d, 0, 0); K.W = r.width; K.H = r.height; K.sec && K.sec.resize && K.sec.resize(K.W, K.H); ink.resize(); }
    function show(i) {
      if (K.sec && K.sec.leave) K.sec.leave();
      K.sec = secs[i]; K.si = i;
      $('tabs').querySelectorAll('.tab').forEach((b, j) => b.setAttribute('aria-selected', j === i));
      side.innerHTML = ''; side.scrollTop = 0; ink.clear(true); { const dk = $('dock'); dk.innerHTML = ''; dk.dataset.k = ''; }
      K.sec.setup && K.sec.setup(side);
      { const rs = $('realSeg'); if (rs) rs.style.display = K.sec.build3 ? '' : 'none'; }  /* 没有实物图的环节不显示“示意/实物”切换 */
      side.querySelectorAll(':scope > .card').forEach(c => { if ([...c.children].every(x => x.tagName === 'H3') && !c.textContent.replace(c.querySelector('h3')?.textContent || '', '').trim()) c.remove(); });
      { const dk = $('dock'); if (!dk.firstChild) dk.innerHTML = '<p class="keys">双击画面或按 <kbd>F</kbd> 全屏　<kbd>P</kbd> 画笔　<kbd>E</kbd> 橡皮　<kbd>V</kbd> 指针　<kbd>Ctrl</kbd>+<kbd>Z</kbd> 撤销　停顿半秒自动拉直</p>'; }
      size();
    }
    K.show = show;
    // 指针交互
    const pt = e => { const r = cv.getBoundingClientRect(), v = K.viewFor(K.sec); return { x: (e.clientX - r.left - v.ox) / v.sc, y: (e.clientY - r.top - v.oy) / v.sc }; };
    let dragging = false;
    cv.addEventListener('pointerdown', e => { const s = K.sec; if (!s || !s.down) return; const p = pt(e); if (s.down(p) !== false) { dragging = true; cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener('pointermove', e => { const s = K.sec; if (!s) return; const p = pt(e); if (dragging && s.move) s.move(p); else if (s.hover) cv.style.cursor = s.hover(p) ? 'grab' : 'default'; if (dragging) cv.style.cursor = 'grabbing'; });
    const up = e => { if (!dragging) return; dragging = false; cv.style.cursor = 'default'; K.sec && K.sec.up && K.sec.up(pt(e)); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('dblclick', e => { if (ink.st.mode === 'pointer' && !(K.sec && K.sec.noDbl)) toggleFS(); });
    // 循环
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(.05, (now - last) / 1000); last = now; K.t += dt;
      const s = K.sec; if (s) { if (s.step) s.step(dt); K.obs = []; K.lq = [];
        const d = DPR(); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, K.W, K.H);
        K.real3 = !!(K.real && typeof K3 !== 'undefined' && K3.frame(box, cv, s, K.viewFor(s), K.W, K.H, dt));
        if (!K.real3) { if (typeof K3 !== 'undefined') K3.hide(); g.fillStyle = PAL.surface; g.fillRect(0, 0, K.W, K.H); if (s.bg) { g.save(); s.bg(g, K.W, K.H); g.restore(); } }
        if (s.draw) { g.save(); const v = K.viewFor(s); g.translate(v.ox, v.oy); g.scale(v.sc, v.sc); s.draw(g, v.W, v.H); g.restore(); }
        K.flushLabels(g); if (s.overlay) { g.save(); s.overlay(g, K.W, K.H); g.restore(); } }
      requestAnimationFrame(frame);
    }
    // 主题变化
    new MutationObserver(() => { readPal(); K.sec && K.sec.theme && K.sec.theme(); ink.draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('resize', size);
    new ResizeObserver(size).observe(box);
    buildPenBar();
    $('fsBtn').onclick = toggleFS;
    K.real = false;
    if (cfg.real) {
      try { K.real = localStorage.getItem('lab-real') === '1'; } catch (e) {}
      try { const q = new URLSearchParams(location.search).get('real'); if (q != null) K.real = q === '1'; } catch (e) {}
      const rs = $('realSeg'), sync = () => { rs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.r === '1') === K.real)); app.classList.toggle('is-real', K.real); };
      rs.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; K.real = b.dataset.r === '1'; try { localStorage.setItem('lab-real', K.real ? '1' : '0'); } catch (err) {} sync(); K.sec && K.sec.realChange && K.sec.realChange(K.real); };
      sync();
    }
    document.addEventListener('keydown', e => {
      const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); ink.undo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'p') ink.setMode('pen'); else if (k === 'e') ink.setMode('eraser'); else if (k === 'v' || k === 'escape') ink.setMode('pointer'); else if (k === 'f') toggleFS();
    });
    let start = 0;
    try { const q = new URLSearchParams(location.search).get('sec'); if (q) { const j = secs.findIndex(s => s.id === q); if (j >= 0) { start = j; app.classList.add('solo'); } } } catch (e) {}
    show(start);
    requestAnimationFrame(frame);
  };

  /* ---------- 全屏 ---------- */
  const isNative = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function toggleFS() {
    const app = K.app;
    if (isNative()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (app.classList.contains('pseudo-fs')) { app.classList.remove('pseudo-fs', 'is-fs'); afterFS(); return; }
    const req = app.requestFullscreen || app.webkitRequestFullscreen;
    const pseudo = () => { app.classList.add('pseudo-fs', 'is-fs'); afterFS(); };
    if (!req) { pseudo(); return; }
    try { const p = req.call(app); if (p && p.catch) p.catch(pseudo); } catch (e) { pseudo(); }
  }
  function afterFS() { $('fsBtn').textContent = K.app.classList.contains('is-fs') ? '退出全屏' : '全屏投影'; }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { K.app.classList.toggle('is-fs', isNative()); afterFS(); }));
  K.toggleFS = toggleFS;

  /* ---------- 画笔 ---------- */
  const ink = (() => {
    let el, g;
    const st = { mode: 'pointer', color: '#e03131', width: 4, strokes: [], undo: [], cur: null, timer: 0, lastSig: null, erasing: null, pos: null };
    function bind() {
      el = $('ink'); g = el.getContext('2d');
      el.addEventListener('pointerdown', e => {
        if (st.mode === 'pointer') return; e.preventDefault(); el.setPointerCapture(e.pointerId);
        const p = pt(e); st.pos = p;
        if (st.mode === 'pen') { st.cur = { pts: [p], color: st.color, width: st.width }; st.lastSig = p; clearTimeout(st.timer); st.timer = setTimeout(straighten, 500); }
        else { st.erasing = []; erase(p); }
        draw();
      });
      el.addEventListener('pointermove', e => {
        if (st.mode === 'pointer') return; const p = pt(e); st.pos = p;
        if (st.mode === 'pen' && st.cur) {
          if (st.cur.line) st.cur.line[1] = snap(st.cur.line[0], p);
          else { st.cur.pts.push(p); if (Math.hypot(p.x - st.lastSig.x, p.y - st.lastSig.y) > 4) { st.lastSig = p; clearTimeout(st.timer); st.timer = setTimeout(straighten, 500); } }
        } else if (st.mode === 'eraser' && st.erasing) erase(p);
        draw();
      });
      const end = () => {
        clearTimeout(st.timer);
        if (st.cur) { st.strokes.push(st.cur); st.undo.push({ t: 'add', s: st.cur }); st.cur = null; }
        if (st.erasing) { if (st.erasing.length) st.undo.push({ t: 'erase', items: st.erasing }); st.erasing = null; }
        draw();
      };
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
      el.addEventListener('pointerleave', () => { st.pos = null; draw(); });
    }
    function resize() {
      if (!el) bind();
      const r = K.app.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      el.width = Math.round(r.width * d); el.height = Math.round(r.height * d); el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
      g.setTransform(d, 0, 0, d, 0, 0); draw();
    }
    function pt(e) { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function snap(a, b) {
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy); if (L < 2) return b;
      const ang = Math.atan2(dy, dx), q = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
      if (Math.abs(ang - q) < 7 * Math.PI / 180) { const l = L * Math.cos(ang - q); return { x: a.x + l * Math.cos(q), y: a.y + l * Math.sin(q) }; }
      return b;
    }
    function drawStroke(s) {
      g.strokeStyle = s.color === 'auto' ? PAL.fg : s.color; g.lineWidth = s.width; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
      if (s.line) { g.moveTo(s.line[0].x, s.line[0].y); g.lineTo(s.line[1].x, s.line[1].y); }
      else { const p = s.pts; g.moveTo(p[0].x, p[0].y); if (p.length === 1) g.lineTo(p[0].x + .1, p[0].y); for (let i = 1; i < p.length - 1; i++) { const m = { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 }; g.quadraticCurveTo(p[i].x, p[i].y, m.x, m.y); } if (p.length > 1) g.lineTo(p[p.length - 1].x, p[p.length - 1].y); }
      g.stroke();
    }
    function draw() {
      if (!el) return; const r = el.getBoundingClientRect(); g.clearRect(0, 0, r.width, r.height);
      st.strokes.forEach(drawStroke); if (st.cur) drawStroke(st.cur);
      if (st.mode === 'eraser' && st.pos) { g.save(); g.strokeStyle = PAL.dark ? 'rgba(255,255,255,.7)' : 'rgba(30,40,55,.7)'; g.setLineDash([3, 3]); g.lineWidth = 1.2; g.beginPath(); g.arc(st.pos.x, st.pos.y, 14, 0, Math.PI * 2); g.stroke(); g.restore(); }
    }
    function straighten() { const c = st.cur; if (!c || c.line) return; const p = c.pts, a = p[0], b = p[p.length - 1]; if (Math.hypot(b.x - a.x, b.y - a.y) < 12) return; c.line = [a, snap(a, b)]; draw(); }
    function hits(s, p) {
      const r = 14 + s.width / 2; const segs = s.line ? [s.line] : s.pts.slice(1).map((q, i) => [s.pts[i], q]);
      if (!s.line && s.pts.length === 1) return Math.hypot(s.pts[0].x - p.x, s.pts[0].y - p.y) < r;
      return segs.some(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)); return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) < r; });
    }
    function erase(p) { for (let i = st.strokes.length - 1; i >= 0; i--) if (hits(st.strokes[i], p)) { st.erasing.push({ s: st.strokes[i], i }); st.strokes.splice(i, 1); } }
    function setMode(m) { st.mode = m; el.classList.toggle('active', m !== 'pointer'); el.classList.toggle('erase', m === 'eraser'); document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === m)); draw(); }
    function undo() { const u = st.undo.pop(); if (!u) return; if (u.t === 'add') { const i = st.strokes.lastIndexOf(u.s); if (i >= 0) st.strokes.splice(i, 1); } else if (u.t === 'erase') u.items.slice().reverse().forEach(({ s, i }) => st.strokes.splice(i, 0, s)); else if (u.t === 'clear') st.strokes = u.items; draw(); }
    function clear(silent) { if (!st.strokes.length) return; if (silent) { st.strokes = []; st.undo = []; } else { st.undo.push({ t: 'clear', items: st.strokes }); st.strokes = []; } draw(); }
    return { resize, setMode, undo, clear, st, draw };
  })();
  K.ink = ink;
  function buildPenBar() {
    const colors = [['#e03131', '红'], ['#1c62d6', '蓝'], ['auto', '黑白（随昼夜）'], ['#f08c00', '橙'], ['#2b8a3e', '绿']];
    const widths = [[2.5, '细'], [4, '中'], [7, '粗']];
    const I = {
      pointer: '<path d="M5 3l12 7-5.2 1.3L14.5 17l-2.3 1.2-2.7-5.8L5 16z"/>',
      pen: '<path d="M4 20l1.2-4.6L15.6 5a2 2 0 012.8 0l.6.6a2 2 0 010 2.8L8.6 18.8z"/><path d="M13.8 6.8l3.4 3.4" fill="none"/>',
      eraser: '<path d="M8.5 19.5L3.8 14.8a1.6 1.6 0 010-2.3L12 4.3a1.6 1.6 0 012.3 0l5.4 5.4a1.6 1.6 0 010 2.3l-7.5 7.5z"/><path d="M8 11l6 6M9 19.5h11" fill="none"/>',
      undo: '<path d="M9 7L4 12l5 5M4.5 12H14a5.5 5.5 0 010 11h-2" fill="none" transform="translate(0,-3)"/>',
      clear: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" fill="none"/>',
      swap: '<path d="M7 7h12l-3.5-3.5M17 17H5l3.5 3.5" fill="none"/>'
    };
    const svg = (k, fill) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" class="${fill ? 'fillico' : ''}">${I[k]}</svg>`;
    const pb = $('penbar');
    pb.innerHTML =
      `<button type="button" class="pb" data-tool="pointer" aria-pressed="true" title="指针（V）">${svg('pointer', 1)}</button>` +
      `<button type="button" class="pb" data-tool="pen" aria-pressed="false" title="画笔（P）">${svg('pen', 1)}</button>` +
      `<button type="button" class="pb" data-tool="eraser" aria-pressed="false" title="橡皮（E）">${svg('eraser', 1)}</button>` +
      '<span class="pb-sep"></span>' +
      colors.map(([c, n], i) => `<button type="button" class="pb sw" data-color="${c}" aria-pressed="${i === 0}" title="${n}"><i style="background:${c === 'auto' ? 'var(--fg)' : c}"></i></button>`).join('') +
      '<span class="pb-sep"></span>' +
      widths.map(([w, n], i) => `<button type="button" class="pb wd" data-w="${w}" aria-pressed="${i === 1}" title="${n}"><i style="width:${w + 3}px;height:${w + 3}px"></i></button>`).join('') +
      '<span class="pb-sep"></span>' +
      `<button type="button" class="pb" id="pbUndo" title="撤销（Ctrl+Z）">${svg('undo')}</button>` +
      `<button type="button" class="pb" id="pbClear" title="清空">${svg('clear')}</button>` +
      `<button type="button" class="pb" id="pbSide" title="工具栏换到另一侧">${svg('swap')}</button>`;
    pb.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => ink.setMode(b.dataset.tool));
    pb.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { ink.st.color = b.dataset.color; pb.querySelectorAll('[data-color]').forEach(x => x.setAttribute('aria-pressed', x === b)); if (ink.st.mode !== 'pen') ink.setMode('pen'); });
    pb.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { ink.st.width = +b.dataset.w; pb.querySelectorAll('[data-w]').forEach(x => x.setAttribute('aria-pressed', x === b)); if (ink.st.mode !== 'pen') ink.setMode('pen'); });
    $('pbUndo').onclick = ink.undo; $('pbClear').onclick = () => ink.clear(false);
    $('pbSide').onclick = () => { const left = !$('penrow').classList.contains('left'); $('penrow').classList.toggle('left', left); try { localStorage.setItem('pen-side', left ? 'left' : 'right'); } catch (e) {} };
    try { if (localStorage.getItem('pen-side') === 'left') $('penrow').classList.add('left'); } catch (e) {}
  }
  return K;
})();
