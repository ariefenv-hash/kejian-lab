/**
 * 轻量公式排版（自编，不依赖 KaTeX / MathJax）
 *
 * 思路来自原资料的「板书里公式要能排版」，但实现另写：把 $...@f{n}{d}$ 这类
 * 极简标记转成 HTML 片段，用于卡片、状态框、结论与题目。
 * 支持：@f 分数 / @s 根号 / @r 罗马体 / @k 关键高亮 / @o 上划线 /
 *       _下标 ^上标 / θ α β Δ 等希腊字母 / 常见运算符。
 */
export interface MathToken { t: 'text' | 'frac' | 'sqrt' | 'grp' | 'key' | 'roman' | 'over'; v: string; a?: MathToken[]; b?: MathToken[] }

const GREEK: Record<string, string> = {
  theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ',
  pi: 'π', mu: 'μ', lambda: 'λ', omega: 'ω', Omega: 'Ω',
};

function parse(s: string, i = 0): { nodes: MathToken[]; i: number } {
  const out: MathToken[] = [];
  let buf = '';
  const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } };
  while (i < s.length) {
    const c = s[i];
    if (c === '}') { i++; break; }
    if (c === '{') { flush(); const r = parse(s, i + 1); out.push({ t: 'grp', v: '', a: r.nodes }); i = r.i; continue; }
    if (c === '@') {
      const k = s[i + 1]; i += 2;
      if (k === 'f') {
        flush(); let r = parse(s, i); const n = r.nodes; i = r.i;
        r = parse(s, i); const d = r.nodes; i = r.i;
        out.push({ t: 'frac', v: '', a: n, b: d }); continue;
      }
      if (k === 's' || k === 'o' || k === 'k' || k === 'r') {
        flush(); const r = parse(s, i); i = r.i;
        out.push({ t: k === 's' ? 'sqrt' : k === 'o' ? 'over' : k === 'k' ? 'key' : 'roman', v: '', a: r.nodes });
        continue;
      }
      buf += '@'; continue;
    }
    if (c === '_' || c === '^') {
      flush();
      const r = s[i + 1] === '{' ? parse(s, i + 2) : { nodes: [{ t: 'text' as const, v: s[i + 1] || '' }], i: i + 2 };
      out.push({ t: 'grp', v: c === '_' ? 'sub' : 'sup', a: r.nodes }); i = r.i; continue;
    }
    buf += c; i++;
  }
  flush();
  return { nodes: out, i };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function render(nodes: MathToken[]): string {
  return nodes.map(n => {
    const inner = n.a ? render(n.a) : esc(n.v);
    switch (n.t) {
      case 'frac': return `<span class="mm-frac"><span class="mm-n">${inner}</span><span class="mm-d">${n.b ? render(n.b) : ''}</span></span>`;
      case 'sqrt': return `<span class="mm-sqrt">√<span class="mm-rad">${inner}</span></span>`;
      case 'over': return `<span class="mm-over">${inner}</span>`;
      case 'key': return `<b class="mm-key">${inner}</b>`;
      case 'roman': return `<span class="mm-roman">${inner}</span>`;
      case 'grp':
        if (n.v === 'sub') return `<sub>${inner}</sub>`;
        if (n.v === 'sup') return `<sup>${inner}</sup>`;
        return `<span class="mm-grp">${inner}</span>`;
      default: {
        let s = esc(n.v);
        for (const [k, v] of Object.entries(GREEK)) s = s.replace(new RegExp(`\\b${k}\\b`, 'g'), v);
        return s.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/->/g, '→').replace(/\*/g, '×');
      }
    }
  }).join('');
}

/** 把含 $...$ 的混合文本转成 HTML（片段内不产生 <script>）。 */
export function mathHtml(input: string): string {
  let out = '', i = 0;
  while (i < input.length) {
    const a = input.indexOf('$', i);
    if (a < 0) { out += esc(input.slice(i)); break; }
    out += esc(input.slice(i, a));
    const b = input.indexOf('$', a + 1);
    if (b < 0) { out += esc(input.slice(a)); break; }
    out += `<span class="mm">${render(parse(input.slice(a + 1, b)).nodes)}</span>`;
    i = b + 1;
  }
  return out;
}

/** 纯文本（用于 aria-label / 断言文本，不带标记）。 */
export function mathPlain(input: string): string {
  return input.replace(/\$/g, '').replace(/@[fsokr]\{|\{|\}/g, '').replace(/_|\^/g, '');
}
