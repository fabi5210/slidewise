/* js/ui/styles-presets.js — OWNER: Q agent. Preset tables for shape styling (quick styles, shadow/reflection/glow/soft-edge/bevel/3-D
   presets, gradients, textures, patterns, dash/arrow lists) + helpers.  Classic script. Attach to window.SW.styles.

   Model extensions written by the Format pane (all optional, JSON-safe; renderers ignore what they don't understand):
     effects.shadow    {type:'outer'|'inner'|'perspective', color, alpha(opacity 0..1, default .4), blur(pt), dist(pt), angle(deg), scale(0..n, 1=100%)}
     effects.glow      {color, radius(pt), alpha(opacity 0..1, default .4)}
     effects.softEdge  pt
     effects.reflection{blur(pt), dist(pt), size(0..1), startAlpha, endAlpha}
     effects.bevel     {type, w(pt), h(pt)}                       (top bevel)
     effects.sp3d      {bevelBottom:{type,w,h}, depth:{color,size(pt)}, contour:{color,size(pt)}, material, lighting, lightAngle}
     effects.rot3d     {x,y,z,persp, keepTextFlat, dist(pt), preset}
   Gradient fill extras:  {fillTo:{l,t,r,b}} (focus rect for radial/rect/path, fractions 0..1)
   Colour transparency is stored in the colour itself ({scheme..., alpha} or 'rgba(...)') like everywhere else. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var S = SW.styles = SW.styles || {};

  function sc(scheme, mods) { return Object.assign({ scheme: scheme }, mods || {}); }
  function clone(o) { return U.clone(o); }
  S.sc = sc;

  /* ---------------------------------------------------------------- colour helpers (alpha / brightness) */
  /* alpha (opacity 0..1) of any colour value */
  S.colorOpacity = function (c) {
    if (c == null) return 1;
    if (typeof c === 'string') { var p = SW.color.parse(c); return p ? p.a : 1; }
    return c.alpha == null ? 1 : c.alpha;
  };
  /* return a copy of colour `c` with opacity a (0..1) */
  S.withOpacity = function (c, a) {
    a = U.clamp(a, 0, 1);
    if (c == null) c = '#000000';
    if (typeof c === 'string') {
      var p = SW.color.parse(c) || { r: 0, g: 0, b: 0 };
      if (a >= 0.9995) return SW.color.toHex(p);
      return 'rgba(' + Math.round(p.r) + ',' + Math.round(p.g) + ',' + Math.round(p.b) + ',' + U.round(a, 3) + ')';
    }
    var n = clone(c); if (a >= 0.9995) delete n.alpha; else n.alpha = U.round(a, 3); return n;
  };
  /* brightness −1..1 (lighter/darker), keeps theme-ness */
  S.withBrightness = function (c, b) { return SW.color.lighten(c == null ? '#000000' : c, U.clamp(b, -1, 1)); };

  /* ---------------------------------------------------------------- defaults for undefined fill/line */
  var LINE_PRST = /^(line|straightConnector|bentConnector|curvedConnector)/;
  S.isLineLike = function (el) { return !!el && el.type === 'shape' && (LINE_PRST.test(el.prst || '') || (el.custGeom && !el.custGeom.closed && el.openPath === true)); };
  S.defaultFill = function (el) {
    var d = SW.store && SW.store.state.deck && SW.store.state.deck.defaults;
    if (!el) return { type: 'none' };
    if (el.type === 'icon') return { type: 'solid', color: sc('accent1') };
    if (el.type !== 'shape') return { type: 'none' };
    if (el.textBox || el.placeholder || S.isLineLike(el)) return { type: 'none' };
    return d && d.shape && d.shape.fill ? clone(d.shape.fill) : { type: 'solid', color: sc('accent1') };
  };
  S.defaultLine = function (el) {
    var d = SW.store && SW.store.state.deck && SW.store.state.deck.defaults;
    if (!el) return { type: 'none' };
    if (el.type === 'image' || el.type === 'video' || el.type === 'chart' || el.type === 'table') return { type: 'none' };
    if (el.type === 'ink') return { type: 'solid', color: sc('tx1'), w: 2.25 };
    if (el.textBox || el.placeholder) return { type: 'none' };
    if (S.isLineLike(el)) return d && d.line && d.line.line ? clone(d.line.line) : { type: 'solid', color: sc('accent1'), w: 1.5 };
    return d && d.shape && d.shape.line ? clone(d.shape.line) : { type: 'solid', color: sc('accent1', { lumMod: 0.75 }), w: 1 };
  };
  S.effFill = function (el) { return el.fill !== undefined && el.fill !== null ? el.fill : S.defaultFill(el); };
  S.effLine = function (el) { return el.line !== undefined && el.line !== null ? el.line : S.defaultLine(el); };

  /* ---------------------------------------------------------------- Shape quick styles (6 families x 7 colours = 42) */
  var STYLE_COLS = ['dk1', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
  var STYLE_ROWS = ['Colored Outline', 'Colored Fill', 'Light 1 Outline, Colored Fill', 'Subtle Effect', 'Moderate Effect', 'Intense Effect'];
  function colName(k) { return k === 'dk1' ? 'Dark 1' : 'Accent ' + k.slice(6); }
  function lighter(k, v) { return k === 'dk1' ? sc(k, { lumMod: 1 - v, lumOff: v }) : sc(k, { lumMod: 1 - v, lumOff: v }); }
  function darker(k, v) { return sc(k, { lumMod: 1 - v }); }
  function shadowFx(dist, blur, alpha) { return { shadow: { type: 'outer', color: '#000000', alpha: alpha, blur: blur, dist: dist, angle: 45, scale: 1 } }; }
  function buildStyle(r, ci) {
    var k = STYLE_COLS[ci], c = sc(k), id = 'qs-' + (r + 1) + '-' + (ci + 1), o = { id: id, row: r, col: ci, name: STYLE_ROWS[r] + ' - ' + colName(k), fontColor: sc('lt1'), effects: null };
    var base = k === 'dk1' ? sc('dk1', { lumMod: 0.65, lumOff: 0.35 }) : c;
    if (r === 0) { o.fill = { type: 'solid', color: sc('lt1') }; o.line = { type: 'solid', color: c, w: 1 }; o.fontColor = sc('dk1'); }
    else if (r === 1) { o.fill = { type: 'solid', color: c }; o.line = { type: 'solid', color: k === 'dk1' ? sc('dk1', { lumMod: 0.75, lumOff: 0.25 }) : darker(k, 0.25), w: 1 }; }
    else if (r === 2) { o.fill = { type: 'solid', color: c }; o.line = { type: 'solid', color: sc('lt1'), w: 1 }; }
    else if (r === 3) {
      o.fill = { type: 'gradient', kind: 'linear', angle: 90, rotWithShape: true, stops: [{ pos: 0, color: lighter(k, 0.2) }, { pos: 1, color: k === 'dk1' ? sc('dk1', { lumMod: 0.75, lumOff: 0.25 }) : c }] };
      o.line = { type: 'solid', color: base, w: 1 };
    } else if (r === 4) {
      o.fill = { type: 'gradient', kind: 'linear', angle: 90, rotWithShape: true, stops: [{ pos: 0, color: lighter(k, 0.4) }, { pos: 0.5, color: base }, { pos: 1, color: darker(k, 0.2) }] };
      o.line = { type: 'solid', color: k === 'dk1' ? sc('dk1', { lumMod: 0.85, lumOff: 0.15 }) : darker(k, 0.25), w: 1 };
      o.effects = shadowFx(3, 4, 0.35);
    } else {
      o.fill = { type: 'gradient', kind: 'linear', angle: 90, rotWithShape: true, stops: [{ pos: 0, color: lighter(k, 0.25) }, { pos: 0.5, color: c }, { pos: 1, color: darker(k, 0.35) }] };
      o.line = { type: 'solid', color: k === 'dk1' ? sc('dk1', { lumMod: 0.85, lumOff: 0.15 }) : darker(k, 0.5), w: 1.5 };
      o.effects = { shadow: { type: 'outer', color: '#000000', alpha: 0.45, blur: 6, dist: 4, angle: 45, scale: 1 }, bevel: { type: 'circle', w: 3, h: 3 } };
    }
    return o;
  }
  var STYLES = null;
  S.shapeStyles = function () {
    if (!STYLES) { STYLES = []; for (var r = 0; r < 6; r++) for (var c = 0; c < 7; c++) STYLES.push(buildStyle(r, c)); }
    return STYLES;
  };
  S.styleRows = STYLE_ROWS;
  S.styleCols = STYLE_COLS.length;
  /* -> {id,name,fill,line,effects,fontColor} (deep copy) or null. theme (optional) lets the text colour be chosen by contrast */
  S.resolveShapeStyle = function (styleId, theme) {
    var st = S.shapeStyles().filter(function (s) { return s.id === styleId; })[0] || S.themeFills().filter(function (s) { return s.id === styleId; })[0];
    if (!st) return null;
    var out = clone(st);
    try {
      var f = out.fill, c = f && (f.type === 'solid' ? f.color : f.stops && f.stops[Math.floor(f.stops.length / 2)].color);
      if (c) out.fontColor = SW.color.luminance(c, theme) > 0.45 ? sc('dk1') : sc('lt1');
    } catch (e) { /* keep */ }
    return out;
  };
  /* "Other Theme Fills" (background styles 1-12) */
  var THEME_FILLS = null;
  S.themeFills = function () {
    if (!THEME_FILLS) {
      THEME_FILLS = [];
      var cols = ['lt1', 'lt2', 'dk2', 'dk1'], n = 0;
      for (var r = 0; r < 3; r++) for (var i = 0; i < 4; i++) {
        var k = cols[i], c = sc(k), dark = (k === 'dk1' || k === 'dk2'), f;
        if (r === 0) f = { type: 'solid', color: c };
        else if (r === 1) f = { type: 'gradient', kind: 'linear', angle: 90, rotWithShape: true, stops: [{ pos: 0, color: dark ? sc(k, { lumMod: 0.75, lumOff: 0.25 }) : sc(k, { lumMod: 0.95 }) }, { pos: 1, color: c }] };
        else f = { type: 'gradient', kind: 'radial', angle: 0, fillTo: { l: 0.5, t: 0.5, r: 0.5, b: 0.5 }, rotWithShape: true, stops: [{ pos: 0, color: dark ? sc(k, { lumMod: 0.6, lumOff: 0.4 }) : sc(k, { lumMod: 0.9 }) }, { pos: 1, color: dark ? sc(k, { lumMod: 0.75 }) : sc(k, { lumMod: 0.75 }) }] };
        n++;
        THEME_FILLS.push({ id: 'tf-' + n, name: 'Style ' + n, fill: f, line: { type: 'solid', color: sc(dark ? 'lt1' : 'dk1', { alpha: 0.3 }), w: 1 }, fontColor: dark ? sc('lt1') : sc('dk1'), effects: null });
      }
    }
    return THEME_FILLS;
  };

  /* ---------------------------------------------------------------- Shadow presets */
  var DIRS9 = [['Top Left', 225], ['Top', 270], ['Top Right', 315], ['Left', 180], ['Center', 0], ['Right', 0], ['Bottom Left', 135], ['Bottom', 90], ['Bottom Right', 45]];
  S.shadowPresets = function () {
    var outer = [], inner = [], persp = [];
    [['Bottom Right', 45], ['Bottom', 90], ['Bottom Left', 135], ['Right', 0], ['Center', 0], ['Left', 180], ['Top Right', 315], ['Top', 270], ['Top Left', 225]].forEach(function (d) {
      var center = d[0] === 'Center';
      outer.push({ id: 'out-' + d[0], name: 'Offset: ' + d[0], shadow: { type: 'outer', color: '#000000', alpha: 0.4, blur: center ? 8 : 4, dist: center ? 0 : 3, angle: d[1], scale: center ? 1.03 : 1 } });
    });
    [['Top Left', 45], ['Top', 90], ['Top Right', 135], ['Left', 0], ['Center', 0], ['Right', 180], ['Bottom Left', 315], ['Bottom', 270], ['Bottom Right', 225]].forEach(function (d) {
      var center = d[0] === 'Center';
      inner.push({ id: 'in-' + d[0], name: 'Inside: ' + d[0], shadow: { type: 'inner', color: '#000000', alpha: 0.5, blur: center ? 8 : 5, dist: center ? 0 : 3, angle: d[1], scale: 1 } });
    });
    [['Diagonal Upper Left', 225, 0.9], ['Diagonal Upper Right', 315, 0.9], ['Below', 90, 0.9], ['Diagonal Lower Left', 135, 0.9], ['Diagonal Lower Right', 45, 0.9], ['Above', 270, 0.9]].forEach(function (d) {
      persp.push({ id: 'pr-' + d[0], name: 'Perspective: ' + d[0], shadow: { type: 'perspective', color: '#000000', alpha: 0.35, blur: 4, dist: 15, angle: d[1], scale: d[2] } });
    });
    return { outer: outer, inner: inner, perspective: persp, all: outer.concat(inner, persp) };
  };
  S.shadowDefault = function () { return clone(S.shadowPresets().outer[0].shadow); };

  /* ---------------------------------------------------------------- Reflection presets */
  S.reflectionPresets = function () {
    var out = [];
    [['Tight', 0.35], ['Half', 0.55], ['Full', 0.9]].forEach(function (s) {
      [0, 4, 8].forEach(function (d) {
        out.push({ id: 'ref-' + s[0] + d, name: s[0] + ' Reflection, ' + (d ? d + ' pt offset' : 'touching'), reflection: { blur: 0.5, dist: d, size: s[1], startAlpha: 0.5, endAlpha: 0 } });
      });
    });
    return out;
  };
  /* ---------------------------------------------------------------- Glow presets  (4 sizes x 6 accents) */
  S.glowSizes = [5, 8, 11, 18];
  S.glowPresets = function () {
    var out = [];
    S.glowSizes.forEach(function (r) {
      for (var a = 1; a <= 6; a++) out.push({ id: 'glow-' + r + '-' + a, name: 'Glow: ' + r + ' point; Accent color ' + a, glow: { color: sc('accent' + a), radius: r, alpha: 0.4 }, accent: a, size: r });
    });
    return out;
  };
  S.softEdgeSizes = [0, 1, 2.5, 5, 10, 25, 50];
  S.softEdgePresets = function () { return S.softEdgeSizes.map(function (v) { return { id: 'soft-' + v, name: v ? 'Soft Edge ' + v + ' Point' : 'No Soft Edges', softEdge: v || undefined, size: v }; }); };

  /* ---------------------------------------------------------------- Bevel presets */
  S.bevelTypes = [
    { id: 'circle', name: 'Circle' }, { id: 'relaxedInset', name: 'Relaxed Inset' }, { id: 'cross', name: 'Cross' }, { id: 'coolSlant', name: 'Cool Slant' },
    { id: 'angle', name: 'Angle' }, { id: 'softRound', name: 'Soft Round' }, { id: 'convex', name: 'Convex' }, { id: 'slope', name: 'Slope' },
    { id: 'divot', name: 'Divot' }, { id: 'riblet', name: 'Riblet' }, { id: 'hardEdge', name: 'Hard Edge' }, { id: 'artDeco', name: 'Art Deco' }
  ];
  S.bevelPresets = function () { return S.bevelTypes.map(function (b) { return { id: 'bev-' + b.id, name: b.name, bevel: { type: b.id, w: 6, h: 6 } }; }); };
  S.materials = ['Matte', 'Plastic', 'Metal', 'Wireframe', 'Dark Edge', 'Flat', 'Soft Edge', 'Clear', 'Powder', 'Translucent Powder', 'Warm Matte', 'Soft Metal'];
  S.lightings = ['Neutral', 'Warm', 'Cool', 'Flat', 'Mix', 'Sunrise', 'Three Point', 'Balanced', 'Soft', 'Harsh', 'Flood', 'Contrasting', 'Morning', 'Sunset', 'Chilly', 'Freezing', 'Glow', 'Bright Room'];

  /* ---------------------------------------------------------------- 3-D rotation presets */
  S.rot3dPresets = function () {
    function p(group, name, x, y, z, persp) { return { id: '3d-' + group + '-' + name, group: group, name: group + ': ' + name, rot3d: { x: x, y: y, z: z, persp: persp || 0 } }; }
    return [
      p('Parallel', 'Isometric Left Down', 324, 345, 5, 0), p('Parallel', 'Isometric Right Up', 36, 15, 355, 0), p('Parallel', 'Isometric Top Up', 36, 314, 5, 0),
      p('Parallel', 'Isometric Bottom Down', 324, 45, 355, 0), p('Parallel', 'Off Axis 1 Left', 20, 315, 0, 0), p('Parallel', 'Off Axis 1 Right', 20, 45, 0, 0),
      p('Parallel', 'Off Axis 1 Top', 340, 0, 0, 0), p('Parallel', 'Off Axis 2 Left', 340, 315, 0, 0), p('Parallel', 'Off Axis 2 Right', 340, 45, 0, 0),
      p('Perspective', 'Heroic Extreme Left', 340, 20, 0, 80), p('Perspective', 'Heroic Extreme Right', 340, 340, 0, 80), p('Perspective', 'Relaxed', 335, 0, 0, 45),
      p('Perspective', 'Relaxed Moderately', 340, 345, 0, 45), p('Perspective', 'Above', 320, 0, 0, 60), p('Perspective', 'Below', 40, 0, 0, 60), p('Perspective', 'Front', 0, 0, 0, 45),
      p('Oblique', 'Top Left', 20, 330, 0, 0), p('Oblique', 'Top Right', 20, 30, 0, 0), p('Oblique', 'Bottom Left', 340, 330, 0, 0), p('Oblique', 'Bottom Right', 340, 30, 0, 0),
      p('Oblique', 'Top', 20, 0, 0, 0), p('Oblique', 'Bottom', 340, 0, 0, 0), p('Oblique', 'Left', 0, 330, 0, 0), p('Oblique', 'Right', 0, 30, 0, 0)
    ];
  };

  /* "Preset" effects (Shape Effects > Preset, 12) */
  S.effectPresets = function () {
    var sh = S.shadowPresets(), rf = S.reflectionPresets(), bv = S.bevelPresets();
    function off() { return clone(sh.outer[0].shadow); }
    return [
      { name: 'No 3-D', effects: {} },
      { name: 'Preset 1', effects: { shadow: off() } },
      { name: 'Preset 2', effects: { shadow: Object.assign(off(), { blur: 8, dist: 5, alpha: 0.35 }) } },
      { name: 'Preset 3', effects: { bevel: { type: 'circle', w: 6, h: 6 } } },
      { name: 'Preset 4', effects: { shadow: off(), bevel: { type: 'circle', w: 6, h: 6 } } },
      { name: 'Preset 5', effects: { reflection: clone(rf[0].reflection) } },
      { name: 'Preset 6', effects: { glow: { color: sc('accent1'), radius: 8, alpha: 0.4 } } },
      { name: 'Preset 7', effects: { softEdge: 5 } },
      { name: 'Preset 8', effects: { bevel: clone(bv[3].bevel), shadow: off() } },
      { name: 'Preset 9', effects: { rot3d: { x: 20, y: 330, z: 0, persp: 0 }, bevel: { type: 'angle', w: 6, h: 6 }, shadow: off() } },
      { name: 'Preset 10', effects: { reflection: clone(rf[4].reflection), shadow: off() } },
      { name: 'Preset 11', effects: { glow: { color: sc('accent2'), radius: 11, alpha: 0.4 }, bevel: { type: 'softRound', w: 6, h: 6 } } },
      { name: 'Preset 12', effects: { rot3d: { x: 36, y: 15, z: 355, persp: 0 }, bevel: { type: 'artDeco', w: 6, h: 6 }, shadow: Object.assign(off(), { blur: 6 }) } }
    ];
  };

  /* ---------------------------------------------------------------- Gradient presets */
  var LIN8 = [['Linear Diagonal - Top Left to Bottom Right', 45], ['Linear Diagonal - Top Right to Bottom Left', 135], ['Linear Down', 90], ['Linear Left', 180],
    ['Linear Right', 0], ['Linear Diagonal - Bottom Left to Top Right', 315], ['Linear Diagonal - Bottom Right to Top Left', 225], ['Linear Up', 270]];
  S.linearDirections = [['Linear Diagonal - Bottom Left to Top Right', 315], ['Linear Up', 270], ['Linear Diagonal - Bottom Right to Top Left', 225],
    ['Linear Left', 180], ['Linear Right', 0],
    ['Linear Diagonal - Top Left to Bottom Right', 45], ['Linear Down', 90], ['Linear Diagonal - Top Right to Bottom Left', 135]];
  S.radialDirections = [['From Center', { l: 0.5, t: 0.5, r: 0.5, b: 0.5 }], ['From Top Left Corner', { l: 0, t: 0, r: 1, b: 1 }], ['From Top Right Corner', { l: 1, t: 0, r: 0, b: 1 }],
    ['From Bottom Left Corner', { l: 0, t: 1, r: 1, b: 0 }], ['From Bottom Right Corner', { l: 1, t: 1, r: 0, b: 0 }]];
  /* Light / Dark variations for the Shape Fill > Gradient menu. accent: 1..6 (or null = 'tx1'->grey) */
  S.gradientVariations = function (accent, dark) {
    var k = accent ? 'accent' + accent : 'accent1';
    function mk(name, angle, kind) {
      var stops = dark
        ? [{ pos: 0, color: sc(k, { lumMod: 0.75 }) }, { pos: 1, color: sc(k, { lumMod: 0.5 }) }]
        : [{ pos: 0, color: sc(k, { lumMod: 0.4, lumOff: 0.6 }) }, { pos: 1, color: sc(k) }];
      var g = { type: 'gradient', kind: kind || 'linear', angle: angle, rotWithShape: true, stops: stops };
      if (kind === 'radial') g.fillTo = { l: 0.5, t: 0.5, r: 0.5, b: 0.5 };
      return { id: 'gv-' + (dark ? 'd' : 'l') + '-' + name, name: name, fill: g };
    }
    var out = [mk('Linear Diagonal - Top Left to Bottom Right', 45), mk('Linear Diagonal - Bottom Left to Top Right', 315), mk('Linear Diagonal - Top Right to Bottom Left', 135),
      mk('Linear Diagonal - Bottom Right to Top Left', 225), mk('Linear Up', 270), mk('Linear Down', 90), mk('Linear Left', 180), mk('Linear Right', 0), mk('From Center', 0, 'radial')];
    return out;
  };
  /* Preset gradients for the Format pane (3 rows x 6 accents + extras) */
  S.presetGradients = function () {
    var out = [];
    [['Light Gradient', 0.4, 0.6, 0.15, 0], ['Medium Gradient', 0.6, 0.4, 0, 0.25], ['Dark Gradient', 0.5, 0, 0, 0.5]].forEach(function (g, gi) {
      for (var a = 1; a <= 6; a++) {
        var k = 'accent' + a, stops;
        if (gi === 0) stops = [{ pos: 0, color: sc(k, { lumMod: 0.2, lumOff: 0.8 }) }, { pos: 0.5, color: sc(k, { lumMod: 0.4, lumOff: 0.6 }) }, { pos: 1, color: sc(k, { lumMod: 0.6, lumOff: 0.4 }) }];
        else if (gi === 1) stops = [{ pos: 0, color: sc(k, { lumMod: 0.6, lumOff: 0.4 }) }, { pos: 0.5, color: sc(k) }, { pos: 1, color: sc(k, { lumMod: 0.75 }) }];
        else stops = [{ pos: 0, color: sc(k, { lumMod: 0.75 }) }, { pos: 0.5, color: sc(k, { lumMod: 0.5 }) }, { pos: 1, color: sc(k, { lumMod: 0.25 }) }];
        out.push({ id: 'pg-' + gi + '-' + a, name: g[0] + ' - Accent ' + a, fill: { type: 'gradient', kind: 'linear', angle: 90, rotWithShape: true, stops: stops } });
      }
    });
    for (var a2 = 1; a2 <= 6; a2++) out.push({ id: 'pg-spot-' + a2, name: 'Radial Gradient - Accent ' + a2, fill: { type: 'gradient', kind: 'radial', angle: 0, fillTo: { l: 0.5, t: 0.5, r: 0.5, b: 0.5 }, rotWithShape: true, stops: [{ pos: 0, color: sc('accent' + a2, { lumMod: 0.4, lumOff: 0.6 }) }, { pos: 1, color: sc('accent' + a2, { lumMod: 0.75 }) }] } });
    return out;
  };
  /* CSS gradient string for a Fill (preview only; theme-resolved) */
  S.gradientCss = function (g, theme, angleOverride) {
    if (!g || !g.stops || !g.stops.length) return 'transparent';
    var stops = g.stops.slice().sort(function (a, b) { return a.pos - b.pos; }).map(function (s) { return SW.color.css(s.color, theme) + ' ' + Math.round(s.pos * 1000) / 10 + '%'; }).join(',');
    if (g.kind === 'radial' || g.kind === 'path') return 'radial-gradient(circle at center,' + stops + ')';
    if (g.kind === 'rect') return 'radial-gradient(ellipse at center,' + stops + ')';
    var ang = angleOverride != null ? angleOverride : (g.angle || 0);
    return 'linear-gradient(' + (ang + 90) + 'deg,' + stops + ')';
  };

  /* ---------------------------------------------------------------- Line lists */
  S.dashTypes = [{ v: 'solid', l: 'Solid' }, { v: 'sysDot', l: 'Round Dot' }, { v: 'sysDash', l: 'Square Dot' }, { v: 'dash', l: 'Dash' }, { v: 'dashDot', l: 'Dash Dot' }, { v: 'lgDash', l: 'Long Dash' }, { v: 'lgDashDot', l: 'Long Dash Dot' }, { v: 'lgDashDotDot', l: 'Long Dash Dot Dot' }];
  S.dashArray = function (v, w) {
    w = Math.max(1, w || 1);
    var m = { sysDot: [1, 1], sysDash: [3, 1], dash: [4, 3], dashDot: [4, 3, 1, 3], lgDash: [8, 3], lgDashDot: [8, 3, 1, 3], lgDashDotDot: [8, 3, 1, 3, 1, 3] }[v];
    return m ? m.map(function (n) { return n * w; }).join(',') : '';
  };
  S.compoundTypes = [{ v: 'sng', l: 'Single' }, { v: 'dbl', l: 'Double' }, { v: 'thickThin', l: 'Thick Thin' }, { v: 'thinThick', l: 'Thin Thick' }, { v: 'tri', l: 'Triple' }];
  S.capTypes = [{ v: 'flat', l: 'Flat' }, { v: 'round', l: 'Round' }, { v: 'square', l: 'Square' }];
  S.joinTypes = [{ v: 'round', l: 'Round' }, { v: 'bevel', l: 'Bevel' }, { v: 'miter', l: 'Miter' }];
  S.arrowTypes = [{ v: 'none', l: 'No Arrow' }, { v: 'triangle', l: 'Arrow' }, { v: 'stealth', l: 'Stealth Arrow' }, { v: 'diamond', l: 'Diamond Arrow' }, { v: 'oval', l: 'Oval Arrow' }, { v: 'arrow', l: 'Open Arrow' }];
  S.arrowSizes = (function () { var o = [], n = 0; ['sm', 'med', 'lg'].forEach(function (w) { ['sm', 'med', 'lg'].forEach(function (l) { n++; o.push({ v: w + '/' + l, w: w, len: l, l: 'Arrow R Size ' + n }); }); }); return o; })();
  S.weights = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];
  /* svg markup (string) previewing a line style: width w x h px */
  S.linePreviewSvg = function (opts, w, h, color) {
    w = w || 60; h = h || 12; opts = opts || {}; color = color || 'currentColor';
    var lw = Math.max(1, Math.min(h - 2, (opts.w || 1.5) * 96 / 72)), da = S.dashArray(opts.dash, lw), y = h / 2, parts = [];
    var comp = opts.compound || 'sng';
    var attrs = ' stroke="' + color + '" fill="none" stroke-linecap="' + (opts.cap === 'round' ? 'round' : opts.cap === 'square' ? 'square' : 'butt') + '"' + (da ? ' stroke-dasharray="' + da + '"' : '');
    if (comp === 'sng') parts.push('<line x1="2" y1="' + y + '" x2="' + (w - 2) + '" y2="' + y + '" stroke-width="' + lw + '"' + attrs + '/>');
    else {
      var t = Math.max(lw, 3), n = comp === 'tri' ? 3 : 2, th = comp === 'dbl' || comp === 'tri' ? [1, 1, 1] : comp === 'thickThin' ? [2, 1] : [1, 2];
      var sum = 0, i; var ws = []; for (i = 0; i < n; i++) { ws.push(th[i] * t / 3); sum += ws[i] * 2; }
      var yy = y - sum / 2 + ws[0] / 2; yy = y - (sum - ws[n - 1]) / 2 ; var cy = y - (ws.reduce(function (a, b) { return a + b; }, 0) * 2 - ws[n - 1]) / 2;
      for (i = 0; i < n; i++) { parts.push('<line x1="2" y1="' + cy + '" x2="' + (w - 2) + '" y2="' + cy + '" stroke-width="' + ws[i] + '"' + attrs + '/>'); cy += ws[i] * 2; }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + parts.join('') + '</svg>';
  };
  /* arrowhead preview svg */
  S.arrowPreviewSvg = function (type, end, w, h, size) {
    w = w || 56; h = h || 14; var y = h / 2, c = 'currentColor';
    var sw = { sm: 0.6, med: 1, lg: 1.5 }, ww = (sw[size && size.w] || 1) * 5, ll = (sw[size && size.len] || 1) * 5;
    var x0 = end === 'head' ? 4 : w - 4, dir = end === 'head' ? 1 : -1, body = '<line x1="' + (end === 'head' ? 4 : 2) + '" y1="' + y + '" x2="' + (end === 'head' ? w - 2 : w - 4) + '" y2="' + y + '" stroke="' + c + '" stroke-width="1.5"/>', head = '';
    if (type === 'triangle') head = '<path d="M' + x0 + ' ' + y + 'L' + (x0 + dir * ll * 1.4) + ' ' + (y - ww) + 'L' + (x0 + dir * ll * 1.4) + ' ' + (y + ww) + 'Z" fill="' + c + '"/>';
    else if (type === 'stealth') head = '<path d="M' + x0 + ' ' + y + 'L' + (x0 + dir * ll * 1.4) + ' ' + (y - ww) + 'L' + (x0 + dir * ll * 0.9) + ' ' + y + 'L' + (x0 + dir * ll * 1.4) + ' ' + (y + ww) + 'Z" fill="' + c + '"/>';
    else if (type === 'diamond') head = '<path d="M' + x0 + ' ' + y + 'L' + (x0 + dir * ll * 0.8) + ' ' + (y - ww) + 'L' + (x0 + dir * ll * 1.6) + ' ' + y + 'L' + (x0 + dir * ll * 0.8) + ' ' + (y + ww) + 'Z" fill="' + c + '"/>';
    else if (type === 'oval') head = '<ellipse cx="' + (x0 + dir * ll * 0.7) + '" cy="' + y + '" rx="' + ll * 0.7 + '" ry="' + ww * 0.8 + '" fill="' + c + '"/>';
    else if (type === 'arrow') head = '<path d="M' + (x0 + dir * ll * 1.4) + ' ' + (y - ww) + 'L' + x0 + ' ' + y + 'L' + (x0 + dir * ll * 1.4) + ' ' + (y + ww) + '" fill="none" stroke="' + c + '" stroke-width="1.5"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body + head + '</svg>';
  };

  /* ---------------------------------------------------------------- Pattern fills (48 UI patterns) */
  S.patterns = [
    ['pct5', '5%'], ['pct10', '10%'], ['pct20', '20%'], ['pct25', '25%'], ['pct30', '30%'], ['pct40', '40%'], ['pct50', '50%'], ['pct60', '60%'], ['pct70', '70%'], ['pct75', '75%'], ['pct80', '80%'], ['pct90', '90%'],
    ['ltDnDiag', 'Light downward diagonal'], ['ltUpDiag', 'Light upward diagonal'], ['dkDnDiag', 'Dark downward diagonal'], ['dkUpDiag', 'Dark upward diagonal'], ['wdDnDiag', 'Wide downward diagonal'], ['wdUpDiag', 'Wide upward diagonal'],
    ['ltVert', 'Light vertical'], ['ltHorz', 'Light horizontal'], ['narVert', 'Narrow vertical'], ['narHorz', 'Narrow horizontal'], ['dkVert', 'Dark vertical'], ['dkHorz', 'Dark horizontal'],
    ['dashDnDiag', 'Dashed downward diagonal'], ['dashUpDiag', 'Dashed upward diagonal'], ['dashHorz', 'Dashed horizontal'], ['dashVert', 'Dashed vertical'], ['smConfetti', 'Small confetti'], ['lgConfetti', 'Large confetti'],
    ['zigZag', 'Zig zag'], ['wave', 'Wave'], ['diagBrick', 'Diagonal brick'], ['horzBrick', 'Horizontal brick'], ['weave', 'Weave'], ['plaid', 'Plaid'],
    ['divot', 'Divot'], ['dotGrid', 'Dotted grid'], ['dotDmnd', 'Dotted diamond'], ['shingle', 'Shingle'], ['trellis', 'Trellis'], ['sphere', 'Sphere'],
    ['smGrid', 'Small grid'], ['lgGrid', 'Large grid'], ['smCheck', 'Small checker board'], ['lgCheck', 'Large checker board'], ['openDmnd', 'Outlined diamond'], ['solidDmnd', 'Solid diamond']
  ].map(function (p) { return { v: p[0], l: p[1] }; });
  /* 8x8 boolean bitmap for pattern -> array of 8 strings */
  var BAYER = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22], [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]];
  function patBit(name, x, y) {
    var m = /^pct(\d+)$/.exec(name);
    if (m) return BAYER[y][x] < (+m[1] / 100) * 64;
    switch (name) {
      case 'ltDnDiag': return (x - y + 8) % 4 === 0;
      case 'ltUpDiag': return (x + y) % 4 === 0;
      case 'dkDnDiag': return ((x - y + 8) % 4) < 2;
      case 'dkUpDiag': return ((x + y) % 4) < 2;
      case 'wdDnDiag': return ((x - y + 8) % 8) < 3;
      case 'wdUpDiag': return ((x + y) % 8) < 3;
      case 'ltVert': return x % 4 === 0;
      case 'ltHorz': return y % 4 === 0;
      case 'narVert': return x % 2 === 0;
      case 'narHorz': return y % 2 === 0;
      case 'dkVert': return x % 4 < 2;
      case 'dkHorz': return y % 4 < 2;
      case 'dashDnDiag': return ((x - y + 8) % 4 === 0) && ((x >> 1) % 2 === 0);
      case 'dashUpDiag': return ((x + y) % 4 === 0) && ((x >> 1) % 2 === 0);
      case 'dashHorz': return y % 4 === 0 && (x % 8) < 4;
      case 'dashVert': return x % 4 === 0 && (y % 8) < 4;
      case 'smConfetti': return [[0, 0], [4, 1], [2, 3], [6, 4], [1, 6], [5, 7]].some(function (p) { return p[0] === x && p[1] === y; });
      case 'lgConfetti': return [[0, 0], [1, 0], [4, 1], [5, 1], [2, 3], [3, 3], [6, 4], [7, 4], [0, 6], [1, 6]].some(function (p) { return p[0] === x && p[1] === y; });
      case 'zigZag': return y === (x < 4 ? x : 7 - x) || y === ((x < 4 ? x : 7 - x) + 4) % 8;
      case 'wave': return y === [1, 0, 0, 1, 2, 3, 3, 2][x] || y === [1, 0, 0, 1, 2, 3, 3, 2][x] + 4;
      case 'diagBrick': return (x + y) % 8 === 0 || (x - y + 8) % 8 === 4 || y === 0;
      case 'horzBrick': return y % 4 === 0 || (x + (y < 4 ? 0 : 4)) % 8 === 0;
      case 'weave': return ((x + y) % 4 === 0) || ((x - y + 8) % 8 === 2);
      case 'plaid': return (x % 8 < 2 && y % 2 === 0) || (y % 8 < 2 && x % 2 === 0) || (x % 8 > 3 && y % 8 > 3 && (x + y) % 2 === 0 && false);
      case 'divot': return [[1, 1], [2, 2], [5, 5], [6, 6]].some(function (p) { return p[0] === x && p[1] === y; });
      case 'dotGrid': return x % 4 === 0 && y % 4 === 0;
      case 'dotDmnd': return (x % 4 === 0 && y % 4 === 0) || (x % 4 === 2 && y % 4 === 2);
      case 'shingle': return (y % 4 === 0) || ((x + (y >> 2) * 4) % 8 === 3 && y % 4 !== 0 && false) || ((x - y + 8) % 8 === 0 && y % 4 < 3);
      case 'trellis': return (x + y) % 4 === 0 || (x - y + 8) % 4 === 0 && (x % 2 === 0);
      case 'sphere': return ((x - 3.5) * (x - 3.5) + (y - 3.5) * (y - 3.5)) < 9 && ((x - 3.5) * (x - 3.5) + (y - 3.5) * (y - 3.5)) > 2;
      case 'smGrid': return x % 4 === 0 || y % 4 === 0;
      case 'lgGrid': return x % 8 === 0 || y % 8 === 0;
      case 'smCheck': return ((x >> 1) + (y >> 1)) % 2 === 0;
      case 'lgCheck': return ((x >> 2) + (y >> 2)) % 2 === 0;
      case 'openDmnd': return Math.abs(x - 3.5) + Math.abs(y - 3.5) >= 3 && Math.abs(x - 3.5) + Math.abs(y - 3.5) < 4.5;
      case 'solidDmnd': return Math.abs(x - 3.5) + Math.abs(y - 3.5) < 3.2;
      case 'horz': return y % 4 === 0; case 'vert': return x % 4 === 0;
      case 'cross': return x % 4 === 0 || y % 4 === 0;
      case 'diagCross': return (x + y) % 4 === 0 || (x - y + 8) % 4 === 0;
      case 'upDiag': return (x + y) % 4 === 0; case 'dnDiag': return (x - y + 8) % 4 === 0;
    }
    return false;
  }
  S.patternBit = patBit;
  var patCache = {};
  /* -> data-URL of an 8x8 tile (css background-size 8px / use image-rendering: pixelated for previews) */
  S.patternTile = function (name, fg, bg, theme) {
    var f = SW.color.css(fg || '#000000', theme), b = SW.color.css(bg || '#ffffff', theme), key = name + f + b;
    if (patCache[key]) return patCache[key];
    var cv = document.createElement('canvas'); cv.width = cv.height = 8; var g = cv.getContext('2d');
    g.fillStyle = b; g.fillRect(0, 0, 8, 8); g.fillStyle = f;
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) if (patBit(name, x, y)) g.fillRect(x, y, 1, 1);
    return (patCache[key] = cv.toDataURL());
  };

  /* ---------------------------------------------------------------- Textures (procedural, cached) */
  function rng(seed) { var a = seed | 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var TS = 128;
  function tileNoise(seed, period) { // tileable value noise lattice
    var r = rng(seed), lat = []; for (var i = 0; i < period * period; i++) lat.push(r());
    function at(ix, iy) { return lat[((iy % period + period) % period) * period + ((ix % period + period) % period)]; }
    return function (x, y) { // x,y in 0..1 tile
      var fx = x * period, fy = y * period, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      var a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
      return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
    };
  }
  function fbm(seed, base) { var ns = [tileNoise(seed, base), tileNoise(seed + 1, base * 2), tileNoise(seed + 2, base * 4)]; return function (x, y) { return ns[0](x, y) * 0.55 + ns[1](x, y) * 0.3 + ns[2](x, y) * 0.15; }; }
  function mix(c, a) { return [c[0] * a, c[1] * a, c[2] * a]; }
  function mk(name, base, fn) { return { name: name, base: base, fn: fn }; }
  var TEX = [
    mk('Papyrus', [219, 190, 130], function (x, y, o) { var n = o.n1(x, y), f = Math.sin(y * Math.PI * 2 * 16 + o.n2(x, y) * 6) * 0.5 + 0.5; return 0.85 + n * 0.2 - f * 0.08 + (o.r() - 0.5) * 0.06; }),
    mk('Canvas', [214, 200, 172], function (x, y, o) { var a = Math.sin(x * Math.PI * 2 * 32), b = Math.sin(y * Math.PI * 2 * 32); return 0.9 + a * b * 0.06 + (a + b) * 0.03 + (o.r() - 0.5) * 0.06; }),
    mk('Denim', [64, 96, 150], function (x, y, o) { var d = Math.sin((x + y) * Math.PI * 2 * 48) * 0.5 + 0.5; return 0.85 + d * 0.15 + (o.n1(x, y) - 0.5) * 0.15 + (o.r() - 0.5) * 0.06; }),
    mk('Woven mat', [176, 140, 84], function (x, y, o) { var u = Math.floor(x * 8), v = Math.floor(y * 8), horiz = (u + v) % 2 === 0, t = horiz ? Math.sin(y * Math.PI * 2 * 64) : Math.sin(x * Math.PI * 2 * 64); return 0.85 + t * 0.1 + (horiz ? 0.05 : -0.05) + (o.r() - 0.5) * 0.05; }),
    mk('Water droplets', [150, 190, 225], function (x, y, o) { var v = 0.8, ds = o.drops, i; for (i = 0; i < ds.length; i++) { var d = ds[i], dx = Math.min(Math.abs(x - d[0]), 1 - Math.abs(x - d[0])), dy = Math.min(Math.abs(y - d[1]), 1 - Math.abs(y - d[1])), r = Math.sqrt(dx * dx + dy * dy); if (r < d[2]) { var t = r / d[2]; v = 0.7 + 0.5 * (1 - t) * (1 - t) + ((x - d[0]) * -1 + (y - d[1]) * -1 > 0 ? 0.12 : -0.08) * t; } } return v; }),
    mk('Paper bag', [196, 160, 112], function (x, y, o) { return 0.9 + (o.n1(x, y) - 0.5) * 0.3 + (o.n2(x, y) - 0.5) * 0.1 + (o.r() - 0.5) * 0.08; }),
    mk('Fish fossil', [170, 160, 140], function (x, y, o) { var cx = 0.5, cy = 0.5, d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)); var rib = Math.sin(d * Math.PI * 2 * 14) * 0.08 * (d < 0.4 ? 1 : 0); return 0.88 + (o.n1(x, y) - 0.5) * 0.2 + rib + (o.r() - 0.5) * 0.06; }),
    mk('Sand', [221, 200, 150], function (x, y, o) { return 0.92 + (o.r() - 0.5) * 0.18 + (o.n1(x, y) - 0.5) * 0.1; }),
    mk('Green marble', [60, 130, 90], function (x, y, o) { var t = Math.sin((x * 2 + o.n1(x, y) * 3) * Math.PI * 2) * 0.5 + 0.5; return 0.7 + Math.pow(t, 3) * 0.5 + (o.n2(x, y) - 0.5) * 0.1; }),
    mk('White marble', [236, 236, 236], function (x, y, o) { var t = Math.abs(Math.sin((y * 2 + o.n1(x, y) * 2.5) * Math.PI * 2)); return 0.96 - Math.pow(1 - t, 12) * 0.28 + (o.n2(x, y) - 0.5) * 0.06; }),
    mk('Brown marble', [150, 110, 80], function (x, y, o) { var t = Math.sin((x + y + o.n1(x, y) * 2) * Math.PI * 2 * 1) * 0.5 + 0.5; return 0.75 + Math.pow(t, 2) * 0.4 + (o.n2(x, y) - 0.5) * 0.12; }),
    mk('Granite', [150, 140, 140], function (x, y, o) { return 0.8 + (o.n2(x, y) - 0.5) * 0.3 + (o.r() > 0.9 ? 0.3 : 0) - (o.r() > 0.93 ? 0.35 : 0) + (o.r() - 0.5) * 0.15; }),
    mk('Newsprint', [214, 210, 200], function (x, y, o) { var l = Math.sin(y * Math.PI * 2 * 22) > 0.8 && o.n2(x * 4 % 1, y) > 0.35 ? -0.12 : 0; return 0.93 + l + (o.n1(x, y) - 0.5) * 0.1 + (o.r() - 0.5) * 0.05; }),
    mk('Recycled paper', [200, 196, 180], function (x, y, o) { return 0.92 + (o.n1(x, y) - 0.5) * 0.12 + (o.r() > 0.95 ? -0.2 : 0) + (o.r() - 0.5) * 0.05; }),
    mk('Parchment', [232, 213, 168], function (x, y, o) { var d = Math.min(x, y, 1 - x, 1 - y); return 0.9 + (o.n1(x, y) - 0.5) * 0.25 - (d < 0.1 ? (0.1 - d) * 0.4 : 0) + (o.r() - 0.5) * 0.03; }),
    mk('Stationery', [250, 246, 232], function (x, y, o) { return 0.97 + (o.n2(x, y) - 0.5) * 0.04 + (Math.sin(y * Math.PI * 2 * 8) > 0.985 ? -0.1 : 0) + (o.r() - 0.5) * 0.03; }),
    mk('Blue tissue paper', [170, 200, 235], function (x, y, o) { return 0.85 + Math.abs(o.n1(x, y) - 0.5) * 0.5 + (o.n2(x, y) - 0.5) * 0.2; }),
    mk('Pink tissue paper', [240, 190, 210], function (x, y, o) { return 0.88 + Math.abs(o.n1(x, y) - 0.5) * 0.5 + (o.n2(x, y) - 0.5) * 0.2; }),
    mk('Purple mesh', [130, 90, 170], function (x, y, o) { var a = Math.abs(Math.sin(x * Math.PI * 16)), b = Math.abs(Math.sin(y * Math.PI * 16)); return 0.55 + Math.min(a, b) * 0.6 + (o.r() - 0.5) * 0.05; }),
    mk('Bouquet', [200, 120, 150], function (x, y, o) { var v = 0.8 + (o.n1(x, y) - 0.5) * 0.3; var dx = Math.min(Math.abs(x - 0.25), 1 - Math.abs(x - 0.25)), dy = Math.abs(y - 0.3); var r = Math.sqrt(dx * dx + dy * dy); if (r < 0.2) v += Math.sin(Math.atan2(y - 0.3, x - 0.25) * 5) * 0.1 + (0.2 - r); var dx2 = Math.abs(x - 0.75), dy2 = Math.abs(y - 0.75), r2 = Math.sqrt(dx2 * dx2 + dy2 * dy2); if (r2 < 0.18) v += Math.sin(Math.atan2(y - 0.75, x - 0.75) * 6) * 0.1 + (0.18 - r2) * 1.2; return v; }),
    mk('Cork', [190, 140, 90], function (x, y, o) { return 0.82 + (o.n1(x, y) - 0.5) * 0.4 + (o.r() > 0.9 ? -0.25 : 0) + (o.r() - 0.5) * 0.12; }),
    mk('Walnut', [100, 66, 40], function (x, y, o) { var t = Math.sin((y * 6 + o.n1(x, y) * 3.5) * Math.PI * 2) * 0.5 + 0.5; return 0.7 + t * 0.35 + (o.n2(x, y) - 0.5) * 0.12 + (o.r() - 0.5) * 0.04; }),
    mk('Oak', [196, 150, 92], function (x, y, o) { var t = Math.sin((y * 8 + o.n1(x, y) * 3) * Math.PI * 2) * 0.5 + 0.5; return 0.82 + t * 0.2 + (o.n2(x, y) - 0.5) * 0.1 + (o.r() - 0.5) * 0.04; }),
    mk('Medium wood', [160, 100, 60], function (x, y, o) { var t = Math.sin((x * 5 + o.n1(x, y) * 4) * Math.PI * 2) * 0.5 + 0.5; return 0.75 + t * 0.3 + (o.n2(x, y) - 0.5) * 0.1 + (o.r() - 0.5) * 0.04; })
  ];
  S.textures = TEX.map(function (t) { return t.name; });
  var texUrl = {}, texRef = {};
  /* -> data URL (128x128 tileable PNG); synchronous, cached */
  S.textureDataUrl = function (name) {
    if (texUrl[name]) return texUrl[name];
    var t = TEX.filter(function (x) { return x.name === name; })[0]; if (!t) return '';
    var seed = 0; for (var i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) | 0;
    var cv = document.createElement('canvas'); cv.width = cv.height = TS; var g = cv.getContext('2d'), img = g.createImageData(TS, TS);
    var r = rng(seed ^ 0x5bd1e995), drops = [];
    for (i = 0; i < 9; i++) drops.push([r(), r(), 0.05 + r() * 0.06]);
    var o = { r: r, n1: fbm(seed, 4), n2: fbm(seed + 7, 8), drops: drops };
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var v = t.fn(x / TS, y / TS, o), c = mix(t.base, v), p = (y * TS + x) * 4;
      img.data[p] = U.clamp(c[0], 0, 255); img.data[p + 1] = U.clamp(c[1], 0, 255); img.data[p + 2] = U.clamp(c[2], 0, 255); img.data[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return (texUrl[name] = cv.toDataURL('image/png'));
  };
  /* -> Promise<'m:id'> (registered in SW.media once per texture; falls back to the data URL) */
  S.textureRef = function (name) {
    if (texRef[name]) return texRef[name];
    var url = S.textureDataUrl(name);
    if (!url) return Promise.resolve('');
    return (texRef[name] = (SW.media && SW.media.add ? SW.media.add(url, { name: name + '.png', mime: 'image/png' }).catch(function () { return url; }) : Promise.resolve(url)));
  };
  /* image fill for a texture (tiled). Async because the media registry is. */
  S.textureFill = function (name) {
    return S.textureRef(name).then(function (src) { return { type: 'image', src: src, mode: 'tile', scale: { x: 1, y: 1 }, offset: { l: 0, t: 0 }, texture: name }; });
  };

  /* ---------------------------------------------------------------- preview nodes (DOM) used by galleries */
  /* small swatch element showing a fill. */
  S.fillPreviewCss = function (fill, theme) {
    if (!fill || fill.type === 'none') return { background: 'transparent' };
    if (fill.type === 'solid') return { background: SW.color.css(fill.color, theme) };
    if (fill.type === 'gradient') return { background: S.gradientCss(fill, theme) };
    if (fill.type === 'pattern') return { 'background-image': 'url(' + S.patternTile(fill.pattern, fill.fg, fill.bg, theme) + ')', 'background-size': '8px 8px', 'image-rendering': 'pixelated' };
    if (fill.type === 'image') { var u = fill.src ? SW.media.url(fill.src) : ''; return { 'background-image': u ? 'url("' + u + '")' : '', 'background-size': fill.mode === 'tile' ? '32px 32px' : '100% 100%' }; }
    return {};
  };
  S.stylePreview = function (st, w, h, theme) {
    var d = document.createElement('div'); d.className = 'sw-qs-prev';
    var f = S.fillPreviewCss(st.fill, theme); Object.keys(f).forEach(function (k) { d.style.setProperty(k, f[k]); });
    var ln = st.line && st.line.type !== 'none' ? SW.color.css(st.line.color, theme) : 'transparent';
    d.style.border = Math.max(1, Math.min(3, (st.line && st.line.w) || 1)) + 'px solid ' + ln;
    if (st.effects && st.effects.shadow) d.style.boxShadow = '2px 2px 3px rgba(0,0,0,.35)';
    if (w) d.style.width = w + 'px'; if (h) d.style.height = h + 'px';
    return d;
  };

  /* ---------------------------------------------------------------- "Set as default" storage
     deck.defaults = { shape: Def|null, textBox: Def|null, line: Def|null }
     Def = { fill, line, effects, text:{anchor,insets,wrap,autofit,vert,cols,colGap}|undefined,
             run:{sz,b,i,u,color,font,...}|undefined, para:{algn,...}|undefined }
     Creators of new shapes (E/S agents) should call SW.styles.applyDefaults(el, 'shape'|'textBox'|'line') after SW.model.newElement. */
  S.applyDefaults = function (el, kind) {
    var d = SW.store && SW.store.state.deck && SW.store.state.deck.defaults, def = d && d[kind];
    if (!def || !el) return el;
    ['fill', 'line', 'effects'].forEach(function (k) { if (def[k] !== undefined && def[k] !== null) el[k] = clone(def[k]); });
    if (def.text) { el.text = el.text || { paras: [{ runs: [] }] }; Object.keys(def.text).forEach(function (k) { el.text[k] = clone(def.text[k]); }); }
    if (el.text && (def.run || def.para)) (el.text.paras || []).forEach(function (p) { if (def.para) Object.keys(def.para).forEach(function (k) { p[k] = clone(def.para[k]); }); if (def.run) Object.keys(def.run).forEach(function (k) { p[k] = clone(def.run[k]); }); });
    return el;
  };
  S.getDefaults = function (kind) { var d = SW.store && SW.store.state.deck && SW.store.state.deck.defaults; return d && d[kind] ? clone(d[kind]) : null; };
})();
