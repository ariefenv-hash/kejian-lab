(function(){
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
function rich(str){return String(str).split('$').map(function(p,k){return k%2?'<span class="m">'+mh(pm(p))+'</span>':p;}).join('');}
window.__JXM={R:rich};})();

/* 教学流程层：学习目标与导入 → 新知讲授（板书）→ 探究演示（原模型）→ 例题精讲 → 课堂小结 → 课堂练习 */
(function () {
  if (window.__JXI) return; window.__JXI = 1;
  var D = window.__JX; if (!D) return;
  var mathSrc = window.__JXM; var R = mathSrc.R;
  var STEPS = [['导入', '目标 · 导入'], ['讲授', '新知讲授'], ['探究', '探究演示'], ['例题', '例题精讲'], ['小结', '课堂小结'], ['练习', '课堂练习']];
  var CIR = '①②③④⑤⑥⑦⑧⑨';
  var S = { step: 0, bi: 0, ex: 0, exStep: [], sumN: 0, quiz: {}, introPick: null, done: {} };
  var root, body, pill, pop, ink;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ---------- 主题 ---------- */
  function isDark() {
    var a = document.documentElement.getAttribute('data-theme');
    if (a === 'dark') return true; if (a === 'light') return false;
    try { var c = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g); if (c && c.length >= 3 && !(c.length > 3 && +c[3] === 0)) return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) < 110; } catch (e) {}
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function theme() { var d = isDark(); if (root) root.classList.toggle('jdark', d); if (pop) pop.classList.toggle('jdark', d); if (ink) ink.draw(); }

  /* ---------- 探究演示：切换原模型环节 ---------- */
  function clean(s) { return String(s || '').replace(/\$[^$]*\$/g, function (m) { return m.replace(/@[a-z]|[@{}_^$]/g, ''); }).replace(/[\s①-⑨0-9.、·（）()]/g, ''); }
  function own(b) { if (MW.el && MW.out && MW.el.contains(b)) return false; return (root && root.contains(b)) || (pill && pill.contains(b)) || (pop && pop.contains(b)); }
  function vis(b) { return !!(b.offsetWidth || b.offsetHeight || b.getClientRects().length); }
  function tabLike(b) { return b.getAttribute('role') === 'tab' || /(^|\s)tab(\s|$)/.test(b.className || '') || /^(tab|m)[-\w]*\d$/.test(b.id || '') || !!b.closest('[role=tablist], nav, .tabs, .tabbar'); }
  function tabEls() { return [].slice.call(document.querySelectorAll('button, [role=tab]')).filter(function (b) { return !own(b) && tabLike(b); }); }
  function goTab(name) {
    if (!name) return true;
    var key = clean(name);
    try {
      if (typeof K !== 'undefined' && K && K._secs && K.show) {
        var best = -1;
        for (var i = 0; i < K._secs.length; i++) { var nm = clean(K._secs[i].name); if (nm === key) { best = i; break; } if (best < 0 && (nm.indexOf(key) >= 0 || key.indexOf(nm) >= 0)) best = i; }
        if (best >= 0) { K.show(best); return true; }
      }
    } catch (e) {}
    var tabs = tabEls().filter(vis), hit = null;
    tabs.forEach(function (b) { var t = clean(b.textContent); if (!hit && t === key) hit = b; });
    if (!hit) tabs.forEach(function (b) { var t = clean(b.textContent); if (!hit && t && (t.indexOf(key) >= 0 || key.indexOf(t) >= 0)) hit = b; });
    if (hit) { hit.click(); return true; }
    return false;
  }
  function byText(list) {
    var keys = list.map(clean), all = [].slice.call(document.querySelectorAll('button, label, [role=tab], .chip'));
    return all.filter(function (b) { return !own(b) && keys.indexOf(clean(b.textContent)) >= 0; });
  }
  function applyHide() {
    if (D.hideText) byText(D.hideText).forEach(function (b) { if (b.style.display !== 'none') b.style.display = 'none'; });
    if (D.hideBlocks) [].slice.call(document.querySelectorAll('summary, h3, h4, .card > b, legend')).forEach(function (h) { if (own(h)) return; var t = clean(h.textContent); if (D.hideBlocks.some(function (k) { return t.indexOf(clean(k)) === 0; })) { var b = h.closest('details') || h.closest('.card') || h; if (b.style.display !== 'none') b.style.display = 'none'; } });
  }
  function focusTabs() {
    if (D.clickText) byText(D.clickText).forEach(function (b) { try { b.click(); } catch (e) {} });
    applyHide();
    if (D.hideText || D.hideBlocks) { var pend = 0; new MutationObserver(function () { if (pend) return; pend = 1; requestAnimationFrame(function () { pend = 0; applyHide(); }); }).observe(document.body, { childList: true, subtree: true }); }
    if (D.keepTabs && D.keepTabs.length) {
      var keys = D.keepTabs.map(clean), first = null;
      tabEls().filter(vis).forEach(function (b) {
        var t = clean(b.textContent); if (!t) return;
        var keep = keys.some(function (k) { return t === k || t.indexOf(k) >= 0 || k.indexOf(t) >= 0; });
        if (!keep) b.style.display = 'none'; else if (!first) first = b;
      });
      if (first) first.click();
    }
    if (D.renameTitle) { var h = [].slice.call(document.querySelectorAll('h1')).filter(function (x) { return !own(x); })[0]; if (h) h.textContent = D.renameTitle; }
  }

  /* ---------- 图形（坐标图 / 自绘 SVG） ---------- */
  function fig(f, anim) {
    if (!f) return '';
    var a = anim ? ' janim" title="点击图像重播动画' : '';
    if (typeof f === 'string') return '<div class="jx-fig' + a + '">' + f + '</div>';
    if (f.svg) return '<div class="jx-fig' + a + '">' + f.svg + '</div>';
    return '<div class="jx-fig' + a + '">' + graph(anim ? Object.assign({ anim: 1 }, f) : f) + '</div>';
  }
  var jxClip = 0;
  function graph(f) {
    var W = f.w || 380, H = f.h || 250, L = 46, B = 34, T = 16, Rr = 26;
    var x0 = f.x && f.x.min || 0, x1 = f.x.max, y0 = f.y.min || 0, y1 = f.y.max;
    var X = function (v) { return L + (v - x0) / (x1 - x0) * (W - L - Rr); }, Y = function (v) { return T + (y1 - v) / (y1 - y0) * (H - T - B); };
    var col = { r: '#d63a2f', b: '#1c62d6', g: '#1d9a52', o: '#e8590c', p: '#7a4fe0', k: 'currentColor' };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="display:block;width:100%;height:auto;color:inherit;overflow:visible">';
    var oy = Y(Math.max(y0, Math.min(0, y1))), ox = X(Math.max(x0, Math.min(0, x1)));
    s += '<defs><marker id="jxa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>';
    (f.x.ticks || []).forEach(function (v) { s += '<line x1="' + X(v) + '" y1="' + T + '" x2="' + X(v) + '" y2="' + (H - B) + '" stroke="currentColor" stroke-opacity=".1"/>'; });
    (f.y.ticks || []).forEach(function (v) { s += '<line x1="' + L + '" y1="' + Y(v) + '" x2="' + (W - Rr) + '" y2="' + Y(v) + '" stroke="currentColor" stroke-opacity=".1"/>'; });
    s += '<line x1="' + L + '" y1="' + oy + '" x2="' + (W - 8) + '" y2="' + oy + '" stroke="currentColor" stroke-width="1.6" marker-end="url(#jxa)"/>';
    s += '<line x1="' + ox + '" y1="' + (H - B + 4) + '" x2="' + ox + '" y2="4" stroke="currentColor" stroke-width="1.6" marker-end="url(#jxa)"/>';
    s += '<clipPath id="jxc' + (++jxClip) + '"><rect x="' + (L - 4) + '" y="' + (T - 4) + '" width="' + (W - L - Rr + 8) + '" height="' + (H - T - B + 8) + '"/></clipPath>'; var clipId = jxClip;
    (f.lines || []).forEach(function (ln) {
      var p = ln.pts.map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join(' ');
      s += '<polyline clip-path="url(#jxc' + clipId + ')" points="' + p + '" fill="none" stroke="' + (col[ln.c] || ln.c || col.r) + '" stroke-width="' + (ln.w || 2.6) + '"' + (ln.dash ? ' stroke-dasharray="6 5"' + (f.anim ? ' class="jfade"' : '') : (f.anim ? ' pathLength="1" class="jdraw"' : '')) + ' stroke-linejoin="round"/>';
    });
    if (f.anim) (f.lines || []).filter(function (ln) { return !ln.dash && ln.pts.length > 1; }).slice(0, 2).forEach(function (ln, k) {
      var d = 'M' + ln.pts.map(function (q) { return X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1); }).join('L');
      s += '<circle r="5.5" fill="' + (col[ln.c] || ln.c || col.r) + '" stroke="#fff" stroke-width="1.5" opacity="0" class="jmove"><animateMotion dur="2.2s" begin="' + (0.15 + k * 0.2) + 's" fill="freeze" path="' + d + '"/><set attributeName="opacity" to="1" begin="' + (0.15 + k * 0.2) + 's" fill="freeze"/></circle>';
    });
    var gc = f.anim ? ' class="jfade"' : '';
    (f.guides || []).forEach(function (q) { s += '<polyline' + gc + ' points="' + X(q[0]) + ',' + oy + ' ' + X(q[0]) + ',' + Y(q[1]) + ' ' + ox + ',' + Y(q[1]) + '" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-dasharray="3 4"/>'; });
    (f.dots || []).forEach(function (q) { s += '<circle' + gc + ' cx="' + X(q[0]) + '" cy="' + Y(q[1]) + '" r="4" fill="' + (col[q[3]] || col.r) + '"/>'; });
    s += '</svg>';
    var lab = function (x, y, t, al) { return '<span style="position:absolute;left:' + (x / W * 100).toFixed(2) + '%;top:' + (y / H * 100).toFixed(2) + '%;transform:translate(' + (al || '-50%') + ',-50%);font-size:14px;white-space:nowrap">' + R(t) + '</span>'; };
    var h = '<div style="position:relative;display:inline-block;width:' + W + 'px;max-width:100%;color:inherit">' + s;
    (f.x.ticks || []).forEach(function (v) { h += lab(X(v), oy + 13, fmt(v)); });
    (f.y.ticks || []).forEach(function (v) { if (v !== 0) h += lab(ox - 6, Y(v), fmt(v), '-100%'); });
    h += lab(ox - 9, oy + 12, 'O');
    h += lab(W - 10, oy - 16, f.x.l || '', '-100%');
    h += lab(ox + 10, 10, f.y.l || '', '0');
    (f.dots || []).forEach(function (q) { if (q[2]) h += lab(X(q[0]) + 8, Y(q[1]) - 13, q[2], '0'); });
    (f.texts || []).forEach(function (q) { h += lab(X(q[0]), Y(q[1]), q[2], q[3] || '-50%'); });
    return h + '</div>';
  }
  function animSvg(f) { var sv = f.querySelector(':scope > svg'); if (!sv || f.querySelector('.jdraw')) return; [].forEach.call(sv.children, function (c, i) { if (/^(defs|style|marker)$/i.test(c.tagName)) return; c.style.animation = 'jxPop .45s ease both'; c.style.animationDelay = Math.min(i * 0.07, 1.6) + 's'; }); }
  function fmt(v) { var s = Math.abs(v) >= 100 ? v.toFixed(0) : (+v.toFixed(3)).toString(); return s.replace('-', '−'); }

  /* ---------- 动画窗口：把原模型（同一个实例）放进讲授、例题、练习页面 ---------- */
  var MW = { el: null, home: null, next: null, out: false, host: null, tab: null, saved: '' };
  function modelRoot() {
    if (MW.el) return MW.el;
    var app = document.getElementById('app'); if (app && !(root && root.contains(app))) return (MW.el = app);
    var kids = [].slice.call(document.body.children).filter(function (c) { return c !== root && c !== pill && c !== pop && !/^(SCRIPT|STYLE|LINK|META|TITLE|CANVAS|TEMPLATE|NOSCRIPT|HEADER)$/.test(c.tagName) && !/^jx/.test(c.id || ''); });
    var main = kids.filter(function (c) { return c.tagName === 'MAIN'; })[0]; if (main) return (MW.el = main);
    var best = null, ba = 0; kids.forEach(function (c) { var r = c.getBoundingClientRect(), a = r.width * Math.max(r.height, c.scrollHeight); if (a > ba) { ba = a; best = c; } });
    return (MW.el = best);
  }
  function winKick() { [40, 200, 600].forEach(function (t) { setTimeout(function () { try { window.dispatchEvent(new Event('resize')); } catch (e) {} }, t); }); }
  function winOpen(host, tab) {
    var m = modelRoot(); if (!m) return false;
    if (!MW.out) {
      MW.home = m.parentNode; MW.next = m.nextSibling; MW.saved = m.getAttribute('style') || '';
      var cs = getComputedStyle(document.body);
      m.style.setProperty('font-family', cs.fontFamily); m.style.setProperty('font-size', cs.fontSize); m.style.setProperty('line-height', cs.lineHeight); m.style.setProperty('color', cs.color);
      var bg = getComputedStyle(m).backgroundColor; if (!bg || /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) bg = cs.backgroundColor; if (!bg || /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) bg = getComputedStyle(document.documentElement).backgroundColor;
      m.style.setProperty('background-color', bg && !/rgba\(0, 0, 0, 0\)/.test(bg) ? bg : '#fff'); m.style.setProperty('--jxwbg', bg && !/rgba\(0, 0, 0, 0\)/.test(bg) ? bg : '#fff');
    }
    if (m.parentNode !== host) host.appendChild(m);
    MW.out = true; MW.host = host; m.classList.add('jx-winroot'); document.documentElement.classList.add('jx-win');
    if (tab) { MW.tab = tab; goTab(tab); }
    winKick(); return true;
  }
  function winTab(tab) { if (!MW.out || !tab) return; MW.tab = tab; goTab(tab); winKick(); }
  function winClose() {
    var m = MW.el; if (!m || !MW.out) return;
    if (MW.next && MW.next.parentNode === MW.home) MW.home.insertBefore(m, MW.next); else MW.home.appendChild(m);
    m.classList.remove('jx-winroot'); document.documentElement.classList.remove('jx-win');
    if (MW.saved) m.setAttribute('style', MW.saved); else m.removeAttribute('style');
    MW.out = false; MW.host = null; winKick();
  }
  function demoTabs() { var t = []; (D.teach || []).forEach(function (x) { if (x.demo && t.indexOf(x.demo) < 0) t.push(x.demo); }); (D.tasks || []).forEach(function (x) { if (x.tab && t.indexOf(x.tab) < 0) t.push(x.tab); }); (D.examples || []).forEach(function (x) { if (x.demo && t.indexOf(x.demo) < 0) t.push(x.demo); }); return t; }
  function guessTab(text) {
    var tabs = demoTabs(); if (!tabs.length) return null; var q = clean(text), best = tabs[0], bs = 0;
    tabs.forEach(function (t) { var k = clean(t), sc = 0; for (var i = 0; i < k.length - 1; i++) if (q.indexOf(k.substr(i, 2)) >= 0) sc++; if (sc > bs) { bs = sc; best = t; } });
    return best;
  }
  /* 页面右侧的“动画演示”面板：标题条 + 模型窗口 */
  function winPanel(host, tab, opts) {
    opts = opts || {};
    var box = el('div', 'jx-winbox'); host.appendChild(box);
    var bar = el('div', 'jx-winbar'); box.appendChild(bar);
    bar.appendChild(el('span', 'jwt', '<i class="jlive"></i>' + (opts.title || '动画演示')));
    var lab = el('span', 'jwl'); bar.appendChild(lab);
    var sp = el('span', 'jsp'); bar.appendChild(sp);
    var asides = function () { var m = modelRoot(); return m ? [].slice.call(m.querySelectorAll('aside')).filter(function (a) { return a.textContent.trim().length > 0; }) : []; };
    if (asides().length) { var sb = el('button', 'jx-btn jsm', '调参数 ▸'); sb.type = 'button'; sb.title = '打开 / 收起模型的参数面板'; sb.onclick = function () { var on = document.documentElement.classList.toggle('jx-side'); sb.innerHTML = on ? '收起参数 ◂' : '调参数 ▸'; winKick(); }; sb.innerHTML = document.documentElement.classList.contains('jx-side') ? '收起参数 ◂' : '调参数 ▸'; bar.appendChild(sb); }
    var go = el('button', 'jx-btn jsm', '全屏操作 ›'); go.type = 'button'; go.title = '到“探究演示”里完整操作'; go.onclick = function () { show(2); setTimeout(function () { goTab(MW.tab); }, 30); }; bar.appendChild(go);
    var w = el('div', 'jx-winhost'); box.appendChild(w);
    function setLab(t) { lab.innerHTML = t ? R(t) : ''; }
    setTimeout(function () { if (box.isConnected) { winOpen(w, tab); setLab(tab); } }, 0);
    return { box: box, host: w, tab: function (t) { if (!t) return; if (!MW.out || MW.host !== w) winOpen(w, t); else winTab(t); setLab(t); } };
  }

  /* ---------- 页面 ---------- */
  var pages = [pIntro, pTeach, null, pEx, pSum, pQuiz];
  function show(i) {
    winClose();
    if (i === 2) { S.step = 2; hide(); return; }
    S.done[S.step] = 1; S.step = i; root.hidden = false; if (pill) pill.style.display = 'none'; closePop();
    body.innerHTML = ''; var pg = el('div', 'jx-page'); body.appendChild(pg); pages[i](pg); body.scrollTop = 0;
    root.querySelectorAll('.jx-steps button').forEach(function (b, j) { b.setAttribute('aria-current', j === i); b.classList.toggle('jdone', !!S.done[j]); });
    prevB.disabled = i === 0; nextB.innerHTML = i === 5 ? '完成 ✓' : '下一步：' + STEPS[i + 1][1] + ' ›';
    ink.clear(true);
  }
  function hide() {
    S.done[S.step] = 1; root.hidden = true; ink.setMode('pointer');
    if (pill) { pill.style.display = ''; if (pillHdr && !pill.classList.contains('jfloat') && pillHdr.offsetHeight > pillH0 + 8) { pill.classList.add('jcompact'); if (pillHdr.offsetHeight > pillH0 + 8) { pill.classList.remove('jcompact'); pill.classList.add('jfloat'); document.body.appendChild(pill); placePill(); } } }
    if (D.tasks && D.tasks.length) { goTab(D.tasks[0].tab); setTimeout(openPop, 60); }
    else if (D.demo) goTab(D.demo);
    if (pill) { var pb = pill.querySelector('[data-a=fs]'); if (pb) { pb.style.display = 'none'; pb.style.display = modelFS() ? 'none' : ''; } fsLabel(); }
  }

  function pIntro(pg) {
    var g = el('div', 'jx-grid'); pg.appendChild(g);
    var L = el('div'), Rt = el('div'); g.appendChild(L); g.appendChild(Rt);
    var c1 = el('div', 'jx-card'); L.appendChild(c1);
    c1.innerHTML = '<h3>学习目标</h3><ol class="jx-goals">' + (D.goals || []).map(function (x) { return '<li>' + R(x.t || x) + (x.tag ? '<span class="jx-tag">' + x.tag + '</span>' : '') + '</li>'; }).join('') + '</ol>';
    if (D.prior) { var cp = el('div', 'jx-card', '<h3>温故知新</h3><div class="jx-scene" style="font-size:16.5px">' + R(D.prior) + '</div>'); L.appendChild(cp); }
    var I = D.intro || {}; var c2 = el('div', 'jx-card'); Rt.appendChild(c2);
    c2.innerHTML = '<h3>情境导入</h3><div class="jx-scene">' + R(I.scene || '') + '</div>' + fig(I.fig) + (I.q ? '<div class="jx-q">想一想：' + R(I.q) + '</div>' : '');
    if (I.opts) {
      var os = el('div', 'jx-opts'); c2.appendChild(os); var fb = el('div', 'jx-fb'); c2.appendChild(fb);
      I.opts.forEach(function (o, j) {
        var b = el('button', 'jx-opt', String.fromCharCode(65 + j) + '．' + R(o)); b.type = 'button'; os.appendChild(b);
        b.onclick = function () { os.querySelectorAll('.jx-opt').forEach(function (x) { x.classList.remove('jpick'); }); b.classList.add('jpick'); S.introPick = j; fb.innerHTML = '已记录你的预测：<b>' + String.fromCharCode(65 + j) + '</b>。学完本节后再来验证，或点“揭晓”。'; };
      });
    }
    var row = el('div', 'jx-row'); c2.appendChild(row);
    var rb = el('button', 'jx-btn pri', I.opts ? '揭晓' : '引出课题'); rb.type = 'button'; row.appendChild(rb);
    if (D.tasks && D.tasks.length) { var db = el('button', 'jx-btn', '先看演示 ›'); db.type = 'button'; db.onclick = function () { show(2); }; row.appendChild(db); }
    rb.onclick = function () {
      if (I.opts) c2.querySelectorAll('.jx-opt').forEach(function (x, k) { x.classList.toggle('jok', k === I.a); x.classList.toggle('jno', k === S.introPick && k !== I.a); });
      if (!c2.querySelector('.jx-reveal')) c2.appendChild(el('div', 'jx-reveal', R(I.reveal || '')));
    };
  }

  function pTeach(pg) {
    pg.classList.add('jfull');
    var lines = D.teach || [], tabs = demoTabs(), canWin = !!modelRoot(), exps = D.explore ? [].concat(D.explore) : [];
    var g = el('div', 'jx-split'); pg.appendChild(g);
    var L = el('div', 'jx-col'); g.appendChild(L);
    var wrap = el('div', 'jx-boardwrap jx-grow'); L.appendChild(wrap);
    var bd = el('div', 'jx-board jscroll'); wrap.appendChild(bd);
    var ctl = el('div', 'jx-bctl'); L.appendChild(ctl);
    var nb = el('button', 'jx-btn pri', '写下一行 ›'), ab = el('button', 'jx-btn', '全部写出'), cb = el('button', 'jx-btn', '擦黑板重写'), cnt = el('span', 'jcnt');
    [nb, ab, cb].forEach(function (b) { b.type = 'button'; ctl.appendChild(b); }); ctl.appendChild(cnt);
    /* 右栏：动画演示（原模型）/ 公式探究 */
    var Rt = el('div', 'jx-col'); g.appendChild(Rt);
    var seg = el('div', 'jx-seg'); var pane = el('div', 'jx-pane'), W = null;
    var modes = []; if (canWin) modes.push(['win', '▶ 动画演示']); if (exps.length) modes.push(['exp', exps.length > 1 ? '公式探究（' + exps.length + '）' : '公式探究']);
    if (modes.length > 1) Rt.appendChild(seg); Rt.appendChild(pane);
    function curTab() { var t = null; for (var i = 0; i < S.bi; i++) if (lines[i] && lines[i].demo) t = lines[i].demo; return t || tabs[0] || null; }
    function setMode(m) {
      S.tmode = m; winClose(); pane.innerHTML = ''; W = null;
      seg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === m); });
      if (m === 'win') W = winPanel(pane, curTab(), { title: '动画演示 · 随板书切换' });
      else { var sc = el('div', 'jx-scroll'); pane.appendChild(sc); exps.forEach(function (E) { explorer(sc, E); }); }
    }
    modes.forEach(function (x) { var b = el('button', '', x[1]); b.type = 'button'; b.dataset.m = x[0]; b.onclick = function () { if (S.tmode !== x[0]) setMode(x[0]); }; seg.appendChild(b); });
    function line(x, isNew) {
      var e;
      if (x.h) e = el('div', 'jbh', R(x.h));
      else if (x.n) e = el('div', 'jbn', R(x.n));
      else if (x.demo) { e = el('div'); var b = el('button', 'jdemo', '▶ ' + R(x.label || ('演示：' + x.demo))); b.type = 'button'; b.onclick = function (ev) { ev.stopPropagation(); if (canWin) { if (S.tmode !== 'win') setMode('win'); if (W) W.tab(x.demo); } else { show(2); setTimeout(function () { goTab(x.demo); }, 30); } }; e.appendChild(b); }
      else { e = el('div', 'jbl' + (x.c ? ' j' + x.c : ''), '<span class="jbt">' + R(x.t) + '</span>' + (x.y ? '<span class="jby">' + R(x.y) + '</span>' : '')); }
      if (isNew) e.classList.add('jnew'); return e;
    }
    function render(newIdx) {
      bd.innerHTML = '';
      for (var i = 0; i < S.bi; i++) bd.appendChild(line(lines[i], i === newIdx));
      if (S.bi < lines.length) bd.appendChild(el('div', 'jph', S.bi === 0 ? '点击黑板或“写下一行”开始板书' : '……'));
      cnt.textContent = '板书 ' + S.bi + ' / ' + lines.length; nb.disabled = S.bi >= lines.length;
      if (newIdx != null) bd.scrollTop = bd.scrollHeight;
    }
    function next() { if (S.bi < lines.length) { S.bi++; render(S.bi - 1); var x = lines[S.bi - 1]; if (x && x.demo && W) W.tab(x.demo); } }
    bd.onclick = next; nb.onclick = next;
    ab.onclick = function () { S.bi = lines.length; render(); if (W) W.tab(curTab()); };
    cb.onclick = function () { S.bi = 0; render(); };
    if (!S.bi0) { S.bi0 = 1; if (!S.bi) { var k = 0; while (k < lines.length && (k === 0 || !lines[k].h) && !lines[k].demo) k++; if (lines[k] && lines[k].demo) k++; S.bi = Math.min(k, lines.length); } }
    render();
    if (modes.length) setMode(S.tmode && modes.some(function (x) { return x[0] === S.tmode; }) ? S.tmode : modes[0][0]);
    else g.classList.add('jone');
  }

  var __M=function(keys){return Object.getOwnPropertyNames(Math).filter(function(n){return keys.indexOf(n)<0&&/^[A-Za-z]/.test(n);}).map(function(n){return n+'=Math.'+n;}).join(',');};
  function explorer(host, E) {
    var c = el('div', 'jx-card jx-exp'); host.appendChild(c);
    c.innerHTML = '<h3>' + (E.path ? '运动探究器' : '公式探究器') + ' · 拖动滑块观察</h3><div style="font-size:16.5px;font-weight:700">' + R(E.title || '') + '</div>';
    var V = {}, out = el('div', 'jouts'), plotBox = el('div', 'jx-plot'), cap = el('div', 'jcap', '图像辅助');
    var sliders = {};
    E.vars.forEach(function (v) {
      V[v.k] = v.v;
      var lb = el('div', 'jlbl', '<span>' + R(v.name + ' $' + v.s + '$') + '</span><b></b>'); c.appendChild(lb);
      var r = el('input'); r.type = 'range'; r.min = v.min; r.max = v.max; r.step = v.step; r.value = v.v; c.appendChild(r);
      var show = function () { lb.querySelector('b').innerHTML = R('$' + fmt(+(+V[v.k]).toFixed(dec(v.step))) + (v.unit ? ' @r{' + v.unit + '}' : '') + '$'); };
      r.oninput = function () { stopPlay(); V[v.k] = +r.value; show(); upd(); }; show();
      sliders[v.k] = { r: r, show: show, v: v };
    });
    /* ▶ 播放：时间（或第一个）变量从最小走到最大，图像和数值跟着变 */
    var tv = E.vars.filter(function (v) { return E.path && v.k === (E.path.t || 't'); })[0] || E.vars.filter(function (v) { return /^t\d*$|^θ|^th|^phi|^x$/.test(v.k) || /时间|时刻|偏角|角度|位置/.test(v.name || ''); })[0] || E.vars[0];
    var playing = 0, pbtn = el('button', 'jx-btn jsm jplay', '▶ 播放：' + R(tv.name)); pbtn.type = 'button';
    function stopPlay() { if (playing) { cancelAnimationFrame(playing); playing = 0; pbtn.innerHTML = '▶ 播放：' + R(tv.name); } }
    pbtn.onclick = function () {
      if (playing) { stopPlay(); return; }
      var t0 = null, dur = 3600, a = tv.min, b = tv.max; pbtn.innerHTML = '❚❚ 暂停';
      var stepF = function (ts) { if (t0 == null) t0 = ts; var k = Math.min(1, (ts - t0) / dur); V[tv.k] = a + (b - a) * k; var sl = sliders[tv.k]; sl.r.value = V[tv.k]; sl.show(); upd(); if (k < 1 && pbtn.isConnected) playing = requestAnimationFrame(stepF); else { playing = 0; pbtn.innerHTML = '↻ 再播一次'; } };
      playing = requestAnimationFrame(stepF);
    };
    c.appendChild(pbtn);
    c.appendChild(out); if (E.plot || E.path) { c.appendChild(plotBox); c.appendChild(cap); if (E.path) cap.innerHTML = R(E.path.cap || '轨迹示意 · 蓝箭头为速度，红箭头为加速度（合力）方向'); }
    if (E.note) c.appendChild(el('div', 'jx-note', R(E.note)));
    var keys = E.vars.map(function (v) { return v.k; });
    var fns = (E.outs = E.outs || []).map(function (o) { try { return new Function(keys.join(','), 'var ' + __M(keys) + ';return (' + o.f + ');'); } catch (e) { return function () { return NaN; }; } });
    function calc(i, vals) { try { return fns[i].apply(null, keys.map(function (k) { return vals[k]; })); } catch (e) { return NaN; } }
    function upd() {
      out.innerHTML = E.outs.map(function (o, i) { var y = calc(i, V); return '<div>' + R(o.name + ' $' + o.s + '$') + '<b>' + R('$' + (isFinite(y) ? fmt(+y.toFixed(o.d == null ? 2 : o.d)) : '—') + (o.unit ? ' @r{' + o.unit + '}' : '') + '$') + '</b></div>'; }).join('');
      if (E.plot) {
        var P = E.plot, vx = E.vars.filter(function (v) { return v.k === P.x; })[0], oi = P.out || 0, n = 80, pts = [], ymin = Infinity, ymax = -Infinity;
        for (var i = 0; i <= n; i++) { var vals = Object.assign({}, V); vals[P.x] = vx.min + (vx.max - vx.min) * i / n; var y = calc(oi, vals); if (isFinite(y)) { pts.push([vals[P.x], y]); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); } }
        if (P.ymin != null) ymin = P.ymin; else ymin = Math.min(0, ymin); if (P.ymax != null) ymax = P.ymax; if (!(ymax > ymin)) ymax = ymin + 1;
        var cy = calc(oi, V);
        var f = { w: 360, h: 210, x: { min: Math.min(0, vx.min), max: vx.max, l: P.xl, ticks: nice(Math.min(0, vx.min), vx.max) }, y: { min: ymin, max: ymax * (P.ymax != null ? 1 : 1.1), l: P.yl, ticks: nice(ymin, ymax * (P.ymax != null ? 1 : 1.1)) }, lines: [{ pts: pts, c: 'r' }], dots: isFinite(cy) ? [[V[P.x], cy, '', 'b']] : [], guides: isFinite(cy) ? [[V[P.x], cy]] : [] };
        plotBox.innerHTML = graph(f).replace('width:' + 360 + 'px;max-width:100%', 'width:100%');
      }
      if (E.path) plotBox.innerHTML = pathSvg(E.path, keys, V);
    }
    upd();
  }
  function pathSvg(P, keys, V) {
    var F = function (ex, dflt) { if (ex == null) return function () { return dflt; }; try { var f = new Function(keys.concat(['t']).join(','), 'var ' + __M(keys.concat(['t'])) + ';return (' + ex + ');'); return function (vals, t) { try { return f.apply(null, keys.map(function (k) { return vals[k]; }).concat([t])); } catch (e) { return NaN; } }; } catch (e) { return function () { return NaN; }; } };
    var fx = F(P.x), fy = F(P.y), fvx = F(P.vx, NaN), fvy = F(P.vy, NaN), fax = F(P.ax, NaN), fay = F(P.ay, NaN), ftm = F(P.tmax, 1);
    var tk = P.t || 't', tm = ftm(V, 0), tc = Math.min(V[tk] == null ? tm : V[tk], tm), n = 160, pts = [];
    for (var i = 0; i <= n; i++) { var t = tm * i / n, x = fx(V, t), y = fy(V, t); if (isFinite(x) && isFinite(y)) pts.push([x, y, t]); }
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var x0 = P.xr ? P.xr[0] : Math.min.apply(null, xs.concat([0])), x1 = P.xr ? P.xr[1] : Math.max.apply(null, xs.concat([1e-9])), y0 = P.yr ? P.yr[0] : Math.min.apply(null, ys.concat([0])), y1 = P.yr ? P.yr[1] : Math.max.apply(null, ys.concat([1e-9]));
    var px = (x1 - x0) * .08 || 1, py = (y1 - y0) * .1 || 1; if (!P.xr) { x0 -= px; x1 += px; } if (!P.yr) { y0 -= py; y1 += py; }
    var W = 360, H = 240, L = 30, R0 = 16, T0 = 16, B0 = 26, sw = (W - L - R0) / (x1 - x0), sh = (H - T0 - B0) / (y1 - y0);
    if (P.aspect) { var s = Math.min(sw, sh); sw = sh = s; }
    var X = function (v) { return L + (v - x0) * sw; }, Y = function (v) { return H - B0 - (v - y0) * sh; };
    var col = { b: '#1c62d6', r: '#d63a2f', g: '#1d9a52' };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="display:block;width:100%;height:auto;overflow:visible;color:inherit"><defs>' + ['b', 'r'].map(function (c) { return '<marker id="jxm' + c + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="' + col[c] + '"/></marker>'; }).join('') + '<marker id="jxmk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>';
    var ox = Math.max(L, Math.min(W - R0, X(0))), oy = Math.max(T0, Math.min(H - B0, Y(0)));
    s += '<line x1="' + (L - 6) + '" y1="' + oy + '" x2="' + (W - 4) + '" y2="' + oy + '" stroke="currentColor" stroke-opacity=".7" marker-end="url(#jxmk)"/><line x1="' + ox + '" y1="' + (H - B0 + 6) + '" x2="' + ox + '" y2="4" stroke="currentColor" stroke-opacity=".7" marker-end="url(#jxmk)"/>';
    (P.shapes || []).forEach(function (sh2) { if (sh2.circle) { var c = sh2.circle; s += '<circle cx="' + X(F(c[0])(V, tc)) + '" cy="' + Y(F(c[1])(V, tc)) + '" r="' + Math.abs(F(c[2])(V, tc) * sw) + '" fill="' + (sh2.fill || 'none') + '" stroke="' + (sh2.stroke || 'currentColor') + '" stroke-opacity=".5"' + (sh2.dash ? ' stroke-dasharray="5 4"' : '') + '/>'; } if (sh2.line) { var l = sh2.line; s += '<line x1="' + X(F(l[0])(V, tc)) + '" y1="' + Y(F(l[1])(V, tc)) + '" x2="' + X(F(l[2])(V, tc)) + '" y2="' + Y(F(l[3])(V, tc)) + '" stroke="' + (sh2.stroke || 'currentColor') + '" stroke-opacity=".6" stroke-width="' + (sh2.w || 1.5) + '"' + (sh2.dash ? ' stroke-dasharray="5 4"' : '') + '/>'; } });
    var all = pts.map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); }).join(' ');
    var done = pts.filter(function (p) { return p[2] <= tc + 1e-9; }).map(function (p) { return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); }).join(' ');
    s += '<polyline points="' + all + '" fill="none" stroke="' + col.r + '" stroke-opacity=".35" stroke-width="2" stroke-dasharray="5 4"/>';
    if (done) s += '<polyline points="' + done + '" fill="none" stroke="' + col.r + '" stroke-width="2.8" stroke-linejoin="round"/>';
    var cx = fx(V, tc), cy = fy(V, tc);
    if (isFinite(cx) && isFinite(cy)) {
      var X0 = X(cx), Y0 = Y(cy), vx = fvx(V, tc), vy = fvy(V, tc), ax = fax(V, tc), ay = fay(V, tc);
      if (isFinite(vx) && isFinite(vy) && (vx || vy)) { var vm = Math.hypot(vx * sw, vy * sh), k = P.vscale ? P.vscale : 55 / Math.max(vm, 1e-9) * Math.min(1, vm / 55 + .35); s += '<line x1="' + X0 + '" y1="' + Y0 + '" x2="' + (X0 + vx * sw * k) + '" y2="' + (Y0 - vy * sh * k) + '" stroke="' + col.b + '" stroke-width="3" marker-end="url(#jxmb)"/>'; }
      if (isFinite(ax) && isFinite(ay) && (ax || ay)) { var am = Math.hypot(ax * sw, ay * sh) || 1; s += '<line x1="' + X0 + '" y1="' + Y0 + '" x2="' + (X0 + ax * sw / am * 40) + '" y2="' + (Y0 - ay * sh / am * 40) + '" stroke="' + col.r + '" stroke-width="3" marker-end="url(#jxmr)"/>'; }
      s += '<circle cx="' + X0 + '" cy="' + Y0 + '" r="7" fill="' + (P.dot || '#e8590c') + '" stroke="#fff" stroke-width="1.5"/>';
    }
    s += '</svg>';
    var lab = function (x, y, t, al) { return '<span style="position:absolute;left:' + (x / W * 100).toFixed(2) + '%;top:' + (y / H * 100).toFixed(2) + '%;transform:translate(' + (al || '-50%') + ',-50%);font-size:13.5px;white-space:nowrap">' + R(t) + '</span>'; };
    var h = '<div style="position:relative;width:100%">' + s + lab(W - 6, oy - 12, P.xl == null ? '$x$' : P.xl, '-100%') + lab(ox + 8, 8, P.yl == null ? '$y$' : P.yl, '0') + lab(ox - 8, oy + 10, 'O');
    (P.labels || []).forEach(function (q) { h += lab(X(F(q[0])(V, tc)), Y(F(q[1])(V, tc)), q[2], q[3]); });
    return h + '</div>';
  }
  function dec(st) { var s = String(st); return s.indexOf('.') < 0 ? 0 : s.length - s.indexOf('.') - 1; }
  function nice(a, b) { var span = b - a; if (!(span > 0)) return []; var raw = span / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, st = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p, out = []; for (var v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) out.push(+v.toFixed(6)); return out.filter(function (v) { return Math.abs(v) > 1e-9; }); }

  function pEx(pg) {
    var exs = D.examples || []; if (!exs.length) { pg.appendChild(el('div', 'jx-card', '本节无例题。')); return; }
    pg.classList.add('jfull');
    var g = el('div', 'jx-split jex'); pg.appendChild(g);
    var L = el('div', 'jx-col'); g.appendChild(L);
    var tabs = el('div', 'jx-subtabs'); L.appendChild(tabs);
    exs.forEach(function (x, i) { var b = el('button', '', R(x.title || ('例' + (i + 1)))); b.type = 'button'; b.setAttribute('aria-current', i === S.ex); b.onclick = function () { S.ex = i; show(3); }; tabs.appendChild(b); });
    var E = exs[S.ex]; var sc = el('div', 'jx-scroll'); L.appendChild(sc); var c = el('div', 'jx-card jx-ex'); sc.appendChild(c);
    c.innerHTML = '<div class="jstem">' + R(E.stem) + '</div>' + fig(E.fig, 1);
    var n = S.exStep[S.ex] || 0;
    if (E.opts) {
      var os = el('div', 'jx-opts'); c.appendChild(os); var fb = el('div', 'jx-fb'); c.appendChild(fb);
      E.opts.forEach(function (o, j) { var b = el('button', 'jx-opt', String.fromCharCode(65 + j) + '．' + R(o)); b.type = 'button'; os.appendChild(b); b.onclick = function () { os.querySelectorAll('.jx-opt').forEach(function (x, k) { x.classList.toggle('jok', k === E.a && j === E.a); x.classList.toggle('jno', k === j && j !== E.a); }); fb.innerHTML = j === E.a ? '<b class="jok">正确。</b>看看下面的分析是否和你想的一样。' : '<b class="jno">再想想。</b>' + (E.why && E.why[j] ? R(E.why[j]) : '可以点“下一步分析”看提示。'); }; });
    }
    var st = el('div', 'jsteps'); c.appendChild(st);
    var row = el('div', 'jx-row'); L.appendChild(row);
    var nb = el('button', 'jx-btn pri', '下一步分析 ›'), ab = el('button', 'jx-btn', '完整解答'), rb = el('button', 'jx-btn', '收起重来');
    [nb, ab, rb].forEach(function (b) { b.type = 'button'; row.appendChild(b); });
    function render() {
      st.innerHTML = '';
      for (var i = 0; i < Math.min(n, E.steps.length); i++) { var s2 = E.steps[i]; st.appendChild(el('div', 'jstep', '<span class="jn">' + (i + 1) + '</span><span class="jt">' + R(s2.t) + '</span>' + (s2.y ? '<span class="jw">' + R(s2.y) + '</span>' : ''))); }
      var old = c.querySelector('.jans'); if (old) old.remove();
      if (n >= E.steps.length && E.ans) c.appendChild(el('div', 'jans', '答案：' + R(E.ans)));
      nb.disabled = n >= E.steps.length; S.exStep[S.ex] = n; if (n) sc.scrollTop = sc.scrollHeight;
    }
    nb.onclick = function () { n++; render(); }; ab.onclick = function () { n = E.steps.length; render(); }; rb.onclick = function () { n = 0; render(); };
    render();
    var Rt = el('div', 'jx-col'); g.appendChild(Rt);
    if (modelRoot()) winPanel(Rt, E.demo || guessTab(E.stem + ' ' + (E.title || '')), { title: '动画演示 · 用模型验证' });
    else g.classList.add('jone');
  }

  function pSum(pg) {
    var wrap = el('div', 'jx-boardwrap'); pg.appendChild(wrap);
    var bd = el('div', 'jx-board'); wrap.appendChild(bd); bd.style.cursor = 'pointer';
    var items = D.sum || [];
    var ctl = el('div', 'jx-bctl'); pg.appendChild(ctl);
    var nb = el('button', 'jx-btn pri', '展开下一条 ›'), ab = el('button', 'jx-btn', '全部展开'), cnt = el('span', 'jcnt');
    [nb, ab].forEach(function (b) { b.type = 'button'; ctl.appendChild(b); }); ctl.appendChild(cnt);
    function render() {
      bd.innerHTML = '<div class="jbh">课堂小结 · ' + esc(D.title || '') + '</div>';
      var grid = el('div', 'jx-sum'); bd.appendChild(grid);
      for (var i = 0; i < S.sumN; i++) grid.appendChild(el('div', 'jit', '<span class="jk">' + R(items[i].k) + '</span>' + R(items[i].v)));
      if (S.sumN >= items.length && D.warn && D.warn.length) bd.appendChild(el('ul', 'jx-warn', '<div style="color:var(--j-cy);font-weight:900;margin-left:-1.2em">易错提醒</div>' + D.warn.map(function (w) { return '<li>' + R(w) + '</li>'; }).join('')));
      if (S.sumN < items.length) bd.appendChild(el('div', 'jph', '点击黑板逐条展开'));
      cnt.textContent = S.sumN + ' / ' + items.length; nb.disabled = S.sumN >= items.length;
    }
    bd.onclick = nb.onclick = function () { if (S.sumN < items.length) { S.sumN++; render(); } };
    ab.onclick = function () { S.sumN = items.length; render(); };
    render();
  }

  function pQuiz(pg) {
    var Q = D.quiz || []; if (!Q.length) { pg.appendChild(el('div', 'jx-card', '本节无练习。')); return; }
    pg.classList.add('jfull');
    var st = S.quiz; if (!st.order) { st.order = Q.map(function (q) { return q.opts ? shuffle(q.opts.map(function (_, i) { return i; })) : null; }); st.res = {}; st.pk = {}; st.val = {}; st.qi = 0; }
    var top = el('div', 'jx-qtop'); pg.appendChild(top);
    var dots = el('div', 'jx-qdots'); top.appendChild(dots);
    var sc = el('div', 'jx-score'); top.appendChild(sc);
    var redo = el('button', 'jx-btn jsm', '重新作答'); redo.type = 'button'; redo.onclick = function () { S.quiz = {}; show(5); }; top.appendChild(redo);
    var g = el('div', 'jx-split jqz'); pg.appendChild(g);
    var L = el('div', 'jx-col jx-quiz'); g.appendChild(L);
    var scr = el('div', 'jx-scroll'); L.appendChild(scr);
    var nav = el('div', 'jx-row'); L.appendChild(nav);
    var pb = el('button', 'jx-btn', '‹ 上一题'), nx = el('button', 'jx-btn pri', '下一题 ›'); pb.type = nx.type = 'button'; nav.appendChild(pb); nav.appendChild(nx);
    var Rt = el('div', 'jx-col'); g.appendChild(Rt); var W = modelRoot() ? null : 0;
    if (W === 0) g.classList.add('jone');
    function score() {
      var a = 0, o = 0; Object.keys(st.res).forEach(function (k) { a++; if (st.res[k]) o++; });
      sc.innerHTML = '已答 <b>' + a + '</b> / ' + Q.length + '　答对 <b>' + o + '</b>' + (a === Q.length ? '　<span style="color:var(--j-acc);font-weight:700">' + (o === Q.length ? '全部正确，掌握得很好！' : '点题号回看做错的题。') + '</span>' : '');
      dots.innerHTML = ''; Q.forEach(function (q, i) { var b = el('button', 'jqd' + (i === st.qi ? ' jcur' : '') + (st.res[i] === true ? ' jok' : st.res[i] === false ? ' jno' : ''), String(i + 1)); b.type = 'button'; b.title = q.lv || ''; b.onclick = function () { go(i); }; dots.appendChild(b); });
    }
    function go(i) { st.qi = Math.max(0, Math.min(Q.length - 1, i)); render(); }
    pb.onclick = function () { go(st.qi - 1); }; nx.onclick = function () { go(st.qi + 1); };
    function render() {
      var i = st.qi, q = Q[i]; scr.innerHTML = ''; var c = el('div', 'jqi'); scr.appendChild(c);
      c.innerHTML = '<div class="jqh"><span class="jno">' + (i + 1) + '．</span><span>' + R(q.q) + (q.lv ? '<span class="jlv">' + q.lv + '</span>' : '') + (q.multi ? '<span class="jlv">多选</span>' : '') + '</span></div>' + fig(q.fig, 1);
      var fb = el('div', 'jx-fb');
      var done = st.res[i] != null;
      var expl = function (ok, extra) { return (ok ? '<b class="jok">正确。</b>' : '<b class="jno">不对。</b>' + extra) + R(q.exp || ''); };
      if (q.kind === 'num') {
        var nr = el('div', 'jnum', '<input type="text" inputmode="decimal" placeholder="填数值"><span>' + R(q.unit ? '$@r{' + q.unit + '}$' : '') + '</span>'); c.appendChild(nr);
        var b = el('button', 'jx-btn', '提交'); b.type = 'button'; nr.appendChild(b);
        var inp = nr.querySelector('input'), ansTxt = '正确答案：' + R('$' + fmt(q.a) + (q.unit ? ' @r{' + q.unit + '}' : '') + '$') + '。';
        if (done) { inp.value = st.val[i]; inp.disabled = true; inp.style.borderColor = st.res[i] ? 'var(--j-ok)' : 'var(--j-no)'; fb.innerHTML = expl(st.res[i], ansTxt); }
        b.onclick = function () { if (st.res[i] != null) return; var v = parseFloat(inp.value.replace(/[−—]/g, '-').replace(/，/g, '.')); if (!isFinite(v)) return; var ok = Math.abs(v - q.a) <= Math.max(Math.abs(q.a) * (q.tol == null ? 0.02 : q.tol), q.atol == null ? (q.a === 0 ? 0.01 : 0) : q.atol) + 1e-9; st.res[i] = ok; st.val[i] = inp.value; render(); };
      } else {
        var os = el('div', 'jx-opts'); c.appendChild(os); var ord = st.order[i], ans = [].concat(q.a), picked = [];
        var judge = function (pk) { st.res[i] = pk.length === ans.length && pk.every(function (x) { return ans.indexOf(x) >= 0; }); st.pk[i] = pk; render(); };
        ord.forEach(function (oi, j) {
          var bt = el('button', 'jx-opt', String.fromCharCode(65 + j) + '．' + R(q.opts[oi])); bt.type = 'button'; os.appendChild(bt);
          if (done) { var pk0 = st.pk[i] || []; bt.classList.toggle('jok', ans.indexOf(oi) >= 0); bt.classList.toggle('jno', pk0.indexOf(oi) >= 0 && ans.indexOf(oi) < 0); }
          bt.onclick = function () {
            if (st.res[i] != null) return;
            if (q.multi) { var k = picked.indexOf(oi); if (k >= 0) { picked.splice(k, 1); bt.classList.remove('jpick'); } else { picked.push(oi); bt.classList.add('jpick'); } return; }
            judge([oi]);
          };
        });
        if (q.multi && !done) { var sb = el('button', 'jx-btn', '提交'); sb.type = 'button'; sb.style.marginTop = '8px'; sb.onclick = function () { if (picked.length) judge(picked); }; c.appendChild(sb); }
        if (done) { var why = ''; if (q.why) (st.pk[i] || []).forEach(function (oi) { if (ans.indexOf(oi) < 0 && q.why[oi]) why += R(q.why[oi]) + ' '; }); fb.innerHTML = expl(st.res[i], '正确答案：' + ans.map(function (x) { return String.fromCharCode(65 + ord.indexOf(x)); }).sort().join('、') + '。' + why); }
      }
      c.appendChild(fb);
      pb.disabled = i === 0; nx.disabled = i === Q.length - 1; score();
      var t = q.demo || guessTab(q.q + ' ' + (q.opts || []).join(' ') + ' ' + (q.exp || ''));
      if (W === null) W = winPanel(Rt, t, { title: '动画演示 · 对照模型思考' }); else if (W) W.tab(t);
    }
    render();
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- 画笔（停顿约半秒自动拉直） ---------- */
  function makeInk(host) {
    var cv = el('canvas', 'jx-ink'); host.appendChild(cv); var g = cv.getContext('2d');
    var st = { mode: 'pointer', col: 0, w: 1, strokes: [], cur: null, tm: null };
    var COLS = function () { return ['#e03131', '#1c62d6', isDark() ? '#f2f2ea' : '#17181b', '#f08c00', '#2f9e44']; }, WS = [2.5, 4, 7];
    function size() { var r = host.getBoundingClientRect(), d = window.devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; g.setTransform(d, 0, 0, d, 0, 0); draw(); }
    function draw() {
      var r = host.getBoundingClientRect(); g.clearRect(0, 0, r.width, r.height); g.lineCap = 'round'; g.lineJoin = 'round';
      st.strokes.concat(st.cur ? [st.cur] : []).forEach(function (s) { g.strokeStyle = COLS()[s.c]; g.lineWidth = WS[s.w]; g.beginPath(); s.p.forEach(function (p, i) { i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); if (s.p.length === 1) g.lineTo(s.p[0][0] + .1, s.p[0][1]); g.stroke(); });
    }
    function pos(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function snap(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), st45 = Math.PI / 4, k = Math.round(ang / st45); if (Math.abs(ang - k * st45) < 0.1) { ang = k * st45; return [a[0] + L * Math.cos(ang), a[1] + L * Math.sin(ang)]; } return b; }
    function eraseAt(p) { var n = st.strokes.length; st.strokes = st.strokes.filter(function (s) { return !s.p.some(function (q, i) { if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 12) return true; var o = s.p[i + 1]; if (!o) return false; var vx = o[0] - q[0], vy = o[1] - q[1], l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((p[0] - q[0]) * vx + (p[1] - q[1]) * vy) / l2)); return Math.hypot(q[0] + t * vx - p[0], q[1] + t * vy - p[1]) < 10; }); }); if (n !== st.strokes.length) draw(); }
    var down = false;
    cv.addEventListener('pointerdown', function (e) { if (st.mode === 'pointer') return; down = true; cv.setPointerCapture(e.pointerId); var p = pos(e); if (st.mode === 'eraser') { eraseAt(p); return; } st.cur = { c: st.col, w: st.w, p: [p], line: false }; arm(); draw(); });
    cv.addEventListener('pointermove', function (e) {
      if (!down) return; var p = pos(e);
      if (st.mode === 'eraser') { eraseAt(p); return; }
      var s = st.cur; if (!s) return;
      if (s.line) { s.p = [s.p[0], snap(s.p[0], p)]; }
      else { var l = s.p[s.p.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.2) { s.p.push(p); arm(); } }
      draw();
    });
    function arm() { clearTimeout(st.tm); st.tm = setTimeout(function () { var s = st.cur; if (s && !s.line && s.p.length > 3) { var a = s.p[0], b = s.p[s.p.length - 1]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 14) { s.line = true; s.p = [a, snap(a, b)]; draw(); } } }, 520); }
    function up() { if (!down) return; down = false; clearTimeout(st.tm); if (st.cur) { st.strokes.push(st.cur); st.cur = null; } draw(); }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    window.addEventListener('resize', size);
    return {
      st: st, draw: draw, size: size, COLS: COLS,
      setMode: function (m) { st.mode = m; root.classList.toggle('jinking', m === 'pen'); root.classList.toggle('jerasing', m === 'eraser'); syncBar(); },
      undo: function () { st.strokes.pop(); draw(); }, clear: function (q) { st.strokes = []; st.cur = null; draw(); }
    };
  }
  var penBar;
  function syncBar() {
    if (!penBar) return; var st = ink.st;
    penBar.querySelectorAll('[data-m]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === st.mode); });
    penBar.querySelectorAll('[data-c]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.c === st.col); b.querySelector('.jsw').style.background = ink.COLS()[+b.dataset.c]; });
    penBar.querySelectorAll('[data-w]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.w === st.w); });
  }
  function buildPen(foot) {
    penBar = el('div', 'jx-pen'); foot.appendChild(penBar);
    var h = '<button type="button" data-m="pointer" title="指针（V）">指针</button><button type="button" data-m="pen" title="画笔（P）">画笔</button><button type="button" data-m="eraser" title="橡皮（E）">橡皮</button><span class="jsep"></span>';
    for (var i = 0; i < 5; i++) h += '<button type="button" data-c="' + i + '"><span class="jsw"></span></button>';
    h += '<span class="jsep"></span>' + [5, 7, 10].map(function (d, i) { return '<button type="button" data-w="' + i + '"><span class="jdot" style="width:' + d + 'px;height:' + d + 'px"></span></button>'; }).join('');
    h += '<span class="jsep"></span><button type="button" data-a="undo" title="撤销（Ctrl+Z）">撤销</button><button type="button" data-a="clear">清空</button><button type="button" data-a="side" title="工具条左右切换">⇆</button>';
    penBar.innerHTML = h;
    penBar.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.m) ink.setMode(b.dataset.m);
      if (b.dataset.c) { ink.st.col = +b.dataset.c; if (ink.st.mode !== 'pen') ink.setMode('pen'); }
      if (b.dataset.w) { ink.st.w = +b.dataset.w; if (ink.st.mode !== 'pen') ink.setMode('pen'); }
      if (b.dataset.a === 'undo') ink.undo(); if (b.dataset.a === 'clear') ink.clear();
      if (b.dataset.a === 'side') { foot.classList.toggle('jl'); try { localStorage.setItem('jxPenL', foot.classList.contains('jl') ? '1' : ''); } catch (er) {} }
      syncBar();
    };
    try { if (localStorage.getItem('jxPenL')) foot.classList.add('jl'); } catch (er) {}
    syncBar();
  }

  /* ---------- 探究模式：任务单胶囊 ---------- */
  var pillHdr = null, pillH0 = 0;
  function buildPill() {
    pill = el('div'); pill.id = 'jxPill';
    pill.innerHTML = '<button type="button" class="jb0" data-a="menu" title="回到教学流程">☰ <span class="jlong">教学流程</span></button><button type="button" data-a="task" title="探究任务">任务 ▾</button><button type="button" data-a="next" title="下一步：例题精讲">例题 ›</button><button type="button" data-a="fs" title="全屏（F）">全屏</button>';
    var host = document.querySelector('#app .top .row2, .top .row2');
    var hdr = host || document.querySelector('header');
    pillHdr = host ? host.closest('header, .top') : hdr; pillH0 = pillHdr ? pillHdr.offsetHeight : 0;
    if (host) host.insertBefore(pill, host.firstChild);
    else if (hdr) { hdr.appendChild(pill); }
    else { pill.classList.add('jfloat'); document.body.appendChild(pill); }
    pill.style.display = 'none';
    pill.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var a = b.dataset.a; if (a === 'menu') show(1); else if (a === 'next') show(3); else if (a === 'fs') toggleFS(); else if (a === 'task') { pop && pop.style.display !== 'none' && pop.parentNode ? closePop() : openPop(); } };
  }
  function placePill() { if (!pill || !pill.classList.contains('jfloat')) return; var h = pillHdr ? pillHdr.getBoundingClientRect().bottom : 8; pill.style.top = Math.max(6, Math.round(h + 6)) + 'px'; }
  window.addEventListener('resize', function () { placePill(); });
  function openPop() {
    closePop(); if (!D.tasks || !D.tasks.length) return;
    pop = el('div'); pop.id = 'jxPop'; theme();
    pop.innerHTML = '<h4>探究任务 · 按顺序完成，边做边勾选</h4><ol>' + D.tasks.map(function (t, i) { return '<li><input type="checkbox"' + (S['t' + i] ? ' checked' : '') + ' data-i="' + i + '"><span>' + CIR[i] + ' ' + R(t.t) + '</span>' + (t.tab ? '<button type="button" data-g="' + i + '">打开</button>' : '') + '</li>'; }).join('') + '</ol><div class="jrow"><button type="button" data-a="x">收起</button><button type="button" class="pri" data-a="next">完成，去例题精讲 ›</button></div>';
    (document.fullscreenElement || document.body).appendChild(pop);
    var r = pill && pill.offsetParent ? pill.getBoundingClientRect() : { left: 12, bottom: 70, width: 0 };
    pop.style.top = Math.min(r.bottom + 8, innerHeight - 120) + 'px'; pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
    if (pill && pill.classList.contains('jfloat')) { pop.style.top = (r.bottom + 8) + 'px'; pop.style.left = Math.max(8, Math.min(r.right - pop.offsetWidth, innerWidth - pop.offsetWidth - 8)) + 'px'; }
    pop.style.maxHeight = Math.max(160, innerHeight - pop.getBoundingClientRect().top - 12) + 'px';
    pop.onclick = function (e) {
      var t = e.target; if (t.dataset.i != null) { S['t' + t.dataset.i] = t.checked; return; }
      if (t.dataset.g != null) { goTab(D.tasks[+t.dataset.g].tab); var cb = pop.querySelector('[data-i="' + t.dataset.g + '"]'); if (cb) { cb.checked = true; S['t' + t.dataset.g] = true; } closePop(); }
      if (t.dataset.a === 'x') closePop(); if (t.dataset.a === 'next') show(3);
    };
  }
  function closePop() { if (pop && pop.parentNode) pop.parentNode.removeChild(pop); pop = null; }

  /* ---------- 组装 ---------- */
  var prevB, nextB, fsB;
  function build() {
    root = el('div'); root.id = 'jx';
    var top = el('div', 'jx-top'); root.appendChild(top);
    top.innerHTML = '<div class="jx-brand"><b>' + R(D.title || document.title) + '</b><small>' + R(D.sub || '') + '</small></div>';
    var nav = el('nav', 'jx-steps'); top.appendChild(nav);
    STEPS.forEach(function (s, i) { var b = el('button', '', CIR[i] + ' ' + s[1]); b.type = 'button'; b.onclick = function () { show(i); }; nav.appendChild(b); });
    fsB = el('button', 'jx-btn', '全屏'); fsB.type = 'button'; fsB.title = '全屏（F）'; fsB.onclick = toggleFS; top.appendChild(fsB);
    body = el('div', 'jx-body'); root.appendChild(body);
    var foot = el('div', 'jx-foot'); root.appendChild(foot);
    var navb = el('div', 'jx-nav'); foot.appendChild(navb);
    prevB = el('button', 'jx-btn', '‹ 上一步'); nextB = el('button', 'jx-btn pri', ''); prevB.type = nextB.type = 'button';
    prevB.onclick = function () { show(Math.max(0, S.step - 1)); }; nextB.onclick = function () { if (S.step < 5) show(S.step + 1); else { S.done[5] = 1; show(0); } };
    navb.appendChild(prevB); navb.appendChild(nextB);
    navb.appendChild(el('span', 'jx-keys', '<kbd>P</kbd> 画笔 <kbd>E</kbd> 橡皮 <kbd>V</kbd> 指针 · 停顿半秒自动拉直'));
    document.body.appendChild(root);
    ink = makeInk(root); buildPen(foot);
    buildPill(); theme();
    new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    if (window.matchMedia) try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme); } catch (e) {}
    setTimeout(ink.size, 30); window.addEventListener('resize', function () { ink.size(); });
    document.addEventListener('fullscreenchange', fsLabel); document.addEventListener('webkitfullscreenchange', fsLabel);
    document.addEventListener('fullscreenchange', function () { var f = document.fullscreenElement; var host = f && f !== document.documentElement ? f : document.body; if (root.parentNode !== host) host.appendChild(root); setTimeout(ink.size, 60); });
    window.addEventListener('keydown', function (e) {
      if (root.hidden) { var tg = (e.target && e.target.tagName) || ''; if (e.key && e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(tg) && !modelFS()) { toggleFS(); e.preventDefault(); } return; } var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) { e.stopPropagation(); return; }
      var k = e.key.toLowerCase(), hit = true;
      if ((e.ctrlKey || e.metaKey) && k === 'z') ink.undo();
      else if (e.ctrlKey || e.metaKey || e.altKey) hit = false;
      else if (k === 'p') ink.setMode('pen'); else if (k === 'e') ink.setMode('eraser'); else if (k === 'v' || k === 'escape') ink.setMode('pointer');
      else if (k === 'f') toggleFS(); else if (k === 'arrowright' || k === 'pagedown') nextB.click(); else if (k === 'arrowleft' || k === 'pageup') prevB.click();
      else hit = false;
      if (hit) { e.preventDefault(); } e.stopPropagation();
    }, true);
    body.addEventListener('click', function (e) { var f = e.target.closest && e.target.closest('.jx-fig.janim'); if (f) { var h = f.innerHTML; f.innerHTML = ''; void f.offsetWidth; f.innerHTML = h; animSvg(f); } });
    new MutationObserver(function (ms) { ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) [].forEach.call(n.querySelectorAll ? n.querySelectorAll('.jx-fig.janim') : [], animSvg); }); }); }).observe(body, { childList: true, subtree: true });
    focusTabs();
    show(0);
  }
  function isFS() { var d = document; return !!(d.fullscreenElement || d.webkitFullscreenElement) || document.documentElement.classList.contains('jx-pfs'); }
  function fsLabel() { var t = isFS() ? '退出全屏' : '全屏'; if (fsB) fsB.textContent = t; var pb = pill && pill.querySelector('[data-a=fs]'); if (pb) pb.textContent = t; }
  /* 模型自带的全屏按钮（探究演示里用它，避免同一画面出现两个全屏按钮） */
  function modelFS() { return [].slice.call(document.querySelectorAll('button, [role=button]')).filter(function (b) { return !own(b) && (b.offsetWidth || b.offsetHeight) && b.style.display !== 'none' && /全屏/.test(b.textContent || ''); })[0] || null; }
  function toggleFS() {
    var d = document, de = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
    if (de.classList.contains('jx-pfs')) { de.classList.remove('jx-pfs'); fsLabel(); setTimeout(ink.size, 60); return; }
    var pseudo = function () { de.classList.add('jx-pfs'); fsLabel(); setTimeout(ink.size, 60); };
    var req = de.requestFullscreen || de.webkitRequestFullscreen; if (!req) { pseudo(); return; }
    try { var p = req.call(de); if (p && p.catch) p.catch(pseudo); } catch (e) { pseudo(); }
  }
  function start() { if (document.getElementById('jx')) return; try { build(); } catch (e) { if (window.console) console.error('jx', e); } }
  if (document.readyState === 'complete') setTimeout(start, 0); else window.addEventListener('load', function () { setTimeout(start, 0); });
})();
