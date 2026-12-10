/* js/editor/wordart.js — OWNER: X agent. WordArt insertion gallery + Shape Format ▸ WordArt Styles (quick styles, Text Fill, Text Outline, Text Effects).
   Classic script (no modules). Attach to window.SW. See /SPEC.md. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model;
  var T = SW.text;
  function sc(k, mods) { return Object.assign({ scheme: k }, mods || {}); }

  /* 20 WordArt presets (PowerPoint's gallery, approximated): run props {color, fx:{fill, outline, shadow, glow, reflection}, b} */
  var PRESETS = [
    { name: 'Fill: Black, Text color 1; Shadow', r: { color: sc('tx1'), fx: { shadow: { color: '#000000', alpha: 0.4, blur: 3, dist: 2, angle: 45 } } } },
    { name: 'Fill: Blue, Accent color 1; Shadow', r: { color: sc('accent1'), fx: { shadow: { color: '#000000', alpha: 0.4, blur: 3, dist: 2, angle: 45 } } } },
    { name: 'Fill: Orange, Accent color 2; Outline: Orange', r: { color: sc('accent2'), fx: { outline: { color: sc('accent2'), w: 0.75 } } } },
    { name: 'Fill: White; Outline: Blue, Accent color 1; Glow', r: { color: sc('bg1'), fx: { outline: { color: sc('accent1'), w: 0.75 }, glow: { color: sc('accent1', { alpha: 0.4 }), radius: 5 } } } },
    { name: 'Fill: Gold, Accent color 4; Soft Bevel', r: { color: sc('accent4'), fx: { shadow: { color: '#000000', alpha: 0.35, blur: 2, dist: 1.5, angle: 90 } } } },
    { name: 'Gradient Fill: Gray', r: { fx: { fill: { type: 'gradient', angle: 90, stops: [{ pos: 0, color: '#A5A5A5' }, { pos: 1, color: '#3B3B3B' }] } } } },
    { name: 'Gradient Fill: Blue, Accent color 5; Reflection', r: { fx: { fill: { type: 'gradient', angle: 90, stops: [{ pos: 0, color: sc('accent5', { lumMod: 0.6, lumOff: 0.4 }) }, { pos: 1, color: sc('accent5', { lumMod: 0.75 }) }] }, reflection: { size: 0.4 } } } },
    { name: 'Fill: White; Outline: Orange, Accent color 2; Hard Shadow', r: { color: sc('bg1'), fx: { outline: { color: sc('accent2'), w: 1 }, shadow: { color: sc('accent2'), alpha: 1, blur: 0, dist: 3, angle: 45 } } } },
    { name: 'Fill: Blue, Accent color 1; Inner Shadow', r: { color: sc('accent1', { lumMod: 0.75 }), fx: { shadow: { color: '#000000', alpha: 0.5, blur: 1, dist: 1, angle: 225 } } } },
    { name: 'Fill: White; Outline: Black', r: { color: sc('bg1'), fx: { outline: { color: sc('tx1'), w: 1 } } } },
    { name: 'Fill: Green, Accent color 6; Glow', r: { color: sc('accent6', { lumMod: 0.75 }), fx: { glow: { color: sc('accent6', { alpha: 0.4 }), radius: 8 } } } },
    { name: 'Gradient Fill: Orange, Accent color 2', r: { fx: { fill: { type: 'gradient', angle: 90, stops: [{ pos: 0, color: sc('accent4') }, { pos: 1, color: sc('accent2', { lumMod: 0.75 }) }] } } } },
    { name: 'Fill: Black; Outline: White; Outer Shadow', r: { color: sc('tx1'), fx: { outline: { color: sc('bg1'), w: 1 }, shadow: { color: '#000000', alpha: 0.6, blur: 6, dist: 3, angle: 45 } } } },
    { name: 'Pattern-like: Blue gradient with glow', r: { fx: { fill: { type: 'gradient', angle: 0, stops: [{ pos: 0, color: sc('accent1') }, { pos: 0.5, color: sc('accent5') }, { pos: 1, color: sc('accent1', { lumMod: 0.5 }) }] }, glow: { color: sc('accent5', { alpha: 0.35 }), radius: 6 } } } },
    { name: 'Fill: Gray, Accent 3; Sharp Bevel', r: { color: sc('accent3', { lumMod: 0.5 }), fx: { shadow: { color: '#000000', alpha: 0.3, blur: 1, dist: 1, angle: 45 }, outline: { color: sc('accent3'), w: 0.5 } } } },
    { name: 'Gradient Fill: Gold, Accent 4; Outline', r: { fx: { fill: { type: 'gradient', angle: 90, stops: [{ pos: 0, color: '#FFE699' }, { pos: 0.5, color: sc('accent4') }, { pos: 1, color: '#BF8F00' }] }, outline: { color: '#7F6000', w: 0.5 } } } }
  ];
  function presetCell(p) {
    var d = document.createElement('div'); d.className = 'sw-wa-cell';
    var s = document.createElement('span'); s.textContent = 'A';
    s.style.cssText = T.runCss(Object.assign({ sz: 20, b: true, font: 'Calibri' }, p.r), { theme: M.currentTheme() }, 1);
    d.appendChild(s); return d;
  }
  function insertWordArt(i) {
    var p = PRESETS[i || 0] || PRESETS[0], deck = SW.store.deck(); if (!deck) return;
    if (T.isEditing()) T.endEdit(true);
    var sel = SW.store.selectedElements().filter(function (e) { return e.type === 'shape' && e.text && M.textOf(e.text).trim(); });
    if (sel.length) { applyStyle(i); return; }
    var w = 640, h = 110;
    var e = M.newElement('textbox', { name: 'WordArt', x: (deck.size.w - w) / 2, y: (deck.size.h - h) / 2, w: w, h: h, text: { wrap: false, autofit: 'shape', anchor: 't', paras: [{ algn: 'ctr', runs: [Object.assign({ t: 'Your text here', sz: 54 }, U.clone(p.r))] }] } });
    SW.store.mutate('Insert WordArt', function () { SW.store.container().elements.push(e); });
    SW.store.select([e.id]);
    setTimeout(function () { T.beginEdit(e.id, { selectAll: true }); }, 30);
  }
  function applyStyle(i) {
    var p = PRESETS[i]; if (!p) return;
    var patch = { color: p.r.color || undefined, fx: U.clone(p.r.fx) || undefined };
    T.applyRun(patch, { label: 'WordArt style' });
  }
  function fxPatch(key, val) { return { fx: function (cur) { var f = U.clone(cur || {}); if (val == null) delete f[key]; else f[key] = val; return Object.keys(f).length ? f : undefined; } }; }

  var C = SW.cmd;
  function canText() { return SW.textFormat ? SW.textFormat.canFormat() : true; }
  C.register('wordart.insert', { label: 'WordArt', icon: 'wordart', desc: 'Make your text stand out with an artistic flair.', run: function (i) { insertWordArt(typeof i === 'number' ? i : 0); }, isEnabled: function () { return !!SW.store.container(); } });
  C.register('wordart.style', { label: 'WordArt Quick Style', run: function (i) { applyStyle(+i || 0); }, isEnabled: canText });
  C.register('wordart.fill', { label: 'Text Fill', icon: 'text-fill', run: function (c) { T.applyRun({ color: c == null ? { scheme: 'tx1' } : c, fx: function (cur) { var f = U.clone(cur || {}); if (c === null && arguments.length) { } delete f.fill; return Object.keys(f).length ? f : undefined; } }, { label: 'Text fill' }); }, isEnabled: canText });
  C.register('wordart.noFill', { label: 'No Fill', run: function () { T.applyRun(fxPatch('fill', { type: 'none' }), { label: 'Text fill' }); }, isEnabled: canText });
  C.register('wordart.gradientFill', { label: 'Gradient Text Fill', run: function (g) { T.applyRun(fxPatch('fill', g), { label: 'Text fill' }); }, isEnabled: canText });
  C.register('wordart.outline', { label: 'Text Outline', icon: 'text-outline', run: function (c) { T.applyRun({ fx: function (cur) { var f = U.clone(cur || {}); if (c == null) delete f.outline; else f.outline = Object.assign({ w: 0.75 }, f.outline || {}, { color: c }); return Object.keys(f).length ? f : undefined; } }, { label: 'Text outline' }); }, isEnabled: canText });
  C.register('wordart.outlineWeight', { label: 'Outline Weight', run: function (w) { T.applyRun({ fx: function (cur) { var f = U.clone(cur || {}); f.outline = Object.assign({ color: { scheme: 'tx1' } }, f.outline || {}, { w: +w }); return f; } }, { label: 'Text outline' }); }, isEnabled: canText });
  C.register('wordart.shadow', { label: 'Text Shadow', run: function (v) { T.applyRun(fxPatch('shadow', v || null), { label: 'Text effects' }); }, isEnabled: canText });
  C.register('wordart.glow', { label: 'Text Glow', run: function (v) { T.applyRun(fxPatch('glow', v || null), { label: 'Text effects' }); }, isEnabled: canText });
  C.register('wordart.reflection', { label: 'Text Reflection', run: function (v) { T.applyRun(fxPatch('reflection', v || null), { label: 'Text effects' }); }, isEnabled: canText });
  C.register('format.textEffects', { label: 'Text Effects', icon: 'text-effects', run: function () { }, isEnabled: canText });

  /* ---------- effect menus ---------- */
  function effCell(r, label) {
    return { label: label, node: function () { var d = document.createElement('div'); d.className = 'sw-tfx-cell'; var s = document.createElement('span'); s.textContent = 'A'; s.style.cssText = T.runCss(Object.assign({ sz: 18, b: true, color: sc('accent1') }, r), { theme: M.currentTheme() }, 1); d.appendChild(s); return d; } };
  }
  function shadowItems() {
    var list = [['No Shadow', null]], dirs = [['Offset: Bottom Right', 45], ['Offset: Bottom', 90], ['Offset: Bottom Left', 135], ['Offset: Right', 0], ['Offset: Center', -1], ['Offset: Left', 180], ['Offset: Top Right', 315], ['Offset: Top', 270], ['Offset: Top Left', 225]];
    dirs.forEach(function (d) { list.push([d[0], { color: '#000000', alpha: 0.45, blur: d[1] < 0 ? 6 : 3, dist: d[1] < 0 ? 0 : 3, angle: d[1] < 0 ? 0 : d[1] }]); });
    return list.map(function (x) { var it = effCell(x[1] ? { fx: { shadow: x[1] } } : {}, x[0]); it.onClick = function () { SW.cmd.run('wordart.shadow', x[1]); }; return it; });
  }
  function glowItems() {
    var out = [Object.assign(effCell({}, 'No Glow'), { onClick: function () { SW.cmd.run('wordart.glow', null); } })];
    [5, 8, 11, 18].forEach(function (r) { ['accent1', 'accent2', 'accent4', 'accent6'].forEach(function (k) { var g = { color: sc(k, { alpha: 0.4 }), radius: r }; out.push(Object.assign(effCell({ fx: { glow: g } }, 'Glow: ' + r + ' point; ' + k), { onClick: function () { SW.cmd.run('wordart.glow', g); } })); }); });
    return out;
  }
  function reflItems() {
    return [['No Reflection', null], ['Tight Reflection: Touching', { size: 0.35, dist: 0 }], ['Half Reflection: Touching', { size: 0.5, dist: 0 }], ['Full Reflection: Touching', { size: 0.9, dist: 0 }], ['Half Reflection: 4 pt offset', { size: 0.5, dist: 4 }]]
      .map(function (x) { return Object.assign(effCell(x[1] ? { fx: { reflection: x[1] } } : {}, x[0]), { onClick: function () { SW.cmd.run('wordart.reflection', x[1]); } }); });
  }
  function effectsMenu() {
    return [
      { label: 'Shadow', icon: 'shadow', submenu: function () { return [{ gallery: { items: shadowItems(), columns: 5, itemW: 44, itemH: 44 } }]; } },
      { label: 'Reflection', icon: 'eye', submenu: function () { return [{ gallery: { items: reflItems(), columns: 5, itemW: 44, itemH: 44 } }]; } },
      { label: 'Glow', icon: 'sparkles', submenu: function () { return [{ gallery: { items: glowItems(), columns: 4, itemW: 44, itemH: 44 } }]; } }
    ];
  }
  function outlineMenuExtra() {
    return [{ label: 'Weight', submenu: [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6].map(function (w) { return { label: w + ' pt', cmd: 'wordart.outlineWeight', args: w }; }) }];
  }
  function fillMenuExtra() {
    var grads = [['Light Variation', [0.6, 0]], ['Dark Variation', [0, -0.5]]];
    return [{ label: 'No Fill', cmd: 'wordart.noFill' }, { label: 'Gradient', submenu: grads.map(function (g) { return { label: g[0], onClick: function () { var c = (SW.textFormat.state().color) || sc('accent1'); SW.cmd.run('wordart.gradientFill', { type: 'gradient', angle: 90, stops: [{ pos: 0, color: SW.color.lighten(c, g[1][0]) }, { pos: 1, color: g[1][1] ? SW.color.lighten(c, g[1][1]) : c }] }); } }; }) }];
  }
  var lastFill = sc('accent1'), lastOutline = sc('accent2');

  SW.ribbon.addGroup('insert', { id: 'insert-text', label: 'Text', order: 70, controls: [
    { type: 'menu', id: 'x-wordart', label: 'WordArt', icon: 'wordart', size: 'large', order: 30, menu: function () { return [{ gallery: { items: PRESETS.map(function (p, i) { return { id: i, label: p.name, node: function () { return presetCell(p); }, onClick: function () { SW.cmd.run('wordart.insert', i); } }; }), columns: 5, itemW: 44, itemH: 44 } }]; } }
  ] });
  SW.ribbon.addGroup('shapeformat', { id: 'shapeformat-wordart', label: 'WordArt Styles', order: 30, launcher: function () { SW.cmd.run('format.fontDialog'); }, controls: [
    { type: 'gallery', id: 'x-wa-gal', columns: 3, rows: 2, itemW: 32, itemH: 30, title: 'WordArt Styles', items: function () { return PRESETS.map(function (p, i) { return { id: i, label: p.name, node: function () { return presetCell(p); }, onClick: function () { SW.cmd.run('wordart.style', i); } }; }); }, disabled: function () { return !canText(); } },
    { type: 'col', controls: [
      { type: 'color', id: 'x-wa-fill', label: 'Text Fill', icon: 'text-fill', size: 'small', cmd: 'wordart.fill', get: function () { return lastFill; }, set: function (c) { if (c) lastFill = c; }, extra: fillMenuExtra },
      { type: 'color', id: 'x-wa-outline', label: 'Text Outline', icon: 'text-outline', size: 'small', cmd: 'wordart.outline', none: 'No Outline', get: function () { return lastOutline; }, set: function (c) { if (c) lastOutline = c; }, extra: outlineMenuExtra },
      { type: 'menu', id: 'x-wa-effects', label: 'Text Effects', icon: 'text-effects', size: 'small', menu: effectsMenu, disabled: function () { return !canText(); } }
    ] }
  ] });
  SW.wordart = { presets: PRESETS, insert: insertWordArt, applyStyle: applyStyle };
})();
