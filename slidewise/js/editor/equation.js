/* js/editor/equation.js — OWNER: G agent. Equations: LaTeX subset -> MathML, editor dialog, Equation tab.
   Public API
     SW.equation.toMathML(latex, display) -> <math> element
     SW.equation.render(element, ctx) -> HTMLElement
     SW.equation.edit(elementId|null)   (null = insert a new equation)
   Supported: ^ _ {} \frac \sqrt[n] \sum \int \prod \lim with limits, Greek letters, operators/relations/arrows,
   \left..\right, matrix/pmatrix/bmatrix/vmatrix/cases environments, accents, \text \mathrm \mathbf, function names. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var Q = SW.equation = {};
  var NS = 'http://www.w3.org/1998/Math/MathML';

  function map(src) { var o = {}; src.split(' ').forEach(function (p) { var i = p.indexOf(':'); o[p.slice(0, i)] = p.slice(i + 1); }); return o; }
  var LETTERS = map('alpha:α beta:β gamma:γ delta:δ epsilon:ε varepsilon:ɛ zeta:ζ eta:η theta:θ vartheta:ϑ iota:ι kappa:κ lambda:λ mu:μ nu:ν xi:ξ pi:π rho:ρ sigma:σ tau:τ upsilon:υ phi:φ varphi:ϕ chi:χ psi:ψ omega:ω ' +
    'Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Upsilon:Υ Phi:Φ Psi:Ψ Omega:Ω infty:∞ partial:∂ nabla:∇ ell:ℓ hbar:ℏ emptyset:∅ aleph:ℵ');
  var OPS = map('pm:± mp:∓ times:× div:÷ cdot:⋅ ast:∗ circ:∘ bullet:∙ oplus:⊕ otimes:⊗ le:≤ leq:≤ ge:≥ geq:≥ ne:≠ neq:≠ approx:≈ equiv:≡ sim:∼ simeq:≃ cong:≅ propto:∝ ll:≪ gg:≫ ' +
    'in:∈ notin:∉ ni:∋ subset:⊂ subseteq:⊆ supset:⊃ supseteq:⊇ cup:∪ cap:∩ setminus:∖ forall:∀ exists:∃ neg:¬ land:∧ wedge:∧ lor:∨ vee:∨ ' +
    'to:→ rightarrow:→ leftarrow:← leftrightarrow:↔ Rightarrow:⇒ Leftarrow:⇐ Leftrightarrow:⇔ implies:⟹ iff:⟺ mapsto:↦ uparrow:↑ downarrow:↓ ' +
    'cdots:⋯ ldots:… dots:… vdots:⋮ ddots:⋱ prime:′ angle:∠ perp:⊥ parallel:∥ mid:∣ therefore:∴ because:∵ degree:° langle:⟨ rangle:⟩ lfloor:⌊ rfloor:⌋ lceil:⌈ rceil:⌉');
  var BIG = map('sum:∑ prod:∏ coprod:∐ bigcup:⋃ bigcap:⋂ bigoplus:⨁');
  var INTEGRALS = map('int:∫ iint:∬ iiint:∭ oint:∮');
  var FUNCTIONS = 'sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh log ln exp det gcd dim ker deg arg Pr'.split(' ');
  var LIMITS = 'lim max min sup inf limsup liminf'.split(' ');
  var ACCENTS = map('hat:^ bar:¯ vec:→ tilde:~ dot:˙ ddot:¨ overline:¯ overrightarrow:→');
  var SPACES = { ',': 0.17, ':': 0.22, ';': 0.28, ' ': 0.25, quad: 1, qquad: 2, '!': -0.17 };
  var MATRICES = { matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''], aligned: ['', ''] };

  function m(tag, attrs, children) {
    var node = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    [].concat(children == null ? [] : children).forEach(function (c) { node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return node;
  }
  function tokenize(src) {
    return String(src || '').match(/\\(?:[a-zA-Z]+\*?|[\s\S])|\d+(?:\.\d+)?|\s+|[\s\S]/g) || [];
  }

  function parse(src, display) {
    var tokens = tokenize(src), pos = 0, depth = 0;
    function peek() { while (pos < tokens.length && /^\s+$/.test(tokens[pos])) pos++; return tokens[pos]; }
    function next() { peek(); return tokens[pos++]; }
    function wrap(list) { return list.length === 1 ? list[0] : m('mrow', null, list); }

    /* raw text of a {...} group, spaces preserved */
    function rawGroup() {
      if (peek() !== '{') return next() || '';
      pos++;
      var out = '', level = 1;
      while (pos < tokens.length) {
        var t = tokens[pos++];
        if (t === '{') level++;
        if (t === '}' && --level === 0) break;
        out += t;
      }
      return out;
    }
    function group() {
      var t = peek();
      if (t === undefined) return m('mrow', { class: 'sw-eq-empty' }, [m('mo', null, '□')]);
      if (t === '{') { pos++; var list = sequence(function (x) { return x === '}'; }); if (peek() === '}') pos++; return m('mrow', null, list); }
      return atom() || m('mrow');
    }
    function sequence(stop) {
      var out = [];
      if (++depth > 40) { pos = tokens.length; depth--; return out; }
      while (peek() !== undefined && !stop(peek())) {
        var t = peek();
        var base = t === '^' || t === '_' ? m('mrow') : atom();
        if (base) out.push(scripts(base));
      }
      depth--;
      return out;
    }
    function scripts(base) {
      var sub = null, sup = null;
      while (peek() === '^' || peek() === '_' || peek() === '\'') {
        var t = next();
        if (t === '\'') sup = m('mo', null, '′');
        else if (t === '^') sup = group();
        else sub = group();
      }
      if (!sub && !sup) return base;
      var under = display && base.getAttribute && base.getAttribute('data-limits') === '1';
      if (sub && sup) return m(under ? 'munderover' : 'msubsup', null, [base, sub, sup]);
      if (sub) return m(under ? 'munder' : 'msub', null, [base, sub]);
      return m(under ? 'mover' : 'msup', null, [base, sup]);
    }
    function delimiter(t) {
      if (t === '.' || t === undefined) return '';
      if (t.charAt(0) === '\\') { var n = t.slice(1); return OPS[n] || (n === '|' ? '‖' : n); }
      return t;
    }
    function fence(open, content, close) {
      var list = [];
      if (open) list.push(m('mo', { stretchy: 'true', fence: 'true' }, open));
      list = list.concat(content);
      if (close) list.push(m('mo', { stretchy: 'true', fence: 'true' }, close));
      return m('mrow', null, list);
    }
    function environment() {
      var env = rawGroup(), rows = [[]];
      function stop(t) { return t === '&' || t === '\\\\' || t === '\\end'; }
      while (peek() !== undefined) {
        rows[rows.length - 1].push(m('mtd', env === 'cases' || env === 'aligned' ? { style: 'text-align:left' } : null, sequence(stop)));
        var t = next();
        if (t === '&') continue;
        if (t === '\\\\') { rows.push([]); continue; }
        if (t === '\\end') rawGroup();
        break;
      }
      if (rows.length > 1 && rows[rows.length - 1].length === 1 && !rows[rows.length - 1][0].textContent) rows.pop();
      var table = m('mtable', null, rows.map(function (r) { return m('mtr', null, r); }));
      var d = MATRICES[env] || ['', ''];
      return fence(d[0], [table], d[1]);
    }
    function command(name) {
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') { var a = group(); return m('mfrac', null, [a, group()]); }
      if (name === 'binom') { var top = group(); return fence('(', [m('mfrac', { linethickness: '0' }, [top, group()])], ')'); }
      if (name === 'sqrt') {
        if (peek() === '[') { pos++; var index = sequence(function (x) { return x === ']'; }); pos++; return m('mroot', null, [group(), wrap(index)]); }
        return m('msqrt', null, group());
      }
      if (name in LETTERS) return m('mi', null, LETTERS[name]);
      if (name in OPS) return m('mo', null, OPS[name]);
      if (name in BIG) return m('mo', { largeop: 'true', movablelimits: 'false', 'data-limits': '1' }, BIG[name]);
      if (name in INTEGRALS) return m('mo', { largeop: 'true' }, INTEGRALS[name]);
      if (FUNCTIONS.indexOf(name) >= 0) return m('mi', { mathvariant: 'normal' }, name);
      if (LIMITS.indexOf(name) >= 0) return m('mo', { movablelimits: 'false', 'data-limits': '1', lspace: '0', rspace: '0.17em' }, name);
      if (name in ACCENTS) return m('mover', { accent: 'true' }, [group(), m('mo', { stretchy: /^over/.test(name) ? 'true' : 'false' }, ACCENTS[name])]);
      if (name === 'underline') return m('munder', null, [group(), m('mo', { stretchy: 'true' }, '_')]);
      if (name === 'text' || name === 'mbox') return m('mtext', null, rawGroup().replace(/ /g, ' '));
      if (name === 'mathrm' || name === 'operatorname') return m('mi', { mathvariant: 'normal' }, rawGroup());
      if (name === 'mathbf') return m('mi', { style: 'font-weight:bold' }, rawGroup());
      if (name === 'mathbb') {
        var BB = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', E: '𝔼' }, letter = rawGroup();
        return m('mi', { mathvariant: 'normal' }, BB[letter] || letter);
      }
      if (name in SPACES) return m('mspace', { width: SPACES[name] + 'em' });
      if (name === 'left') {
        var open = delimiter(next());
        var content = sequence(function (x) { return x === '\\right'; });
        var close = '';
        if (peek() === '\\right') { pos++; close = delimiter(next()); }
        return fence(open, content, close);
      }
      if (name === 'begin') return environment();
      if (name === 'end') { rawGroup(); return null; }
      if (name === 'right') { next(); return null; }
      if (name === '\\') return m('mspace', { linebreak: 'newline' });
      if (/^[{}%$#&_|]$/.test(name)) return m('mo', null, name === '|' ? '‖' : name);
      return m('mtext', { class: 'sw-eq-unknown', mathcolor: '#c00000' }, '\\' + name);
    }
    function atom() {
      var t = next();
      if (t === undefined) return null;
      if (t === '{') { var list = sequence(function (x) { return x === '}'; }); if (peek() === '}') pos++; return m('mrow', null, list); }
      if (t === '}' || t === '&') return null;
      if (t.charAt(0) === '\\' && t.length > 1) return command(t.slice(1).replace(/\*$/, ''));
      if (/^\d/.test(t)) return m('mn', null, t);
      if (/^[a-zA-ZͰ-Ͽ]$/.test(t)) return m('mi', null, t);
      return m('mo', null, t === '-' ? '−' : t === '*' ? '∗' : t);
    }
    return sequence(function () { return false; });
  }

  Q.toMathML = function (latex, display) {
    var math = m('math', display ? { display: 'block' } : null);
    math.appendChild(m('mrow', null, parse(latex, display !== false)));
    return math;
  };
  Q.render = function (el, ctx) {
    var eq = el.equation || {}, theme = (ctx && ctx.theme) || SW.model.currentTheme();
    var box = U.el('div', { class: 'sw-equation' });
    box.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;white-space:nowrap;';
    box.style.fontSize = U.round((eq.size || 28) * 96 / 72, 2) + 'px';
    box.style.color = SW.color.css(eq.color || { scheme: 'tx1' }, theme);
    box.appendChild(Q.toMathML(eq.latex || '', eq.display !== false));
    return box;
  };
  function measure(latex, size) {
    var probe = U.el('div', { style: { position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', display: 'inline-block', whiteSpace: 'nowrap', fontSize: (size * 96 / 72) + 'px' } });
    probe.appendChild(Q.toMathML(latex, false));
    var math = probe.firstChild;
    math.setAttribute('displaystyle', 'true');
    probe.replaceChild(Q.toMathML(latex, true), math);
    probe.firstChild.removeAttribute('display');
    probe.firstChild.setAttribute('displaystyle', 'true');
    document.body.appendChild(probe);
    var r = probe.getBoundingClientRect();
    probe.remove();
    return { w: Math.max(80, Math.ceil(r.width) + 32), h: Math.max(48, Math.ceil(r.height) + 24) };
  }

  var PRESETS = [
    ['Area of Circle', 'A = \\pi r^2'],
    ['Quadratic Formula', 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'],
    ['Binomial Theorem', '(x+a)^n = \\sum_{k=0}^{n} \\binom{n}{k} x^k a^{n-k}'],
    ['Pythagorean Theorem', 'a^2 + b^2 = c^2'],
    ['Taylor Expansion', 'e^x = 1 + \\frac{x}{1!} + \\frac{x^2}{2!} + \\cdots'],
    ['Fourier Series', 'f(x) = a_0 + \\sum_{n=1}^{\\infty} \\left( a_n \\cos\\frac{n \\pi x}{L} + b_n \\sin\\frac{n \\pi x}{L} \\right)'],
    ['Gaussian Integral', '\\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}']
  ];
  var STRUCTURES = [
    ['Fraction', '\\frac{a}{b}'], ['Superscript', 'x^{2}'], ['Subscript', 'x_{i}'], ['Radical', '\\sqrt{x}'], ['nth Root', '\\sqrt[n]{x}'],
    ['Sum', '\\sum_{i=1}^{n} i'], ['Integral', '\\int_{a}^{b} f(x)\\,dx'], ['Product', '\\prod_{i=1}^{n} x_i'], ['Limit', '\\lim_{x \\to 0} f(x)'],
    ['Brackets', '\\left( x \\right)'], ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['Cases', 'f(x) = \\begin{cases} x & x \\ge 0 \\\\ -x & x < 0 \\end{cases}'],
    ['Accent', '\\hat{x}'], ['Vector', '\\vec{v}']
  ];
  var SYMBOLS = 'pm times div cdot le ge ne approx equiv to Rightarrow infty partial nabla in subset cup cap forall exists alpha beta gamma delta theta lambda mu pi sigma phi omega Delta Sigma Omega'.split(' ');

  Q.edit = function (id, initial) {
    var hit = id ? SW.store.find(id) : null;
    var eq = hit ? hit.el.equation : null;
    var area = U.el('textarea', { class: 'sw-input sw-eq-source', rows: 4, spellcheck: 'false', 'aria-label': 'Equation (LaTeX)' });
    area.value = eq ? eq.latex : (initial || PRESETS[1][1]);
    var preview = U.el('div', { class: 'sw-eq-preview' });
    function update() { preview.textContent = ''; preview.appendChild(Q.toMathML(area.value, true)); }
    function insertText(text) {
      var a = area.selectionStart, b = area.selectionEnd;
      area.value = area.value.slice(0, a) + text + area.value.slice(b);
      area.selectionStart = area.selectionEnd = a + text.length;
      area.focus();
      update();
    }
    function key(title, latex, content) {
      return U.el('button', { type: 'button', class: 'sw-eq-key', title: title, 'aria-label': title, onclick: function () { insertText(latex + ' '); } }, [content]);
    }
    var symbols = U.el('div', { class: 'sw-eq-keys' }, SYMBOLS.map(function (s) { return key('\\' + s, '\\' + s, Q.toMathML('\\' + s, false)); }));
    var structures = U.el('div', { class: 'sw-eq-keys' }, STRUCTURES.map(function (s) { return key(s[0], s[1], s[0]); }));
    area.addEventListener('input', update);
    update();
    SW.ui.dialog({
      title: hit ? 'Edit Equation' : 'Insert Equation', width: 580,
      body: U.el('div', { class: 'sw-eq-dialog' }, [structures, symbols, area, preview]),
      buttons: [
        { label: hit ? 'OK' : 'Insert', primary: true, onClick: function (close) {
          var latex = area.value.trim();
          close();
          if (!latex) return;
          if (!hit) { insert(latex); return; }
          var size = measure(latex, eq.size || 28);
          SW.store.mutate('Edit equation', function () {
            var h = SW.store.find(id);
            if (!h) return;
            var cx = h.el.x + h.el.w / 2;
            h.el.equation.latex = latex;
            h.el.w = size.w; h.el.h = size.h; h.el.x = cx - size.w / 2;
          });
        } },
        { label: 'Cancel', cancel: true }
      ]
    });
  };
  function insert(latex) {
    var size = measure(latex, 28);
    return SW.objectInsert('equation', { w: size.w, h: size.h, equation: { latex: latex, display: true, size: 28 } }, 'Insert equation');
  }

  function register() {
    function current() { return SW.objects.selected('equation'); }
    function enabled() { return !!current(); }
    SW.cmd.register('insert.equation', {
      label: 'Equation', shortcut: 'Alt+=', icon: 'obj-equation',
      run: function (a) { var latex = typeof a === 'string' ? a : a && a.latex; if (latex) return insert(latex); Q.edit(null); }
    });
    SW.cmd.register('equation.edit', { label: 'Edit Equation', isEnabled: enabled, run: function () { Q.edit(current().id); } });
    SW.cmd.register('equation.preset', {
      label: 'Equation Preset', isEnabled: enabled,
      run: function (latex) {
        var el = current(), size = measure(latex, el.equation.size || 28);
        SW.objects.change('equation', 'Change equation', function (x) { x.equation.latex = latex; x.w = size.w; x.h = size.h; });
      }
    });
    SW.cmd.register('equation.size', {
      label: 'Equation Size', isEnabled: enabled,
      run: function (v) {
        v = U.clamp(+v || 28, 8, 200);
        SW.objects.change('equation', 'Equation size', function (x) { var s = measure(x.equation.latex, v); x.equation.size = v; x.w = s.w; x.h = s.h; });
      }
    });
    SW.cmd.register('equation.color', { label: 'Equation Color', isEnabled: enabled, run: function (c) { SW.objects.change('equation', 'Equation color', function (x) { if (c) x.equation.color = c; else delete x.equation.color; }); } });

    SW.icons.register('obj-equation', '<path d="M17 5H7l6 7-6 7h10" fill="none" stroke="currentColor" stroke-width="1.8"/>');
    var R = SW.ribbon;
    R.addGroup('insert', { id: 'symbols', label: 'Symbols', order: 80, controls: [
      { type: 'split', id: 'ins-equation', label: 'Equation', cmd: 'insert.equation', icon: 'obj-equation', size: 'large', order: 10,
        menu: PRESETS.map(function (p) { return { label: p[0], cmd: 'insert.equation', args: p[1] }; }).concat([{ separator: true }, { label: 'Insert New Equation…', cmd: 'insert.equation' }]) }
    ] });
    R.addGroup('equation', { id: 'eq-tools', label: 'Tools', order: 10, controls: [
      { type: 'button', id: 'eq-edit', label: 'Edit Equation', cmd: 'equation.edit', icon: 'obj-equation', size: 'large' },
      { type: 'menu', id: 'eq-presets', label: 'Built-In', icon: 'obj-equation', size: 'large', menu: PRESETS.map(function (p) { return { label: p[0], cmd: 'equation.preset', args: p[1] }; }) }
    ] });
    R.addGroup('equation', { id: 'eq-format', label: 'Format', order: 20, controls: [
      { type: 'col', controls: [
        { type: 'number', label: 'Size', unit: 'pt', min: 8, max: 200, step: 2, cmd: 'equation.size', get: function () { var e = current(); return e ? e.equation.size || 28 : 28; } },
        { type: 'color', id: 'eq-color', label: 'Color', cmd: 'equation.color', automatic: true, size: 'small', get: function () { var e = current(); return (e && e.equation.color) || { scheme: 'tx1' }; } }
      ] }
    ] });
    SW.editor.registerDoubleClick('equation', function (el) { Q.edit(el.id); return true; });
    SW.editor.registerContextMenu('equation', function () { return [{ separator: true }, { label: 'Edit Equation…', cmd: 'equation.edit' }]; });
  }

  SW.onReady(function () { SW.render.registerType('equation', Q.render); }, 30);
  SW.onReady(register, 70);
})();
