/* js/editor/snap.js — OWNER: E agent. smart guides, grid snapping, user guides
   Classic script (no modules). Attach to window.SW. See /SPEC.md.
   SW.snap.begin({exclude:[ids]}); SW.snap.move(box, ev) -> {dx,dy}; SW.snap.resize(box, moving, ev) -> {dl,dr,dt,db};
   SW.snap.point(p, ev) -> p'; SW.snap.end().   Boxes are world-space AABBs {x,y,w,h}.  Alt disables snapping. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, E = SW.editor;
  function st() { return SW.store.state; }
  var C = null;        // candidate cache
  var MAG = '#e5007d', ORG = '#f08c00';
  var THRESH = 6;      // screen px

  var S = SW.snap = {
    enabled: function (ev) { return !(ev && ev.altKey) && (st().snapToObjects !== false || st().snapToGrid); },
    objectsOn: function (ev) { return !(ev && ev.altKey) && st().snapToObjects !== false && st().smartGuides !== false; },
    gridOn: function (ev) { return !(ev && ev.altKey) && !!st().snapToGrid; },

    begin: function (opts) {
      opts = opts || {};
      var deck = SW.store.deck(), c = SW.store.container(), ex = opts.exclude || [], rects = [];
      if (deck && c) {
        (opts.list || c.elements || []).forEach(function (el) {
          if (el.hidden || ex.indexOf(el.id) >= 0) return;
          var bb = E.topLevelAABB(el); if (bb.w >= 0) rects.push({ x: bb.x, y: bb.y, w: bb.w, h: bb.h, id: el.id });
        });
        if (opts.extraRects) rects = rects.concat(opts.extraRects);
      }
      var W = deck ? deck.size.w : 1280, H = deck ? deck.size.h : 720;
      var g = (deck && deck.guides) || { h: [], v: [] };
      C = { rects: rects, W: W, H: H, vguides: (g.v || []).slice(), hguides: (g.h || []).slice() };
      if (st().showGuides) { C.vguides.push(W / 2); C.hguides.push(H / 2); }
      E.layer('snap').textContent = '';
    },
    end: function () { C = null; var L = E.layer('snap'); if (L) L.textContent = ''; },

    /* candidate vertical lines (x positions) / horizontal lines */
    _lines: function () {
      var xs = [], ys = [];
      C.rects.forEach(function (r) { xs.push({ v: r.x, r: r }, { v: r.x + r.w / 2, r: r }, { v: r.x + r.w, r: r }); ys.push({ v: r.y, r: r }, { v: r.y + r.h / 2, r: r }, { v: r.y + r.h, r: r }); });
      var sr = { x: 0, y: 0, w: C.W, h: C.H, slide: true };
      xs.push({ v: 0, r: sr }, { v: C.W / 2, r: sr }, { v: C.W, r: sr }); ys.push({ v: 0, r: sr }, { v: C.H / 2, r: sr }, { v: C.H, r: sr });
      C.vguides.forEach(function (v) { xs.push({ v: v, r: sr, guide: true }); });
      C.hguides.forEach(function (v) { ys.push({ v: v, r: sr, guide: true }); });
      return { xs: xs, ys: ys };
    },

    move: function (box, ev) {
      if (!C) return { dx: 0, dy: 0 };
      var out = { dx: 0, dy: 0 }, th = THRESH / (E.scale() || 1), objOn = S.objectsOn(ev), gridOn = S.gridOn(ev), gs = st().gridSize || 12;
      var hints = [], snappedX = false, snappedY = false;
      if (objOn) {
        var L = S._lines();
        var mx = [box.x, box.x + box.w / 2, box.x + box.w], my = [box.y, box.y + box.h / 2, box.y + box.h];
        var bx = null, by = null;
        mx.forEach(function (m) { L.xs.forEach(function (c) { var d = c.v - m; if (Math.abs(d) <= th && (bx == null || Math.abs(d) < Math.abs(bx))) bx = d; }); });
        my.forEach(function (m) { L.ys.forEach(function (c) { var d = c.v - m; if (Math.abs(d) <= th && (by == null || Math.abs(d) < Math.abs(by))) by = d; }); });
        if (bx != null) { out.dx = bx; snappedX = true; }
        if (by != null) { out.dy = by; snappedY = true; }
        // equal spacing
        if (!snappedX) { var ex = equalSpacing(box, 'x', th); if (ex) { out.dx = ex.d; snappedX = true; hints = hints.concat(ex.hints); } }
        if (!snappedY) { var ey = equalSpacing(box, 'y', th); if (ey) { out.dy = ey.d; snappedY = true; hints = hints.concat(ey.hints); } }
      }
      if (gridOn) {
        if (!snappedX) out.dx = Math.round(box.x / gs) * gs - box.x;
        if (!snappedY) out.dy = Math.round(box.y / gs) * gs - box.y;
      }
      var fin = { x: box.x + out.dx, y: box.y + out.dy, w: box.w, h: box.h };
      draw(objOn ? alignGuides(fin, th) : [], hints);
      return out;
    },

    /* moving: {l,r,t,b} booleans for edges being dragged. returns deltas for those edges */
    resize: function (box, moving, ev) {
      if (!C) return { dl: 0, dr: 0, dt: 0, db: 0 };
      var out = { dl: 0, dr: 0, dt: 0, db: 0 }, th = THRESH / (E.scale() || 1), objOn = S.objectsOn(ev), gridOn = S.gridOn(ev), gs = st().gridSize || 12;
      var L = objOn ? S._lines() : null;
      function best(v, arr) { var b = null; arr.forEach(function (c) { var d = c.v - v; if (Math.abs(d) <= th && (b == null || Math.abs(d) < Math.abs(b))) b = d; }); return b; }
      var edges = { l: box.x, r: box.x + box.w, t: box.y, b: box.y + box.h };
      var map = { l: ['dl', 'xs'], r: ['dr', 'xs'], t: ['dt', 'ys'], b: ['db', 'ys'] };
      Object.keys(map).forEach(function (k) {
        if (!moving[k]) return;
        var d = null;
        if (objOn) d = best(edges[k], L[map[k][1]]);
        if (d == null && gridOn) d = Math.round(edges[k] / gs) * gs - edges[k];
        if (d != null) out[map[k][0]] = d;
      });
      var fin = { x: box.x + out.dl, y: box.y + out.dt, w: box.w + out.dr - out.dl, h: box.h + out.db - out.dt };
      draw(objOn ? alignGuides(fin, th, moving) : [], []);
      return out;
    },

    point: function (p, ev) {
      if (!C) return p;
      var th = THRESH / (E.scale() || 1), objOn = S.objectsOn(ev), gridOn = S.gridOn(ev), gs = st().gridSize || 12, out = { x: p.x, y: p.y }, snappedX = false, snappedY = false;
      if (objOn) {
        var L = S._lines(), bx = null, by = null;
        L.xs.forEach(function (c) { var d = c.v - p.x; if (Math.abs(d) <= th && (bx == null || Math.abs(d) < Math.abs(bx))) bx = d; });
        L.ys.forEach(function (c) { var d = c.v - p.y; if (Math.abs(d) <= th && (by == null || Math.abs(d) < Math.abs(by))) by = d; });
        if (bx != null) { out.x += bx; snappedX = true; } if (by != null) { out.y += by; snappedY = true; }
      }
      if (gridOn) { if (!snappedX) out.x = Math.round(p.x / gs) * gs; if (!snappedY) out.y = Math.round(p.y / gs) * gs; }
      var lines = [];
      if (snappedX) lines.push({ axis: 'v', pos: out.x, from: Math.min(p.y, out.y) - 20, to: Math.max(p.y, out.y) + 20 });
      if (snappedY) lines.push({ axis: 'h', pos: out.y, from: Math.min(p.x, out.x) - 20, to: Math.max(p.x, out.x) + 20 });
      draw(lines, []);
      return out;
    }
  };

  /* lines coincident with the (snapped) box -> [{axis:'v'|'h', pos, from, to}] */
  function alignGuides(b, th, moving) {
    var lines = [], eps = 0.6 / (E.scale() || 1) + 0.01;
    var L = S._lines();
    var bx = [{ v: b.x, k: 'l' }, { v: b.x + b.w / 2, k: 'c' }, { v: b.x + b.w, k: 'r' }], by = [{ v: b.y, k: 't' }, { v: b.y + b.h / 2, k: 'c' }, { v: b.y + b.h, k: 'b' }];
    L.xs.forEach(function (c) {
      bx.forEach(function (m) {
        if (moving && ((m.k === 'l' && !moving.l) && (m.k === 'r' && !moving.r))) return;
        if (Math.abs(c.v - m.v) < eps) {
          var r = c.r; lines.push({ axis: 'v', pos: c.v, from: c.guide || r.slide ? Math.min(b.y, 0) : Math.min(b.y, r.y), to: c.guide || r.slide ? Math.max(b.y + b.h, C.H) : Math.max(b.y + b.h, r.y + r.h), full: !!(c.guide || r.slide) });
        }
      });
    });
    L.ys.forEach(function (c) {
      by.forEach(function (m) {
        if (Math.abs(c.v - m.v) < eps) {
          var r = c.r; lines.push({ axis: 'h', pos: c.v, from: c.guide || r.slide ? Math.min(b.x, 0) : Math.min(b.x, r.x), to: c.guide || r.slide ? Math.max(b.x + b.w, C.W) : Math.max(b.x + b.w, r.x + r.w), full: !!(c.guide || r.slide) });
        }
      });
    });
    return lines;
  }

  /* equal spacing hints along an axis ('x' or 'y') */
  function equalSpacing(b, ax, th) {
    var X = ax === 'x', pos = X ? 'x' : 'y', len = X ? 'w' : 'h', opos = X ? 'y' : 'x', olen = X ? 'h' : 'w';
    var near = C.rects.filter(function (r) { return r[opos] < b[opos] + b[olen] && r[opos] + r[olen] > b[opos]; });   // overlap on the other axis
    if (near.length < 1) return null;
    var before = near.filter(function (r) { return r[pos] + r[len] <= b[pos] + 0.01; }).sort(function (p, q) { return (q[pos] + q[len]) - (p[pos] + p[len]); });
    var after = near.filter(function (r) { return r[pos] >= b[pos] + b[len] - 0.01; }).sort(function (p, q) { return p[pos] - q[pos]; });
    var best = null;
    function consider(d, hints) { if (Math.abs(d) <= th && (!best || Math.abs(d) < Math.abs(best.d))) best = { d: d, hints: hints }; }
    function mkHint(a0, a1, r1, r2) { return { ax: ax, a0: a0, a1: a1, o: Math.max(r1[opos], r2[opos]) + (Math.min(r1[opos] + r1[olen], r2[opos] + r2[olen]) - Math.max(r1[opos], r2[opos])) / 2 }; }
    if (before.length && after.length) {
      var A = before[0], Cc = after[0], gA = b[pos] - (A[pos] + A[len]), gC = Cc[pos] - (b[pos] + b[len]), d = (gC - gA) / 2;
      var nb = b[pos] + d, ga = nb - (A[pos] + A[len]);
      consider(d, [mkHint(A[pos] + A[len], nb, A, b), mkHint(nb + b[len], Cc[pos], b, Cc)]);
    }
    if (before.length >= 2) {
      var A1 = before[0], A2 = before[1], g0 = A1[pos] - (A2[pos] + A2[len]);
      var target = A1[pos] + A1[len] + g0; consider(target - b[pos], [mkHint(A2[pos] + A2[len], A1[pos], A2, A1), mkHint(A1[pos] + A1[len], target, A1, b)]);
    }
    if (after.length >= 2) {
      var C1 = after[0], C2 = after[1], g1 = C2[pos] - (C1[pos] + C1[len]);
      var t2 = C1[pos] - g1 - b[len]; consider(t2 - b[pos], [mkHint(C1[pos] + C1[len], C2[pos], C1, C2), mkHint(t2 + b[len], C1[pos], b, C1)]);
    }
    return best;
  }

  /* ---------- drawing ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function draw(lines, hints) {
    var L = E.layer('snap'); if (!L) return;
    L.textContent = '';
    if (!lines.length && !hints.length) return;
    var s = E.scale(), svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', 1); svg.setAttribute('height', 1); svg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none';
    var seen = {};
    function line(x1, y1, x2, y2, col, dash) {
      var l = document.createElementNS(SVGNS, 'line');
      l.setAttribute('x1', x1 * s); l.setAttribute('y1', y1 * s); l.setAttribute('x2', x2 * s); l.setAttribute('y2', y2 * s);
      l.setAttribute('stroke', col); l.setAttribute('stroke-width', 1); if (dash) l.setAttribute('stroke-dasharray', dash);
      svg.appendChild(l);
    }
    lines.forEach(function (ln) {
      var key = ln.axis + ln.pos.toFixed(1) + ':' + ln.from.toFixed(0) + ':' + ln.to.toFixed(0); if (seen[key]) return; seen[key] = 1;
      if (ln.axis === 'v') line(ln.pos, ln.from, ln.pos, ln.to, MAG, '4 3'); else line(ln.from, ln.pos, ln.to, ln.pos, MAG, '4 3');
    });
    hints.forEach(function (h) {
      if (h.ax === 'x') { line(h.a0, h.o, h.a1, h.o, ORG); line(h.a0, h.o - 4 / s, h.a0, h.o + 4 / s, ORG); line(h.a1, h.o - 4 / s, h.a1, h.o + 4 / s, ORG); }
      else { line(h.o, h.a0, h.o, h.a1, ORG); line(h.o - 4 / s, h.a0, h.o + 4 / s, h.a0, ORG); line(h.o - 4 / s, h.a1, h.o + 4 / s, h.a1, ORG); }
    });
    L.appendChild(svg);
  }

  /* ---------- commands ---------- */
  SW.cmd.register('view.snapGrid', { label: 'Snap to Grid', isActive: function () { return !!st().snapToGrid; }, run: function () { SW.store.setState({ snapToGrid: !st().snapToGrid }); } });
  SW.cmd.register('view.snapObjects', { label: 'Snap to Other Objects', isActive: function () { return st().snapToObjects !== false; }, run: function () { SW.store.setState({ snapToObjects: st().snapToObjects === false }); } });
  SW.cmd.register('view.smartGuides', { label: 'Smart Guides', isActive: function () { return st().smartGuides !== false; }, run: function () { SW.store.setState({ smartGuides: st().smartGuides === false }); } });
})();
