/* Slidewise core: document model factories, themes, masters/layouts, lookup helpers. OWNER: core (orchestrator).
   The authoritative description of the data model is /SPEC.md (section 3). Keep both in sync. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var M = SW.model = {};

  /* ---------------- slide sizes (px @96dpi) ---------------- */
  M.SIZES = {
    '16:9': { w: 1280, h: 720, label: 'Widescreen (16:9)' },        // 13.333 x 7.5 in
    '4:3': { w: 960, h: 720, label: 'Standard (4:3)' },             // 10 x 7.5 in
    '16:10': { w: 1152, h: 720, label: 'Widescreen (16:10)' },
    'letter': { w: 1056, h: 816, label: 'Letter Paper (8.5x11 in)' },
    'a4': { w: 1122.5, h: 793.7, label: 'A4 Paper (210x297 mm)' },
    'banner': { w: 768, h: 96, label: 'Banner' }
  };

  /* ---------------- themes ----------------
     A theme: { id, name, colors:{dk1,lt1,dk2,lt2,accent1..accent6,hlink,folHlink}, fonts:{major,minor} }
     The D agent adds many more into SW.model.themes (via SW.model.registerTheme). 'office' is always present. */
  M.themes = {};
  M.registerTheme = function (t) { M.themes[t.id] = t; return t; };
  M.registerTheme({
    id: 'office', name: 'Office Theme',
    colors: { dk1: '#000000', lt1: '#FFFFFF', dk2: '#44546A', lt2: '#E7E6E6', accent1: '#4472C4', accent2: '#ED7D31', accent3: '#A5A5A5', accent4: '#FFC000', accent5: '#5B9BD5', accent6: '#70AD47', hlink: '#0563C1', folHlink: '#954F72' },
    fonts: { major: 'Calibri Light', minor: 'Calibri' }
  });
  M.registerTheme({
    id: 'office2023', name: 'Office Theme (2023)',
    colors: { dk1: '#000000', lt1: '#FFFFFF', dk2: '#0E2841', lt2: '#E8E8E8', accent1: '#156082', accent2: '#E97132', accent3: '#196B24', accent4: '#0F9ED5', accent5: '#A02B93', accent6: '#4EA72E', hlink: '#467886', folHlink: '#96607D' },
    fonts: { major: 'Aptos Display', minor: 'Aptos' }
  });
  M.currentTheme = function () {
    var st = SW.store && SW.store.state; if (!st || !st.deck) return M.themes.office;
    return M.themeOf(st.deck, SW.store.container());
  };
  /* theme that applies to a slide/layout/master (container) */
  M.themeOf = function (deck, container) {
    var m = null;
    if (container) {
      if (container.layouts) m = container;
      else if (container.masterId) m = M.findMaster(deck, container.masterId);
      else if (container.layoutId) { var f = M.findLayout(deck, container.layoutId); m = f && f.master; }
    }
    m = m || (deck && deck.masters && deck.masters[0]);
    return (m && m.theme) || M.themes.office;
  };

  /* css font-family stack for a font name or theme-font ref ('+mj' major, '+mn' minor) */
  var FALLBACK = {
    'Calibri': "Calibri, Carlito, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    'Calibri Light': "'Calibri Light', Calibri, Carlito, 'Segoe UI Light', 'Helvetica Neue', Arial, sans-serif",
    'Aptos': "Aptos, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    'Aptos Display': "'Aptos Display', Aptos, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    'Arial': "Arial, Helvetica, sans-serif", 'Helvetica': "Helvetica, Arial, sans-serif",
    'Times New Roman': "'Times New Roman', Times, serif", 'Georgia': "Georgia, 'Times New Roman', serif",
    'Cambria': "Cambria, Georgia, 'Times New Roman', serif", 'Garamond': "Garamond, 'EB Garamond', Georgia, serif",
    'Courier New': "'Courier New', Courier, monospace", 'Consolas': "Consolas, Menlo, 'Courier New', monospace",
    'Verdana': "Verdana, Geneva, sans-serif", 'Tahoma': "Tahoma, Geneva, sans-serif", 'Trebuchet MS': "'Trebuchet MS', Helvetica, sans-serif",
    'Segoe UI': "'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif", 'Impact': "Impact, 'Arial Black', sans-serif",
    'Comic Sans MS': "'Comic Sans MS', 'Comic Sans', cursive", 'Palatino Linotype': "'Palatino Linotype', Palatino, 'Book Antiqua', serif",
    'Century Gothic': "'Century Gothic', 'Avant Garde', Futura, sans-serif", 'Franklin Gothic Medium': "'Franklin Gothic Medium', 'Arial Narrow', Arial, sans-serif",
    'Gill Sans MT': "'Gill Sans MT', 'Gill Sans', Calibri, sans-serif", 'Rockwell': "Rockwell, 'Courier Bold', serif", 'Constantia': "Constantia, Georgia, serif"
  };
  M.fontFamilies = FALLBACK;
  M.fontName = function (font, theme) {
    if (font === '+mj' || font === '+mj-lt') return (theme || M.currentTheme()).fonts.major;
    if (font === '+mn' || font === '+mn-lt' || !font) return (theme || M.currentTheme()).fonts.minor;
    return font;
  };
  M.cssFont = function (font, theme) {
    var n = M.fontName(font, theme);
    return FALLBACK[n] || ("'" + n.replace(/'/g, '') + "', system-ui, 'Helvetica Neue', Arial, sans-serif");
  };

  /* ---------------- default text styles (master level) ----------------
     Level object keys mirror a paragraph + run default: sz(pt), b, i, color, font, algn, marL(px), indent(px), bullet, lnSpc, spcBef, spcAft */
  function bodyLevels() {
    var szs = [28, 24, 20, 18, 18, 18, 18, 18, 18], out = [];
    for (var i = 0; i < 9; i++) {
      out.push({ sz: szs[i], color: { scheme: 'tx1' }, font: '+mn', algn: 'l', marL: 24 + 48 * i, indent: -24,
        bullet: { type: 'char', char: i % 3 === 1 ? '–' : i % 3 === 2 ? '•' : '•', font: 'Arial' },
        lnSpc: { pct: 90 }, spcBef: { pts: i === 0 ? 10 : 5 }, spcAft: { pts: 0 } });
    }
    return out;
  }
  function otherLevels() {
    var out = [];
    for (var i = 0; i < 9; i++) out.push({ sz: 18, color: { scheme: 'tx1' }, font: '+mn', algn: 'l', marL: 96 * i * 0.5, indent: 0, bullet: { type: 'none' } });
    return out;
  }
  M.defaultTextStyles = function () {
    return {
      title: [{ sz: 44, color: { scheme: 'tx1' }, font: '+mj', algn: 'l', marL: 0, indent: 0, bullet: { type: 'none' }, lnSpc: { pct: 90 }, spcBef: { pts: 0 } }],
      body: bodyLevels(),
      other: otherLevels()
    };
  };

  /* ---------------- master & layouts ---------------- */
  function ph(type, idx, x, y, w, h, extra) {
    var e = { id: U.uid('e'), type: 'shape', name: type, prst: 'rect', x: x, y: y, w: w, h: h, rot: 0, placeholder: { type: type, idx: idx || 0 },
      text: { paras: [{ runs: [] }] } };
    if (extra) U.merge(e, extra);
    return e;
  }
  M.makePlaceholder = ph;
  /* Layout definitions, expressed in the 1280x720 Office geometry and scaled to other sizes. */
  var LAYOUT_DEFS = [
    { name: 'Title Slide', type: 'title', els: [
      ['ctrTitle', 0, 160, 117.8, 960, 250.7, { text: { anchor: 'b', paras: [{ runs: [], algn: 'ctr', sz: 60 }] } }],
      ['subTitle', 1, 160, 378.2, 960, 173.8, { text: { anchor: 't', paras: [{ runs: [], algn: 'ctr', sz: 24, bullet: { type: 'none' }, marL: 0, indent: 0 }] } }] ] },
    { name: 'Title and Content', type: 'obj', els: [['title', 0, 88, 38.3, 1104, 139.2], ['obj', 1, 88, 191.7, 1104, 456.9]] },
    { name: 'Section Header', type: 'secHead', els: [
      ['title', 0, 87.3, 179.5, 1104, 299.5, { text: { anchor: 'b', paras: [{ runs: [], sz: 60 }] } }],
      ['body', 1, 87.3, 481.8, 1104, 157.5, { text: { anchor: 't', paras: [{ runs: [], sz: 24, bullet: { type: 'none' }, marL: 0, indent: 0, color: { scheme: 'tx1', tint: 0.75 } }] } }] ] },
    { name: 'Two Content', type: 'twoObj', els: [['title', 0, 88, 38.3, 1104, 139.2], ['obj', 1, 88, 191.7, 544, 456.9], ['obj', 2, 648, 191.7, 544, 456.9]] },
    { name: 'Comparison', type: 'twoTxTwoObj', els: [
      ['title', 0, 88.2, 38.3, 1104, 139.2],
      ['body', 1, 88.2, 176.5, 541.5, 86.5, { text: { anchor: 'b', paras: [{ runs: [], sz: 24, b: true, bullet: { type: 'none' }, marL: 0, indent: 0 }] } }],
      ['obj', 2, 88.2, 263, 541.5, 386.9],
      ['body', 3, 648, 176.5, 544.2, 86.5, { text: { anchor: 'b', paras: [{ runs: [], sz: 24, b: true, bullet: { type: 'none' }, marL: 0, indent: 0 }] } }],
      ['obj', 4, 648, 263, 544.2, 386.9] ] },
    { name: 'Title Only', type: 'titleOnly', els: [['title', 0, 88, 38.3, 1104, 139.2]] },
    { name: 'Blank', type: 'blank', els: [] },
    { name: 'Content with Caption', type: 'objTx', els: [
      ['title', 0, 88.2, 48, 412.9, 168, { text: { anchor: 'b', paras: [{ runs: [], sz: 32 }] } }],
      ['obj', 1, 544.2, 103.7, 648, 511.7],
      ['body', 2, 88.2, 216, 412.9, 400.2, { text: { anchor: 't', paras: [{ runs: [], sz: 16, bullet: { type: 'none' }, marL: 0, indent: 0 }] } }] ] },
    { name: 'Picture with Caption', type: 'picTx', els: [
      ['title', 0, 88.2, 48, 412.9, 168, { text: { anchor: 'b', paras: [{ runs: [], sz: 32 }] } }],
      ['pic', 1, 544.2, 103.7, 648, 511.7],
      ['body', 2, 88.2, 216, 412.9, 400.2, { text: { anchor: 't', paras: [{ runs: [], sz: 16, bullet: { type: 'none' }, marL: 0, indent: 0 }] } }] ] },
    { name: 'Title and Vertical Text', type: 'vertTx', els: [['title', 0, 88, 38.3, 1104, 139.2], ['body', 1, 88, 191.7, 1104, 456.9, { text: { vert: 'eaVert' } }]] },
    { name: 'Vertical Title and Text', type: 'vertTitleAndTx', els: [['title', 0, 916, 38.3, 276, 610.2, { text: { vert: 'eaVert' } }], ['body', 1, 88, 38.3, 812, 610.2, { text: { vert: 'eaVert' } }]] }
  ];
  M.LAYOUT_DEFS = LAYOUT_DEFS;

  function scaleEls(els, sx, sy) {
    els.forEach(function (e) { e.x *= sx; e.y *= sy; e.w *= sx; e.h *= sy; });
    return els;
  }
  M.newLayout = function (masterId, def, size) {
    var sx = (size ? size.w : 1280) / 1280, sy = (size ? size.h : 720) / 720;
    var els = def.els.map(function (d) { return ph(d[0], d[1], d[2], d[3], d[4], d[5], d[6]); });
    return { id: U.uid('lay'), masterId: masterId, name: def.name, type: def.type, showMasterShapes: true, background: null, elements: scaleEls(els, sx, sy) };
  };
  M.newMaster = function (size, theme) {
    size = size || M.SIZES['16:9']; theme = U.clone(theme || M.themes.office);
    var sx = size.w / 1280, sy = size.h / 720;
    var m = {
      id: U.uid('mas'), name: 'Office Theme', theme: theme,
      background: { type: 'solid', color: { scheme: 'bg1' } },
      textStyles: M.defaultTextStyles(),
      elements: scaleEls([
        ph('title', 0, 88, 38.3, 1104, 139.2, { text: { anchor: 'ctr', paras: [{ runs: [] }] } }),
        ph('body', 1, 88, 191.7, 1104, 456.9, { text: { paras: [{ runs: [] }] } }),
        ph('dt', 2, 88, 667.3, 288, 38.3, { text: { anchor: 'ctr', paras: [{ runs: [], algn: 'l', sz: 12, color: { scheme: 'tx1', tint: 0.75 }, bullet: { type: 'none' } }] } }),
        ph('ftr', 3, 424, 667.3, 432, 38.3, { text: { anchor: 'ctr', paras: [{ runs: [], algn: 'ctr', sz: 12, color: { scheme: 'tx1', tint: 0.75 }, bullet: { type: 'none' } }] } }),
        ph('sldNum', 4, 904, 667.3, 288, 38.3, { text: { anchor: 'ctr', paras: [{ runs: [], algn: 'r', sz: 12, color: { scheme: 'tx1', tint: 0.75 }, bullet: { type: 'none' } }] } })
      ], sx, sy),
      layouts: []
    };
    m.layouts = LAYOUT_DEFS.map(function (d) { return M.newLayout(m.id, d, size); });
    return m;
  };

  /* ---------------- deck / slide / element factories ---------------- */
  M.newDeck = function (opts) {
    opts = opts || {};
    var size = opts.size || M.SIZES['16:9'];
    var master = M.newMaster(size, opts.theme);
    var deck = {
      version: 1,
      meta: { title: 'Presentation1', author: '', subject: '', keywords: '', created: Date.now(), modified: Date.now() },
      size: { w: size.w, h: size.h, preset: opts.preset || '16:9', orientation: 'landscape' },
      masters: [master],
      slides: [],
      sections: [],
      customShows: [],
      showSettings: { type: 'speaker', loop: false, showWithoutNarration: false, showWithoutAnimation: false, useTimings: true, penColor: '#FF0000', laserColor: '#FF0000', slideRange: null, customShow: null, advance: 'manual' },
      guides: { h: [], v: [] },
      defaults: { shape: null, textBox: null, line: null },   // "Set as default" styles
      comments: [],                                            // unused; comments live on slides
      settings: { language: 'en-US', spellcheck: true, autosaveTitle: true }
    };
    if (!opts.empty) {
      var lay = master.layouts[0];
      var s = M.newSlide(deck, lay.id);
      deck.slides.push(s);
    }
    return deck;
  };

  /* a new slide from a layout: instantiates the layout's non-footer placeholders */
  M.newSlide = function (deck, layoutId, opts) {
    var f = M.findLayout(deck, layoutId) || { layout: deck.masters[0].layouts[1] || deck.masters[0].layouts[0] };
    var layout = f.layout;
    var els = [];
    (layout.elements || []).forEach(function (le) {
      if (!le.placeholder) return;
      var t = le.placeholder.type;
      if (t === 'dt' || t === 'ftr' || t === 'sldNum') return;
      els.push({ id: U.uid('e'), type: 'shape', name: le.name, prst: 'rect', placeholder: { type: t, idx: le.placeholder.idx }, text: { paras: [{ runs: [] }] } });
    });
    return Object.assign({
      id: U.uid('s'), layoutId: layout.id, name: '', background: null, elements: els,
      notes: { paras: [{ runs: [] }] }, transition: null, anims: [], comments: [], hidden: false, sectionId: null, followMaster: true, timing: null
    }, opts || {});
  };

  var ELEMENT_DEFAULTS = {
    shape: function () { return { prst: 'rect', fill: { type: 'solid', color: { scheme: 'accent1' } }, line: { type: 'solid', color: { scheme: 'accent1', lumMod: 0.75 }, w: 1 }, text: { anchor: 'ctr', paras: [{ runs: [], algn: 'ctr' }] } }; },
    textbox: function () { return { type: 'shape', prst: 'rect', textBox: true, fill: { type: 'none' }, line: { type: 'none' }, text: { anchor: 't', wrap: true, autofit: 'shape', paras: [{ runs: [] }] } }; },
    line: function () { return { prst: 'line', line: { type: 'solid', color: { scheme: 'accent1' }, w: 1.5 } }; },
    image: function () { return { src: '', crop: null, imageFx: null }; },
    table: function () { return {}; },
    chart: function () { return {}; },
    group: function () { return { children: [] }; },
    video: function () { return { src: '', poster: null, play: { auto: false, loop: false, volume: 1, controls: true } }; },
    audio: function () { return { src: '', play: { auto: false, loop: false, volume: 1, hideInShow: false } }; },
    smartart: function () { return {}; },
    icon: function () { return {}; },
    equation: function () { return {}; }
  };
  /* M.newElement('shape'|'textbox'|'line'|'image'|'table'|'chart'|'group'|'video'|'audio'|'smartart'|'icon'|'equation', props)
     'textbox' creates type:'shape' with textBox:true. props override defaults (deep merged). */
  M.newElement = function (kind, props) {
    var base = (ELEMENT_DEFAULTS[kind] || function () { return {}; })();
    var e = Object.assign({ id: U.uid('e'), type: kind === 'textbox' ? 'shape' : kind, name: '', x: 0, y: 0, w: 100, h: 100, rot: 0, flipH: false, flipV: false, locked: false, hidden: false, alt: '' }, base);
    if (props) U.merge(e, props);
    if (!e.name) e.name = (kind === 'textbox' ? 'TextBox' : kind.charAt(0).toUpperCase() + kind.slice(1)) + ' ' + (++M._nameCounter);
    return e;
  };
  M._nameCounter = 0;

  /* ---------------- lookups ---------------- */
  M.findMaster = function (deck, id) { return (deck.masters || []).filter(function (m) { return m.id === id; })[0] || null; };
  M.findLayout = function (deck, id) {
    for (var i = 0; i < deck.masters.length; i++) { var m = deck.masters[i]; for (var j = 0; j < m.layouts.length; j++) if (m.layouts[j].id === id) return { layout: m.layouts[j], master: m }; }
    return null;
  };
  M.findSlide = function (deck, id) { return (deck.slides || []).filter(function (s) { return s.id === id; })[0] || null; };
  M.slideIndex = function (deck, id) { for (var i = 0; i < deck.slides.length; i++) if (deck.slides[i].id === id) return i; return -1; };
  M.masterOfSlide = function (deck, slide) { var f = M.findLayout(deck, slide.layoutId); return f ? f.master : deck.masters[0]; };
  M.layoutOfSlide = function (deck, slide) { var f = M.findLayout(deck, slide.layoutId); return f ? f.layout : null; };
  /* containers: slide | layout | master  ->  kind string */
  M.kindOf = function (c) { return !c ? null : c.layouts ? 'master' : c.masterId ? 'layout' : 'slide'; };
  /* walk elements depth-first (groups' children included). fn(el, parentArray, container, parentGroup) ; return false to stop */
  M.walk = function (list, fn, container, parentGroup) {
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (fn(e, list, container, parentGroup) === false) return false;
      if (e.type === 'group' && e.children && M.walk(e.children, fn, container, e) === false) return false;
    }
    return true;
  };
  /* find an element anywhere in the deck -> {el, list (array containing it), container, group} | null */
  M.findElement = function (deck, id) {
    var hit = null;
    function scan(container) {
      M.walk(container.elements || [], function (e, list, c, g) { if (e.id === id) { hit = { el: e, list: list, container: container, group: g || null }; return false; } }, container);
      return !hit;
    }
    for (var i = 0; i < deck.slides.length && scan(deck.slides[i]); i++);
    if (hit) return hit;
    for (var m = 0; m < deck.masters.length; m++) { if (!scan(deck.masters[m])) return hit; for (var l = 0; l < deck.masters[m].layouts.length; l++) if (!scan(deck.masters[m].layouts[l])) return hit; }
    return hit;
  };

  /* ---------------- placeholder inheritance ----------------
     parent placeholder of a slide placeholder = matching layout placeholder; of a layout placeholder = matching master placeholder. */
  function phMatch(list, p) {
    if (!p) return null;
    var t = p.type, i;
    var same = function (a, b) { return a === b || (['title', 'ctrTitle'].indexOf(a) >= 0 && ['title', 'ctrTitle'].indexOf(b) >= 0); };
    for (i = 0; i < list.length; i++) if (list[i].placeholder && list[i].placeholder.idx === p.idx && same(list[i].placeholder.type, t)) return list[i];
    if (t === 'dt' || t === 'ftr' || t === 'sldNum' || t === 'title' || t === 'ctrTitle') {
      for (i = 0; i < list.length; i++) if (list[i].placeholder && same(list[i].placeholder.type, t)) return list[i];
    }
    for (i = 0; i < list.length; i++) if (list[i].placeholder && list[i].placeholder.idx === p.idx) return list[i];
    // body-ish fallbacks to the master body
    if (['body', 'obj', 'subTitle', 'pic', 'chart', 'tbl', 'media', 'dgm', 'clipArt'].indexOf(t) >= 0) {
      for (i = 0; i < list.length; i++) if (list[i].placeholder && list[i].placeholder.type === 'body') return list[i];
    }
    return null;
  }
  M.getPlaceholderParent = function (deck, container, el) {
    if (!el.placeholder) return null;
    var kind = M.kindOf(container);
    if (kind === 'slide') { var l = M.layoutOfSlide(deck, container); return l ? phMatch(l.elements, el.placeholder) : null; }
    if (kind === 'layout') { var m = M.findMaster(deck, container.masterId); return m ? phMatch(m.elements, el.placeholder) : null; }
    return null;
  };
  /* effective geometry {x,y,w,h,rot,flipH,flipV} following placeholder inheritance when the element has no own geometry */
  M.geom = function (deck, container, el) {
    var cur = el, guard = 0, c = container;
    while (cur && guard++ < 4) {
      if (cur.w != null && cur.h != null && cur.x != null && cur.y != null) return { x: cur.x, y: cur.y, w: cur.w, h: cur.h, rot: cur.rot || 0, flipH: !!cur.flipH, flipV: !!cur.flipV };
      var parent = M.getPlaceholderParent(deck, c, cur);
      if (!parent) break;
      c = M.kindOf(c) === 'slide' ? M.layoutOfSlide(deck, c) : M.findMaster(deck, c.masterId);
      cur = parent;
    }
    return { x: 0, y: 0, w: 100, h: 50, rot: 0, flipH: false, flipV: false };
  };
  /* give a placeholder element its own explicit geometry (called by the editor before the user moves/resizes it) */
  M.materializeGeom = function (deck, container, el) {
    if (el.x != null && el.w != null) return el;
    var g = M.geom(deck, container, el); el.x = g.x; el.y = g.y; el.w = g.w; el.h = g.h; if (el.rot == null) el.rot = g.rot; return el;
  };

  /* ---------------- misc helpers ---------------- */
  M.slideTitle = function (slide) {
    var t = (slide.elements || []).filter(function (e) { return e.placeholder && (e.placeholder.type === 'title' || e.placeholder.type === 'ctrTitle'); })[0];
    if (!t || !t.text) return '';
    return (t.text.paras || []).map(function (p) { return (p.runs || []).map(function (r) { return r.t || ''; }).join(''); }).join(' ').trim();
  };
  M.textOf = function (tb) { return tb ? (tb.paras || []).map(function (p) { return (p.runs || []).map(function (r) { return r.br ? '\n' : (r.t || ''); }).join(''); }).join('\n') : ''; };
  /* plain text -> TextBody (one paragraph per line) */
  M.textBodyFromString = function (str, para) {
    return { paras: String(str == null ? '' : str).split(/\r?\n/).map(function (l) { return Object.assign({ runs: l ? [{ t: l }] : [] }, para || {}); }) };
  };
  M.newSection = function (name) { return { id: U.uid('sec'), name: name || 'Untitled Section', collapsed: false }; };
  /* contiguous groups of slides by sectionId -> [{section|null, slides:[...]}] */
  M.sectionGroups = function (deck) {
    var out = [], cur = null;
    deck.slides.forEach(function (s) {
      var sec = s.sectionId ? (deck.sections.filter(function (x) { return x.id === s.sectionId; })[0] || null) : null;
      if (!cur || (cur.section ? cur.section.id : null) !== (sec ? sec.id : null)) { cur = { section: sec, slides: [] }; out.push(cur); }
      cur.slides.push(s);
    });
    return out;
  };
  /* Presentation-time helpers: is a slide hidden / its 1-based visible number */
  M.slideNumber = function (deck, slideId) { return M.slideIndex(deck, slideId) + 1; };
})();
