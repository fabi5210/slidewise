/* js/editor/stage.js — OWNER: E agent. SW.editor stage, zoom, rerender, coordinate mapping
   Classic script (no modules). Attach to window.SW. See /SPEC.md.
   Provides the SW.editor API (SPEC §10) + internal helpers shared by the other editor files:
     SW.editor.geo            matrices / geometry helpers
     SW.editor.pathOf(id)     {el, list, parents[], container}
     SW.editor.layer(name)    named overlay sub-layer
     SW.editor.addDownHandler(fn(ev, pt) -> bool, priority)   stage pointerdown chain
     SW.editor.onRender(fn) / onOverlay(fn)                    hooks after a rerender / overlay refresh                     */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var E = SW.editor = SW.editor || {};
  function st() { return SW.store.state; }

  /* ------------------------------------------------------------------ registries (usable at script-load time) */
  var handleProviders = {}, dblHandlers = {}, ctxProviders = {}, tools = {}, downHandlers = [], renderHooks = [], overlayHooks = [];
  E.registerHandleProvider = function (type, fn) { (handleProviders[type] = handleProviders[type] || []).push(fn); };
  /* providers for an element type (+ '*' providers). fn(el, ctx) -> [Handle] */
  E.handleProvidersFor = function (type) { return (handleProviders[type] || []).concat(handleProviders['*'] || []); };
  E.registerDoubleClick = function (type, fn) { dblHandlers[type] = fn; };
  E.doubleClickFor = function (type) { return dblHandlers[type] || null; };
  E.registerContextMenu = function (type, fn) { (ctxProviders[type] = ctxProviders[type] || []).push(fn); };
  E.contextMenuProvidersFor = function (type) { return (ctxProviders[type] || []).concat(ctxProviders['*'] || []); };
  E.registerTool = function (kind, def) { tools[kind] = def; };
  E.toolDef = function (kind) { return tools[kind] || null; };
  E.addDownHandler = function (fn, prio) { downHandlers.push({ fn: fn, p: prio == null ? 50 : prio }); downHandlers.sort(function (a, b) { return a.p - b.p; }); };
  E.onRender = function (fn) { renderHooks.push(fn); };
  E.onOverlay = function (fn) { overlayHooks.push(fn); };
  E.liveGeom = null;        // {id: geom} override during gestures

  /* ------------------------------------------------------------------ geometry helpers */
  var G = E.geo = {};
  G.ident = function () { return [1, 0, 0, 1, 0, 0]; };
  G.mul = function (m, n) {   // m·n : apply n first
    return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  };
  G.apply = function (m, x, y) { return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }; };
  G.det = function (m) { return m[0] * m[3] - m[1] * m[2]; };
  G.inv = function (m) {
    var d = G.det(m) || 1e-12;
    return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
  };
  /* element box {x,y,w,h,rot,flipH,flipV} -> matrix mapping box-local-unrotated coordinates (slide-like space of the parent) to parent space */
  G.elemM = function (g) {
    var cx = g.x + g.w / 2, cy = g.y + g.h / 2, r = U.rad(g.rot || 0), co = Math.cos(r), si = Math.sin(r), fx = g.flipH ? -1 : 1, fy = g.flipV ? -1 : 1;
    var a = co * fx, b = si * fx, c = -si * fy, d = co * fy;
    return [a, b, c, d, cx - a * cx - c * cy, cy - b * cx - d * cy];
  };
  G.norm360 = function (a) { a = a % 360; return a < 0 ? a + 360 : a; };
  /* linear part -> {rot, flipH, flipV} (assumes rotation+flip only) */
  G.decompose = function (m) {
    if (G.det(m) >= 0) return { rot: G.norm360(U.deg(Math.atan2(m[1], m[0]))), flipH: false, flipV: false };
    return { rot: G.norm360(U.deg(Math.atan2(-m[1], -m[0]))), flipH: true, flipV: false };
  };
  G.rect = function (g) { return { x: g.x, y: g.y, w: g.w, h: g.h }; };
  /* corners of box g (rotated about its centre), transformed by matrix P (optional) -> [{x,y} tl,tr,br,bl] */
  G.corners = function (g, P) {
    var cx = g.x + g.w / 2, cy = g.y + g.h / 2, out = [[g.x, g.y], [g.x + g.w, g.y], [g.x + g.w, g.y + g.h], [g.x, g.y + g.h]];
    return out.map(function (p) {
      var q = U.rotatePoint(p[0], p[1], cx, cy, g.rot || 0);
      return P ? G.apply(P, q.x, q.y) : q;
    });
  };
  G.aabbOfPoints = function (pts) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  /* product of group matrices (outer first) */
  G.parentMatrix = function (parents) {
    var m = G.ident();
    (parents || []).forEach(function (p) { m = G.mul(m, G.elemM(E.geomOf(p))); });
    return m;
  };
  G.axisScale = function (g, sx, sy) {   // new w,h of a box with rotation g.rot under a (sx,sy) scale in its parent frame
    var t = U.rad(g.rot || 0), c = Math.cos(t), s = Math.sin(t);
    return { w: g.w * Math.sqrt(sx * sx * c * c + sy * sy * s * s), h: g.h * Math.sqrt(sx * sx * s * s + sy * sy * c * c) };
  };

  /* effective geometry of an element (placeholder inheritance + live gesture overrides) */
  E.geomOf = function (el, container) {
    if (E.liveGeom && E.liveGeom[el.id]) return E.liveGeom[el.id];
    var deck = SW.store.deck(), c = container || SW.store.container();
    if (el.x != null && el.y != null && el.w != null && el.h != null) return { x: el.x, y: el.y, w: el.w, h: el.h, rot: el.rot || 0, flipH: !!el.flipH, flipV: !!el.flipV };
    return SW.model.geom(deck, c, el);
  };
  /* locate an element in the CURRENT container, with its group ancestors (outer -> inner) */
  E.pathOf = function (id) {
    var c = SW.store.container(); if (!c) return null;
    var res = null;
    (function rec(list, parents) {
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (e.id === id) { res = { el: e, list: list, parents: parents.slice(), container: c, index: i }; return true; }
        if (e.type === 'group' && e.children) { parents.push(e); if (rec(e.children, parents)) return true; parents.pop(); }
      }
      return false;
    })(c.elements || [], []);
    return res;
  };
  /* world-space info for an element: matrix local->slide, corners, aabb */
  E.worldInfo = function (el, parents) {
    var g = E.geomOf(el), P = G.parentMatrix(parents), pts = G.corners(g, P);
    return { g: g, P: P, corners: pts, aabb: G.aabbOfPoints(pts) };
  };

  /* ------------------------------------------------------------------ DOM */
  var D = E.dom = {};
  var scale = 1, fitScale = 1, built = false, spaceDown = false;

  function build() {
    var wrap = document.getElementById('sw-stage-wrap');
    if (!wrap || built) return;
    built = true;
    wrap.classList.add('sw-stage-wrap');
    D.wrap = wrap;
    D.grid = U.el('div', { class: 'sw-stage-grid' });
    D.corner = U.el('div', { class: 'sw-ruler-corner' });
    D.rulerH = U.el('div', { class: 'sw-ruler-h' });
    D.rulerV = U.el('div', { class: 'sw-ruler-v' });
    D.viewport = U.el('div', { class: 'sw-viewport', tabindex: '-1' });
    D.canvas = U.el('div', { class: 'sw-canvas' });
    D.page = U.el('div', { class: 'sw-page' });
    D.holder = U.el('div', { class: 'sw-holder' });
    D.overlay = U.el('div', { class: 'sw-overlay' });
    D.page.appendChild(D.holder); D.page.appendChild(D.overlay);
    D.canvas.appendChild(D.page); D.viewport.appendChild(D.canvas);
    D.grid.appendChild(D.corner); D.grid.appendChild(D.rulerH); D.grid.appendChild(D.rulerV); D.grid.appendChild(D.viewport);
    wrap.appendChild(D.grid);
    D.layers = {};
    ['grid', 'guides', 'sel', 'snap', 'extra', 'marquee'].forEach(function (n) { E.layer(n); });
    bindEvents();
  }
  E.layer = function (name) {
    if (!D.overlay) return null;
    D.layers = D.layers || {};
    if (!D.layers[name]) { D.layers[name] = U.el('div', { class: 'sw-ov-layer sw-ov-' + name }); D.overlay.appendChild(D.layers[name]); }
    return D.layers[name];
  };
  E.overlayLayer = function () { return D.overlay; };
  E.slideRoot = function () { return D.holder ? D.holder.querySelector('.sw-slide') : null; };
  E.elementNode = function (id) {
    var r = E.slideRoot(); if (!r || id == null) return null;
    try { return r.querySelector('.sw-el[data-id="' + String(id).replace(/"/g, '\\"') + '"]'); } catch (e) { return null; }
  };
  E.scale = function () { return scale; };
  E.viewport = function () { return D.viewport; };
  E.toSlideCoords = function (cx, cy) {
    if (!D.page) return { x: 0, y: 0 };
    var r = D.page.getBoundingClientRect(), d = SW.store.deck(), W = d ? d.size.w : 1280;
    var s = r.width / W || 1;
    return { x: (cx - r.left) / s, y: (cy - r.top) / s };
  };
  E.fromSlideCoords = function (x, y) {   // slide px -> client px
    var r = D.page.getBoundingClientRect();
    return { x: r.left + x * scale, y: r.top + y * scale };
  };
  E.isTextEditing = function () { return !!(SW.text && SW.text.isEditing && SW.text.isEditing()); };
  E.beginTextEdit = function (id, opts) {
    var path=E.pathOf(id);if(!path||path.el.locked||path.parents.some(function(g){return g.locked;}))return false;
    if (SW.text && SW.text.beginEdit) { E.refreshOverlay(); return SW.text.beginEdit(id, opts || {}); }
  };
  E.editingId = function () { return E.isTextEditing() && SW.text.editingElementId ? SW.text.editingElementId() : null; };

  /* ------------------------------------------------------------------ layout / zoom */
  var ZOOM_STEPS = [0.1, 0.25, 0.33, 0.5, 0.66, 0.75, 1, 1.25, 1.5, 2, 3, 4];
  function layout() {
    if (!built) return;
    var deck = SW.store.deck(); if (!deck) return;
    var W = deck.size.w, H = deck.size.h;
    var vw = D.viewport.clientWidth, vh = D.viewport.clientHeight;
    if (!vw || !vh) return;
    var fit = Math.max(0.05, Math.min((vw - 48) / W, (vh - 48) / H));
    var z = st().zoom, s = (z === 'fit' || !(z > 0)) ? fit : U.clamp(z, 0.1, 4);
    var pw = W * s, ph = H * s, PAD = 24;
    var cw = Math.max(vw, pw + 2 * PAD), ch = Math.max(vh, ph + 2 * PAD);
    D.canvas.style.width = cw + 'px'; D.canvas.style.height = ch + 'px';
    D.page.style.left = Math.round((cw - pw) / 2) + 'px'; D.page.style.top = Math.round((ch - ph) / 2) + 'px';
    D.page.style.width = pw + 'px'; D.page.style.height = ph + 'px';
    D.holder.style.width = W + 'px'; D.holder.style.height = H + 'px';
    D.holder.style.transform = 'scale(' + s + ')';
    var changed = Math.abs(s - scale) > 1e-6 || Math.abs(fit - fitScale) > 1e-6;
    scale = s; fitScale = fit;
    if (changed) { SW.bus.emit('editor:scale', { scale: s, zoom: z }); if (z === 'fit') SW.bus.emit('zoom:change', { zoom: z, scale: s }); }
    E.refreshOverlay();
  }
  E.layout = layout;
  E.fitScale = function () { return fitScale; };
  E.zoomTo = function (z, anchor) {
    if (z === 'fit' || z == null) { st().zoom === 'fit' ? layout() : SW.store.setState({ zoom: 'fit' }); return; }
    z = +z; if (!(z > 0)) return; if (z > 8) z /= 100;
    z = U.clamp(Math.round(z * 1000) / 1000, 0.1, 4);
    var before = anchor ? E.toSlideCoords(anchor.x, anchor.y) : null;
    if (st().zoom === z) { layout(); return; }
    SW.store.setState({ zoom: z });
    if (before) {   // keep the slide point under the anchor fixed
      var now = E.fromSlideCoords(before.x, before.y);
      D.viewport.scrollLeft += now.x - anchor.x; D.viewport.scrollTop += now.y - anchor.y;
    }
  };
  E.zoomStep = function (dir, anchor) {
    var s = scale, i;
    if (dir > 0) { for (i = 0; i < ZOOM_STEPS.length; i++) if (ZOOM_STEPS[i] > s + 0.005) return E.zoomTo(ZOOM_STEPS[i], anchor); E.zoomTo(4, anchor); }
    else { for (i = ZOOM_STEPS.length - 1; i >= 0; i--) if (ZOOM_STEPS[i] < s - 0.005) return E.zoomTo(ZOOM_STEPS[i], anchor); E.zoomTo(0.1, anchor); }
  };

  /* ------------------------------------------------------------------ rendering */
  var pending = false, deferTimer = null;
  function renderNow() {
    if (!built) return;
    var deck = SW.store.deck(), c = SW.store.container();
    var node = null;
    if (deck && c) {
      try {
        if (SW.render && SW.render.slide) {
          var kind = SW.model.kindOf(c), opts = { mode: 'edit', prompts: true };
          node = kind === 'slide' ? SW.render.slide(deck, c, opts) : (SW.render.container || SW.render.slide)(deck, c, opts);
        }
      } catch (e) { console.error('[editor] render failed', e); }
      if (!node) node = U.el('div', { class: 'sw-slide', style: { width: deck.size.w + 'px', height: deck.size.h + 'px', background: '#fff', position: 'relative' } });
    }
    D.holder.textContent = '';
    if (node) D.holder.appendChild(node);
    layout();
    renderHooks.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    E.refreshOverlay();
  }
  E.rerender = function () { pending = false; renderNow(); };
  E.scheduleRender = function () {
    if (pending) return; pending = true;
    requestAnimationFrame(function () {
      if (!pending) return; pending = false;
      if (E.isTextEditing()) { deferRender(); return; }
      renderNow();
    });
  };
  function deferRender() {   // never clobber an in-progress text edit
    if (deferTimer) return;
    deferTimer = setTimeout(function () { deferTimer = null; if (E.isTextEditing()) deferRender(); else E.scheduleRender(); }, 150);
  }

  var ovPending = false;
  E.refreshOverlay = function () {
    if (ovPending) return; ovPending = true;
    requestAnimationFrame(function () { ovPending = false; E.paintOverlay(); });
  };
  E.paintOverlay = function () {
    if (!built) return;
    overlayHooks.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
  };

  /* ------------------------------------------------------------------ preview helper used by gestures
     E.previewElements(map) — map: {topLevelId: cloneElementJSON | {left,top}}. Re-renders those top-level nodes from a (cloned, modified) element. */
  E.ctxFor = function () {
    var deck = SW.store.deck(), c = SW.store.container();
    return { deck: deck, container: c, slide: SW.model.kindOf(c) === 'slide' ? c : undefined, theme: SW.model.themeOf(deck, c), mode: 'edit', size: deck.size, prompts: true };
  };
  E.previewTop = function (clone) {
    var node = E.elementNode(clone.id);
    if (!node || !SW.render || !SW.render.element) return false;
    try {
      var ctx=E.ctxFor(), path=E.pathOf(clone.id);
      if(path&&path.parents.length){ctx.parent=path.parents[path.parents.length-1];ctx.parentX=ctx.parent.x;ctx.parentY=ctx.parent.y;}
      var fresh = SW.render.element(clone, ctx);
      if (!fresh) return false;
      node.parentNode.replaceChild(fresh, node);
      return true;
    } catch (e) { return false; }
  };

  /* ------------------------------------------------------------------ events */
  var panning = null, touches = {}, pinch = null;
  function bindEvents() {
    var vp = D.viewport;
    vp.addEventListener('pointerdown', onDown);
    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('scroll', function () { E.refreshOverlay(); SW.bus.emit('editor:scroll', {}); }, { passive: true });
    vp.addEventListener('dragstart', function (e) { e.preventDefault(); });
    document.addEventListener('keydown', function (e) {
      if (e.code === 'Space' && !spaceDown && !e.repeat && !isTypingTarget(e.target) && !E.isTextEditing() && SW.focusArea !== 'thumbs' && stageVisible()) {
        spaceDown = true; vp.classList.add('sw-pan-ready'); e.preventDefault();
      }
    });
    document.addEventListener('keyup', function (e) { if (e.code === 'Space') { spaceDown = false; vp.classList.remove('sw-pan-ready'); } });
    window.addEventListener('blur', function () { spaceDown = false; vp.classList.remove('sw-pan-ready'); });
    if (window.ResizeObserver) new ResizeObserver(function () { layout(); }).observe(vp);
    window.addEventListener('resize', layout);
    ['pointerup','pointercancel'].forEach(function(type){window.addEventListener(type,function(e){delete touches[e.pointerId];});});
  }
  function isTypingTarget(t) { return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function stageVisible() { return !!(D.viewport && D.viewport.offsetParent !== null); }
  E.stageVisible = stageVisible;
  E.isSpaceDown = function () { return spaceDown; };

  function onDown(ev) {
    SW.focusArea = 'stage';
    // touch pinch
    if (ev.pointerType === 'touch') {
      touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var ids = Object.keys(touches);
      if (ids.length === 2) { startPinch(); return; }
    }
    if (ev.button === 1 || (ev.button === 0 && spaceDown)) { startPan(ev); return; }
    if (ev.button !== 0 && ev.button !== 2) return;
    // text editing: let the browser handle clicks inside the editor, commit when clicking elsewhere
    if (E.isTextEditing()) {
      var inEditor = ev.target.closest && ev.target.closest('[contenteditable="true"],[contenteditable=""],.sw-text-editing');
      if (inEditor) return;
      if (ev.button === 0 && SW.text.endEdit) SW.text.endEdit(true);
    }
    if (ev.button === 2) return;   // context menu handled by contextmenu.js
    var ae = document.activeElement;
    if (ae && ae !== document.body && ae !== D.viewport && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || (ae && ae.isContentEditable && !E.isTextEditing())) { try { ae.blur(); } catch (e) { /* ignore */ } }
    if (ev.button === 0) D.viewport.focus({preventScroll:true});
    var pt = E.toSlideCoords(ev.clientX, ev.clientY);
    for (var i = 0; i < downHandlers.length; i++) {
      var r;
      try { r = downHandlers[i].fn(ev, pt); } catch (e) { console.error('[editor down]', e); r = false; }
      if (r) { return; }
    }
  }

  function startPan(ev) {
    ev.preventDefault();
    var vp = D.viewport, sx = ev.clientX, sy = ev.clientY, l0 = vp.scrollLeft, t0 = vp.scrollTop;
    vp.classList.add('sw-panning');
    function mv(e) { vp.scrollLeft = l0 - (e.clientX - sx); vp.scrollTop = t0 - (e.clientY - sy); }
    function up() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); vp.classList.remove('sw-panning'); }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function startPinch() {
    var ids = Object.keys(touches), a = touches[ids[0]], b = touches[ids[1]];
    var d0 = Math.hypot(a.x - b.x, a.y - b.y), s0 = scale;
    pinch = true;
    function mv(e) {
      if (!touches[e.pointerId]) return; touches[e.pointerId] = { x: e.clientX, y: e.clientY };
      var k = Object.keys(touches); if (k.length < 2) return;
      var p = touches[k[0]], q = touches[k[1]], d = Math.hypot(p.x - q.x, p.y - q.y);
      E.zoomTo(s0 * d / (d0 || 1), { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    }
    function up(e) { delete touches[e.pointerId]; if (Object.keys(touches).length < 2) { pinch = null; window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); } }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  E.isPinching = function () { return !!pinch; };

  function onWheel(ev) {
    if (ev.ctrlKey || ev.metaKey) {
      ev.preventDefault();
      var dy = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaY, f;
      f = Math.abs(dy) >= 50 ? Math.exp(-Math.sign(dy) * 0.1) : Math.exp(-dy * 0.012);
      E.zoomTo(scale * f, { x: ev.clientX, y: ev.clientY });
    }
  }

  /* ------------------------------------------------------------------ commands */
  function reg(id, def) { SW.cmd.register(id, def); }
  reg('view.zoomIn', { label: 'Zoom In', shortcut: ['Mod+Alt+='], global: true, icon: 'zoom-in', run: function () { E.zoomStep(1); } });
  reg('view.zoomOut', { label: 'Zoom Out', shortcut: ['Mod+-', 'Mod+Alt+-'], global: true, icon: 'zoom-out', run: function () { E.zoomStep(-1); } });
  reg('view.zoomFit', { label: 'Fit to Window', shortcut: 'Mod+Alt+o', global: true, icon: 'fit-window', run: function () { E.zoomTo('fit'); } });
  reg('view.zoom100', { label: '100%', icon: 'zoom-100', run: function () { E.zoomTo(1); } });
  reg('view.zoom', { label: 'Zoom', run: function (a) { var v = a && typeof a === 'object' ? (a.value != null ? a.value : a.zoom) : a; E.zoomTo(v); } });

  /* ------------------------------------------------------------------ boot */
  SW.onReady(function () {
    build();
    if (SW.focusArea == null) SW.focusArea = 'stage';
    ['deck:change', 'slide:change', 'edit:target', 'view:change', 'deck:loaded'].forEach(function (ev) { SW.bus.on(ev, function () { E.scheduleRender(); }); });
    SW.bus.on('zoom:change', function () { layout(); });
    SW.bus.on('selection:change', function () { E.refreshOverlay(); });
    SW.bus.on('state:change', function (p) {
      var k = (p && p.keys) || [];
      if (k.indexOf('tool') >= 0 && D.viewport) D.viewport.classList.toggle('sw-tool-active', !!st().tool);
      if (k.some(function (x) { return ['showGrid', 'showGuides', 'showRuler', 'gridSize', 'tool', 'snapToGrid', 'snapToObjects', 'alignTo', 'smartGuides'].indexOf(x) >= 0; })) E.refreshOverlay();
    });
    if (SW.store.deck()) renderNow();
  }, 20);

  E.setTool = function (tool, opts) {
    if (tool && typeof tool === 'string') tool = { kind: tool };
    if (tool && opts && opts.lock) tool = Object.assign({}, tool, { lock: true });
    SW.store.setState({ tool: tool || null });
    if (tool && E.isTextEditing() && SW.text.endEdit) SW.text.endEdit(true);
    if (tool) SW.store.select([]);
  };
})();
