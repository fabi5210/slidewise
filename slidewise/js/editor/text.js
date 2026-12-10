/* js/editor/text.js — OWNER: X agent. Rich text engine: style cascade, rendering, contenteditable editor, format state.
   Classic script (no modules). Attach to window.SW. See /SPEC.md §10 (X).

   SW.text.render(textBody, ctx, el) -> div.sw-text           (full cascade, bullets/numbering, fields, autofit scale, columns, vertical)
   SW.text.parse(domRoot) -> TextBody                          (reads a .sw-text DOM produced by render / edited by the user)
   SW.text.beginEdit(elId, {selectAll, caretAtEnd, point:{x,y}, text}) / endEdit(commit=true) / isEditing() / editingElementId()
   SW.text.beginEditIn(hostNode, textBody, onCommit(body), ctx, opts) -> session   (tables, notes … share the same editor)
   SW.text.getFormatState() -> {font, sz, bold, italic, underline, strike, color, hl, sup, sub, caps, spc, algn, bullet, numbering, lvl, lnSpc, anchor, vert, cols, autofit, mixed:{…}}
   SW.text.applyRun(patch) / applyPara(patch) / applyBody(patch)   patch values may be functions (current resolved value) -> new value
   SW.text.resolveRun(deck, container, el, para, run) / resolvePara(deck, container, el, para) / bodyProps(deck, container, el)
   SW.text.insertText(str), SW.text.selectedText(), SW.text.session(), SW.text.restoreFocus(), SW.text.forEachRun(fn)
*/
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model;
  var T = SW.text = SW.text || {};
  var PT = 96 / 72;
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  var RUN_KEYS = ['b', 'i', 'u', 's', 'sz', 'color', 'font', 'hl', 'sup', 'sub', 'baseline', 'caps', 'spc', 'link', 'fx', 'lang', 'kern'];
  var PARA_KEYS = ['algn', 'lvl', 'bullet', 'lnSpc', 'spcBef', 'spcAft', 'marL', 'indent', 'rtl', 'tabs', 'fontAlgn'];
  var BODY_KEYS = ['anchor', 'insets', 'wrap', 'autofit', 'vert', 'cols', 'colGap', 'anchorCtr', 'rot', 'wordArt'];
  T.RUN_KEYS = RUN_KEYS; T.PARA_KEYS = PARA_KEYS; T.BODY_KEYS = BODY_KEYS;

  /* =====================================================================
     Style cascade
     ===================================================================== */
  function styleKind(el) {
    var p = el && el.placeholder;
    if (!p) return 'other';
    if (p.type === 'title' || p.type === 'ctrTitle') return 'title';
    if (p.type === 'dt' || p.type === 'ftr' || p.type === 'sldNum') return 'other';
    return 'body';
  }
  function masterOf(deck, container) {
    if (!deck || !container) return deck && deck.masters ? deck.masters[0] : null;
    var k = M.kindOf(container);
    if (k === 'master') return container;
    if (k === 'layout') return M.findMaster(deck, container.masterId);
    return M.masterOfSlide(deck, container);
  }
  function lvlOf(list, lvl) { if (!list || !list.length) return null; return list[Math.min(lvl, list.length - 1)]; }
  function phParaDefaults(ph, lvl) {
    if (!ph || !ph.text || !ph.text.paras) return null;
    var ps = ph.text.paras, i;
    for (i = 0; i < ps.length; i++) if ((ps[i].lvl || 0) === lvl && (i > 0 || lvl === 0)) return ps[i];
    return lvl === 0 || styleKind(ph) === 'title' || !ps[0] || ps[0].lvl ? ps[0] : paraDefaultsOnlyNonLevel(ps[0]);
  }
  function paraDefaultsOnlyNonLevel(p) {
    // a layout ph para[0] (lvl 0) applies to deeper levels only for run look (font/colour/bold), not size/indent
    var o = {}; ['font', 'color', 'b', 'i', 'algn', 'caps'].forEach(function (k) { if (p[k] !== undefined) o[k] = p[k]; }); return o;
  }
  function pick(src, keys, dst) { if (!src) return dst; keys.forEach(function (k) { if (src[k] !== undefined) dst[k] = src[k]; }); return dst; }
  /* resolved paragraph props (incl. run defaults) for a para of el */
  T.resolvePara = function (deck, container, el, para) {
    para = para || {};
    var lvl = para.lvl || 0, kind = styleKind(el), master = masterOf(deck, container);
    var theme = M.themeOf(deck, container);
    var out = { lvl: lvl, algn: 'l', marL: 0, indent: 0, bullet: { type: 'none' }, lnSpc: { pct: 100 }, spcBef: { pts: 0 }, spcAft: { pts: 0 }, sz: 18, font: '+mn', color: { scheme: 'tx1' } };
    var ts = master && master.textStyles;
    var base = ts ? lvlOf(ts[kind], lvl) : null;
    pick(base, PARA_KEYS.concat(RUN_KEYS), out);
    if (el && !el.placeholder && el.type === 'shape' && !el.textBox) {
      // shapes: theme style text = lt1, centred
      var f = el.fill;
      if (!(f && f.type === 'none')) out.color = { scheme: 'lt1' };
      out.algn = 'ctr';
    }
    if (el && el.placeholder && deck && container) {
      var chain = SW.render && SW.render.phChain ? SW.render.phChain(deck, container, el) : [];
      for (var i = chain.length - 1; i >= 0; i--) pick(phParaDefaults(chain[i], lvl), PARA_KEYS.concat(RUN_KEYS), out);
    }
    // element body-level paragraph defaults (lstStyle-like) and the paragraph itself
    if (el && el.text && el.text.lst) pick(lvlOf(el.text.lst, lvl), PARA_KEYS.concat(RUN_KEYS), out);
    pick(para, PARA_KEYS.concat(RUN_KEYS), out);
    out.lvl = lvl;
    out._theme = theme;
    return out;
  };
  T.resolveRun = function (deck, container, el, para, run, rp) {
    rp = rp || T.resolvePara(deck, container, el, para);
    var out = {};
    RUN_KEYS.forEach(function (k) { if (rp[k] !== undefined) out[k] = rp[k]; });
    pick(run, RUN_KEYS, out);
    return out;
  };
  T.bodyProps = function (deck, container, el) {
    var out = { anchor: 't', insets: [9.6, 4.8, 9.6, 4.8], wrap: true, autofit: 'none', vert: 'horz', cols: 1, colGap: 0 };
    if (el && el.placeholder && deck && container && SW.render && SW.render.phChain) {
      var chain = SW.render.phChain(deck, container, el);
      for (var i = chain.length - 1; i >= 0; i--) {
        var ct = chain[i].text;
        // core layout factory stamps anchor:'t' on every layout placeholder; for titles let the master's anchor win unless the layout sets b/ctr
        if (ct && i < chain.length - 1 && ct.anchor === 't' && styleKind(el) === 'title') { var o2 = Object.assign({}, ct); delete o2.anchor; ct = o2; }
        pick(ct, BODY_KEYS, out);
      }
    }
    if (el && el.type === 'shape' && !el.textBox && !el.placeholder) out.anchor = 'ctr';
    pick(el && el.text, BODY_KEYS.concat(['fontScale', 'lnSpcReduction']), out);
    return out;
  };

  /* =====================================================================
     Rendering
     ===================================================================== */
  var PROMPTS = { title: 'Click to add title', ctrTitle: 'Click to add title', subTitle: 'Click to add subtitle', body: 'Click to add text', obj: 'Click to add text',
    pic: 'Click icon to add picture', chart: 'Click icon to add chart', tbl: 'Click icon to add table', media: 'Click icon to add media', dgm: 'Click icon to add SmartArt graphic', dt: 'Date', ftr: 'Footer', sldNum: '‹#›' };
  function promptBody(el, ctx) {
    var t = el.placeholder.type, k = ctx.container ? M.kindOf(ctx.container) : 'slide';
    if (k !== 'slide') {
      if (t === 'title' || t === 'ctrTitle') return { paras: [{ runs: [{ t: 'Click to edit Master title style' }] }] };
      if (t === 'subTitle') return { paras: [{ runs: [{ t: 'Click to edit Master subtitle style' }] }] };
      if (t === 'dt') return { paras: [{ runs: [{ t: new Date().toLocaleDateString() }] }] };
      if (t === 'ftr') return { paras: [{ runs: [{ t: 'Footer' }] }] };
      if (t === 'sldNum') return { paras: [{ runs: [{ t: '‹#›' }] }] };
      if (k === 'master' || t === 'body' || t === 'obj') {
        var names = ['Click to edit Master text styles', 'Second level', 'Third level', 'Fourth level', 'Fifth level'];
        return { paras: names.map(function (n, i) { return { lvl: i, runs: [{ t: n }] }; }) };
      }
      return { paras: [{ runs: [{ t: PROMPTS[t] || 'Click to add text' }] }] };
    }
    return { paras: [{ runs: [{ t: PROMPTS[t] || 'Click to add text' }] }] };
  }
  var NUM = {
    arabic: function (n) { return String(n); },
    alphaLc: function (n) { var s = ''; while (n > 0) { n--; s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } return s; },
    alphaUc: function (n) { return NUM.alphaLc(n).toUpperCase(); },
    romanLc: function (n) { return NUM.romanUc(n).toLowerCase(); },
    romanUc: function (n) { var v = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1], s = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'], o = ''; for (var i = 0; i < v.length; i++) while (n >= v[i]) { o += s[i]; n -= v[i]; } return o || String(n); }
  };
  /* numType like 'arabicPeriod','arabicParenR','alphaLcParenBoth','romanUcPeriod','circleNumDbPlain' or base names */
  T.formatNumber = function (numType, n) {
    var t = numType || 'arabicPeriod', m = /^(arabic|alphaLc|alphaUc|romanLc|romanUc)(.*)$/.exec(t);
    if (!m) { if (/circleNum/.test(t)) return n <= 20 ? String.fromCharCode(0x2460 + n - 1) : String(n); return n + '.'; }
    var s = NUM[m[1]](n), suf = m[2];
    if (suf === 'Period' || suf === '') return s + '.';
    if (suf === 'ParenR') return s + ')';
    if (suf === 'ParenBoth') return '(' + s + ')';
    if (suf === 'Plain') return s;
    if (suf === 'Minus') return s + ' -';
    return s + '.';
  };
  function fieldText(f, ctx) {
    if (!f) return '';
    if (f === 'slidenum') return ctx.slideNumber ? String(ctx.slideNumber) : '‹#›';
    if (f.indexOf('datetime') === 0) {
      var d = new Date(), fmt = f.split(':')[1] || '1';
      return T.formatDate ? T.formatDate(d, fmt) : d.toLocaleDateString();
    }
    if (f === 'footer') return (ctx.deck && ctx.deck.footerText) || '';
    return '';
  }
  T.fieldText = fieldText;
  var DATE_FORMATS = {
    1: function (d) { return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(); },
    2: function (d) { return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }); },
    3: function (d) { return d.getDate() + ' ' + d.toLocaleDateString('en-US', { month: 'long' }) + ' ' + d.getFullYear(); },
    4: function (d) { return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); },
    5: function (d) { return d.getDate() + '-' + d.toLocaleDateString('en-US', { month: 'short' }) + '-' + String(d.getFullYear()).slice(2); },
    6: function (d) { return d.toLocaleDateString('en-US', { month: 'long' }) + ' ' + String(d.getFullYear()).slice(2); },
    7: function (d) { return d.toLocaleDateString('en-US', { month: 'short' }) + '-' + String(d.getFullYear()).slice(2); },
    8: function (d) { return DATE_FORMATS[1](d) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); },
    9: function (d) { return DATE_FORMATS[1](d) + ' ' + d.toLocaleTimeString('en-US'); },
    10: function (d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); },
    11: function (d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); },
    12: function (d) { return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); },
    13: function (d) { return d.toLocaleTimeString('en-US'); },
    iso: function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  T.DATE_FORMATS = DATE_FORMATS;
  T.formatDate = function (d, fmt) { var f = DATE_FORMATS[fmt] || DATE_FORMATS[1]; try { return f(d); } catch (e) { return d.toLocaleDateString(); } };

  function lineHeightCss(lnSpc, szPx, reduction) {
    if (!lnSpc) return '1.2';
    if (lnSpc.pts != null) return r3(lnSpc.pts * PT) + 'px';
    var pct = (lnSpc.pct == null ? 100 : lnSpc.pct) - (reduction || 0) * 100;
    return r3(Math.max(0.5, pct / 100 * 1.2));
  }
  function spcCss(s, szPx) {
    if (!s) return 0;
    if (s.pts != null) return s.pts * PT;
    if (s.pct != null) return s.pct / 100 * szPx * 1.2;
    return 0;
  }
  function underlineCss(u) {
    if (!u || u === 'none') return null;
    var map = { dbl: 'double', dotted: 'dotted', dottedHeavy: 'dotted', dash: 'dashed', dashHeavy: 'dashed', dashLong: 'dashed', dotDash: 'dashed', wavy: 'wavy', wavyHeavy: 'wavy', wavyDbl: 'wavy' };
    return { style: map[u] || 'solid', heavy: /Heavy|heavy|thick/.test(String(u)) };
  }
  function runStyle(rr, ctx, scale, s) {
    var theme = ctx.theme;
    var sz = (rr.sz || 18) * scale;
    var css = [];
    css.push('font-family:' + M.cssFont(rr.font || '+mn', theme).replace(/"/g, "'"));
    css.push('font-size:' + r3(sz * PT * ((rr.sup || rr.sub || rr.baseline) ? 0.67 : 1)) + 'px');
    if (rr.b) css.push('font-weight:700'); else css.push('font-weight:400');
    css.push('font-style:' + (rr.i ? 'italic' : 'normal'));
    var deco = [], u = underlineCss(rr.u === true ? 'sng' : rr.u);
    if (u) deco.push('underline');
    if (rr.s && rr.s !== 'noStrike') deco.push('line-through');
    var color = rr.color;
    if (rr.link && !rr._noLinkColor) { color = { scheme: 'hlink' }; if (!u) { deco.push('underline'); } }
    if (deco.length) {
      css.push('text-decoration-line:' + deco.join(' '));
      if (u) css.push('text-decoration-style:' + u.style);
      if (rr.s === 'dblStrike') css.push('text-decoration-style:double');
      css.push('text-decoration-thickness:' + (u && u.heavy ? '0.12em' : 'from-font'));
      if (rr.uColor) css.push('text-decoration-color:' + SW.color.css(rr.uColor, theme));
    }
    var fx = rr.fx || {};
    if (fx.fill && fx.fill.type && fx.fill.type !== 'solid' && fx.fill.type !== 'none' && SW.render && SW.render.fillCss) {
      var fc = SW.render.fillCss(fx.fill, ctx, 200, sz * PT);
      css.push('background:' + fc.background, '-webkit-background-clip:text', 'background-clip:text', 'color:transparent', '-webkit-text-fill-color:transparent');
    } else if (fx.fill && fx.fill.type === 'none') {
      css.push('color:transparent', '-webkit-text-fill-color:transparent');
    } else {
      var col = fx.fill && fx.fill.type === 'solid' ? fx.fill.color : color;
      css.push('color:' + SW.color.css(col == null ? { scheme: 'tx1' } : col, theme));
    }
    if (fx.outline && fx.outline.color && (fx.outline.w == null || fx.outline.w > 0)) css.push('-webkit-text-stroke:' + r3(Math.max(0.25, (fx.outline.w == null ? 0.75 : fx.outline.w) * PT * scale)) + 'px ' + SW.color.css(fx.outline.color, theme), 'paint-order:stroke fill');
    var shadows = [];
    if (fx.shadow) {
      var sh = fx.shadow, d = (sh.dist == null ? 3 : sh.dist) * PT * scale, a = U.rad(sh.angle == null ? 45 : sh.angle);
      shadows.push(r3(d * Math.cos(a)) + 'px ' + r3(d * Math.sin(a)) + 'px ' + r3((sh.blur == null ? 3 : sh.blur) * PT * scale) + 'px ' + SW.color.css(sh.color || '#000000', theme, sh.alpha == null ? (sh.color && sh.color.alpha != null ? 1 : 0.45) : sh.alpha));
    }
    if (fx.glow) {
      var gr = (fx.glow.radius == null ? 5 : fx.glow.radius) * PT * scale, gc = SW.color.css(fx.glow.color || { scheme: 'accent1' }, theme, fx.glow.color && fx.glow.color.alpha != null ? 1 : 0.6);
      shadows.push('0 0 ' + r3(gr * 0.5) + 'px ' + gc, '0 0 ' + r3(gr) + 'px ' + gc);
    }
    if (shadows.length) css.push('text-shadow:' + shadows.join(','));
    if (fx.reflection) css.push('-webkit-box-reflect:below 0 linear-gradient(transparent 45%, rgba(255,255,255,.35))');
    if (rr.hl) css.push('background-color:' + SW.color.css(rr.hl, theme));
    if (rr.caps === 'all') css.push('text-transform:uppercase'); else if (rr.caps === 'small') css.push('font-variant-caps:small-caps');
    if (rr.spc) css.push('letter-spacing:' + r3(rr.spc * PT * scale) + 'px');
    if (rr.sup) css.push('vertical-align:super'); else if (rr.sub) css.push('vertical-align:sub');
    else if (rr.baseline) css.push('position:relative', 'top:' + r3(-rr.baseline / 100) + 'em');
    if (s) s.push.apply(s, css);
    return css.join(';');
  }
  T.runCss = function (rr, ctx, scale) { return runStyle(rr, ctx || { theme: M.currentTheme() }, scale || 1); };

  /* bullet text for paras (numbering counters per level, reset by non-numbered paras of lower/equal level) */
  function bulletTexts(paras, rps) {
    var counters = [], out = [];
    paras.forEach(function (p, i) {
      var rp = rps[i], b = rp.bullet || { type: 'none' }, lvl = rp.lvl || 0;
      var empty = !(p.runs || []).some(function (r) { return r.t || r.field; });
      for (var k = lvl + 1; k < 9; k++) counters[k] = null;
      if (b.type === 'num') {
        var start = b.startAt || 1;
        counters[lvl] = counters[lvl] == null ? start : counters[lvl] + 1;
        out.push(empty ? { text: T.formatNumber(b.numType, counters[lvl]), b: b, empty: true } : { text: T.formatNumber(b.numType, counters[lvl]), b: b });
        if (empty) counters[lvl]--;
      } else {
        if (b.type !== 'char') counters[lvl] = null;
        out.push(b.type === 'char' ? { text: b.char || '•', b: b, empty: empty } : null);
      }
    });
    return out;
  }

  /* render(textBody, ctx, el) */
  T.render = function (tb, ctx, el) {
    ctx = ctx || {};
    el = el || {};
    var deck = ctx.deck || (SW.store && SW.store.deck()), container = ctx.container || (SW.store && SW.store.container());
    if (!ctx.theme) ctx.theme = M.themeOf(deck, container);
    var root = document.createElement('div');
    root.className = 'sw-text';
    var body = T.bodyProps(deck, container, Object.assign({}, el, { text: tb }));
    var isPrompt = false;
    var src = tb || { paras: [{ runs: [] }] };
    if (el.placeholder && ctx.prompts && (ctx.mode === 'edit' || ctx.mode === 'thumb' && ctx.masterPrompts) && !ctx.editing && SW.render && SW.render.isEmptyText(tb)) {
      src = Object.assign({}, src, { paras: promptBody(el, ctx).paras.map(function (p, i) { var o = Object.assign({}, (tb && tb.paras && tb.paras[i]) || {}, p); return o; }) });
      isPrompt = true; root.classList.add('sw-prompt');
    }
    var st = root.style, ins = body.insets || [9.6, 4.8, 9.6, 4.8];
    st.padding = r3(ins[1]) + 'px ' + r3(ins[2]) + 'px ' + r3(ins[3]) + 'px ' + r3(ins[0]) + 'px';
    var anchor = body.anchor || 't';
    root.setAttribute('data-anchor', anchor);
    st.justifyContent = anchor === 'ctr' ? 'center' : anchor === 'b' ? 'flex-end' : 'flex-start';
    if (body.wrap === false) root.classList.add('sw-nowrap');
    var vert = body.vert || 'horz';
    if (vert !== 'horz') root.setAttribute('data-vert', vert);
    if (body.cols > 1) { root.classList.add('sw-cols'); st.columnCount = body.cols; st.columnGap = r3(body.colGap || 0) + 'px'; }
    if (body.autofit && body.autofit !== 'none') root.setAttribute('data-autofit', body.autofit);
    var scale = body.autofit === 'norm' && body.fontScale ? U.clamp(body.fontScale, 0.1, 1) : 1;
    var lnRed = body.autofit === 'norm' && body.lnSpcReduction ? body.lnSpcReduction : 0;
    var paras = src.paras && src.paras.length ? src.paras : [{ runs: [] }];
    var rps = paras.map(function (p) { return T.resolvePara(deck, container, el, p); });
    var bullets = bulletTexts(paras, rps);
    var inner = document.createElement('div');
    inner.className = 'sw-text-inner';
    paras.forEach(function (p, i) {
      var rp = rps[i];
      var pd = document.createElement('div');
      pd.className = 'sw-p';
      var szPx = (rp.sz || 18) * scale * PT;
      var ps = [];
      ps.push('text-align:' + ({ l: 'left', ctr: 'center', r: 'right', just: 'justify', dist: 'justify', justLow: 'justify', thaiDist: 'justify' }[rp.algn] || 'left'));
      if (rp.algn === 'dist') ps.push('text-align-last:justify');
      ps.push('padding-left:' + r3((rp.marL || 0)) + 'px');
      ps.push('text-indent:' + r3(rp.indent || 0) + 'px');
      ps.push('line-height:' + lineHeightCss(rp.lnSpc, szPx, lnRed));
      var sb = spcCss(rp.spcBef, szPx) * (i === 0 ? 0 : 1), sa = spcCss(rp.spcAft, szPx);
      if (sb) ps.push('margin-top:' + r3(sb * (scale < 1 ? scale : 1)) + 'px');
      if (sa) ps.push('margin-bottom:' + r3(sa * (scale < 1 ? scale : 1)) + 'px');
      if (rp.rtl) ps.push('direction:rtl');
      // paragraph end-run look (empty paragraph height, caret style)
      runStyle(T.resolveRun(deck, container, el, p, {}, rp), ctx, scale, ps);
      // bullet as ::before (not part of editable content)
      var bt = bullets[i];
      if (bt && !(bt.empty && !isPrompt && ctx.mode !== 'edit-live')) {
        var bb = bt.b, bcol = bb.color || null, firstRun = (p.runs || []).filter(function (r) { return !r.br; })[0] || {};
        var rr0 = T.resolveRun(deck, container, el, p, firstRun, rp);
        pd.setAttribute('data-bullet', bt.text);
        var bfont = bb.type === 'char' ? (bb.font && !/^\+/.test(bb.font) ? M.cssFont(bb.font, ctx.theme) : M.cssFont(rr0.font, ctx.theme)) : M.cssFont(rr0.font, ctx.theme);
        ps.push('--sw-bc:' + SW.color.css(bcol || rr0.color || { scheme: 'tx1' }, ctx.theme));
        ps.push('--sw-bf:' + bfont.replace(/"/g, "'"));
        ps.push('--sw-bs:' + r3((rr0.sz || 18) * scale * PT * (bb.size ? bb.size / 100 : 1)) + 'px');
        ps.push('--sw-bw:' + r3(Math.max(0, -(rp.indent || 0))) + 'px');
        if (bb.pic) { pd.setAttribute('data-bullet', ' '); ps.push('--sw-bimg:url("' + SW.media.url(bb.pic) + '")'); pd.classList.add('sw-pic-bullet'); }
        pd.classList.add('sw-has-bullet');
      }
      pd.style.cssText = ps.join(';');
      pd.setAttribute('data-p', JSON.stringify(pick(p, PARA_KEYS.concat(RUN_KEYS), {})));
      var runs = p.runs || [];
      var any = false;
      runs.forEach(function (r) {
        if (r.br) { var br = document.createElement('br'); br.setAttribute('data-br', '1'); pd.appendChild(br); return; }
        var txt = r.field ? (fieldText(r.field, ctx) || r.t || '') : (r.t || '');
        if (!txt) return;
        any = true;
        var sp = document.createElement('span');
        var rr = T.resolveRun(deck, container, el, p, r, rp);
        sp.style.cssText = runStyle(rr, ctx, scale);
        sp.setAttribute('data-r', JSON.stringify(pick(r, RUN_KEYS.concat(['field']), {})));
        if (r.field) { sp.setAttribute('data-field', r.field); sp.contentEditable = 'false'; sp.classList.add('sw-field'); }
        if (r.link) sp.classList.add('sw-link');
        if (r.lang) sp.setAttribute('lang', r.lang);
        sp.textContent = txt;
        pd.appendChild(sp);
      });
      if (!any || (runs.length && runs[runs.length - 1].br)) pd.appendChild(document.createElement('br'));
      inner.appendChild(pd);
    });
    root.appendChild(inner);
    if (src.wordArt && T.applyWordArt) T.applyWordArt(root, src.wordArt, ctx, el);
    return root;
  };

  /* =====================================================================
     Parsing (DOM -> TextBody)
     ===================================================================== */
  function readJSON(n, attr) { var v = n && n.getAttribute && n.getAttribute(attr); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
  function tagProps(n) {
    var o = {}, t = n.tagName;
    if (t === 'B' || t === 'STRONG') o.b = true;
    if (t === 'I' || t === 'EM') o.i = true;
    if (t === 'U') o.u = 'sng';
    if (t === 'S' || t === 'STRIKE' || t === 'DEL') o.s = true;
    if (t === 'SUP') o.sup = true;
    if (t === 'SUB') o.sub = true;
    return o;
  }
  T.parse = function (root, base) {
    var host = root && root.classList && root.classList.contains('sw-text') ? root : (root && root.querySelector ? root.querySelector('.sw-text') : null) || root;
    var inner = host && host.querySelector ? (host.querySelector('.sw-text-inner') || host) : host;
    var out = base ? clone(base) : { paras: [] };
    out.paras = [];
    if (!inner) { out.paras = [{ runs: [] }]; return out; }
    var cur = null, lastParaProps = {};
    function newPara(props) { cur = Object.assign({}, props || lastParaProps, { runs: [] }); delete cur.runs; cur = Object.assign(cur, { runs: [] }); out.paras.push(cur); lastParaProps = props || lastParaProps; return cur; }
    function addText(text, props) {
      if (!cur) newPara(lastParaProps);
      text = text.replace(/​/g, '').replace(/ /g, ' ');
      if (!text) return;
      var parts = text.split('\n');
      parts.forEach(function (part, i) {
        if (i > 0) cur.runs.push({ br: true });
        if (!part) return;
        var last = cur.runs[cur.runs.length - 1];
        if (last && !last.br && !last.field && JSON.stringify(pick(last, RUN_KEYS, {})) === JSON.stringify(pick(props, RUN_KEYS, {}))) last.t += part;
        else cur.runs.push(Object.assign({}, props, { t: part }));
      });
    }
    function walk(n, props, inPara) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { addText(c.nodeValue, props); continue; }
        if (c.nodeType !== 1) continue;
        if (c.classList.contains('sw-p') || (!inPara && (c.tagName === 'DIV' || c.tagName === 'P'))) {
          var pp = readJSON(c, 'data-p') || (c.classList.contains('sw-p') ? {} : lastParaProps);
          newPara(pp);
          walk(c, {}, true);
          // drop trailing placeholder <br> handled below
          continue;
        }
        if (c.tagName === 'BR') {
          if (!cur) newPara(lastParaProps);
          // a trailing <br> in a paragraph is the empty-line placeholder, not a line break
          var isLast = !c.nextSibling || (c.nextSibling.nodeType === 3 && !c.nextSibling.nodeValue && !c.nextSibling.nextSibling);
          if (!isLast || c.getAttribute('data-br') && c.nextSibling) cur.runs.push({ br: true });
          else if (c.getAttribute('data-br') && !isLast) cur.runs.push({ br: true });
          continue;
        }
        if (c.classList.contains('sw-field')) {
          if (!cur) newPara(lastParaProps);
          var fr = readJSON(c, 'data-r') || {};
          cur.runs.push(Object.assign({}, props, fr, { t: c.textContent }));
          continue;
        }
        var rp = readJSON(c, 'data-r');
        var np = Object.assign({}, props, tagProps(c), rp || {});
        if (!rp && c.style) {
          if (c.style.fontWeight === 'bold' || +c.style.fontWeight >= 600) np.b = true;
          if (c.style.fontStyle === 'italic') np.i = true;
        }
        walk(c, np, inPara);
      }
    }
    walk(inner, {}, false);
    // trailing-br cleanup: a para ending in a br run followed by nothing keeps the br only if it was explicit (data-br) — handled above
    if (!out.paras.length) out.paras.push({ runs: [] });
    out.paras.forEach(function (p) { if (p.runs.length && p.runs[p.runs.length - 1].br && p._fromPlaceholder) p.runs.pop(); });
    return out;
  };

  /* =====================================================================
     Model helpers on TextBody (offset-based)
     ===================================================================== */
  function runLen(r) { return r.br ? 1 : (r.t || '').length; }
  function paraLen(p) { return (p.runs || []).reduce(function (a, r) { return a + runLen(r); }, 0); }
  T.paraText = function (p) { return (p.runs || []).map(function (r) { return r.br ? '\n' : (r.t || ''); }).join(''); };
  /* split runs of para p at character offset o, returns index of the first run at/after o */
  function splitAt(p, o) {
    var runs = p.runs, pos = 0;
    for (var i = 0; i < runs.length; i++) {
      var L = runLen(runs[i]);
      if (o === pos) return i;
      if (o < pos + L) {
        if (runs[i].br || runs[i].field) return i;
        var a = Object.assign({}, runs[i], { t: runs[i].t.slice(0, o - pos) }), b = Object.assign({}, runs[i], { t: runs[i].t.slice(o - pos) });
        runs.splice(i, 1, a, b); return i + 1;
      }
      pos += L;
    }
    return runs.length;
  }
  function normalizeRuns(p) {
    var out = [];
    (p.runs || []).forEach(function (r) {
      if (!r.br && !r.field && !r.t) return;
      var last = out[out.length - 1];
      if (last && !last.br && !r.br && !last.field && !r.field && JSON.stringify(pick(last, RUN_KEYS, {})) === JSON.stringify(pick(r, RUN_KEYS, {}))) last.t += r.t;
      else out.push(r);
    });
    p.runs = out;
  }
  function applyPatchTo(obj, patch, resolved) {
    Object.keys(patch).forEach(function (k) {
      var v = patch[k];
      if (typeof v === 'function') v = v(resolved ? resolved[k] : obj[k], obj, resolved);
      if (v === undefined || v === null && k !== 'color') delete obj[k]; else obj[k] = clone(v);
      if (k === 'sup' && v) delete obj.sub; if (k === 'sub' && v) delete obj.sup;
    });
  }
  /* apply run patch to range {sp,so,ep,eo} (paragraph index/offsets) in body; resolver(p, r) -> resolved run */
  T.patchRange = function (tb, rng, patch, resolver) {
    for (var pi = rng.sp; pi <= rng.ep; pi++) {
      var p = tb.paras[pi]; if (!p) continue;
      var a = pi === rng.sp ? rng.so : 0, b = pi === rng.ep ? rng.eo : paraLen(p);
      if (a === b && !(rng.sp !== rng.ep && paraLen(p) === 0)) {
        if (paraLen(p) === 0) { applyPatchTo(p, patch, resolver ? resolver(p, {}) : null); }
        continue;
      }
      var i0 = splitAt(p, a), i1 = splitAt(p, b);
      for (var i = i0; i < i1; i++) if (!p.runs[i].br) applyPatchTo(p.runs[i], patch, resolver ? resolver(p, p.runs[i]) : null);
      if (a === 0 && b === paraLen(p)) applyPatchTo(p, patch, resolver ? resolver(p, {}) : null);   // end-of-para props follow
      normalizeRuns(p);
    }
    return tb;
  };
  T.wholeRange = function (tb) { var n = tb.paras.length - 1; return { sp: 0, so: 0, ep: n, eo: paraLen(tb.paras[n] || { runs: [] }) }; };
  /* delete range, returns caret {p,o} */
  T.deleteRange = function (tb, rng) {
    if (rng.sp === rng.ep && rng.so === rng.eo) return { p: rng.sp, o: rng.so };
    var p0 = tb.paras[rng.sp], p1 = tb.paras[rng.ep];
    var i0 = splitAt(p0, rng.so);
    var keepHead = p0.runs.slice(0, i0);
    var j1 = splitAt(p1, rng.eo);
    var tail = p1.runs.slice(j1);
    p0.runs = keepHead.concat(tail);
    tb.paras.splice(rng.sp + 1, rng.ep - rng.sp);
    normalizeRuns(p0);
    return { p: rng.sp, o: rng.so };
  };
  /* run props at caret (the run before the caret, or after when at para start) */
  T.propsAt = function (tb, p, o) {
    var para = tb.paras[p]; if (!para) return {};
    var pos = 0, prev = null;
    for (var i = 0; i < para.runs.length; i++) {
      var r = para.runs[i], L = runLen(r);
      if (!r.br && o > pos && o <= pos + L) return pick(r, RUN_KEYS, {});
      if (!r.br && pos >= o && !prev) return pick(r, RUN_KEYS, {});
      if (!r.br) prev = r;
      pos += L;
    }
    if (prev) return pick(prev, RUN_KEYS, {});
    return pick(para, RUN_KEYS, {});
  };
  T.insertAt = function (tb, p, o, text, props) {
    var para = tb.paras[p]; if (!para) return { p: p, o: o };
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    var i = splitAt(para, o);
    var tail = para.runs.splice(i);
    var ins = lines[0] ? [Object.assign({}, props, { t: lines[0] })] : [];
    para.runs = para.runs.concat(ins);
    var caret = { p: p, o: o + lines[0].length };
    if (lines.length === 1) { para.runs = para.runs.concat(tail); normalizeRuns(para); return caret; }
    normalizeRuns(para);
    var pprops = pick(para, PARA_KEYS.concat(RUN_KEYS), {});
    for (var k = 1; k < lines.length; k++) {
      var np = Object.assign({}, clone(pprops), { runs: lines[k] ? [Object.assign({}, props, { t: lines[k] })] : [] });
      tb.paras.splice(p + k, 0, np);
      caret = { p: p + k, o: lines[k].length };
    }
    var lastP = tb.paras[caret.p]; lastP.runs = lastP.runs.concat(tail); normalizeRuns(lastP);
    return caret;
  };
  T.splitPara = function (tb, p, o) {
    var para = tb.paras[p]; var i = splitAt(para, o);
    var tail = para.runs.splice(i);
    var np = Object.assign(clone(pick(para, PARA_KEYS.concat(RUN_KEYS), {})), { runs: tail });
    // carry the caret run look into the new (possibly empty) paragraph
    var look = T.propsAt(tb, p, o); Object.keys(look).forEach(function (k) { if (np[k] === undefined) np[k] = look[k]; });
    tb.paras.splice(p + 1, 0, np);
    normalizeRuns(para); normalizeRuns(np);
    return { p: p + 1, o: 0 };
  };

  /* =====================================================================
     Editor
     ===================================================================== */
  var S = null;            // current session
  var lastRange = null;    // saved selection while editing (restored after ribbon interactions)
  var pending = null;      // pending run props for the next typed character (collapsed caret format)
  T.isEditing = function () { return !!S; };
  T.editingElementId = function () { return S ? S.elId || null : null; };
  T.session = function () { return S; };

  function paraNodes(host) { var inner = host.querySelector('.sw-text-inner') || host; return U.$$(':scope > .sw-p', inner); }
  /* DOM point -> {p,o} */
  function pointToPos(host, node, off) {
    var ps = paraNodes(host); if (!ps.length) return { p: 0, o: 0 };
    var pi = -1;
    for (var i = 0; i < ps.length; i++) if (ps[i] === node || ps[i].contains(node)) { pi = i; break; }
    if (pi < 0) {
      // node is the container itself: offset counts child paras
      var inner = host.querySelector('.sw-text-inner') || host;
      if (node === inner || node === host) { var idx = Math.min(off, ps.length - 1); if (off >= ps.length) return { p: ps.length - 1, o: lenOfNode(ps[ps.length - 1]) }; return { p: Math.max(0, idx), o: 0 }; }
      return { p: 0, o: 0 };
    }
    var pn = ps[pi], count = 0, found = false;
    (function walk(n) {
      if (found) return;
      if (n === node && n.nodeType === 1) {
        for (var k = 0; k < off && k < n.childNodes.length; k++) count += lenOfNode(n.childNodes[k], true);
        found = true; return;
      }
      if (n.nodeType === 3) { if (n === node) { count += Math.min(off, n.nodeValue.replace(/​/g, '').length); found = true; return; } count += n.nodeValue.replace(/​/g, '').length; return; }
      if (n.nodeType === 1 && n.tagName === 'BR') { if (isRealBr(n)) count += 1; return; }
      for (var c = n.firstChild; c; c = c.nextSibling) { walk(c); if (found) return; }
    })(pn);
    return { p: pi, o: count };
  }
  function isRealBr(n) { return !!n.getAttribute('data-br') || (n.nextSibling && !(n.nextSibling.nodeType === 3 && !n.nextSibling.nodeValue && !n.nextSibling.nextSibling)); }
  function lenOfNode(n, top) {
    if (n.nodeType === 3) return n.nodeValue.replace(/​/g, '').length;
    if (n.nodeType !== 1) return 0;
    if (n.tagName === 'BR') return isRealBr(n) ? 1 : 0;
    var s = 0; for (var c = n.firstChild; c; c = c.nextSibling) s += lenOfNode(c); return s;
  }
  /* {p,o} -> DOM point */
  function posToPoint(host, pos) {
    var ps = paraNodes(host); if (!ps.length) return { node: host, off: 0 };
    var pn = ps[U.clamp(pos.p, 0, ps.length - 1)], left = pos.o, res = null;
    (function walk(n) {
      if (res) return;
      if (n.nodeType === 3) { var L = n.nodeValue.length; if (left <= L) { res = { node: n, off: left }; return; } left -= L; return; }
      if (n.nodeType === 1 && n.tagName === 'BR') { if (isRealBr(n)) { if (left === 0) { res = { node: n.parentNode, off: Array.prototype.indexOf.call(n.parentNode.childNodes, n) }; return; } left -= 1; } return; }
      if (n.nodeType === 1 && n.contentEditable === 'false') { var L2 = n.textContent.length; if (left === 0) { res = { node: n.parentNode, off: Array.prototype.indexOf.call(n.parentNode.childNodes, n) }; return; } if (left <= L2) { res = { node: n.parentNode, off: Array.prototype.indexOf.call(n.parentNode.childNodes, n) + 1 }; left = 0; return; } left -= L2; return; }
      for (var c = n.firstChild; c; c = c.nextSibling) { walk(c); if (res) return; }
    })(pn);
    if (!res) {
      // end of paragraph: after last text, before trailing placeholder br
      var last = pn.lastChild;
      if (last && last.nodeType === 1 && last.tagName === 'BR' && !isRealBr(last)) res = { node: pn, off: pn.childNodes.length - 1 };
      else res = { node: pn, off: pn.childNodes.length };
    }
    return res;
  }
  function getRange() {
    if (!S) return null;
    var sel = window.getSelection();
    if (sel && sel.rangeCount && S.host.contains(sel.anchorNode)) {
      var r = sel.getRangeAt(0);
      var a = pointToPos(S.host, r.startContainer, r.startOffset), b = pointToPos(S.host, r.endContainer, r.endOffset);
      return { sp: a.p, so: a.o, ep: b.p, eo: b.o };
    }
    return lastRange;
  }
  function setRange(rng) {
    if (!S) return;
    var a = posToPoint(S.host, { p: rng.sp, o: rng.so }), b = posToPoint(S.host, { p: rng.ep, o: rng.eo });
    var sel = window.getSelection(), r = document.createRange();
    try { r.setStart(a.node, a.off); r.setEnd(b.node, b.off); } catch (e) { r.selectNodeContents(S.host); r.collapse(false); }
    sel.removeAllRanges(); sel.addRange(r);
    lastRange = { sp: rng.sp, so: rng.so, ep: rng.ep, eo: rng.eo };
  }
  T.getRange = getRange; T.setRange = setRange;
  function isCollapsed(r) { return r && r.sp === r.ep && r.so === r.eo; }
  function cmpPos(a, b) { return a.p - b.p || a.o - b.o; }

  function currentBody() { return S ? T.parse(S.host, S.baseBody) : null; }
  /* re-render session DOM from body, restore range */
  function rerenderSession(body, rng) {
    if (!S) return;
    var fresh = T.render(body, Object.assign({}, S.ctx, { editing: true, mode: 'edit-live' }), S.renderEl ? Object.assign({}, S.renderEl(), { text: body }) : { text: body });
    S.host.innerHTML = fresh.innerHTML;
    S.host.style.cssText = fresh.style.cssText;
    Array.prototype.slice.call(fresh.attributes).forEach(function (a) { if (a.name !== 'contenteditable' && a.name !== 'class' && a.name !== 'style') S.host.setAttribute(a.name, a.value); });
    S.host.className = fresh.className + ' sw-editing';
    S.host.classList.remove('sw-prompt');
    if (rng) setRange(rng);
    afterChange();
  }

  function commitLive(label) {
    if (!S || !S.onCommit) return;
    var body = currentBody();
    S.dirty = false;
    S.committing = true;
    try { S.onCommit(body, { live: true, label: label || 'Typing', key: 'text-' + S.id }); } finally { S.committing = false; }
  }
  var liveTimer = 0;
  function scheduleLive() { if (!S) return; S.dirty = true; clearTimeout(liveTimer); liveTimer = setTimeout(function () { if (S && S.dirty) commitLive('Typing'); }, 500); }

  function afterChange() {
    if (!S) return;
    renumber();
    autoSize();
  }
  /* update numbering after browser-native edits (Enter/Backspace) */
  function renumber() {
    var body = currentBody(); if (!body) return;
    var ps = paraNodes(S.host);
    var el = S.renderEl ? S.renderEl() : {};
    var rps = body.paras.map(function (p) { return T.resolvePara(S.ctx.deck, S.ctx.container, el, p); });
    var bt = bulletTexts(body.paras, rps);
    ps.forEach(function (pn, i) {
      var b = bt[i];
      if (b) { if (pn.getAttribute('data-bullet') !== b.text) pn.setAttribute('data-bullet', b.text); pn.classList.add('sw-has-bullet'); }
      else if (pn.hasAttribute('data-bullet')) { pn.removeAttribute('data-bullet'); pn.classList.remove('sw-has-bullet'); }
    });
  }
  /* autofit: 'shape' grows the element to fit; 'norm' shrinks text (fontScale) */
  function autoSize() {
    if (!S || !S.elId) return;
    var h = SW.store.find(S.elId); if (!h) return;
    var body = T.bodyProps(S.ctx.deck, S.ctx.container, h.el);
    var wrapEl = S.wrapper; if (!wrapEl) return;
    if (body.autofit === 'shape' && body.vert === 'horz') {
      var need = measureHeight(S.host);
      var box = S.host.parentNode;
      var cur = parseFloat(wrapEl.style.height) || 0;
      if (Math.abs(need - cur) > 0.5) {
        wrapEl.style.height = r3(need) + 'px';
        if (box && box.classList.contains('sw-text-box')) box.style.height = r3(need) + 'px';
        var svg = wrapEl.querySelector('.sw-shape-svg'); if (svg) { svg.setAttribute('height', r3(need)); }
        S.sizeChanged = need;
        if (SW.editor && SW.editor.refreshOverlay) SW.editor.refreshOverlay();
      }
    }
  }
  function measureHeight(host) {
    var inner = host.querySelector('.sw-text-inner') || host;
    var cs = getComputedStyle(host);
    return inner.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  }
  T.measureHeight = measureHeight;
  /* compute fontScale for 'norm' autofit with a live (attached) node */
  T.fitScale = function (tb, ctx, el, w, h) {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:-99999px;top:0;width:' + w + 'px;visibility:hidden;';
    document.body.appendChild(probe);
    var scale = 1, red = 0;
    try {
      for (var i = 0; i < 12; i++) {
        probe.textContent = '';
        var n = T.render(Object.assign({}, tb, { fontScale: scale, lnSpcReduction: red, autofit: 'norm' }), ctx, el);
        n.style.height = 'auto'; probe.appendChild(n);
        if (measureHeight(n) <= h + 0.5) break;
        if (red < 0.2) red = U.round(red + 0.1, 2); else scale = U.round(scale - 0.075, 3);
        if (scale < 0.25) break;
      }
    } finally { probe.remove(); }
    return { fontScale: scale, lnSpcReduction: red };
  };

  /* --- begin/end --- */
  T.beginEdit = function (elId, opts) {
    opts = opts || {};
    var h = SW.store.find(elId);
    if (!h) return false;
    var el = h.el;
    if (el.locked && false) return false;
    if (S && S.elId === elId) { if (opts.point) placeCaretAtPoint(opts.point); return true; }
    if (S) T.endEdit(true);
    if (el.type !== 'shape' && el.type !== 'image' && !el.text) return false;
    var node = SW.editor && SW.editor.elementNode ? SW.editor.elementNode(elId) : document.querySelector('#sw-stage-wrap .sw-el[data-id="' + elId + '"]');
    if (!node) return false;
    var deck = SW.store.deck(), container = h.container;
    if (!el.text) {
      SW.store.mutate('Add text', function () { var x = SW.store.find(elId); if (x) x.el.text = { anchor: 'ctr', paras: [{ runs: [], algn: 'ctr' }] }; });
      if (SW.editor && SW.editor.rerender) SW.editor.rerender();
      node = SW.editor.elementNode(elId); h = SW.store.find(elId); el = h.el;
      if (!node) return false;
    }
    var tb = clone(el.text) || { paras: [{ runs: [] }] };
    if (!tb.paras || !tb.paras.length) tb.paras = [{ runs: [] }];
    var ctx = { deck: deck, container: container, theme: M.themeOf(deck, container), mode: 'edit-live', slideNumber: M.kindOf(container) === 'slide' ? M.slideNumber(deck, container.id) : 0, editing: true };
    var textHost = node.querySelector('.sw-text');
    if (!textHost) {
      var box = node.querySelector('.sw-shape') || node.firstChild || node;
      var tr = SW.shapes && SW.shapes.geometry && el.prst && !el.textBox && !el.placeholder ? SW.shapes.geometry(Object.assign({}, SW.render.effectiveEl(deck, container, el))).textRect : null;
      var eff = SW.render.effectiveEl(deck, container, el);
      var tn = SW.render.textNode(Object.assign({}, eff, { text: tb }), ctx, tr || { l: 0, t: 0, r: eff.w, b: eff.h });
      box.appendChild(tn); textHost = tn.querySelector('.sw-text');
    }
    var session = beginOn(textHost, tb, function (body, info) {
      info = info || {};
      var x = SW.store.find(elId); if (!x) return;
      var key = info.key || ('text-' + session.id);
      SW.store.mutate(info.label || 'Edit text', function (d) {
        var y = SW.store.find(elId); if (!y) return;
        var keep = y.el.text || {};
        var nb = Object.assign({}, keep, { paras: body.paras });
        BODY_KEYS.forEach(function (k) { if (body[k] !== undefined) nb[k] = body[k]; });
        y.el.text = nb;
        if (session.sizeChanged && !info.noResize) {
          M.materializeGeom(d, y.container, y.el);
          y.el.h = U.round(session.sizeChanged, 2);
        }
        if (!info.live) fitNorm(d, y);
      }, { key: key });
    }, ctx, Object.assign({}, opts, { elId: elId, wrapper: node, renderEl: function () { var x = SW.store.find(elId); return x ? SW.render.effectiveEl(SW.store.deck(), x.container, x.el) : el; } }));
    return !!session;
  };
  function fitNorm(deck, hit) {
    var el = hit.el, body = T.bodyProps(deck, hit.container, el);
    if (body.autofit !== 'norm') { if (el.text.fontScale) { delete el.text.fontScale; delete el.text.lnSpcReduction; } return; }
    var g = M.geom(deck, hit.container, el), ins = body.insets || [9.6, 4.8, 9.6, 4.8];
    var ctx = { deck: deck, container: hit.container, theme: M.themeOf(deck, hit.container), mode: 'view' };
    var eff = SW.render.effectiveEl(deck, hit.container, el);
    var f = T.fitScale(Object.assign({}, el.text, { fontScale: 1 }), ctx, eff, g.w, g.h);
    void ins;
    if (f.fontScale >= 1 && !f.lnSpcReduction) { delete el.text.fontScale; delete el.text.lnSpcReduction; }
    else { el.text.fontScale = f.fontScale; el.text.lnSpcReduction = f.lnSpcReduction; }
  }
  T.fitNorm = fitNorm;

  T.beginEditIn = function (host, tb, onCommit, ctx, opts) {
    if (S) T.endEdit(true);
    var textHost = host.classList && host.classList.contains('sw-text') ? host : host.querySelector('.sw-text');
    if (!textHost) {
      textHost = T.render(tb || { paras: [{ runs: [] }] }, Object.assign({}, ctx || {}, { editing: true }), (opts && opts.el) || {});
      host.textContent = ''; host.appendChild(textHost);
    }
    return beginOn(textHost, clone(tb) || { paras: [{ runs: [] }] }, onCommit, ctx || {}, opts || {});
  };

  var sid = 0;
  function beginOn(textHost, tb, onCommit, ctx, opts) {
    S = { id: ++sid, host: textHost, baseBody: clone(tb), onCommit: onCommit, ctx: Object.assign({ theme: M.currentTheme() }, ctx), elId: opts.elId || null, wrapper: opts.wrapper || null,
      renderEl: opts.renderEl || (opts.el ? function () { return opts.el; } : null), opts: opts, dirty: false };
    pending = null;
    // fresh DOM without prompt text
    rerenderSession(tb, null);
    textHost.contentEditable = 'true';
    textHost.spellcheck = !(SW.store.deck() && SW.store.deck().settings && SW.store.deck().settings.spellcheck === false);
    textHost.setAttribute('lang', (SW.store.deck() && SW.store.deck().settings && SW.store.deck().settings.language) || 'en-US');
    textHost.classList.add('sw-editing');
    if (S.wrapper) S.wrapper.classList.add('sw-el-editing');
    bind(textHost);
    try { textHost.focus({ preventScroll: true }); } catch (e) { textHost.focus(); }
    var n = tb.paras.length - 1, endO = paraLen(tb.paras[n]);
    if (opts.selectAll) setRange({ sp: 0, so: 0, ep: n, eo: endO });
    else if (opts.point) { if (!placeCaretAtPoint(opts.point)) setRange({ sp: n, so: endO, ep: n, eo: endO }); }
    else setRange({ sp: n, so: endO, ep: n, eo: endO });
    if (opts.text) T.insertText(opts.text);
    SW.bus.emit('text:edit', { editing: true, id: S.elId });
    emitFormat();
    if (SW.editor && SW.editor.refreshOverlay) SW.editor.refreshOverlay();
    return S;
  }
  function placeCaretAtPoint(pt) {
    var x = pt.clientX != null ? pt.clientX : pt.x, y = pt.clientY != null ? pt.clientY : pt.y, r = null;
    if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(x, y);
    else if (document.caretPositionFromPoint) { var cp = document.caretPositionFromPoint(x, y); if (cp) { r = document.createRange(); r.setStart(cp.offsetNode, cp.offset); } }
    if (!r || !S || !S.host.contains(r.startContainer)) return false;
    var p = pointToPos(S.host, r.startContainer, r.startOffset);
    setRange({ sp: p.p, so: p.o, ep: p.p, eo: p.o });
    return true;
  }

  T.endEdit = function (commit) {
    if (!S) return;
    var s = S;
    clearTimeout(liveTimer);
    var body = currentBody();
    S = null; lastRange = null; pending = null;
    unbind(s.host);
    s.host.contentEditable = 'false';
    s.host.removeAttribute('contenteditable');
    s.host.classList.remove('sw-editing');
    if (s.wrapper) s.wrapper.classList.remove('sw-el-editing');
    if (commit !== false && s.onCommit) {
      // trim: remove trailing empty runs; keep paragraphs
      try { s.onCommit(body, { live: false, label: 'Edit text', key: 'text-' + s.id + '-end' }); } catch (e) { console.error('[text commit]', e); }
    }
    SW.store.endCoalesce();
    try { window.getSelection().removeAllRanges(); } catch (e) { /* ignore */ }
    SW.bus.emit('text:edit', { editing: false, id: s.elId });
    if (SW.editor && SW.editor.scheduleRender) SW.editor.scheduleRender();
    emitFormat();
  };
  T.cancelEdit = function () { T.endEdit(false); };
  T.restoreFocus = function () {
    if (!S) return;
    try { S.host.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    if (lastRange) setRange(lastRange);
  };

  /* --- events --- */
  var handlers = null;
  function bind(host) {
    handlers = {
      keydown: onKey, beforeinput: onBeforeInput, input: onInput, paste: onPaste, drop: function (e) { e.preventDefault(); var t = e.dataTransfer && e.dataTransfer.getData('text/plain'); if (t) T.insertText(t); },
      mousedown: function (e) { e.stopPropagation(); }, pointerdown: function (e) { e.stopPropagation(); }, dblclick: function (e) { e.stopPropagation(); },
      click: function (e) { var a = e.target.closest && e.target.closest('.sw-link'); if (a && (e.ctrlKey || e.metaKey)) { var r = readJSON(a, 'data-r'); if (r && r.link && r.link.url) window.open(r.link.url, '_blank', 'noopener'); } },
      compositionstart: function () { if (S) S.composing = true; }, compositionend: function () { if (S) { S.composing = false; scheduleLive(); } }
    };
    Object.keys(handlers).forEach(function (k) { host.addEventListener(k, handlers[k]); });
  }
  function unbind(host) { if (!handlers) return; Object.keys(handlers).forEach(function (k) { host.removeEventListener(k, handlers[k]); }); handlers = null; }
  document.addEventListener('selectionchange', function () {
    if (!S) return;
    var sel = window.getSelection();
    if (sel && sel.rangeCount && S.host.contains(sel.anchorNode)) { lastRange = getRange(); pending = pending && isCollapsed(lastRange) && pending.at && pending.at.p === lastRange.sp && pending.at.o === lastRange.so ? pending : null; emitFormatSoon(); }
  });
  // clicking outside the edited text ends editing (stage handles its own clicks; this covers panes, thumbnails, etc.)
  document.addEventListener('pointerdown', function (e) {
    if (!S) return;
    var t = e.target;
    if (S.host.contains(t)) return;
    if (t.closest && t.closest('#sw-ribbon,#sw-titlebar,.sw-menu,.sw-dlg,.sw-dlg-backdrop,#sw-overlays,.sw-pane-host,.sw-sel-handle,.sw-overlay')) return;
    if (t.closest && t.closest('#sw-stage-wrap') && S.elId) return;   // stage decides (E calls endEdit)
    T.endEdit(true);
  }, true);

  function onKey(e) {
    if (!S) return;
    var k = e.key, mod = U.isMac ? e.metaKey : e.ctrlKey;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); var id = S.elId; T.endEdit(true); if (id) SW.store.select([id]); return; }
    if (mod && !e.altKey && (k === 'z' || k === 'Z' || k === 'y')) {
      e.preventDefault(); e.stopPropagation();
      if (S.dirty) commitLive('Typing');
      var redo = k === 'y' || e.shiftKey;
      if (redo ? SW.store.canRedo() : SW.store.canUndo()) { if (redo) SW.store.redo(); else SW.store.undo(); }
      reloadFromModel();
      return;
    }
    if (mod && k === 'a') { e.preventDefault(); e.stopPropagation(); var b = currentBody(), n = b.paras.length - 1; setRange({ sp: 0, so: 0, ep: n, eo: paraLen(b.paras[n]) }); return; }
    if (k === 'Enter' && !mod) {
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey) { T.insertText('\n', { br: true }); return; }
      var body = currentBody(), rng = getRange(); if (!rng) return;
      // Enter on an empty bulleted paragraph removes the bullet / outdents (PowerPoint behaviour)
      var pr = body.paras[rng.sp];
      if (isCollapsed(rng) && pr && paraLen(pr) === 0 && pr.lvl > 0) { pr.lvl--; rerenderSession(body, rng); scheduleLive(); return; }
      var c = T.deleteRange(body, rng);
      c = T.splitPara(body, c.p, c.o);
      rerenderSession(body, { sp: c.p, so: c.o, ep: c.p, eo: c.o });
      scheduleLive();
      return;
    }
    if (k === 'Tab' && !mod && !e.altKey) {
      e.preventDefault(); e.stopPropagation();
      var b2 = currentBody(), r2 = getRange(); if (!r2) return;
      var atStart = r2.so === 0 || !isCollapsed(r2) && r2.sp !== r2.ep;
      var bulleted = b2.paras.slice(r2.sp, r2.ep + 1).some(function (p) { var rp = T.resolvePara(S.ctx.deck, S.ctx.container, S.renderEl ? S.renderEl() : {}, p); return rp.bullet && rp.bullet.type !== 'none'; }) || (S.renderEl && S.renderEl().placeholder && styleKind(S.renderEl()) === 'body');
      if (atStart && bulleted || (!isCollapsed(r2) && r2.sp !== r2.ep)) { T.applyPara({ lvl: function (v) { return U.clamp((v || 0) + (e.shiftKey ? -1 : 1), 0, 8); } }); return; }
      if (e.shiftKey) return;
      T.insertText('\t');
      return;
    }
    if (mod && (k === ']' || k === '[' || ((k === '>' || k === '<' || k === '.' || k === ',') && e.shiftKey))) {
      var grow = k === ']' || k === '>' || k === '.';
      e.preventDefault(); e.stopPropagation(); SW.cmd.run(grow ? 'format.fontGrow' : 'format.fontShrink'); return;
    }
    if (k === 'Backspace' || k === 'Delete') {
      var r3b = getRange();
      if (r3b && isCollapsed(r3b) && k === 'Backspace' && r3b.so === 0) {
        var b3 = currentBody(), p3 = b3.paras[r3b.sp], rp3 = T.resolvePara(S.ctx.deck, S.ctx.container, S.renderEl ? S.renderEl() : {}, p3);
        if (rp3.bullet && rp3.bullet.type !== 'none' && (p3.lvl || 0) === 0 && !(p3.bullet && p3.bullet.type === 'none') && S.renderEl && !(S.renderEl().placeholder && styleKind(S.renderEl()) === 'body' && false)) {
          // first Backspace at start of a bulleted paragraph removes the bullet
          e.preventDefault(); p3.bullet = { type: 'none' }; p3.indent = 0; rerenderSession(b3, r3b); scheduleLive(); return;
        }
        if (r3b.sp > 0) {
          e.preventDefault(); var prevLen = paraLen(b3.paras[r3b.sp - 1]);
          b3.paras[r3b.sp - 1].runs = b3.paras[r3b.sp - 1].runs.concat(b3.paras[r3b.sp].runs); b3.paras.splice(r3b.sp, 1); normalizeRuns(b3.paras[r3b.sp - 1]);
          rerenderSession(b3, { sp: r3b.sp - 1, so: prevLen, ep: r3b.sp - 1, eo: prevLen }); scheduleLive(); return;
        }
        if (r3b.sp === 0) { e.preventDefault(); return; }
      }
      if (r3b && isCollapsed(r3b) && k === 'Delete') {
        var b4 = currentBody();
        if (r3b.so === paraLen(b4.paras[r3b.sp]) && r3b.sp < b4.paras.length - 1) {
          e.preventDefault(); b4.paras[r3b.sp].runs = b4.paras[r3b.sp].runs.concat(b4.paras[r3b.sp + 1].runs); b4.paras.splice(r3b.sp + 1, 1); normalizeRuns(b4.paras[r3b.sp]);
          rerenderSession(b4, r3b); scheduleLive(); return;
        }
      }
      if (r3b && !isCollapsed(r3b) && r3b.sp !== r3b.ep) { e.preventDefault(); var b5 = currentBody(), c5 = T.deleteRange(b5, r3b); rerenderSession(b5, { sp: c5.p, so: c5.o, ep: c5.p, eo: c5.o }); scheduleLive(); return; }
    }
    // modifier shortcuts bubble to SW.cmd (target is editable, so only global:true commands fire); plain keys stay in the editor
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(k)) return;
    e.stopPropagation();
  }
  function onBeforeInput(e) {
    if (!S) return;
    var t = e.inputType;
    if (t === 'formatBold' || t === 'formatItalic' || t === 'formatUnderline') { e.preventDefault(); SW.cmd.run(t === 'formatBold' ? 'format.bold' : t === 'formatItalic' ? 'format.italic' : 'format.underline'); return; }
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); return; }
    if (t === 'insertParagraph') { e.preventDefault(); onKey({ key: 'Enter', preventDefault: function () { }, stopPropagation: function () { } }); return; }
    if (t === 'insertText' && pending && e.data && !S.composing) {
      e.preventDefault();
      T.insertText(e.data);
      return;
    }
    if (t === 'insertText' && e.data && SW.settings && !S.composing) {
      var r = getRange();
      if (r && isCollapsed(r)) {
        var body = currentBody(), p = body.paras[r.sp], txt = T.paraText(p).slice(0, r.so);
        // smart quotes
        if (SW.settings.get('smartQuotes') && (e.data === '"' || e.data === "'")) {
          e.preventDefault(); var open = !txt || /[\s(\[{—–-]$/.test(txt);
          T.insertText(e.data === '"' ? (open ? '“' : '”') : (open ? '‘' : '’')); return;
        }
        // AutoCorrect replacements on word boundary
        if (SW.settings.get('replaceText') && /[\s.,;:!?)]/.test(e.data)) {
          var reps = SW.settings.get('replacements') || [];
          for (var i = 0; i < reps.length; i++) {
            var f = reps[i].from; if (!f || txt.length < f.length) continue;
            if (txt.slice(-f.length) === f && (txt.length === f.length || /[\s(]/.test(txt.charAt(txt.length - f.length - 1)) || /[^\w]/.test(f.charAt(0)))) {
              e.preventDefault();
              var props = T.propsAt(body, r.sp, r.so);
              T.deleteRange(body, { sp: r.sp, so: r.so - f.length, ep: r.sp, eo: r.so });
              var c = T.insertAt(body, r.sp, r.so - f.length, reps[i].to + e.data, props);
              rerenderSession(body, { sp: c.p, so: c.o, ep: c.p, eo: c.o }); scheduleLive(); return;
            }
          }
        }
        // auto-capitalize first letter of sentences
        if (SW.settings.get('autoCapitalize') && /^[a-z]$/.test(e.data) && /(^|[.!?]\s+)$/.test(txt) && (txt.length === 0 ? r.sp === 0 || true : true)) {
          var prevWordStart = txt.length === 0 || /[.!?]\s+$/.test(txt);
          if (prevWordStart && !(txt.length === 0 && S.elId == null)) { e.preventDefault(); T.insertText(e.data.toUpperCase()); return; }
        }
      }
    }
  }
  function onInput() {
    if (!S) return;
    // normalise: content must stay inside .sw-p paragraphs
    var inner = S.host.querySelector('.sw-text-inner');
    if (!inner || !paraNodes(S.host).length || S.host.childNodes.length > 1 && Array.prototype.some.call(S.host.childNodes, function (n) { return n !== inner; })) {
      var r = getRange(), body = currentBody(); rerenderSession(body, r);
    }
    afterChange();
    scheduleLive();
  }
  function onPaste(e) {
    if (!S) return;
    e.preventDefault();
    var cd = e.clipboardData; if (!cd) return;
    var t = cd.getData('text/plain');
    if (t) T.insertText(t);
  }
  function reloadFromModel() {
    if (!S) return;
    if (S.elId) {
      var h = SW.store.find(S.elId); if (!h) { T.endEdit(false); return; }
      var tb = clone(h.el.text) || { paras: [{ runs: [] }] };
      S.baseBody = clone(tb);
      var n = tb.paras.length - 1;
      rerenderSession(tb, { sp: n, so: paraLen(tb.paras[n]), ep: n, eo: paraLen(tb.paras[n]) });
    }
  }

  /* --- editing operations --- */
  T.insertText = function (str, o) {
    if (!S) return false;
    var body = currentBody(), rng = getRange() || T.wholeRange(body);
    var c = T.deleteRange(body, rng);
    var props = pending ? Object.assign(T.propsAt(body, c.p, c.o), pending.props) : T.propsAt(body, c.p, c.o);
    if (o && o.br) { var para = body.paras[c.p], i = splitAt(para, c.o); para.runs.splice(i, 0, { br: true }); c = { p: c.p, o: c.o + 1 }; }
    else c = T.insertAt(body, c.p, c.o, str, props);
    pending = null;
    rerenderSession(body, { sp: c.p, so: c.o, ep: c.p, eo: c.o });
    scheduleLive();
    return true;
  };
  T.selectedText = function () {
    if (!S) return '';
    var body = currentBody(), r = getRange(); if (!r) return '';
    var out = [];
    for (var p = r.sp; p <= r.ep; p++) { var t = T.paraText(body.paras[p] || { runs: [] }); out.push(t.slice(p === r.sp ? r.so : 0, p === r.ep ? r.eo : t.length)); }
    return out.join('\n');
  };
  /* expand a collapsed caret to the word around it */
  function wordRange(body, r) {
    var t = T.paraText(body.paras[r.sp] || { runs: [] }), a = r.so, b = r.so;
    var w = /[\wÀ-ɏЀ-ӿ']/;
    if (!(a > 0 && w.test(t.charAt(a - 1)) && w.test(t.charAt(a)))) return null;
    while (a > 0 && w.test(t.charAt(a - 1))) a--;
    while (b < t.length && w.test(t.charAt(b))) b++;
    return { sp: r.sp, so: a, ep: r.sp, eo: b };
  }

  /* targets for format commands when NOT editing: selected elements with text (tables: all cells) */
  function eachTargetBody(fn) {
    var els = SW.store.selectedElements();
    els.forEach(function (el) {
      if (el.type === 'group') { M.walk(el.children || [], function (c) { if (c.text) fn(c, c.text); }); return; }
      if (el.type === 'table' && el.table) { el.table.rows.forEach(function (row) { row.cells.forEach(function (cell) { if (cell.text && !cell.hMerge && !cell.vMerge) fn(el, cell.text, cell); }); }); return; }
      if (el.type === 'shape' || el.text) fn(el, el.text);
    });
  }
  T.forEachTarget = eachTargetBody;
  function resolverFor(el) {
    var deck = SW.store.deck(), h = SW.store.find(el.id), c = h ? h.container : SW.store.container();
    return function (p, r) { return T.resolveRun(deck, c, h ? SW.render.effectiveEl(deck, c, h.el) : el, p, r); };
  }
  function paraResolverFor(el) {
    var deck = SW.store.deck(), h = SW.store.find(el.id), c = h ? h.container : SW.store.container();
    return function (p) { return T.resolvePara(deck, c, h ? SW.render.effectiveEl(deck, c, h.el) : el, p); };
  }
  var TABLE_CELL_HOOK = null;
  T.setTableHook = function (fn) { TABLE_CELL_HOOK = fn; };

  T.applyRun = function (patch, opts) {
    opts = opts || {};
    if (S) {
      var body = currentBody(), rng = getRange() || T.wholeRange(body);
      if (isCollapsed(rng)) {
        var wr = opts.noWord ? null : wordRange(body, rng);
        if (!wr) {
          var cur = T.propsAt(body, rng.sp, rng.so), res = S.renderEl ? T.resolveRun(S.ctx.deck, S.ctx.container, S.renderEl(), body.paras[rng.sp], cur) : cur;
          var pp = Object.assign({}, cur, pending ? pending.props : {});
          applyPatchTo(pp, patch, Object.assign({}, res, pending ? pending.props : {}));
          // empty paragraph: also store as paragraph end props so the look sticks
          if (paraLen(body.paras[rng.sp]) === 0) { applyPatchTo(body.paras[rng.sp], patch, res); rerenderSession(body, rng); scheduleLive(); }
          pending = { props: pp, at: { p: rng.sp, o: rng.so } };
          emitFormat();
          return;
        }
        var resolver = S.renderEl ? function (p, r) { return T.resolveRun(S.ctx.deck, S.ctx.container, S.renderEl(), p, r); } : null;
        T.patchRange(body, wr, patch, resolver);
        rerenderSession(body, rng);
      } else {
        var resolver2 = S.renderEl ? function (p, r) { return T.resolveRun(S.ctx.deck, S.ctx.container, S.renderEl(), p, r); } : null;
        T.patchRange(body, rng, patch, resolver2);
        rerenderSession(body, rng);
      }
      commitLive(opts.label || 'Format text');
      emitFormat();
      return;
    }
    var els = SW.store.selectedElements().filter(function (e) { return e.text || e.type === 'shape' || e.type === 'table' || e.type === 'group'; });
    if (!els.length) return;
    SW.store.mutate(opts.label || 'Format text', function () {
      eachTargetBody(function (el, tb, cell) {
        if (!tb) { if (el.type === 'shape' && !cell) { el.text = { paras: [{ runs: [] }] }; tb = el.text; } else return; }
        var resolver = resolverFor(el);
        T.patchRange(tb, T.wholeRange(tb), patch, resolver);
        // empty paragraphs keep the formatting as paragraph defaults
        tb.paras.forEach(function (p) { if (!paraLen(p)) applyPatchTo(p, patch, resolver(p, {})); });
      });
      SW.store.selectedElements().forEach(function (el) { var h = SW.store.find(el.id); if (h && h.el.text) fitNorm(SW.store.deck(), h); });
    });
    emitFormat();
  };
  T.applyPara = function (patch, opts) {
    opts = opts || {};
    if (S) {
      var body = currentBody(), rng = getRange() || T.wholeRange(body);
      var res = S.renderEl ? function (p) { return T.resolvePara(S.ctx.deck, S.ctx.container, S.renderEl(), p); } : function (p) { return p; };
      for (var i = rng.sp; i <= rng.ep; i++) if (body.paras[i]) applyPatchTo(body.paras[i], typeof patch === 'function' ? patch(body.paras[i], res(body.paras[i])) : patch, res(body.paras[i]));
      rerenderSession(body, rng);
      commitLive(opts.label || 'Format paragraph');
      emitFormat();
      return;
    }
    if (!SW.store.selectedElements().length) return;
    SW.store.mutate(opts.label || 'Format paragraph', function () {
      eachTargetBody(function (el, tb, cell) {
        if (!tb) { if (el.type === 'shape' && !cell) { el.text = { paras: [{ runs: [] }] }; tb = el.text; } else return; }
        var res = paraResolverFor(el);
        tb.paras.forEach(function (p) { applyPatchTo(p, typeof patch === 'function' ? patch(p, res(p)) : patch, res(p)); });
      });
    });
    emitFormat();
  };
  /* transform the characters of the selection (editing) or of the selected shapes' text: fn(str, ctx:{prev}) -> str (same length preferred) */
  T.mapText = function (fn, label) {
    function mapRange(tb, rng) {
      var prevCh = '';
      for (var pi = rng.sp; pi <= rng.ep; pi++) {
        var p = tb.paras[pi]; if (!p) continue;
        var a = pi === rng.sp ? rng.so : 0, b = pi === rng.ep ? rng.eo : paraLen(p);
        var i0 = splitAt(p, a), i1 = splitAt(p, b);
        for (var i = i0; i < i1; i++) { var r = p.runs[i]; if (r.br || r.field) continue; r.t = fn(r.t, { prev: prevCh, paraStart: i === 0 && a === 0 }); prevCh = r.t.slice(-1); }
        prevCh = '\n';
        normalizeRuns(p);
      }
    }
    if (S) {
      var body = currentBody(), rng = getRange() || T.wholeRange(body);
      if (isCollapsed(rng)) rng = wordRange(body, rng) || rng;
      mapRange(body, rng); rerenderSession(body, getRange() || rng); commitLive(label || 'Change case'); return;
    }
    if (!SW.store.selectedElements().length) return;
    SW.store.mutate(label || 'Change case', function () { eachTargetBody(function (el, tb) { if (tb) mapRange(tb, T.wholeRange(tb)); }); });
  };
  /* text-body level props (anchor, vert, cols, autofit, insets, wrap) */
  T.applyBody = function (patch, opts) {
    opts = opts || {};
    var ids = S && S.elId ? [S.elId] : SW.store.state.selection.slice();
    if (S) commitLive('Typing');
    if (!ids.length) return;
    SW.store.mutate(opts.label || 'Format text', function (d) {
      ids.forEach(function (id) {
        var h = SW.store.find(id); if (!h) return;
        var list = h.el.type === 'group' ? (function () { var a = []; M.walk(h.el.children, function (c) { if (c.type === 'shape') a.push(c); }); return a; })() : [h.el];
        list.forEach(function (el) {
          if (el.type === 'table' && el.table) { el.table.rows.forEach(function (row) { row.cells.forEach(function (cell) { if (patch.anchor) cell.anchor = patch.anchor; if (cell.text) { var cb = T.bodyProps(d, h.container, { text: cell.text }); applyPatchTo(cell.text, patch, cb); } }); }); return; }
          if (el.type !== 'shape' && !el.text) return;
          el.text = el.text || { paras: [{ runs: [] }] };
          var cur = T.bodyProps(d, h.container, el);
          applyPatchTo(el.text, patch, cur);
          if (patch.autofit === 'shape') autoFitShape(d, h);
          if (el.text) fitNorm(d, { el: el, container: h.container });
        });
      });
    });
    if (S) reloadFromModel();
    emitFormat();
  };
  function autoFitShape(deck, h) {
    var el = h.el, g = M.geom(deck, h.container, el);
    var ctx = { deck: deck, container: h.container, theme: M.themeOf(deck, h.container), mode: 'view' };
    var probe = document.createElement('div'); probe.style.cssText = 'position:fixed;left:-99999px;top:0;width:' + g.w + 'px;visibility:hidden';
    document.body.appendChild(probe);
    try { var n = T.render(el.text, ctx, SW.render.effectiveEl(deck, h.container, el)); probe.appendChild(n); var need = measureHeight(n); M.materializeGeom(deck, h.container, el); el.h = U.round(Math.max(need, 10), 2); } finally { probe.remove(); }
  }
  T.autoFitShape = autoFitShape;

  /* =====================================================================
     Format state
     ===================================================================== */
  function summarize(list) {
    // list: [{run resolved, para resolved, body}] -> state with mixed flags
    var st = { mixed: {} };
    function agg(key, v) {
      if (!(key in st)) { st[key] = v; return; }
      if (JSON.stringify(st[key]) !== JSON.stringify(v)) { st.mixed[key] = true; }
    }
    list.forEach(function (x) {
      var r = x.r, p = x.p;
      agg('font', M.fontName(r.font || '+mn', x.theme)); agg('fontRef', r.font || '+mn'); agg('sz', r.sz || 18);
      agg('bold', !!r.b); agg('italic', !!r.i); agg('underline', !!(r.u && r.u !== 'none')); agg('uStyle', r.u === true ? 'sng' : (r.u || 'none'));
      agg('strike', !!(r.s && r.s !== 'noStrike')); agg('color', r.color == null ? null : r.color); agg('hl', r.hl || null);
      agg('sup', !!r.sup); agg('sub', !!r.sub); agg('caps', r.caps || null); agg('spc', r.spc || 0); agg('shadow', !!(r.fx && r.fx.shadow)); agg('link', r.link || null);
      if (p) {
        agg('algn', p.algn || 'l'); agg('lvl', p.lvl || 0); agg('bullet', !!(p.bullet && p.bullet.type === 'char')); agg('numbering', !!(p.bullet && p.bullet.type === 'num'));
        agg('bulletDef', p.bullet || { type: 'none' }); agg('lnSpc', p.lnSpc || { pct: 100 }); agg('spcBef', p.spcBef || { pts: 0 }); agg('spcAft', p.spcAft || { pts: 0 }); agg('marL', p.marL || 0); agg('indent', p.indent || 0); agg('rtl', !!p.rtl);
      }
      if (x.body) { agg('anchor', x.body.anchor || 't'); agg('vert', x.body.vert || 'horz'); agg('cols', x.body.cols || 1); agg('autofit', x.body.autofit || 'none'); agg('wrap', x.body.wrap !== false); }
    });
    Object.keys(st.mixed).forEach(function (k) { if (['bold', 'italic', 'underline', 'strike', 'sup', 'sub', 'shadow', 'bullet', 'numbering'].indexOf(k) >= 0) st[k] = false; else st[k] = null; });
    return st;
  }
  T.getFormatState = function () {
    var deck = SW.store.deck(); if (!deck) return { mixed: {} };
    var items = [], theme = M.currentTheme();
    if (S) {
      var body = currentBody(), r = getRange() || { sp: 0, so: 0, ep: 0, eo: 0 }, el = S.renderEl ? S.renderEl() : {};
      var bp = S.elId ? T.bodyProps(S.ctx.deck, S.ctx.container, Object.assign({}, el, { text: Object.assign({}, el.text || {}, { paras: body.paras }) })) : null;
      if (isCollapsed(r)) {
        var cur = T.propsAt(body, r.sp, r.so); if (pending) cur = Object.assign({}, cur, pending.props);
        var p0 = body.paras[r.sp] || { runs: [] }, rp0 = T.resolvePara(S.ctx.deck, S.ctx.container, el, p0);
        items.push({ r: T.resolveRun(S.ctx.deck, S.ctx.container, el, p0, cur, rp0), p: rp0, body: bp, theme: S.ctx.theme });
      } else {
        for (var pi = r.sp; pi <= r.ep; pi++) {
          var p = body.paras[pi]; if (!p) continue;
          var rp = T.resolvePara(S.ctx.deck, S.ctx.container, el, p), a = pi === r.sp ? r.so : 0, b = pi === r.ep ? r.eo : paraLen(p), pos = 0, any = false;
          p.runs.forEach(function (run) { var L = runLen(run); if (!run.br && pos + L > a && pos < b) { items.push({ r: T.resolveRun(S.ctx.deck, S.ctx.container, el, p, run, rp), p: rp, body: bp, theme: S.ctx.theme }); any = true; } pos += L; });
          if (!any) items.push({ r: T.resolveRun(S.ctx.deck, S.ctx.container, el, p, {}, rp), p: rp, body: bp, theme: S.ctx.theme });
        }
      }
      var st = summarize(items); st.editing = true; st.hasText = true; st.collapsed = isCollapsed(r); return st;
    }
    var els = SW.store.selectedElements();
    els.forEach(function (sel) {
      var h = SW.store.find(sel.id); if (!h) return;
      var c = h.container;
      eachTargetBody.call(null, function () { });
      var targets = [];
      if (sel.type === 'group') M.walk(sel.children || [], function (x) { if (x.text) targets.push({ el: x, tb: x.text }); });
      else if (sel.type === 'table' && sel.table) sel.table.rows.forEach(function (row) { row.cells.forEach(function (cell) { if (cell.text) targets.push({ el: sel, tb: cell.text, cell: true }); }); });
      else if (sel.type === 'shape') targets.push({ el: sel, tb: sel.text || { paras: [{ runs: [] }] } });
      targets.forEach(function (t) {
        var eff = t.cell ? {} : SW.render.effectiveEl(deck, c, t.el), bp = t.cell ? null : T.bodyProps(deck, c, t.el);
        (t.tb.paras || []).forEach(function (p) {
          var rp = T.resolvePara(deck, c, eff, p), any = false;
          (p.runs || []).forEach(function (run) { if (run.br || !(run.t || run.field)) return; any = true; items.push({ r: T.resolveRun(deck, c, eff, p, run, rp), p: rp, body: bp, theme: theme }); });
          if (!any) items.push({ r: T.resolveRun(deck, c, eff, p, {}, rp), p: rp, body: bp, theme: theme });
        });
      });
    });
    if (!items.length) {
      var dflt = { r: { font: '+mn', sz: 18, color: { scheme: 'tx1' } }, p: { algn: 'l', lvl: 0, bullet: { type: 'none' }, lnSpc: { pct: 100 } }, body: null, theme: theme };
      var s0 = summarize([dflt]); s0.hasText = false; s0.color = null; return s0;
    }
    var s = summarize(items); s.hasText = true; return s;
  };
  var fmtTimer = 0;
  function emitFormat() { clearTimeout(fmtTimer); fmtTimer = 0; try { SW.bus.emit('format:state', { state: T.getFormatState() }); } catch (e) { console.error(e); } }
  function emitFormatSoon() { if (fmtTimer) return; fmtTimer = setTimeout(function () { fmtTimer = 0; emitFormat(); }, 60); }
  T.emitFormat = emitFormat;

  /* end editing when the slide / selection changes underneath */
  SW.bus.on('slide:change', function () { if (S && S.elId) T.endEdit(true); });
  SW.bus.on('edit:target', function () { if (S && S.elId) T.endEdit(true); });
  SW.bus.on('view:change', function () { if (S) T.endEdit(true); });
  SW.bus.on('selection:change', function (p) {
    if (S && S.elId && p && p.ids && p.ids.indexOf(S.elId) < 0) T.endEdit(true);
    emitFormatSoon();
  });
  SW.bus.on('deck:change', function (p) {
    if (!S || S.committing) return;
    if (S.elId && !SW.store.find(S.elId)) { T.endEdit(false); return; }
    if (p && /^undo\/redo/.test(p.label || '')) reloadFromModel();
  });

  /* =====================================================================
     Run iteration helpers for other modules (find/replace, spelling, export…)
     ===================================================================== */
  /* fn(textBody, {slide, el, cell?, kind:'shape'|'cell'|'notes'}) over the deck */
  T.forEachBody = function (deck, fn, opts) {
    opts = opts || {};
    deck.slides.forEach(function (s) {
      M.walk(s.elements || [], function (el) {
        if (el.text) fn(el.text, { slide: s, el: el, kind: 'shape' });
        if (el.type === 'table' && el.table) el.table.rows.forEach(function (row, ri) { row.cells.forEach(function (cell, ci) { if (cell.text) fn(cell.text, { slide: s, el: el, cell: cell, row: ri, col: ci, kind: 'cell' }); }); });
      });
      if (opts.notes && s.notes) fn(s.notes, { slide: s, kind: 'notes' });
    });
  };
  T.forEachRun = function (fn) { if (!SW.store.deck()) return; T.forEachBody(SW.store.deck(), function (tb, info) { (tb.paras || []).forEach(function (p) { (p.runs || []).forEach(function (r) { fn(r, p, tb, info); }); }); }, { notes: true }); };
})();
