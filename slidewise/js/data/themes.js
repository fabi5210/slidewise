/* js/data/themes.js — OWNER: D agent. Theme catalog: colour/font/effect schemes, background styles, 18 themes with master art,
   and the master builder used by design-tab.js / templates.js.  Classic script (no modules). See /SPEC.md §3, §10.

   Public (SW.design):
     colorSchemes[]  {id,name,colors}           fontSchemes[]  {id,name,major,minor}
     effectSchemes[] {id,name,shape:{effects,line}}   bgStyles[] (12) {index,name,col,row}
     themeDefs[]     {id,name,category,colors,fonts,dark,variants[],spec}
     themeDef(id) / colorScheme(id) / fontScheme(id)
     buildMaster(defOrId, size, opts) -> Master   (opts: {variant, colors:'scheme id'|{..}, dark:bool, bgStyle:1..12, fonts:{major,minor}|schemeId})
     makeTheme(def, opts) -> Theme
   Every theme master carries `theme.themeId`, `theme.variant`, `theme.swapped` (dark colour mapping: dk1<->lt1, dk2<->lt2),
   `theme.colorScheme`, `theme.fontScheme`, `theme.effectScheme`. Decorative shapes carry `themeDecor:true`. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model;
  var D = SW.design = SW.design || {};

  /* =====================================================================
     DSL — colours, fills, shapes (all coordinates in the 1280x720 reference space; scaled by buildMaster)
     ===================================================================== */
  var MODS = { lm: 'lumMod', lo: 'lumOff', a: 'alpha', t: 'tint', sh: 'shade' };
  /* 'accent1' | 'accent1~lm.4~lo.6~a.5' | '#fff' | '#ffffff~a.3' | colour object */
  function C(s) {
    if (s && typeof s === 'object') return s;
    s = String(s);
    var p = s.split('~'), base = p[0], mods = {};
    p.slice(1).forEach(function (m) { var mm = /^([a-z]+)([\d.]+)$/.exec(m); if (mm && MODS[mm[1]]) mods[MODS[mm[1]]] = parseFloat(mm[2]); });
    if (base.charAt(0) === '#') {
      if (mods.alpha == null) return base;
      var o = SW.color.parse(base) || { r: 0, g: 0, b: 0 };
      return 'rgba(' + o.r + ',' + o.g + ',' + o.b + ',' + mods.alpha + ')';
    }
    var out = { scheme: base };
    Object.keys(mods).forEach(function (k) { out[k] = mods[k]; });
    return out;
  }
  function F(x) {
    if (x == null || x === 'none') return { type: 'none' };
    if (typeof x === 'string') return { type: 'solid', color: C(x) };
    return x;
  }
  function stopsOf(a) {
    var n = a.length;
    return a.map(function (s, i) { return Array.isArray(s) ? { pos: s[0], color: C(s[1]) } : { pos: n === 1 ? 0 : i / (n - 1), color: C(s) }; });
  }
  /* G(angle, c0, c1, ...) linear gradient (0 = left->right, 90 = top->bottom); each stop a colour or [pos, colour] */
  function G(angle) { return { type: 'gradient', kind: 'linear', angle: angle, stops: stopsOf([].slice.call(arguments, 1)), rotWithShape: true }; }
  function RG() { return { type: 'gradient', kind: 'radial', angle: 0, stops: stopsOf([].slice.call(arguments)), rotWithShape: true }; }
  /* tiled neutral SVG overlay (white/black with alpha so it works on any theme colour) */
  function TILE(w, h, inner, scale) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + inner + '</svg>';
    var f = { type: 'image', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), mode: 'tile' };
    if (scale) f.scale = { x: scale, y: scale };
    return f;
  }
  function SHD(blur, dist, alpha, angle) { return { shadow: { type: 'outer', color: 'rgba(0,0,0,' + (alpha == null ? 0.3 : alpha) + ')', blur: blur, dist: dist, angle: angle == null ? 90 : angle } }; }

  /* shape: S(prst, x, y, w, h, fill, {line:[colour,pt,dash], rot, flipH, flipV, adj:{}, fx, name, text:{t,sz,color,font,algn,anchor,b,i}, aspect:true}) */
  function S(prst, x, y, w, h, fill, o) {
    o = o || {};
    var e = { id: U.uid('e'), type: 'shape', name: o.name || 'Decor', prst: prst, x: x, y: y, w: w, h: h, rot: o.rot || 0, flipH: !!o.flipH, flipV: !!o.flipV,
      locked: false, hidden: false, alt: '', themeDecor: true, fill: F(fill),
      line: o.line ? { type: 'solid', color: C(o.line[0]), w: o.line[1], dash: o.line[2] || 'solid' } : { type: 'none' } };
    if (o.adj) e.adj = o.adj;
    if (o.fx) e.effects = o.fx;
    if (o.alpha != null) { e.effects = e.effects || {}; e.effects.opacity = o.alpha; }
    if (o.aspect || (prst === 'ellipse' && Math.abs(w - h) < 0.5)) e._aspect = true;
    if (o.text) {
      var t = o.text;
      e.text = { anchor: t.anchor || 'ctr', wrap: true, insets: t.insets || [0, 0, 0, 0], paras: [{ algn: t.algn || 'ctr', runs: [{ t: t.t, sz: t.sz || 18, b: t.b, i: t.i, color: C(t.color || 'tx1'), font: t.font || '+mj', caps: t.caps }] }] };
    }
    return e;
  }
  function R(x, y, w, h, fill, o) { return S('rect', x, y, w, h, fill, o); }
  function E(x, y, w, h, fill, o) { return S('ellipse', x, y, w, h, fill, o); }
  /* straight line between two points */
  function L(x1, y1, x2, y2, color, wpt, o) {
    o = o || {};
    var e = S('line', Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), 'none', { name: o.name || 'Decor line' });
    e.line = { type: 'solid', color: C(color), w: wpt || 1, dash: o.dash || 'solid' };
    if ((x2 - x1) * (y2 - y1) < 0) e.flipV = true;
    return e;
  }

  /* =====================================================================
     Colour schemes
     ===================================================================== */
  function hx(s) { return s.charAt(0) === '#' ? s.toUpperCase() : '#' + s.toUpperCase(); }
  function CS(name, dk2, lt2, acc, hl, fh, dk1, lt1) {
    var a = acc.split(/\s+/), c = { dk1: hx(dk1 || '000000'), lt1: hx(lt1 || 'FFFFFF'), dk2: hx(dk2), lt2: hx(lt2) };
    for (var i = 0; i < 6; i++) c['accent' + (i + 1)] = hx(a[i]);
    c.hlink = hx(hl); c.folHlink = hx(fh);
    return { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), name: name, colors: c };
  }
  D.colorSchemes = [
    CS('Office', '0E2841', 'E8E8E8', '156082 E97132 196B24 0F9ED5 A02B93 4EA72E', '467886', '96607D'),
    CS('Office 2013 - 2022', '44546A', 'E7E6E6', '4472C4 ED7D31 A5A5A5 FFC000 5B9BD5 70AD47', '0563C1', '954F72'),
    CS('Office 2007 - 2010', '1F497D', 'EEECE1', '4F81BD C0504D 9BBB59 8064A2 4BACC6 F79646', '0000FF', '800080'),
    CS('Grayscale', '3F3F3F', 'F2F2F2', 'DDDDDD B2B2B2 969696 808080 5F5F5F 4D4D4D', '5F5F5F', '919191'),
    CS('Blue Warm', '242852', 'ACCBF9', '4A66AC 629DD1 297FD5 7F8FA9 5AA2AE 9D90A0', '9454C3', '3EBBF0'),
    CS('Blue', '17406D', 'DBEFF9', '0F6FC6 009DD9 0BD0D9 10CF9B 7CCA62 A5C249', 'F49100', '85DFD0'),
    CS('Blue II', '335B74', 'DFE3E5', '1CADE4 2683C6 27CED7 42BA97 3E8853 62A39F', '6B9F25', 'B26B02'),
    CS('Blue Green', '373545', 'CEDBE6', '3494BA 58B6C0 75BDA7 7A8C8E 84ACB6 2683C6', '6B9F25', '9F6715'),
    CS('Green', '455F51', 'E3DED1', '549E39 8AB833 C0CF3A 029676 4AB5C4 0989B1', '6B9F25', 'BA6906'),
    CS('Green Yellow', '3C3C3C', 'EAEFD6', '99CB38 63A537 37A76F 44C1A3 4EB3CF 51C3F9', 'F6A21D', '9C6A6A'),
    CS('Yellow', '39302A', 'FEF9D8', 'FFCA08 F8931D CE8D3E EC7016 E64823 9C6A6A', '6B9F25', 'B26B02'),
    CS('Yellow Orange', '5A4A2C', 'EEE8D4', 'F09415 C1B56B 4BAF73 5AA6C0 D17DF9 FA7E5C', 'FF8119', '6B9F25'),
    CS('Orange', '637052', 'CCDDEA', 'F0A22E A5644E B58B80 C3986D A19574 C17529', '6B9F25', '9F6715'),
    CS('Orange Red', '505046', 'EBDDC3', 'D34817 9B2D1F A28E6A 956251 918485 855D5D', 'CC9900', '96A9A9'),
    CS('Red Orange', '505046', 'FFF39D', 'E84C22 FFBD47 B64926 FF8427 CC9900 B22600', 'FFC42F', 'F7B615'),
    CS('Red', '4E3B30', 'FBEEC9', 'A5300F D55816 E19825 B19C7D 7F5F52 B27D49', 'FF8119', 'B26B02'),
    CS('Red Violet', '454551', 'D8D9DC', 'E32D91 C830CC 4EA6DC 4775E7 8971E1 D54773', 'E2D700', 'CC9900'),
    CS('Violet', '632E62', 'EAE0EC', '92278F 9B57D3 755DD9 665EB8 45A5ED 5982DB', 'EB8803', '5F5F5F'),
    CS('Violet II', '632E62', 'E5C243', '8F5FE8 727CA3 9FB8CD D2DA7A FADA7A B88B6D', '5EAEFF', '99CA3C'),
    CS('Median', '775F55', 'EBDDC3', '94B6D2 DD8047 A5AB81 D8B25C 7BA79D 968C8C', '9454C3', '3EBBF0'),
    CS('Paper', '444D26', 'FEFAC9', 'A5B592 F3A447 E7BC29 D092A7 9C85C0 809EC2', 'CCCC00', '800080'),
    CS('Marquee', '5E5E5E', 'E4E4E4', '418AB3 A6B727 F69200 838383 FEC306 DF5327', '6B9F25', 'B26B02'),
    CS('Slipstream', '212121', 'D6E2F0', '4E67C8 5ECCF3 A7EA52 5DCEAF FF8021 F14124', '56C7AA', '59A8D1'),
    CS('Aspect', '323232', 'E3DED1', 'F07F09 9F2936 1B587C 4E8542 604878 C19859', '6B9F25', 'B26B02')
  ];
  D.colorScheme = function (id) {
    var l = D.colorSchemes;
    for (var i = 0; i < l.length; i++) if (l[i].id === id || l[i].name === id) return l[i];
    return null;
  };

  /* =====================================================================
     Font schemes  (installed fonts + fallbacks registered into SW.model.fontFamilies)
     ===================================================================== */
  function FS(major, minor, name) { return { id: (name || (major === minor ? major : major + '-' + minor)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), name: name || (major === minor ? major : major + '-' + minor), major: major, minor: minor }; }
  D.fontSchemes = [
    FS('Aptos Display', 'Aptos', 'Office'),
    FS('Calibri Light', 'Calibri', 'Office 2013 - 2022'),
    FS('Cambria', 'Calibri', 'Office 2007 - 2010'),
    FS('Calibri', 'Calibri'), FS('Arial', 'Arial'), FS('Arial Black', 'Arial'), FS('Arial Narrow', 'Arial'),
    FS('Corbel', 'Corbel'), FS('Candara', 'Candara'), FS('Cambria', 'Calibri'), FS('Constantia', 'Corbel'),
    FS('Franklin Gothic Medium', 'Franklin Gothic Book', 'Franklin Gothic'), FS('Century Gothic', 'Century Gothic'),
    FS('Georgia', 'Garamond'), FS('Garamond', 'Garamond'), FS('Gill Sans MT', 'Gill Sans MT'), FS('Impact', 'Arial'),
    FS('Lucida Sans', 'Lucida Sans'), FS('Rockwell', 'Rockwell'), FS('Tw Cen MT', 'Tw Cen MT'),
    FS('Tw Cen MT Condensed', 'Tw Cen MT'), FS('Verdana', 'Verdana'), FS('Trebuchet MS', 'Trebuchet MS'), FS('Segoe UI', 'Segoe UI'),
    FS('Century Schoolbook', 'Century Schoolbook'), FS('Times New Roman', 'Times New Roman'), FS('Georgia', 'Georgia'),
    FS('Palatino Linotype', 'Palatino Linotype'), FS('Tahoma', 'Tahoma'), FS('Baskerville Old Face', 'Calibri', 'Baskerville'), FS('Bookman Old Style', 'Gill Sans MT', 'Bookman')
  ];
  /* de-duplicate ids */
  (function () { var seen = {}; D.fontSchemes = D.fontSchemes.filter(function (f) { if (seen[f.id]) return false; seen[f.id] = 1; return true; }); })();
  D.fontScheme = function (id) {
    var l = D.fontSchemes;
    for (var i = 0; i < l.length; i++) if (l[i].id === id || l[i].name === id) return l[i];
    return null;
  };
  (function () {
    var FB = M.fontFamilies || {};
    var add = {
      'Corbel': "Corbel, Optima, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif", 'Candara': "Candara, Optima, 'Segoe UI', 'Helvetica Neue', sans-serif",
      'Arial Black': "'Arial Black', Impact, Arial, sans-serif", 'Arial Narrow': "'Arial Narrow', 'Helvetica Neue Condensed', Arial, sans-serif",
      'Franklin Gothic Book': "'Franklin Gothic Book', 'Libre Franklin', 'Helvetica Neue', Arial, sans-serif",
      'Lucida Sans': "'Lucida Sans', 'Lucida Grande', 'Lucida Sans Unicode', Verdana, sans-serif",
      'Tw Cen MT': "'Tw Cen MT', Futura, 'Century Gothic', 'Trebuchet MS', sans-serif",
      'Tw Cen MT Condensed': "'Tw Cen MT Condensed', 'Tw Cen MT', 'Arial Narrow', Futura, sans-serif",
      'Century Schoolbook': "'Century Schoolbook', 'New Century Schoolbook', Georgia, serif",
      'Baskerville Old Face': "'Baskerville Old Face', Baskerville, Georgia, serif", 'Bookman Old Style': "'Bookman Old Style', Bookman, Georgia, serif",
      'Century Gothic': "'Century Gothic', 'URW Gothic', Futura, Avenir, 'Trebuchet MS', sans-serif", 'Gill Sans MT': "'Gill Sans MT', 'Gill Sans', Optima, Calibri, sans-serif",
      'Garamond': "Garamond, 'EB Garamond', 'Adobe Garamond Pro', Baskerville, Georgia, serif", 'Constantia': "Constantia, Palatino, Georgia, serif",
      'Rockwell': "Rockwell, 'Rockwell Nova', 'Courier Bold', Georgia, serif", 'Cambria': "Cambria, Georgia, 'Times New Roman', serif",
      'Segoe UI Light': "'Segoe UI Light', 'Segoe UI', system-ui, 'Helvetica Neue', Arial, sans-serif", 'Trebuchet MS': "'Trebuchet MS', 'Lucida Grande', Helvetica, sans-serif"
    };
    Object.keys(add).forEach(function (k) { FB[k] = add[k]; });
  })();

  /* =====================================================================
     Background styles — 12 = 4 colours (Light 1, Light 2, Dark 2, Dark 1) x 3 fills (solid / subtle gradient / intense gradient)
     col 0,1 = normal colour mapping; col 2,3 = dark mapping (theme.swapped) -> bg2 = original Dark 2, bg1 = original Dark 1.
     ===================================================================== */
  D.bgStyles = [];
  (function () {
    var names = ['Light 1', 'Light 2', 'Dark 2', 'Dark 1'], kinds = ['Solid', 'Subtle gradient', 'Intense gradient'];
    for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) D.bgStyles.push({ index: r * 4 + c + 1, name: 'Style ' + (r * 4 + c + 1) + ' (' + names[c] + ', ' + kinds[r] + ')', col: c, row: r, dark: c >= 2 });
  })();
  /* fill for background style `idx` (1..12): scheme colours only (bg1/bg2), so it follows the theme */
  D.bgStyleFill = function (idx) {
    var s = D.bgStyles[idx - 1]; if (!s) return null;
    var base = (s.col === 0 || s.col === 3) ? 'bg1' : 'bg2', dark = s.dark;
    if (s.row === 0) return F(base);
    if (!dark) {
      if (s.row === 1) return G(90, base, base + '~lm.9');
      return RG(base + '~lm.99', base + '~lm.8');
    }
    if (s.row === 1) return G(90, base + '~lm.85~lo.15', base);
    return RG(base + '~lm.7~lo.3', base + '~lm.9~lo.1', base);
  };

  /* =====================================================================
     Effect schemes (approximated as default shape style presets + element effects)
     ===================================================================== */
  function SHFX(blur, dist, a, angle) { return { shadow: { type: 'outer', color: 'rgba(0,0,0,' + a + ')', blur: blur, dist: dist, angle: angle == null ? 90 : angle } }; }
  D.effectSchemes = [
    { id: 'office', name: 'Office', shape: { effects: null, lineW: 1 } },
    { id: 'office-2007', name: 'Office 2007 - 2010', shape: { effects: SHFX(4, 2, 0.35, 45), lineW: 1.5 } },
    { id: 'subtle', name: 'Subtle', shape: { effects: SHFX(3, 1.5, 0.22), lineW: 0.75 } },
    { id: 'moderate', name: 'Moderate', shape: { effects: SHFX(6, 3, 0.32), lineW: 1 } },
    { id: 'intense', name: 'Intense', shape: { effects: SHFX(10, 6, 0.45), lineW: 1.5, bevel: { type: 'circle', w: 3, h: 3 } } },
    { id: 'glossy', name: 'Glossy', shape: { effects: { shadow: SHFX(5, 3, 0.3).shadow, reflection: { blur: 1, dist: 0, size: 0.4, startAlpha: 0.35, endAlpha: 0 } }, lineW: 1 } },
    { id: 'floating', name: 'Floating', shape: { effects: { shadow: { type: 'outer', color: 'rgba(0,0,0,0.28)', blur: 14, dist: 12, angle: 90 } }, lineW: 0.75 } },
    { id: 'inset', name: 'Inset', shape: { effects: { shadow: { type: 'inner', color: 'rgba(0,0,0,0.4)', blur: 6, dist: 3, angle: 135 } }, lineW: 1 } },
    { id: 'glow', name: 'Neon Glow', shape: { effects: { glow: { color: 'rgba(255,255,255,0.6)', radius: 8 } }, lineW: 1 } }
  ];
  D.effectScheme = function (id) { var l = D.effectSchemes; for (var i = 0; i < l.length; i++) if (l[i].id === id || l[i].name === id) return l[i]; return null; };

  /* =====================================================================
     THEMES
     def: { id, name, category, colors:'scheme name'|{...}, fonts:[major,minor], dark?:bool, vars:[...], spec(c) }
     spec(c) -> { bg, decor:[], title:{...}, body:{...}, foot:{...}, layouts:{ title:{bg,hideMaster,decor,ph:{ctrTitle,subTitle}}, secHead:{...}, ... } }
     ===================================================================== */
  D.themeDefs = [];
  function def(o) { o.category = o.category || 'Built-in'; D.themeDefs.push(o); return o; }
  D._dsl = { C: C, F: F, G: G, RG: RG, TILE: TILE, SHD: SHD, S: S, R: R, E: E, L: L, CS: CS, def: def };

  def({ id: 'office', name: 'Office Theme', colors: 'Office 2013 - 2022', fonts: ['Calibri Light', 'Calibri'], vars: ['Blue Warm', 'dark', 'Green+dark'] });
  def({ id: 'office2023', name: 'Office Theme (2023)', colors: 'Office', fonts: ['Aptos Display', 'Aptos'], vars: ['Blue', 'dark', 'Violet+dark'] });

  def({ id: 'facet', name: 'Facet', colors: 'Green', fonts: ['Trebuchet MS', 'Trebuchet MS'], vars: ['Blue', 'Orange Red', 'dark'], spec: function () {
    return {
      decor: [S('rtTriangle', 0, 0, 150, 720, 'accent1', { flipV: true, alpha: 0.85 }), S('rtTriangle', 0, 360, 80, 360, 'accent2'), S('parallelogram', 1130, 0, 190, 90, 'accent1~a.25')],
      title: { x: 170, y: 45, w: 1000, h: 130, color: 'accent1~lm.75', sz: 40 }, body: { x: 170, y: 195, w: 1000, h: 450, bulletColor: 'accent1', bullets: ['▸'] }, foot: { x: 170, w: 940 },
      layouts: { title: { ph: { ctrTitle: { x: 190, y: 150, w: 940, h: 250, algn: 'r', color: 'accent1' }, subTitle: { x: 190, y: 410, w: 940, h: 110, algn: 'r' } } } }
    };
  } });

  def({ id: 'integral', name: 'Integral', colors: 'Blue II', fonts: ['Tw Cen MT Condensed', 'Tw Cen MT'], vars: ['Red Orange', 'Green', 'dark'], spec: function () {
    return {
      decor: [R(0, 0, 36, 720, 'accent1'), L(88, 176, 1192, 176, 'accent1', 1.5)],
      title: { color: 'tx2', sz: 48, caps: 'all', anchor: 'b' }, body: { x: 88, y: 200, w: 1104, h: 450, bulletColor: 'accent1', bullets: ['▪'] },
      layouts: { title: { bg: 'accent1', hideMaster: true, decor: [R(0, 480, 1280, 240, 'bg1'), L(640, 530, 640, 660, 'accent1', 2)], ph: { ctrTitle: { x: 60, y: 500, w: 550, h: 190, algn: 'r', anchor: 'ctr', sz: 54, color: 'tx1' }, subTitle: { x: 670, y: 500, w: 540, h: 190, algn: 'l', anchor: 'ctr' } } },
        secHead: { bg: 'accent1~lm.2~lo.8' } }
    };
  } });

  def({ id: 'ion', name: 'Ion', colors: 'Red Violet', fonts: ['Century Gothic', 'Century Gothic'], dark: true, vars: ['Blue', 'Green', 'light'], spec: function () {
    return {
      bg: RG('bg1~lm.8~lo.2', 'bg1'),
      decor: [R(1110, 0, 50, 90, 'accent1'), E(-200, 520, 520, 520, 'accent1~a.12')],
      title: { sz: 40, color: 'tx1' }, body: { bulletColor: 'accent1', bullets: ['▶'] },
      layouts: { title: { decor: [R(1110, 0, 50, 140, 'accent1'), E(760, -260, 760, 760, 'accent1~a.18'), E(920, -100, 440, 440, 'accent2~a.16')], hideMaster: true, ph: { ctrTitle: { x: 100, y: 180, w: 900, h: 230, algn: 'l' }, subTitle: { x: 100, y: 430, w: 900, h: 110, algn: 'l', color: 'accent1' } } } }
    };
  } });

  def({ id: 'retrospect', name: 'Retrospect', colors: 'Orange', fonts: ['Calibri Light', 'Calibri'], vars: ['Blue Warm', 'Green', 'dark'], spec: function () {
    return {
      decor: [R(0, 655, 1280, 65, 'accent2'), R(0, 645, 1280, 10, 'accent1'), L(100, 170, 1180, 170, 'tx1~a.35', 0.75)],
      title: { color: 'tx1~lm.75~lo.25', sz: 48, anchor: 'b' }, body: { y: 195, h: 430, bulletColor: 'accent1' }, foot: { color: '#FFFFFF' },
      layouts: { title: { ph: { ctrTitle: { x: 100, y: 90, w: 1080, h: 320, algn: 'l', anchor: 'b', sz: 72 }, subTitle: { x: 100, y: 440, w: 1080, h: 120, algn: 'l', caps: 'all' } }, decor: [L(110, 425, 1170, 425, 'tx1~a.35', 0.75)] } }
    };
  } });

  def({ id: 'slice', name: 'Slice', colors: 'Blue', fonts: ['Century Gothic', 'Century Gothic'], dark: true, vars: ['Red Orange', 'Violet', 'light'], spec: function () {
    return {
      bg: G(90, 'accent1~lm.5', 'accent1~lm.25'),
      decor: [S('triangle', 1050, 470, 330, 250, 'accent2~a.55'), S('triangle', 980, 560, 220, 160, 'accent3~a.55')],
      title: { color: '#FFFFFF', sz: 40 }, body: { w: 980, color: '#FFFFFF', bulletColor: 'accent3' }, foot: { color: '#FFFFFF', w: 880 },
      layouts: { title: { ph: { ctrTitle: { x: 90, y: 150, w: 950, h: 250, algn: 'l', color: '#FFFFFF' }, subTitle: { x: 90, y: 420, w: 850, h: 110, algn: 'l', color: '#FFFFFF' } } } }
    };
  } });

  def({ id: 'wisp', name: 'Wisp', colors: 'Red', fonts: ['Century Gothic', 'Century Gothic'], vars: ['Blue', 'Green', 'dark'], spec: function () {
    return {
      bg: G(0, 'bg2', 'bg1'),
      decor: [S('moon', -40, -80, 120, 700, 'accent1~a.35', { flipH: true }), S('moon', -10, 120, 90, 700, 'accent2~a.3', { flipH: true }), R(0, 70, 120, 56, 'accent1', {})],
      title: { x: 170, y: 40, w: 1020, h: 130, color: 'tx1~lm.85~lo.15', sz: 40 }, body: { x: 170, y: 190, w: 1020, h: 455, bulletColor: 'accent1' }, foot: { x: 170, w: 1020 },
      layouts: { title: { ph: { ctrTitle: { x: 170, y: 150, w: 980, h: 260, algn: 'l' }, subTitle: { x: 170, y: 430, w: 980, h: 110, algn: 'l' } } } }
    };
  } });

  def({ id: 'organic', name: 'Organic', colors: 'Paper', fonts: ['Garamond', 'Garamond'], vars: ['Green', 'Orange Red', 'dark'], spec: function () {
    return {
      bg: 'bg2',
      decor: [R(40, 30, 1200, 660, 'bg1', { fx: SHD(12, 3, 0.3), name: 'Paper' }), L(110, 180, 1170, 180, 'accent1', 1)],
      title: { x: 110, y: 55, w: 1060, h: 115, algn: 'ctr', sz: 44 }, body: { x: 110, y: 200, w: 1060, h: 425, bulletColor: 'accent1' }, foot: { x: 110, y: 640, w: 1060 },
      layouts: { title: { ph: { ctrTitle: { x: 160, y: 140, w: 960, h: 240 }, subTitle: { x: 160, y: 400, w: 960, h: 110, i: true } }, decor: [L(300, 388, 980, 388, 'accent1', 1.5)] } }
    };
  } });

  def({ id: 'berlin', name: 'Berlin', colors: 'Red Orange', fonts: ['Trebuchet MS', 'Trebuchet MS'], dark: true, vars: ['Blue', 'Green Yellow', 'light'], spec: function () {
    return {
      decor: [R(0, 40, 1050, 135, 'accent1'), R(1062, 40, 218, 135, 'accent2')],
      title: { x: 80, y: 45, w: 950, h: 125, color: '#FFFFFF', sz: 40 }, body: { x: 80, y: 210, w: 1100, h: 440, bulletColor: 'accent2', bullets: ['■'] },
      layouts: { title: { hideMaster: true, decor: [R(0, 200, 1050, 240, 'accent1'), R(1062, 200, 218, 240, 'accent2')], ph: { ctrTitle: { x: 80, y: 205, w: 940, h: 230, algn: 'r', anchor: 'ctr', color: '#FFFFFF' }, subTitle: { x: 80, y: 465, w: 940, h: 110, algn: 'r' } } } }
    };
  } });

  def({ id: 'circuit', name: 'Circuit', colors: 'Blue Green', fonts: ['Tw Cen MT', 'Tw Cen MT'], dark: true, vars: ['Blue', 'Violet', 'light'], spec: function () {
    var d = [];
    [[1180, 80, 200], [1215, 200, 330], [1240, 40, 120], [60, 520, 700]].forEach(function (p, i) { d.push(L(p[0], p[1], p[0], p[2], 'accent' + (i % 3 + 1) + '~a.7', 2)); d.push(E(p[0] - 7, p[2] - 7, 14, 14, 'none', { line: ['accent' + (i % 3 + 1), 2] })); });
    return { bg: G(90, 'bg1', 'bg1~lm.85~lo.1'), decor: d, title: { color: 'tx1', sz: 44, caps: 'all' }, body: { bulletColor: 'accent1' },
      layouts: { title: { ph: { ctrTitle: { x: 130, y: 140, w: 980, h: 260, algn: 'l' }, subTitle: { x: 130, y: 420, w: 980, h: 110, algn: 'l', color: 'accent1' } } } } };
  } });

  def({ id: 'damask', name: 'Damask', colors: 'Violet', fonts: ['Bookman Old Style', 'Gill Sans MT'], dark: true, vars: ['Red', 'Blue Warm', 'light'], spec: function () {
    return {
      bg: TILE(48, 48, '<rect width="48" height="48" fill="#2d2036"/><path d="M24 4l8 20-8 20-8-20z M0 24l4-8 4 8-4 8z M40 24l4-8 4 8-4 8z" fill="#ffffff" fill-opacity=".05"/>'),
      decor: [R(60, 40, 1160, 640, 'none', { line: ['accent2', 1.5], name: 'Frame' })],
      title: { x: 110, y: 60, w: 1060, h: 120, algn: 'ctr', color: '#FFFFFF', sz: 40 }, body: { x: 110, y: 195, w: 1060, h: 440, color: '#FFFFFF', bulletColor: 'accent2' }, foot: { x: 110, y: 630, w: 1060, color: '#E0D8E8' },
      layouts: { title: { ph: { ctrTitle: { x: 160, y: 140, w: 960, h: 250, color: '#FFFFFF' }, subTitle: { x: 160, y: 410, w: 960, h: 110, color: '#E0D8E8' } } } }
    };
  } });

  def({ id: 'droplet', name: 'Droplet', colors: 'Blue II', fonts: ['Tw Cen MT', 'Tw Cen MT'], vars: ['Green', 'Violet II', 'dark'], spec: function () {
    return {
      bg: G(90, 'bg1', 'bg2'),
      decor: [E(1110, -50, 230, 230, G(45, 'accent1~a.55', 'accent2~a.35')), E(1060, 150, 66, 66, 'accent2~a.5'), E(1190, 215, 34, 34, 'accent1~a.55'), E(-60, 640, 150, 150, 'accent3~a.35')],
      title: { w: 960, sz: 44, caps: 'all' }, body: { bulletColor: 'accent1', bullets: ['●'] },
      layouts: { title: { ph: { ctrTitle: { x: 140, y: 140, w: 1000, h: 250 }, subTitle: { x: 140, y: 410, w: 1000, h: 110, color: 'accent2' } } } }
    };
  } });

  def({ id: 'dividend', name: 'Dividend', colors: 'Marquee', fonts: ['Gill Sans MT', 'Gill Sans MT'], vars: ['Red Orange', 'Green', 'dark'], spec: function () {
    return {
      decor: [R(40, 28, 392, 10, 'accent1'), R(444, 28, 392, 10, 'accent2'), R(848, 28, 392, 10, 'accent3')],
      title: { y: 55, h: 125, caps: 'all', sz: 36, anchor: 'b' }, body: { y: 200, h: 440, bulletColor: 'accent1', bullets: ['■'] },
      layouts: { title: { decor: [R(40, 430, 1200, 262, 'accent1')], ph: { ctrTitle: { x: 88, y: 100, w: 1104, h: 300, algn: 'l', anchor: 'b', caps: 'all', color: 'accent1' }, subTitle: { x: 88, y: 465, w: 1104, h: 150, algn: 'l', color: '#FFFFFF' } } } }
    };
  } });

  def({ id: 'frame', name: 'Frame', colors: 'Yellow Orange', fonts: ['Corbel', 'Corbel'], vars: ['Blue', 'Green Yellow', 'dark'], spec: function () {
    return {
      bg: 'bg1',
      decor: [R(0, 0, 330, 720, 'accent1'), R(30, 30, 270, 660, 'none', { line: ['#FFFFFF', 1.5] })],
      title: { x: 50, y: 60, w: 230, h: 600, color: '#FFFFFF', sz: 36, anchor: 'ctr' }, body: { x: 390, y: 70, w: 820, h: 575, bulletColor: 'accent1' }, foot: { x: 390, w: 820 },
      layouts: { title: { hideMaster: true, decor: [R(0, 0, 1280, 720, 'accent1'), R(60, 60, 1160, 600, 'none', { line: ['#FFFFFF', 2] })], ph: { ctrTitle: { x: 140, y: 150, w: 1000, h: 250, color: '#FFFFFF' }, subTitle: { x: 140, y: 420, w: 1000, h: 120, color: '#FFFFFF' } } } }
    };
  } });

  def({ id: 'banded', name: 'Banded', colors: 'Slipstream', fonts: ['Corbel', 'Corbel'], vars: ['Orange Red', 'Green', 'dark'], spec: function () {
    return {
      decor: [R(0, 40, 1280, 135, 'accent1'), R(0, 175, 1280, 8, 'accent2')],
      title: { y: 42, h: 130, color: '#FFFFFF', caps: 'all', sz: 38 }, body: { y: 215, h: 435, bulletColor: 'accent1' },
      layouts: { title: { hideMaster: true, decor: [R(0, 150, 1280, 300, 'accent1'), R(0, 450, 1280, 10, 'accent2')], ph: { ctrTitle: { x: 100, y: 160, w: 1080, h: 280, anchor: 'ctr', color: '#FFFFFF', caps: 'all' }, subTitle: { x: 100, y: 490, w: 1080, h: 110 } } } }
    };
  } });

  def({ id: 'celestial', name: 'Celestial', colors: 'Violet II', fonts: ['Calibri Light', 'Calibri'], dark: true, vars: ['Blue', 'Red Violet', 'light'], spec: function () {
    var d = [E(920, 430, 560, 560, RG('accent1~a.55', 'accent1~a.0'))];
    [[90, 60], [260, 120], [700, 40], [1010, 90], [1190, 200], [1090, 300], [60, 330], [520, 680], [330, 640], [840, 130]].forEach(function (p, i) { d.push(E(p[0], p[1], 3 + i % 3 * 2, 3 + i % 3 * 2, '#ffffff~a.7')); });
    return { bg: G(120, 'bg1', 'bg2'), decor: d, title: { sz: 42 }, body: { bulletColor: 'accent2' } };
  } });

  def({ id: 'wood-type', name: 'Wood Type', colors: 'Red', fonts: ['Rockwell', 'Rockwell'], vars: ['Green', 'Blue Warm', 'dark'], spec: function () {
    return {
      bg: 'bg2~lm.95',
      decor: [R(0, 0, 1280, 22, 'accent1~lm.75'), R(0, 698, 1280, 22, 'accent1~lm.75')],
      title: { color: 'accent1~lm.75', caps: 'all', sz: 40, algn: 'ctr' }, body: { bulletColor: 'accent2', bullets: ['◆'] }, foot: { y: 655 },
      layouts: { title: { ph: { ctrTitle: { x: 130, y: 130, w: 1020, h: 270 }, subTitle: { x: 130, y: 440, w: 1020, h: 110 } }, decor: [L(430, 420, 850, 420, 'accent2', 3)] } }
    };
  } });


  /* =====================================================================
     Builder
     ===================================================================== */
  D.themeDef = function (id) { for (var i = 0; i < D.themeDefs.length; i++) if (D.themeDefs[i].id === id) return D.themeDefs[i]; return null; };
  var DK = ['dk1', 'lt1', 'dk2', 'lt2'];
  /* swap dark/light slots (our substitute for PowerPoint's colour map when a variant has a dark background) */
  D.swapColors = function (colors) {
    var c = U.clone(colors); c.dk1 = colors.lt1; c.lt1 = colors.dk1; c.dk2 = colors.lt2; c.lt2 = colors.dk2; return c;
  };
  function schemeColors(c) {
    if (!c) return null;
    if (typeof c === 'string') { var s = D.colorScheme(c); return s ? U.clone(s.colors) : null; }
    return U.clone(c.colors || c);
  }
  /* parse a variant shorthand: 'Blue' | 'dark' | 'light' | 'Blue+dark' | {colors,dark,bg} */
  function variantOpts(def, v) {
    if (!v) return {};
    if (typeof v === 'object') return U.clone(v);
    var o = {};
    String(v).split('+').forEach(function (p) {
      if (p === 'dark') o.dark = true; else if (p === 'light') o.dark = false;
      else if (/^bg\d+$/.test(p)) o.bgStyle = parseInt(p.slice(2), 10);
      else o.colors = p;
    });
    return o;
  }
  D.variantList = function (def) {
    var v = (def.vars || []).slice(0, 3);
    while (v.length < 3) v.push(v.length === 0 ? 'Blue Green' : v.length === 1 ? (def.dark ? 'light' : 'dark') : 'Red+' + (def.dark ? 'light' : 'dark'));
    return [{ name: 'Variant 1' }].concat(v.map(function (x) { return variantOpts(def, x); }));
  };

  D.makeTheme = function (def, o) {
    o = o || {};
    var vo = o.variant ? D.variantList(def)[o.variant] || {} : {};
    var colors = schemeColors(o.colors) || schemeColors(vo.colors) || schemeColors(def.colors) || U.clone(M.themes.office.colors);
    var dark = o.dark != null ? o.dark : (vo.dark != null ? vo.dark : !!def.dark);
    if (vo.bgStyle && D.bgStyles[vo.bgStyle - 1] && o.dark == null) dark = D.bgStyles[vo.bgStyle - 1].dark;
    if (o.bgStyle && D.bgStyles[o.bgStyle - 1]) dark = D.bgStyles[o.bgStyle - 1].dark;
    var scheme = null; if (o.colors && typeof o.colors === 'string') scheme = o.colors; else if (vo.colors && typeof vo.colors === 'string') scheme = vo.colors;
    var fonts = def.fonts ? { major: def.fonts[0], minor: def.fonts[1] } : { major: 'Calibri Light', minor: 'Calibri' };
    var fo = o.fonts || vo.fonts;
    if (typeof fo === 'string') fo = D.fontScheme(fo);
    if (fo) fonts = { major: fo.major, minor: fo.minor };
    if (dark) colors = D.swapColors(colors);
    return {
      id: def.id, name: def.name, themeId: def.id, variant: o.variant || 0, swapped: dark,
      colors: colors, fonts: fonts, colorScheme: scheme || (typeof def.colors === 'string' ? def.colors : def.name), fontScheme: o.fontScheme || null, effectScheme: 'office'
    };
  };

  function sc(e, sx, sy) {
    var s = Math.min(sx, sy);
    if (e._aspect) {
      var cx = (e.x + e.w / 2) * sx, cy = (e.y + e.h / 2) * sy; e.w *= s; e.h *= s; e.x = cx - e.w / 2; e.y = cy - e.h / 2; delete e._aspect;
    } else { e.x *= sx; e.y *= sy; e.w *= sx; e.h *= sy; }
    delete e._aspect;
    return e;
  }
  function scDecor(list, sx, sy) { return (list || []).map(function (e) { var c = U.clone(e); c.id = U.uid('e'); return sc(c, sx, sy); }); }

  var OFFICE_T = { x: 88, y: 38.3, w: 1104, h: 139.2 }, OFFICE_B = { x: 88, y: 191.7, w: 1104, h: 456.9 };
  var PROMPT_BODY = ['Click to edit Master text styles', 'Second level', 'Third level', 'Fourth level', 'Fifth level'];

  function paraOver(p, o) {
    ['algn', 'sz', 'b', 'i', 'color', 'font', 'caps', 'spc', 'u'].forEach(function (k) { if (o[k] != null) p[k] = k === 'color' ? C(o[k]) : o[k]; });
    if (o.lnSpc != null) p.lnSpc = typeof o.lnSpc === 'object' ? o.lnSpc : { pct: o.lnSpc };
    if (o.bullet) p.bullet = o.bullet;
    if (o.marL != null) p.marL = o.marL; if (o.indent != null) p.indent = o.indent;
  }
  function geomOver(e, o, sx, sy) {
    if (o.x != null) { e.x = o.x * sx; e.y = o.y * sy; e.w = o.w * sx; e.h = o.h * sy; }
    if (!e.text) e.text = { paras: [{ runs: [] }] };
    if (o.anchor) e.text.anchor = o.anchor;
    if (o.insets) e.text.insets = o.insets;
    if (o.autofit) e.text.autofit = o.autofit;
    if (!e.text.paras || !e.text.paras.length) e.text.paras = [{ runs: [] }];
    paraOver(e.text.paras[0], o);
    if (o.vert) e.text.vert = o.vert;
    if (o.fill) e.fill = F(o.fill);
    if (o.line) e.line = { type: 'solid', color: C(o.line[0]), w: o.line[1] };
    if (o.prst) e.prst = o.prst;
  }

  /* map an Office-geometry rect onto the theme content area */
  function bodyMapper(T, B) {
    var kx = B.w / OFFICE_B.w, ky = B.h / OFFICE_B.h;
    return function (x, y, w, h) { return { x: B.x + (x - OFFICE_B.x) * kx, y: B.y + (y - OFFICE_B.y) * ky, w: w * kx, h: h * ky }; };
  }
  function unionMapper(T, B) {
    var x0 = Math.min(T.x, B.x), x1 = Math.max(T.x + T.w, B.x + B.w), y0 = Math.min(T.y, B.y), y1 = Math.max(T.y + T.h, B.y + B.h);
    var ox0 = 88, oy0 = 38.3, ow = 1104, oh = 610.3, kx = (x1 - x0) / ow, ky = (y1 - y0) / oh;
    return function (x, y, w, h) { return { x: x0 + (x - ox0) * kx, y: y0 + (y - oy0) * ky, w: w * kx, h: h * ky }; };
  }
  function same(a, b) { return Math.abs(a.x - b.x) < 0.6 && Math.abs(a.y - b.y) < 0.6 && Math.abs(a.w - b.w) < 0.6 && Math.abs(a.h - b.h) < 0.6; }

  function buildLayouts(master, spec, size, T, B) {
    var sx = size.w / 1280, sy = size.h / 720;
    var bm = bodyMapper(T, B), um = unionMapper(T, B);
    return M.LAYOUT_DEFS.map(function (ld) {
      var ls = (spec.layouts && spec.layouts[ld.type]) || {};
      var els = [];
      ld.els.forEach(function (d) {
        var type = d[0], g = { x: d[2], y: d[3], w: d[4], h: d[5] };
        var extra = U.clone(d[6] || {});
        if (ld.type === 'twoObj' || ld.type === 'twoTxTwoObj' || ld.type === 'vertTx') g = bm(g.x, g.y, g.w, g.h);
        else if (ld.type === 'objTx' || ld.type === 'picTx' || ld.type === 'vertTitleAndTx') g = um(g.x, g.y, g.w, g.h);
        else if (ld.type === 'obj' || ld.type === 'titleOnly') g = type === 'title' ? U.clone(T) : U.clone(B);
        if (type === 'title' && ld.type !== 'objTx' && ld.type !== 'picTx' && ld.type !== 'vertTitleAndTx' && ld.type !== 'secHead') g = U.clone(T);
        if (ld.type === 'twoObj' || ld.type === 'twoTxTwoObj') {   // theme gutter
          var gap = 24, half = (B.w - gap) / 2;
          if (d[1] === 1 || d[1] === 2 && ld.type === 'twoObj') { g.x = B.x; g.w = half; }
          if (ld.type === 'twoObj' && d[1] === 2) { g.x = B.x + half + gap; g.w = half; }
          if (ld.type === 'twoTxTwoObj') {
            var lx = (d[1] === 1 || d[1] === 2) ? B.x : B.x + half + gap, hh = Math.min(B.h * 0.16, 86);
            g.x = lx; g.w = half;
            if (d[0] === 'body') { g.y = B.y; g.h = hh; } else { g.y = B.y + hh + 4; g.h = B.h - hh - 4; }
          }
        }
        var ph = M.makePlaceholder(type, d[1], g.x, g.y, g.w, g.h, extra);
        if (ls.ph && (ls.ph[type] || ls.ph[type + d[1]])) { geomOver(ph, ls.ph[type + d[1]] || ls.ph[type], 1, 1); }
        ph.x *= sx; ph.y *= sy; ph.w *= sx; ph.h *= sy;
        // inherit master geometry where identical
        if ((type === 'title' && same({ x: ph.x, y: ph.y, w: ph.w, h: ph.h }, { x: T.x * sx, y: T.y * sy, w: T.w * sx, h: T.h * sy })) ||
            ((type === 'obj' || type === 'body') && d[1] === 1 && ld.type !== 'secHead' && ld.type !== 'objTx' && ld.type !== 'picTx' && same({ x: ph.x, y: ph.y, w: ph.w, h: ph.h }, { x: B.x * sx, y: B.y * sy, w: B.w * sx, h: B.h * sy }))) {
          delete ph.x; delete ph.y; delete ph.w; delete ph.h;
        }
        els.push(ph);
      });
      if (ld.type !== 'title' && ld.type !== 'secHead' || true) {
        [['dt', 2], ['ftr', 3], ['sldNum', 4]].forEach(function (f) {
          var ph = M.makePlaceholder(f[0], f[1], 0, 0, 0, 0, { text: { paras: [{ runs: f[0] === 'sldNum' ? [{ t: '‹#›', field: 'slidenum' }] : [] }] } });
          delete ph.x; delete ph.y; delete ph.w; delete ph.h; els.push(ph);
        });
      }
      var decor = scDecor(ls.decor, sx, sy);
      return { id: U.uid('lay'), masterId: master.id, name: ld.name, type: ld.type, showMasterShapes: !ls.hideMaster, background: ls.bg ? F(ls.bg) : null, elements: decor.concat(els) };
    });
  }

  /* build a complete Master (fresh ids) for a theme definition */
  D.buildMaster = function (defOrId, size, o) {
    o = o || {};
    var def = typeof defOrId === 'string' ? D.themeDef(defOrId) : defOrId;
    if (!def) def = D.themeDef('office');
    size = size || M.SIZES['16:9'];
    var theme = D.makeTheme(def, o);
    var sx = size.w / 1280, sy = size.h / 720;
    var master = M.newMaster(size, theme);
    master.name = def.name; master.theme = theme;
    var spec = (def.spec ? def.spec({ dark: theme.swapped, W: 1280, H: 720 }) : null) || {};
    var vo = o.variant ? D.variantList(def)[o.variant] || {} : {};
    var T = U.merge(U.clone(OFFICE_T), spec.title ? { x: spec.title.x, y: spec.title.y, w: spec.title.w, h: spec.title.h } : {});
    var B = U.merge(U.clone(OFFICE_B), spec.body ? { x: spec.body.x, y: spec.body.y, w: spec.body.w, h: spec.body.h } : {});
    if (spec.title && spec.title.x == null) T = U.clone(OFFICE_T);
    if (spec.body && spec.body.x == null) B = U.clone(OFFICE_B);
    var bgStyle = o.bgStyle || vo.bgStyle;
    master.background = bgStyle ? D.bgStyleFill(bgStyle) : F(spec.bg || 'bg1');

    // text styles
    var ts = master.textStyles, st = spec.title || {}, sb = spec.body || {};
    var tl = ts.title[0];
    if (st.sz) tl.sz = st.sz; if (st.b != null) tl.b = st.b; if (st.i != null) tl.i = st.i; if (st.algn) tl.algn = st.algn; if (st.color) tl.color = C(st.color);
    if (st.font) tl.font = st.font; if (st.caps) tl.caps = st.caps; if (st.spc != null) tl.spc = st.spc; if (st.lnSpc != null) tl.lnSpc = { pct: st.lnSpc };
    ts.title[0] = tl;
    ts.body.forEach(function (lv, i) {
      if (sb.sz && sb.sz[i]) lv.sz = sb.sz[i]; else if (sb.sz && typeof sb.sz === 'number') lv.sz = Math.max(14, sb.sz - i * 2);
      if (sb.color) lv.color = C(sb.color); if (sb.font) lv.font = sb.font; if (sb.algn) lv.algn = sb.algn;
      if (sb.lnSpc != null) lv.lnSpc = { pct: sb.lnSpc };
      if (sb.bullets) { var bc = sb.bullets[i % sb.bullets.length]; lv.bullet = { type: 'char', char: bc, font: sb.bulletFont || 'Arial' }; if (sb.bulletColor) lv.bullet.color = C(sb.bulletColor); }
      else if (sb.bulletColor) lv.bullet.color = C(sb.bulletColor);
    });
    // master placeholders
    var byType = {};
    master.elements.forEach(function (e) { if (e.placeholder) byType[e.placeholder.type] = e; });
    var tt = byType.title, bb = byType.body;
    tt.x = T.x * sx; tt.y = T.y * sy; tt.w = T.w * sx; tt.h = T.h * sy; tt.text.anchor = st.anchor || 'ctr';
    tt.text.paras = [{ runs: [{ t: 'Click to edit Master title style' }] }];
    bb.x = B.x * sx; bb.y = B.y * sy; bb.w = B.w * sx; bb.h = B.h * sy;
    bb.text.paras = PROMPT_BODY.map(function (t, i) { return { lvl: i, runs: [{ t: t }] }; });
    var fo = spec.foot || {};
    var fy = (fo.y != null ? fo.y : 667.3), fh = fo.h || 38.3, fx = fo.x != null ? fo.x : 88, fw = fo.w != null ? fo.w : 1104;
    var dt = byType.dt, ft = byType.ftr, sn = byType.sldNum;
    var colW = Math.min(288, fw * 0.26);
    dt.x = fx * sx; dt.w = colW * sx; ft.x = (fx + fw / 2 - 216) * sx; ft.w = 432 * sx; sn.x = (fx + fw - colW) * sx; sn.w = colW * sx;
    [dt, ft, sn].forEach(function (p) {
      p.y = fy * sy; p.h = fh * sy;
      var p0 = p.text.paras[0];
      if (fo.color) p0.color = C(fo.color); if (fo.sz) p0.sz = fo.sz; if (fo.font) p0.font = fo.font;
    });
    sn.text.paras[0].runs = [{ t: '‹#›', field: 'slidenum' }];
    if (fo.sldNum) geomOver(sn, fo.sldNum, sx, sy);
    if (fo.dt) geomOver(dt, fo.dt, sx, sy);
    if (fo.ftr) geomOver(ft, fo.ftr, sx, sy);
    if (spec.ph) Object.keys(spec.ph).forEach(function (k) { if (byType[k]) geomOver(byType[k], spec.ph[k], sx, sy); });
    master.elements = scDecor(spec.decor, sx, sy).concat(master.elements);
    master.layouts = buildLayouts(master, spec, size, T, B);
    master.layouts.forEach(function (l) { l.masterId = master.id; });
    return master;
  };

  /* register themes into the model registry (+ their colour schemes into the library, like PowerPoint) */
  D.registerAll = function () {
    var known = {}; D.colorSchemes.forEach(function (s) { known[JSON.stringify(s.colors)] = 1; });
    D.themeDefs.forEach(function (d) {
      var th = D.makeTheme(d);
      if (!M.themes[d.id] || d.id !== 'office' && d.id !== 'office2023') M.registerTheme({ id: d.id, name: d.name, colors: th.colors, fonts: th.fonts });
      var key = JSON.stringify(typeof d.colors === 'object' && d.colors.colors ? d.colors.colors : th.colors);
      if (!d.dark && !known[key]) { known[key] = 1; D.colorSchemes.push({ id: d.id + '-colors', name: d.name, colors: th.colors }); }
    });
  };
  D.registerAll();
})();
