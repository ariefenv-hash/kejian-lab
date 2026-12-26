/* 主菜单：读 manifest 渲染目录，支持搜索 / 标签筛选 / 主题透传。无框架依赖。 */
(function () {
  const $ = s => document.querySelector(s);
  const FEATS = [
    ['可操作演示模型', '滑块、拖拽、播放时间轴与临界值一键设定，几何画面和数值读数实时联动。', 'var(--blue)'],
    ['统一器材画法', '2D 示意画法集中在框架层，同一种器材在各课时里画风、质感一致。', 'var(--orange)'],
    ['公式排版引擎', '$…$ 配合 @f 分式、@s 根号、@r 正体，HTML 与 Canvas 两套渲染共用一套语法。', 'var(--purple)'],
    ['画笔与批注', '指针 / 画笔 / 橡皮、颜色与粗细、撤销清空、停顿半秒自动拉直，配合全屏投影板书。', 'var(--red)'],
    ['分层练习与小测', '单选、多选、数值填空，基础→提高→拓展分层，附答案解析与错因提示。', 'var(--green)'],
    ['课堂流程与主题', '目标导入到课堂练习的完整流程，昼夜主题、窄屏适配，一屏左讲右演。', 'var(--cyan)']
  ];

  function theme() { return document.documentElement.getAttribute('data-theme') || 'dark'; }
  function href(p) { const t = theme(); return t === 'light' ? p + '?theme=light' : p; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  async function load() {
    try {
      const r = await fetch('manifest.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('http ' + r.status);
      return await r.json();
    } catch (e) {
      // file:// 下 fetch 受限，回退到同步脚本提供的同一份数据
      return window.__MANIFEST || null;
    }
  }

  function renderFeats() {
    $('#hFeats').innerHTML = FEATS.map(f =>
      `<div class="h-feat"><b><i style="background:${f[2]}"></i>${esc(f[0])}</b><p>${esc(f[1])}</p></div>`).join('');
  }

  function renderStats(d) {
    const ls = d.lessons || [];
    const secs = ls.reduce((n, l) => n + (l.sections || []).length, 0);
    const tags = new Set(ls.flatMap(l => l.tags || []));
    const flow = (ls[0] && ls[0].flow || []).length;
    const items = [['课时', ls.length], ['演示环节', secs], ['教学环节', flow], ['知识点标签', tags.size]];
    $('#hStats').innerHTML = items.map(x => `<div class="h-stat"><b>${x[1]}</b><span>${esc(x[0])}</span></div>`).join('');
  }

  let DATA = null, tag = '', q = '';

  function renderChips() {
    const tags = [...new Set((DATA.lessons || []).flatMap(l => l.tags || []))];
    $('#hChips').innerHTML = tags.map(t =>
      `<button class="h-chip" type="button" data-t="${esc(t)}" aria-pressed="${tag === t}">${esc(t)}</button>`).join('');
    $('#hChips').onclick = e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      tag = tag === b.dataset.t ? '' : b.dataset.t;
      renderChips(); renderCards();
    };
  }

  function renderCards() {
    const kw = q.trim().toLowerCase();
    const list = (DATA.lessons || []).filter(l => {
      if (tag && !(l.tags || []).includes(tag)) return false;
      if (!kw) return true;
      return [l.no, l.title, l.sub, l.book, l.chapter, ...(l.tags || []), ...(l.sections || [])]
        .join(' ').toLowerCase().includes(kw);
    });
    $('#hCount').textContent = `共 ${list.length} 节`;
    $('#hEmpty').hidden = list.length > 0;
    $('#hCards').innerHTML = list.map(l => `
      <a class="h-card" href="${esc(href(l.path))}">
        <div class="h-card-top"><span class="h-no">${esc(l.no)}</span><h4>${esc(l.title)}</h4></div>
        <div class="h-meta">${esc(l.sub)}</div>
        <div class="h-tags">${(l.tags || []).map(t => `<span class="h-tag">${esc(t)}</span>`).join('')}</div>
        <div class="h-card-flow"><b>演示环节</b>　${(l.sections || []).map(esc).join(' · ')}${l.flow && l.flow.length ? `<br><b>教学流程</b>　${l.flow.map(esc).join(' → ')}` : ''}</div>
        <div class="h-go"><span>${l.minutes ? esc(l.minutes) + ' 分钟' : ''}　${(l.sections || []).length} 个模型</span><span>进入课件 →</span></div>
      </a>`).join('');
  }

  function bindTheme() {
    $('#hTheme').onclick = () => {
      const next = theme() === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('kejian-theme', next); } catch (e) {}
      renderCards(); // 让课时链接带上当前主题
    };
  }

  load().then(d => {
    if (!d) { $('#hCount').textContent = '目录读取失败'; return; }
    DATA = d;
    document.title = d.site.title;
    $('#hTitle').textContent = d.site.title;
    $('#hSub').textContent = d.site.subtitle;
    $('#hDesc').textContent = d.site.headline || d.site.title;
    $('.h-lead').textContent = d.site.description;
    renderStats(d); renderFeats(); renderChips(); renderCards(); bindTheme();
    $('#hSearch').oninput = e => { q = e.target.value; renderCards(); };
  });
})();
