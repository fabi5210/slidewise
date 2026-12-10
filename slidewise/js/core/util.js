/* Slidewise core: namespace, boot sequencing, utilities. OWNER: core (orchestrator). Do not edit without telling the orchestrator. */
(function () {
  'use strict';
  var SW = window.SW = window.SW || {};
  SW.version = '1.0.0';

  /* ---------- boot sequencing ----------
     SW.onReady(fn, priority=50): fn runs once on DOMContentLoaded (after ALL scripts loaded), ascending priority.
     Convention: 10 = data/registries, 30 = renderers, 50 = default, 70 = UI that needs other UI, 90 = late wiring. */
  var readyFns = [];
  SW.onReady = function (fn, priority) { readyFns.push({ fn: fn, p: priority == null ? 50 : priority, i: readyFns.length }); };
  SW._runReady = function () {
    readyFns.sort(function (a, b) { return a.p - b.p || a.i - b.i; });
    readyFns.forEach(function (r) {
      try { r.fn(); } catch (e) { console.error('[SW.onReady] module init failed:', e); }
    });
    readyFns = [];
  };

  var U = SW.util = {};
  var _uid = 0;
  U.uid = function (prefix) {
    _uid++;
    return (prefix || 'id') + '_' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7) + _uid.toString(36);
  };
  U.clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  U.round = function (v, d) { var m = Math.pow(10, d == null ? 2 : d); return Math.round(v * m) / m; };
  U.isObj = function (o) { return o !== null && typeof o === 'object' && !Array.isArray(o); };
  U.clone = function (o) {
    if (o === undefined) return undefined;
    if (typeof structuredClone === 'function') { try { return structuredClone(o); } catch (e) { /* fall through */ } }
    return JSON.parse(JSON.stringify(o));
  };
  U.deepEqual = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
  /* deep merge b into a (mutates a). Arrays are replaced. undefined values delete keys. */
  U.merge = function (a, b) {
    Object.keys(b || {}).forEach(function (k) {
      var v = b[k];
      if (v === undefined) { delete a[k]; }
      else if (U.isObj(v) && U.isObj(a[k])) U.merge(a[k], v);
      else a[k] = U.clone(v);
    });
    return a;
  };

  /* ---------- units ---------- */
  U.PX_PER_IN = 96;
  U.EMU_PER_PX = 9525;            // 914400 / 96
  U.pxToEmu = function (px) { return Math.round(px * 9525); };
  U.emuToPx = function (emu) { return emu / 9525; };
  U.ptToPx = function (pt) { return pt * 96 / 72; };
  U.pxToPt = function (px) { return px * 72 / 96; };
  U.inToPx = function (i) { return i * 96; };
  U.pxToIn = function (px) { return px / 96; };
  U.cmToPx = function (c) { return c * 96 / 2.54; };
  U.pxToCm = function (px) { return px * 2.54 / 96; };

  /* ---------- geometry ---------- */
  U.rad = function (deg) { return deg * Math.PI / 180; };
  U.deg = function (rad) { return rad * 180 / Math.PI; };
  /* rotate point (px,py) about (cx,cy) by deg degrees (clockwise on screen, y down). */
  U.rotatePoint = function (px, py, cx, cy, deg) {
    var r = U.rad(deg), c = Math.cos(r), s = Math.sin(r), dx = px - cx, dy = py - cy;
    return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
  };
  /* axis-aligned bounding box of a (possibly rotated) rect {x,y,w,h,rot} -> {x,y,w,h} */
  U.rotatedBBox = function (r) {
    var rot = ((r.rot || 0) % 360 + 360) % 360;
    if (!rot) return { x: r.x, y: r.y, w: r.w, h: r.h };
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    var pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(function (p) { return U.rotatePoint(p[0], p[1], cx, cy, rot); });
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
    return { x: x0, y: y0, w: Math.max.apply(null, xs) - x0, h: Math.max.apply(null, ys) - y0 };
  };
  U.unionRects = function (rs) {
    if (!rs.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    rs.forEach(function (r) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  U.rectsIntersect = function (a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; };
  U.pointInRect = function (px, py, r) { return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; };

  /* ---------- DOM helpers ---------- */
  U.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  /* U.el('div', {class:'x', style:{color:'red'}, onclick:fn, dataset:{a:1}}, [children|strings]) */
  U.el = function (tag, attrs, children) {
    var ns = null;
    if (tag.indexOf('svg:') === 0) { ns = 'http://www.w3.org/2000/svg'; tag = tag.slice(4); }
    var e = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class' || k === 'className') e.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { e.style.setProperty(s.replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); }), v[s]); });
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { e.dataset[d] = v[d]; });
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(children) ? children : children == null ? [] : [children]).forEach(function (c) {
      if (c == null || c === false) return;
      e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    });
    return e;
  };
  U.svgEl = function (tag, attrs, children) { return U.el('svg:' + tag, attrs, children); };
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  U.html = function (str) { var t = document.createElement('template'); t.innerHTML = str.trim(); return t.content.firstChild; };

  /* ---------- functional ---------- */
  U.debounce = function (fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; };
  U.throttle = function (fn, ms) { var last = 0, t; return function () { var a = arguments, c = this, now = Date.now(); clearTimeout(t); if (now - last >= ms) { last = now; fn.apply(c, a); } else t = setTimeout(function () { last = Date.now(); fn.apply(c, a); }, ms - (now - last)); }; };
  U.raf = function (fn) { return requestAnimationFrame(fn); };

  /* ---------- files ---------- */
  U.download = function (blobOrText, filename, mime) {
    var blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type: mime || 'application/octet-stream' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  U.readFile = function (file, as) {
    return new Promise(function (res, rej) {
      var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
      if (as === 'arraybuffer') r.readAsArrayBuffer(file); else if (as === 'text') r.readAsText(file); else r.readAsDataURL(file);
    });
  };
  /* pick local files: returns Promise<File[]> (empty array when cancelled) */
  U.pickFiles = function (accept, multiple) {
    return new Promise(function (res) {
      var i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; if (multiple) i.multiple = true;
      i.style.display = 'none'; document.body.appendChild(i);
      i.addEventListener('change', function () { var f = Array.prototype.slice.call(i.files || []); i.remove(); res(f); });
      i.addEventListener('cancel', function () { i.remove(); res([]); });
      i.click();
    });
  };
  U.dataUrlToBlob = function (d) {
    var p = d.split(','), m = /:(.*?);/.exec(p[0]), bin = atob(p[1]), n = bin.length, u = new Uint8Array(n);
    while (n--) u[n] = bin.charCodeAt(n);
    return new Blob([u], { type: m ? m[1] : 'application/octet-stream' });
  };
  U.blobToDataUrl = function (b) { return U.readFile(b, 'dataurl'); };
  U.loadImage = function (src) { return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = src; }); };

  U.formatTime = function (sec) { sec = Math.max(0, Math.round(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; };
  U.isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  U.modKey = U.isMac ? '⌘' : 'Ctrl';
})();
