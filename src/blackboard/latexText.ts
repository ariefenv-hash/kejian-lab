/**
 * LaTeX 文本降级（canvas 侧）
 *
 * 「所有地方尽可能用 LaTeX 呈现」的绕道实现：canvas 无法绘制 KaTeX 的 DOM，
 * 因此全站文字**统一以 LaTeX 书写**，DOM 侧由 KaTeX 真排版（见 mathText.ts），
 * canvas 侧由本函数把 LaTeX 降级成 Unicode 可读串后交给 fillText。
 *
 * 覆盖：\text{} / \mathrm{} / \frac / \sqrt / \quad \perp \Rightarrow \to
 *       \times \approx \cos \sin \tan \alpha \theta \circ、上下标数字/字母、
 *       $...$ 定界、\, \; 细间距、\min 等常用命令。
 * 纯中文叙述原样保留，不强行套公式。
 */
const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε',
  theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', omega: 'ω', Omega: 'Ω',
  perp: '⊥', times: '×', cdot: '·', approx: '≈', Rightarrow: '⇒', to: '→',
  leq: '≤', geq: '≥', neq: '≠', infty: '∞', circ: '°', quad: ' ', qquad: '  ',
  cos: ' cos', sin: ' sin', tan: ' tan', min: 'min', max: 'max', prime: '′',
  text: '', mathrm: '', mathbf: '', displaystyle: '', left: '', right: '',
};

const SUB = '₀₁₂₃₄₅₆₇₈₉ₐₑᵢₒₓₕₖₗₘₙₚₛₜ';
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ', '′': '′' };
const KEYS = '0123456789aeioxhklmnpst';
const subOf = (c: string) => SUB[KEYS.indexOf(c)] ?? c;
const supOf = (c: string) => SUP[c] ?? c;

/** 取一组内容：{...}（支持一层嵌套）、单条 \command、或单字符。 */
function group(s: string, i: number): { body: string; i: number } {
  if (s[i] === '\\') {
    let j = i + 1;
    while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
    return { body: s.slice(i, j), i: j };
  }
  if (s[i] !== '{') return { body: s[i] ?? '', i: i + 1 };
  let depth = 1, j = i + 1;
  while (j < s.length && depth) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; j++; }
  return { body: s.slice(i + 1, j - 1), i: j };
}

export function latexText(tex: string): string {
  let out = '', i = 0;
  while (i < tex.length) {
    const c = tex[i];
    if (c === '$') { i++; continue; }
    if (c === '\\') {
      let j = i + 1, cmd = '';
      while (j < tex.length && /[a-zA-Z]/.test(tex[j])) { cmd += tex[j]; j++; }
      if (!cmd) { out += ' '; i = i + 2; continue; } // \, \; 等细间距降级成空格，跳过命令字符
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const a = group(tex, j), b = group(tex, a.i);
        out += `${latexText(a.body)}/${latexText(b.body)}`; i = b.i; continue;
      }
      if (cmd === 'sqrt') {
        const a = group(tex, j);
        out += `√${latexText(a.body).replace(/^(\S+)$/, '($1)')}`; i = a.i; continue;
      }
      if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf' || cmd === 'operatorname') {
        const a = group(tex, j);
        out += a.body; i = a.i; continue;
      }
      if (cmd in GREEK) { out += GREEK[cmd]; i = j; continue; }
      i = j; continue; // 未知命令丢弃，不漏控制字符到版面
    }
    if (c === '_' || c === '^') {
      const a = group(tex, i + 1);
      const map = c === '_' ? subOf : supOf, mark = c === '_' ? '_' : '^';
      // 能映射成 Unicode 上下标的逐字符降级；不能映射的保留 _/^ 记号，避免 v_A 丢下标
      out += [...latexText(a.body)].map(ch => {
        const v = map(ch);
        return v === ch && /[A-Za-z]/.test(ch) ? mark + ch : v;
      }).join('');
      i = a.i; continue;
    }
    if (c === '{' || c === '}') { i++; continue; }
    out += c; i++;
  }
  return out.replace(/\s{3,}/g, '  ').trim();
}
