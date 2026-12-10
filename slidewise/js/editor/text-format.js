/* js/editor/text-format.js — OWNER: X agent. format.* commands, Home ▸ Font / Paragraph / Editing groups, shortcuts.
   Classic script (no modules). Attach to window.SW. See /SPEC.md. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model;
  var T = SW.text;
  var F = SW.textFormat = {};

  /* ---------- format state cache ---------- */
  var st = null;
  function state() { if (!st) { try { st = T.getFormatState(); } catch (e) { st = { mixed: {} }; } } return st; }
  ['format:state', 'selection:change', 'deck:change', 'edit:target', 'slide:change'].forEach(function (ev) { SW.bus.on(ev, function (p) { st = ev === 'format:state' && p && p.state ? p.state : null; }); });
  F.state = state;

  function canFormat() {
    if (T.isEditing()) return true;
    return SW.store.selectedElements().some(function (e) { return e.type === 'shape' || e.type === 'table' || e.type === 'group' || !!e.text; });
  }
  F.canFormat = canFormat;

  /* ---------- fonts ---------- */
  var FONTS = ['Agency FB', 'Aptos', 'Aptos Display', 'Arial', 'Arial Black', 'Arial Narrow', 'Bahnschrift', 'Bookman Old Style', 'Calibri', 'Calibri Light', 'Cambria', 'Candara', 'Century Gothic', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium', 'Garamond', 'Georgia', 'Gill Sans MT', 'Helvetica', 'Impact', 'Lucida Console', 'Lucida Sans Unicode', 'Palatino Linotype', 'Rockwell', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Segoe UI Light', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
  F.fonts = function () {
    var set = {}; FONTS.forEach(function (f) { set[f] = 1; });
    Object.keys(M.fontFamilies || {}).forEach(function (f) { set[f] = 1; });
    Object.keys(M.themes || {}).forEach(function (k) { var t = M.themes[k]; if (t.fonts) { set[t.fonts.major] = 1; set[t.fonts.minor] = 1; } });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b); });
  };
  function fontOptions() {
    var th = M.currentTheme(), out = [{ header: 'Theme Fonts' }, { v: th.fonts.major, l: th.fonts.major, ref: '+mj' }, { v: th.fonts.minor, l: th.fonts.minor, ref: '+mn' }, { header: 'All Fonts' }];
    return out.concat(F.fonts().map(function (f) { return { v: f, l: f }; }));
  }
  F.fontOptions = fontOptions;
  var SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96];
  F.SIZES = SIZES;
  function growSize(v, dir) {
    v = v || 18;
    if (dir > 0) { for (var i = 0; i < SIZES.length; i++) if (SIZES[i] > v + 0.01) return SIZES[i]; return Math.min(4000, Math.ceil((v + 10) / 10) * 10); }
    for (var j = SIZES.length - 1; j >= 0; j--) if (SIZES[j] < v - 0.01) return SIZES[j]; return Math.max(1, v - 1);
  }

  /* ---------- bullets ---------- */
  var BULLETS = [
    { id: 'none', label: 'None' },
    { id: 'round', label: 'Filled Round Bullets', char: '•', font: 'Arial' },
    { id: 'hollow', label: 'Hollow Round Bullets', char: 'o', font: 'Courier New' },
    { id: 'square', label: 'Filled Square Bullets', char: '▪', font: 'Arial' },
    { id: 'hsquare', label: 'Hollow Square Bullets', char: '□', font: 'Arial' },
    { id: 'star', label: 'Star Bullets', char: '✶', font: 'Segoe UI Symbol' },
    { id: 'arrow', label: 'Arrow Bullets', char: '➢', font: 'Segoe UI Symbol' },
    { id: 'check', label: 'Checkmark Bullets', char: '✓', font: 'Segoe UI Symbol' },
    { id: 'dash', label: 'Dash Bullets', char: '–', font: 'Arial' }
  ];
  var NUMBERS = [
    { id: 'none', label: 'None' },
    { id: 'arabicPeriod', label: '1. 2. 3.' }, { id: 'arabicParenR', label: '1) 2) 3)' }, { id: 'romanUcPeriod', label: 'I. II. III.' },
    { id: 'alphaUcPeriod', label: 'A. B. C.' }, { id: 'alphaLcParenR', label: 'a) b) c)' }, { id: 'alphaLcPeriod', label: 'a. b. c.' }, { id: 'romanLcPeriod', label: 'i. ii. iii.' }, { id: 'circleNumDbPlain', label: '① ② ③' }
  ];
  F.BULLETS = BULLETS; F.NUMBERS = NUMBERS;
  function bulletPatch(def) {
    // def: {type:'none'} | {type:'char',char,font} | {type:'num',numType,startAt}
    return function (p, rp) {
      var o = { bullet: def.type === 'none' ? { type: 'none' } : U.clone(def) };
      var lvl = rp.lvl || 0;
      if (def.type !== 'none' && !(rp.indent < 0)) { o.marL = 24 + 48 * lvl + (def.type === 'num' ? 6 : 0); o.indent = def.type === 'num' ? -30 : -24; }
      if (def.type === 'none' && rp.indent < 0 && !(p.marL == null && p.indent == null && false)) { o.marL = Math.max(0, (rp.marL || 0) + (rp.indent || 0)); o.indent = 0; }
      return o;
    };
  }
  function bulletOn(kind) { var s = state(); return kind === 'num' ? !!s.numbering : !!s.bullet; }
  function toggleBullets(kind, def) {
    if (def) { T.applyPara(bulletPatch(def), { label: kind === 'num' ? 'Numbering' : 'Bullets' }); return; }
    var on = bulletOn(kind);
    if (on) T.applyPara(bulletPatch({ type: 'none' }), { label: 'Bullets' });
    else T.applyPara(bulletPatch(kind === 'num' ? { type: 'num', numType: 'arabicPeriod' } : { type: 'char', char: '•', font: 'Arial' }), { label: kind === 'num' ? 'Numbering' : 'Bullets' });
  }
  function bulletPreview(b, num) {
    var lines = '';
    for (var i = 0; i < 3; i++) {
      var g = num ? (b.id === 'none' ? '' : T.formatNumber(b.id, i + 1)) : (b.char || '');
      lines += '<div style="display:flex;align-items:center;gap:4px;height:14px"><span style="width:18px;text-align:right;font:11px ' + (b.font ? "'" + b.font + "'," : '') + 'Arial">' + U.esc(g) + '</span><span style="flex:1;height:2px;background:#999"></span></div>';
    }
    return '<div style="width:64px;padding:4px">' + (b.id === 'none' ? '<div style="text-align:center;font:12px Arial;line-height:42px">None</div>' : lines) + '</div>';
  }
  function bulletMenu(num) {
    var list = num ? NUMBERS : BULLETS, s = state();
    return [{
      gallery: {
        columns: num ? 3 : 3, itemW: 72, itemH: 58,
        items: list.map(function (b) {
          var active = num ? (b.id === 'none' ? !s.numbering : s.numbering && s.bulletDef && s.bulletDef.numType === b.id) : (b.id === 'none' ? !s.bullet : s.bullet && s.bulletDef && s.bulletDef.char === b.char);
          return { id: b.id, label: b.label, html: bulletPreview(b, num), active: active, onClick: function () { SW.cmd.run(num ? 'format.numbering' : 'format.bullets', b.id === 'none' ? { type: 'none' } : num ? { type: 'num', numType: b.id } : { type: 'char', char: b.char, font: b.font }); } };
        })
      }
    }, { separator: true }, { label: 'Bullets and Numbering…', icon: num ? 'numbering' : 'bullets', cmd: 'format.bulletsDialog', args: { tab: num ? 'num' : 'bul' } }];
  }

  /* ---------- case ---------- */
  var CASES = { sentence: 'Sentence case.', lower: 'lowercase', upper: 'UPPERCASE', title: 'Capitalize Each Word', toggle: 'tOGGLE cASE' };
  function caseFn(kind) {
    return function (s, c) {
      if (kind === 'lower') return s.toLowerCase();
      if (kind === 'upper') return s.toUpperCase();
      if (kind === 'toggle') return s.split('').map(function (ch) { var u = ch.toUpperCase(); return ch === u ? ch.toLowerCase() : u; }).join('');
      if (kind === 'title') { var prev = c.prev || ' '; return s.split('').map(function (ch) { var o = /[\s\-(\["'“]/.test(prev) || prev === '\n' ? ch.toUpperCase() : ch.toLowerCase(); prev = ch; return o; }).join(''); }
      // sentence
      var p2 = c.prev, start = !p2 || p2 === '\n' || c.paraStart; var out = '', seenEnd = start;
      s.split('').forEach(function (ch) { if (seenEnd && /[A-Za-zÀ-ɏ]/.test(ch)) { out += ch.toUpperCase(); seenEnd = false; } else { out += /[A-Za-zÀ-ɏ]/.test(ch) ? ch.toLowerCase() : ch; if (/[.!?]/.test(ch)) seenEnd = true; } });
      return out;
    };
  }
  var caseCycle = 0;

  /* ---------- commands ---------- */
  var C = SW.cmd;
  function reg(id, def) { def.isEnabled = def.isEnabled || canFormat; C.register(id, def); }
  reg('format.font', { label: 'Font', icon: 'font', run: function (v) {
    if (!v) return; var name = typeof v === 'object' ? v.v : v, th = M.currentTheme();
    var ref = typeof v === 'object' && v.ref ? v.ref : name;
    T.applyRun({ font: ref === th.fonts.major && false ? '+mj' : ref }, { label: 'Font' });
  } });
  reg('format.size', { label: 'Font Size', run: function (v) { v = parseFloat(v); if (!v || isNaN(v)) return; T.applyRun({ sz: U.clamp(U.round(v * 2, 0) / 2, 1, 4000) }, { label: 'Font size' }); } });
  reg('format.fontGrow', { label: 'Increase Font Size', icon: 'font-grow', shortcut: ['Mod+Shift+.', 'Mod+]'], global: true, run: function () { T.applyRun({ sz: function (v) { return growSize(v, 1); } }, { label: 'Increase font size', noWord: false }); } });
  reg('format.fontShrink', { label: 'Decrease Font Size', icon: 'font-shrink', shortcut: ['Mod+Shift+,', 'Mod+['], global: true, run: function () { T.applyRun({ sz: function (v) { return growSize(v, -1); } }, { label: 'Decrease font size' }); } });
  function toggleRun(key, val, label) { return function () { var on = !!state()[label]; var p = {}; p[key] = on ? undefined : val; if (on) p[key] = key === 'u' ? 'none' : false; T.applyRun(p, { label: label.charAt(0).toUpperCase() + label.slice(1) }); }; }
  reg('format.bold', { label: 'Bold', icon: 'bold', shortcut: 'Mod+b', global: true, desc: 'Make your text bold.', run: toggleRun('b', true, 'bold'), isActive: function () { return !!state().bold; } });
  reg('format.italic', { label: 'Italic', icon: 'italic', shortcut: 'Mod+i', global: true, desc: 'Italicize your text.', run: toggleRun('i', true, 'italic'), isActive: function () { return !!state().italic; } });
  reg('format.underline', { label: 'Underline', icon: 'underline', shortcut: 'Mod+u', global: true, desc: 'Underline your text.', run: function (style) { if (typeof style === 'string') { T.applyRun({ u: style }, { label: 'Underline' }); return; } toggleRun('u', 'sng', 'underline')(); }, isActive: function () { return !!state().underline; } });
  reg('format.strike', { label: 'Strikethrough', icon: 'strikethrough', run: function (v) { if (v === 'dbl') { T.applyRun({ s: 'dblStrike' }, { label: 'Strikethrough' }); return; } toggleRun('s', true, 'strike')(); }, isActive: function () { return !!state().strike; } });
  reg('format.shadow', { label: 'Text Shadow', icon: 'shadow', desc: 'Add a shadow behind your text to make it stand out.', run: function () {
    var on = !!state().shadow;
    T.applyRun({ fx: function (cur) { var f = U.clone(cur || {}); if (on) delete f.shadow; else f.shadow = { color: '#000000', alpha: 0.6, blur: 2, dist: 2, angle: 45 }; return Object.keys(f).length ? f : undefined; } }, { label: 'Text shadow' });
  }, isActive: function () { return !!state().shadow; } });
  reg('format.spacing', { label: 'Character Spacing', icon: 'char-spacing', run: function (v) { v = parseFloat(v) || 0; T.applyRun({ spc: v ? v : undefined }, { label: 'Character spacing' }); } });
  reg('format.case', { label: 'Change Case', icon: 'change-case', shortcut: 'Shift+F3', global: true, run: function (kind) {
    if (!kind) { kind = ['upper', 'lower', 'title'][caseCycle++ % 3]; }
    T.mapText(caseFn(kind), 'Change case');
  } });
  reg('format.color', { label: 'Font Color', icon: 'font-color', desc: 'Change the color of your text.', run: function (c) { T.applyRun({ color: c == null ? { scheme: 'tx1' } : c }, { label: 'Font color' }); lastColor = c == null ? lastColor : c; } });
  reg('format.highlight', { label: 'Text Highlight Color', icon: 'highlight', desc: 'Make your text pop by highlighting it in a bright color.', run: function (c) { T.applyRun({ hl: c == null ? undefined : c }, { label: 'Highlight' }); if (c != null) lastHl = c; } });
  reg('format.clear', { label: 'Clear All Formatting', icon: 'clear-format', shortcut: 'Mod+Space', global: true, desc: 'Remove all formatting from the selection, leaving only the normal, unformatted text.', run: function () {
    var p = {}; ['b', 'i', 'u', 's', 'sz', 'color', 'font', 'hl', 'sup', 'sub', 'baseline', 'caps', 'spc', 'fx'].forEach(function (k) { p[k] = undefined; });
    T.applyRun(p, { label: 'Clear formatting' });
  } });
  reg('format.sup', { label: 'Superscript', icon: 'superscript', shortcut: 'Mod+Shift+=', global: true, run: function () { var on = !!state().sup; T.applyRun({ sup: on ? undefined : true, sub: undefined }, { label: 'Superscript' }); }, isActive: function () { return !!state().sup; } });
  reg('format.sub', { label: 'Subscript', icon: 'subscript', shortcut: 'Mod+=', global: true, run: function () { var on = !!state().sub; T.applyRun({ sub: on ? undefined : true, sup: undefined }, { label: 'Subscript' }); }, isActive: function () { return !!state().sub; } });
  reg('format.caps', { label: 'Small Caps / All Caps', run: function (v) { T.applyRun({ caps: v || undefined }, { label: 'Caps' }); } });
  var lastColor = '#C00000', lastHl = '#FFFF00';

  // paragraph
  reg('format.bullets', { label: 'Bullets', icon: 'bullets', desc: 'Create a bulleted list.', run: function (def) { toggleBullets('char', def && def.type ? def : null); }, isActive: function () { return !!state().bullet; } });
  reg('format.numbering', { label: 'Numbering', icon: 'numbering', desc: 'Create a numbered list.', run: function (def) { toggleBullets('num', def && def.type ? def : null); }, isActive: function () { return !!state().numbering; } });
  function lvlShift(d) { return function () { T.applyPara(function (p, rp) { var lvl = U.clamp((rp.lvl || 0) + d, 0, 8), o = { lvl: lvl }; if (p.marL != null || (!(p.lvl > 0) && rp.bullet && rp.bullet.type !== 'none' && !p.lvl && p.marL != null)) o.marL = Math.max(0, (p.marL || 0) + d * 48); return o; }, { label: d > 0 ? 'Increase list level' : 'Decrease list level' }); }; }
  reg('format.indentMore', { label: 'Increase List Level', icon: 'indent-more', shortcut: 'Alt+Shift+ArrowRight', global: true, run: lvlShift(1) });
  reg('format.indentLess', { label: 'Decrease List Level', icon: 'indent-less', shortcut: 'Alt+Shift+ArrowLeft', global: true, run: lvlShift(-1), isEnabled: function () { return canFormat() && (state().lvl > 0 || state().mixed.lvl); } });
  reg('format.lnSpc', { label: 'Line Spacing', icon: 'line-spacing', run: function (v) { if (v == null) return; var o = typeof v === 'object' ? v : { pct: Math.round(v * 100) }; T.applyPara({ lnSpc: o }, { label: 'Line spacing' }); } });
  reg('format.spcBef', { label: 'Spacing Before', run: function (v) { T.applyPara({ spcBef: { pts: +v || 0 } }, { label: 'Spacing before' }); } });
  reg('format.spcAft', { label: 'Spacing After', run: function (v) { T.applyPara({ spcAft: { pts: +v || 0 } }, { label: 'Spacing after' }); } });
  [['l', 'Align Left', 'align-left', 'Mod+l'], ['ctr', 'Center', 'align-center', 'Mod+e'], ['r', 'Align Right', 'align-right', 'Mod+r'], ['just', 'Justify', 'align-justify', 'Mod+j'], ['dist', 'Distributed', 'align-distribute', 'Mod+Shift+j']].forEach(function (a) {
    reg('format.align.' + a[0], { label: a[1], icon: a[2], shortcut: a[3], global: true, run: function () { T.applyPara({ algn: a[0] }, { label: a[1] }); }, isActive: function () { var s = state(); return !s.mixed.algn && (s.algn || 'l') === a[0] && s.hasText !== false; } });
  });
  reg('format.align', { label: 'Align Text', run: function (v) { if (v) T.applyPara({ algn: v }, { label: 'Align' }); } });
  reg('format.rtl', { label: 'Right-to-Left', icon: 'rtl', run: function () { var on = !!state().rtl; T.applyPara({ rtl: on ? undefined : true, algn: on ? 'l' : 'r' }, { label: 'Text direction' }); }, isActive: function () { return !!state().rtl; } });
  reg('format.ltr', { label: 'Left-to-Right', icon: 'ltr', run: function () { T.applyPara({ rtl: undefined, algn: 'l' }, { label: 'Text direction' }); }, isActive: function () { return !state().rtl; } });
  reg('format.columns', { label: 'Columns', icon: 'columns', run: function (n) { if (n && typeof n === 'object') { T.applyBody({ cols: n.cols, colGap: n.gap }, { label: 'Columns' }); return; } n = +n || 1; T.applyBody({ cols: n > 1 ? n : undefined, colGap: n > 1 ? 9.6 : undefined }, { label: 'Columns' }); } });
  reg('format.direction', { label: 'Text Direction', icon: 'text-direction', run: function (v) { T.applyBody({ vert: !v || v === 'horz' ? undefined : v }, { label: 'Text direction' }); } });
  reg('format.vertAlign', { label: 'Align Text', icon: 'valign-middle', run: function (v) { if (!v) return; T.applyBody({ anchor: v }, { label: 'Align text' }); } });
  reg('format.autofit', { label: 'AutoFit', icon: 'autofit', run: function (v) { T.applyBody({ autofit: v || 'none', fontScale: undefined, lnSpcReduction: undefined }, { label: 'AutoFit' }); } });
  reg('format.wrap', { label: 'Wrap text in shape', run: function () { var on = state().wrap !== false; T.applyBody({ wrap: on ? false : undefined }, { label: 'Wrap text' }); }, isActive: function () { return state().wrap !== false; } });

  // text box insertion tool (Insert ▸ Text Box, Home ▸ Drawing)
  C.register('text.textbox', { label: 'Text Box', icon: 'textbox', desc: 'Draw a text box anywhere.', run: function (o) {
    if (SW.editor && SW.editor.setTool && !(o && o.immediate)) { SW.editor.setTool({ kind: 'textbox', vertical: !!(o && o.vertical) }); return; }
    var deck = SW.store.deck(), el = M.newElement('textbox', { x: deck.size.w / 2 - 150, y: deck.size.h / 2 - 25, w: 300, h: 52 });
    SW.store.mutate('Insert text box', function () { SW.store.container().elements.push(el); });
    SW.store.select([el.id]);
    setTimeout(function () { T.beginEdit(el.id, {}); }, 30);
  }, isEnabled: function () { return !!SW.store.container(); } });
  C.register('text.verticalTextbox', { label: 'Vertical Text Box', icon: 'text-direction', run: function () {
    var deck = SW.store.deck(), el = M.newElement('textbox', { x: deck.size.w / 2 - 30, y: deck.size.h / 2 - 120, w: 60, h: 240, text: { vert: 'eaVert', autofit: 'none', anchor: 't', paras: [{ runs: [] }] } });
    SW.store.mutate('Insert vertical text box', function () { SW.store.container().elements.push(el); });
    SW.store.select([el.id]); setTimeout(function () { T.beginEdit(el.id, {}); }, 30);
  } });

  /* ---------- menus ---------- */
  function caseMenu() { return Object.keys(CASES).map(function (k) { return { label: CASES[k], cmd: 'format.case', args: k }; }); }
  function spacingMenu() {
    var s = state();
    return [['Very Tight', -3], ['Tight', -1.5], ['Normal', 0], ['Loose', 3], ['Very Loose', 6]].map(function (x) { return { label: x[0], checked: !s.mixed.spc && (s.spc || 0) === x[1], cmd: 'format.spacing', args: x[1] }; })
      .concat([{ separator: true }, { label: 'More Spacing…', cmd: 'format.fontDialog', args: { tab: 'spacing' } }]);
  }
  function lnSpcMenu() {
    var s = state(), cur = s.lnSpc && s.lnSpc.pct;
    return [1, 1.5, 2, 2.5, 3].map(function (v) { return { label: v.toFixed(1), checked: !s.mixed.lnSpc && cur === v * 100, cmd: 'format.lnSpc', args: v }; })
      .concat([{ separator: true }, { label: 'Line Spacing Options…', cmd: 'format.paragraphDialog' }]);
  }
  function columnsMenu() {
    var s = state();
    return [['One Column', 1], ['Two Columns', 2], ['Three Columns', 3]].map(function (x) { return { label: x[0], checked: (s.cols || 1) === x[1], cmd: 'format.columns', args: x[1] }; })
      .concat([{ separator: true }, { label: 'More Columns…', cmd: 'format.columnsDialog' }]);
  }
  function dirMenu() {
    var s = state();
    return [['Horizontal', 'horz'], ['Rotate all text 90°', 'vert'], ['Rotate all text 270°', 'vert270'], ['Stacked', 'wordArtVert']].map(function (x) { return { label: x[0], checked: (s.vert || 'horz') === x[1], cmd: 'format.direction', args: x[1] }; })
      .concat(SW.cmd.has('pane.formatShape') ? [{ separator: true }, { label: 'More Options…', cmd: 'pane.formatShape', args: { tab: 'text' } }] : []);
  }
  function valignMenu() {
    var s = state();
    return [['Top', 't', 'valign-top'], ['Middle', 'ctr', 'valign-middle'], ['Bottom', 'b', 'valign-bottom']].map(function (x) { return { label: x[0], icon: x[2], checked: (s.anchor || 't') === x[1], cmd: 'format.vertAlign', args: x[1] }; })
      .concat(SW.cmd.has('pane.formatShape') ? [{ separator: true }, { label: 'More Options…', cmd: 'pane.formatShape', args: { tab: 'text' } }] : []);
  }
  function underlineMenu() {
    return [['Single', 'sng'], ['Double', 'dbl'], ['Heavy', 'heavy'], ['Dotted', 'dotted'], ['Dashed', 'dash'], ['Wavy', 'wavy']].map(function (x) { return { label: x[0], cmd: 'format.underline', args: x[1], checked: state().uStyle === x[1] }; })
      .concat([{ separator: true }, { label: 'None', cmd: 'format.underline', args: 'none' }]);
  }
  F.menus = { caseMenu: caseMenu, spacingMenu: spacingMenu, lnSpcMenu: lnSpcMenu, columnsMenu: columnsMenu, dirMenu: dirMenu, valignMenu: valignMenu, bulletMenu: bulletMenu, underlineMenu: underlineMenu };

  /* ---------- icons ---------- */
  var I = SW.icons;
  if (!I.has('font-grow')) I.register('font-grow', '<path d="M3 19l5-13 5 13M5 14h6"/><path d="M15 9l3-3 3 3"/>');
  if (!I.has('font-shrink')) I.register('font-shrink', '<path d="M3 19l5-13 5 13M5 14h6"/><path d="M15 6l3 3 3-3"/>');

  /* ---------- ribbon ---------- */
  function sizeLabel(v) { return v == null ? '' : String(U.round(v, 1)); }
  SW.ribbon.addGroup('home', { id: 'font', label: 'Font', order: 30, launcher: 'format.fontDialog', controls: [
    { type: 'col', controls: [
      { type: 'row', controls: [
        { type: 'select', id: 'x-font', tooltip: 'Font', cmd: 'format.font', width: 132, fontPreview: true, editable: true, menuWidth: 220, options: fontOptions, get: function () { var s = state(); return s.mixed.font ? '' : s.font; } },
        { type: 'select', id: 'x-size', tooltip: 'Font Size', cmd: 'format.size', width: 52, numeric: true, editable: true, options: function () { return SIZES.map(function (v) { return { v: v, l: String(v) }; }); }, get: function () { var s = state(); return s.mixed.sz ? '' : (s.sz != null ? sizeLabel(s.sz) : ''); } },
        { type: 'button', id: 'x-grow', cmd: 'format.fontGrow', icon: 'font-grow', size: 'icon', tooltip: 'Increase Font Size' },
        { type: 'button', id: 'x-shrink', cmd: 'format.fontShrink', icon: 'font-shrink', size: 'icon', tooltip: 'Decrease Font Size' },
        { type: 'sep' },
        { type: 'button', id: 'x-clear', cmd: 'format.clear', icon: 'clear-format', size: 'icon', tooltip: 'Clear All Formatting' }
      ] },
      { type: 'row', controls: [
        { type: 'button', id: 'x-b', cmd: 'format.bold', icon: 'bold', size: 'icon', toggle: true, tooltip: 'Bold' },
        { type: 'button', id: 'x-i', cmd: 'format.italic', icon: 'italic', size: 'icon', toggle: true, tooltip: 'Italic' },
        { type: 'split', id: 'x-u', cmd: 'format.underline', icon: 'underline', size: 'icon', toggle: true, tooltip: 'Underline', menu: underlineMenu, active: function () { return !!state().underline; } },
        { type: 'button', id: 'x-s', cmd: 'format.strike', icon: 'strikethrough', size: 'icon', toggle: true, tooltip: 'Strikethrough' },
        { type: 'button', id: 'x-sh', cmd: 'format.shadow', icon: 'shadow', size: 'icon', toggle: true, tooltip: 'Text Shadow' },
        { type: 'menu', id: 'x-spc', icon: 'char-spacing', size: 'icon', tooltip: 'Character Spacing', menu: spacingMenu, disabled: function () { return !canFormat(); } },
        { type: 'menu', id: 'x-case', icon: 'change-case', size: 'icon', tooltip: 'Change Case', menu: caseMenu, disabled: function () { return !canFormat(); } },
        { type: 'sep' },
        { type: 'color', id: 'x-hl', cmd: 'format.highlight', icon: 'highlight', size: 'icon', tooltip: 'Text Highlight Color', none: 'No Color', get: function () { return lastHl; } },
        { type: 'color', id: 'x-color', cmd: 'format.color', icon: 'font-color', size: 'icon', tooltip: 'Font Color', automatic: 'Automatic', get: function () { return lastColor; } }
      ] }
    ] }
  ] });
  SW.ribbon.addGroup('home', { id: 'paragraph', label: 'Paragraph', order: 40, launcher: 'format.paragraphDialog', controls: [
    { type: 'col', controls: [
      { type: 'row', controls: [
        { type: 'split', id: 'x-bul', cmd: 'format.bullets', icon: 'bullets', size: 'icon', toggle: true, tooltip: 'Bullets', menu: function () { return bulletMenu(false); } },
        { type: 'split', id: 'x-num', cmd: 'format.numbering', icon: 'numbering', size: 'icon', toggle: true, tooltip: 'Numbering', menu: function () { return bulletMenu(true); } },
        { type: 'sep' },
        { type: 'button', id: 'x-indl', cmd: 'format.indentLess', icon: 'indent-less', size: 'icon', tooltip: 'Decrease List Level' },
        { type: 'button', id: 'x-indm', cmd: 'format.indentMore', icon: 'indent-more', size: 'icon', tooltip: 'Increase List Level' },
        { type: 'sep' },
        { type: 'menu', id: 'x-lnspc', icon: 'line-spacing', size: 'icon', tooltip: 'Line Spacing', menu: lnSpcMenu, disabled: function () { return !canFormat(); } }
      ] },
      { type: 'row', controls: [
        { type: 'button', id: 'x-al', cmd: 'format.align.l', icon: 'align-left', size: 'icon', toggle: true, tooltip: 'Align Left' },
        { type: 'button', id: 'x-ac', cmd: 'format.align.ctr', icon: 'align-center', size: 'icon', toggle: true, tooltip: 'Center' },
        { type: 'button', id: 'x-ar', cmd: 'format.align.r', icon: 'align-right', size: 'icon', toggle: true, tooltip: 'Align Right' },
        { type: 'button', id: 'x-aj', cmd: 'format.align.just', icon: 'align-justify', size: 'icon', toggle: true, tooltip: 'Justify' },
        { type: 'menu', id: 'x-cols', icon: 'columns', size: 'icon', tooltip: 'Add or Remove Columns', menu: columnsMenu, disabled: function () { return !canFormat(); } }
      ] }
    ] },
    { type: 'col', controls: [
      { type: 'menu', id: 'x-dir', icon: 'text-direction', label: 'Text Direction', size: 'small', menu: dirMenu, disabled: function () { return !canFormat(); } },
      { type: 'menu', id: 'x-valign', icon: 'valign-middle', label: 'Align Text', size: 'small', menu: valignMenu, disabled: function () { return !canFormat(); } },
      { type: 'button', id: 'x-smart', icon: 'convert-smartart', label: 'Convert to SmartArt', size: 'small', cmd: 'smartart.convert' }
    ] }
  ] });
  SW.ribbon.addGroup('home', { id: 'home-editing', label: 'Editing', order: 60, controls: [
    { type: 'button', id: 'x-find', cmd: 'edit.find', icon: 'search', label: 'Find', size: 'small', order: 10 },
    { type: 'split', id: 'x-replace', cmd: 'edit.replace', icon: 'swap', label: 'Replace', size: 'small', order: 20, menu: [{ label: 'Replace…', icon: 'swap', cmd: 'edit.replace' }, { label: 'Replace Fonts…', icon: 'font', cmd: 'edit.replaceFonts' }] }
  ] });
})();
