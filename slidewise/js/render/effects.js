/* js/render/effects.js — OWNER: R agent. Fills, lines, arrowheads, patterns, shadows, glow, reflection, soft edge, bevel, 3-D approximations.
   Classic script (no modules). Creates SW.render (shared with render.js / raster.js). See /SPEC.md §8.

   Helpers exported (all on SW.render):
     fillCss(fill, ctx, w, h)   -> CssResult   (object of camelCase css props; String(result) gives "prop:value;..." for cssText use)
     lineCss(line, ctx)         -> CssResult   (border shorthand)
     effectsCss(effects, ctx, el) -> CssResult (filter / -webkit-box-reflect / mask / transform ...)
     SW.render.fx.*             -> lower level helpers used by render.js (SVG paint servers, path utils, filters) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var R = SW.render = SW.render || {};
  var fx = R.fx = {};
  var PX = 96 / 72;                                   // pt -> px
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function esc(s) { return U.esc(s); }

  var idN = 0;
  fx.nid = function () { return 'swd' + (++idN); };

  /* ------------------------------------------------------------------ CssResult */
  function CssResult(pairs) {
    var o = {};
    pairs.forEach(function (p) { o[p[0]] = p[1]; });
    Object.defineProperty(o, 'toString', { enumerable: false, value: function () {
      return pairs.map(function (p) { return p[0].replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); }).replace(/^webkit/, '-webkit') + ':' + p[1] + ';'; }).join('');
    } });
    Object.defineProperty(o, 'apply', { enumerable: false, value: function (style) { pairs.forEach(function (p) { style[p[0]] = p[1]; }); return style; } });
    return o;
  }
  fx.CssResult = CssResult;

  /* ------------------------------------------------------------------ colour helpers */
  function cp(c, theme) {
    if (c == null || c === 'none') return { hex: '#000000', a: 0 };
    var o = SW.color.resolve(c, theme) || { r: 0, g: 0, b: 0, a: 1 };
    return { hex: SW.color.toHex(o), a: o.a == null ? 1 : o.a, o: o };
  }
  fx.cparts = cp;
  function ccss(c, theme, mul) { return SW.color.css(c, theme, mul); }
  fx.ccss = ccss;

  /* ------------------------------------------------------------------ SVG path utils */
  var P = fx.path = {};
  P.parse = function (d) {
    var toks = String(d || '').match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
    var i = 0, segs = [], cx = 0, cy = 0, sx = 0, sy = 0, cmd = '', lastC = null, lastQ = null;
    function n() { return parseFloat(toks[i++]); }
    function isNum() { return i < toks.length && /^[-+.\d]/.test(toks[i]); }
    while (i < toks.length) {
      if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++]; else if (!cmd) { i++; continue; }
      var rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), x, y, x1, y1, x2, y2;
      var ox = rel ? cx : 0, oy = rel ? cy : 0;
      if (C === 'Z') { segs.push({ t: 'Z' }); cx = sx; cy = sy; lastC = lastQ = null; continue; }
      var guard = 0;
      do {
        if (guard++ > 100000) break;
        if (C === 'M') { x = n() + ox; y = n() + oy; segs.push({ t: 'M', x: x, y: y }); cx = sx = x; cy = sy = y; cmd = rel ? 'l' : 'L'; C = 'L'; ox = rel ? cx : 0; oy = rel ? cy : 0; lastC = lastQ = null; }
        else if (C === 'L') { x = n() + ox; y = n() + oy; segs.push({ t: 'L', x: x, y: y }); cx = x; cy = y; ox = rel ? cx : 0; oy = rel ? cy : 0; lastC = lastQ = null; }
        else if (C === 'H') { x = n() + ox; segs.push({ t: 'L', x: x, y: cy }); cx = x; ox = rel ? cx : 0; lastC = lastQ = null; }
        else if (C === 'V') { y = n() + oy; segs.push({ t: 'L', x: cx, y: y }); cy = y; oy = rel ? cy : 0; lastC = lastQ = null; }
        else if (C === 'C') { x1 = n() + ox; y1 = n() + oy; x2 = n() + ox; y2 = n() + oy; x = n() + ox; y = n() + oy; segs.push({ t: 'C', x1: x1, y1: y1, x2: x2, y2: y2, x: x, y: y }); lastC = { x: x2, y: y2 }; lastQ = null; cx = x; cy = y; ox = rel ? cx : 0; oy = rel ? cy : 0; }
        else if (C === 'S') { x2 = n() + ox; y2 = n() + oy; x = n() + ox; y = n() + oy; x1 = lastC ? 2 * cx - lastC.x : cx; y1 = lastC ? 2 * cy - lastC.y : cy; segs.push({ t: 'C', x1: x1, y1: y1, x2: x2, y2: y2, x: x, y: y }); lastC = { x: x2, y: y2 }; lastQ = null; cx = x; cy = y; ox = rel ? cx : 0; oy = rel ? cy : 0; }
        else if (C === 'Q') { x1 = n() + ox; y1 = n() + oy; x = n() + ox; y = n() + oy; segs.push({ t: 'Q', x1: x1, y1: y1, x: x, y: y }); lastQ = { x: x1, y: y1 }; lastC = null; cx = x; cy = y; ox = rel ? cx : 0; oy = rel ? cy : 0; }
        else if (C === 'T') { x = n() + ox; y = n() + oy; x1 = lastQ ? 2 * cx - lastQ.x : cx; y1 = lastQ ? 2 * cy - lastQ.y : cy; segs.push({ t: 'Q', x1: x1, y1: y1, x: x, y: y }); lastQ = { x: x1, y: y1 }; lastC = null; cx = x; cy = y; ox = rel ? cx : 0; oy = rel ? cy : 0; }
        else if (C === 'A') {
          var rx = n(), ry = n(), rot = n(), large = n(), sweep = n(); x = n() + ox; y = n() + oy;
          segs.push({ t: 'A', rx: rx, ry: ry, rot: rot, large: large ? 1 : 0, sweep: sweep ? 1 : 0, x: x, y: y }); cx = x; cy = y; ox = rel ? cx : 0; oy = rel ? cy : 0; lastC = lastQ = null;
        } else { i++; break; }
      } while (isNum());
    }
    return segs;
  };
  function f2(v) { return String(Math.round(v * 100) / 100); }
  P.stringify = function (segs) {
    return segs.map(function (s) {
      switch (s.t) {
        case 'M': return 'M' + f2(s.x) + ' ' + f2(s.y);
        case 'L': return 'L' + f2(s.x) + ' ' + f2(s.y);
        case 'C': return 'C' + f2(s.x1) + ' ' + f2(s.y1) + ' ' + f2(s.x2) + ' ' + f2(s.y2) + ' ' + f2(s.x) + ' ' + f2(s.y);
        case 'Q': return 'Q' + f2(s.x1) + ' ' + f2(s.y1) + ' ' + f2(s.x) + ' ' + f2(s.y);
        case 'A': return 'A' + f2(s.rx) + ' ' + f2(s.ry) + ' ' + f2(s.rot) + ' ' + s.large + ' ' + s.sweep + ' ' + f2(s.x) + ' ' + f2(s.y);
        default: return 'Z';
      }
    }).join('');
  };
  /* scale + translate path data */
  P.transform = function (d, sx, sy, tx, ty) {
    var segs = P.parse(d);
    segs.forEach(function (s) {
      ['x', 'x1', 'x2'].forEach(function (k) { if (s[k] != null) s[k] = s[k] * sx + (tx || 0); });
      ['y', 'y1', 'y2'].forEach(function (k) { if (s[k] != null) s[k] = s[k] * sy + (ty || 0); });
      if (s.t === 'A') { s.rx *= Math.abs(sx); s.ry *= Math.abs(sy); if ((sx < 0) !== (sy < 0)) s.sweep = s.sweep ? 0 : 1; }
    });
    return P.stringify(segs);
  };
  /* tangent direction of an arc at its start or end */
  function arcTangent(from, s, atEnd) {
    var phi = (s.rot || 0) * Math.PI / 180, cph = Math.cos(phi), sph = Math.sin(phi);
    var rx = Math.abs(s.rx), ry = Math.abs(s.ry);
    var dx2 = (from.x - s.x) / 2, dy2 = (from.y - s.y) / 2;
    var x1p = cph * dx2 + sph * dy2, y1p = -sph * dx2 + cph * dy2;
    if (!rx || !ry) return { x: s.x - from.x, y: s.y - from.y };
    var lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { var sq = Math.sqrt(lam); rx *= sq; ry *= sq; }
    var num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    var co = Math.sqrt(Math.max(0, num / (den || 1))) * (s.large === s.sweep ? -1 : 1);
    var cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    var th1 = Math.atan2((y1p - cyp) / ry, (x1p - cxp) / rx), th2 = Math.atan2((-y1p - cyp) / ry, (-x1p - cxp) / rx);
    var th = atEnd ? th2 : th1, sgn = s.sweep ? 1 : -1;
    var tx = -rx * Math.sin(th) * sgn, ty = ry * Math.cos(th) * sgn;
    return { x: cph * tx - sph * ty, y: sph * tx + cph * ty };
  }
  /* -> {start:{x,y,dx,dy}, end:{x,y,dx,dy}} where (dx,dy) is the unit tangent pointing along the path direction at that point */
  P.ends = function (segs) {
    var first = null, last = null, cur = null, startPt = null, i;
    for (i = 0; i < segs.length; i++) if (segs[i].t === 'M') { startPt = segs[i]; break; }
    if (!startPt) return null;
    function norm(dx, dy) { var l = Math.hypot(dx, dy) || 1; return { dx: dx / l, dy: dy / l }; }
    cur = { x: startPt.x, y: startPt.y };
    var sdir = null, edir = null, prev = cur;
    for (i = 0; i < segs.length; i++) {
      var s = segs[i], d = null, e = null;
      if (s.t === 'M') { prev = { x: s.x, y: s.y }; continue; }
      if (s.t === 'Z') continue;
      if (s.t === 'L') { d = { x: s.x - prev.x, y: s.y - prev.y }; e = d; }
      else if (s.t === 'C') {
        d = { x: s.x1 - prev.x, y: s.y1 - prev.y }; if (!d.x && !d.y) d = { x: s.x2 - prev.x, y: s.y2 - prev.y }; if (!d.x && !d.y) d = { x: s.x - prev.x, y: s.y - prev.y };
        e = { x: s.x - s.x2, y: s.y - s.y2 }; if (!e.x && !e.y) e = { x: s.x - s.x1, y: s.y - s.y1 }; if (!e.x && !e.y) e = { x: s.x - prev.x, y: s.y - prev.y };
      } else if (s.t === 'Q') {
        d = { x: s.x1 - prev.x, y: s.y1 - prev.y }; if (!d.x && !d.y) d = { x: s.x - prev.x, y: s.y - prev.y };
        e = { x: s.x - s.x1, y: s.y - s.y1 }; if (!e.x && !e.y) e = { x: s.x - prev.x, y: s.y - prev.y };
      } else if (s.t === 'A') { d = arcTangent(prev, s, false); e = arcTangent(prev, s, true); }
      if (d && !sdir && (d.x || d.y)) sdir = norm(d.x, d.y);
      if (e && (e.x || e.y)) { edir = norm(e.x, e.y); }
      prev = { x: s.x, y: s.y };
      last = prev;
    }
    if (!sdir || !last) return null;
    return { start: { x: startPt.x, y: startPt.y, dx: sdir.dx, dy: sdir.dy }, end: { x: last.x, y: last.y, dx: edir.dx, dy: edir.dy } };
  };
  /* shorten the start / end of a path by tStart / tEnd px (only straight & bezier end segments are trimmed) */
  P.trim = function (segs, tStart, tEnd, ends) {
    if (!ends) return segs;
    var out = segs.map(function (s) { return Object.assign({}, s); }), i;
    if (tStart > 0) {
      var m = -1; for (i = 0; i < out.length; i++) if (out[i].t === 'M') { m = i; break; }
      var nx = out[m + 1];
      if (m >= 0 && nx && nx.t !== 'A' && nx.t !== 'Z') {
        var len = Math.hypot(nx.x - out[m].x, nx.y - out[m].y);
        if (len > tStart * 1.5) { out[m].x += ends.start.dx * tStart; out[m].y += ends.start.dy * tStart; }
      }
    }
    if (tEnd > 0) {
      var li = -1; for (i = out.length - 1; i >= 0; i--) if (out[i].t !== 'Z' && out[i].t !== 'M') { li = i; break; }
      if (li > 0 && out[li].t !== 'A') {
        var pv = out[li - 1], px0 = pv.x, py0 = pv.y, sl = out[li];
        if (Math.hypot(sl.x - px0, sl.y - py0) > tEnd * 1.5) { sl.x -= ends.end.dx * tEnd; sl.y -= ends.end.dy * tEnd; }
      }
    }
    return out;
  };

  /* ------------------------------------------------------------------ pattern fills (8x8 bitmaps) */
  var bayer = (function () {
    var m = [[0, 2], [3, 1]];
    while (m.length < 8) {
      var n = m.length, o = [];
      for (var y = 0; y < n * 2; y++) { o.push([]); for (var x = 0; x < n * 2; x++) { var q = m[y % n][x % n] * 4, qx = x >= n ? 1 : 0, qy = y >= n ? 1 : 0; o[y].push(q + [0, 2, 3, 1][qy * 2 + qx]); } }
      m = o;
    }
    return m;
  })();
  function bm(fn) { var rows = []; for (var y = 0; y < 8; y++) { var s = ''; for (var x = 0; x < 8; x++) s += fn(x, y) ? '1' : '0'; rows.push(s); } return rows; }
  var PATTERNS = {};
  [[5, 5], [10, 10], [20, 20], [25, 25], [30, 30], [40, 40], [50, 50], [60, 60], [70, 70], [75, 75], [80, 80], [90, 90]].forEach(function (p) {
    var thr = Math.round(p[1] * 64 / 100);
    PATTERNS['pct' + p[0]] = bm(function (x, y) { return bayer[y][x] < thr; });
  });
  function lines(rowsOn) { return bm(function (x, y) { return rowsOn.indexOf(y) >= 0; }); }
  function cols(colsOn) { return bm(function (x, y) { return colsOn.indexOf(x) >= 0; }); }
  PATTERNS.ltHorz = lines([0, 4]); PATTERNS.horz = lines([0, 1, 4, 5]); PATTERNS.dkHorz = lines([0, 1, 2, 4, 5, 6]); PATTERNS.narHorz = lines([0, 2, 4, 6]);
  PATTERNS.dashHorz = bm(function (x, y) { return (y === 0 && x < 4) || (y === 4 && x >= 4); });
  PATTERNS.ltVert = cols([0, 4]); PATTERNS.vert = cols([0, 1, 4, 5]); PATTERNS.dkVert = cols([0, 1, 2, 4, 5, 6]); PATTERNS.narVert = cols([0, 2, 4, 6]);
  PATTERNS.dashVert = bm(function (x, y) { return (x === 0 && y < 4) || (x === 4 && y >= 4); });
  PATTERNS.ltUpDiag = bm(function (x, y) { return (x + y) % 4 === 3; }); PATTERNS.ltDnDiag = bm(function (x, y) { return (x - y + 8) % 4 === 0; });
  PATTERNS.dkUpDiag = bm(function (x, y) { return (x + y) % 4 < 2; }); PATTERNS.dkDnDiag = bm(function (x, y) { return (x - y + 8) % 4 < 2; });
  PATTERNS.wdUpDiag = bm(function (x, y) { return (x + y) % 8 < 3; }); PATTERNS.wdDnDiag = bm(function (x, y) { return (x - y + 8) % 8 < 3; });
  PATTERNS.upDiag = bm(function (x, y) { return (x + y) % 8 < 2; }); PATTERNS.dnDiag = bm(function (x, y) { return (x - y + 8) % 8 < 2; });
  PATTERNS.dashUpDiag = bm(function (x, y) { return (x + y) % 4 === 3 && ((x >> 1) + (y >> 1)) % 2 === 0; });
  PATTERNS.dashDnDiag = bm(function (x, y) { return (x - y + 8) % 4 === 0 && ((x >> 1) + (y >> 1)) % 2 === 0; });
  PATTERNS.cross = bm(function (x, y) { return x === 0 || y === 0; });
  PATTERNS.smGrid = bm(function (x, y) { return x % 4 === 0 || y % 4 === 0; });
  PATTERNS.lgGrid = bm(function (x, y) { return x < 2 || y < 2; });
  PATTERNS.dotGrid = bm(function (x, y) { return (y % 4 === 0 && x % 2 === 0) || (x % 4 === 0 && y % 2 === 0); });
  PATTERNS.diagCross = bm(function (x, y) { return (x + y) % 8 === 0 || (x - y + 8) % 8 === 0; });
  PATTERNS.trellis = bm(function (x, y) { return (x + y) % 4 < 2 || (x - y + 8) % 4 < 2 ? ((x + y) % 4 < 2) !== ((x - y + 8) % 4 < 2) : false; });
  PATTERNS.smCheck = bm(function (x, y) { return ((x >> 1) + (y >> 1)) % 2 === 0; });
  PATTERNS.lgCheck = bm(function (x, y) { return ((x >> 2) + (y >> 2)) % 2 === 0; });
  var CONF = ['1000000100', '0010000010'];
  PATTERNS.smConfetti = bm(function (x, y) { return [[0, 0], [4, 1], [2, 2], [6, 3], [1, 4], [5, 5], [3, 6], [7, 7]].some(function (p) { return p[0] === x && p[1] === y; }); });
  PATTERNS.lgConfetti = bm(function (x, y) { return [[0, 0], [4, 1], [2, 3], [6, 4], [1, 5], [5, 6], [3, 7]].some(function (p) { return (x === p[0] || x === (p[0] + 1) % 8) && (y === p[1] || y === (p[1] + 1) % 8) && (x - p[0] + 8) % 8 < 2 && (y - p[1] + 8) % 8 < 2; }); });
  PATTERNS.zigZag = bm(function (x, y) { var t = y < 4 ? y : 8 - y; return x === (t * 2) % 8 || x === (t * 2 + 1) % 8 && false || x === (t * 2 + 8 - 0) % 8; });
  PATTERNS.wave = bm(function (x, y) { return y === Math.round(3 + 2 * Math.sin(x * Math.PI / 4)) % 8; });
  PATTERNS.weave = bm(function (x, y) { var bx = x >> 2, by = y >> 2; return (bx + by) % 2 === 0 ? (y % 2 === 0) : (x % 2 === 0); });
  PATTERNS.plaid = bm(function (x, y) { return y < 2 || x < 2 ? true : (x + y) % 2 === 0 && x < 6 && y < 6 && false; });
  PATTERNS.plaid = bm(function (x, y) { return (y >> 1) % 2 === 0 && (x + y) % 2 === 0 ? true : (x >> 1) % 2 === 1 && (x + y) % 2 === 1; });
  PATTERNS.divot = bm(function (x, y) { var q = [[1, 0], [0, 1], [1, 1], [2, 1], [5, 4], [4, 5], [5, 5], [6, 5]]; return q.some(function (p) { return p[0] === x && p[1] === y; }); });
  PATTERNS.sphere = bm(function (x, y) { var ring = ['0110', '1001', '1001', '0110']; return ring[y % 4].charAt(x % 4) === '1'; });
  PATTERNS.shingle = bm(function (x, y) { return (y % 4 === 3) || ((x + (y >> 2) * 4 + (y % 4)) % 8 === 0 && y % 4 !== 3); });
  PATTERNS.solidDmnd = bm(function (x, y) { return Math.abs(((x + 4) % 8) - 4) + Math.abs(((y + 4) % 8) - 4) <= 3; });
  PATTERNS.openDmnd = bm(function (x, y) { return Math.abs(((x + 4) % 8) - 4) + Math.abs(((y + 4) % 8) - 4) === 3; });
  PATTERNS.dotDmnd = bm(function (x, y) { return (x % 4 === 0 && y % 4 === 0) || (x % 4 === 2 && y % 4 === 2); });
  PATTERNS.horzBrick = bm(function (x, y) { return y % 4 === 0 || (x === (y < 4 ? 0 : 4)); });
  PATTERNS.diagBrick = bm(function (x, y) { return (x + y) % 4 === 0 || (x - y + 8) % 8 === 0 && false || ((x + y) % 8 === 2 && y % 2 === 0); });
  fx.PATTERNS = PATTERNS;

  function patternPathD(name) {
    var rows = PATTERNS[name] || PATTERNS.pct50, d = '';
    for (var y = 0; y < 8; y++) {
      var x = 0, row = rows[y];
      while (x < 8) {
        if (row.charAt(x) === '1') { var s = x; while (x < 8 && row.charAt(x) === '1') x++; d += 'M' + s + ' ' + y + 'h' + (x - s) + 'v1h-' + (x - s) + 'z'; }
        else x++;
      }
    }
    return d;
  }
  /* inner markup (no wrapper) for an 8x8 pattern tile */
  function patternTile(f, theme) {
    var fg = cp(f.fg == null ? '#000000' : f.fg, theme), bg = cp(f.bg == null ? '#ffffff' : f.bg, theme);
    return '<rect width="8" height="8" fill="' + bg.hex + '"' + (bg.a < 1 ? ' fill-opacity="' + r3(bg.a) + '"' : '') + '/>' +
      '<path shape-rendering="crispEdges" d="' + patternPathD(f.pattern) + '" fill="' + fg.hex + '"' + (fg.a < 1 ? ' fill-opacity="' + r3(fg.a) + '"' : '') + '/>';
  }
  fx.patternTileSvg = function (f, theme) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8">' + patternTile(f, theme) + '</svg>';
  };

  /* ------------------------------------------------------------------ image helpers */
  var sizeCache = {}, sizeWait = {};
  /* natural size of an image url (null until known; triggers a load and calls cb when known) */
  fx.imgSize = function (url, cb) {
    if (!url) return null;
    if (sizeCache[url]) return sizeCache[url];
    if (!sizeWait[url]) {
      sizeWait[url] = [];
      var im = new Image();
      im.onload = function () { sizeCache[url] = { w: im.naturalWidth || 100, h: im.naturalHeight || 100 }; var w = sizeWait[url]; delete sizeWait[url]; w.forEach(function (f) { try { f(sizeCache[url]); } catch (e) { /* ignore */ } }); };
      im.onerror = function () { sizeCache[url] = { w: 100, h: 100 }; var w = sizeWait[url]; delete sizeWait[url]; w.forEach(function (f) { try { f(sizeCache[url]); } catch (e) { /* ignore */ } }); };
      im.src = url;
    }
    if (cb) sizeWait[url].push(cb);
    return null;
  };
  function mediaUrl(src) { return SW.media && SW.media.url ? SW.media.url(src) : (src || ''); }
  fx.mediaUrl = mediaUrl;

  /* ------------------------------------------------------------------ gradients */
  function sortedStops(f) {
    var st = (f.stops || []).slice().sort(function (a, b) { return a.pos - b.pos; });
    if (!st.length) st = [{ pos: 0, color: '#ffffff' }, { pos: 1, color: '#000000' }];
    if (st.length === 1) st = [{ pos: 0, color: st[0].color }, { pos: 1, color: st[0].color }];
    return st;
  }
  function stopsSvg(f, theme, mul) {
    return sortedStops(f).map(function (s) {
      var c = cp(s.color, theme), a = c.a * (mul == null ? 1 : mul);
      return '<stop offset="' + r3(U.clamp(s.pos, 0, 1)) + '" stop-color="' + c.hex + '"' + (a < 0.999 ? ' stop-opacity="' + r3(a) + '"' : '') + '/>';
    }).join('');
  }
  function stopsCss(f, theme, mul) {
    return sortedStops(f).map(function (s) { return ccss(s.color, theme, mul) + ' ' + r3(U.clamp(s.pos, 0, 1) * 100) + '%'; }).join(',');
  }
  function focus(f) {
    var r = f.fillToRect || f.focus;
    if (r) return { x: ((r.l || 0) + (1 - (r.r || 0))) / 2, y: ((r.t || 0) + (1 - (r.b || 0))) / 2 };
    return { x: 0.5, y: 0.5 };
  }
  /* the four-triangle construction of a rectangular gradient inside a 0..100 box (preserveAspectRatio none) */
  function rectGradMarkup(f, theme, mul, uid) {
    var st = stopsSvg(f, theme, mul), out = '<defs>';
    // top/bottom triangles: gradient along y; left/right along x. offset runs 0 (centre) -> 1 (edge)
    out += '<linearGradient id="' + uid + 't" x1="0" y1="50" x2="0" y2="0" gradientUnits="userSpaceOnUse">' + st + '</linearGradient>';
    out += '<linearGradient id="' + uid + 'b" x1="0" y1="50" x2="0" y2="100" gradientUnits="userSpaceOnUse">' + st + '</linearGradient>';
    out += '<linearGradient id="' + uid + 'l" x1="50" y1="0" x2="0" y2="0" gradientUnits="userSpaceOnUse">' + st + '</linearGradient>';
    out += '<linearGradient id="' + uid + 'r" x1="50" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">' + st + '</linearGradient></defs>';
    out += '<polygon points="0,0 100,0 50,50" fill="url(#' + uid + 't)"/><polygon points="0,100 100,100 50,50" fill="url(#' + uid + 'b)"/>' +
      '<polygon points="0,0 0,100 50,50" fill="url(#' + uid + 'l)"/><polygon points="100,0 100,100 50,50" fill="url(#' + uid + 'r)"/>';
    return out;
  }

  /* ------------------------------------------------------------------ SVG paint (fill) */
  /* Returns {paint:'url(#id)'|'#hex'|'none', opacity:n|null, defs:'<...>'}. w,h = box the fill is laid out in (shape box). */
  fx.svgFill = function (f, theme, w, h, onImgSize) {
    if (!f || f.type === 'none') return { paint: 'none', opacity: null, defs: '' };
    var am = f.alpha == null ? 1 : f.alpha, id, c;
    if (f.type === 'solid') { c = cp(f.color, theme); return { paint: c.a <= 0 ? 'none' : c.hex, opacity: c.a * am < 0.999 ? r3(c.a * am) : null, defs: '' }; }
    if (f.type === 'gradient') {
      id = fx.nid();
      var kind = f.kind || 'linear', st = stopsSvg(f, theme, am);
      if (kind === 'linear') {
        var a = U.rad(f.angle == null ? 90 : f.angle), dx = Math.cos(a), dy = Math.sin(a), half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = w / 2, cy = h / 2;
        return { paint: 'url(#' + id + ')', opacity: null, defs: '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + r3(cx - dx * half) + '" y1="' + r3(cy - dy * half) + '" x2="' + r3(cx + dx * half) + '" y2="' + r3(cy + dy * half) + '">' + st + '</linearGradient>' };
      }
      if (kind === 'radial' || kind === 'path') {
        var fo = focus(f);
        return { paint: 'url(#' + id + ')', opacity: null, defs: '<radialGradient id="' + id + '" gradientUnits="objectBoundingBox" cx="' + r3(fo.x) + '" cy="' + r3(fo.y) + '" r="' + (fo.x === 0.5 && fo.y === 0.5 ? 0.7071 : r3(Math.max(0.5 + Math.abs(fo.x - 0.5), 0.5 + Math.abs(fo.y - 0.5)) * 1.4142)) + '" fx="' + r3(fo.x) + '" fy="' + r3(fo.y) + '">' + st + '</radialGradient>' };
      }
      // rect
      var uid = fx.nid();
      return { paint: 'url(#' + id + ')', opacity: null, defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" x="0" y="0" width="' + r3(w) + '" height="' + r3(h) + '" viewBox="0 0 100 100" preserveAspectRatio="none">' + rectGradMarkup(f, theme, am, uid) + '</pattern>' };
    }
    if (f.type === 'pattern') {
      id = fx.nid();
      return { paint: 'url(#' + id + ')', opacity: am < 0.999 ? r3(am) : null, defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="8" height="8">' + patternTile(f, theme) + '</pattern>' };
    }
    if (f.type === 'image') {
      id = fx.nid();
      var url = mediaUrl(f.src), fo2 = f.offset || {};
      if (f.mode === 'tile') {
        var sz = fx.imgSize(url, onImgSize ? function () { onImgSize(id); } : null), sc = f.scale || {}, tw = (sz ? sz.w : 128) * (sc.x == null ? 1 : sc.x), th = (sz ? sz.h : 128) * (sc.y == null ? 1 : sc.y);
        var ox = (f.offsetX || 0) , oy = (f.offsetY || 0);
        return { paint: 'url(#' + id + ')', opacity: am < 0.999 ? r3(am) : null, defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" x="' + ox + '" y="' + oy + '" width="' + r3(tw) + '" height="' + r3(th) + '"><image href="' + esc(url) + '" width="' + r3(tw) + '" height="' + r3(th) + '" preserveAspectRatio="none"/></pattern>' };
      }
      var l = fo2.l || 0, t = fo2.t || 0, rr = fo2.r || 0, b = fo2.b || 0;
      return { paint: 'url(#' + id + ')', opacity: am < 0.999 ? r3(am) : null, defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" x="0" y="0" width="' + r3(w) + '" height="' + r3(h) + '"><image href="' + esc(url) + '" x="' + r3(l * w) + '" y="' + r3(t * h) + '" width="' + r3(w * (1 - l - rr)) + '" height="' + r3(h * (1 - t - b)) + '" preserveAspectRatio="none"/></pattern>' };
    }
    return { paint: 'none', opacity: null, defs: '' };
  };

  /* ------------------------------------------------------------------ CSS fill */
  function dataSvg(svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/"/g, '%22') + '")'; }
  R.fillCss = function (f, ctx, w, h) {
    var theme = ctx && ctx.theme, pairs = [];
    if (!f || f.type === 'none' || f.type == null) return CssResult([['background', 'transparent']]);
    var am = f.alpha == null ? 1 : f.alpha;
    if (f.type === 'solid') return CssResult([['background', ccss(f.color, theme, am)]]);
    if (f.type === 'gradient') {
      var kind = f.kind || 'linear';
      if (kind === 'linear') return CssResult([['background', 'linear-gradient(' + r3((f.angle == null ? 90 : f.angle) + 90) + 'deg,' + stopsCss(f, theme, am) + ')']]);
      if (kind === 'radial' || kind === 'path') { var fo = focus(f); return CssResult([['background', 'radial-gradient(ellipse farthest-corner at ' + r3(fo.x * 100) + '% ' + r3(fo.y * 100) + '%,' + stopsCss(f, theme, am) + ')']]); }
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">' + rectGradMarkup(f, theme, am, 'g') + '</svg>';
      return CssResult([['background', dataSvg(svg) + ' center/100% 100% no-repeat']]);
    }
    if (f.type === 'pattern') {
      pairs.push(['background', dataSvg(fx.patternTileSvg(f, theme)) + ' 0 0/8px 8px repeat']);
      pairs.push(['imageRendering', 'pixelated']);
      return CssResult(pairs);
    }
    if (f.type === 'image') {
      var url = mediaUrl(f.src);
      if (f.mode === 'tile') {
        var sz = fx.imgSize(url), sc = f.scale || {};
        return CssResult([['background', 'url("' + url + '") 0 0/' + (sz ? r3(sz.w * (sc.x == null ? 1 : sc.x)) + 'px ' + r3(sz.h * (sc.y == null ? 1 : sc.y)) + 'px' : 'auto') + ' repeat']]);
      }
      var o = f.offset || {}, l = o.l || 0, t = o.t || 0, rr = o.r || 0, b = o.b || 0;
      if (l || t || rr || b) {
        // position the stretched image inside the box using percentages of the *remaining* space
        var bw = 1 - l - rr, bh = 1 - t - b, px = bw >= 1 ? 0 : l / (1 - bw) * 100, py = bh >= 1 ? 0 : t / (1 - bh) * 100;
        return CssResult([['background', 'url("' + url + '") ' + r3(px) + '% ' + r3(py) + '%/' + r3(bw * 100) + '% ' + r3(bh * 100) + '% no-repeat']]);
      }
      return CssResult([['background', 'url("' + url + '") center/100% 100% no-repeat']]);
    }
    return CssResult([['background', 'transparent']]);
  };

  /* ------------------------------------------------------------------ lines */
  var DASH = { solid: null, sysDot: [1, 1], sysDash: [3, 1], dash: [4, 3], dashDot: [4, 3, 1, 3], lgDash: [8, 3], lgDashDot: [8, 3, 1, 3], lgDashDotDot: [8, 3, 1, 3, 1, 3], sysDashDot: [3, 1, 1, 1], sysDashDotDot: [3, 1, 1, 1, 1, 1], dot: [1, 3], custom: null };
  fx.lineWidthPx = function (line) { return line && line.type !== 'none' ? Math.max(0, (line.w == null ? 1 : line.w) * PX) : 0; };
  fx.dashArray = function (line, wpx) {
    var d = DASH[line.dash || 'solid'];
    if (line.dashArray && line.dashArray.length) d = line.dashArray;
    if (!d) return null;
    var u = Math.max(wpx, 1), round = line.cap === 'round' || line.cap === 'square';
    return d.map(function (v, i) {
      var len = v * u;
      if (round) len = i % 2 === 0 ? Math.max(0.01, len - u) : len + u;     // caps extend dashes by w/2 on each side
      return r3(len);
    }).join(' ');
  };
  var CAP = { flat: 'butt', round: 'round', square: 'square' };
  var COMPOUND = { dbl: [1, 1, 1], thickThin: [1, 1, 1], thinThick: [1, 1, 1], tri: [1, 1, 2, 1, 1] };   // symmetric strips (line,gap,line..) ; thickThin/thinThick approximated as dbl
  /* SVG stroke attributes for a line. Returns {attrs:'stroke=... ', defs:'', compound:null|{...}, wpx} */
  fx.svgStroke = function (line, theme, w, h) {
    if (!line || line.type === 'none') return { attrs: 'stroke="none"', defs: '', wpx: 0, none: true };
    var wpx = fx.lineWidthPx(line), paint, op = null, defs = '';
    if (line.type === 'gradient' && line.stops) { var g = fx.svgFill({ type: 'gradient', kind: line.kind || 'linear', angle: line.angle, stops: line.stops }, theme, w, h); paint = g.paint; defs = g.defs; }
    else { var c = cp(line.color == null ? '#000000' : line.color, theme); paint = c.hex; if (c.a < 0.999) op = c.a; if (c.a <= 0) return { attrs: 'stroke="none"', defs: '', wpx: 0, none: true }; }
    var a = 'stroke="' + paint + '" stroke-width="' + r3(wpx) + '"';
    if (op != null) a += ' stroke-opacity="' + r3(op) + '"';
    a += ' stroke-linecap="' + (CAP[line.cap] || 'butt') + '"';
    var j = line.join || 'round';
    a += ' stroke-linejoin="' + (j === 'miter' ? 'miter' : j === 'bevel' ? 'bevel' : 'round') + '"' + (j === 'miter' ? ' stroke-miterlimit="8"' : '');
    var da = fx.dashArray(line, wpx); if (da) a += ' stroke-dasharray="' + da + '"';
    return { attrs: a, defs: defs, wpx: wpx, paint: paint, op: op, compound: COMPOUND[line.compound] || null };
  };

  R.lineCss = function (line, ctx) {
    var theme = ctx && ctx.theme;
    if (!line || line.type === 'none' || line.type == null) return CssResult([['border', 'none']]);
    var wpx = Math.max(fx.lineWidthPx(line), 0), col = line.color;
    if (line.type === 'gradient' && line.stops && line.stops.length) col = line.stops[0].color;
    var style = 'solid';
    if (line.compound && line.compound !== 'sng') { style = 'double'; wpx = Math.max(wpx, 3); }
    else if (line.dash && line.dash !== 'solid') style = (line.dash === 'sysDot' || line.dash === 'dot') ? (line.cap === 'round' ? 'dotted' : 'dotted') : 'dashed';
    return CssResult([['border', r3(wpx) + 'px ' + style + ' ' + ccss(col == null ? '#000000' : col, theme)]]);
  };

  /* ------------------------------------------------------------------ arrowheads */
  var AW = { sm: 2, med: 3, lg: 5 };
  /* returns {markup, trimStart, trimEnd}. ends = P.ends(segs). */
  fx.arrowheads = function (line, ends, stroke) {
    var out = { markup: '', trimStart: 0, trimEnd: 0 };
    if (!line || !ends || stroke.none) return out;
    var lw = Math.max(stroke.wpx, 2), col = stroke.paint, op = stroke.op;
    function one(spec, pt, sign) {
      if (!spec || !spec.type || spec.type === 'none') return 0;
      var W = (AW[spec.w] || 3) * lw, L = (AW[spec.len] || 3) * lw;
      var ux = -pt.dx * sign, uy = -pt.dy * sign;            // unit vector pointing out of the line end (the arrow points this way)
      var nx = -uy, ny = ux, tx = pt.x, ty = pt.y;
      function pnt(a, b) { return r3(tx - ux * a + nx * b) + ',' + r3(ty - uy * a + ny * b); }
      var fillAttr = 'fill="' + col + '"' + (op != null ? ' fill-opacity="' + r3(op) + '"' : '') + ' stroke="none"';
      var trim = 0;
      switch (spec.type) {
        case 'triangle': out.markup += '<polygon ' + fillAttr + ' points="' + pnt(0, 0) + ' ' + pnt(L, W / 2) + ' ' + pnt(L, -W / 2) + '"/>'; trim = L - 0.6; break;
        case 'stealth': out.markup += '<polygon ' + fillAttr + ' points="' + pnt(0, 0) + ' ' + pnt(L, W / 2) + ' ' + pnt(L * 0.68, 0) + ' ' + pnt(L, -W / 2) + '"/>'; trim = L * 0.68 - 0.6; break;
        case 'diamond': out.markup += '<polygon ' + fillAttr + ' points="' + pnt(-L / 2, 0) + ' ' + pnt(0, W / 2) + ' ' + pnt(L / 2, 0) + ' ' + pnt(0, -W / 2) + '"/>'; trim = 0; break;
        case 'oval': {
          var ang = Math.atan2(uy, ux) * 180 / Math.PI;
          out.markup += '<ellipse ' + fillAttr + ' cx="' + r3(tx) + '" cy="' + r3(ty) + '" rx="' + r3(L / 2) + '" ry="' + r3(W / 2) + '" transform="rotate(' + r3(ang) + ' ' + r3(tx) + ' ' + r3(ty) + ')"/>'; trim = 0; break;
        }
        case 'arrow': default:
          out.markup += '<polyline fill="none" stroke="' + col + '"' + (op != null ? ' stroke-opacity="' + r3(op) + '"' : '') + ' stroke-width="' + r3(lw) + '" stroke-linejoin="miter" stroke-miterlimit="8" stroke-linecap="butt" points="' + pnt(L, W / 2) + ' ' + pnt(0, 0) + ' ' + pnt(L, -W / 2) + '"/>';
          trim = lw * 0.5; break;
      }
      return Math.max(0, trim);
    }
    out.trimStart = one(line.head, ends.start, -1);
    out.trimEnd = one(line.tail, ends.end, 1);
    return out;
  };

  /* ------------------------------------------------------------------ effects */
  function shadowOffset(sh, el, ctx) {
    var d = (sh.dist || 0) * PX, a = U.rad(sh.angle == null ? 45 : sh.angle), dx = d * Math.cos(a), dy = d * Math.sin(a);
    if (el && sh.rotWithShape) return { dx: dx, dy: dy };
    var rot = ((el && el.rot) || 0) + ((ctx && ctx.accRot) || 0);
    if (el && (rot || el.flipH || el.flipV)) {
      var r = U.rad(-rot), c = Math.cos(r), s = Math.sin(r), lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (el.flipH) lx = -lx; if (el.flipV) ly = -ly; dx = lx; dy = ly;
    }
    return { dx: dx, dy: dy };
  }
  fx.shadowOffset = shadowOffset;
  fx.hasEffects = function (e) { return !!(e && (e.shadow || e.glow || e.softEdge || e.reflection || e.bevel || e.rot3d)); };

  /* CSS (HTML level) effects: drop-shadow / glow filters, reflection, soft-edge mask, 3-D transform.
     opts.skip = {shadow,glow,softEdge,bevel,inner} flags to skip those handled elsewhere (SVG). */
  R.effectsCss = function (e, ctx, el, skip) {
    var pairs = [];
    if (!e) return CssResult(pairs);
    skip = skip || {};
    var theme = ctx && ctx.theme, filters = [];
    var sh = e.shadow;
    if (sh && !skip.shadow && sh.type !== 'inner') {
      var o = shadowOffset(sh, el, ctx), c = ccss(sh.color == null ? '#000000' : sh.color, theme, sh.alpha == null ? (sh.color && sh.color.alpha != null ? 1 : 0.4) : sh.alpha);
      filters.push('drop-shadow(' + r3(o.dx) + 'px ' + r3(o.dy) + 'px ' + r3((sh.blur || 0) * PX) + 'px ' + c + ')');
    }
    if (e.glow && !skip.glow) {
      var gc = ccss(e.glow.color == null ? '#ffc000' : e.glow.color, theme, e.glow.color && e.glow.color.alpha != null ? 1 : 0.5), gr = (e.glow.radius || 0) * PX;
      filters.push('drop-shadow(0 0 ' + r3(gr * 0.6) + 'px ' + gc + ')', 'drop-shadow(0 0 ' + r3(gr * 0.6) + 'px ' + gc + ')');
    }
    if (filters.length) pairs.push(['filter', filters.join(' ')]);
    if (e.reflection) {
      var rf = e.reflection, sz = U.clamp(rf.size == null ? 0.5 : rf.size, 0.01, 1) * 100, sa = rf.startAlpha == null ? 0.5 : rf.startAlpha, ea = rf.endAlpha == null ? 0 : rf.endAlpha;
      pairs.push(['webkitBoxReflect', 'below ' + r3((rf.dist || 0) * PX) + 'px linear-gradient(to bottom, rgba(255,255,255,' + r3(sa) + ') 0%, rgba(255,255,255,' + r3(ea) + ') ' + r3(sz) + '%, rgba(255,255,255,0) ' + r3(sz) + '%)']);
    }
    if (e.softEdge && !skip.softEdge) {
      var s = e.softEdge * PX, g = 'transparent 0, #000 ' + r3(s) + 'px, #000 calc(100% - ' + r3(s) + 'px), transparent 100%';
      var mask = 'linear-gradient(to right,' + g + '),linear-gradient(to bottom,' + g + ')';
      pairs.push(['webkitMaskImage', mask], ['maskImage', mask], ['webkitMaskComposite', 'source-in'], ['maskComposite', 'intersect']);
    }
    if (e.rot3d && (e.rot3d.x || e.rot3d.y || e.rot3d.z)) {
      var r3d = e.rot3d, per = r3d.persp == null ? 0 : r3d.persp;
      pairs.push(['transform', (per ? 'perspective(' + r3(Math.max(100, per * PX * 10)) + 'px) ' : 'perspective(1500px) ') + 'rotateX(' + r3(-(r3d.x || 0)) + 'deg) rotateY(' + r3(r3d.y || 0) + 'deg) rotateZ(' + r3(r3d.z || 0) + 'deg)']);
    }
    return CssResult(pairs);
  };

  /* SVG filter chain for shape geometry. Returns {defs, id} or null. w,h = shape box (filter region is padded). */
  fx.svgEffects = function (e, el, ctx, w, h) {
    if (!e || !(e.shadow || e.glow || e.softEdge || e.bevel)) return null;
    var theme = ctx && ctx.theme, id = fx.nid(), body = '', cur = 'SourceGraphic', n = 0, pad = 8;
    function nm() { return 'f' + (++n); }
    if (e.softEdge) {
      var r = e.softEdge * PX, a = nm(), b = nm(), c = nm();
      body += '<feMorphology in="SourceAlpha" operator="erode" radius="' + r3(r * 0.9) + '" result="' + a + '"/><feGaussianBlur in="' + a + '" stdDeviation="' + r3(r * 0.55) + '" result="' + b + '"/><feComposite in="' + cur + '" in2="' + b + '" operator="in" result="' + c + '"/>';
      cur = c;
    }
    if (e.bevel) {
      var bw = Math.max(1, (e.bevel.w == null ? 6 : e.bevel.w) * PX), bh = Math.max(1, (e.bevel.h == null ? 6 : e.bevel.h) * PX), b1 = nm(), b2 = nm(), b3 = nm(), b4 = nm();
      body += '<feGaussianBlur in="SourceAlpha" stdDeviation="' + r3(bw * 0.45) + '" result="' + b1 + '"/>' +
        '<feSpecularLighting in="' + b1 + '" surfaceScale="' + r3(bh * 0.7) + '" specularConstant="0.9" specularExponent="22" lighting-color="#ffffff" result="' + b2 + '"><feDistantLight azimuth="225" elevation="48"/></feSpecularLighting>' +
        '<feComposite in="' + b2 + '" in2="SourceAlpha" operator="in" result="' + b3 + '"/>' +
        '<feComposite in="' + cur + '" in2="' + b3 + '" operator="arithmetic" k1="0" k2="1" k3="0.85" k4="0" result="' + b4 + '"/>';
      cur = b4;
    }
    if (e.shadow && e.shadow.type === 'inner') {
      var sh = e.shadow, o = shadowOffset(sh, el, ctx), sc = cp(sh.color == null ? '#000000' : sh.color, theme), sa = sc.a * (sh.alpha == null ? (sh.color && sh.color.alpha != null ? 1 : 0.5) : sh.alpha);
      var i1 = nm(), i2 = nm(), i3 = nm(), i4 = nm(), i5 = nm(), i6 = nm();
      body += '<feComponentTransfer in="SourceAlpha" result="' + i1 + '"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>' +
        '<feGaussianBlur in="' + i1 + '" stdDeviation="' + r3(Math.max(0.01, (sh.blur || 0) * PX / 2)) + '" result="' + i2 + '"/>' +
        '<feOffset in="' + i2 + '" dx="' + r3(o.dx) + '" dy="' + r3(o.dy) + '" result="' + i3 + '"/>' +
        '<feFlood flood-color="' + sc.hex + '" flood-opacity="' + r3(sa) + '" result="' + i4 + '"/>' +
        '<feComposite in="' + i4 + '" in2="' + i3 + '" operator="in" result="' + i5 + '"/>' +
        '<feComposite in="' + i5 + '" in2="SourceAlpha" operator="in" result="' + i6 + '"/>' +
        '<feMerge result="' + nm() + '"><feMergeNode in="' + cur + '"/><feMergeNode in="' + i6 + '"/></feMerge>';
      cur = 'f' + n;
    }
    var behind = [];
    if (e.glow) {
      var gr = (e.glow.radius || 0) * PX, gc = cp(e.glow.color == null ? '#ffc000' : e.glow.color, theme), ga = gc.a * (e.glow.color && e.glow.color.alpha != null ? 1 : 0.55);
      var g1 = nm(), g2 = nm(), g3 = nm(), g4 = nm();
      body += '<feMorphology in="SourceAlpha" operator="dilate" radius="' + r3(Math.max(0.01, gr * 0.5)) + '" result="' + g1 + '"/>' +
        '<feGaussianBlur in="' + g1 + '" stdDeviation="' + r3(Math.max(0.01, gr * 0.3)) + '" result="' + g2 + '"/>' +
        '<feFlood flood-color="' + gc.hex + '" flood-opacity="' + r3(ga) + '" result="' + g3 + '"/>' +
        '<feComposite in="' + g3 + '" in2="' + g2 + '" operator="in" result="' + g4 + '"/>';
      behind.push(g4); pad += gr * 1.2;
    }
    if (e.shadow && e.shadow.type !== 'inner') {
      var os = e.shadow, oo = shadowOffset(os, el, ctx), oc = cp(os.color == null ? '#000000' : os.color, theme), oa = oc.a * (os.alpha == null ? (os.color && os.color.alpha != null ? 1 : 0.4) : os.alpha);
      var s1 = nm(), s2 = nm(), s3 = nm(), s4 = nm(), sc2 = os.scale == null ? 1 : os.scale, bl = Math.max(0.01, (os.blur || 0) * PX / 2);
      body += '<feGaussianBlur in="SourceAlpha" stdDeviation="' + r3(bl) + '" result="' + s1 + '"/>' +
        '<feOffset in="' + s1 + '" dx="' + r3(oo.dx) + '" dy="' + r3(oo.dy) + '" result="' + s2 + '"/>' +
        '<feFlood flood-color="' + oc.hex + '" flood-opacity="' + r3(oa) + '" result="' + s3 + '"/>' +
        '<feComposite in="' + s3 + '" in2="' + s2 + '" operator="in" result="' + s4 + '"/>';
      behind.push(s4); pad += Math.hypot(oo.dx, oo.dy) + bl * 3 + (sc2 > 1 ? 10 : 0);
    }
    if (e.shadow && e.shadow.type === 'inner') pad += 2;
    var merge = '<feMerge>';
    behind.forEach(function (b) { merge += '<feMergeNode in="' + b + '"/>'; });
    merge += '<feMergeNode in="' + cur + '"/></feMerge>';
    var defs = '<filter id="' + id + '" filterUnits="userSpaceOnUse" x="' + r3(-pad) + '" y="' + r3(-pad) + '" width="' + r3(w + pad * 2) + '" height="' + r3(h + pad * 2) + '" color-interpolation-filters="sRGB">' + body + merge + '</filter>';
    return { id: id, defs: defs };
  };

  /* ------------------------------------------------------------------ image filters (CSS + SVG) */
  /* -> {css:'filter value'|'', svg:'<svg ...>filter defs</svg>'|'' , opacity:n|null} */
  fx.imageFilter = function (fxo, theme) {
    var out = { css: '', svg: '', opacity: null };
    if (!fxo) return out;
    var parts = [], id, defs = '', chain = '', cur = 'SourceGraphic', n = 0;
    function nm() { return 'p' + (++n); }
    var br = fxo.brightness || 0, ct = fxo.contrast || 0, rc = fxo.recolor, art = fxo.artistic;
    if (br || ct || (rc && rc.kind === 'duotone') || fxo.sharpen) {
      id = fx.nid();
      if (br || ct) {
        var slope = ct >= 0 ? 1 / (1 - Math.min(ct, 0.95)) : 1 + ct, icpt = 0.5 - 0.5 * slope + br, r = nm();
        chain += '<feComponentTransfer in="' + cur + '" result="' + r + '"><feFuncR type="linear" slope="' + r3(slope) + '" intercept="' + r3(icpt) + '"/><feFuncG type="linear" slope="' + r3(slope) + '" intercept="' + r3(icpt) + '"/><feFuncB type="linear" slope="' + r3(slope) + '" intercept="' + r3(icpt) + '"/></feComponentTransfer>';
        cur = r;
      }
      if (rc && rc.kind === 'duotone') {
        var c1 = cp(rc.color == null ? '#1f3864' : rc.color, theme), c2 = rc.color2 != null ? cp(rc.color2, theme) : null;
        function tv(chan) { return chan; }
        var dark = c2 ? c1 : { o: { r: c1.o.r * 0.25, g: c1.o.g * 0.25, b: c1.o.b * 0.25 } }, light = c2 ? c2 : { o: { r: c1.o.r + (255 - c1.o.r) * 0.85, g: c1.o.g + (255 - c1.o.g) * 0.85, b: c1.o.b + (255 - c1.o.b) * 0.85 } };
        var g1 = nm(), g2 = nm();
        chain += '<feColorMatrix in="' + cur + '" type="matrix" values="0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0" result="' + g1 + '"/>' +
          '<feComponentTransfer in="' + g1 + '" result="' + g2 + '"><feFuncR type="table" tableValues="' + r3(dark.o.r / 255) + ' ' + r3(light.o.r / 255) + '"/><feFuncG type="table" tableValues="' + r3(dark.o.g / 255) + ' ' + r3(light.o.g / 255) + '"/><feFuncB type="table" tableValues="' + r3(dark.o.b / 255) + ' ' + r3(light.o.b / 255) + '"/></feComponentTransfer>';
        cur = g2;
      }
      if (fxo.sharpen) {
        var k = Math.min(1, fxo.sharpen) * 0.6, sr = nm();
        chain += '<feConvolveMatrix in="' + cur + '" order="3" preserveAlpha="true" kernelMatrix="0 ' + r3(-k) + ' 0 ' + r3(-k) + ' ' + r3(1 + 4 * k) + ' ' + r3(-k) + ' 0 ' + r3(-k) + ' 0" result="' + sr + '"/>';
        cur = sr;
      }
      defs = '<svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs><filter id="' + id + '" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">' + chain + '</filter></defs></svg>';
      parts.push('url(#' + id + ')');
    }
    if (rc && rc.kind === 'grayscale') parts.push('grayscale(1)');
    if (rc && rc.kind === 'sepia') parts.push('sepia(1)');
    if (fxo.grayscale) parts.push('grayscale(' + (fxo.grayscale === true ? 1 : fxo.grayscale) + ')');
    if (fxo.sepia) parts.push('sepia(' + (fxo.sepia === true ? 1 : fxo.sepia) + ')');
    if (fxo.saturation != null && fxo.saturation !== 1) parts.push('saturate(' + r3(fxo.saturation) + ')');
    var blur = fxo.blur || 0;
    if (art) {
      var A = { blur: function () { blur = Math.max(blur, 4); }, pencilGrayscale: function () { parts.push('grayscale(1) contrast(1.6) brightness(1.05)'); }, pencilSketch: function () { parts.push('grayscale(1) contrast(2)'); },
        photocopy: function () { parts.push('grayscale(1) contrast(3)'); }, glass: function () { blur = Math.max(blur, 1.5); }, paintStrokes: function () { parts.push('saturate(1.4) contrast(1.15)'); },
        watercolor: function () { parts.push('saturate(1.2) brightness(1.08)'); blur = Math.max(blur, 1); }, chalk: function () { parts.push('contrast(1.4) saturate(.6)'); }, cement: function () { parts.push('grayscale(.7) contrast(1.3)'); },
        glow: function () { parts.push('brightness(1.15) saturate(1.3)'); blur = Math.max(blur, 1); }, marker: function () { parts.push('saturate(1.6) contrast(1.2)'); }, lineDrawing: function () { parts.push('grayscale(1) contrast(4) brightness(1.2)'); } };
      if (A[art]) A[art]();
    }
    if (blur) parts.push('blur(' + r3(blur) + 'px)');
    out.css = parts.join(' ');
    out.svg = defs;
    if (fxo.transparency != null && fxo.transparency > 0) out.opacity = 1 - fxo.transparency;
    return out;
  };
})();
