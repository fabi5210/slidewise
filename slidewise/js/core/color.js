/* Slidewise core: colour model & resolution. OWNER: core (orchestrator).

   COLOR VALUE (stored in the model) is one of:
     '#rrggbb' | '#rgb' | 'rgba(r,g,b,a)' | 'transparent' | 'none'     -> literal colour
     { scheme:'accent1'|'dk1'|'lt1'|'dk2'|'lt2'|'accent2'..'accent6'|'hlink'|'folHlink'|'tx1'|'bg1'|'tx2'|'bg2',
       lumMod?:0..1+, lumOff?:0..1, tint?:0..1, shade?:0..1, alpha?:0..1 }  -> theme colour (resolves through the current theme)
   'tx1'->dk1, 'bg1'->lt1, 'tx2'->dk2, 'bg2'->lt2 (standard clrMap).
   Resolution always needs a theme: theme = { colors:{dk1,lt1,dk2,lt2,accent1..6,hlink,folHlink}, fonts:{major,minor} }.
*/
(function () {
  'use strict';
  var SW = window.SW;
  var C = SW.color = {};

  var MAP = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' };
  C.schemeKey = function (k) { return MAP[k] || k; };

  C.parse = function (str) {            // -> {r,g,b,a} (0..255, a 0..1) or null
    if (!str || typeof str !== 'string') return null;
    str = str.trim().toLowerCase();
    if (str === 'transparent' || str === 'none') return { r: 0, g: 0, b: 0, a: 0 };
    var m;
    if ((m = /^#([0-9a-f]{3})$/.exec(str))) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16), a: 1 };
    if ((m = /^#([0-9a-f]{6})$/.exec(str))) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: 1 };
    if ((m = /^#([0-9a-f]{8})$/.exec(str))) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: parseInt(m[1].slice(6, 8), 16) / 255 };
    if ((m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(str))) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
    return null;
  };
  C.toHex = function (o) { // {r,g,b} -> '#rrggbb'
    function h(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16); }
    return '#' + h(o.r) + h(o.g) + h(o.b);
  };
  C.rgbToHsl = function (o) {
    var r = o.r / 255, g = o.g / 255, b = o.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), h, s, l = (mx + mn) / 2;
    if (mx === mn) { h = s = 0; } else {
      var d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      switch (mx) { case r: h = (g - b) / d + (g < b ? 6 : 0); break; case g: h = (b - r) / d + 2; break; default: h = (r - g) / d + 4; }
      h /= 6;
    }
    return { h: h, s: s, l: l };
  };
  C.hslToRgb = function (o) {
    var h = o.h, s = o.s, l = o.l, r, g, b;
    function hue(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
    if (s === 0) { r = g = b = l; } else { var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; r = hue(p, q, h + 1 / 3); g = hue(p, q, h); b = hue(p, q, h - 1 / 3); }
    return { r: r * 255, g: g * 255, b: b * 255 };
  };

  /* resolve a colour value to {r,g,b,a} given a theme. Unknown -> black. */
  C.resolve = function (c, theme) {
    if (c == null) return null;
    if (typeof c === 'string') return C.parse(c) || { r: 0, g: 0, b: 0, a: 1 };
    if (c.scheme) {
      var key = C.schemeKey(c.scheme), th = theme || (SW.model && SW.model.currentTheme && SW.model.currentTheme()) || (SW.model && SW.model.themes && SW.model.themes.office);
      var hex = th && th.colors && th.colors[key];
      var rgb = C.parse(hex) || { r: 0, g: 0, b: 0, a: 1 };
      if (c.lumMod != null || c.lumOff != null) {
        var hsl = C.rgbToHsl(rgb);
        hsl.l = Math.max(0, Math.min(1, hsl.l * (c.lumMod == null ? 1 : c.lumMod) + (c.lumOff || 0)));
        rgb = C.hslToRgb(hsl);
      }
      if (c.tint != null) { rgb = { r: rgb.r + (255 - rgb.r) * (1 - c.tint), g: rgb.g + (255 - rgb.g) * (1 - c.tint), b: rgb.b + (255 - rgb.b) * (1 - c.tint) }; }
      if (c.shade != null) { rgb = { r: rgb.r * c.shade, g: rgb.g * c.shade, b: rgb.b * c.shade }; }
      rgb.a = c.alpha == null ? 1 : c.alpha;
      return rgb;
    }
    return { r: 0, g: 0, b: 0, a: 1 };
  };
  /* -> CSS colour string ('#rrggbb' or 'rgba()') ; transparent for null/'none' */
  C.css = function (c, theme, alphaMul) {
    if (c == null || c === 'none') return 'transparent';
    var o = C.resolve(c, theme); if (!o) return 'transparent';
    var a = o.a * (alphaMul == null ? 1 : alphaMul);
    if (a >= 0.999) return C.toHex(o);
    return 'rgba(' + Math.round(o.r) + ',' + Math.round(o.g) + ',' + Math.round(o.b) + ',' + U2(a) + ')';
  };
  function U2(a) { return Math.round(a * 1000) / 1000; }
  C.hex = function (c, theme) { var o = C.resolve(c, theme); return o ? C.toHex(o) : '#000000'; };
  C.alpha = function (c, theme) { var o = C.resolve(c, theme); return o ? o.a : 1; };
  C.isTheme = function (c) { return !!(c && typeof c === 'object' && c.scheme); };
  /* relative luminance 0..1 (for choosing contrasting text) */
  C.luminance = function (c, theme) {
    var o = C.resolve(c, theme) || { r: 0, g: 0, b: 0 };
    function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(o.r) + 0.7152 * f(o.g) + 0.0722 * f(o.b);
  };
  C.contrastText = function (bg, theme) { return C.luminance(bg, theme) > 0.45 ? '#000000' : '#ffffff'; };
  /* adjust lightness of a colour value: pct -1..1 (positive lighter). Keeps theme-ness. */
  C.lighten = function (c, pct) {
    if (typeof c === 'string') { var o = C.parse(c) || { r: 0, g: 0, b: 0 }, h = C.rgbToHsl(o); h.l = Math.max(0, Math.min(1, pct >= 0 ? h.l + (1 - h.l) * pct : h.l * (1 + pct))); return C.toHex(C.hslToRgb(h)); }
    var n = Object.assign({}, c), lm = n.lumMod == null ? 1 : n.lumMod, lo = n.lumOff || 0;
    if (pct >= 0) { n.lumMod = lm * (1 - pct); n.lumOff = lo * (1 - pct) + pct; } else { n.lumMod = lm * (1 + pct); n.lumOff = lo * (1 + pct); }
    return n;
  };

  /* Standard 'Office' colour picker palette: returns rows for the theme-colour grid.
     -> { themeRow:[colorValue x10], variants:[[colorValue x10] x5] (80% lighter, 60%, 40%, 25% darker, 50% darker), standard:[colorValue x10] } */
  C.STANDARD = ['#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0'];
  C.palette = function () {
    var order = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
    var themeRow = order.map(function (k) { return { scheme: k }; });
    var recipes = [{ lumMod: 0.2, lumOff: 0.8 }, { lumMod: 0.4, lumOff: 0.6 }, { lumMod: 0.6, lumOff: 0.4 }, { lumMod: 0.75 }, { lumMod: 0.5 }];
    var variants = recipes.map(function (r, ri) {
      return order.map(function (k) {
        // lt1 (white) & dk1 (black) use special variant rows in Office: white -> darker greys, black -> lighter greys
        if (k === 'lt1') return [{ scheme: k, lumMod: 0.95 }, { scheme: k, lumMod: 0.85 }, { scheme: k, lumMod: 0.75 }, { scheme: k, lumMod: 0.65 }, { scheme: k, lumMod: 0.5 }][ri];
        if (k === 'dk1') return [{ scheme: k, lumMod: 0.5, lumOff: 0.5 }, { scheme: k, lumMod: 0.65, lumOff: 0.35 }, { scheme: k, lumMod: 0.75, lumOff: 0.25 }, { scheme: k, lumMod: 0.85, lumOff: 0.15 }, { scheme: k, lumMod: 0.95, lumOff: 0.05 }][ri];
        return Object.assign({ scheme: k }, r);
      });
    });
    return { themeRow: themeRow, variants: variants, standard: C.STANDARD.slice() };
  };
})();
