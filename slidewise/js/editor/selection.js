/* js/editor/selection.js — OWNER: E agent. selection, marquee, hit testing, keyboard nav, selection overlay (frame + handles)
   Classic script (no modules). Attach to window.SW. See /SPEC.md.
   Exposes on SW.editor: hitTest, selectionFrame, selectedPaths, topLevelAABB, isTextCapable, isLineLike, paintSelection
   Handle-provider contract (SW.editor.registerHandleProvider(type, fn)):
     fn(el, ctx) -> [ { id, x, y, shape?:'diamond'|'circle'|'square', color?, cursor?, title?,
                        onStart?(ctx), onMove(local:{x,y}, ev, ctx), onEnd?(ctx, moved) } ]
     x,y are in the element's GEOMETRY space (0..w, 0..h — same space as SW.shapes paths, i.e. before rotation/flip).
     ctx = { id, key (undo-coalescing key unique per gesture), scale, el() -> live element JSON, mutate(label, fn(el)), toLocal(ev) }   */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, E = SW.editor, G = E.geo;
  function st() { return SW.store.state; }
  var SEL_COLOR = '#0f6cbd';

  /* ------------------------------------------------------------------ element classification */
  var LINE_RE = /^(line|straightConnector1|bentConnector\d|curvedConnector\d)$/;
  E.isLineLike = function (el) { return !!el && el.type === 'shape' && LINE_RE.test(el.prst || ''); };
  E.isTextCapable = function (el) { return !!el && el.type === 'shape' && !E.isLineLike(el); };
  function hasFill(el) {
    var f = el.fill;
    if (f === undefined) return !E.isLineLike(el) && !el.textBox;
    if (!f || f.type === 'none') return false;
    if (f.type === 'solid' && (f.color === 'transparent' || (f.color && f.color.alpha === 0))) return false;
    return true;
  }
  function hasLine(el) { var l = el.line; if (l === undefined) return E.isLineLike(el) || !el.textBox; return !!l && l.type !== 'none'; }
  function hasTextContent(el) { return !!(el.text && SW.model.textOf(el.text).trim()); }

  /* ------------------------------------------------------------------ hit testing */
  var hitCtx = null;
  function ctx2d() { if (!hitCtx) hitCtx = document.createElement('canvas').getContext('2d'); return hitCtx; }
  function shapePaths(el, g) {
    var out = [];
    try {
      if (el.custGeom && el.custGeom.paths) {
        var cw = el.custGeom.w || g.w, ch = el.custGeom.h || g.h, sx = g.w / (cw || 1), sy = g.h / (ch || 1);
        el.custGeom.paths.forEach(function (p) {
          var p2 = new Path2D(); p2.addPath(new Path2D(p.d), new DOMMatrix([sx, 0, 0, sy, 0, 0]));
          out.push({ p: p2, fill: p.fill !== false, stroke: p.stroke !== false });
        });
        return out;
      }
      var def = SW.shapes && SW.shapes.get && SW.shapes.get(el.prst || 'rect');
      if (!def || !def.path) return null;
      var adj = Object.assign({}, def.adjDefaults || {}, el.adj || {});
      var res = def.path(g.w, g.h, adj);
      (res.paths || []).forEach(function (p) { out.push({ p: new Path2D(p.d), fill: p.fill !== 'none' && p.fill !== false, stroke: p.stroke !== false }); });
      return out.length ? out : null;
    } catch (e) { return null; }
  }
  function hitLeaf(el, lx, ly, g, tol) {
    var inBoxTol = lx >= -tol && ly >= -tol && lx <= g.w + tol && ly <= g.h + tol;
    if (!inBoxTol) return false;
    var strict = lx >= 0 && ly >= 0 && lx <= g.w && ly <= g.h;
    if (el.type === 'ink') {
      var inkCtx=ctx2d();
      return (el.paths||[]).some(function(path){inkCtx.lineWidth=Math.max(tol*2,U.ptToPx(path.w||1));return inkCtx.isPointInStroke(new Path2D(path.d),lx,ly);});
    }
    if (el.type !== 'shape') return strict;                 // images, tables, charts, media, smartart, icons, ink ...
    if (el.textBox || el.placeholder) return strict || (E.isLineLike(el) && inBoxTol);
    var prst = el.prst || 'rect', line = E.isLineLike(el), filled = hasFill(el), stroked = hasLine(el);
    if (!line && !filled && hasTextContent(el)) return strict;
    if (!line && !filled && !stroked) return false;
    if (!line && (prst === 'rect') && !el.custGeom && filled) return strict;
    var paths = shapePaths(el, g);
    if (!paths) {
      if (line) { // diagonal segment fallback
        var dx = g.w, dy = g.h, L2 = dx * dx + dy * dy || 1, t = U.clamp((lx * dx + ly * dy) / L2, 0, 1), px = t * dx, py = t * dy;
        return Math.hypot(lx - px, ly - py) <= tol + 1;
      }
      return strict;
    }
    var c = ctx2d(), lw = Math.max(((el.line && el.line.w) || 1) * 96 / 72, 2 * tol);
    c.lineWidth = lw; c.lineJoin = 'round';
    for (var i = 0; i < paths.length; i++) {
      var pp = paths[i];
      if (!line && filled && pp.fill && c.isPointInPath(pp.p, lx, ly)) return true;
      if ((line || stroked) && pp.stroke && c.isPointInStroke(pp.p, lx, ly)) return true;
    }
    return false;
  }
  /* hit test an element subtree. returns chain [outer..leaf] or null */
  function hitEl(el, parents, pt, tol, P) {
    if (el.hidden) return null;
    var g = E.geomOf(el), M = G.mul(P, G.elemM(g)), lp = G.apply(G.inv(M), pt.x, pt.y);
    if (el.type === 'group') {
      var kids = el.children || [];
      for (var i = kids.length - 1; i >= 0; i--) {
        var sub = hitEl(kids[i], parents.concat(el), pt, tol, M0(P, g));
        if (sub) return [el].concat(sub);
      }
      return null;
    }
    return hitLeaf(el, lp.x - g.x, lp.y - g.y, g, tol) ? [el] : null;
  }
  function M0(P, g) { return G.mul(P, G.elemM(g)); }
  /* Group children live in the group's PARENT coordinate frame (as if group rot 0); the group's own matrix maps that frame to its parent frame. */
  E.hitTest = function (x, y, opts) {
    var c = SW.store.container(); if (!c) return null;
    var tol = Math.max(3, 6 / (E.scale() || 1)), list = c.elements || [];
    for (var i = list.length - 1; i >= 0; i--) {
      var chain = hitEl(list[i], [], { x: x, y: y }, tol, G.ident());
      if (chain) return chain;
    }
    return null;
  };

  /* ------------------------------------------------------------------ selection model helpers */
  E.selectedPaths = function () {
    return st().selection.map(function (id) { return E.pathOf(id); }).filter(Boolean);
  };
  /* top-level element AABB in slide space */
  E.topLevelAABB = function (el) { return E.worldInfo(el, []).aabb; };

  E.selectionFrame = function () {
    var paths = E.selectedPaths(); if (!paths.length) return null;
    var key = function (p) { return p.parents.map(function (g) { return g.id; }).join('/'); };
    var same = paths.every(function (p) { return key(p) === key(paths[0]); });
    var items = paths.map(function (p) { return { id: p.el.id, el: p.el, parents: p.parents, path: p }; });
    var fr = { items: items, single: paths.length === 1, locked: paths.some(function (p) { return p.el.locked || p.parents.some(function(a){return a.locked;}); }) };
    if (same) {
      fr.parents = paths[0].parents; fr.P = G.parentMatrix(fr.parents);
      if (fr.single) { var g = E.geomOf(paths[0].el); fr.rect = { x: g.x, y: g.y, w: g.w, h: g.h, rot: g.rot || 0 }; fr.flipH = g.flipH; fr.flipV = g.flipV; }
      else {
        var bb = G.aabbOfPoints([].concat.apply([], paths.map(function (p) { return G.corners(E.geomOf(p.el)); })));
        fr.rect = { x: bb.x, y: bb.y, w: bb.w, h: bb.h, rot: 0 };
      }
    } else {   // mixed parents: world frame, move only
      fr.parents = []; fr.P = G.ident(); fr.moveOnly = true;
      var bb2 = G.aabbOfPoints([].concat.apply([], paths.map(function (p) { return E.worldInfo(p.el, p.parents).corners; })));
      fr.rect = { x: bb2.x, y: bb2.y, w: bb2.w, h: bb2.h, rot: 0 };
    }
    return fr;
  };

  /* ------------------------------------------------------------------ overlay painting */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) { var e = document.createElementNS(SVGNS, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function polyPts(pts, s) { return pts.map(function (p) { return (p.x * s).toFixed(2) + ',' + (p.y * s).toFixed(2); }).join(' '); }
  var HDEFS = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
  E.HANDLE_DEFS = HDEFS;
  var CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
  function cursorFor(angleDeg) { var a = ((angleDeg % 180) + 180) % 180; return CURSORS[Math.round(a / 45) % 4]; }
  var ROT_CURSOR = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M19 12a7 7 0 1 1-2.1-5' fill='none' stroke='white' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M19 12a7 7 0 1 1-2.1-5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M20 3v6h-6z' fill='black' stroke='white' stroke-width='1.2'/%3E%3C/svg%3E\") 12 12, grab";

  /* screen position (overlay px) of a point given in the frame's parent space */
  function scr(P, x, y) { var w = G.apply(P, x, y), s = E.scale(); return { x: w.x * s, y: w.y * s }; }

  /* handle descriptors for a frame -> [{name,x,y,cursor,kind}] in overlay px */
  E.frameHandles = function (fr) {
    var out = [], r = fr.rect, s = E.scale(), P = fr.P;
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    function at(hx, hy) { var p = U.rotatePoint(r.x + r.w * (hx + 1) / 2, r.y + r.h * (hy + 1) / 2, cx, cy, r.rot || 0); return scr(P, p.x, p.y); }
    var ctr = at(0, 0);
    var sw = Math.hypot(at(1, 0).x - at(-1, 0).x, at(1, 0).y - at(-1, 0).y), sh = Math.hypot(at(0, 1).x - at(0, -1).x, at(0, 1).y - at(0, -1).y);
    var el = fr.single ? fr.items[0].el : null, line = el && E.isLineLike(el);
    if (line) {
      var hx0 = fr.flipH ? 1 : -1, hy0 = fr.flipV ? 1 : -1;
      [[hx0, hy0, 'start'], [-hx0, -hy0, 'end']].forEach(function (d) {
        var nm = Object.keys(HDEFS).filter(function (k) { return HDEFS[k][0] === d[0] && HDEFS[k][1] === d[1]; })[0];
        var p = at(d[0], d[1]);
        out.push({ name: nm, x: p.x, y: p.y, cursor: 'crosshair', kind: 'resize', shape: 'circle', lineEnd: d[2] });
      });
      return out;
    }
    Object.keys(HDEFS).forEach(function (n) {
      var d = HDEFS[n];
      if (d[0] === 0 && sw < 40) return;
      if (d[1] === 0 && sh < 40) return;
      var p = at(d[0], d[1]), ang = U.deg(Math.atan2(p.y - ctr.y, p.x - ctr.x));
      out.push({ name: n, x: p.x, y: p.y, cursor: cursorFor(ang), kind: 'resize' });
    });
    if (!fr.moveOnly) {
      var top = at(0, -1), vx = top.x - ctr.x, vy = top.y - ctr.y, L = Math.hypot(vx, vy) || 1;
      out.push({ name: 'rot', x: top.x + vx / L * 28, y: top.y + vy / L * 28, cursor: ROT_CURSOR, kind: 'rotate', stemFrom: top });
    }
    return out;
  };

  var hoverOutline = null;
  E.paintSelection = function () {
    var L = E.layer('sel'); if (!L) return;
    L.textContent = '';
    if (st().tool || st().view === 'sorter') return;
    var fr = E.selectionFrame(); if (!fr) return;
    var s = E.scale(), editing = E.isTextEditing(), svg = svgEl('svg', { class: 'sw-sel-svg', width: 1, height: 1 });
    svg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none';
    L.appendChild(svg);
    var col = fr.locked ? '#8a8a8a' : SEL_COLOR;
    if (!fr.single) {
      fr.items.forEach(function (it) {
        var w = E.worldInfo(it.el, it.parents);
        svg.appendChild(svgEl('polygon', { points: polyPts(w.corners, s), fill: 'none', stroke: col, 'stroke-width': 1, 'stroke-dasharray': '4 3' }));
      });
    }
    var corners = G.corners(fr.rect, fr.P);
    svg.appendChild(svgEl('polygon', { points: polyPts(corners, s), fill: 'none', stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': (fr.locked || editing) ? '5 3' : '', 'vector-effect': 'non-scaling-stroke' }));
    if (fr.locked) { paintLock(L, corners, s); return; }
    var handles = E.frameHandles(fr);
    handles.forEach(function (h) {
      if (h.stemFrom) svg.appendChild(svgEl('line', { x1: h.stemFrom.x, y1: h.stemFrom.y, x2: h.x, y2: h.y, stroke: col, 'stroke-width': 1 }));
    });
    handles.forEach(function (h) {
      var d = U.el('div', { class: 'sw-handle sw-h-' + h.name + (h.kind === 'rotate' ? ' sw-h-rotate' : '') + (h.shape === 'circle' ? ' sw-h-circle' : ''), dataset: { h: h.name, kind: h.kind } });
      d.style.left = h.x + 'px'; d.style.top = h.y + 'px'; d.style.cursor = h.cursor;
      d.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0) return;
        ev.stopPropagation(); ev.preventDefault(); SW.focusArea = 'stage';
        if (E.isTextEditing() && SW.text.endEdit) SW.text.endEdit(true);
        if (E.startHandleDrag) E.startHandleDrag(h, ev);
      });
      L.appendChild(d);
    });
    // provider (adjust / custom) handles for a single element
    if (fr.single && !fr.moveOnly) paintProviderHandles(L, fr, svg);
  };
  function paintLock(L, corners, s) {
    var p = corners[0];
    var d = U.el('div', { class: 'sw-lock-badge', title: 'Locked' }); d.style.left = (p.x * s - 9) + 'px'; d.style.top = (p.y * s - 9) + 'px';
    d.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2" y="5.5" width="8" height="5.5" rx="1" fill="#555"/><path d="M4 5.5V4a2 2 0 014 0v1.5" fill="none" stroke="#555" stroke-width="1.4"/></svg>';
    L.appendChild(d);
  }
  function paintProviderHandles(L, fr, svg) {
    var it = fr.items[0], el = it.el, provs = E.handleProvidersFor(el.type); if (!provs.length) return;
    var g = E.geomOf(el), M = G.mul(fr.P, G.elemM(g)), s = E.scale();
    provs.forEach(function (fn) {
      var hs; try { hs = fn(el, { id: el.id, scale: s, geom: g, parents: fr.parents }) || []; } catch (e) { console.error('[handle provider]', e); hs = []; }
      hs.forEach(function (h) {
        var wpt = G.apply(M, g.x + h.x, g.y + h.y);
        var d = U.el('div', { class: 'sw-handle sw-h-adjust sw-h-' + (h.shape || 'diamond'), title: h.title || '' });
        if (h.color) d.style.background = h.color;
        if(h.menu)d.addEventListener('contextmenu',function(ev){ev.preventDefault();ev.stopPropagation();SW.ui.contextMenu(ev.clientX,ev.clientY,h.menu());});
        d.style.left = (wpt.x * s) + 'px'; d.style.top = (wpt.y * s) + 'px'; d.style.cursor = h.cursor || 'pointer';
        d.addEventListener('pointerdown', function (ev) {
          if (ev.button !== 0) return; ev.stopPropagation(); ev.preventDefault();
          if (E.startProviderDrag) E.startProviderDrag(el.id, h, ev);
        });
        L.appendChild(d);
      });
    });
  }
  E.onOverlay(E.paintSelection);

  /* ------------------------------------------------------------------ pointer: click / drag-move / marquee */
  var DRAG_THRESHOLD = 3;
  function selSet(ids) { SW.store.select(ids); }
  function isSel(id) { return st().selection.indexOf(id) >= 0; }
  function parentIdOf(id) { var p = E.pathOf(id); return p && p.parents.length ? p.parents[p.parents.length - 1].id : null; }

  /* which element of a hit chain does a plain click select (given the current selection)? */
  function resolveTarget(chain) {
    var sel = st().selection;
    for (var i = 0; i < chain.length; i++) {
      if (sel.indexOf(chain[i].id) >= 0) return { el: chain[i + 1] || chain[i], alreadySel: true, deeper: !!chain[i + 1] };
    }
    // a sibling inside a group context stays in that group's level
    if (sel.length) {
      var pid = parentIdOf(sel[0]);
      if (pid) { for (var k = 0; k < chain.length; k++) if (chain[k].id === pid && chain[k + 1]) return { el: chain[k + 1] }; }
    }
    return { el: chain[0] };
  }

  function onSelDown(ev, pt) {
    if (st().tool) return false;
    var chain = E.hitTest(pt.x, pt.y), toggle = ev.shiftKey || ev.ctrlKey || ev.metaKey;
    ev.preventDefault();
    try { document.getSelection().removeAllRanges(); } catch (e) { /* ignore */ }
    if (!chain) { startMarquee(ev, pt, toggle); return true; }
    var tgt = resolveTarget(chain), el = tgt.el, sel = st().selection;
    var willClick = null;     // action on pointer-up without drag
    if (toggle) {
      if (isSel(el.id)) willClick = function () { selSet(sel.filter(function (i) { return i !== el.id; })); };
      else { // keep same-parent invariant loosely: just add
        selSet(sel.concat([el.id]));
      }
    } else if (tgt.alreadySel) {
      // clicking on something already selected: keep multi-selection for dragging; narrow on click
      var topSel = chain.filter(function (c) { return isSel(c.id); })[0];
      if (tgt.deeper) willClick = function () { selSet([el.id]); };
      else if (sel.length > 1) willClick = function () { selSet([el.id]); };
      else if (topSel) willClick = function () { if (E.afterSelectedClick) E.afterSelectedClick(topSel, ev); };
    } else {
      selSet([el.id]);
    }
    // pending drag
    var sx = ev.clientX, sy = ev.clientY, moved = false, startEv = ev;
    var curSel = st().selection.slice();
    var locked = curSel.some(function (id) { var p = E.pathOf(id); return p && (p.el.locked || p.parents.some(function(a){return a.locked;})); });
    function mv(e) {
      if (moved) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) < DRAG_THRESHOLD) return;
      moved = true; cleanup();
      if (locked) return;
      if (E.beginMove) E.beginMove(startEv, e);
    }
    function up(e) {
      cleanup();
      if (!moved && willClick) willClick();
      else if (!moved && !toggle && el.placeholder && E.isTextCapable(el) && !locked) E.beginTextEdit(el.id,{point:{x:e.clientX,y:e.clientY,clientX:e.clientX,clientY:e.clientY}});
    }
    function cleanup() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return true;
  }
  E.addDownHandler(onSelDown, 50);

  /* click on an element that was already (solely) selected: nothing by default (double-click edits) */
  E.afterSelectedClick = function(el,ev){if((el.placeholder||el.textBox)&&!el.locked)E.beginTextEdit(el.id,{point:{x:ev.clientX,y:ev.clientY,clientX:ev.clientX,clientY:ev.clientY}});};

  function startMarquee(ev, pt0, additive) {
    var base = additive ? st().selection.slice() : [];
    if (!additive) selSet([]);
    var L = E.layer('marquee'), box = U.el('div', { class: 'sw-marquee' }); L.appendChild(box);
    var s = E.scale(), started = false, sx = ev.clientX, sy = ev.clientY;
    function mv(e) {
      if (!started && Math.hypot(e.clientX - sx, e.clientY - sy) < DRAG_THRESHOLD) return;
      started = true;
      var p = E.toSlideCoords(e.clientX, e.clientY);
      var r = { x: Math.min(pt0.x, p.x), y: Math.min(pt0.y, p.y), w: Math.abs(p.x - pt0.x), h: Math.abs(p.y - pt0.y) };
      box.style.cssText = 'left:' + r.x * s + 'px;top:' + r.y * s + 'px;width:' + r.w * s + 'px;height:' + r.h * s + 'px';
      var c = SW.store.container(), ids = [];
      ((c && c.elements) || []).forEach(function (el) {
        if (el.hidden || el.locked) return;
        var bb = E.topLevelAABB(el);
        if (bb.x >= r.x && bb.y >= r.y && bb.x + bb.w <= r.x + r.w && bb.y + bb.h <= r.y + r.h) ids.push(el.id);
      });
      var all = base.slice(); ids.forEach(function (i) { if (all.indexOf(i) < 0) all.push(i); });
      if (JSON.stringify(all) !== JSON.stringify(st().selection)) selSet(all);
    }
    function up() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); box.remove(); }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }

  /* ------------------------------------------------------------------ hover cursor */
  var hoverPending = false, lastMove = null;
  function onHover(ev) {
    lastMove = ev;
    if (hoverPending) return; hoverPending = true;
    requestAnimationFrame(function () {
      hoverPending = false; var e = lastMove; if (!e || !E.viewport()) return;
      var vp = E.viewport();
      if (st().tool || E.isSpaceDown() || (e.buttons)) return;
      if (E.isTextEditing()) { vp.style.cursor = ''; return; }
      var pt = E.toSlideCoords(e.clientX, e.clientY), chain = E.hitTest(pt.x, pt.y);
      var leaf = chain && chain[chain.length - 1];
      vp.style.cursor = chain ? (leaf.locked ? 'default' : 'move') : '';
    });
  }

  /* ------------------------------------------------------------------ double click */
  function onDbl(ev) {
    if (st().tool || ev.button !== 0) return;
    if (E.isTextEditing() && ev.target.closest && ev.target.closest('[contenteditable]')) return;
    var pt = E.toSlideCoords(ev.clientX, ev.clientY), chain = E.hitTest(pt.x, pt.y);
    if (!chain) return;
    var sel = st().selection, leaf = chain[chain.length - 1];
    // group: step inside
    var gi = -1;
    for (var i = 0; i < chain.length - 1; i++) { if (chain[i].type === 'group' && (sel.indexOf(chain[i].id) >= 0 || sel.indexOf(chain[i + 1].id) >= 0 || (sel.length === 1 && parentIdOf(sel[0]) === chain[i].id))) gi = i; }
    if (gi >= 0 || (chain.length > 1 && sel.length === 1 && sel[0] === chain[0].id)) {
      var next = chain[(gi >= 0 ? gi : 0) + 1];
      if (sel.indexOf(next.id) < 0) { selSet([next.id]); return; }
    }
    if (leaf.type === 'group') return;
    if (sel.indexOf(leaf.id) < 0) selSet([leaf.id]);
    E.runDoubleClick(leaf, ev);
  }
  E.runDoubleClick = function (el, ev) {
    var fn = E.doubleClickFor(el.type), handled = false;
    var pt = ev ? { x: ev.clientX, y: ev.clientY, clientX: ev.clientX, clientY: ev.clientY } : null;
    if (fn) { try { handled = fn(el, ev, pt); } catch (e) { console.error('[dblclick]', e); } }
    if (!handled && E.isTextCapable(el) && !fn) { E.beginTextEdit(el.id, { caretAtEnd: !pt, point: pt }); handled = true; }
    if (!handled && SW.cmd.has('pane.format') && el.type !== 'shape') SW.cmd.run('pane.format');
    return handled;
  };
  E.registerDoubleClick('shape', function (el, ev, pt) {
    if (!E.isTextCapable(el)) { return false; }
    if (SW.text && SW.text.beginEdit) { E.beginTextEdit(el.id, { selectAll: false, caretAtEnd: !pt, point: pt && Object.assign({}, pt, E.toSlideCoords(pt.x, pt.y) && { slideX: E.toSlideCoords(pt.x, pt.y).x, slideY: E.toSlideCoords(pt.x, pt.y).y }) }); return true; }
    return false;
  });
  E.registerDoubleClick('group', function () { return true; });

  /* ------------------------------------------------------------------ keyboard */
  function typingTarget(t) { return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function ordered() { var c = SW.store.container(); return c ? c.elements : []; }
  function siblingsOfSelection() {
    var sel = st().selection; if (sel.length) { var p = E.pathOf(sel[sel.length - 1]); if (p) return p.list; }
    return ordered();
  }
  E.cycleSelection = function (dir) {
    var list = siblingsOfSelection().filter(function (e) { return !e.hidden; });
    if (!list.length) return;
    var sel = st().selection, i = sel.length ? list.map(function (e) { return e.id; }).indexOf(sel[sel.length - 1]) : -1;
    i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    selSet([list[i].id]);
  };
  E.selectParentGroup = function () {
    var sel = st().selection; if (!sel.length) return;
    var p = E.pathOf(sel[0]); if (p && p.parents.length) selSet([p.parents[p.parents.length - 1].id]);
  };
  E.enterGroup = function () {
    var sel = st().selection; if (sel.length !== 1) return;
    var p = E.pathOf(sel[0]); if (p && p.el.type === 'group' && p.el.children.length) selSet([p.el.children[p.el.children.length - 1].id]);
  };
  E.editSelected = function () {
    var els = SW.store.selectedElements(); if (els.length !== 1) return false;
    var el = els[0];
    if (el.type === 'group') { E.enterGroup(); return true; }
    return E.runDoubleClick(el, null);
  };

  document.addEventListener('keydown', function (ev) {
    if (ev.defaultPrevented || !E.stageVisible() || st().presenting) return;
    if (SW.focusArea === 'thumbs') return;
    var t = ev.target, k = ev.key, mod = ev.ctrlKey || ev.metaKey;
    if (E.isTextEditing()) {
      if (k === 'Escape') setTimeout(function () { if (E.isTextEditing() && SW.text.endEdit) { SW.text.endEdit(true); E.refreshOverlay(); } }, 0);
      return;
    }
    if (typingTarget(t)) return;
    if (document.querySelector('.sw-dialog-backdrop, .sw-modal') && !(t === document.body)) return;
    var isBtn = t && /^(BUTTON|A)$/.test(t.tagName);
    var sel = st().selection;
    if (k === 'Escape') {
      if (st().tool) { E.setTool(null); ev.preventDefault(); return; }
      if (sel.length) { selSet([]); ev.preventDefault(); }
      return;
    }
    if (k === 'Tab' && !mod && !ev.altKey) { if (isBtn) return; ev.preventDefault(); E.cycleSelection(ev.shiftKey ? -1 : 1); return; }
    if ((k === 'Enter' || k === 'F2') && !mod && sel.length && !isBtn) { if (E.editSelected()) ev.preventDefault(); return; }
    if ((k === 'Delete' || k === 'Backspace') && sel.length && !mod) { if (isBtn) return; ev.preventDefault(); SW.cmd.run('edit.delete'); return; }
    if (/^Arrow/.test(k) && sel.length && !mod || (mod && /^Arrow/.test(k) && sel.length)) {
      ev.preventDefault();
      var dx = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, dy = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
      if (ev.altKey && dx) { if (E.rotateBy) E.rotateBy(dx * 15); return; }
      if (E.nudge) E.nudge(dx, dy, { fine: mod, resize: ev.shiftKey });
      return;
    }
    // typing starts editing the selected shape
    if (sel.length === 1 && k.length === 1 && !mod && !ev.altKey && !isBtn && k !== ' ') {
      var el = SW.store.selectedElements()[0];
      if (el && E.isTextCapable(el) && SW.text && SW.text.beginEdit && !el.locked) {
        E.beginTextEdit(el.id, { caretAtEnd: true });
        setTimeout(function () { var a = document.activeElement; if (a && a.isContentEditable) document.execCommand('insertText', false, k); }, 0);
        ev.preventDefault();
      }
    }
  });

  /* ------------------------------------------------------------------ commands */
  function reg(id, def) { SW.cmd.register(id, def); }
  function stageFocus() { return SW.focusArea !== 'thumbs'; }
  reg('edit.selectAll', { label: 'Select All', shortcut: 'Mod+a', isEnabled: function () { return stageFocus() && !!SW.store.container(); }, run: function () {
    var ids = ordered().filter(function (e) { return !e.hidden; }).map(function (e) { return e.id; });
    var sel = st().selection;
    if (sel.length) { var p = E.pathOf(sel[0]); if (p && p.parents.length) ids = p.list.filter(function (e) { return !e.hidden; }).map(function (e) { return e.id; }); }
    selSet(ids);
  } });
  reg('edit.selectNone', { label: 'Select None', run: function () { selSet([]); } });
  reg('select.all', { label: 'Select All', run: function () { SW.cmd.run('edit.selectAll'); } });
  reg('select.none', { label: 'Deselect All', run: function () { selSet([]); } });
  reg('select.objects', { label: 'Select Objects', run: function () { E.setTool(null); } });
  reg('nav.next', { label: 'Select Next Object', run: function () { E.cycleSelection(1); } });
  reg('nav.prev', { label: 'Select Previous Object', run: function () { E.cycleSelection(-1); } });
  reg('nav.enterGroup', { label: 'Select Inside Group', run: function () { E.enterGroup(); } });
  reg('nav.exitGroup', { label: 'Select Parent Group', run: function () { E.selectParentGroup(); } });
  reg('nav.editText', { label: 'Edit Text', isEnabled: function () { return st().selection.length === 1; }, run: function () { E.editSelected(); } });
  [['Left', -1, 0], ['Right', 1, 0], ['Up', 0, -1], ['Down', 0, 1]].forEach(function (d) {
    reg('nav.nudge' + d[0], { label: 'Nudge ' + d[0], isEnabled: function () { return st().selection.length > 0; }, run: function (a) { E.nudge && E.nudge(d[1], d[2], a || {}); } });
  });

  SW.onReady(function () {
    var vp = E.viewport(); if (!vp) return;
    vp.addEventListener('pointermove', onHover);
    vp.addEventListener('dblclick', onDbl);
  }, 30);
})();
