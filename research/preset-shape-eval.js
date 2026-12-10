/* Preset-shape evaluator (classic script, no deps). Needs window.PRESET_SHAPES (preset-shapes.js).
 *   PresetGeom.path('roundRect', 300, 200, {adj: 25000})  -> { d: "M..Z", paths:[{d,fill,stroke}], rect:{l,t,r,b}, handles:[{x,y,adj..}] }
 * Angles are 60000ths of a degree, as in OOXML.  Output is in the same px units as w,h you pass
 * (use EMU or px or pt -- just be consistent; handle/adj values are unit-less 0..100000 style numbers).
 */
(function (root) {
  'use strict';
  var D2R = Math.PI / 180, A60 = 60000;
  function ang2rad(a) { return a / A60 * D2R; }
  function rad2ang(r) { return r / D2R * A60; }

  function builtins(w, h) {
    var ss = Math.min(w, h), ls = Math.max(w, h);
    var g = { l: 0, t: 0, r: w, b: h, w: w, h: h, hc: w / 2, vc: h / 2, ss: ss, ls: ls,
      cd2: 10800000, cd4: 5400000, cd8: 2700000, '3cd4': 16200000, '3cd8': 8100000, '5cd8': 13500000, '7cd8': 18900000 };
    [2, 3, 4, 5, 6, 8, 10, 12, 16, 32].forEach(function (n) {
      g['wd' + n] = w / n; g['hd' + n] = h / n; g['ssd' + n] = ss / n;
    });
    return g;
  }

  function evalFmla(fmla, g) {
    var p = fmla.trim().split(/\s+/), op = p[0];
    function v(s) { if (s === undefined) return 0; if (s in g) return g[s]; var n = +s; return isNaN(n) ? 0 : n; }
    var x = v(p[1]), y = v(p[2]), z = v(p[3]);
    switch (op) {
      case 'val': return x;
      case '*/': return z === 0 ? 0 : x * y / z;
      case '+-': return x + y - z;
      case '+/': return z === 0 ? 0 : (x + y) / z;
      case '?:': return x > 0 ? y : z;
      case 'abs': return Math.abs(x);
      case 'max': return Math.max(x, y);
      case 'min': return Math.min(x, y);
      case 'mod': return Math.sqrt(x * x + y * y + z * z);
      case 'pin': return y < x ? x : (y > z ? z : y);
      case 'sqrt': return Math.sqrt(x);
      case 'sin': return x * Math.sin(ang2rad(y));
      case 'cos': return x * Math.cos(ang2rad(y));
      case 'tan': return x * Math.tan(ang2rad(y));
      case 'at2': return rad2ang(Math.atan2(y, x));
      case 'cat2': return x * Math.cos(Math.atan2(z, y));
      case 'sat2': return x * Math.sin(Math.atan2(z, y));
      default: return 0;
    }
  }

  function f(n) { return +n.toFixed(2); }

  // Append SVG arc commands for OOXML arcTo. (cx,cy)=current point. Returns new current point.
  function arcTo(out, cur, wR, hR, st, sw) {
    var a0 = ang2rad(st), a1 = ang2rad(st + sw);
    // visual angle -> parametric angle on the ellipse
    var t0 = Math.atan2(wR * Math.sin(a0), hR * Math.cos(a0));
    var t1 = Math.atan2(wR * Math.sin(a1), hR * Math.cos(a1));
    var dt = ang2rad(sw) >= 0 ? ((t1 - t0) % (2 * Math.PI)) : -(((t0 - t1) % (2 * Math.PI)));
    if (ang2rad(sw) >= 0 && dt < 0) dt += 2 * Math.PI;
    if (ang2rad(sw) < 0 && dt > 0) dt -= 2 * Math.PI;
    if (Math.abs(sw) >= 21600000 - 1) dt = ang2rad(sw) >= 0 ? 2 * Math.PI : -2 * Math.PI;
    var cx = cur.x - wR * Math.cos(t0), cy = cur.y - hR * Math.sin(t0);
    var n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9)), step = dt / n, sweepFlag = dt >= 0 ? 1 : 0;
    var x = cur.x, y = cur.y;
    for (var i = 1; i <= n; i++) {
      var t = t0 + step * i;
      x = cx + wR * Math.cos(t); y = cy + hR * Math.sin(t);
      out.push('A' + f(wR) + ' ' + f(hR) + ' 0 0 ' + sweepFlag + ' ' + f(x) + ' ' + f(y));
    }
    return { x: x, y: y };
  }

  function compute(name, w, h, overrides) {
    var def = root.PRESET_SHAPES[name];
    if (!def) return null;
    var g = builtins(w, h);
    (def.av || []).forEach(function (a) {
      g[a[0]] = (overrides && overrides[a[0]] !== undefined) ? overrides[a[0]] : evalFmla(a[1], g);
    });
    (def.gd || []).forEach(function (a) { g[a[0]] = evalFmla(a[1], g); });
    return { def: def, g: g };
  }

  function path(name, w, h, overrides) {
    var c = compute(name, w, h, overrides);
    if (!c) return null;
    var g = c.g, def = c.def, paths = [], all = [];
    function val(s) { if (s in g) return g[s]; var n = +s; return isNaN(n) ? 0 : n; }
    (def.paths || []).forEach(function (p) {
      var sx = p.w ? w / +p.w : 1, sy = p.h ? h / +p.h : 1, out = [], cur = { x: 0, y: 0 };
      p.c.forEach(function (cmd) {
        switch (cmd[0]) {
          case 'M': cur = { x: val(cmd[1]) * sx, y: val(cmd[2]) * sy }; out.push('M' + f(cur.x) + ' ' + f(cur.y)); break;
          case 'L': cur = { x: val(cmd[1]) * sx, y: val(cmd[2]) * sy }; out.push('L' + f(cur.x) + ' ' + f(cur.y)); break;
          case 'A': cur = arcTo(out, cur, val(cmd[1]) * sx, val(cmd[2]) * sy, val(cmd[3]), val(cmd[4])); break;
          case 'C': out.push('C' + [1, 2, 3, 4, 5, 6].map(function (i) { return f(val(cmd[i]) * (i % 2 ? sx : sy)); }).join(' '));
            cur = { x: val(cmd[5]) * sx, y: val(cmd[6]) * sy }; break;
          case 'Q': out.push('Q' + [1, 2, 3, 4].map(function (i) { return f(val(cmd[i]) * (i % 2 ? sx : sy)); }).join(' '));
            cur = { x: val(cmd[3]) * sx, y: val(cmd[4]) * sy }; break;
          case 'Z': out.push('Z'); break;
        }
      });
      var d = out.join('');
      paths.push({ d: d, fill: p.fill || 'norm', stroke: p.stroke !== 'false', extrusionOk: p.extrusionOk !== 'false' });
      all.push(d);
    });
    var r = def.rect ? { l: val(def.rect[0]), t: val(def.rect[1]), r: val(def.rect[2]), b: val(def.rect[3]) } : { l: 0, t: 0, r: w, b: h };
    var handles = (def.ah || []).map(function (a) {
      if (a[0] === 'xy') return { kind: 'xy', refX: a[1], refY: a[2], minX: a[3], maxX: a[4], minY: a[5], maxY: a[6], x: val(a[7]), y: val(a[8]) };
      return { kind: 'polar', refAng: a[1], refR: a[2], x: val(a[7]), y: val(a[8]) };
    });
    var sites = (def.cxn || []).map(function (a) { return { ang: val(a[0]), x: val(a[1]), y: val(a[2]) }; });
    return { d: all.join(''), paths: paths, rect: r, handles: handles, sites: sites,
      defaults: (def.av || []).reduce(function (o, a) { o[a[0]] = evalFmla(a[1], builtins(w, h)); return o; }, {}) };
  }

  // fill flavours: 'none' | 'norm' | 'lighten' | 'lightenLess' | 'darken' | 'darkenLess'
  function toSvg(name, w, h, overrides, fill, stroke, sw) {
    var r = path(name, w, h, overrides); if (!r) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      r.paths.map(function (p) {
        return '<path d="' + p.d + '" fill="' + (p.fill === 'none' ? 'none' : fill) + '"' +
          (p.fill === 'darken' ? ' fill-opacity=".6"' : p.fill === 'darkenLess' ? ' fill-opacity=".8"' : '') +
          ' stroke="' + (p.stroke ? stroke : 'none') + '" stroke-width="' + sw + '" stroke-linejoin="round"/>';
      }).join('') + '</svg>';
  }

  root.PresetGeom = { path: path, toSvg: toSvg, evalFmla: evalFmla, builtins: builtins };
})(typeof window !== 'undefined' ? window : globalThis);
