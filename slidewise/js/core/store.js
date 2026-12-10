/* Slidewise core: media registry + central store with undo/redo. OWNER: core (orchestrator). */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;

  /* =====================================================================
     SW.media — binary assets (images/video/audio/fonts) kept OUTSIDE the deck JSON so undo snapshots stay small.
     Elements reference media with the string 'm:<id>'. Plain 'data:' / 'http(s):' / 'blob:' strings are also accepted everywhere.
     ===================================================================== */
  var media = {}, objUrls = {};
  SW.media = {
    isRef: function (s) { return typeof s === 'string' && s.indexOf('m:') === 0; },
    /* add(blob|File|dataUrl, {name,mime}) -> Promise<'m:id'> */
    add: function (src, opts) {
      opts = opts || {};
      return Promise.resolve(typeof src === 'string' ? U.dataUrlToBlob(src) : src).then(function (blob) {
        var id = U.uid('med');
        media[id] = { id: id, blob: blob, mime: blob.type || opts.mime || 'application/octet-stream', name: opts.name || blob.name || id };
        SW.bus.emit('media:change', { id: id });
        return 'm:' + id;
      });
    },
    get: function (ref) { return SW.media.isRef(ref) ? media[ref.slice(2)] || null : null; },
    /* url usable in <img>/<video>/<audio>/css url(); synchronous */
    url: function (ref) {
      if (!SW.media.isRef(ref)) return ref || '';
      var id = ref.slice(2), m = media[id]; if (!m) return '';
      return objUrls[id] || (objUrls[id] = URL.createObjectURL(m.blob));
    },
    toBlob: function (ref) { var m = SW.media.get(ref); if (m) return Promise.resolve(m.blob); if (/^data:/.test(ref)) return Promise.resolve(U.dataUrlToBlob(ref)); return fetch(ref).then(function (r) { return r.blob(); }); },
    dataUrl: function (ref) { return SW.media.toBlob(ref).then(U.blobToDataUrl); },
    arrayBuffer: function (ref) { return SW.media.toBlob(ref).then(function (b) { return b.arrayBuffer(); }); },
    mime: function (ref) { var m = SW.media.get(ref); return m ? m.mime : (/^data:([^;,]+)/.exec(ref || '') || [])[1] || ''; },
    list: function () { return Object.keys(media).map(function (k) { return media[k]; }); },
    /* serialise referenced media -> Promise<{id:{mime,name,dataUrl}}>. Only ids referenced inside `deck` JSON are included. */
    exportFor: function (deck) {
      var json = JSON.stringify(deck), ids = Object.keys(media).filter(function (id) { return json.indexOf('m:' + id) >= 0; }), out = {};
      return Promise.all(ids.map(function (id) { return U.blobToDataUrl(media[id].blob).then(function (d) { out[id] = { mime: media[id].mime, name: media[id].name, dataUrl: d }; }); })).then(function () { return out; });
    },
    importAll: function (obj) {
      Object.keys(obj || {}).forEach(function (id) { var o = obj[id]; media[id] = { id: id, blob: U.dataUrlToBlob(o.dataUrl), mime: o.mime, name: o.name }; delete objUrls[id]; });
      SW.bus.emit('media:change', {});
    },
    clear: function () { Object.keys(objUrls).forEach(function (k) { try { URL.revokeObjectURL(objUrls[k]); } catch (e) { /* ignore */ } }); media = {}; objUrls = {}; }
  };

  /* =====================================================================
     SW.store — single source of truth.
     state.deck is mutated ONLY inside SW.store.mutate(label, fn[, opts]); never keep long-lived references to deck objects
     (undo/redo replaces nested objects). Re-query with SW.store.find(id) / SW.model.findElement.
     ===================================================================== */
  var state = {
    deck: null,
    currentSlideId: null,
    selection: [],                 // selected element ids (in the current container)
    selectedSlides: [],            // selected slide ids in thumbnail/sorter views (always includes currentSlideId in normal use)
    editing: { kind: 'slide', id: null },   // what the canvas is editing: slide | layout | master
    view: 'normal',                // normal | outline | sorter | notes | reading | master (master == normal + editing.kind != slide)
    zoom: 'fit',                   // 'fit' | number (1 == 100%)
    showGrid: false, showGuides: true, showRuler: false, showNotes: true, showThumbs: true, showGridlinesSnap: true, snapToGrid: true, snapToObjects: true, gridSize: 12,
    tool: null,                    // active drawing/insert tool: null | {kind:'shape',prst} | {kind:'textbox'} | {kind:'line',prst} | ... (editor reads this)
    sidePane: null,                // id of open task pane (format, animation, comments, selection, designer, ...)
    clipboardFormat: null,         // format painter payload
    dirty: false, fileName: 'Presentation1', fileHandle: null,
    presenting: false
  };
  var undoStack = [], redoStack = [], MAXH = 100;
  var lastKey = null, lastKeyT = 0;

  function snap() { return JSON.stringify(state.deck); }
  function emitChange(label, key) { state.dirty = true; if (state.deck && state.deck.meta) state.deck.meta.modified = Date.now(); SW.bus.emit('deck:change', { label: label, key: key }); }
  function sameArr(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function fixAfterRestore() {
    var d = state.deck;
    if (!d.slides.length) return;
    if (!SW.model.findSlide(d, state.currentSlideId)) setCurrentSlide(d.slides[0].id);
    var c = S.container();
    if (!c) { state.editing = { kind: 'slide', id: state.currentSlideId }; c = S.container(); SW.bus.emit('edit:target', state.editing); }
    var ids = state.selection.filter(function (id) { return !!SW.model.findElement(d, id); });
    if (!sameArr(ids, state.selection)) { state.selection = ids; SW.bus.emit('selection:change', { ids: ids }); }
    var ss = state.selectedSlides.filter(function (id) { return !!SW.model.findSlide(d, id); });
    if (!ss.length) ss = [state.currentSlideId];
    state.selectedSlides = ss;
  }

  var S = SW.store = {
    state: state,
    deck: function () { return state.deck; },
    /* current edit container: the slide, layout or master the canvas is showing */
    container: function () {
      var d = state.deck; if (!d) return null;
      var e = state.editing;
      if (e.kind === 'master') return SW.model.findMaster(d, e.id);
      if (e.kind === 'layout') { var f = SW.model.findLayout(d, e.id); return f && f.layout; }
      return SW.model.findSlide(d, state.currentSlideId);
    },
    currentSlide: function () { return state.deck ? SW.model.findSlide(state.deck, state.currentSlideId) : null; },
    /* the elements array of the current container */
    elements: function () { var c = S.container(); return c ? c.elements : []; },
    selectedElements: function () {
      var c = S.container(); if (!c) return [];
      var out = [];
      state.selection.forEach(function (id) { var h = SW.model.findElement(state.deck, id); if (h) out.push(h.el); });
      return out;
    },
    find: function (id) { return state.deck ? SW.model.findElement(state.deck, id) : null; },

    /* Replace the deck. Resets undo history. */
    load: function (deck, meta) {
      meta = meta || {};
      state.deck = deck;
      undoStack = []; redoStack = []; lastKey = null;
      state.currentSlideId = deck.slides.length ? deck.slides[0].id : null;
      state.selection = []; state.selectedSlides = state.currentSlideId ? [state.currentSlideId] : [];
      state.editing = { kind: 'slide', id: state.currentSlideId };
      state.dirty = !!meta.dirty; if (meta.fileName) state.fileName = meta.fileName; state.fileHandle = meta.fileHandle || null;
      SW.bus.emit('deck:loaded', { deck: deck });
      SW.bus.emit('edit:target', state.editing);
      SW.bus.emit('slide:change', { id: state.currentSlideId });
      SW.bus.emit('selection:change', { ids: [] });
      SW.bus.emit('deck:change', { label: 'load' });
    },

    /* The ONLY way to change the document.
       fn(deck, state) mutates in place. opts: {key:'drag-123'} coalesces consecutive mutations with the same key within 1.5s into one undo step.
       Returns fn's return value. No-op mutations (JSON-identical) are discarded. */
    mutate: function (label, fn, opts) {
      opts = opts || {};
      var before = snap(), ret;
      ret = fn(state.deck, state);
      var after = snap();
      if (before === after) return ret;
      var now = Date.now();
      if (opts.key && opts.key === lastKey && now - lastKeyT < 1500 && undoStack.length) { /* coalesce */ }
      else undoStack.push({ json: before, label: label, sel: state.selection.slice(), slide: state.currentSlideId });
      lastKey = opts.key || null; lastKeyT = now;
      if (undoStack.length > MAXH) undoStack.shift();
      redoStack = [];
      fixAfterRestore();
      emitChange(label, opts.key);
      return ret;
    },
    undo: function () {
      if (!undoStack.length) return;
      var e = undoStack.pop();
      redoStack.push({ json: snap(), label: e.label, sel: state.selection.slice(), slide: state.currentSlideId });
      restore(e);
    },
    redo: function () {
      if (!redoStack.length) return;
      var e = redoStack.pop();
      undoStack.push({ json: snap(), label: e.label, sel: state.selection.slice(), slide: state.currentSlideId });
      restore(e);
    },
    canUndo: function () { return undoStack.length > 0; },
    canRedo: function () { return redoStack.length > 0; },
    undoLabel: function () { return undoStack.length ? undoStack[undoStack.length - 1].label : ''; },
    redoLabel: function () { return redoStack.length ? redoStack[redoStack.length - 1].label : ''; },
    /* break coalescing (call after a drag ends etc.) */
    endCoalesce: function () { lastKey = null; },

    /* ---- non-document state ---- */
    setState: function (patch) {
      var changed = [];
      Object.keys(patch).forEach(function (k) {
        var a = state[k], b = patch[k];
        if (a === b || (typeof b === 'object' && b !== null && JSON.stringify(a) === JSON.stringify(b))) return;
        state[k] = b; changed.push(k);
      });
      if (!changed.length) return;
      SW.bus.emit('state:change', { keys: changed });
      if (changed.indexOf('view') >= 0) SW.bus.emit('view:change', { view: state.view });
      if (changed.indexOf('zoom') >= 0) SW.bus.emit('zoom:change', { zoom: state.zoom });
      if (changed.indexOf('selection') >= 0) SW.bus.emit('selection:change', { ids: state.selection });
      if (changed.indexOf('editing') >= 0) SW.bus.emit('edit:target', state.editing);
    },
    /* select elements by id (replace). */
    select: function (ids) { S.setState({ selection: ids == null ? [] : Array.isArray(ids) ? ids.slice() : [ids] }); },
    toggleSelect: function (id) { var s = state.selection.slice(), i = s.indexOf(id); if (i >= 0) s.splice(i, 1); else s.push(id); S.select(s); },
    clearSelection: function () { S.select([]); },
    isSelected: function (id) { return state.selection.indexOf(id) >= 0; },
    /* change current slide (also resets element selection and returns the canvas to editing that slide) */
    setCurrentSlide: setCurrentSlide
  };

  function setCurrentSlide(id, opts) {
    opts = opts || {};
    if (!state.deck || !SW.model.findSlide(state.deck, id)) return;
    var chSlide = state.currentSlideId !== id;
    state.currentSlideId = id;
    if (!opts.keepSlideSelection) state.selectedSlides = [id];
    if (state.editing.kind !== 'slide' && !opts.keepEditing) { state.editing = { kind: 'slide', id: id }; SW.bus.emit('edit:target', state.editing); }
    else if (state.editing.kind === 'slide') state.editing = { kind: 'slide', id: id };
    if (chSlide || state.selection.length) { state.selection = []; SW.bus.emit('selection:change', { ids: [] }); }
    if (chSlide) SW.bus.emit('slide:change', { id: id });
  }

  function restore(e) {
    var d = state.deck, parsed = JSON.parse(e.json);
    Object.keys(d).forEach(function (k) { delete d[k]; });
    Object.assign(d, parsed);
    lastKey = null;
    fixAfterRestore();
    emitChange('undo/redo: ' + e.label);
  }
})();
